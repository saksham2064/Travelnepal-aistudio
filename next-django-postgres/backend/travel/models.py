import uuid
from django.conf import settings
from django.contrib.gis.db import models as gis_models
from django.contrib.gis.geos import Point
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class UserProfile(models.Model):
    ROLE_CHOICES = [
        ("tourist", "Tourist"),
        ("business", "Business"),
        ("admin", "Administrator"),
    ]
    VISITOR_CHOICES = [
        ("", "Unspecified"),
        ("international", "International"),
        ("domestic", "Domestic"),
    ]
    BUDGET_CHOICES = [
        ("", "Unspecified"),
        ("budget", "Budget"),
        ("mid-range", "Mid-range"),
        ("luxury", "Luxury"),
    ]
    PACE_CHOICES = [
        ("", "Unspecified"),
        ("relaxed", "Relaxed"),
        ("balanced", "Balanced"),
        ("fast", "Fast"),
    ]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    display_name = models.CharField(max_length=100, default="Nepal Traveler")
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default="tourist")
    country = models.CharField(max_length=80, blank=True, default="")
    visitor_type = models.CharField(max_length=20, choices=VISITOR_CHOICES, blank=True, default="")
    preferred_dates = models.CharField(max_length=80, blank=True, default="")
    travelers_count = models.PositiveSmallIntegerField(default=2, validators=[MinValueValidator(1), MaxValueValidator(50)])
    budget_tier = models.CharField(max_length=20, choices=BUDGET_CHOICES, blank=True, default="")
    trip_duration_days = models.PositiveSmallIntegerField(default=5, validators=[MinValueValidator(1), MaxValueValidator(90)])
    accommodation_type = models.CharField(max_length=60, blank=True, default="")
    travel_pace = models.CharField(max_length=20, choices=PACE_CHOICES, blank=True, default="")
    transport_pref = models.CharField(max_length=60, blank=True, default="")
    interests = models.JSONField(default=list, blank=True)
    accessibility_notes = models.TextField(max_length=400, blank=True, default="")
    language = models.CharField(max_length=40, default="English")
    onboarding_completed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.display_name} ({self.role})"


class Destination(models.Model):
    slug = models.SlugField(max_length=100, primary_key=True)
    name = models.CharField(max_length=140)
    region = models.CharField(max_length=120, db_index=True)
    category = models.CharField(max_length=80, db_index=True)
    short_description = models.TextField()
    description = models.TextField()
    why_visit = models.JSONField(default=list)
    things_to_do = models.JSONField(default=list)
    image_url = models.CharField(max_length=300)
    gallery = models.JSONField(default=list)
    lat = models.FloatField()
    lng = models.FloatField()
    location = gis_models.PointField(srid=4326, geography=True, null=True, blank=True)
    elevation_m = models.IntegerField(default=1400)
    climate = models.CharField(max_length=40, db_index=True)
    budget_tier = models.CharField(max_length=20, db_index=True)
    min_daily_npr = models.PositiveIntegerField(default=3500)
    max_daily_npr = models.PositiveIntegerField(default=15000)
    recommended_days = models.PositiveSmallIntegerField(default=3)
    visit_duration_label = models.CharField(max_length=60, default="2–4 days")
    difficulty = models.CharField(max_length=30, default="Easy")
    accessibility_notes = models.TextField(blank=True, default="")
    travel_requirements = models.JSONField(default=list)
    best_months = models.JSONField(default=list)
    seasonal_guidance = models.JSONField(default=dict)
    how_to_reach = models.TextField(blank=True, default="")
    road_and_transport_notes = models.TextField(blank=True, default="")
    safety_notes = models.TextField(blank=True, default="")
    tags = models.JSONField(default=list)
    nearby_slugs = models.JSONField(default=list)
    rating = models.FloatField(default=4.7)
    popularity_score = models.IntegerField(default=85)
    featured = models.BooleanField(default=False, db_index=True)
    entry_fee_npr_foreign = models.PositiveIntegerField(default=0)
    entry_fee_note = models.CharField(max_length=240, blank=True, default="")
    source_name = models.CharField(max_length=180, default="Nepal Tourism Board Reference")
    last_verified_at = models.CharField(max_length=20, default="2026-10-18")
    faqs = models.JSONField(default=list)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if self.lat is not None and self.lng is not None:
            self.location = Point(float(self.lng), float(self.lat), srid=4326)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Business(models.Model):
    VERIFICATION_CHOICES = [
        ("pending", "Pending Review"),
        ("verified", "Verified"),
        ("rejected", "Rejected"),
    ]

    id = models.CharField(max_length=64, primary_key=True, default=lambda: f"biz-{uuid.uuid4().hex[:12]}")
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="businesses")
    name = models.CharField(max_length=140)
    category = models.CharField(max_length=50, db_index=True)
    region = models.CharField(max_length=120, db_index=True)
    destination = models.ForeignKey(
        Destination, on_delete=models.SET_NULL, null=True, blank=True, related_name="businesses"
    )
    description = models.TextField()
    price_range = models.CharField(max_length=20, default="mid-range")
    min_price_npr = models.PositiveIntegerField(default=2500)
    max_price_npr = models.PositiveIntegerField(default=12000)
    contact_phone = models.CharField(max_length=40, blank=True, default="")
    whatsapp = models.CharField(max_length=40, blank=True, default="")
    booking_url = models.URLField(max_length=300, blank=True, default="")
    booking_instructions = models.TextField(blank=True, default="")
    opening_hours = models.CharField(max_length=100, blank=True, default="")
    facilities = models.JSONField(default=list, blank=True)
    services = models.JSONField(default=list, blank=True)
    lat = models.FloatField(default=27.7172)
    lng = models.FloatField(default=85.3240)
    location = gis_models.PointField(srid=4326, geography=True, null=True, blank=True)
    image_url = models.CharField(max_length=300, blank=True, default="")
    availability_note = models.CharField(max_length=240, blank=True, default="")
    verification_status = models.CharField(max_length=20, choices=VERIFICATION_CHOICES, default="pending", db_index=True)
    is_verified = models.BooleanField(default=False, db_index=True)
    rating = models.FloatField(default=4.7)
    review_count = models.PositiveIntegerField(default=0)
    view_count = models.PositiveIntegerField(default=0)
    enquiry_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if self.lat is not None and self.lng is not None:
            self.location = Point(float(self.lng), float(self.lat), srid=4326)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.verification_status})"


