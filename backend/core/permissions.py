"""
Role-based permissions.

The permission model in one line per role:
  STUDENT     read-only view of their own world
  PARENT      read-only view of their children's world
  TEACHER     manage their sections: attendance, marks entry, notices, content
  MANAGEMENT  academic operations: classes, routine, exams, publishing, admissions
  PRINCIPAL   everything MANAGEMENT can, plus manage users of every role except ADMIN
  ADMIN       everything, including other admins and school settings
"""
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Roles

MANAGERS = {Roles.ADMIN, Roles.PRINCIPAL, Roles.MANAGEMENT}
STAFF = MANAGERS | {Roles.TEACHER}


def role_of(request):
    user = getattr(request, "user", None)
    return getattr(user, "role", None)


class IsSameSchool(BasePermission):
    """Object must belong to the requester's school."""

    def has_object_permission(self, request, view, obj):
        school_id = getattr(obj, "school_id", None)
        if school_id is None and hasattr(obj, "school"):
            school_id = obj.school.id
        return school_id == request.user.school_id


class ReadAnyWriteRoles(BasePermission):
    """Everyone authenticated may read; only `write_roles` may write."""

    write_roles: set = MANAGERS

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return role_of(request) in self.write_roles


class ManagersOnly(BasePermission):
    def has_permission(self, request, view):
        return role_of(request) in MANAGERS


class ManagersWriteOthersRead(ReadAnyWriteRoles):
    write_roles = MANAGERS


class StaffWriteOthersRead(ReadAnyWriteRoles):
    write_roles = STAFF


class StaffOnly(BasePermission):
    def has_permission(self, request, view):
        return role_of(request) in STAFF


class CanManageUsers(BasePermission):
    """
    PRINCIPAL may manage users of any role except ADMIN.
    ADMIN may manage everyone. Others: no access.
    """

    def has_permission(self, request, view):
        return role_of(request) in {Roles.ADMIN, Roles.PRINCIPAL}

    def has_object_permission(self, request, view, obj):
        if obj.school_id != request.user.school_id:
            return False
        if request.method in SAFE_METHODS:
            return True
        if role_of(request) == Roles.ADMIN:
            return True
        # Principal: cannot touch admins, cannot escalate anyone to admin
        return obj.role != Roles.ADMIN


class ContentUploaders(BasePermission):
    """Content library: read for all, write for every role except student/parent."""

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return role_of(request) in STAFF
