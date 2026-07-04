from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

router = DefaultRouter()
router.register("users", views.UserViewSet, basename="users")
router.register("students", views.StudentViewSet, basename="students")
router.register("teachers", views.TeacherViewSet, basename="teachers")
router.register("parents", views.ParentViewSet, basename="parents")
router.register("classes", views.SchoolClassViewSet, basename="classes")
router.register("sections", views.SectionViewSet, basename="sections")
router.register("subjects", views.SubjectViewSet, basename="subjects")
router.register("assignments", views.TeachingAssignmentViewSet, basename="assignments")
router.register("routine", views.RoutineViewSet, basename="routine")
router.register("attendance", views.AttendanceViewSet, basename="attendance")
router.register("exams", views.ExamViewSet, basename="exams")
router.register("results", views.ExamResultViewSet, basename="results")
router.register("notices", views.NoticeViewSet, basename="notices")
router.register("admissions", views.AdmissionViewSet, basename="admissions")
router.register("content", views.ContentViewSet, basename="content")

urlpatterns = [
    path("schools/public/", views.SchoolPublicListView.as_view()),
    path("auth/login/", views.LoginView.as_view()),
    path("auth/refresh/", TokenRefreshView.as_view()),
    path("auth/me/", views.MeView.as_view()),
    path("auth/change-password/", views.ChangePasswordView.as_view()),
    path("school/", views.MySchoolView.as_view()),
    path("dashboard/", views.DashboardView.as_view()),
    path("admissions/apply/public/", views.PublicAdmissionApplyView.as_view()),
    path("", include(router.urls)),
]
