import { useState } from "react";
import { api, unwrapList } from "../api/client";
import {
  AttendanceRecord,
  AttendanceSummary,
  StudentProfile,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  formatDate,
  PageHead,
  ROLE_COLOR,
  Ring,
  Spinner,
  StatCard,
  useLoad,
} from "../components/ui";

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  P: { label: "Present", cls: "teal" },
  A: { label: "Absent", cls: "red" },
  L: { label: "Late", cls: "gold" },
  H: { label: "Half day", cls: "violet" },
};

export default function Attendance() {
  const { user } = useAuth();
  const children: StudentProfile[] = user?.parent_profile?.children_detail ?? [];
  const [childId, setChildId] = useState<string>("");
  const [month, setMonth] = useState<string>("");

  const { data: summary } = useLoad<AttendanceSummary | null>(
    () =>
      api<AttendanceSummary>("/api/attendance/summary/", {
        query: { student: childId || undefined },
      }).catch(() => null),
    [childId]
  );

  const { data, error, loading } = useLoad(
    async () => {
      const raw = await api("/api/attendance/", {
        query: { student: childId || undefined, month: month || undefined },
      });
      return unwrapList<AttendanceRecord>(raw);
    },
    [childId, month]
  );

  const records = data ?? [];

  return (
    <>
      <PageHead
        eyebrow="Records"
        title="Attendance"
        sub="Day-by-day register and running percentage."
        spine={user ? ROLE_COLOR[user.role] : undefined}
      />

      <div className="toolbar">
        {user?.role === "PARENT" && children.length > 0 && (
          <select value={childId} onChange={(e) => setChildId(e.target.value)}>
            {children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.user.full_name}
              </option>
            ))}
          </select>
        )}
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          aria-label="Filter by month"
        />
        {month && (
          <button className="btn sm" onClick={() => setMonth("")}>
            Clear month
          </button>
        )}
      </div>

      {summary && summary.percentage != null && (
        <div className="card card-pad hero-row" style={{ marginBottom: 14 }}>
          <Ring value={summary.percentage} />
          <div>
            <div className="stat-label">Overall attendance</div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700 }}>
              {summary.percentage >= 75
                ? "You're on track."
                : "Below the 75% requirement."}
            </div>
            <div className="page-sub">
              {summary.percentage >= 75
                ? `${summary.present} present out of ${summary.total_days} recorded days.`
                : `Attendance is low — aim to attend the next classes to recover.`}
            </div>
          </div>
        </div>
      )}
      {summary && (
        <div className="grid cols-4" style={{ marginBottom: 16 }}>
          <StatCard
            label="Attendance"
            value={summary.percentage != null ? `${summary.percentage}%` : "—"}
            hint={`${summary.total_days} school days recorded`}
          />
          <StatCard label="Present" value={summary.present} />
          <StatCard label="Absent" value={summary.absent} />
          <StatCard label="Late / half day" value={summary.late + summary.half_day} />
        </div>
      )}

      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : records.length === 0 ? (
        <div className="card">
          <EmptyState text="No attendance entries for this period." />
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => {
                const badge = STATUS_BADGE[r.status];
                return (
                  <tr key={r.id}>
                    <td className="num">{formatDate(r.date)}</td>
                    <td>
                      <span className={`badge ${badge.cls}`}>{badge.label}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
