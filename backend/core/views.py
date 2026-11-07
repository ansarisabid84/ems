import datetime

from django.db.models import Avg, Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import (
    AdmissionApplication,
    AttendanceRecord,
    ContentItem,
    Exam,
    ExamResult,
    Notice,
    ParentProfile,
    Roles,
    RoutinePeriod,
    School,
    SchoolClass,
    Section,
    StudentProfile,
    Subject,
    TeacherProfile,
    TeachingAssignment,
    User,
)
from .permissions import (
    MANAGERS,
    STAFF,
    CanManageUsers,
    ContentUploaders,
    IsSameSchool,
    ManagersOnly,
    ManagersWriteOthersRead,
    StaffWriteOthersRead,
)
from .serializers import (
    AdmissionSerializer,
    AttendanceRecordSerializer,
    ChangePasswordSerializer,
    ContentItemSerializer,
    ExamResultSerializer,
    ExamSerializer,
    NoticeSerializer,
    ParentSerializer,
    RoutinePeriodSerializer,
    SchoolClassSerializer,
    SchoolPublicSerializer,
    SchoolSerializer,
    SectionSerializer,
    StudentSerializer,
    SubjectSerializer,
    TeacherSerializer,
    TeachingAssignmentSerializer,
    UserSerializer,
)

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def user_payload(user):
    data = UserSerializer(user).data
    data.pop("password", None)
    data["school"] = SchoolPublicSerializer(user.school).data if user.school else None
    if user.role == Roles.STUDENT and hasattr(user, "student_profile"):
        data["student_profile"] = StudentSerializer(user.student_profile).data
    if user.role == Roles.TEACHER and hasattr(user, "teacher_profile"):
        data["teacher_profile"] = TeacherSerializer(user.teacher_profile).data
    if user.role == Roles.PARENT and hasattr(user, "parent_profile"):
        data["parent_profile"] = ParentSerializer(user.parent_profile).data
    return data


def teacher_section_ids(user):
    """Sections a teacher is responsible for (assignments + class-teacher)."""
    if not hasattr(user, "teacher_profile"):
        return Section.objects.none().values_list("id", flat=True)
    profile = user.teacher_profile
    assigned = TeachingAssignment.objects.filter(teacher=profile).values_list(
        "section_id", flat=True
    )
    owned = Section.objects.filter(class_teacher=profile).values_list("id", flat=True)
    return set(assigned) | set(owned)


def parent_children(user):
    if not hasattr(user, "parent_profile"):
        return StudentProfile.objects.none()
    return user.parent_profile.children.all()


def resolve_student_for_viewer(request, student_id=None):
    """
    Return the StudentProfile the requester is allowed to view.
    Students → themselves. Parents → one of their children (via ?student=).
    Staff → any student in their school (via ?student=).
    """
    user = request.user
    if user.role == Roles.STUDENT:
        return getattr(user, "student_profile", None)
    if user.role == Roles.PARENT:
        children = parent_children(user)
        if student_id:
            return children.filter(id=student_id).first()
        return children.first()
    if user.role in STAFF and student_id:
        return StudentProfile.objects.filter(school=user.school, id=student_id).first()
    return None


# ---------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------


