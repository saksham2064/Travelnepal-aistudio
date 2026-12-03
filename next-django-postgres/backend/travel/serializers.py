from django.contrib.auth import get_user_model
from rest_framework import serializers
from .models import (
    AuditLog,
    Business,
    ConditionReport,
    Destination,
    Review,
    Trip,
    UserProfile,
)

User = get_user_model()


class UserProfileSerializer(serializers.ModelSerializer):
    uid = serializers.SerializerMethodField()
    email = serializers.EmailField(source="user.email", read_only=True)
    displayName = serializers.CharField(source="display_name", max_length=100, required=False)
    accountType = serializers.SerializerMethodField()
    isAdmin = serializers.SerializerMethodField()
    visitorType = serializers.CharField(source="visitor_type", allow_blank=True, required=False)
    preferredDates = serializers.CharField(source="preferred_dates", allow_blank=True, required=False)
    travelersCount = serializers.IntegerField(source="travelers_count", min_value=1, max_value=50, required=False)
    budgetTier = serializers.CharField(source="budget_tier", allow_blank=True, required=False)
    tripDurationDays = serializers.IntegerField(source="trip_duration_days", min_value=1, max_value=90, required=False)
    accommodationType = serializers.CharField(source="accommodation_type", allow_blank=True, required=False)
    travelPace = serializers.CharField(source="travel_pace", allow_blank=True, required=False)
    transportPref = serializers.CharField(source="transport_pref", allow_blank=True, required=False)
    accessibilityNotes = serializers.CharField(source="accessibility_notes", allow_blank=True, required=False)
    onboardingCompleted = serializers.BooleanField(source="onboarding_completed", required=False)

    class Meta:
        model = UserProfile
        fields = [
            "uid",
            "email",
            "displayName",
            "accountType",
            "isAdmin",
            "country",
            "visitorType",
            "preferredDates",
            "travelersCount",
            "budgetTier",
            "tripDurationDays",
            "accommodationType",
            "travelPace",
            "transportPref",
            "interests",
            "accessibilityNotes",
            "language",
            "onboardingCompleted",
        ]

    def get_uid(self, obj):
        return str(obj.user_id)

    def get_accountType(self, obj):
        return "business" if obj.role == "business" else "tourist"

    def get_isAdmin(self, obj):
        return bool(obj.role == "admin" or obj.user.is_superuser or obj.user.is_staff)


class DestinationSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="slug", read_only=True)
    shortDescription = serializers.CharField(source="short_description")
    whyVisit = serializers.JSONField(source="why_visit")
    thingsToDo = serializers.JSONField(source="things_to_do")
    imageUrl = serializers.CharField(source="image_url")
    elevationM = serializers.IntegerField(source="elevation_m")
    budgetTier = serializers.CharField(source="budget_tier")
    minDailyNpr = serializers.IntegerField(source="min_daily_npr")
    maxDailyNpr = serializers.IntegerField(source="max_daily_npr")
    recommendedDays = serializers.IntegerField(source="recommended_days")
    visitDurationLabel = serializers.CharField(source="visit_duration_label")
    accessibilityNotes = serializers.CharField(source="accessibility_notes", allow_blank=True)
    travelRequirements = serializers.JSONField(source="travel_requirements")
    bestMonths = serializers.JSONField(source="best_months")
    seasonalGuidance = serializers.JSONField(source="seasonal_guidance")
    howToReach = serializers.CharField(source="how_to_reach", allow_blank=True)
    roadAndTransportNotes = serializers.CharField(source="road_and_transport_notes", allow_blank=True)
    safetyNotes = serializers.CharField(source="safety_notes", allow_blank=True)
    nearbySlugs = serializers.JSONField(source="nearby_slugs")
    popularityScore = serializers.IntegerField(source="popularity_score")
    entryFeeNprForeign = serializers.IntegerField(source="entry_fee_npr_foreign")
    entryFeeNote = serializers.CharField(source="entry_fee_note", allow_blank=True)
    sourceName = serializers.CharField(source="source_name")
    lastVerifiedAt = serializers.CharField(source="last_verified_at")

    class Meta:
        model = Destination
        fields = [
            "id",
            "slug",
            "name",
            "region",
            "category",
            "shortDescription",
            "description",
            "whyVisit",
            "thingsToDo",
            "imageUrl",
            "gallery",
            "lat",
            "lng",
            "elevationM",
            "climate",
            "budgetTier",
            "minDailyNpr",
            "maxDailyNpr",
            "recommendedDays",
            "visitDurationLabel",
            "difficulty",
            "accessibilityNotes",
            "travelRequirements",
            "bestMonths",
            "seasonalGuidance",
            "howToReach",
            "roadAndTransportNotes",
            "safetyNotes",
            "tags",
            "nearbySlugs",
            "rating",
            "popularityScore",
            "featured",
            "entryFeeNprForeign",
            "entryFeeNote",
            "sourceName",
            "lastVerifiedAt",
            "faqs",
        ]


