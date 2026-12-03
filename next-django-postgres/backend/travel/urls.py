from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView
from . import views

urlpatterns = [
    path("health", views.health_view),
    path("health/", views.health_view),
    # Auth & Profile
    path("auth/register", views.register_view),
    path("auth/login", views.login_view),
    path("auth/refresh", TokenRefreshView.as_view()),
    path("auth/me", views.me_view),
    # Destinations
    path("destinations", views.destinations_view),
    path("destinations/<slug:slug>", views.destination_detail_view),
    # Businesses
    path("businesses", views.businesses_view),
    path("businesses/<str:biz_id>", views.business_detail_view),
    path("businesses/<str:biz_id>/verify", views.business_verify_view),
    # Trips & Saved Places
    path("trips", views.trips_view),
    path("trips/<str:trip_id>", views.trip_detail_view),
    path("saved-destinations", views.saved_destinations_view),
    # Reviews
    path("reviews", views.reviews_view),
    path("reviews/<str:review_id>", views.review_detail_view),
    path("reviews/<str:review_id>/respond", views.review_respond_view),
    path("reviews/<str:review_id>/moderate", views.review_moderate_view),
    # Condition Reports & Audit Logs
    path("reports", views.reports_view),
    path("reports/<str:report_id>/moderate", views.report_moderate_view),
    path("audit-logs", views.audit_logs_view),
    # Weather, Cost Estimator, and AI
    path("weather", views.weather_view),
    path("estimates/cost-time", views.cost_time_estimate_view),
    path("ai/recommendations", views.ai_recommendations_view),
    path("ai/itinerary", views.ai_itinerary_view),
    path("ai/assistant", views.ai_assistant_view),
]
