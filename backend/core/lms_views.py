"""LMS / CMS API: courses, lessons, assignments, submissions, leaderboard, grades."""
from decimal import Decimal, InvalidOperation

from django.db.models import Avg, Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .lms_models import (
    Assignment,
    Course,
    CourseFeedback,
    Lesson,
    LessonProgress,
    Module,
    Reply,
    Submission,
    Thread,
)
from .models import Roles, Section, StudentProfile, Subject
from .permissions import MANAGERS, STAFF
from .views import parent_children, resolve_student_for_viewer

POINTS_LESSON = 10
POINTS_ASSIGNMENT_MAX = 50
POINTS_ON_TIME = 5


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def request_student(request):
    """The single student whose progress the requester is looking at (or None)."""
    return resolve_student_for_viewer(request, request.query_params.get("student"))


def viewer_students(request):
    """Students whose courses the requester may see (students/parents only)."""
    user = request.user
    if user.role == Roles.STUDENT:
        p = getattr(user, "student_profile", None)
        return [p] if p else []
    if user.role == Roles.PARENT:
        kids = parent_children(user)
        sid = request.query_params.get("student")
        if sid:
            kids = kids.filter(id=sid)
        return list(kids)
    return []


def visible_courses(request):
    user = request.user
    qs = Course.objects.filter(school=user.school)
    if user.role in MANAGERS:
        return qs
    if user.role == Roles.TEACHER:
        return qs.filter(Q(is_published=True) | Q(created_by=user))
    section_ids = [s.section_id for s in viewer_students(request) if s.section_id]
    return (
        qs.filter(is_published=True)
        .filter(Q(sections__isnull=True) | Q(sections__in=section_ids))
        .distinct()
    )


def can_edit_course(user, course):
    if user.role in MANAGERS:
        return True
    return user.role == Roles.TEACHER and course.created_by_id == user.id


def require_edit(user, course):
    if not can_edit_course(user, course):
        raise PermissionDenied("You can only edit your own courses.")


def enrolled_students(course):
    qs = StudentProfile.objects.filter(school=course.school).select_related("user", "section__school_class")
    sec_ids = list(course.sections.values_list("id", flat=True))
    return qs.filter(section_id__in=sec_ids) if sec_ids else qs


def course_progress(student, course):
    if not student:
        return None
    total = Lesson.objects.filter(module__course=course, is_published=True).count()
    if not total:
        return 0
    done = LessonProgress.objects.filter(
        student=student, lesson__module__course=course, lesson__is_published=True
    ).count()
    return round(100 * done / total)


def file_url(request, f):
    if not f:
        return None
    return request.build_absolute_uri(f.url) if request else f.url