class BusinessSerializer(serializers.ModelSerializer):
    ownerId = serializers.SerializerMethodField()
    destinationSlug = serializers.CharField(source="destination_id", allow_blank=True, required=False)
    priceRange = serializers.CharField(source="price_range", required=False)
    minPriceNpr = serializers.IntegerField(source="min_price_npr", min_value=0, required=False)
    maxPriceNpr = serializers.IntegerField(source="max_price_npr", min_value=0, required=False)
    contactPhone = serializers.CharField(source="contact_phone", allow_blank=True, required=False)
    bookingUrl = serializers.URLField(source="booking_url", allow_blank=True, required=False)
    bookingInstructions = serializers.CharField(source="booking_instructions", allow_blank=True, required=False)
    openingHours = serializers.CharField(source="opening_hours", allow_blank=True, required=False)
    imageUrl = serializers.CharField(source="image_url", allow_blank=True, required=False)
    availabilityNote = serializers.CharField(source="availability_note", allow_blank=True, required=False)
    verificationStatus = serializers.CharField(source="verification_status", read_only=True)
    isVerified = serializers.BooleanField(source="is_verified", read_only=True)
    reviewCount = serializers.IntegerField(source="review_count", read_only=True)
    viewCount = serializers.IntegerField(source="view_count", read_only=True)
    enquiryCount = serializers.IntegerField(source="enquiry_count", read_only=True)
    lastUpdatedLabel = serializers.SerializerMethodField()

    class Meta:
        model = Business
        fields = [
            "id",
            "ownerId",
            "name",
            "category",
            "region",
            "destinationSlug",
            "description",
            "priceRange",
            "minPriceNpr",
            "maxPriceNpr",
            "contactPhone",
            "whatsapp",
            "bookingUrl",
            "bookingInstructions",
            "openingHours",
            "facilities",
            "services",
            "lat",
            "lng",
            "imageUrl",
            "availabilityNote",
            "verificationStatus",
            "isVerified",
            "rating",
            "reviewCount",
            "viewCount",
            "enquiryCount",
            "lastUpdatedLabel",
        ]

    def get_ownerId(self, obj):
        return str(obj.owner_id)

    def get_lastUpdatedLabel(self, obj):
        return obj.updated_at.strftime("%Y-%m-%d") if obj.updated_at else ""


class TripSerializer(serializers.ModelSerializer):
    ownerId = serializers.SerializerMethodField()
    startLocation = serializers.CharField(source="start_location", required=False)
    destinationSlugs = serializers.JSONField(source="destination_slugs", required=False)
    startDate = serializers.CharField(source="start_date")
    endDate = serializers.CharField(source="end_date")
    budgetTier = serializers.CharField(source="budget_tier", required=False)
    estimatedTotalNpr = serializers.IntegerField(source="estimated_total_npr", min_value=0, required=False)
    travelStyle = serializers.CharField(source="travel_style", required=False)
    transportPref = serializers.CharField(source="transport_pref", allow_blank=True, required=False)
    accommodationPref = serializers.CharField(source="accommodation_pref", allow_blank=True, required=False)
    specialRequirements = serializers.CharField(source="special_requirements", allow_blank=True, required=False)
    updatedAtIso = serializers.SerializerMethodField()

    class Meta:
        model = Trip
        fields = [
            "id",
            "ownerId",
            "title",
            "startLocation",
            "region",
            "destinationSlugs",
            "startDate",
            "endDate",
            "travelers",
            "budgetTier",
            "currency",
            "estimatedTotalNpr",
            "interests",
            "travelStyle",
            "transportPref",
            "accommodationPref",
            "specialRequirements",
            "days",
            "status",
            "updatedAtIso",
        ]

    def get_ownerId(self, obj):
        return str(obj.owner_id)

    def get_updatedAtIso(self, obj):
        return obj.updated_at.isoformat() if obj.updated_at else ""


class ReviewSerializer(serializers.ModelSerializer):
    authorId = serializers.SerializerMethodField()
    authorName = serializers.CharField(source="author_name", read_only=True)
    targetType = serializers.CharField(source="target_type")
    targetId = serializers.CharField(source="target_id")
    businessOwnerId = serializers.SerializerMethodField()
    visitMonth = serializers.CharField(source="visit_month", allow_blank=True, required=False)
    moderationStatus = serializers.CharField(source="moderation_status", read_only=True)
    businessResponse = serializers.CharField(source="business_response", read_only=True)
    createdAtIso = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = [
            "id",
            "authorId",
            "authorName",
            "targetType",
            "targetId",
            "businessOwnerId",
            "rating",
            "title",
            "body",
            "visitMonth",
            "moderationStatus",
            "businessResponse",
            "createdAtIso",
        ]

    def get_authorId(self, obj):
        return str(obj.author_id)

    def get_businessOwnerId(self, obj):
        return str(obj.business_owner_id) if obj.business_owner_id else ""

    def get_createdAtIso(self, obj):
        return obj.created_at.isoformat() if obj.created_at else ""


class ConditionReportSerializer(serializers.ModelSerializer):
    reporterId = serializers.SerializerMethodField()
    reporterType = serializers.CharField(source="reporter_type", read_only=True)
    targetSlug = serializers.CharField(source="target_slug")
    locationName = serializers.CharField(source="location_name")
    status = serializers.CharField(read_only=True)
    confidence = serializers.CharField(read_only=True)
    adminNotes = serializers.CharField(source="admin_notes", read_only=True)
    expiresAt = serializers.CharField(source="expires_at", read_only=True)
    createdAtIso = serializers.SerializerMethodField()

    class Meta:
        model = ConditionReport
        fields = [
            "id",
            "reporterId",
            "reporterType",
            "category",
            "targetSlug",
            "locationName",
            "description",
            "status",
            "confidence",
            "adminNotes",
            "expiresAt",
            "createdAtIso",
        ]

    def get_reporterId(self, obj):
        return str(obj.reporter_id)

    def get_createdAtIso(self, obj):
        return obj.created_at.isoformat() if obj.created_at else ""


class AuditLogSerializer(serializers.ModelSerializer):
    actorId = serializers.SerializerMethodField()
    targetCollection = serializers.CharField(source="target_collection")
    targetId = serializers.CharField(source="target_id")
    createdAtIso = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = ["id", "actorId", "action", "targetCollection", "targetId", "summary", "createdAtIso"]

    def get_actorId(self, obj):
        return str(obj.actor_id or "system")

    def get_createdAtIso(self, obj):
        return obj.created_at.isoformat() if obj.created_at else ""
