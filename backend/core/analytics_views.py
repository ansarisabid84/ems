"""Public profiles and chart data for dashboards."""
import datetime

from django.db.models import Avg, Count
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from .lms_models import Course, CourseFeedback, ForumComment, ForumPost, Lesson, LessonProgress, Submission
from .lms_views import (
    activity_series,
    compute_badges,
    compute_points,
    course_progress,
    enrolled_students,
    learning_streak,
)
from .models import AttendanceRecord, Roles, SchoolClass, StudentProfile, User
from .permissions import MANAGERS, STAFF
from .views import teacher_section_ids


def abs_url(request, f):
    return request.build_absolute_uri(f.url) if f else None


class ProfileView(APIView):
    """Public profile of anyone in your institution (contact details only for staff / self)."""

    def get(self, request, pk):
        user = request.user
        target = get_object_or_404(User, pk=pk, school=user.school, is_active=True)
        private_ok = target.id == user.id or user.role in STAFF
        data = {
            "id": target.id,
            "name": target.full_name,
            "role": target.role,
            "avatar": abs_url(request, target.avatar),
            "bio": target.bio,
            "joined": target.date_joined.date(),
            "email": target.email if private_ok else None,
            "phone": target.phone if private_ok else None,
            "is_me": target.id == user.id,
        }
        posts = ForumPost.objects.filter(author=target).count()
        comments = ForumComment.objects.filter(author=target)
        data["forum"] = {"posts": posts, "replies": comments.count(), "answers": comments.filter(is_answer=True).count()}

        if target.role == Roles.STUDENT and hasattr(target, "student_profile"):
            st = target.student_profile
            mates = list(StudentProfile.objects.filter(school=user.school, section_id=st.section_id)) if st.section_id else [st]
            stats = compute_points(mates)
            pts = stats[st.id]["points"]
            rank = 1 + sum(1 for v in stats.values() if v["points"] > pts)
            data["student"] = {
                "section": st.section.label if st.section else None,
                "roll_no": st.roll_no,
                "points": pts,
                "level": pts // 100 + 1,
                "rank": rank,
                "class_size": len(mates),
                "lessons": stats[st.id]["lessons"],
                "streak": learning_streak(st),
                "badges": compute_badges(st, rank, len(mates)),
                "activity": activity_series(st),
            }
        if target.role == Roles.TEACHER:
            courses = Course.objects.filter(school=user.school, created_by=target)
            if user.role not in MANAGERS and target.id != user.id:
                courses = courses.filter(is_published=True)
            rows = []
            for c in courses:
                agg = CourseFeedback.objects.filter(course=c).aggregate(a=Avg("rating"), n=Count("id"))
                rows.append(
                    {
                        "id": c.id,
                        "title": c.title,
                        "cover": c.cover,
                        "rating": round(agg["a"], 1) if agg["a"] else None,
                        "ratings": agg["n"],
                        "students": enrolled_students(c).count(),
                        "published": c.is_published,
                    }
                )
            rated = [r["rating"] for r in rows if r["rating"]]
            data["teacher"] = {
                "courses": rows,
                "avg_rating": round(sum(rated) / len(rated), 2) if rated else None,
                "students": sum(r["students"] for r in rows),
            }
        return Response(data)


class DirectoryView(APIView):
    """Light people search for the community (mentions / profile links)."""

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        qs = User.objects.filter(school=request.user.school, is_active=True)
        if q:
            qs = qs.filter(first_name__icontains=q) | qs.filter(last_name__icontains=q) | qs.filter(username__icontains=q)
        return Response(
            [
                {"id": u.id, "name": u.full_name, "role": u.role, "avatar": abs_url(request, u.avatar)}
                for u in qs.distinct().order_by("first_name")[:12]
            ]
        )


class AnalyticsView(APIView):
    """Chart data for staff dashboards."""

    def get(self, request):
        user = request.user
        if user.role not in STAFF:
            raise PermissionDenied()
        school = user.school
        today = timezone.localdate()
        start = today - datetime.timedelta(days=13)

        # Attendance: % present (present + late) per day
        recs = AttendanceRecord.objects.filter(school=school, date__gte=start)
        if user.role == Roles.TEACHER:
            recs = recs.filter(section_id__in=list(teacher_section_ids(user)))
        per_day = {}
        for date, status in recs.values_list("date", "status"):
            d = per_day.setdefault(date, [0, 0])
            d[1] += 1
            if status in ("P", "L"):
                d[0] += 1
        attendance = [
            {
                "label": (start + datetime.timedelta(days=i)).strftime("%d %b"),
                "percent": round(100 * per_day[start + datetime.timedelta(days=i)][0] / per_day[start + datetime.timedelta(days=i)][1])
                if (start + datetime.timedelta(days=i)) in per_day
                else None,
            }
            for i in range(14)
        ]

        by_class = [
            {"name": c.name, "students": StudentProfile.objects.filter(section__school_class=c).count()}
            for c in SchoolClass.objects.filter(school=school)
        ]

        courses = Course.objects.filter(school=school)
        if user.role == Roles.TEACHER:
            courses = courses.filter(created_by=user)
        course_rows, bands = [], {"0-39": 0, "40-59": 0, "60-74": 0, "75-89": 0, "90-100": 0}
        for c in courses:
            students = list(enrolled_students(c))
            total = Lesson.objects.filter(module__course=c, is_published=True).count()
            done = LessonProgress.objects.filter(lesson__module__course=c, lesson__is_published=True).count()
            avg = round(100 * done / (total * len(students))) if total and students else 0
            agg = CourseFeedback.objects.filter(course=c).aggregate(a=Avg("rating"))
            course_rows.append(
                {
                    "title": c.title.split(" - ")[0][:22],
                    "progress": avg,
                    "rating": round(agg["a"], 1) if agg["a"] else None,
                    "enrolled": len(students),
                }
            )
        graded = Submission.objects.filter(assignment__course__in=courses, marks__isnull=False).select_related("assignment")
        ungraded = Submission.objects.filter(assignment__course__in=courses, marks__isnull=True).count()
        for s in graded:
            if not s.assignment.max_marks:
                continue
            pct = 100 * float(s.marks) / s.assignment.max_marks
            key = "0-39" if pct < 40 else "40-59" if pct < 60 else "60-74" if pct < 75 else "75-89" if pct < 90 else "90-100"
            bands[key] += 1

        return Response(
            {
                "attendance": attendance,
                "by_class": by_class,
                "courses": course_rows,
                "grade_bands": [{"band": k, "count": v} for k, v in bands.items()],
                "grading": {"graded": graded.count(), "pending": ungraded},
                "activity": activity_series(None, 14, list(courses.values_list("id", flat=True))),
                "forum": {
                    "posts": ForumPost.objects.filter(school=school).count(),
                    "unresolved": ForumPost.objects.filter(school=school, is_resolved=False).count(),
                },
            }
        )