class StaffWritePermission(IsAuthenticated):
    """Read for everyone authenticated, write for staff only (object checks in views)."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return True
        # Some actions (submit, complete, rate…) are open to students; the view checks the role.
        if getattr(view, "action", None) in getattr(view, "open_actions", ()):
            return True
        return request.user.role in STAFF


# ---------------------------------------------------------------------------
# Serializers
# ---------------------------------------------------------------------------


class LessonBriefSerializer(serializers.ModelSerializer):
    completed = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = ["id", "title", "kind", "duration_min", "order", "is_published", "completed"]

    def get_completed(self, obj):
        return obj.id in self.context.get("done_ids", set())


class CourseSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source="subject.name", read_only=True, default=None)
    section_labels = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)
    lesson_count = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()
    rating_avg = serializers.SerializerMethodField()
    rating_count = serializers.SerializerMethodField()
    can_edit = serializers.SerializerMethodField()
    modules = serializers.SerializerMethodField()
    sections = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Section.objects.all(), required=False
    )

    class Meta:
        model = Course
        fields = [
            "id", "title", "code", "description", "subject", "subject_name", "sections",
            "section_labels", "cover", "is_published", "created_by_name", "created_at",
            "lesson_count", "progress", "rating_avg", "rating_count", "can_edit", "modules",
        ]
        read_only_fields = ["id", "created_at"]

    def validate_sections(self, value):
        school = self.context["request"].user.school
        if any(s.school_id != school.id for s in value):
            raise serializers.ValidationError("Invalid section.")
        return value

    def validate_subject(self, value):
        if value and value.school_id != self.context["request"].user.school_id:
            raise serializers.ValidationError("Invalid subject.")
        return value

    def get_section_labels(self, obj):
        return [s.label for s in obj.sections.all()]

    def get_lesson_count(self, obj):
        return Lesson.objects.filter(module__course=obj, is_published=True).count()

    def get_progress(self, obj):
        return course_progress(self.context.get("student"), obj)

    def _ratings(self, obj):
        return CourseFeedback.objects.filter(course=obj).aggregate(a=Avg("rating"), c=Count("id"))

    def get_rating_avg(self, obj):
        a = self._ratings(obj)["a"]
        return round(a, 1) if a else None

    def get_rating_count(self, obj):
        return self._ratings(obj)["c"]

    def get_can_edit(self, obj):
        return can_edit_course(self.context["request"].user, obj)

    def get_modules(self, obj):
        if not self.context.get("detail"):
            return None
        staff = self.context["request"].user.role in STAFF
        student = self.context.get("student")
        done = set()
        if student:
            done = set(
                LessonProgress.objects.filter(student=student, lesson__module__course=obj)
                .values_list("lesson_id", flat=True)
            )
        out = []
        for m in obj.modules.all():
            lessons = m.lessons.all() if staff else m.lessons.filter(is_published=True)
            out.append(
                {
                    "id": m.id,
                    "title": m.title,
                    "order": m.order,
                    "lessons": LessonBriefSerializer(
                        lessons, many=True, context={"done_ids": done}
                    ).data,
                }
            )
        return out


class ModuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Module
        fields = ["id", "course", "title", "order"]


def validate_quiz(quiz):
    if not isinstance(quiz, list):
        raise serializers.ValidationError("Quiz must be a list of questions.")
    for i, q in enumerate(quiz, 1):
        if not isinstance(q, dict) or not str(q.get("q", "")).strip():
            raise serializers.ValidationError(f"Question {i} needs text.")
        opts = q.get("options")
        if not isinstance(opts, list) or len(opts) < 2 or not all(str(o).strip() for o in opts):
            raise serializers.ValidationError(f"Question {i} needs at least two filled options.")
        ans = q.get("answer")
        if not isinstance(ans, int) or isinstance(ans, bool) or not 0 <= ans < len(opts):
            raise serializers.ValidationError(f"Question {i} needs a valid correct answer.")
    return quiz


class LessonSerializer(serializers.ModelSerializer):
    course = serializers.IntegerField(source="module.course_id", read_only=True)
    file_url = serializers.SerializerMethodField()
    completed = serializers.SerializerMethodField()
    score = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = [
            "id", "module", "course", "title", "kind", "body", "video_url", "file_url",
            "duration_min", "order", "is_published", "quiz", "pass_percent", "completed", "score",
        ]
        read_only_fields = ["id"]

    def validate_quiz(self, value):
        return validate_quiz(value)

    def validate_module(self, value):
        require_edit(self.context["request"].user, value.course)
        if value.course.school_id != self.context["request"].user.school_id:
            raise serializers.ValidationError("Invalid module.")
        return value

    def get_file_url(self, obj):
        return file_url(self.context.get("request"), obj.file)

    def _progress(self, obj):
        student = self.context.get("student")
        if not student:
            return None
        return LessonProgress.objects.filter(student=student, lesson=obj).first()

    def get_completed(self, obj):
        return self._progress(obj) is not None

    def get_score(self, obj):
        p = self._progress(obj)
        return p.score if p else None

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if self.context["request"].user.role not in STAFF:
            # students/parents never receive the answer key
            data["quiz"] = [{"q": q["q"], "options": q["options"]} for q in instance.quiz]
        return data


class SubmissionSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.user.full_name", read_only=True)
    roll_no = serializers.IntegerField(source="student.roll_no", read_only=True)
    file_url = serializers.SerializerMethodField()
    graded_by_name = serializers.CharField(source="graded_by.full_name", read_only=True, default=None)

    class Meta:
        model = Submission
        fields = [
            "id", "assignment", "student", "student_name", "roll_no", "text", "file_url", "link",
            "via_qr", "is_late", "submitted_at", "marks", "feedback", "graded_at", "graded_by_name",
        ]

    def get_file_url(self, obj):
        return file_url(self.context.get("request"), obj.file)


class AssignmentSerializer(serializers.ModelSerializer):
    course_title = serializers.CharField(source="course.title", read_only=True)
    submissions_count = serializers.SerializerMethodField()
    graded_count = serializers.SerializerMethodField()
    my_submission = serializers.SerializerMethodField()
    qr_token = serializers.SerializerMethodField()

    class Meta:
        model = Assignment
        fields = [
            "id", "course", "course_title", "title", "instructions", "due_at", "max_marks",
            "is_published", "created_at", "qr_token", "submissions_count", "graded_count",
            "my_submission",
        ]
        read_only_fields = ["id", "created_at"]

    def validate_course(self, value):
        require_edit(self.context["request"].user, value)
        return value

    def _staff(self):
        return self.context["request"].user.role in STAFF

    def get_qr_token(self, obj):
        return obj.qr_token if self._staff() else None

    def get_submissions_count(self, obj):
        return obj.submissions.count() if self._staff() else None

    def get_graded_count(self, obj):
        return obj.submissions.exclude(marks__isnull=True).count() if self._staff() else None

    def get_my_submission(self, obj):
        student = self.context.get("student")
        if not student:
            return None
        sub = obj.submissions.filter(student=student).first()
        return SubmissionSerializer(sub, context=self.context).data if sub else None


class ReplySerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.full_name", read_only=True)
    author_role = serializers.CharField(source="author.role", read_only=True)

    class Meta:
        model = Reply
        fields = ["id", "thread", "body", "author_name", "author_role", "created_at"]
        read_only_fields = ["id", "thread", "created_at"]


class ThreadSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.full_name", read_only=True)
    author_role = serializers.CharField(source="author.role", read_only=True)
    replies_count = serializers.SerializerMethodField()
    replies = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = Thread
        fields = [
            "id", "course", "title", "body", "is_pinned", "author_name", "author_role",
            "created_at", "replies_count", "replies", "can_delete",
        ]
        read_only_fields = ["id", "created_at", "is_pinned"]

    def get_replies_count(self, obj):
        return obj.replies.count()

    def get_replies(self, obj):
        if not self.context.get("detail"):
            return None
        return ReplySerializer(obj.replies.select_related("author"), many=True).data

    def get_can_delete(self, obj):
        u = self.context["request"].user
        return obj.author_id == u.id or u.role in MANAGERS


# ---------------------------------------------------------------------------
# Course / module / lesson
# ---------------------------------------------------------------------------


class CourseViewSet(viewsets.ModelViewSet):
    serializer_class = CourseSerializer
    permission_classes = [StaffWritePermission]
    open_actions = ("feedback",)

    def get_queryset(self):
        qs = visible_courses(self.request).select_related("subject", "created_by").prefetch_related(
            "sections__school_class", "modules"
        )
        p = self.request.query_params
        if p.get("mine") and self.request.user.role == Roles.TEACHER:
            qs = qs.filter(created_by=self.request.user)
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["student"] = request_student(self.request)
        ctx["detail"] = self.action == "retrieve"
        return ctx

    def perform_create(self, serializer):
        serializer.save(school=self.request.user.school, created_by=self.request.user)

    def perform_update(self, serializer):
        require_edit(self.request.user, serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        require_edit(self.request.user, instance)
        instance.delete()

    @action(detail=True, methods=["get", "post"])
    def feedback(self, request, pk=None):
        course = self.get_object()
        if request.method == "POST":
            if request.user.role != Roles.STUDENT:
                raise PermissionDenied("Only students can rate a course.")
            try:
                rating = int(request.data.get("rating"))
            except (TypeError, ValueError):
                raise ValidationError("rating must be 1-5.")
            if not 1 <= rating <= 5:
                raise ValidationError("rating must be 1-5.")
            CourseFeedback.objects.update_or_create(
                course=course,
                student=request.user.student_profile,
                defaults={"rating": rating, "comment": (request.data.get("comment") or "")[:1000]},
            )
        rows = CourseFeedback.objects.filter(course=course).select_related("student__user")
        mine = None
        stu = request_student(request)
        if stu:
            m = rows.filter(student=stu).first()
            mine = {"rating": m.rating, "comment": m.comment} if m else None
        # Students stay anonymous to each other; staff see names.
        staff = request.user.role in STAFF
        agg = rows.aggregate(a=Avg("rating"), c=Count("id"))
        dist = {str(i): rows.filter(rating=i).count() for i in range(1, 6)}
        return Response(
            {
                "average": round(agg["a"], 2) if agg["a"] else None,
                "count": agg["c"],
                "distribution": dist,
                "mine": mine,
                "items": [
                    {
                        "rating": r.rating,
                        "comment": r.comment,
                        "student": r.student.user.full_name if staff else None,
                        "created_at": r.created_at,
                    }
                    for r in rows
                    if r.comment
                ],
            }
        )

    @action(detail=True, methods=["get"])
    def gradebook(self, request, pk=None):
        if request.user.role not in STAFF:
            raise PermissionDenied()
        course = self.get_object()
        assignments = list(course.assignments.filter(is_published=True).order_by("created_at"))
        students = list(enrolled_students(course))
        subs = {
            (s.assignment_id, s.student_id): s
            for s in Submission.objects.filter(assignment__in=assignments)
        }
        lesson_total = Lesson.objects.filter(module__course=course, is_published=True).count()
        done = {}
        for sid, n in (
            LessonProgress.objects.filter(lesson__module__course=course, lesson__is_published=True)
            .values_list("student_id").annotate(n=Count("id"))
        ):
            done[sid] = n
        rows = []
        for st in students:
            marks, pcts = {}, []
            for a in assignments:
                s = subs.get((a.id, st.id))
                if s is None:
                    marks[str(a.id)] = None
                else:
                    marks[str(a.id)] = {
                        "marks": float(s.marks) if s.marks is not None else None,
                        "late": s.is_late,
                        "submission": s.id,
                    }
                    if s.marks is not None and a.max_marks:
                        pcts.append(100 * float(s.marks) / a.max_marks)
            rows.append(
                {
                    "student": st.id,
                    "name": st.user.full_name,
                    "roll_no": st.roll_no,
                    "section": st.section.label if st.section else None,
                    "progress": round(100 * done.get(st.id, 0) / lesson_total) if lesson_total else 0,
                    "marks": marks,
                    "average": round(sum(pcts) / len(pcts), 1) if pcts else None,
                }
            )
        progresses = [r["progress"] for r in rows]
        agg = CourseFeedback.objects.filter(course=course).aggregate(a=Avg("rating"))
        return Response(
            {
                "assignments": [{"id": a.id, "title": a.title, "max_marks": a.max_marks} for a in assignments],
                "rows": rows,
                "stats": {
                    "enrolled": len(rows),
                    "avg_progress": round(sum(progresses) / len(progresses)) if progresses else 0,
                    "completed": sum(1 for p in progresses if p == 100),
                    "submissions": len(subs),
                    "to_grade": sum(1 for s in subs.values() if s.marks is None),
                    "rating": round(agg["a"], 2) if agg["a"] else None,
                },
            }
        )

    @action(detail=True, methods=["get"])
    def certificate(self, request, pk=None):
        course = self.get_object()
        stu = request_student(request)
        if not stu:
            raise ValidationError("Certificates are issued to students.")
        if course_progress(stu, course) != 100:
            raise ValidationError("Complete every lesson to earn the certificate.")
        last = (
            LessonProgress.objects.filter(student=stu, lesson__module__course=course)
            .order_by("-completed_at").first()
        )
        return Response(
            {
                "student": stu.user.full_name,
                "course": course.title,
                "school": request.user.school.name,
                "instructor": course.created_by.full_name if course.created_by else None,
                "date": (last.completed_at if last else timezone.now()).date(),
                "id": f"EMS-{course.id:04d}-{stu.id:05d}",
            }
        )


class ModuleViewSet(viewsets.ModelViewSet):
    serializer_class = ModuleSerializer
    permission_classes = [StaffWritePermission]

    def get_queryset(self):
        qs = Module.objects.filter(course__in=visible_courses(self.request))
        if self.request.query_params.get("course"):
            qs = qs.filter(course_id=self.request.query_params["course"])
        return qs

    def perform_create(self, serializer):
        require_edit(self.request.user, serializer.validated_data["course"])
        if serializer.validated_data["course"].school_id != self.request.user.school_id:
            raise PermissionDenied()
        serializer.save()

    def perform_update(self, serializer):
        require_edit(self.request.user, serializer.instance.course)
        serializer.save(course=serializer.instance.course)

    def perform_destroy(self, instance):
        require_edit(self.request.user, instance.course)
        instance.delete()


class LessonViewSet(viewsets.ModelViewSet):
    serializer_class = LessonSerializer
    permission_classes = [StaffWritePermission]
    open_actions = ("complete", "uncomplete", "attempt")

    def get_queryset(self):
        qs = Lesson.objects.filter(module__course__in=visible_courses(self.request)).select_related(
            "module"
        )
        if self.request.user.role not in STAFF:
            qs = qs.filter(is_published=True)
        if self.request.query_params.get("course"):
            qs = qs.filter(module__course_id=self.request.query_params["course"])
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["student"] = request_student(self.request)
        return ctx

    def perform_update(self, serializer):
        require_edit(self.request.user, serializer.instance.module.course)
        serializer.save()

    def perform_destroy(self, instance):
        require_edit(self.request.user, instance.module.course)
        instance.delete()

    @action(detail=True, methods=["post"], url_path="upload")
    def upload(self, request, pk=None):
        lesson = self.get_object()
        require_edit(request.user, lesson.module.course)
        f = request.FILES.get("file")
        if not f:
            raise ValidationError("file is required.")
        lesson.file = f
        lesson.save(update_fields=["file"])
        return Response(self.get_serializer(lesson).data)

    def _student_only(self, request):
        if request.user.role != Roles.STUDENT or not hasattr(request.user, "student_profile"):
            raise PermissionDenied("Only students can record progress.")
        return request.user.student_profile

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        lesson = self.get_object()
        student = self._student_only(request)
        if lesson.kind == Lesson.Kind.QUIZ:
            raise ValidationError("Pass the quiz to complete this lesson.")
        LessonProgress.objects.get_or_create(student=student, lesson=lesson)
        return Response({"completed": True})

    @action(detail=True, methods=["post"])
    def uncomplete(self, request, pk=None):
        lesson = self.get_object()
        student = self._student_only(request)
        LessonProgress.objects.filter(student=student, lesson=lesson).delete()
        return Response({"completed": False})

    @action(detail=True, methods=["post"])
    def attempt(self, request, pk=None):
        lesson = self.get_object()
        student = self._student_only(request)
        if lesson.kind != Lesson.Kind.QUIZ or not lesson.quiz:
            raise ValidationError("This lesson has no quiz.")
        answers = request.data.get("answers")
        if not isinstance(answers, list) or len(answers) != len(lesson.quiz):
            raise ValidationError("Answer every question.")
        key = [q["answer"] for q in lesson.quiz]
        correct = sum(1 for a, k in zip(answers, key) if a == k)
        pct = round(100 * correct / len(key))
        passed = pct >= lesson.pass_percent
        prog = LessonProgress.objects.filter(student=student, lesson=lesson).first()
        if passed and not prog:
            LessonProgress.objects.create(student=student, lesson=lesson, score=pct)
        elif prog and (prog.score is None or pct > prog.score):
            prog.score = pct
            prog.save(update_fields=["score"])
        return Response(
            {"score": pct, "correct": correct, "total": len(key), "passed": passed, "key": key}
        )


# ---------------------------------------------------------------------------
# Assignments & submissions (incl. QR)
# ---------------------------------------------------------------------------


def do_submit(request, assignment, via_qr):
    user = request.user
    if user.role != Roles.STUDENT or not hasattr(user, "student_profile"):
        raise PermissionDenied("Only students can submit assignments.")
    student = user.student_profile
    if not assignment.is_published:
        raise PermissionDenied("This assignment is not open.")
    existing = Submission.objects.filter(assignment=assignment, student=student).first()
    if existing and existing.marks is not None:
        raise ValidationError("This submission is already graded and can't be changed.")
    text = (request.data.get("text") or "").strip()
    link = (request.data.get("link") or "").strip()
    f = request.FILES.get("file")
    if not (text or link or f or (existing and existing.file)):
        raise ValidationError("Add some text, a link or a file.")
    sub = existing or Submission(assignment=assignment, student=student)
    sub.text, sub.link = text, link
    if f:
        sub.file = f
    sub.via_qr = via_qr
    sub.is_late = bool(assignment.due_at and timezone.now() > assignment.due_at)
    sub.save()
    return sub


def check_course_access(request, course):
    if not visible_courses(request).filter(id=course.id).exists():
        raise PermissionDenied("You are not enrolled in this course.")


class AssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = AssignmentSerializer
    permission_classes = [StaffWritePermission]
    open_actions = ("submit",)

    def get_queryset(self):
        qs = Assignment.objects.filter(course__in=visible_courses(self.request)).select_related("course")
        if self.request.user.role not in STAFF:
            qs = qs.filter(is_published=True)
        p = self.request.query_params
        if p.get("course"):
            qs = qs.filter(course_id=p["course"])
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["student"] = request_student(self.request)
        return ctx

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def perform_update(self, serializer):
        require_edit(self.request.user, serializer.instance.course)
        serializer.save()

    def perform_destroy(self, instance):
        require_edit(self.request.user, instance.course)
        instance.delete()

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        sub = do_submit(request, self.get_object(), via_qr=False)
        return Response(SubmissionSerializer(sub, context={"request": request}).data, status=201)

    @action(detail=True, methods=["get"])
    def submissions(self, request, pk=None):
        a = self.get_object()
        if request.user.role not in STAFF:
            raise PermissionDenied()
        subs = a.submissions.select_related("student__user", "graded_by")
        submitted = {s.student_id for s in subs}
        missing = [
            {"id": st.id, "name": st.user.full_name, "roll_no": st.roll_no}
            for st in enrolled_students(a.course)
            if st.id not in submitted
        ]
        return Response(
            {
                "assignment": AssignmentSerializer(a, context=self.get_serializer_context()).data,
                "submissions": SubmissionSerializer(subs, many=True, context={"request": request}).data,
                "missing": missing,
            }
        )

    @action(detail=True, methods=["post"])
    def regenerate_qr(self, request, pk=None):
        a = self.get_object()
        require_edit(request.user, a.course)
        from .lms_models import new_qr_token

        a.qr_token = new_qr_token()
        a.save(update_fields=["qr_token"])
        return Response({"qr_token": a.qr_token})


class SubmissionViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = SubmissionSerializer

    def get_queryset(self):
        user = self.request.user
        qs = Submission.objects.filter(assignment__course__school=user.school).select_related(
            "student__user", "graded_by"
        )
        if user.role in STAFF:
            if user.role == Roles.TEACHER:
                qs = qs.filter(assignment__course__created_by=user)
        else:
            qs = qs.filter(student__in=viewer_students(self.request))
        if self.request.query_params.get("assignment"):
            qs = qs.filter(assignment_id=self.request.query_params["assignment"])
        return qs

    @action(detail=True, methods=["patch"])
    def grade(self, request, pk=None):
        sub = self.get_object()
        if request.user.role not in STAFF:
            raise PermissionDenied()
        require_edit(request.user, sub.assignment.course)
        raw = request.data.get("marks")
        if raw in (None, ""):
            sub.marks = None
        else:
            try:
                marks = Decimal(str(raw))
            except InvalidOperation:
                raise ValidationError("marks must be a number.")
            if marks < 0 or marks > sub.assignment.max_marks:
                raise ValidationError(f"Marks must be between 0 and {sub.assignment.max_marks}.")
            sub.marks = marks
        sub.feedback = (request.data.get("feedback") or "")[:2000]
        sub.graded_by = request.user if sub.marks is not None else None
        sub.graded_at = timezone.now() if sub.marks is not None else None
        sub.save()
        return Response(SubmissionSerializer(sub, context={"request": request}).data)


class QRAssignmentView(APIView):
    """Scanning an assignment's QR code lands here: resolve it, then submit."""

    def _get(self, request, token):
        a = get_object_or_404(Assignment, qr_token=token, course__school=request.user.school)
        check_course_access(request, a.course)
        return a

    def get(self, request, token):
        a = self._get(request, token)
        ctx = {"request": request, "student": request_student(request)}
        return Response(AssignmentSerializer(a, context=ctx).data)

    def post(self, request, token):
        a = self._get(request, token)
        sub = do_submit(request, a, via_qr=True)
        return Response(SubmissionSerializer(sub, context={"request": request}).data, status=201)


