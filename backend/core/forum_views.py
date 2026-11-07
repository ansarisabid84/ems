"""Community forum + notifications feed."""
import datetime

from django.db.models import Count, Q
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
    CommentVote,
    ForumComment,
    ForumPost,
    PostVote,
    Reply,
    Submission,
    Thread,
)
from .lms_views import viewer_students, visible_courses
from .models import Notice, Roles
from .permissions import MANAGERS, STAFF
from .views import NoticeViewSet


def clean_tags(raw):
    if isinstance(raw, list):
        raw = ",".join(str(t) for t in raw)
    tags = []
    for t in str(raw or "").lower().replace("#", "").split(","):
        t = "".join(ch for ch in t.strip() if ch.isalnum() or ch in "-_")[:20]
        if t and t not in tags:
            tags.append(t)
    return ",".join(tags[:5])


class CommentSerializer(serializers.ModelSerializer):
    author_id = serializers.IntegerField(read_only=True)
    author_name = serializers.CharField(source="author.full_name", read_only=True)
    author_role = serializers.CharField(source="author.role", read_only=True)
    votes = serializers.SerializerMethodField()
    my_vote = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = ForumComment
        fields = [
            "id", "post", "body", "is_answer", "author_id", "author_name", "author_role",
            "votes", "my_vote", "can_delete", "created_at",
        ]
        read_only_fields = ["id", "post", "is_answer", "created_at"]

    def get_votes(self, obj):
        return obj.votes.count()

    def get_my_vote(self, obj):
        return obj.votes.filter(user=self.context["request"].user).exists()

    def get_can_delete(self, obj):
        u = self.context["request"].user
        return obj.author_id == u.id or u.role in MANAGERS


class PostSerializer(serializers.ModelSerializer):
    author_id = serializers.IntegerField(read_only=True)
    author_name = serializers.CharField(source="author.full_name", read_only=True)
    author_role = serializers.CharField(source="author.role", read_only=True)
    tags = serializers.SerializerMethodField()
    votes = serializers.SerializerMethodField()
    my_vote = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()
    comments = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()
    can_resolve = serializers.SerializerMethodField()
    can_pin = serializers.SerializerMethodField()

    class Meta:
        model = ForumPost
        fields = [
            "id", "title", "body", "category", "tags", "is_pinned", "is_resolved",
            "author_id", "author_name", "author_role", "votes", "my_vote", "comments_count", "comments",
            "can_delete", "can_resolve", "can_pin", "created_at",
        ]
        read_only_fields = ["id", "is_pinned", "is_resolved", "created_at"]

    def get_tags(self, obj):
        return [t for t in obj.tags.split(",") if t]

    def get_votes(self, obj):
        return obj.votes.count()

    def get_my_vote(self, obj):
        return obj.votes.filter(user=self.context["request"].user).exists()

    def get_comments_count(self, obj):
        return obj.comments.count()

    def get_comments(self, obj):
        if not self.context.get("detail"):
            return None
        return CommentSerializer(
            obj.comments.select_related("author"), many=True, context=self.context
        ).data

    def _u(self):
        return self.context["request"].user

    def get_can_delete(self, obj):
        return obj.author_id == self._u().id or self._u().role in MANAGERS

    def get_can_resolve(self, obj):
        return obj.author_id == self._u().id or self._u().role in STAFF

    def get_can_pin(self, obj):
        return self._u().role in MANAGERS


