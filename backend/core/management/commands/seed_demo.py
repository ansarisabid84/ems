"""
Seed demo data: three isolated institutions, each with every role,
classes, routine, attendance history, exams, notices and content.

    python manage.py seed_demo

All demo accounts use the password: ems12345
"""
import datetime
import random

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from core.management.commands.lms_seed import seed_forum, seed_lms, spread_activity
from core.models import (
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

PASSWORD = "ems12345"

INSTITUTIONS = [
    dict(name="Greenfield Public School", code="greenfield", kind="SCHOOL",
         city="Pune", accent_color="#12807C"),
    dict(name="Nalanda Degree College", code="nalanda", kind="COLLEGE",
         city="Hyderabad", accent_color="#2F6FE4"),
    dict(name="Aryabhata State University", code="aryabhata", kind="UNIVERSITY",
         city="Bengaluru", accent_color="#C43D6B"),
]

FIRST_NAMES = [
    "Aarav", "Vivaan", "Aditya", "Ishaan", "Kabir", "Ananya", "Diya",
    "Meera", "Sara", "Riya", "Arjun", "Dev", "Nisha", "Priya", "Rohan",
    "Tanvi", "Zara", "Om", "Kiara", "Advait",
]
LAST_NAMES = ["Sharma", "Patel", "Reddy", "Iyer", "Khan", "Das", "Kulkarni", "Bose", "Nair", "Gupta"]

SUBJECT_SETS = {
    "SCHOOL": ["Mathematics", "Science", "English", "Hindi", "Social Studies", "Computer Science"],
    "COLLEGE": ["Physics", "Chemistry", "Mathematics", "English", "Computer Applications", "Economics"],
    "UNIVERSITY": ["Data Structures", "Linear Algebra", "Microeconomics", "Technical Writing", "Statistics", "Operating Systems"],
}

CLASS_SETS = {
    "SCHOOL": [("Grade 8", 8), ("Grade 9", 9), ("Grade 10", 10)],
    "COLLEGE": [("FY B.Sc", 1), ("SY B.Sc", 2), ("TY B.Sc", 3)],
    "UNIVERSITY": [("Semester 1", 1), ("Semester 3", 3), ("Semester 5", 5)],
}


class Command(BaseCommand):
    help = "Seed three demo institutions with users and data for every role."

    @transaction.atomic
    def handle(self, *args, **options):
        random.seed(42)
        for spec in INSTITUTIONS:
            self.seed_school(spec)
        self.stdout.write(self.style.SUCCESS(
            "\nDone. Every demo account uses the password: ems12345\n"
            "Example logins (Greenfield Public School):\n"
            "  admin@greenfield.demo      ADMIN\n"
            "  principal@greenfield.demo  PRINCIPAL\n"
            "  office@greenfield.demo     MANAGEMENT\n"
            "  teacher1@greenfield.demo   TEACHER\n"
            "  student1@greenfield.demo   STUDENT\n"
            "  parent1@greenfield.demo    PARENT\n"
            "Swap 'greenfield' for 'nalanda' or 'aryabhata' for the other institutions."
        ))

    def make_user(self, school, username, role, first, last):
        email = f"{username}@{school.code}.demo"
        user, created = User.objects.get_or_create(
            email=email,
            defaults=dict(
                username=username, school=school, role=role,
                first_name=first, last_name=last,
                phone=f"+91 9{random.randint(100000000, 999999999)}",
            ),
        )
        if created:
            user.set_password(PASSWORD)
            user.save()
        return user

    def seed_school(self, spec):
        school, created = School.objects.get_or_create(code=spec["code"], defaults=spec)
        if not created:
            self.stdout.write(f"· {school.name} already exists, skipping")
            return
        self.stdout.write(f"→ Seeding {school.name}")

        # Leadership & office
        admin = self.make_user(school, "admin", Roles.ADMIN, "Asha", "Verma")
        principal = self.make_user(school, "principal", Roles.PRINCIPAL, "Ravi", "Menon")
        management = self.make_user(school, "office", Roles.MANAGEMENT, "Sunita", "Joshi")

        # Structure
        subjects = [
            Subject.objects.create(school=school, name=name, code=name[:3].upper())
            for name in SUBJECT_SETS[school.kind]
        ]
        classes, sections = [], []
        for name, level in CLASS_SETS[school.kind]:
            klass = SchoolClass.objects.create(school=school, name=name, level=level)
            classes.append(klass)
            for sec_name in ["A", "B"]:
                sections.append(Section.objects.create(
                    school=school, school_class=klass, name=sec_name,
                    room=f"{level}0{ord(sec_name) - 64}",
                ))

        # Teachers
        teachers = []
        for i in range(6):
            first = FIRST_NAMES[(i * 3) % len(FIRST_NAMES)]
            last = LAST_NAMES[i % len(LAST_NAMES)]
            user = self.make_user(school, f"teacher{i + 1}", Roles.TEACHER, first, last)
            teachers.append(TeacherProfile.objects.create(
                school=school, user=user, employee_id=f"EMP{i + 1:03d}",
                qualification="M.Sc, B.Ed", joined_on=datetime.date(2020 + i % 4, 6, 1),
            ))
        for section, teacher in zip(sections, teachers):
            section.class_teacher = teacher
            section.save(update_fields=["class_teacher"])

        # Subject allocation + weekly routine per section
        for section in sections:
            for idx, subject in enumerate(subjects):
                teacher = teachers[(idx + section.id) % len(teachers)]
                TeachingAssignment.objects.create(
                    school=school, section=section, subject=subject, teacher=teacher
                )
            for day in range(5):  # Mon–Fri
                for period in range(1, 6):
                    subject = subjects[(day + period + section.id) % len(subjects)]
                    assignment = TeachingAssignment.objects.get(section=section, subject=subject)
                    start = datetime.time(8 + period, 0)
                    end = datetime.time(8 + period, 50)
                    RoutinePeriod.objects.create(
                        school=school, section=section, day_of_week=day,
                        period_no=period, start_time=start, end_time=end,
                        subject=subject, teacher=assignment.teacher, room=section.room,
                    )

        # Students + parents
        students = []
        counter = 1
        for section in sections:
            for roll in range(1, 6):  # 5 students per section
                first = FIRST_NAMES[(counter * 7) % len(FIRST_NAMES)]
                last = LAST_NAMES[(counter * 3) % len(LAST_NAMES)]
                s_user = self.make_user(school, f"student{counter}", Roles.STUDENT, first, last)
                student = StudentProfile.objects.create(
                    school=school, user=s_user, section=section, roll_no=roll,
                    admission_no=f"{school.code[:3].upper()}{2024}{counter:04d}",
                    date_of_birth=datetime.date(2010, (counter % 12) + 1, (counter % 27) + 1),
                    blood_group=random.choice(["A+", "B+", "O+", "AB+"]),
                )
                students.append(student)
                p_user = self.make_user(
                    school, f"parent{counter}", Roles.PARENT,
                    random.choice(FIRST_NAMES), last,
                )
                parent = ParentProfile.objects.create(
                    school=school, user=p_user, occupation=random.choice(
                        ["Engineer", "Doctor", "Shop owner", "Farmer", "Designer"]
                    ),
                )
                parent.children.add(student)
                counter += 1

        # Attendance for the last 30 days (weekdays)
        today = timezone.localdate()
        for offset in range(30):
            date = today - datetime.timedelta(days=offset)
            if date.weekday() >= 5:
                continue
            for student in students:
                status = random.choices(["P", "A", "L", "H"], weights=[86, 7, 5, 2])[0]
                AttendanceRecord.objects.create(
                    school=school, student=student, section=student.section,
                    date=date, status=status, marked_by=student.section.class_teacher.user,
                )

        # Exams & results — one published, one draft
        for exam_name, published in [("Mid-Term Examination", True), ("Unit Test 2", False)]:
            exam = Exam.objects.create(
                school=school, name=exam_name, term="Term 1 · 2026-27",
                start_date=today - datetime.timedelta(days=20),
                end_date=today - datetime.timedelta(days=14),
                is_published=published, created_by=management,
            )
            for student in students:
                for subject in subjects:
                    marks = random.randint(38, 98)
                    grade = ("A+" if marks >= 90 else "A" if marks >= 80 else
                             "B" if marks >= 70 else "C" if marks >= 55 else "D")
                    ExamResult.objects.create(
                        school=school, exam=exam, student=student, subject=subject,
                        marks_obtained=marks, max_marks=100, grade=grade,
                        entered_by=management,
                    )

        # Notices
        Notice.objects.create(
            school=school, title="Welcome to the new academic session",
            body="Classes for the 2026–27 session begin as per the published routine. "
                 "Please check your timetable and report on time.",
            audience="ALL", is_pinned=True, created_by=principal,
        )
        Notice.objects.create(
            school=school, title="Parent–teacher meeting",
            body="A parent–teacher meeting is scheduled for next Saturday, 10 AM to 1 PM.",
            audience=f"{Roles.PARENT},{Roles.TEACHER}", created_by=management,
        )
        Notice.objects.create(
            school=school, title="Staff meeting — curriculum review",
            body="All teaching staff to attend the curriculum review meeting on Friday, 4 PM.",
            audience=f"{Roles.TEACHER},{Roles.PRINCIPAL},{Roles.MANAGEMENT}",
            created_by=principal,
        )

        # Admissions pipeline
        for i in range(6):
            AdmissionApplication.objects.create(
                school=school,
                applicant_name=f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}",
                date_of_birth=datetime.date(2012, (i % 12) + 1, (i % 25) + 1),
                applying_class=random.choice(classes),
                guardian_name=f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}",
                phone=f"+91 9{random.randint(100000000, 999999999)}",
                email=f"applicant{i + 1}@example.com",
                previous_school="St. Xavier's Academy",
                status=random.choice(["PENDING", "PENDING", "REVIEW", "APPROVED"]),
            )

        # Content library
        for title, category, subject in [
            ("Chapter 4 revision notes", "NOTES", subjects[0]),
            ("Assignment 3 — submit by Friday", "ASSIGNMENT", subjects[1]),
            ("Annual syllabus 2026–27", "SYLLABUS", None),
            ("Recorded lecture — introduction", "LINK", subjects[2]),
        ]:
            ContentItem.objects.create(
                school=school, title=title, category=category, subject=subject,
                description="Shared for all sections. Reach out to your teacher for doubts.",
                external_url="https://example.com/resource" if category == "LINK" else "",
                uploaded_by=teachers[0].user,
            )

        seed_lms(school, subjects, sections, teachers, students)
        spread_activity(students)
        seed_forum(school, teachers, students, None)
