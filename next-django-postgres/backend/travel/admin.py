from django.contrib import admin
from .models import AuditLog, Business, ConditionReport, Destination, Review, SavedDestination, Trip, UserProfile

admin.site.register(UserProfile)
admin.site.register(Destination)
admin.site.register(Business)
admin.site.register(Trip)
admin.site.register(SavedDestination)
admin.site.register(Review)
admin.site.register(ConditionReport)
admin.site.register(AuditLog)