class SchoolPublicListView(APIView):
    """Institutions shown in the login picker. No auth required."""

    permission_classes = [AllowAny]

    def get(self, request):
        qs = School.objects.filter(is_active=True)
        return Response(SchoolPublicSerializer(qs, many=True).data)


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        school_id = request.data.get("school")
        identifier = (request.data.get("identifier") or "").strip()
        password = request.data.get("password") or ""
        if not (school_id and identifier and password):
            return Response(
                {"detail": "School, username/email and password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        school = School.objects.filter(id=school_id, is_active=True).first()
        if not school:
            return Response({"detail": "Unknown institution."}, status=404)
        user = User.objects.filter(
            Q(email__iexact=identifier) | Q(username__iexact=identifier),
            school=school,
        ).first()
        if not user or not user.check_password(password) or not user.is_active:
            return Response(
                {"detail": "Invalid credentials for this institution."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": user_payload(user),
            }
        )


class MeView(APIView):
    def get(self, request):
        return Response(user_payload(request.user))

    def patch(self, request):
        allowed = {"first_name", "last_name", "phone", "bio"}
        for field in allowed & set(request.data.keys()):
            setattr(request.user, field, request.data[field])
        if "avatar" in request.FILES:
            f = request.FILES["avatar"]
            if not (f.content_type or "").startswith("image/") or f.size > 3 * 1024 * 1024:
                raise ValidationError("Avatar must be an image under 3 MB.")
            request.user.avatar = f
        elif request.data.get("remove_avatar"):
            request.user.avatar = None
        request.user.bio = (request.user.bio or "")[:300]
        request.user.save()
        return Response(user_payload(request.user))


class ChangePasswordView(APIView):
    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data["current_password"]):
            return Response({"detail": "Current password is incorrect."}, status=400)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save()
        return Response({"detail": "Password updated."})


class MySchoolView(APIView):
    """The requester's own institution. Admin may update it."""

    def get(self, request):
        return Response(SchoolSerializer(request.user.school).data)

    def patch(self, request):
        if request.user.role != Roles.ADMIN:
            raise PermissionDenied("Only the admin can update school settings.")
        serializer = SchoolSerializer(
            request.user.school, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


# ---------------------------------------------------------------------------
# Base scoped viewset
# ---------------------------------------------------------------------------


class ScopedViewSet(viewsets.ModelViewSet):
    """Filters every queryset to the requester's school and stamps it on create."""

    permission_classes = [IsAuthenticated, IsSameSchool]

    def get_queryset(self):
        return super().get_queryset().filter(school=self.request.user.school)

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school)


# ---------------------------------------------------------------------------
# People
# ---------------------------------------------------------------------------


class UserViewSet(ScopedViewSet):
    queryset = User.objects.all().order_by("first_name", "username")
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated, CanManageUsers]

    def get_queryset(self):
        qs = super().get_queryset()
        role = self.request.query_params.get("role")
        if role:
            qs = qs.filter(role=role.upper())
        if self.request.user.role == Roles.PRINCIPAL:
            qs = qs.exclude(role=Roles.ADMIN)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(username__icontains=search)
                | Q(email__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
            )
        return qs

    def perform_create(self, serializer):
        role = serializer.validated_data.get("role", Roles.STUDENT)
        if self.request.user.role == Roles.PRINCIPAL and role == Roles.ADMIN:
            raise PermissionDenied("Principal cannot create admin accounts.")
        user = serializer.save(school=self.request.user.school)
        # Auto-create the matching profile so the account is usable immediately.
        if user.role == Roles.STUDENT:
            StudentProfile.objects.get_or_create(user=user, school=user.school)
        elif user.role == Roles.TEACHER:
            TeacherProfile.objects.get_or_create(user=user, school=user.school)
        elif user.role == Roles.PARENT:
            ParentProfile.objects.get_or_create(user=user, school=user.school)

    def perform_update(self, serializer):
        role = serializer.validated_data.get("role")
        if self.request.user.role == Roles.PRINCIPAL and role == Roles.ADMIN:
            raise PermissionDenied("Principal cannot grant the admin role.")
        serializer.save()

    def perform_destroy(self, instance):
        # Deactivate instead of hard delete — history stays intact.
        instance.is_active = False
        instance.save(update_fields=["is_active"])


class StudentViewSet(ScopedViewSet):
    queryset = StudentProfile.objects.select_related("user", "section__school_class")
    serializer_class = StudentSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, StaffWriteOthersRead]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role == Roles.STUDENT:
            return qs.filter(user=user)
        if user.role == Roles.PARENT:
            return qs.filter(id__in=parent_children(user).values_list("id", flat=True))
        if user.role == Roles.TEACHER:
            qs = qs.filter(section_id__in=teacher_section_ids(user))
        section = self.request.query_params.get("section")
        if section:
            qs = qs.filter(section_id=section)
        search = self.request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(user__first_name__icontains=search)
                | Q(user__last_name__icontains=search)
                | Q(user__username__icontains=search)
                | Q(admission_no__icontains=search)
            )
        return qs