# ---------------------------------------------------------------------------
# Discussion
# ---------------------------------------------------------------------------


class ThreadViewSet(viewsets.ModelViewSet):
    serializer_class = ThreadSerializer
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        qs = Thread.objects.filter(course__in=visible_courses(self.request)).select_related("author")
        if self.request.query_params.get("course"):
            qs = qs.filter(course_id=self.request.query_params["course"])
        return qs

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["detail"] = self.action == "retrieve"
        return ctx

    def perform_create(self, serializer):
        if self.request.user.role == Roles.PARENT:
            raise PermissionDenied("Parents can read discussions but not post.")
        course = serializer.validated_data["course"]
        check_course_access(self.request, course)
        serializer.save(author=self.request.user)

    def perform_destroy(self, instance):
        u = self.request.user
        if instance.author_id != u.id and u.role not in MANAGERS:
            raise PermissionDenied()
        instance.delete()

    @action(detail=True, methods=["post"])
    def reply(self, request, pk=None):
        thread = self.get_object()
        if request.user.role == Roles.PARENT:
            raise PermissionDenied("Parents can read discussions but not post.")
        body = (request.data.get("body") or "").strip()
        if not body:
            raise ValidationError("Write a reply first.")
        r = Reply.objects.create(thread=thread, author=request.user, body=body[:3000])
        return Response(ReplySerializer(r).data, status=201)

    @action(detail=True, methods=["post"])
    def pin(self, request, pk=None):
        thread = self.get_object()
        if not can_edit_course(request.user, thread.course):
            raise PermissionDenied()
        thread.is_pinned = not thread.is_pinned
        thread.save(update_fields=["is_pinned"])
        return Response({"is_pinned": thread.is_pinned})


