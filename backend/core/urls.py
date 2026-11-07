from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from . import analytics_views, forum_views, lms_views, views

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
router.register("courses", lms_views.CourseViewSet, basename="courses")
router.register("modules", lms_views.ModuleViewSet, basename="modules")
router.register("lessons", lms_views.LessonViewSet, basename="lessons")
router.register("homework", lms_views.AssignmentViewSet, basename="homework")
router.register("submissions", lms_views.SubmissionViewSet, basename="submissions")
router.register("threads", lms_views.ThreadViewSet, basename="threads")
router.register("forum/posts", forum_views.ForumPostViewSet, basename="forum-posts")
router.register("forum/comments", forum_views.ForumCommentViewSet, basename="forum-comments")

urlpatterns = [
    path("schools/public/", views.SchoolPublicListView.as_view()),
    path("auth/login/", views.LoginView.as_view()),
    path("auth/refresh/", TokenRefreshView.as_view()),
    path("auth/me/", views.MeView.as_view()),
    path("auth/change-password/", views.ChangePasswordView.as_view()),
    path("school/", views.MySchoolView.as_view()),
    path("dashboard/", views.DashboardView.as_view()),
    path("admissions/apply/public/", views.PublicAdmissionApplyView.as_view()),
    path("homework/qr/<str:token>/", lms_views.QRAssignmentView.as_view()),
    path("leaderboard/", lms_views.LeaderboardView.as_view()),
    path("my-grades/", lms_views.MyGradesView.as_view()),
    path("lms/summary/", lms_views.LmsSummaryView.as_view()),
    path("notifications/", forum_views.NotificationsView.as_view()),
    path("analytics/", analytics_views.AnalyticsView.as_view()),
    path("people/search/", analytics_views.DirectoryView.as_view()),
    path("people/<int:pk>/profile/", analytics_views.ProfileView.as_view()),
    path("", include(router.urls)),
]
