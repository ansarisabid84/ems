from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from . import models


@admin.register(models.User)
class EmsUserAdmin(UserAdmin):
    list_display = ("username", "email", "role", "school", "is_active")
    list_filter = ("role", "school", "is_active")
    fieldsets = UserAdmin.fieldsets + (("EMS", {"fields": ("role", "school", "phone", "avatar")}),)


for model in (
    models.School,
    models.SchoolClass,
    models.Section,
    models.Subject,
    models.TeacherProfile,
    models.StudentProfile,
    models.ParentProfile,
    models.TeachingAssignment,
    models.RoutinePeriod,
    models.AttendanceRecord,
    models.Exam,
    models.ExamResult,
    models.Notice,
    models.AdmissionApplication,
    models.ContentItem,
):
    admin.site.register(model)


for _m in (
    models.Course, models.Module, models.Lesson, models.Assignment,
    models.Submission, models.CourseFeedback, models.Thread, models.ForumPost, models.ForumComment,
):
    admin.site.register(_m)
