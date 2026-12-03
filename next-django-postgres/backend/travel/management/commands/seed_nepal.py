import json
from pathlib import Path
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from travel.models import Business, ConditionReport, Destination, Review, UserProfile

User = get_user_model()


class Command(BaseCommand):
    help = "Idempotently seed PostgreSQL/PostGIS with Nepal destinations, businesses, reviews, and condition reports."

    def handle(self, *args, **options):
        seed_path = Path(__file__).resolve().parents[2] / "data" / "seed_nepal.json"
        if not seed_path.exists():
            self.stderr.write(f"Seed file not found at {seed_path}")
            return

        data = json.loads(seed_path.read_text(encoding="utf-8"))

        partner_user, created = User.objects.get_or_create(
            username="partner@nepalcompanion.local",
            defaults={"email": "partner@nepalcompanion.local"},
        )
        if created:
            partner_user.set_unusable_password()
            partner_user.save()
        UserProfile.objects.get_or_create(
            user=partner_user,
            defaults={"display_name": "Nepal Community Directory", "role": "business"},
        )

        for d in data.get("destinations", []):
            Destination.objects.update_or_create(
                slug=d["slug"],
                defaults={
                    "name": d["name"],
                    "region": d["region"],
                    "category": d["category"],
                    "short_description": d["shortDescription"],
                    "description": d["description"],
                    "why_visit": d.get("whyVisit", []),
                    "things_to_do": d.get("thingsToDo", []),
                    "image_url": d["imageUrl"],
                    "gallery": d.get("gallery", []),
                    "lat": d["lat"],
                    "lng": d["lng"],
                    "elevation_m": d.get("elevationM", 1400),
                    "climate": d["climate"],
                    "budget_tier": d["budgetTier"],
                    "min_daily_npr": d.get("minDailyNpr", 3500),
                    "max_daily_npr": d.get("maxDailyNpr", 15000),
                    "recommended_days": d.get("recommendedDays", 3),
                    "visit_duration_label": d.get("visitDurationLabel", "2–4 days"),
                    "difficulty": d.get("difficulty", "Easy"),
                    "accessibility_notes": d.get("accessibilityNotes", ""),
                    "travel_requirements": d.get("travelRequirements", []),
                    "best_months": d.get("bestMonths", []),
                    "seasonal_guidance": d.get("seasonalGuidance", {}),
                    "how_to_reach": d.get("howToReach", ""),
                    "road_and_transport_notes": d.get("roadAndTransportNotes", ""),
                    "safety_notes": d.get("safetyNotes", ""),
                    "tags": d.get("tags", []),
                    "nearby_slugs": d.get("nearbySlugs", []),
                    "rating": d.get("rating", 4.7),
                    "popularity_score": d.get("popularityScore", 85),
                    "featured": d.get("featured", False),
                    "entry_fee_npr_foreign": d.get("entryFeeNprForeign", 0),
                    "entry_fee_note": d.get("entryFeeNote", ""),
                    "source_name": d.get("sourceName", "Nepal Tourism Board Reference"),
                    "last_verified_at": d.get("lastVerifiedAt", "2026-10-18"),
                    "faqs": d.get("faqs", []),
                },
            )

        for b in data.get("businesses", []):
            dest = Destination.objects.filter(slug=b.get("destinationSlug")).first()
            Business.objects.update_or_create(
                id=b["id"],
                defaults={
                    "owner": partner_user,
                    "name": b["name"],
                    "category": b["category"],
                    "region": b["region"],
                    "destination": dest,
                    "description": b["description"],
                    "price_range": b.get("priceRange", "mid-range"),
                    "min_price_npr": b.get("minPriceNpr", 2500),
                    "max_price_npr": b.get("maxPriceNpr", 12000),
                    "contact_phone": b.get("contactPhone", ""),
                    "whatsapp": b.get("whatsapp", ""),
                    "booking_url": b.get("bookingUrl", ""),
                    "booking_instructions": b.get("bookingInstructions", ""),
                    "opening_hours": b.get("openingHours", ""),
                    "facilities": b.get("facilities", []),
                    "services": b.get("services", []),
                    "lat": b.get("lat", 27.7172),
                    "lng": b.get("lng", 85.324),
                    "image_url": b.get("imageUrl", ""),
                    "availability_note": b.get("availabilityNote", ""),
                    "verification_status": b.get("verificationStatus", "pending"),
                    "is_verified": bool(b.get("isVerified", False)),
                    "rating": b.get("rating", 4.7),
                    "review_count": b.get("reviewCount", 0),
                },
            )

        for r in data.get("reviews", []):
            Review.objects.update_or_create(
                id=r["id"],
                defaults={
                    "author": partner_user,
                    "author_name": r["authorName"],
                    "target_type": r["targetType"],
                    "target_id": r["targetId"],
                    "rating": r["rating"],
                    "title": r["title"],
                    "body": r["body"],
                    "visit_month": r.get("visitMonth", ""),
                    "moderation_status": r.get("moderationStatus", "approved"),
                    "business_response": r.get("businessResponse", ""),
                },
            )

        for rep in data.get("reports", []):
            ConditionReport.objects.update_or_create(
                id=rep["id"],
                defaults={
                    "reporter": partner_user,
                    "reporter_type": rep.get("reporterType", "admin"),
                    "category": rep["category"],
                    "target_slug": rep["targetSlug"],
                    "location_name": rep["locationName"],
                    "description": rep["description"],
                    "status": rep.get("status", "verified"),
                    "confidence": rep.get("confidence", "verified_official"),
                    "admin_notes": rep.get("adminNotes", ""),
                    "expires_at": rep.get("expiresAt", ""),
                },
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {Destination.objects.count()} destinations, {Business.objects.count()} businesses, "
                f"{Review.objects.count()} reviews, and {ConditionReport.objects.count()} condition reports."
            )
        )