# ---------------------------------------------------------------------------
# Leaderboard, grades, summary
# ---------------------------------------------------------------------------


def compute_points(students, course_ids=None):
    """points = 10/lesson + quiz bonus (score/10) + assignment marks (up to 50) + 5 on-time."""
    ids = [s.id for s in students]
    stats = {i: {"points": 0, "lessons": 0, "pcts": []} for i in ids}
    lp = LessonProgress.objects.filter(student_id__in=ids)
    if course_ids is not None:
        lp = lp.filter(lesson__module__course_id__in=course_ids)
    for p in lp:
        st = stats[p.student_id]
        st["lessons"] += 1
        st["points"] += POINTS_LESSON + (p.score or 0) // 10
    subs = Submission.objects.filter(student_id__in=ids).select_related("assignment")
    if course_ids is not None:
        subs = subs.filter(assignment__course_id__in=course_ids)
    for s in subs:
        st = stats[s.student_id]
        if not s.is_late:
            st["points"] += POINTS_ON_TIME
        if s.marks is not None and s.assignment.max_marks:
            pct = float(s.marks) / s.assignment.max_marks
            st["pcts"].append(100 * pct)
            st["points"] += round(pct * POINTS_ASSIGNMENT_MAX)
    return stats


class LeaderboardView(APIView):
    def get(self, request):
        user = request.user
        me = request_student(request)
        scope = request.query_params.get("scope") or ("class" if (me and me.section_id) else "school")
        course_id = request.query_params.get("course")
        qs = StudentProfile.objects.filter(school=user.school).select_related("user", "section__school_class")
        if scope == "class" and me and me.section_id:
            qs = qs.filter(section_id=me.section_id)
        elif request.query_params.get("section"):
            qs = qs.filter(section_id=request.query_params["section"])
        course_ids = None
        if course_id:
            course = get_object_or_404(visible_courses(request), id=course_id)
            course_ids = [course.id]
            qs = enrolled_students(course).filter(id__in=qs.values_list("id", flat=True))
        students = list(qs)
        stats = compute_points(students, course_ids)
        rows = []
        for st in students:
            s = stats[st.id]
            rows.append(
                {
                    "student": st.id,
                    "user": st.user_id,
                    "avatar": file_url(request, st.user.avatar),
                    "name": st.user.full_name,
                    "section": st.section.label if st.section else None,
                    "points": s["points"],
                    "level": s["points"] // 100 + 1,
                    "lessons": s["lessons"],
                    "avg": round(sum(s["pcts"]) / len(s["pcts"]), 1) if s["pcts"] else None,
                    "is_me": bool(me and me.id == st.id),
                }
            )
        rows.sort(key=lambda r: (-r["points"], r["name"]))
        rank, prev = 0, None
        for i, r in enumerate(rows, 1):
            if r["points"] != prev:
                rank, prev = i, r["points"]
            r["rank"] = rank
        mine = next((r for r in rows if r["is_me"]), None)
        return Response({"scope": scope, "rows": rows[:50], "me": mine, "total": len(rows)})


