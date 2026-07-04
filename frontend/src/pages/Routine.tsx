import { useState } from "react";
import { api, unwrapList } from "../api/client";
import { RoutinePeriod, Section, StudentProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  PageHead,
  ROLE_COLOR,
  Spinner,
  useLoad,
} from "../components/ui";

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export default function Routine() {
  const { user } = useAuth();
  const [sectionId, setSectionId] = useState<string>("");
  const [childId, setChildId] = useState<string>("");
  const [mineOnly, setMineOnly] = useState(user?.role === "TEACHER");

  const isManager = ["ADMIN", "PRINCIPAL", "MANAGEMENT"].includes(user?.role ?? "");
  const isTeacher = user?.role === "TEACHER";
  const isParent = user?.role === "PARENT";

  const { data: sections } = useLoad(
    async () =>
      isManager || isTeacher
        ? unwrapList<Section>(await api("/api/sections/"))
        : [],
    []
  );

  const children: StudentProfile[] = user?.parent_profile?.children_detail ?? [];

  const { data, error, loading } = useLoad(
    async () => {
      const query: Record<string, string | undefined> = {};
      if (isParent) query.student = childId || undefined;
      if ((isManager || isTeacher) && sectionId) query.section = sectionId;
      if (isTeacher && mineOnly) query.mine = "1";
      const raw = await api("/api/routine/", { query });
      return unwrapList<RoutinePeriod>(raw);
    },
    [sectionId, childId, mineOnly]
  );

  const periods = data ?? [];
  const byDay = DAY_NAMES.map((_, day) =>
    periods
      .filter((p) => p.day_of_week === day)
      .sort((a, b) => a.period_no - b.period_no)
  );
  const now = new Date();
  const todayIdx = (now.getDay() + 6) % 7; // Monday = 0
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const toMinutes = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };

  return (
    <>
      <PageHead
        eyebrow="Timetable"
        title="Class routine"
        sub={
          isTeacher && mineOnly
            ? "Your teaching periods for the week."
            : "Weekly schedule, Monday to Friday."
        }
        spine={user ? ROLE_COLOR[user.role] : undefined}
      />

      <div className="toolbar">
        {isParent && children.length > 0 && (
          <select value={childId} onChange={(e) => setChildId(e.target.value)}>
            {children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.user.full_name} · {c.section_label ?? "no section"}
              </option>
            ))}
          </select>
        )}
        {(isManager || isTeacher) && (
          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
            <option value="">{isTeacher ? "Filter by section…" : "All sections"}</option>
            {(sections ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        )}
        {isTeacher && (
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(e) => setMineOnly(e.target.checked)}
            />
            Only my periods
          </label>
        )}
      </div>

      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : periods.length === 0 ? (
        <div className="card">
          <EmptyState text="No routine has been published for this selection yet." />
        </div>
      ) : (
        <div className="routine-grid">
          {DAY_NAMES.map((name, day) => (
            <div key={name}>
              <div className="routine-day-label">
                {name}
                {day === todayIdx ? " · today" : ""}
              </div>
              {byDay[day].length === 0 && (
                <div className="period-card" style={{ color: "var(--ink-faint)" }}>
                  No classes
                </div>
              )}
              {byDay[day].map((p) => {
                const live =
                  day === todayIdx &&
                  nowMinutes >= toMinutes(p.start_time) &&
                  nowMinutes < toMinutes(p.end_time);
                return (
                  <div key={p.id} className={`period-card${live ? " now" : ""}`}>
                    <div className="time">
                      P{p.period_no} · {p.start_time.slice(0, 5)}–{p.end_time.slice(0, 5)}
                      {p.room ? ` · ${p.room}` : ""}
                    </div>
                    <div className="subj">{p.subject_name}</div>
                    <div className="who">
                      {(isManager || isTeacher) && !mineOnly
                        ? p.section_label
                        : p.teacher_name ?? "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