class TeacherViewSet(ScopedViewSet):
    queryset = TeacherProfile.objects.select_related("user")
    serializer_class = TeacherSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]


class ParentViewSet(ScopedViewSet):
    queryset = ParentProfile.objects.select_related("user").prefetch_related("children")
    serializer_class = ParentSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.user.role == Roles.PARENT:
            return qs.filter(user=self.request.user)
        return qs


# ---------------------------------------------------------------------------
# Academic structure
# ---------------------------------------------------------------------------


class SchoolClassViewSet(ScopedViewSet):
    queryset = SchoolClass.objects.all()
    serializer_class = SchoolClassSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]
    pagination_class = None


class SectionViewSet(ScopedViewSet):
    queryset = Section.objects.select_related("school_class", "class_teacher__user")
    serializer_class = SectionSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]
    pagination_class = None


class SubjectViewSet(ScopedViewSet):
    queryset = Subject.objects.all()
    serializer_class = SubjectSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]
    pagination_class = None


class TeachingAssignmentViewSet(ScopedViewSet):
    queryset = TeachingAssignment.objects.select_related(
        "section__school_class", "subject", "teacher__user"
    )
    serializer_class = TeachingAssignmentSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        teacher = self.request.query_params.get("teacher")
        if teacher:
            qs = qs.filter(teacher_id=teacher)
        if self.request.user.role == Roles.TEACHER:
            mine = self.request.query_params.get("mine")
            if mine:
                qs = qs.filter(teacher__user=self.request.user)
        return qs


class RoutineViewSet(ScopedViewSet):
    queryset = RoutinePeriod.objects.select_related(
        "section__school_class", "subject", "teacher__user"
    )
    serializer_class = RoutinePeriodSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        section = self.request.query_params.get("section")
        student_id = self.request.query_params.get("student")

        if user.role == Roles.STUDENT:
            profile = getattr(user, "student_profile", None)
            return qs.filter(section=profile.section) if profile and profile.section else qs.none()
        if user.role == Roles.PARENT:
            child = resolve_student_for_viewer(self.request, student_id)
            return qs.filter(section=child.section) if child and child.section else qs.none()
        if user.role == Roles.TEACHER and self.request.query_params.get("mine"):
            return qs.filter(teacher__user=user)
        if section:
            qs = qs.filter(section_id=section)
        return qs


# ---------------------------------------------------------------------------
# Attendance
# ---------------------------------------------------------------------------


