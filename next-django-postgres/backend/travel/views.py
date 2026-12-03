from datetime import datetime, timezone
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.tokens import RefreshToken

from .ai_service import (
    calculate_transparent_cost_estimate,
    fetch_live_nepal_weather,
    generate_grounded_itinerary,
    generate_grounded_recommendations,
    run_grounded_assistant,
    search_and_rank_destinations,
)
from .models import (
    AuditLog,
    Business,
    ConditionReport,
    Destination,
    Review,
    SavedDestination,
    Trip,
    UserProfile,
)
from .permissions import IsAdminRole, user_is_admin
from .serializers import (
    AuditLogSerializer,
    BusinessSerializer,
    ConditionReportSerializer,
    DestinationSerializer,
    ReviewSerializer,
    TripSerializer,
    UserProfileSerializer,
)

User = get_user_model()


class AiRateThrottle(ScopedRateThrottle):
    scope = "ai"


def _log_audit(actor, action: str, target_collection: str, target_id: str, summary: str):
    AuditLog.objects.create(
        actor=actor if getattr(actor, "is_authenticated", False) else None,
        action=action[:80],
        target_collection=target_collection[:60],
        target_id=str(target_id)[:128],
        summary=summary[:400],
    )


def _tokens_for_user(user):
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def health_view(request):
    return Response({
        "status": "ok",
        "service": "Nepal AI Travel Companion (Django + PostgreSQL/PostGIS)",
        "version": "v1",
        "ai": {
            "activeProvider": settings.AI_PROVIDER,
            "model": settings.OLLAMA_MODEL if settings.AI_PROVIDER == "ollama" else "gemini-4-hydrogen",
            "ollamaConfigured": settings.AI_PROVIDER == "ollama",
            "geminiConfigured": bool(settings.GEMINI_API_KEY),
        },
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def register_view(request):
    email = str(request.data.get("email", "")).strip().lower()
    password = str(request.data.get("password", ""))
    display_name = str(request.data.get("displayName", "Nepal Traveler")).strip()[:100] or "Nepal Traveler"
    account_type = "business" if request.data.get("accountType") == "business" else "tourist"

    if not email or "@" not in email:
        return Response({"error": "A valid email address is required."}, status=status.HTTP_400_BAD_REQUEST)
    if len(password) < 8:
        return Response({"error": "Password must be at least 8 characters."}, status=status.HTTP_400_BAD_REQUEST)
    if User.objects.filter(email=email).exists():
        return Response({"error": "An account with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)

    user = User.objects.create_user(username=email, email=email, password=password)
    # Never allow client-side admin self-registration
    profile = UserProfile.objects.create(user=user, display_name=display_name, role=account_type)
    return Response(
        {"tokens": _tokens_for_user(user), "profile": UserProfileSerializer(profile).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def login_view(request):
    email = str(request.data.get("email", "")).strip().lower()
    password = str(request.data.get("password", ""))
    user = authenticate(request, username=email, password=password)
    if not user:
        return Response({"error": "Invalid email or password."}, status=status.HTTP_401_UNAUTHORIZED)
    profile, _ = UserProfile.objects.get_or_create(user=user, defaults={"display_name": user.email.split("@")[0]})
    return Response({"tokens": _tokens_for_user(user), "profile": UserProfileSerializer(profile).data})


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([permissions.IsAuthenticated])
def me_view(request):
    profile, _ = UserProfile.objects.get_or_create(user=request.user, defaults={"display_name": request.user.email})
    if request.method == "GET":
        return Response({"profile": UserProfileSerializer(profile).data})

    if request.method == "DELETE":
        request.user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    serializer = UserProfileSerializer(profile, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    # Allow switching between tourist and business only (never self-escalating to admin)
    requested_type = request.data.get("accountType")
    if requested_type in ("tourist", "business") and profile.role != "admin":
        profile.role = requested_type
        profile.save(update_fields=["role"])
    return Response({"profile": UserProfileSerializer(profile).data})


@api_view(["GET", "POST"])
@permission_classes([permissions.AllowAny])
def destinations_view(request):
    if request.method == "POST":
        if not user_is_admin(request.user):
            return Response({"error": "Administrator privileges required."}, status=status.HTTP_403_FORBIDDEN)
        slug = request.data.get("slug")
        instance = Destination.objects.filter(slug=slug).first() if slug else None
        serializer = DestinationSerializer(instance, data=request.data, partial=bool(instance))
        serializer.is_valid(raise_exception=True)
        dest = serializer.save()
        _log_audit(request.user, "destination_upsert", "destinations", dest.slug, f"Updated destination {dest.name}")
        return Response(DestinationSerializer(dest).data, status=status.HTTP_200_OK if instance else status.HTTP_201_CREATED)

    ranked = search_and_rank_destinations(
        query=request.query_params.get("q", ""),
        region=request.query_params.get("region", "all"),
        category=request.query_params.get("category", "all"),
        budget_tier=request.query_params.get("budget", "all"),
        climate=request.query_params.get("climate", "all"),
        season=request.query_params.get("season", "all"),
        interests=[i for i in request.query_params.get("interests", "").split(",") if i],
        max_days=int(request.query_params["maxDays"]) if request.query_params.get("maxDays", "").isdigit() else None,
        sort_by=request.query_params.get("sort", "relevance"),
    )
    page = max(1, int(request.query_params.get("page", 1)))
    page_size = min(50, max(1, int(request.query_params.get("pageSize", 24))))
    start = (page - 1) * page_size
    items = []
    for dest, score, reasons in ranked[start : start + page_size]:
        d = DestinationSerializer(dest).data
        d["matchScore"] = score
        d["matchReasons"] = reasons
        items.append(d)
    return Response({"total": len(ranked), "page": page, "pageSize": page_size, "items": items})


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def destination_detail_view(request, slug):
    dest = get_object_or_404(Destination, slug=slug)
    nearby = Destination.objects.filter(slug__in=dest.nearby_slugs or [])
    businesses = Business.objects.filter(destination=dest, is_verified=True)
    reports = ConditionReport.objects.filter(target_slug=dest.slug)
    return Response({
        "destination": DestinationSerializer(dest).data,
        "nearby": DestinationSerializer(nearby, many=True).data,
        "businesses": BusinessSerializer(businesses, many=True).data,
        "reports": ConditionReportSerializer(reports, many=True).data,
    })


@api_view(["GET", "POST"])
@permission_classes([permissions.AllowAny])
def businesses_view(request):
    if request.method == "GET":
        if user_is_admin(request.user):
            qs = Business.objects.all()
        elif request.user.is_authenticated:
            qs = Business.objects.filter(is_verified=True) | Business.objects.filter(owner=request.user)
        else:
            qs = Business.objects.filter(is_verified=True)
        return Response({"items": BusinessSerializer(qs.distinct().order_by("-is_verified", "-updated_at"), many=True).data})

    if not request.user.is_authenticated:
        return Response({"error": "Authentication required."}, status=status.HTTP_401_UNAUTHORIZED)
    serializer = BusinessSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    # Server enforces pending/unverified until admin approves
    dest_slug = request.data.get("destinationSlug") or ""
    dest = Destination.objects.filter(slug=dest_slug).first() if dest_slug else None
    biz = serializer.save(owner=request.user, destination=dest, verification_status="pending", is_verified=False)
    return Response(BusinessSerializer(biz).data, status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
@permission_classes([permissions.IsAuthenticated])
def business_detail_view(request, biz_id):
    biz = get_object_or_404(Business, id=biz_id)
    if biz.owner != request.user and not user_is_admin(request.user):
        return Response({"error": "You can only modify your own business listing."}, status=status.HTTP_403_FORBIDDEN)
    if request.method == "DELETE":
        biz.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    serializer = BusinessSerializer(biz, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    if user_is_admin(request.user):
        serializer.save()
    else:
        # Owner edits revert listing to pending until re-verified by admin
        serializer.save(verification_status="pending", is_verified=False)
    return Response(BusinessSerializer(biz).data)


@api_view(["POST"])
@permission_classes([IsAdminRole])
def business_verify_view(request, biz_id):
    biz = get_object_or_404(Business, id=biz_id)
    new_status = request.data.get("status")
    if new_status not in ("verified", "rejected"):
        return Response({"error": "Status must be 'verified' or 'rejected'."}, status=status.HTTP_400_BAD_REQUEST)
    biz.verification_status = new_status
    biz.is_verified = new_status == "verified"
    biz.save(update_fields=["verification_status", "is_verified", "updated_at"])
    _log_audit(request.user, f"business_{new_status}", "businesses", biz.id, f"Marked {biz.name} as {new_status}")
    return Response(BusinessSerializer(biz).data)


@api_view(["GET", "POST"])
@permission_classes([permissions.IsAuthenticated])
def trips_view(request):
    if request.method == "GET":
        qs = Trip.objects.filter(owner=request.user)
        return Response({"items": TripSerializer(qs, many=True).data})

    trip_id = request.data.get("id")
    existing = Trip.objects.filter(id=trip_id, owner=request.user).first() if trip_id else None
    serializer = TripSerializer(existing, data=request.data, partial=bool(existing))
    serializer.is_valid(raise_exception=True)
    trip = serializer.save(owner=request.user)
    return Response(TripSerializer(trip).data, status=status.HTTP_200_OK if existing else status.HTTP_201_CREATED)


@api_view(["DELETE"])
@permission_classes([permissions.IsAuthenticated])
def trip_detail_view(request, trip_id):
    trip = get_object_or_404(Trip, id=trip_id)
    if trip.owner != request.user and not user_is_admin(request.user):
        return Response({"error": "Forbidden"}, status=status.HTTP_403_FORBIDDEN)
    trip.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(["GET", "POST"])
@permission_classes([permissions.IsAuthenticated])
def saved_destinations_view(request):
    if request.method == "GET":
        slugs = list(SavedDestination.objects.filter(user=request.user).values_list("destination_id", flat=True))
        return Response({"slugs": slugs})

    slug = str(request.data.get("slug", "")).strip()
    dest = get_object_or_404(Destination, slug=slug)
    existing = SavedDestination.objects.filter(user=request.user, destination=dest).first()
    if existing:
        existing.delete()
        return Response({"saved": False, "slug": slug})
    SavedDestination.objects.create(user=request.user, destination=dest)
    return Response({"saved": True, "slug": slug}, status=status.HTTP_201_CREATED)


@api_view(["GET", "POST"])
@permission_classes([permissions.AllowAny])
def reviews_view(request):
    if request.method == "GET":
        qs = Review.objects.all() if user_is_admin(request.user) else Review.objects.exclude(moderation_status="removed")
        return Response({"items": ReviewSerializer(qs[:100], many=True).data})

    if not request.user.is_authenticated:
        return Response({"error": "Sign in to post a review."}, status=status.HTTP_401_UNAUTHORIZED)
    serializer = ReviewSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    profile = getattr(request.user, "profile", None)
    author_name = profile.display_name if profile else request.user.email.split("@")[0]
    biz_owner = None
    if request.data.get("targetType") == "business":
        biz = Business.objects.filter(id=request.data.get("targetId")).first()
        biz_owner = biz.owner if biz else None
    rev = serializer.save(author=request.user, author_name=author_name, business_owner=biz_owner, moderation_status="approved")
    return Response(ReviewSerializer(rev).data, status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
@permission_classes([permissions.IsAuthenticated])
def review_detail_view(request, review_id):
    rev = get_object_or_404(Review, id=review_id)
    if rev.author != request.user and not user_is_admin(request.user):
        return Response({"error": "Forbidden"}, status=status.HTTP_403_FORBIDDEN)
    if request.method == "DELETE":
        rev.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    serializer = ReviewSerializer(rev, data=request.data, partial=True)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(ReviewSerializer(rev).data)


@api_view(["POST"])
@permission_classes([permissions.IsAuthenticated])
def review_respond_view(request, review_id):
    rev = get_object_or_404(Review, id=review_id)
    if rev.business_owner != request.user and not user_is_admin(request.user):
        return Response({"error": "Only the business owner can respond to this review."}, status=status.HTTP_403_FORBIDDEN)
    rev.business_response = str(request.data.get("businessResponse", ""))[:1000]
    rev.save(update_fields=["business_response", "updated_at"])
    return Response(ReviewSerializer(rev).data)


@api_view(["POST"])
@permission_classes([IsAdminRole])
def review_moderate_view(request, review_id):
    rev = get_object_or_404(Review, id=review_id)
    new_status = request.data.get("status")
    if new_status not in ("approved", "flagged", "removed"):
        return Response({"error": "Invalid moderation status."}, status=status.HTTP_400_BAD_REQUEST)
    rev.moderation_status = new_status
    rev.save(update_fields=["moderation_status", "updated_at"])
    _log_audit(request.user, f"review_{new_status}", "reviews", rev.id, f"Moderated review {rev.id} to {new_status}")
    return Response(ReviewSerializer(rev).data)


@api_view(["GET", "POST"])
@permission_classes([permissions.AllowAny])
def reports_view(request):
    if request.method == "GET":
        qs = ConditionReport.objects.all()[:100]
        return Response({"items": ConditionReportSerializer(qs, many=True).data})

    if not request.user.is_authenticated:
        return Response({"error": "Sign in to submit a condition report."}, status=status.HTTP_401_UNAUTHORIZED)
    serializer = ConditionReportSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    profile = getattr(request.user, "profile", None)
    rep = serializer.save(
        reporter=request.user,
        reporter_type=profile.role if profile else "tourist",
        status="open",
        confidence="unverified",
    )
    return Response(ConditionReportSerializer(rep).data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAdminRole])
def report_moderate_view(request, report_id):
    rep = get_object_or_404(ConditionReport, id=report_id)
    for field, key in [("status", "status"), ("confidence", "confidence"), ("admin_notes", "adminNotes"), ("expires_at", "expiresAt")]:
        if key in request.data:
            setattr(rep, field, str(request.data[key])[:500])
    rep.save()
    _log_audit(request.user, "report_update", "reports", rep.id, f"Updated report {rep.id} -> {rep.status}")
    return Response(ConditionReportSerializer(rep).data)


@api_view(["GET"])
@permission_classes([IsAdminRole])
def audit_logs_view(request):
    return Response({"items": AuditLogSerializer(AuditLog.objects.all()[:100], many=True).data})


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def weather_view(request):
    try:
        lat = float(request.query_params.get("lat", ""))
        lng = float(request.query_params.get("lng", ""))
    except ValueError:
        return Response({"error": "Numeric lat and lng query parameters are required."}, status=status.HTTP_400_BAD_REQUEST)
    name = str(request.query_params.get("name", "Nepal"))[:80]
    try:
        return Response(fetch_live_nepal_weather(lat, lng, name))
    except ValueError as err:
        return Response({"error": str(err)}, status=status.HTTP_400_BAD_REQUEST)
    except Exception:
        return Response({"error": "Unable to fetch live weather right now. Review seasonal guidance below."}, status=status.HTTP_502_BAD_GATEWAY)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def cost_time_estimate_view(request):
    result = calculate_transparent_cost_estimate(
        destination_slugs=request.data.get("destinationSlugs") or [],
        days=request.data.get("days", 5),
        travelers=request.data.get("travelers", 2),
        currency=request.data.get("currency", "USD"),
        include_guide=bool(request.data.get("includeGuide", False)),
        start_location=request.data.get("startLocation") or "kathmandu-bhaktapur-valley",
    )
    return Response(result)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AiRateThrottle])
def ai_recommendations_view(request):
    try:
        return Response(generate_grounded_recommendations(request.data, DestinationSerializer))
    except Exception as err:
        return Response({"error": str(err)}, status=status.HTTP_502_BAD_GATEWAY)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AiRateThrottle])
def ai_itinerary_view(request):
    try:
        return Response(generate_grounded_itinerary(request.data))
    except Exception as err:
        return Response({"error": str(err)}, status=status.HTTP_502_BAD_GATEWAY)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
@throttle_classes([AiRateThrottle])
def ai_assistant_view(request):
    if not str(request.data.get("message", "")).strip():
        return Response({"error": "Message is required."}, status=status.HTTP_400_BAD_REQUEST)
    try:
        return Response(run_grounded_assistant(request.data))
    except Exception as err:
        return Response({"error": str(err)}, status=status.HTTP_502_BAD_GATEWAY)
