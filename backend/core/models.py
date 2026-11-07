"""
EMS core models.

Every domain model carries a `school` foreign key. All API querysets are
filtered by the authenticated user's school, so data is never shared
between institutions (multi-tenant by row-level scoping).
"""
from django.contrib.auth.models import AbstractUser
from django.db import models


class Roles(models.TextChoices):
    ADMIN = "ADMIN", "Admin"
    PRINCIPAL = "PRINCIPAL", "Principal"
    MANAGEMENT = "MANAGEMENT", "Management"
    TEACHER = "TEACHER", "Teacher"
    PARENT = "PARENT", "Parent"
    STUDENT = "STUDENT", "Student"


# Roles allowed to upload learning content (everyone except students/parents)
CONTENT_UPLOAD_ROLES = {Roles.ADMIN, Roles.PRINCIPAL, Roles.MANAGEMENT, Roles.TEACHER}
STAFF_ROLES = {Roles.ADMIN, Roles.PRINCIPAL, Roles.MANAGEMENT, Roles.TEACHER}
MANAGER_ROLES = {Roles.ADMIN, Roles.PRINCIPAL, Roles.MANAGEMENT}


class School(models.Model):
    class Kind(models.TextChoices):
        SCHOOL = "SCHOOL", "School"
        COLLEGE = "COLLEGE", "College"
        UNIVERSITY = "UNIVERSITY", "University"

    name = models.CharField(max_length=160)
    code = models.SlugField(max_length=32, unique=True)
    kind = models.CharField(max_length=16, choices=Kind.choices, default=Kind.SCHOOL)
    address = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=80, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    logo = models.ImageField(upload_to="school_logos/", blank=True, null=True)
    accent_color = models.CharField(max_length=9, default="#E89B1C")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.code})"


class User(AbstractUser):
    """
    Custom user. `email` is globally unique and is the USERNAME_FIELD for
    Django internals; the API login accepts email OR username, always
    scoped to the selected school.
    """

    # Override AbstractUser's globally-unique username: it is unique per school
    # (see the constraint below), so the same username can exist in many schools.
    username = models.CharField(max_length=150, unique=False)
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=16, choices=Roles.choices, default=Roles.STUDENT)
    school = models.ForeignKey(
        School, on_delete=models.CASCADE, related_name="users", null=True, blank=True
    )
    phone = models.CharField(max_length=20, blank=True)
    avatar = models.ImageField(upload_to="avatars/", blank=True, null=True)
    bio = models.CharField(max_length=300, blank=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["school", "username"], name="unique_username_per_school"
            )
        ]

    @property
    def full_name(self):
        return (self.get_full_name() or self.username).strip()

    def __str__(self):
        return f"{self.full_name} [{self.role}]"


class SchoolClass(models.Model):
    """A grade / standard / semester, e.g. 'Grade 8' or 'B.Sc Sem 3'."""

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="classes")
    name = models.CharField(max_length=60)
    level = models.PositiveIntegerField(default=0, help_text="Sort order")

    class Meta:
        ordering = ["level", "name"]
        unique_together = ("school", "name")
        verbose_name_plural = "School classes"

    def __str__(self):
        return f"{self.name} — {self.school.code}"


class Section(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="sections")
    school_class = models.ForeignKey(
        SchoolClass, on_delete=models.CASCADE, related_name="sections"
    )
    name = models.CharField(max_length=20, default="A")
    room = models.CharField(max_length=40, blank=True)
    class_teacher = models.ForeignKey(
        "TeacherProfile",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="class_teacher_of",
    )

    class Meta:
        ordering = ["school_class__level", "name"]
        unique_together = ("school_class", "name")

    @property
    def label(self):
        return f"{self.school_class.name} · {self.name}"

    def __str__(self):
        return f"{self.label} — {self.school.code}"


class Subject(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="subjects")
    name = models.CharField(max_length=80)
    code = models.CharField(max_length=20, blank=True)

    class Meta:
        ordering = ["name"]
        unique_together = ("school", "name")

    def __str__(self):
        return f"{self.name} — {self.school.code}"


class TeacherProfile(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="teachers")
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="teacher_profile")
    employee_id = models.CharField(max_length=30, blank=True)
    qualification = models.CharField(max_length=120, blank=True)
    joined_on = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["user__first_name", "user__username"]

    def __str__(self):
        return f"{self.user.full_name} — {self.school.code}"


class StudentProfile(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="students")
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="student_profile")
    section = models.ForeignKey(
        Section, on_delete=models.SET_NULL, null=True, blank=True, related_name="students"
    )
    roll_no = models.PositiveIntegerField(default=0)
    admission_no = models.CharField(max_length=30, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    blood_group = models.CharField(max_length=5, blank=True)
    address = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["section__school_class__level", "roll_no"]

    def __str__(self):
        return f"{self.user.full_name} — {self.school.code}"


class ParentProfile(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="parents")
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="parent_profile")
    children = models.ManyToManyField(StudentProfile, related_name="parents", blank=True)
    occupation = models.CharField(max_length=80, blank=True)

    def __str__(self):
        return f"{self.user.full_name} — {self.school.code}"


class TeachingAssignment(models.Model):
    """Which teacher teaches which subject to which section."""

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="assignments")
    section = models.ForeignKey(Section, on_delete=models.CASCADE, related_name="assignments")
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name="assignments")
    teacher = models.ForeignKey(
        TeacherProfile, on_delete=models.CASCADE, related_name="assignments"
    )

    class Meta:
        unique_together = ("section", "subject")

    def __str__(self):
        return f"{self.section.label} / {self.subject.name} → {self.teacher.user.full_name}"