class AttendanceViewSet(ScopedViewSet):
    queryset = AttendanceRecord.objects.select_related("student__user", "section")
    serializer_class = AttendanceRecordSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, StaffWriteOthersRead]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        params = self.request.query_params
        if user.role == Roles.STUDENT:
            qs = qs.filter(student__user=user)
        elif user.role == Roles.PARENT:
            qs = qs.filter(student__in=parent_children(user))
        if params.get("student"):
            qs = qs.filter(student_id=params["student"])
        if params.get("section"):
            qs = qs.filter(section_id=params["section"])
        if params.get("date"):
            qs = qs.filter(date=params["date"])
        if params.get("month"):  # YYYY-MM
            try:
                year, month = params["month"].split("-")
                qs = qs.filter(date__year=int(year), date__month=int(month))
            except (ValueError, AttributeError):
                pass
        return qs

    def _can_mark(self, user, section_id):
        if user.role in MANAGERS:
            return True
        if user.role == Roles.TEACHER:
            return int(section_id) in teacher_section_ids(user)
        return False

    @action(detail=False, methods=["post"])
    def bulk_mark(self, request):
        """
        Mark a whole section in one call.
        Body: { section, date, records: [{student, status}, ...] }
        """
        section_id = request.data.get("section")
        date_str = request.data.get("date")
        records = request.data.get("records", [])
        if not (section_id and date_str and isinstance(records, list)):
            raise ValidationError("section, date and records[] are required.")
        if not self._can_mark(request.user, section_id):
            raise PermissionDenied("You can only mark attendance for your own sections.")
        section = get_object_or_404(Section, id=section_id, school=request.user.school)
        try:
            date = datetime.date.fromisoformat(date_str)
        except ValueError:
            raise ValidationError("date must be YYYY-MM-DD.")
        valid_status = dict(AttendanceRecord.Status.choices)
        saved = 0
        for rec in records:
            student = StudentProfile.objects.filter(
                id=rec.get("student"), school=request.user.school
            ).first()
            status_code = rec.get("status", "P")
            if not student or status_code not in valid_status:
                continue
            AttendanceRecord.objects.update_or_create(
                student=student,
                date=date,
                defaults={
                    "school": request.user.school,
                    "section": section,
                    "status": status_code,
                    "marked_by": request.user,
                },
            )
            saved += 1
        return Response({"saved": saved, "date": date_str, "section": section.label})

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """Attendance percentages for one student (self / child / any for staff)."""
        student = resolve_student_for_viewer(request, request.query_params.get("student"))
        if not student:
            raise ValidationError("No student in scope. Pass ?student=<id>.")
        qs = AttendanceRecord.objects.filter(student=student)
        total = qs.count()
        counts = {row["status"]: row["n"] for row in qs.values("status").annotate(n=Count("id"))}
        present = counts.get("P", 0) + counts.get("L", 0) + 0.5 * counts.get("H", 0)
        return Response(
            {
                "student": student.id,
                "student_name": student.user.full_name,
                "total_days": total,
                "present": counts.get("P", 0),
                "absent": counts.get("A", 0),
                "late": counts.get("L", 0),
                "half_day": counts.get("H", 0),
                "percentage": round(100 * present / total, 1) if total else None,
            }
        )


# ---------------------------------------------------------------------------
# Exams & results
# ---------------------------------------------------------------------------


class ExamViewSet(ScopedViewSet):
    queryset = Exam.objects.all()
    serializer_class = ExamSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.user.role in {Roles.STUDENT, Roles.PARENT}:
            qs = qs.filter(is_published=True)
        return qs

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school, created_by=self.request.user)

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated, ManagersOnly])
    def publish(self, request, pk=None):
        exam = self.get_object()
        exam.is_published = True
        exam.save(update_fields=["is_published"])
        Notice.objects.create(
            school=exam.school,
            title=f"Results published: {exam.name}",
            body=f"Results for {exam.name} are now available under Results.",
            audience=f"{Roles.STUDENT},{Roles.PARENT}",
            created_by=request.user,
        )
        return Response({"detail": f"{exam.name} published.", "is_published": True})

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated, ManagersOnly])
    def unpublish(self, request, pk=None):
        exam = self.get_object()
        exam.is_published = False
        exam.save(update_fields=["is_published"])
        return Response({"detail": f"{exam.name} unpublished.", "is_published": False})


class ExamResultViewSet(ScopedViewSet):
    queryset = ExamResult.objects.select_related(
        "exam", "student__user", "subject"
    )
    serializer_class = ExamResultSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, StaffWriteOthersRead]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        params = self.request.query_params
        if user.role == Roles.STUDENT:
            qs = qs.filter(student__user=user, exam__is_published=True)
        elif user.role == Roles.PARENT:
            qs = qs.filter(student__in=parent_children(user), exam__is_published=True)
        if params.get("exam"):
            qs = qs.filter(exam_id=params["exam"])
        if params.get("student"):
            qs = qs.filter(student_id=params["student"])
        if params.get("section"):
            qs = qs.filter(student__section_id=params["section"])
        return qs

    def _teacher_can_enter(self, user, student, subject):
        return TeachingAssignment.objects.filter(
            teacher__user=user, subject=subject, section=student.section
        ).exists()

    def perform_create(self, serializer):
        user = self.request.user
        exam = serializer.validated_data["exam"]
        student = serializer.validated_data["student"]
        subject = serializer.validated_data["subject"]
        if exam.school_id != user.school_id or student.school_id != user.school_id:
            raise PermissionDenied("Cross-institution data is not allowed.")
        if user.role == Roles.TEACHER:
            if exam.is_published:
                raise PermissionDenied("Results are locked after publishing.")
            if not self._teacher_can_enter(user, student, subject):
                raise PermissionDenied("You can only enter marks for your own subject/section.")
        serializer.save(school=user.school, entered_by=user)

    def perform_update(self, serializer):
        user = self.request.user
        instance = self.get_object()
        if user.role == Roles.TEACHER:
            if instance.exam.is_published:
                raise PermissionDenied("Results are locked after publishing.")
            if not self._teacher_can_enter(user, instance.student, instance.subject):
                raise PermissionDenied("You can only edit marks for your own subject/section.")
        serializer.save(entered_by=user)


