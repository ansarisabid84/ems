"""LMS demo data: courses, lessons, quizzes, assignments, submissions, discussion."""
import datetime
import random

from django.utils import timezone

from core.models import (
    CommentVote,
    ForumComment,
    ForumPost,
    PostVote,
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

COVERS = ["indigo", "teal", "rose", "amber", "violet", "sky"]
VIDEOS = [
    "https://www.youtube.com/watch?v=aircAruvnKk",
    "https://www.youtube.com/watch?v=WUvTyaaNkzM",
    "https://www.youtube.com/watch?v=rfscVS0vtbw",
]
QUIZ = [
    {"q": "Which statement best describes the main idea of this module?",
     "options": ["Practice builds understanding", "Only theory matters", "Notes are optional", "None of these"],
     "answer": 0},
    {"q": "What should you do first when stuck on a problem?",
     "options": ["Give up", "Re-read the question and list what is known", "Copy a friend", "Skip the topic"],
     "answer": 1},
    {"q": "Which of these helps most with long-term memory?",
     "options": ["Cramming", "Spaced revision", "Skipping sleep", "Highlighting everything"],
     "answer": 1},
]
REMARKS = [
    "Great work - clear and well organised.",
    "Good effort. Add more examples next time.",
    "Needs more detail in the second half.",
    "Excellent reasoning!",
]


def seed_lms(school, subjects, sections, teachers, students):
    now = timezone.now()
    courses = []
    for i, subject in enumerate(subjects[:4]):
        teacher = teachers[i % len(teachers)]
        course = Course.objects.create(
            school=school,
            title=f"{subject.name} - Foundations",
            code=f"{subject.code}101",
            subject=subject,
            cover=COVERS[i % len(COVERS)],
            is_published=True,
            created_by=teacher.user,
            description=(
                f"A guided path through {subject.name}: short video lessons, readings, "
                "quizzes and graded assignments. Learn at your own pace and earn points."
            ),
        )
        course.sections.set(sections)
        courses.append(course)
        for m_idx, m_title in enumerate(["Getting started", "Core concepts", "Practice and review"], 1):
            module = Module.objects.create(course=course, title=f"Module {m_idx}: {m_title}", order=m_idx)
            Lesson.objects.create(
                module=module, title=f"Welcome to {m_title.lower()}", kind="VIDEO", order=1,
                video_url=VIDEOS[(i + m_idx) % len(VIDEOS)], duration_min=8 + m_idx * 3,
                body="Watch the video, then continue to the reading.",
            )
            Lesson.objects.create(
                module=module, title=f"{subject.name}: key ideas ({m_idx})", kind="READING",
                order=2, duration_min=6,
                body=(
                    "## Key ideas\n\n"
                    f"- **Concept {m_idx}.1** - the foundation everything else builds on.\n"
                    f"- **Concept {m_idx}.2** - how it connects to what you already know.\n"
                    f"- **Concept {m_idx}.3** - a worked example.\n\n"
                    "> Tip: write the ideas in your own words after reading.\n\n"
                    "### Try it\n\n1. Summarise the lesson in two lines.\n"
                    "2. Ask one question in the discussion tab."
                ),
            )
            Lesson.objects.create(
                module=module, title=f"Check your understanding ({m_idx})", kind="QUIZ",
                order=3, duration_min=5, quiz=QUIZ, pass_percent=60,
            )
        Assignment.objects.create(
            course=course, title="Assignment 1 - Concept summary", created_by=teacher.user,
            instructions=(
                "Write a one-page summary of Module 1 in your own words. You can type "
                "your answer, attach a photo/PDF, or paste a link."
            ),
            due_at=now + datetime.timedelta(days=5), max_marks=20,
        )
        Assignment.objects.create(
            course=course, title="Assignment 2 - Worked problems", created_by=teacher.user,
            instructions="Solve the five problems from the reading and show your steps.",
            due_at=now + datetime.timedelta(days=12), max_marks=30,
        )
        Assignment.objects.create(
            course=course, title="Assignment 0 - Warm-up (past due)", created_by=teacher.user,
            instructions="Introduce yourself and set one learning goal.",
            due_at=now - datetime.timedelta(days=3), max_marks=10,
        )

    for st in students:
        for course in courses:
            lessons = list(Lesson.objects.filter(module__course=course).order_by("module__order", "order"))
            for lesson in lessons[: random.randint(0, len(lessons))]:
                LessonProgress.objects.create(
                    student=st, lesson=lesson,
                    score=random.choice([67, 100, 100]) if lesson.kind == "QUIZ" else None,
                )
            for a in course.assignments.all():
                if random.random() < 0.6:
                    sub = Submission.objects.create(
                        assignment=a, student=st, text="My answer - see the working above.",
                        via_qr=random.random() < 0.3, is_late=random.random() < 0.1,
                    )
                    if a.due_at < now or random.random() < 0.4:
                        sub.marks = round(a.max_marks * random.uniform(0.5, 1.0))
                        sub.feedback = random.choice(REMARKS)
                        sub.graded_by = course.created_by
                        sub.graded_at = now
                        sub.save()
            if random.random() < 0.5:
                CourseFeedback.objects.create(
                    course=course, student=st, rating=random.choice([3, 4, 4, 5, 5]),
                    comment=random.choice(["", "Loved the videos!", "Quizzes were helpful.", "Could use more examples."]),
                )

    for course in courses:
        Thread.objects.create(
            course=course, author=course.created_by, is_pinned=True, title="Welcome! Start here",
            body="Introduce yourself and ask any question about the course. We reply within a day.",
        )
        q = Thread.objects.create(
            course=course, author=students[0].user, title="How are quiz points calculated?",
            body="Do retakes count towards the leaderboard?",
        )
        Reply.objects.create(
            thread=q, author=course.created_by,
            body="Your best score counts. Pass a quiz to complete the lesson and earn points.",
        )


FORUM = [
    ("GENERAL", "Welcome to the community!", "Say hello, share what you are learning, and be kind. Teachers moderate this space.", "welcome,rules", True),
    ("DOUBTS", "How do I revise the whole syllabus before exams?", "I have three weeks left. Should I focus on notes or past questions first?", "exams,revision", False),
    ("ACADEMICS", "Best way to approach word problems?", "I understand the formulas but get stuck turning the story into equations.", "maths,problem-solving", False),
    ("TECH", "Video not loading on my phone", "The lesson video shows a black screen on mobile data. Anyone else?", "video,mobile", False),
    ("EVENTS", "Science fair - who is joining?", "Looking for teammates for the science fair next month. Ideas welcome!", "science,fair", False),
    ("IDEAS", "Can we have a weekly quiz leaderboard reset?", "It would keep the competition fresh for everyone, not only the top few.", "leaderboard,idea", False),
]


def seed_forum(school, teachers, students, users):
    now = timezone.now()
    posts = []
    for i, (cat, title, body, tags, pinned) in enumerate(FORUM):
        author = teachers[0].user if pinned else students[i % len(students)].user
        p = ForumPost.objects.create(
            school=school, author=author, title=title, body=body, category=cat,
            tags=tags, is_pinned=pinned,
        )
        ForumPost.objects.filter(pk=p.pk).update(created_at=now - datetime.timedelta(days=i * 2 + 1, hours=i))
        posts.append(p)
    answers = [
        "Start with the syllabus checklist, then do one past paper per day and review mistakes.",
        "Underline the knowns and unknowns, then write one equation per sentence.",
        "Try the YouTube embed in a browser instead of the app - and tell your teacher the lesson name.",
        "I am in! I can handle the presentation.",
        "Great idea - the teachers will discuss it.",
    ]
    for p, text in zip(posts[1:], answers):
        c = ForumComment.objects.create(post=p, author=teachers[1 % len(teachers)].user, body=text)
        ForumComment.objects.create(post=p, author=students[(p.id + 3) % len(students)].user, body="Thanks, this helped!")
        if p.category in ("DOUBTS", "ACADEMICS"):
            c.is_answer = True
            c.save(update_fields=["is_answer"])
            p.is_resolved = True
            p.save(update_fields=["is_resolved"])
    for p in posts:
        for st in random.sample(students, min(len(students), random.randint(2, 9))):
            PostVote.objects.get_or_create(post=p, user=st.user)
    for c in ForumComment.objects.filter(post__school=school):
        for st in random.sample(students, min(len(students), random.randint(0, 5))):
            CommentVote.objects.get_or_create(comment=c, user=st.user)
    bios = [
        "Curious learner. Loves maths puzzles and football.",
        "Always up for a science project.",
        "Reading, chess and coding after school.",
    ]
    for i, st in enumerate(students[:12]):
        st.user.bio = bios[i % len(bios)]
        st.user.save(update_fields=["bio"])
    for t in teachers:
        t.user.bio = "Teaching with curiosity first. Ask me anything in the community."
        t.user.save(update_fields=["bio"])


def spread_activity(students):
    """Backdate progress/submissions across the last 14 days so charts have a shape."""
    now = timezone.now()
    for st in students:
        for lp in LessonProgress.objects.filter(student=st):
            LessonProgress.objects.filter(pk=lp.pk).update(
                completed_at=now - datetime.timedelta(days=random.randint(0, 13), hours=random.randint(0, 20))
            )
        for sb in Submission.objects.filter(student=st):
            Submission.objects.filter(pk=sb.pk).update(
                submitted_at=now - datetime.timedelta(days=random.randint(0, 10), hours=random.randint(0, 20))
            )