class RoutinePeriod(models.Model):
    DAYS = [
        (0, "Monday"),
        (1, "Tuesday"),
        (2, "Wednesday"),
        (3, "Thursday"),
        (4, "Friday"),
        (5, "Saturday"),
        (6, "Sunday"),
    ]

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="routine")
    section = models.ForeignKey(Section, on_delete=models.CASCADE, related_name="routine")
    day_of_week = models.PositiveSmallIntegerField(choices=DAYS)
    period_no = models.PositiveSmallIntegerField(default=1)
    start_time = models.TimeField()
    end_time = models.TimeField()
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name="routine")
    teacher = models.ForeignKey(
        TeacherProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name="routine"
    )
    room = models.CharField(max_length=40, blank=True)

    class Meta:
        ordering = ["day_of_week", "period_no"]
        unique_together = ("section", "day_of_week", "period_no")

    def __str__(self):
        return f"{self.section.label} D{self.day_of_week} P{self.period_no}"


class AttendanceRecord(models.Model):
    class Status(models.TextChoices):
        PRESENT = "P", "Present"
        ABSENT = "A", "Absent"
        LATE = "L", "Late"
        HALF_DAY = "H", "Half day"

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="attendance")
    student = models.ForeignKey(
        StudentProfile, on_delete=models.CASCADE, related_name="attendance"
    )
    section = models.ForeignKey(Section, on_delete=models.CASCADE, related_name="attendance")
    date = models.DateField()
    status = models.CharField(max_length=1, choices=Status.choices, default=Status.PRESENT)
    marked_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, related_name="attendance_marked"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date"]
        unique_together = ("student", "date")

    def __str__(self):
        return f"{self.student.user.full_name} {self.date} {self.status}"


class Exam(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="exams")
    name = models.CharField(max_length=120)
    term = models.CharField(max_length=60, blank=True)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    is_published = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, related_name="exams_created"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.name} — {self.school.code}"


class ExamResult(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="results")
    exam = models.ForeignKey(Exam, on_delete=models.CASCADE, related_name="results")
    student = models.ForeignKey(StudentProfile, on_delete=models.CASCADE, related_name="results")
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name="results")
    marks_obtained = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    max_marks = models.DecimalField(max_digits=6, decimal_places=2, default=100)
    grade = models.CharField(max_length=4, blank=True)
    remarks = models.CharField(max_length=160, blank=True)
    entered_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, related_name="results_entered"
    )

    class Meta:
        unique_together = ("exam", "student", "subject")

    def __str__(self):
        return f"{self.student.user.full_name} / {self.exam.name} / {self.subject.name}"


class Notice(models.Model):
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="notices")
    title = models.CharField(max_length=160)
    body = models.TextField()
    # Comma-separated role names the notice targets, or "ALL"
    audience = models.CharField(max_length=120, default="ALL")
    section = models.ForeignKey(
        Section, on_delete=models.SET_NULL, null=True, blank=True, related_name="notices"
    )
    is_pinned = models.BooleanField(default=False)
    attachment = models.FileField(upload_to="notice_files/", blank=True, null=True)
    created_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, related_name="notices_created"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_pinned", "-created_at"]

    def audience_roles(self):
        return [r.strip().upper() for r in self.audience.split(",") if r.strip()]

    def __str__(self):
        return f"{self.title} — {self.school.code}"


class AdmissionApplication(models.Model):
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        REVIEW = "REVIEW", "Under review"
        APPROVED = "APPROVED", "Approved"
        WAITLISTED = "WAITLISTED", "Waitlisted"
        REJECTED = "REJECTED", "Rejected"

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="admissions")
    applicant_name = models.CharField(max_length=120)
    date_of_birth = models.DateField(null=True, blank=True)
    applying_class = models.ForeignKey(
        SchoolClass, on_delete=models.SET_NULL, null=True, blank=True, related_name="admissions"
    )
    guardian_name = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    previous_school = models.CharField(max_length=160, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    notes = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="admissions_reviewed"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.applicant_name} → {self.school.code} ({self.status})"


class ContentItem(models.Model):
    """LMS content — notes, assignments, syllabus, recordings, links."""

    class Category(models.TextChoices):
        NOTES = "NOTES", "Notes"
        ASSIGNMENT = "ASSIGNMENT", "Assignment"
        SYLLABUS = "SYLLABUS", "Syllabus"
        VIDEO = "VIDEO", "Video / recording"
        LINK = "LINK", "External link"
        OTHER = "OTHER", "Other"

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="content")
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=12, choices=Category.choices, default=Category.NOTES)
    subject = models.ForeignKey(
        Subject, on_delete=models.SET_NULL, null=True, blank=True, related_name="content"
    )
    section = models.ForeignKey(
        Section, on_delete=models.SET_NULL, null=True, blank=True, related_name="content"
    )
    file = models.FileField(upload_to="content/", blank=True, null=True)
    external_url = models.URLField(blank=True)
    uploaded_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, related_name="content_uploaded"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.title} — {self.school.code}"


# LMS layer (kept in its own module, registered here so migrations see it)
from .lms_models import (  # noqa: E402,F401
    Assignment,
    Course,
    CommentVote,
    CourseFeedback,
    ForumComment,
    ForumPost,
    Lesson,
    LessonProgress,
    Module,
    PostVote,
    Reply,
    Submission,
    Thread,
)