class MyGradesView(APIView):
    def get(self, request):
        stu = request_student(request)
        if not stu:
            raise ValidationError("No student selected.")
        courses = visible_courses(request)
        if request.user.role in STAFF:
            courses = courses.filter(id__in=enrolled_courses_ids(stu))
        out, all_pcts = [], []
        for c in courses.filter(is_published=True):
            items, pcts = [], []
            for a in c.assignments.filter(is_published=True).order_by("created_at"):
                s = a.submissions.filter(student=stu).first()
                if s and s.marks is not None and a.max_marks:
                    pcts.append(100 * float(s.marks) / a.max_marks)
                items.append(
                    {
                        "id": a.id,
                        "title": a.title,
                        "max_marks": a.max_marks,
                        "due_at": a.due_at,
                        "status": "graded" if s and s.marks is not None else "submitted" if s else "missing",
                        "marks": float(s.marks) if s and s.marks is not None else None,
                        "feedback": s.feedback if s else "",
                        "late": s.is_late if s else False,
                        "submitted_at": s.submitted_at if s else None,
                    }
                )
            all_pcts += pcts
            out.append(
                {
                    "course": c.id,
                    "title": c.title,
                    "progress": course_progress(stu, c),
                    "average": round(sum(pcts) / len(pcts), 1) if pcts else None,
                    "items": items,
                }
            )
        return Response(
            {
                "student": stu.user.full_name,
                "overall": round(sum(all_pcts) / len(all_pcts), 1) if all_pcts else None,
                "courses": out,
            }
        )