class ForumPostViewSet(viewsets.ModelViewSet):
    serializer_class = PostSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "post", "delete", "head", "options"]

    def get_queryset(self):
        user = self.request.user
        qs = ForumPost.objects.filter(school=user.school).select_related("author")
        p = self.request.query_params
        if p.get("category"):
            qs = qs.filter(category=p["category"])
        if p.get("tag"):
            qs = qs.filter(tags__icontains=p["tag"].lower())
        if p.get("q"):
            q = p["q"]
            qs = qs.filter(Q(title__icontains=q) | Q(body__icontains=q) | Q(tags__icontains=q))
        if p.get("mine"):
            qs = qs.filter(Q(author=user) | Q(comments__author=user)).distinct()
        if p.get("unanswered"):
            qs = qs.filter(comments__isnull=True)
        if p.get("resolved") == "0":
            qs = qs.filter(is_resolved=False)
        sort = p.get("sort", "new")
        qs = qs.annotate(vote_n=Count("votes", distinct=True), comment_n=Count("comments", distinct=True))
        if sort == "top":
            return qs.order_by("-is_pinned", "-vote_n", "-created_at")
        if sort == "active":
            return qs.order_by("-is_pinned", "-comment_n", "-created_at")
        return qs.order_by("-is_pinned", "-created_at")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["detail"] = self.action == "retrieve"
        return ctx

    def perform_create(self, serializer):
        data = self.request.data
        serializer.save(
            school=self.request.user.school,
            author=self.request.user,
            tags=clean_tags(data.get("tags")),
        )

    def perform_destroy(self, instance):
        u = self.request.user
        if instance.author_id != u.id and u.role not in MANAGERS:
            raise PermissionDenied()
        instance.delete()

    @action(detail=False, methods=["get"])
    def meta(self, request):
        """Sidebar data: category counts, trending tags, top contributors."""
        base = ForumPost.objects.filter(school=request.user.school)
        cats = {c["category"]: c["n"] for c in base.values("category").annotate(n=Count("id"))}
        tag_counts = {}
        for t in base.values_list("tags", flat=True):
            for tag in t.split(","):
                if tag:
                    tag_counts[tag] = tag_counts.get(tag, 0) + 1
        tags = sorted(tag_counts.items(), key=lambda x: -x[1])[:12]
        since = timezone.now() - datetime.timedelta(days=30)
        contrib = {}
        for a in ForumComment.objects.filter(post__school=request.user.school, created_at__gte=since).select_related("author"):
            contrib[a.author_id] = contrib.get(a.author_id, [a.author.full_name, a.author.role, 0])
            contrib[a.author_id][2] += 3 + (5 if a.is_answer else 0)
        for a in base.filter(created_at__gte=since).select_related("author"):
            contrib[a.author_id] = contrib.get(a.author_id, [a.author.full_name, a.author.role, 0])
            contrib[a.author_id][2] += 2
        top = sorted(contrib.values(), key=lambda x: -x[2])[:5]
        return Response(
            {
                "categories": [{"value": v, "label": l, "count": cats.get(v, 0)} for v, l in ForumPost.Category.choices],
                "tags": [{"tag": t, "count": n} for t, n in tags],
                "contributors": [{"name": n, "role": r, "points": pts} for n, r, pts in top],
                "total": base.count(),
                "unanswered": base.filter(comments__isnull=True).count(),
            }
        )

    @action(detail=True, methods=["post"])
    def vote(self, request, pk=None):
        post = self.get_object()
        v, created = PostVote.objects.get_or_create(post=post, user=request.user)
        if not created:
            v.delete()
        return Response({"votes": post.votes.count(), "my_vote": created})

    @action(detail=True, methods=["post"])
    def pin(self, request, pk=None):
        post = self.get_object()
        if request.user.role not in MANAGERS:
            raise PermissionDenied("Only management can pin posts.")
        post.is_pinned = not post.is_pinned
        post.save(update_fields=["is_pinned"])
        return Response({"is_pinned": post.is_pinned})

    @action(detail=True, methods=["post"])
    def comment(self, request, pk=None):
        post = self.get_object()
        body = (request.data.get("body") or "").strip()
        if not body:
            raise ValidationError("Write something first.")
        c = ForumComment.objects.create(post=post, author=request.user, body=body[:4000])
        return Response(CommentSerializer(c, context={"request": request}).data, status=201)