# ---------------------------------------------------------------------------
# Notices, admissions, content
# ---------------------------------------------------------------------------


class NoticeViewSet(ScopedViewSet):
    queryset = Notice.objects.select_related("created_by", "section__school_class")
    serializer_class = NoticeSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, StaffWriteOthersRead]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        if user.role in {Roles.STUDENT, Roles.PARENT}:
            qs = qs.filter(Q(audience__icontains="ALL") | Q(audience__icontains=user.role))
            if user.role == Roles.STUDENT:
                profile = getattr(user, "student_profile", None)
                section_id = profile.section_id if profile else None
                qs = qs.filter(Q(section__isnull=True) | Q(section_id=section_id))
            else:
                section_ids = list(
                    parent_children(user).values_list("section_id", flat=True)
                )
                qs = qs.filter(Q(section__isnull=True) | Q(section_id__in=section_ids))
        elif user.role == Roles.TEACHER:
            qs = qs.filter(
                Q(audience__icontains="ALL")
                | Q(audience__icontains=Roles.TEACHER)
                | Q(created_by=user)
            )
        return qs

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school, created_by=self.request.user)

    def perform_update(self, serializer):
        user = self.request.user
        if user.role == Roles.TEACHER and serializer.instance.created_by_id != user.id:
            raise PermissionDenied("Teachers can only edit their own notices.")
        serializer.save()

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role == Roles.TEACHER and instance.created_by_id != user.id:
            raise PermissionDenied("Teachers can only delete their own notices.")
        instance.delete()


class AdmissionViewSet(ScopedViewSet):
    queryset = AdmissionApplication.objects.select_related("applying_class", "reviewed_by")
    serializer_class = AdmissionSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ManagersWriteOthersRead]

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.user.role not in MANAGERS:
            return qs.none()
        status_filter = self.request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter.upper())
        return qs

    @action(detail=True, methods=["post"], permission_classes=[IsAuthenticated, ManagersOnly])
    def decide(self, request, pk=None):
        application = self.get_object()
        new_status = (request.data.get("status") or "").upper()
        if new_status not in AdmissionApplication.Status.values:
            raise ValidationError("Invalid status.")
        application.status = new_status
        application.notes = request.data.get("notes", application.notes)
        application.reviewed_by = request.user
        application.save()
        return Response(AdmissionSerializer(application).data)


class PublicAdmissionApplyView(APIView):
    """Prospective families can apply without an account, per institution."""

    permission_classes = [AllowAny]

    def post(self, request):
        school = School.objects.filter(
            code=request.data.get("school_code"), is_active=True
        ).first()
        if not school:
            return Response({"detail": "Unknown institution code."}, status=404)
        serializer = AdmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(school=school, status=AdmissionApplication.Status.PENDING)
        return Response(
            {"detail": "Application received. The institution will contact you."},
            status=status.HTTP_201_CREATED,
        )


