from django.contrib.auth.password_validation import validate_password
from django.utils.crypto import get_random_string
from rest_framework import serializers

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


class SchoolPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = School
        fields = ["id", "name", "code", "kind", "city", "accent_color", "logo"]


class SchoolSerializer(serializers.ModelSerializer):
    class Meta:
        model = School
        fields = [
            "id", "name", "code", "kind", "address", "city", "phone",
            "email", "logo", "accent_color", "is_active", "created_at",
        ]
        read_only_fields = ["id", "code", "created_at"]


class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    password = serializers.CharField(
        write_only=True, required=False, allow_blank=True, style={"input_type": "password"}
    )

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name", "full_name",
            "role", "phone", "avatar", "bio", "is_active", "password", "last_login",
        ]
        read_only_fields = ["id", "last_login"]

    def validate_password(self, value):
        if value:
            validate_password(value)
        return value

    def create(self, validated_data):
        password = validated_data.pop("password", "") or get_random_string(12)
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", "")
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class UserLiteSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "full_name", "role", "phone", "avatar", "is_active"]


class SchoolClassSerializer(serializers.ModelSerializer):
    sections_count = serializers.IntegerField(source="sections.count", read_only=True)

    class Meta:
        model = SchoolClass
        fields = ["id", "name", "level", "sections_count"]


class SectionSerializer(serializers.ModelSerializer):
    label = serializers.CharField(read_only=True)
    class_name = serializers.CharField(source="school_class.name", read_only=True)
    class_teacher_name = serializers.CharField(
        source="class_teacher.user.full_name", read_only=True, default=None
    )
    students_count = serializers.IntegerField(source="students.count", read_only=True)

    class Meta:
        model = Section
        fields = [
            "id", "school_class", "class_name", "name", "label", "room",
            "class_teacher", "class_teacher_name", "students_count",
        ]


class SubjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subject
        fields = ["id", "name", "code"]


class TeacherSerializer(serializers.ModelSerializer):
    user = UserLiteSerializer(read_only=True)
    user_id = serializers.PrimaryKeyRelatedField(
        source="user", queryset=User.objects.all(), write_only=True
    )

    class Meta:
        model = TeacherProfile
        fields = ["id", "user", "user_id", "employee_id", "qualification", "joined_on"]


class StudentSerializer(serializers.ModelSerializer):
    user = UserLiteSerializer(read_only=True)
    user_id = serializers.PrimaryKeyRelatedField(
        source="user", queryset=User.objects.all(), write_only=True
    )
    section_label = serializers.CharField(source="section.label", read_only=True, default=None)

    class Meta:
        model = StudentProfile
        fields = [
            "id", "user", "user_id", "section", "section_label", "roll_no",
            "admission_no", "date_of_birth", "blood_group", "address",
        ]


class ParentSerializer(serializers.ModelSerializer):
    user = UserLiteSerializer(read_only=True)
    user_id = serializers.PrimaryKeyRelatedField(
        source="user", queryset=User.objects.all(), write_only=True
    )
    children_detail = StudentSerializer(source="children", many=True, read_only=True)

    class Meta:
        model = ParentProfile
        fields = ["id", "user", "user_id", "children", "children_detail", "occupation"]


class TeachingAssignmentSerializer(serializers.ModelSerializer):
    section_label = serializers.CharField(source="section.label", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    teacher_name = serializers.CharField(source="teacher.user.full_name", read_only=True)

    class Meta:
        model = TeachingAssignment
        fields = [
            "id", "section", "section_label", "subject", "subject_name",
            "teacher", "teacher_name",
        ]


class RoutinePeriodSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    teacher_name = serializers.CharField(
        source="teacher.user.full_name", read_only=True, default=None
    )
    section_label = serializers.CharField(source="section.label", read_only=True)

    class Meta:
        model = RoutinePeriod
        fields = [
            "id", "section", "section_label", "day_of_week", "period_no",
            "start_time", "end_time", "subject", "subject_name",
            "teacher", "teacher_name", "room",
        ]


class AttendanceRecordSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.user.full_name", read_only=True)
    roll_no = serializers.IntegerField(source="student.roll_no", read_only=True)

    class Meta:
        model = AttendanceRecord
        fields = ["id", "student", "student_name", "roll_no", "section", "date", "status"]


class ExamSerializer(serializers.ModelSerializer):
    results_count = serializers.IntegerField(source="results.count", read_only=True)
    created_by_name = serializers.CharField(
        source="created_by.full_name", read_only=True, default=None
    )

    class Meta:
        model = Exam
        fields = [
            "id", "name", "term", "start_date", "end_date", "is_published",
            "results_count", "created_by_name", "created_at",
        ]
        read_only_fields = ["is_published"]


class ExamResultSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.user.full_name", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    exam_name = serializers.CharField(source="exam.name", read_only=True)
    is_published = serializers.BooleanField(source="exam.is_published", read_only=True)

    class Meta:
        model = ExamResult
        fields = [
            "id", "exam", "exam_name", "student", "student_name", "subject",
            "subject_name", "marks_obtained", "max_marks", "grade", "remarks",
            "is_published",
        ]


class NoticeSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(
        source="created_by.full_name", read_only=True, default=None
    )
    created_by_role = serializers.CharField(
        source="created_by.role", read_only=True, default=None
    )
    section_label = serializers.CharField(source="section.label", read_only=True, default=None)

    class Meta:
        model = Notice
        fields = [
            "id", "title", "body", "audience", "section", "section_label",
            "is_pinned", "attachment", "created_by_name", "created_by_role",
            "created_at",
        ]

    def validate_audience(self, value):
        valid = set(Roles.values) | {"ALL"}
        roles = [r.strip().upper() for r in value.split(",") if r.strip()]
        if not roles:
            return "ALL"
        for role in roles:
            if role not in valid:
                raise serializers.ValidationError(f"Unknown audience role: {role}")
        return ",".join(roles)


class AdmissionSerializer(serializers.ModelSerializer):
    applying_class_name = serializers.CharField(
        source="applying_class.name", read_only=True, default=None
    )
    reviewed_by_name = serializers.CharField(
        source="reviewed_by.full_name", read_only=True, default=None
    )

    class Meta:
        model = AdmissionApplication
        fields = [
            "id", "applicant_name", "date_of_birth", "applying_class",
            "applying_class_name", "guardian_name", "phone", "email",
            "previous_school", "status", "notes", "reviewed_by_name",
            "created_at",
        ]


class ContentItemSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(
        source="uploaded_by.full_name", read_only=True, default=None
    )
    subject_name = serializers.CharField(source="subject.name", read_only=True, default=None)
    section_label = serializers.CharField(source="section.label", read_only=True, default=None)

    class Meta:
        model = ContentItem
        fields = [
            "id", "title", "description", "category", "subject", "subject_name",
            "section", "section_label", "file", "external_url",
            "uploaded_by_name", "created_at",
        ]

    def validate(self, attrs):
        if not attrs.get("file") and not attrs.get("external_url") and not self.instance:
            raise serializers.ValidationError("Attach a file or provide an external link.")
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField()
    new_password = serializers.CharField()

    def validate_new_password(self, value):
        validate_password(value)
        return value