class ForumCommentViewSet(viewsets.GenericViewSet):
    serializer_class = CommentSerializer

    def get_queryset(self):
        return ForumComment.objects.filter(post__school=self.request.user.school)

    @action(detail=True, methods=["post"])
    def vote(self, request, pk=None):
        c = self.get_object()
        v, created = CommentVote.objects.get_or_create(comment=c, user=request.user)
        if not created:
            v.delete()
        return Response({"votes": c.votes.count(), "my_vote": created})

    @action(detail=True, methods=["post"])
    def accept(self, request, pk=None):
        """Mark as the accepted answer (post author or staff). Toggles."""
        c = self.get_object()
        u = request.user
        if c.post.author_id != u.id and u.role not in STAFF:
            raise PermissionDenied("Only the asker or a teacher can accept an answer.")
        make = not c.is_answer
        c.post.comments.update(is_answer=False)
        if make:
            c.is_answer = True
            c.save(update_fields=["is_answer"])
        c.post.is_resolved = make
        c.post.save(update_fields=["is_resolved"])
        return Response({"is_answer": make})

    @action(detail=True, methods=["delete"], url_path="remove")
    def remove(self, request, pk=None):
        c = self.get_object()
        if c.author_id != request.user.id and request.user.role not in MANAGERS:
            raise PermissionDenied()
        post = c.post
        was_answer = c.is_answer
        c.delete()
        if was_answer:
            post.is_resolved = False
            post.save(update_fields=["is_resolved"])
        return Response(status=204)


class NotificationsView(APIView):
    """A computed feed: notices, deadlines, new grades, replies — no extra storage."""

    def get(self, request):
        user = request.user
        now = timezone.now()
        items = []

        # Notices (reuse the role/section filtering of the notice board)
        nv = NoticeViewSet()
        nv.request = request
        nv.action = "list"
        for n in nv.get_queryset().order_by("-created_at")[:5]:
            items.append(
                {"id": f"n{n.id}", "kind": "notice", "title": n.title, "text": n.body[:90],
                 "at": n.created_at, "link": "/notices"}
            )

        students = viewer_students(request)
        if students:
            courses = visible_courses(request).filter(is_published=True)
            done = set(Submission.objects.filter(student__in=students).values_list("assignment_id", flat=True))
            soon = now + datetime.timedelta(days=3)
            for a in Assignment.objects.filter(
                course__in=courses, is_published=True, due_at__gte=now, due_at__lte=soon
            ).exclude(id__in=done).select_related("course"):
                items.append(
                    {"id": f"d{a.id}", "kind": "deadline", "title": f"Due soon: {a.title}",
                     "text": a.course.title, "at": a.due_at - datetime.timedelta(days=3),
                     "link": f"/courses/{a.course_id}?tab=work", "due": a.due_at}
                )
            since = now - datetime.timedelta(days=14)
            for s in Submission.objects.filter(
                student__in=students, graded_at__gte=since
            ).select_related("assignment__course"):
                items.append(
                    {"id": f"g{s.id}", "kind": "grade", "title": f"Graded: {s.assignment.title}",
                     "text": f"{float(s.marks):g}/{s.assignment.max_marks}" + (f" — {s.feedback[:60]}" if s.feedback else ""),
                     "at": s.graded_at, "link": f"/courses/{s.assignment.course_id}?tab=grades"}
                )
        elif user.role in STAFF:
            q = Submission.objects.filter(assignment__course__school=user.school, marks__isnull=True)
            if user.role == Roles.TEACHER:
                q = q.filter(assignment__course__created_by=user)
            n = q.count()
            if n:
                items.append(
                    {"id": "tograde", "kind": "grade", "title": f"{n} submissions to grade",
                     "text": "Open a course to review them", "at": now, "link": "/courses"}
                )

        # Replies / answers on things I posted
        since = now - datetime.timedelta(days=14)
        for c in ForumComment.objects.filter(post__author=user, created_at__gte=since).exclude(author=user).select_related("author", "post"):
            items.append(
                {"id": f"fc{c.id}", "kind": "reply", "title": f"{c.author.full_name} replied to “{c.post.title[:40]}”",
                 "text": c.body[:80], "at": c.created_at, "link": "/community"}
            )
        for r in Reply.objects.filter(thread__author=user, created_at__gte=since).exclude(author=user).select_related("author", "thread"):
            items.append(
                {"id": f"tr{r.id}", "kind": "reply", "title": f"{r.author.full_name} replied to “{r.thread.title[:40]}”",
                 "text": r.body[:80], "at": r.created_at, "link": f"/courses/{r.thread.course_id}?tab=discuss"}
            )

        items.sort(key=lambda x: x["at"], reverse=True)
        return Response({"items": items[:20]})
