export type Role =
  | "ADMIN"
  | "PRINCIPAL"
  | "MANAGEMENT"
  | "TEACHER"
  | "PARENT"
  | "STUDENT";

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  PRINCIPAL: "Principal",
  MANAGEMENT: "Management",
  TEACHER: "Teacher",
  PARENT: "Parent",
  STUDENT: "Student",
};

export const ALL_ROLES: Role[] = [
  "ADMIN",
  "PRINCIPAL",
  "MANAGEMENT",
  "TEACHER",
  "PARENT",
  "STUDENT",
];

export interface SchoolPublic {
  id: number;
  name: string;
  code: string;
  kind: "SCHOOL" | "COLLEGE" | "UNIVERSITY";
  city: string;
  accent_color: string;
  logo: string | null;
}

export interface School extends SchoolPublic {
  address: string;
  phone: string;
  email: string;
  is_active: boolean;
}

export interface UserLite {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: Role;
  phone: string;
  avatar: string | null;
  is_active: boolean;
}

export interface User extends UserLite {
  first_name: string;
  last_name: string;
  last_login: string | null;
}

export interface StudentProfile {
  id: number;
  user: UserLite;
  section: number | null;
  section_label: string | null;
  roll_no: number;
  admission_no: string;
  date_of_birth: string | null;
  blood_group: string;
  address: string;
}

export interface TeacherProfile {
  id: number;
  user: UserLite;
  employee_id: string;
  qualification: string;
  joined_on: string | null;
}

export interface ParentProfile {
  id: number;
  user: UserLite;
  children: number[];
  children_detail: StudentProfile[];
  occupation: string;
}

export interface Me extends User {
  school: SchoolPublic | null;
  student_profile?: StudentProfile;
  teacher_profile?: TeacherProfile;
  parent_profile?: ParentProfile;
}

export interface SchoolClass {
  id: number;
  name: string;
  level: number;
  sections_count: number;
}

export interface Section {
  id: number;
  school_class: number;
  class_name: string;
  name: string;
  label: string;
  room: string;
  class_teacher: number | null;
  class_teacher_name: string | null;
  students_count: number;
}

export interface Subject {
  id: number;
  name: string;
  code: string;
}

export interface TeachingAssignment {
  id: number;
  section: number;
  section_label: string;
  subject: number;
  subject_name: string;
  teacher: number;
  teacher_name: string;
}

export interface RoutinePeriod {
  id: number;
  section: number;
  section_label: string;
  day_of_week: number;
  period_no: number;
  start_time: string;
  end_time: string;
  subject: number;
  subject_name: string;
  teacher: number | null;
  teacher_name: string | null;
  room: string;
}

export type AttendanceStatus = "P" | "A" | "L" | "H";

export interface AttendanceRecord {
  id: number;
  student: number;
  student_name: string;
  roll_no: number;
  section: number;
  date: string;
  status: AttendanceStatus;
}

export interface AttendanceSummary {
  student: number;
  student_name: string;
  total_days: number;
  present: number;
  absent: number;
  late: number;
  half_day: number;
  percentage: number | null;
}

export interface Exam {
  id: number;
  name: string;
  term: string;
  start_date: string | null;
  end_date: string | null;
  is_published: boolean;
  results_count: number;
  created_by_name: string | null;
  created_at: string;
}

export interface ExamResult {
  id: number;
  exam: number;
  exam_name: string;
  student: number;
  student_name: string;
  subject: number;
  subject_name: string;
  marks_obtained: string;
  max_marks: string;
  grade: string;
  remarks: string;
  is_published: boolean;
}

export interface Notice {
  id: number;
  title: string;
  body: string;
  audience: string;
  section: number | null;
  section_label: string | null;
  is_pinned: boolean;
  attachment: string | null;
  created_by_name: string | null;
  created_by_role: Role | null;
  created_at: string;
}

export type AdmissionStatus =
  | "PENDING"
  | "REVIEW"
  | "APPROVED"
  | "WAITLISTED"
  | "REJECTED";

export interface Admission {
  id: number;
  applicant_name: string;
  date_of_birth: string | null;
  applying_class: number | null;
  applying_class_name: string | null;
  guardian_name: string;
  phone: string;
  email: string;
  previous_school: string;
  status: AdmissionStatus;
  notes: string;
  reviewed_by_name: string | null;
  created_at: string;
}

export type ContentCategory =
  | "NOTES"
  | "ASSIGNMENT"
  | "SYLLABUS"
  | "VIDEO"
  | "LINK"
  | "OTHER";

export interface ContentItem {
  id: number;
  title: string;
  description: string;
  category: ContentCategory;
  subject: number | null;
  subject_name: string | null;
  section: number | null;
  section_label: string | null;
  file: string | null;
  external_url: string;
  uploaded_by_name: string | null;
  created_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