class ContentViewSet(ScopedViewSet):
    queryset = ContentItem.objects.select_related(
        "subject", "section__school_class", "uploaded_by"
    )
    serializer_class = ContentItemSerializer
    permission_classes = [IsAuthenticated, IsSameSchool, ContentUploaders]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        params = self.request.query_params
        if user.role == Roles.STUDENT:
            profile = getattr(user, "student_profile", None)
            section_id = profile.section_id if profile else None
            qs = qs.filter(Q(section__isnull=True) | Q(section_id=section_id))
        elif user.role == Roles.PARENT:
            section_ids = list(parent_children(user).values_list("section_id", flat=True))
            qs = qs.filter(Q(section__isnull=True) | Q(section_id__in=section_ids))
        if params.get("category"):
            qs = qs.filter(category=params["category"].upper())
        if params.get("subject"):
            qs = qs.filter(subject_id=params["subject"])
        if params.get("section"):
            qs = qs.filter(section_id=params["section"])
        return qs

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school, uploaded_by=self.request.user)

    def perform_update(self, serializer):
        user = self.request.user
        if user.role == Roles.TEACHER and serializer.instance.uploaded_by_id != user.id:
            raise PermissionDenied("Teachers can only edit their own uploads.")
        serializer.save()

    def perform_destroy(self, instance):
        user = self.request.user
        if user.role == Roles.TEACHER and instance.uploaded_by_id != user.id:
            raise PermissionDenied("Teachers can only remove their own uploads.")
        instance.delete()


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------


class DashboardView(APIView):
    """Role-aware stats for the home screen."""

    def get(self, request):
        user = request.user
        school = user.school
        today = timezone.localdate()
        data = {"role": user.role, "school": SchoolPublicSerializer(school).data}

        if user.role in MANAGERS:
            data.update(
                {
                    "students": StudentProfile.objects.filter(school=school).count(),
                    "teachers": TeacherProfile.objects.filter(school=school).count(),
                    "parents": ParentProfile.objects.filter(school=school).count(),
                    "sections": Section.objects.filter(school=school).count(),
                    "pending_admissions": AdmissionApplication.objects.filter(
                        school=school, status=AdmissionApplication.Status.PENDING
                    ).count(),
                    "unpublished_exams": Exam.objects.filter(
                        school=school, is_published=False
                    ).count(),
                    "notices": Notice.objects.filter(school=school).count(),
                    "content_items": ContentItem.objects.filter(school=school).count(),
                    "attendance_today": AttendanceRecord.objects.filter(
                        school=school, date=today
                    ).count(),
                }
            )
        elif user.role == Roles.TEACHER:
            sections = teacher_section_ids(user)
            data.update(
                {
                    "my_sections": len(sections),
                    "my_students": StudentProfile.objects.filter(
                        section_id__in=sections
                    ).count(),
                    "my_periods_today": RoutinePeriod.objects.filter(
                        teacher__user=user, day_of_week=today.weekday()
                    ).count(),
                    "marked_today": AttendanceRecord.objects.filter(
                        marked_by=user, date=today
                    ).count(),
                }
            )
        elif user.role in {Roles.STUDENT, Roles.PARENT}:
            student = resolve_student_for_viewer(request, request.query_params.get("student"))
            if student:
                att = AttendanceRecord.objects.filter(student=student)
                total = att.count()
                present = att.filter(status__in=["P", "L"]).count()
                avg = (
                    ExamResult.objects.filter(student=student, exam__is_published=True)
                    .aggregate(avg=Avg("marks_obtained"))
                    .get("avg")
                )
                data.update(
                    {
                        "student": StudentSerializer(student).data,
                        "attendance_percent": round(100 * present / total, 1) if total else None,
                        "published_results": ExamResult.objects.filter(
                            student=student, exam__is_published=True
                        ).count(),
                        "average_marks": round(float(avg), 1) if avg is not None else None,
                        "periods_today": RoutinePeriod.objects.filter(
                            section=student.section, day_of_week=today.weekday()
                        ).count()
                        if student.section
                        else 0,
                    }
                )
            if user.role == Roles.PARENT:
                data["children"] = StudentSerializer(parent_children(user), many=True).data
        return Response(data)
