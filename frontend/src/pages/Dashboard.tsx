import { ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { api, unwrapList } from "../api/client";
import {
  ActivityPoint,
  AttendanceRecord,
  Badge,
  Notice,
  RoutinePeriod,
  StudentProfile,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ActivityChart, ChartCard, Donut, PercentLine, SimpleBars } from "../components/charts";
import Icon, { IconName } from "../components/Icon";
import { EmptyState, ErrorNote, formatDate, Ring, Spinner, useLoad } from "../components/ui";

interface DashboardData {
  role: string;
  students?: number;
  teachers?: number;
  parents?: number;
  sections?: number;
  pending_admissions?: number;
  unpublished_exams?: number;
  notices?: number;
  content_items?: number;
  my_sections?: number;
  my_students?: number;
  my_periods_today?: number;
  marked_today?: number;
  student?: StudentProfile;
  attendance_percent?: number | null;
  published_results?: number;
  average_marks?: number | null;
  periods_today?: number;
  children?: StudentProfile[];
}

interface LmsSummary {
  role: string;
  courses?: number;
  to_grade?: number;
  open_assignments?: number;
  continue?: { id: number; title: string; cover: string; progress: number }[];
  due?: { id: number; title: string; course: string; course_id: number; due_at: string | null }[];
  points?: number;
  level?: number;
  level_progress?: number;
  rank?: number;
  class_size?: number;
  streak?: number;
  badges?: Badge[];
  activity?: ActivityPoint[];
}

interface Analytics {
  attendance: { label: string; percent: number | null }[];
  by_class: { name: string; students: number }[];
  courses: { title: string; progress: number; rating: number | null; enrolled: number }[];
  grade_bands: { band: string; count: number }[];
  grading: { graded: number; pending: number };
  activity: ActivityPoint[];
  forum: { posts: number; unresolved: number };
}

const MANAGERS = ["ADMIN", "PRINCIPAL", "MANAGEMENT"];

function Tile({ label, value, hint, icon, tone = "accent" }: { label: string; value: ReactNode; hint?: string; icon: IconName; tone?: string }) {
  return (
    <div className={`card tile tone-${tone}`}>
      <span className="tile-ico"><Icon name={icon} size={20} /></span>
      <div>
        <div className="stat-label">{label}</div>
        <div className="tile-value">{value}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [childId, setChildId] = useState("");
  const { data, error, loading } = useLoad<DashboardData>(
    () => api("/api/dashboard/", { query: { student: childId || undefined } }),
    [childId]
  );

  if (!user) return null;
  const isStaff = MANAGERS.includes(user.role) || user.role === "TEACHER";
  const isManager = MANAGERS.includes(user.role);
  const studentId = user.role === "PARENT" ? childId || data?.student?.id : undefined;

  return (
    <>
      {error && <ErrorNote message={error} />}
      {loading && !data && <Spinner />}
      {data && (
        isStaff ? (
          <StaffDashboard data={data} isManager={isManager} />
        ) : (
          <LearnerDashboard
            data={data}
            studentId={studentId}
            kids={data.children}
            childId={childId}
            setChildId={setChildId}
          />
        )
      )}
    </>
  );
}

function Hero({
  eyebrow,
  title,
  sub,
  chips,
  actions,
  right,
}: {
  eyebrow: string;
  title: string;
  sub: string;
  chips?: ReactNode;
  actions?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="card hero-card">
      <div className="hc-glow" aria-hidden="true" />
      <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
        <div className="page-eyebrow">{eyebrow}</div>
        <h1 className="hero-title">{title}</h1>
        <p className="hero-sub">{sub}</p>
        {chips && <div className="chips" style={{ marginTop: 12, marginBottom: 0 }}>{chips}</div>}
        {actions && <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>{actions}</div>}
      </div>
      {right && <div style={{ position: "relative" }}>{right}</div>}
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const today = () => new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

/* ------------------------------------------------------------------ */
/* Students & parents                                                  */
/* ------------------------------------------------------------------ */

function LearnerDashboard({
  data,
  studentId,
  kids,
  childId,
  setChildId,
}: {
  data: DashboardData;
  studentId?: string | number;
  kids?: StudentProfile[];
  childId: string;
  setChildId: (v: string) => void;
}) {
  const { user } = useAuth();
  const { data: lms } = useLoad<LmsSummary | null>(async () => {
    try {
      return await api<LmsSummary>("/api/lms/summary/", { query: { student: studentId ? String(studentId) : undefined } });
    } catch {
      return null;
    }
  }, [studentId]);
  if (!user) return null;
  const q = user.role === "PARENT" && studentId ? `?student=${studentId}` : "";
  const att = data.attendance_percent;
  const name = data.student?.user.full_name ?? user.first_name;

  return (
    <div className="bento">
      <div className="b-8">
        <Hero
          eyebrow={today()}
          title={user.role === "PARENT" ? `${greeting()}, ${user.first_name || user.username}` : `${greeting()}, ${user.first_name || user.username}`}
          sub={
            user.role === "PARENT"
              ? `Following ${name}${data.student?.section_label ? ` · ${data.student.section_label}` : ""}`
              : lms?.streak
              ? `You're on a ${lms.streak}-day learning streak. Keep it going!`
              : "Ready to learn something new today?"
          }
          chips={
            lms?.points != null && (
              <>
                <span className="chip"><Icon name="trophy" size={14} /> Rank #{lms.rank} of {lms.class_size}</span>
                <span className="chip"><Icon name="flame" size={14} /> {lms.streak} day streak</span>
                <span className="chip"><Icon name="star" size={14} /> {lms.points} pts</span>
              </>
            )
          }
          actions={
            <>
              <Link to={`/courses${q}`} className="btn primary"><Icon name="play" size={16} /> Continue learning</Link>
              <Link to="/planner" className="btn"><Icon name="calendar" size={16} /> Planner</Link>
              {user.role === "STUDENT" && <Link to="/scan" className="btn"><Icon name="qr" size={16} /> Scan & submit</Link>}
            </>
          }
          right={
            user.role === "PARENT" && kids?.length ? (
              <select value={childId} onChange={(e) => setChildId(e.target.value)} aria-label="Choose child" className="hero-select">
                {kids.map((c) => (<option key={c.id} value={c.id}>{c.user.full_name}</option>))}
              </select>
            ) : lms?.level ? (
              <div className="level-orb">
                <Ring value={lms.level_progress ?? 0} size={92} label={`L${lms.level}`} color="var(--accent)" />
                <span className="stat-hint">{100 - (lms.level_progress ?? 0)} pts to next</span>
              </div>
            ) : null
          }
        />
      </div>

      <div className="b-4">
        <div className="card tile-ring">
          <Ring value={att ?? null} size={104} />
          <div>
            <div className="stat-label">Attendance</div>
            <div className="tile-value" style={{ fontSize: 17 }}>
              {att == null ? "No data" : att >= 85 ? "Excellent" : att >= 75 ? "On the edge" : "Below 75%"}
            </div>
            <Link to="/attendance" className="link-btn">View register →</Link>
          </div>
        </div>
      </div>

      <div className="b-3"><Tile label="Periods today" value={data.periods_today ?? 0} icon="clock" tone="blue" hint="On your timetable" /></div>
      <div className="b-3"><Tile label="Avg. exam marks" value={data.average_marks ?? "—"} icon="file" tone="violet" hint="Published exams" /></div>
      <div className="b-3"><Tile label="Results" value={data.published_results ?? 0} icon="award" tone="teal" hint="Published" /></div>
      <div className="b-3"><Tile label="Due soon" value={lms?.due?.length ?? 0} icon="calendar" tone="amber" hint="Assignments to submit" /></div>

      <div className="b-7">
        <ChartCard title="Your activity" sub="Lessons completed and assignments submitted · last 14 days" height={220}>
          {lms?.activity ? <ActivityChart data={lms.activity} /> : <Spinner />}
        </ChartCard>
      </div>
      <div className="b-5">
        <div className="card card-pad" style={{ height: "100%" }}>
          <div className="chart-title">
            Badges <span className="stat-hint">{lms?.badges?.filter((b) => b.earned).length ?? 0}/{lms?.badges?.length ?? 0}</span>
          </div>
          <div className="badge-row">
            {(lms?.badges ?? []).map((b) => (
              <span key={b.key} className={`badge-mini${b.earned ? " earned" : ""}`} title={`${b.title} — ${b.desc}`}>
                <Icon name={b.icon as IconName} size={20} />
              </span>
            ))}
          </div>
          {user.role === "STUDENT" && (
            <Link to={`/people/${user.id}`} className="link-btn">See my profile →</Link>
          )}
        </div>
      </div>

      <div className="b-4">
        <CardList title="Continue learning" link={{ to: "/courses", label: "All courses" }}>
          {(lms?.continue ?? []).length === 0 ? (
            <EmptyState glyph="✓" text="You're all caught up." />
          ) : (
            (lms?.continue ?? []).map((c) => (
              <Link key={c.id} to={`/courses/${c.id}${q}`} className="list-row" style={{ textDecoration: "none" }}>
                <div style={{ flex: 1 }}>
                  <div className="what">{c.title}</div>
                  <div className="bar" style={{ marginTop: 6 }}><i style={{ width: `${c.progress}%` }} /></div>
                </div>
                <span className="mono stat-hint">{c.progress}%</span>
              </Link>
            ))
          )}
        </CardList>
      </div>
      <div className="b-4"><TodaySchedule role={user.role} studentId={studentId} /></div>
      <div className="b-4">
        <CardList title="Deadlines" link={{ to: "/planner", label: "Planner" }}>
          {(lms?.due ?? []).length === 0 ? (
            <EmptyState glyph="☺" text="Nothing due — nice." />
          ) : (
            (lms?.due ?? []).map((d) => (
              <Link key={d.id} to={`/courses/${d.course_id}?tab=work${q ? `&student=${studentId}` : ""}`} className="list-row" style={{ textDecoration: "none" }}>
                <div style={{ flex: 1 }}>
                  <div className="what">{d.title}</div>
                  <div className="sub">{d.course}</div>
                </div>
                <span className="badge gold">{d.due_at ? formatDate(d.due_at) : "—"}</span>
              </Link>
            ))
          )}
        </CardList>
      </div>

      <div className="b-7"><RecentAttendance studentId={data.student?.id} /></div>
      <div className="b-5"><RecentNotices /></div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Staff                                                               */
/* ------------------------------------------------------------------ */

function StaffDashboard({ data, isManager }: { data: DashboardData; isManager: boolean }) {
  const { user } = useAuth();
  const { data: lms } = useLoad<LmsSummary | null>(async () => {
    try {
      return await api<LmsSummary>("/api/lms/summary/");
    } catch {
      return null;
    }
  }, []);
  const { data: an } = useLoad<Analytics | null>(async () => {
    try {
      return await api<Analytics>("/api/analytics/");
    } catch {
      return null;
    }
  }, []);
  if (!user) return null;

  const bandColors = ["#dc3b52", "#e8940c", "#8b5cf6", "#3b6ff0", "#0f9d94"];

  return (
    <div className="bento">
      <div className="b-8">
        <Hero
          eyebrow={today()}
          title={`${greeting()}, ${user.first_name || user.username}`}
          sub={
            lms?.to_grade
              ? `${lms.to_grade} submissions are waiting for your review.`
              : isManager
              ? "Here's how your institution is doing today."
              : "Here's your teaching day at a glance."
          }
          chips={
            <>
              {lms?.courses != null && <span className="chip"><Icon name="play" size={14} /> {lms.courses} courses</span>}
              {lms?.open_assignments != null && <span className="chip"><Icon name="clock" size={14} /> {lms.open_assignments} open assignments</span>}
              {an && <span className="chip"><Icon name="message" size={14} /> {an.forum.unresolved} unanswered in community</span>}
            </>
          }
          actions={
            <>
              <Link to="/attendance/mark" className="btn primary"><Icon name="checkCircle" size={16} /> Mark attendance</Link>
              <Link to="/courses" className="btn"><Icon name="play" size={16} /> Courses</Link>
              <Link to="/notices" className="btn"><Icon name="megaphone" size={16} /> Post a notice</Link>
            </>
          }
        />
      </div>
      <div className="b-4">
        <div className="card card-pad" style={{ height: "100%" }}>
          <div className="chart-title">Grading</div>
          <div className="stat-hint">Submissions graded vs waiting</div>
          <div style={{ height: 170 }}>
            <Donut
              data={[
                { name: "Graded", value: an?.grading.graded ?? 0, color: "var(--teal)" },
                { name: "Pending", value: an?.grading.pending ?? 0, color: "var(--marigold)" },
              ]}
              center={an ? `${an.grading.graded + an.grading.pending}` : ""}
            />
          </div>
        </div>
      </div>

      {isManager ? (
        <>
          <div className="b-3"><Tile label="Students" value={data.students ?? 0} icon="users" tone="blue" /></div>
          <div className="b-3"><Tile label="Teachers" value={data.teachers ?? 0} icon="user" tone="teal" /></div>
          <div className="b-3"><Tile label="Pending admissions" value={data.pending_admissions ?? 0} icon="userPlus" tone="amber" hint="Awaiting a decision" /></div>
          <div className="b-3"><Tile label="Draft exams" value={data.unpublished_exams ?? 0} icon="clipboard" tone="violet" hint="Not yet published" /></div>
        </>
      ) : (
        <>
          <div className="b-3"><Tile label="My sections" value={data.my_sections ?? 0} icon="layers" tone="blue" /></div>
          <div className="b-3"><Tile label="My students" value={data.my_students ?? 0} icon="users" tone="teal" /></div>
          <div className="b-3"><Tile label="Periods today" value={data.my_periods_today ?? 0} icon="clock" tone="amber" /></div>
          <div className="b-3"><Tile label="Attendance marked" value={data.marked_today ?? 0} icon="checkCircle" tone="violet" hint="Entries today" /></div>
        </>
      )}

      <div className="b-6">
        <ChartCard title="Attendance" sub="% present, last 14 days" height={220}>
          {an ? <PercentLine data={an.attendance as unknown as Record<string, unknown>[]} /> : <Spinner />}
        </ChartCard>
      </div>
      <div className="b-6">
        <ChartCard title="Learning activity" sub="Lessons completed and submissions · last 14 days" height={220}>
          {an ? <ActivityChart data={an.activity} /> : <Spinner />}
        </ChartCard>
      </div>

      <div className="b-4">
        <ChartCard title="Grade distribution" sub="Graded assignments by score band" height={200}>
          {an ? <SimpleBars data={an.grade_bands as unknown as Record<string, unknown>[]} x="band" y="count" colors={bandColors} /> : <Spinner />}
        </ChartCard>
      </div>
      <div className="b-4">
        <ChartCard title="Course completion" sub="Average progress per course" height={200}>
          {an ? <SimpleBars data={an.courses as unknown as Record<string, unknown>[]} x="title" y="progress" unit="%" color="var(--teal)" /> : <Spinner />}
        </ChartCard>
      </div>
      <div className="b-4">
        <ChartCard title={isManager ? "Students by class" : "Course enrolment"} sub={isManager ? "Enrolled per class" : "Learners per course"} height={200}>
          {an ? (
            isManager ? (
              <SimpleBars data={an.by_class as unknown as Record<string, unknown>[]} x="name" y="students" color="var(--accent-2)" />
            ) : (
              <SimpleBars data={an.courses as unknown as Record<string, unknown>[]} x="title" y="enrolled" color="var(--accent-2)" />
            )
          ) : <Spinner />}
        </ChartCard>
      </div>

      {user.role === "TEACHER" && <div className="b-6"><TodaySchedule role={user.role} /></div>}
      <div className={user.role === "TEACHER" ? "b-6" : "b-12"}><RecentNotices /></div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared widgets                                                      */
/* ------------------------------------------------------------------ */

function CardList({ title, link, children }: { title: string; link?: { to: string; label: string }; children: ReactNode }) {
  return (
    <div className="card" style={{ height: "100%" }}>
      <div className="list-row">
        <strong style={{ flex: 1 }}>{title}</strong>
        {link && <Link to={link.to} className="link-btn">{link.label} →</Link>}
      </div>
      {children}
    </div>
  );
}

function TodaySchedule({ role, studentId }: { role: string; studentId?: string | number }) {
  const { data, loading } = useLoad(async () => {
    const query: Record<string, string | undefined> = {};
    if (role === "TEACHER") query.mine = "1";
    if (role === "PARENT") {
      if (!studentId) return [] as RoutinePeriod[];
      query.student = String(studentId);
    }
    try {
      return unwrapList<RoutinePeriod>(await api("/api/routine/", { query }));
    } catch {
      return [] as RoutinePeriod[];
    }
  }, [role, studentId]);

  const now = new Date();
  const dayIdx = (now.getDay() + 6) % 7;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const mins = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const periods = (data ?? []).filter((p) => p.day_of_week === dayIdx).sort((a, b) => a.period_no - b.period_no);

  return (
    <CardList title="Today's schedule" link={{ to: "/routine", label: "Full routine" }}>
      {loading && !data ? (
        <Spinner />
      ) : periods.length === 0 ? (
        <EmptyState glyph="☼" text={dayIdx > 4 ? "It's the weekend — no classes." : "No classes scheduled today."} />
      ) : (
        periods.map((p) => {
          const live = nowMin >= mins(p.start_time) && nowMin < mins(p.end_time);
          return (
            <div key={p.id} className={`list-row${live ? " now" : ""}`}>
              <div className="when">{p.start_time.slice(0, 5)}–{p.end_time.slice(0, 5)}</div>
              <div style={{ flex: 1 }}>
                <div className="what">{p.subject_name}</div>
                <div className="sub">{role === "TEACHER" ? p.section_label : p.teacher_name ?? "—"}{p.room ? ` · ${p.room}` : ""}</div>
              </div>
              {live && <span className="badge blue">Now</span>}
            </div>
          );
        })
      )}
    </CardList>
  );
}

function RecentNotices() {
  const { data, loading } = useLoad(async () => {
    try {
      return unwrapList<Notice>(await api("/api/notices/", { query: { page_size: 8 } }));
    } catch {
      return [] as Notice[];
    }
  }, []);
  const notices = (data ?? [])
    .slice()
    .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.created_at.localeCompare(a.created_at))
    .slice(0, 4);
  return (
    <CardList title="Latest notices" link={{ to: "/notices", label: "All notices" }}>
      {loading && !data ? (
        <Spinner />
      ) : notices.length === 0 ? (
        <EmptyState glyph="◈" text="No notices yet." />
      ) : (
        notices.map((n) => (
          <div key={n.id} className="list-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="what">
                {n.is_pinned && <span className="badge gold" style={{ marginRight: 6 }}>Pinned</span>}
                {n.title}
              </div>
              <div className="sub" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {formatDate(n.created_at)} · {n.body}
              </div>
            </div>
          </div>
        ))
      )}
    </CardList>
  );
}

function RecentAttendance({ studentId }: { studentId?: number }) {
  const { data, loading } = useLoad(async () => {
    if (!studentId) return [] as AttendanceRecord[];
    return unwrapList<AttendanceRecord>(await api("/api/attendance/", { query: { student: studentId, page_size: 100 } }));
  }, [studentId]);
  if (loading && !data) return <Spinner />;
  const records = (data ?? []).slice(0, 14).reverse();
  const chart = records.map((r) => ({
    label: r.date.slice(5),
    value: r.status === "P" ? 1 : r.status === "L" ? 0.75 : r.status === "H" ? 0.5 : 0,
  }));
  return (
    <ChartCard title="Recent attendance" sub="Last school days · 1 = present, 0 = absent" height={200}>
      {chart.length === 0 ? (
        <EmptyState text="No attendance records yet." />
      ) : (
        <SimpleBars data={chart as unknown as Record<string, unknown>[]} x="label" y="value" color="var(--teal)" />
      )}
    </ChartCard>
  );
}