def enrolled_courses_ids(stu):
    return Course.objects.filter(
        Q(sections__isnull=True) | Q(sections=stu.section_id), school=stu.school
    ).values_list("id", flat=True)


def learning_streak(student):
    """Consecutive days (ending today or yesterday) with a lesson completed or a submission."""
    import datetime as _dt

    days = set()
    for dt in LessonProgress.objects.filter(student=student).values_list("completed_at", flat=True):
        days.add(timezone.localtime(dt).date())
    for dt in Submission.objects.filter(student=student).values_list("submitted_at", flat=True):
        days.add(timezone.localtime(dt).date())
    today = timezone.localdate()
    cur = today if today in days else today - _dt.timedelta(days=1)
    n = 0
    while cur in days:
        n += 1
        cur -= _dt.timedelta(days=1)
    return n


def compute_badges(student, rank=None, class_size=None):
    from .lms_models import ForumComment, ForumPost

    lessons = LessonProgress.objects.filter(student=student)
    n_lessons = lessons.count()
    quiz_ace = lessons.filter(score=100).exists()
    on_time = Submission.objects.filter(student=student, is_late=False).count()
    graded_hi = any(
        s.marks is not None and s.assignment.max_marks and float(s.marks) / s.assignment.max_marks >= 0.9
        for s in Submission.objects.filter(student=student, marks__isnull=False).select_related("assignment")
    )
    completed = sum(
        1
        for c in Course.objects.filter(school=student.school, is_published=True).filter(
            Q(sections__isnull=True) | Q(sections=student.section_id)
        ).distinct()
        if course_progress(student, c) == 100
    )
    forum = (
        ForumPost.objects.filter(author=student.user).count()
        + ForumComment.objects.filter(author=student.user).count()
    )
    streak = learning_streak(student)
    return [
        {"key": "first", "title": "First step", "desc": "Complete your first lesson", "icon": "play", "earned": n_lessons >= 1},
        {"key": "scholar", "title": "Scholar", "desc": "Complete 10 lessons", "icon": "book", "earned": n_lessons >= 10},
        {"key": "quiz", "title": "Quiz ace", "desc": "Score 100% on a quiz", "icon": "award", "earned": quiz_ace},
        {"key": "ontime", "title": "Punctual", "desc": "Submit 3 assignments on time", "icon": "clock", "earned": on_time >= 3},
        {"key": "high", "title": "High achiever", "desc": "Score 90%+ on an assignment", "icon": "star", "earned": graded_hi},
        {"key": "grad", "title": "Course graduate", "desc": "Finish a whole course", "icon": "checkCircle", "earned": completed >= 1},
        {"key": "streak", "title": "On fire", "desc": "Learn 3 days in a row", "icon": "flame", "earned": streak >= 3},
        {"key": "top", "title": "Podium", "desc": "Reach the top 3 in your class", "icon": "trophy", "earned": bool(rank and rank <= 3 and (class_size or 0) > 3)},
        {"key": "voice", "title": "Community voice", "desc": "Join the community forum", "icon": "message", "earned": forum >= 1},
    ]