class Trip(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=lambda: f"trip-{uuid.uuid4().hex[:12]}")
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="trips")
    title = models.CharField(max_length=140)
    start_location = models.CharField(max_length=120, default="Kathmandu")
    region = models.CharField(max_length=120, default="Nepal")
    destination_slugs = models.JSONField(default=list)
    start_date = models.CharField(max_length=20)
    end_date = models.CharField(max_length=20)
    travelers = models.PositiveSmallIntegerField(default=2, validators=[MinValueValidator(1), MaxValueValidator(20)])
    budget_tier = models.CharField(max_length=20, default="mid-range")
    currency = models.CharField(max_length=10, default="USD")
    estimated_total_npr = models.PositiveIntegerField(default=0)
    interests = models.JSONField(default=list, blank=True)
    travel_style = models.CharField(max_length=60, default="balanced")
    transport_pref = models.CharField(max_length=80, blank=True, default="")
    accommodation_pref = models.CharField(max_length=80, blank=True, default="")
    special_requirements = models.TextField(max_length=400, blank=True, default="")
    days = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=20, default="planned")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]


class SavedDestination(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_destinations")
    destination = models.ForeignKey(Destination, on_delete=models.CASCADE, related_name="saved_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "destination")


class Review(models.Model):
    MODERATION_CHOICES = [
        ("approved", "Approved"),
        ("flagged", "Flagged"),
        ("removed", "Removed"),
    ]

    id = models.CharField(max_length=64, primary_key=True, default=lambda: f"rev-{uuid.uuid4().hex[:12]}")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews")
    author_name = models.CharField(max_length=100)
    target_type = models.CharField(max_length=20, choices=[("destination", "Destination"), ("business", "Business")])
    target_id = models.CharField(max_length=100, db_index=True)
    business_owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="business_reviews"
    )
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    title = models.CharField(max_length=140)
    body = models.TextField(max_length=2000)
    visit_month = models.CharField(max_length=40, blank=True, default="")
    moderation_status = models.CharField(max_length=20, choices=MODERATION_CHOICES, default="approved", db_index=True)
    business_response = models.TextField(max_length=1000, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class ConditionReport(models.Model):
    STATUS_CHOICES = [
        ("open", "Open"),
        ("verified", "Verified"),
        ("resolved", "Resolved"),
        ("dismissed", "Dismissed"),
    ]
    CONFIDENCE_CHOICES = [
        ("unverified", "Unverified"),
        ("community", "Community Corroborated"),
        ("verified_official", "Verified Official"),
    ]

    id = models.CharField(max_length=64, primary_key=True, default=lambda: f"rep-{uuid.uuid4().hex[:12]}")
    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reports")
    reporter_type = models.CharField(max_length=20, default="tourist")
    category = models.CharField(max_length=40)
    target_slug = models.CharField(max_length=100, db_index=True)
    location_name = models.CharField(max_length=140)
    description = models.TextField(max_length=1500)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="open", db_index=True)
    confidence = models.CharField(max_length=30, choices=CONFIDENCE_CHOICES, default="unverified")
    admin_notes = models.TextField(max_length=500, blank=True, default="")
    expires_at = models.CharField(max_length=20, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class AuditLog(models.Model):
    id = models.CharField(max_length=64, primary_key=True, default=lambda: f"log-{uuid.uuid4().hex[:12]}")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    action = models.CharField(max_length=80)
    target_collection = models.CharField(max_length=60)
    target_id = models.CharField(max_length=128)
    summary = models.TextField(max_length=400)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
