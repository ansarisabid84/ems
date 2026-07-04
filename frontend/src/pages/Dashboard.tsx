import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, unwrapList } from "../api/client";
import { AttendanceRecord, StudentProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  PageHead,
  ROLE_COLOR,
  Spinner,
  StatCard,
  useLoad,
} from "../components/ui";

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
  attendance_today?: number;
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

export default function Dashboard() {
  const { user } = useAuth();
  const [childId, setChildId] = useState<string>("");
  const { data, error, loading } = useLoad<DashboardData>(
    () => api("/api/dashboard/", { query: { student: childId || undefined } }),
    [childId]
  );

  if (!user) return null;
  const spine = ROLE_COLOR[user.role];

  return (
    <>
      <PageHead
        eyebrow={`${user.school?.kind ?? "Institution"} · ${user.school?.code ?? ""}`}
        title={`Hello, ${user.first_name || user.username}`}
        sub="Here's what's happening at your institution today."
        spine={spine}
        actions={
          user.role === "PARENT" && data?.children?.length ? (
            <select value={childId} onChange={(e) => setChildId(e.target.value)}
              style={{ border: "1px solid var(--line-strong)", borderRadius: 10, padding: "8px 12px", background: "var(--card)" }}>
              {data.children.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.user.full_name}
                </option>
              ))}
            </select>
          ) : undefined
        }
      />

      {error && <ErrorNote message={error} />}
      {loading && <Spinner />}

      {data && ["ADMIN", "PRINCIPAL", "MANAGEMENT"].includes(data.role) && (
        <div className="grid cols-4">
          <StatCard label="Students" value={data.students ?? 0} />
          <StatCard label="Teachers" value={data.teachers ?? 0} />
          <StatCard label="Parents" value={data.parents ?? 0} />
          <StatCard label="Sections" value={data.sections ?? 0} />
          <StatCard label="Pending admissions" value={data.pending_admissions ?? 0} hint="Awaiting a decision" />
          <StatCard label="Draft exams" value={data.unpublished_exams ?? 0} hint="Not yet published" />
          <StatCard label="Notices" value={data.notices ?? 0} />
          <StatCard label="Content items" value={data.content_items ?? 0} hint="In the library" />
        </div>
      )}

      {data && data.role === "TEACHER" && (
        <div className="grid cols-4">
          <StatCard label="My sections" value={data.my_sections ?? 0} />
          <StatCard label="My students" value={data.my_students ?? 0} />
          <StatCard label="Periods today" value={data.my_periods_today ?? 0} />
          <StatCard label="Attendance marked today" value={data.marked_today ?? 0} />
        </div>
      )}

      {data && (data.role === "STUDENT" || data.role === "PARENT") && (
        <>
          <div className="grid cols-4">
            <StatCard
              label="Attendance"
              value={data.attendance_percent != null ? `${data.attendance_percent}%` : "—"}
              hint={data.student?.section_label ?? undefined}
            />
            <StatCard label="Periods today" value={data.periods_today ?? 0} />
            <StatCard label="Published results" value={data.published_results ?? 0} />
            <StatCard
              label="Average marks"
              value={data.average_marks != null ? data.average_marks : "—"}
              hint="Across published exams"
            />
          </div>
          <RecentAttendance studentId={data.student?.id} />
        </>
      )}
    </>
  );
}

function RecentAttendance({ studentId }: { studentId?: number }) {
  const { data, loading } = useLoad(
    async () => {
      if (!studentId) return [];
      const raw = await api("/api/attendance/", {
        query: { student: studentId, page_size: 100 },
      });
      return unwrapList<AttendanceRecord>(raw);
    },
    [studentId]
  );

  if (loading) return <Spinner />;
  const records = (data ?? []).slice(0, 14).reverse();
  if (!records.length)
    return (
      <div className="card" style={{ marginTop: 14 }}>
        <EmptyState text="No attendance records yet." />
      </div>
    );

  const chart = records.map((r) => ({
    day: r.date.slice(5),
    value: r.status === "P" ? 1 : r.status === "L" ? 0.75 : r.status === "H" ? 0.5 : 0,
  }));

  return (
    <div className="card card-pad" style={{ marginTop: 14 }}>
      <div className="stat-label" style={{ marginBottom: 10 }}>
        Last {records.length} school days · 1 = present, 0 = absent
      </div>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={chart}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
          <XAxis dataKey="day" tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }} />
          <YAxis domain={[0, 1]} ticks={[0, 0.5, 1]} tick={{ fontSize: 10, fontFamily: "IBM Plex Mono" }} width={28} />
          <Tooltip cursor={{ fill: "var(--paper)" }} />
          <Bar dataKey="value" fill="var(--teal)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
