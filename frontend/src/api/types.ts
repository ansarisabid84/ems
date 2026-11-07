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
  bio: string;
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

/* ---------- LMS ---------- */
export type LessonKind = "VIDEO" | "READING" | "FILE" | "LINK" | "QUIZ";

export interface LessonBrief {
  id: number;
  title: string;
  kind: LessonKind;
  duration_min: number;
  order: number;
  is_published: boolean;
  completed: boolean;
}

export interface CourseModule {
  id: number;
  title: string;
  order: number;
  lessons: LessonBrief[];
}

export interface Course {
  id: number;
  title: string;
  code: string;
  description: string;
  subject: number | null;
  subject_name: string | null;
  sections: number[];
  section_labels: string[];
  cover: string;
  is_published: boolean;
  created_by_name: string | null;
  created_at: string;
  lesson_count: number;
  progress: number | null;
  rating_avg: number | null;
  rating_count: number;
  can_edit: boolean;
  modules: CourseModule[] | null;
}

export interface QuizQuestion {
  q: string;
  options: string[];
  answer?: number;
}

export interface Lesson {
  id: number;
  module: number;
  course: number;
  title: string;
  kind: LessonKind;
  body: string;
  video_url: string;
  file_url: string | null;
  duration_min: number;
  order: number;
  is_published: boolean;
  quiz: QuizQuestion[];
  pass_percent: number;
  completed: boolean;
  score: number | null;
}

export interface Submission {
  id: number;
  assignment: number;
  student: number;
  student_name: string;
  roll_no: number;
  text: string;
  file_url: string | null;
  link: string;
  via_qr: boolean;
  is_late: boolean;
  submitted_at: string;
  marks: string | null;
  feedback: string;
  graded_at: string | null;
  graded_by_name: string | null;
}

export interface Homework {
  id: number;
  course: number;
  course_title: string;
  title: string;
  instructions: string;
  due_at: string | null;
  max_marks: number;
  is_published: boolean;
  created_at: string;
  qr_token: string | null;
  submissions_count: number | null;
  graded_count: number | null;
  my_submission: Submission | null;
}

export interface ThreadItem {
  id: number;
  course: number;
  title: string;
  body: string;
  is_pinned: boolean;
  author_name: string;
  author_role: Role;
  created_at: string;
  replies_count: number;
  replies: { id: number; body: string; author_name: string; author_role: Role; created_at: string }[] | null;
  can_delete: boolean;
}

export interface LeaderRow {
  student: number;
  user: number;
  avatar: string | null;
  name: string;
  section: string | null;
  points: number;
  level: number;
  lessons: number;
  avg: number | null;
  is_me: boolean;
  rank: number;
}

/* ---------- Community, profiles, analytics ---------- */
export interface ForumComment {
  id: number;
  author_id: number;
  post: number;
  body: string;
  is_answer: boolean;
  author_name: string;
  author_role: Role;
  votes: number;
  my_vote: boolean;
  can_delete: boolean;
  created_at: string;
}

export interface ForumPost {
  id: number;
  author_id: number;
  title: string;
  body: string;
  category: string;
  tags: string[];
  is_pinned: boolean;
  is_resolved: boolean;
  author_name: string;
  author_role: Role;
  votes: number;
  my_vote: boolean;
  comments_count: number;
  comments: ForumComment[] | null;
  can_delete: boolean;
  can_resolve: boolean;
  can_pin: boolean;
  created_at: string;
}

export interface Badge {
  key: string;
  title: string;
  desc: string;
  icon: string;
  earned: boolean;
}

export interface ActivityPoint {
  date: string;
  label: string;
  lessons: number;
  submissions: number;
}

export interface AppNotification {
  id: string;
  kind: "notice" | "deadline" | "grade" | "reply";
  title: string;
  text: string;
  at: string;
  link: string;
}

export interface PublicProfile {
  id: number;
  name: string;
  role: Role;
  avatar: string | null;
  bio: string;
  joined: string;
  email: string | null;
  phone: string | null;
  is_me: boolean;
  forum: { posts: number; replies: number; answers: number };
  student?: {
    section: string | null;
    roll_no: number;
    points: number;
    level: number;
    rank: number;
    class_size: number;
    lessons: number;
    streak: number;
    badges: Badge[];
    activity: ActivityPoint[];
  };
  teacher?: {
    courses: { id: number; title: string; cover: string; rating: number | null; ratings: number; students: number; published: boolean }[];
    avg_rating: number | null;
    students: number;
  };
}
