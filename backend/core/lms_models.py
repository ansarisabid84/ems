"""
LMS / CMS layer (Open edX-style):
Course → Module → Lesson (video / reading / file / link / quiz),
assignments with submissions, grading and feedback (incl. QR submission),
course feedback, discussions, and per-student progress.
Leaderboard points are derived from this data, not stored.
"""
from django.conf import settings
from django.db import models
from django.utils.crypto import get_random_string


def new_qr_token():
    return get_random_string(24)


class Course(models.Model):
    school = models.ForeignKey("core.School", on_delete=models.CASCADE, related_name="courses")
    title = models.CharField(max_length=160)
    code = models.CharField(max_length=30, blank=True)
    description = models.TextField(blank=True)
    subject = models.ForeignKey(
        "core.Subject", on_delete=models.SET_NULL, null=True, blank=True, related_name="courses"
    )
    # Which sections are enrolled. Empty = open to every student of the school.
    sections = models.ManyToManyField("core.Section", blank=True, related_name="courses")
    cover = models.CharField(max_length=20, default="indigo")
    is_published = models.BooleanField(default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="courses_created"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class Module(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="modules")
    title = models.CharField(max_length=160)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]


class Lesson(models.Model):
    class Kind(models.TextChoices):
        VIDEO = "VIDEO", "Video"
        READING = "READING", "Reading"
        FILE = "FILE", "File / PDF"
        LINK = "LINK", "External link"
        QUIZ = "QUIZ", "Quiz"

    module = models.ForeignKey(Module, on_delete=models.CASCADE, related_name="lessons")
    title = models.CharField(max_length=160)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.READING)
    body = models.TextField(blank=True)
    video_url = models.URLField(blank=True)
    file = models.FileField(upload_to="lessons/", blank=True, null=True)
    duration_min = models.PositiveIntegerField(default=0)
    order = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=True)
    # [{"q": str, "options": [str], "answer": int}]
    quiz = models.JSONField(default=list, blank=True)
    pass_percent = models.PositiveIntegerField(default=60)

    class Meta:
        ordering = ["order", "id"]


class LessonProgress(models.Model):
    student = models.ForeignKey(
        "core.StudentProfile", on_delete=models.CASCADE, related_name="lesson_progress"
    )
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name="progress")
    completed_at = models.DateTimeField(auto_now_add=True)
    score = models.PositiveIntegerField(null=True, blank=True)  # best quiz percentage

    class Meta:
        unique_together = ("student", "lesson")


class Assignment(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="assignments")
    title = models.CharField(max_length=160)
    instructions = models.TextField(blank=True)
    due_at = models.DateTimeField(null=True, blank=True)
    max_marks = models.PositiveIntegerField(default=10)
    qr_token = models.CharField(max_length=40, unique=True, default=new_qr_token)
    is_published = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["due_at", "-created_at"]


class Submission(models.Model):
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name="submissions")
    student = models.ForeignKey(
        "core.StudentProfile", on_delete=models.CASCADE, related_name="submissions"
    )
    text = models.TextField(blank=True)
    file = models.FileField(upload_to="submissions/", blank=True, null=True)
    link = models.URLField(blank=True)
    via_qr = models.BooleanField(default=False)
    is_late = models.BooleanField(default=False)
    submitted_at = models.DateTimeField(auto_now=True)
    marks = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    feedback = models.TextField(blank=True)
    graded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )
    graded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ("assignment", "student")
        ordering = ["-submitted_at"]


class CourseFeedback(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="feedback")
    student = models.ForeignKey(
        "core.StudentProfile", on_delete=models.CASCADE, related_name="course_feedback"
    )
    rating = models.PositiveSmallIntegerField()  # 1-5
    comment = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("course", "student")
        ordering = ["-created_at"]


class Thread(models.Model):
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="threads")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    title = models.CharField(max_length=200)
    body = models.TextField()
    is_pinned = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_pinned", "-created_at"]


class Reply(models.Model):
    thread = models.ForeignKey(Thread, on_delete=models.CASCADE, related_name="replies")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


# ---------------------------------------------------------------------------
# Community forum (institution-wide Q&A / discussion)
# ---------------------------------------------------------------------------


class ForumPost(models.Model):
    class Category(models.TextChoices):
        GENERAL = "GENERAL", "General"
        DOUBTS = "DOUBTS", "Doubts & help"
        ACADEMICS = "ACADEMICS", "Academics"
        EVENTS = "EVENTS", "Events"
        TECH = "TECH", "Tech help"
        IDEAS = "IDEAS", "Ideas & feedback"

    school = models.ForeignKey("core.School", on_delete=models.CASCADE, related_name="forum_posts")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    title = models.CharField(max_length=200)
    body = models.TextField()
    category = models.CharField(max_length=12, choices=Category.choices, default=Category.GENERAL)
    tags = models.CharField(max_length=120, blank=True)  # comma separated, lowercase
    is_pinned = models.BooleanField(default=False)
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_pinned", "-created_at"]


class ForumComment(models.Model):
    post = models.ForeignKey(ForumPost, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    body = models.TextField()
    is_answer = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_answer", "created_at"]


class PostVote(models.Model):
    post = models.ForeignKey(ForumPost, on_delete=models.CASCADE, related_name="votes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")

    class Meta:
        unique_together = ("post", "user")


class CommentVote(models.Model):
    comment = models.ForeignKey(ForumComment, on_delete=models.CASCADE, related_name="votes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")

    class Meta:
        unique_together = ("comment", "user")
