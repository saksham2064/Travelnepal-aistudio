from rest_framework import permissions


def user_is_admin(user) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser or user.is_staff:
        return True
    profile = getattr(user, "profile", None)
    return bool(profile and profile.role == "admin")


class IsAdminRole(permissions.BasePermission):
    def has_permission(self, request, view):
        return user_is_admin(request.user)


class IsOwnerOrAdmin(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if user_is_admin(request.user):
            return True
        owner = getattr(obj, "owner", None) or getattr(obj, "author", None) or getattr(obj, "user", None)
        return owner == request.user