def activity_series(student=None, days=14, course_ids=None):
    """Daily lessons completed + submissions for the last N days (for charts)."""
    import datetime as _dt

    today = timezone.localdate()
    start = today - _dt.timedelta(days=days - 1)
    lp = LessonProgress.objects.filter(completed_at__date__gte=start)
    sb = Submission.objects.filter(submitted_at__date__gte=start)
    if student:
        lp, sb = lp.filter(student=student), sb.filter(student=student)
    if course_ids is not None:
        lp = lp.filter(lesson__module__course_id__in=course_ids)
        sb = sb.filter(assignment__course_id__in=course_ids)
    lessons, subs = {}, {}
    for dt in lp.values_list("completed_at", flat=True):
        d = timezone.localtime(dt).date()
        lessons[d] = lessons.get(d, 0) + 1
    for dt in sb.values_list("submitted_at", flat=True):
        d = timezone.localtime(dt).date()
        subs[d] = subs.get(d, 0) + 1
    out = []
    for i in range(days):
        d = start + _dt.timedelta(days=i)
        out.append({"date": d.isoformat(), "label": d.strftime("%d %b"), "lessons": lessons.get(d, 0), "submissions": subs.get(d, 0)})
    return out


class LmsSummaryView(APIView):
    """Home-screen widgets: continue learning, deadlines, points / grading queue."""

    def get(self, request):
        user = request.user
        now = timezone.now()
        data = {"role": user.role}
        courses = visible_courses(request).filter(is_published=True)
        if user.role in STAFF:
            mine = Course.objects.filter(school=user.school)
            if user.role == Roles.TEACHER:
                mine = mine.filter(created_by=user)
            data["courses"] = mine.count()
            data["to_grade"] = Submission.objects.filter(
                assignment__course__in=mine, marks__isnull=True
            ).count()
            data["open_assignments"] = Assignment.objects.filter(
                course__in=mine, due_at__gte=now
            ).count()
            return Response(data)
        stu = request_student(request)
        if not stu:
            return Response(data)
        cont = []
        for c in courses:
            pr = course_progress(stu, c)
            if pr is not None and pr < 100:
                cont.append({"id": c.id, "title": c.title, "cover": c.cover, "progress": pr})
        cont.sort(key=lambda x: -x["progress"])
        done_ids = set(Submission.objects.filter(student=stu).values_list("assignment_id", flat=True))
        due = [
            {
                "id": a.id,
                "title": a.title,
                "course": a.course.title,
                "course_id": a.course_id,
                "due_at": a.due_at,
                "qr_token": None,
            }
            for a in Assignment.objects.filter(
                course__in=courses, is_published=True, due_at__isnull=False
            )
            .exclude(id__in=done_ids)
            .select_related("course")
            .order_by("due_at")[:5]
        ]
        # points + class rank
        classmates = StudentProfile.objects.filter(school=user.school, section_id=stu.section_id) if stu.section_id else StudentProfile.objects.filter(id=stu.id)
        stats = compute_points(list(classmates))
        my = stats[stu.id]["points"]
        rank = 1 + sum(1 for k, v in stats.items() if v["points"] > my)
        data.update(
            {
                "continue": cont[:4],
                "due": due,
                "points": my,
                "level": my // 100 + 1,
                "level_progress": my % 100,
                "rank": rank,
                "class_size": len(stats),
                "streak": learning_streak(stu),
                "badges": compute_badges(stu, rank, len(stats)),
                "activity": activity_series(stu),
            }
        )
        return Response(data)
