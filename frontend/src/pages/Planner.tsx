import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, unwrapList } from "../api/client";
import { Homework, StudentProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import Icon from "../components/Icon";
import { EmptyState, PageHead, ROLE_COLOR, Spinner, useLoad } from "../components/ui";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const key = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type Status = "done" | "late" | "soon" | "open";

function statusOf(a: Homework, isStaff: boolean): Status {
  if (!isStaff && a.my_submission) return "done";
  const due = a.due_at ? new Date(a.due_at).getTime() : 0;
  if (due < Date.now()) return "late";
  return due - Date.now() < 3 * 86400000 ? "soon" : "open";
}

export default function Planner() {
  const { user } = useAuth();
  const isStaff = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER"].includes(user?.role ?? "");
  const children: StudentProfile[] = user?.parent_profile?.children_detail ?? [];
  const [childId, setChildId] = useState("");
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selected, setSelected] = useState(key(new Date()));

  const { data, loading } = useLoad(
    async () =>
      unwrapList<Homework>(await api("/api/homework/", { query: { student: childId || undefined, page_size: 300 } })),
    [childId]
  );

  const byDay = useMemo(() => {
    const m = new Map<string, Homework[]>();
    for (const a of data ?? []) {
      if (!a.due_at) continue;
      const k = key(new Date(a.due_at));
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return m;
  }, [data]);

  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(1 - offset);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const todayKey = key(new Date());
  const monthLabel = cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  const dayItems = (byDay.get(selected) ?? []).slice().sort((a, b) => (a.due_at ?? "").localeCompare(b.due_at ?? ""));
  const upcoming = (data ?? [])
    .filter((a) => a.due_at && new Date(a.due_at).getTime() >= Date.now() && !(a.my_submission && !isStaff))
    .sort((a, b) => (a.due_at ?? "").localeCompare(b.due_at ?? ""))
    .slice(0, 5);

  const shift = (n: number) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1));
  const linkFor = (a: Homework) => `/courses/${a.course}?tab=work${childId ? `&student=${childId}` : ""}`;

  return (
    <>
      <PageHead
        eyebrow="Plan ahead"
        title="Planner"
        sub={isStaff ? "Assignment deadlines across your courses." : "Never miss a deadline — everything due, on one calendar."}
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          user?.role === "PARENT" && children.length > 0 ? (
            <select value={childId} onChange={(e) => setChildId(e.target.value)} aria-label="Choose child"
              style={{ border: "1px solid var(--line-strong)", borderRadius: 14, padding: "8px 12px", background: "var(--paper)" }}>
              {children.map((c) => (<option key={c.id} value={c.id}>{c.user.full_name}</option>))}
            </select>
          ) : undefined
        }
      />

      <div className="planner-layout">
        <div className="card card-pad">
          <div className="cal-head">
            <h3 style={{ fontSize: 20 }}>{monthLabel}</h3>
            <div style={{ display: "flex", gap: 6 }}>
              <button className="btn sm" onClick={() => shift(-1)} aria-label="Previous month"><span style={{ transform: "rotate(90deg)", display: "inline-flex" }}><Icon name="chevron" size={14} /></span></button>
              <button className="btn sm" onClick={() => { const n = new Date(); setCursor(new Date(n.getFullYear(), n.getMonth(), 1)); setSelected(todayKey); }}>Today</button>
              <button className="btn sm" onClick={() => shift(1)} aria-label="Next month"><span style={{ transform: "rotate(-90deg)", display: "inline-flex" }}><Icon name="chevron" size={14} /></span></button>
            </div>
          </div>
          <div className="cal-grid" role="grid" aria-label={monthLabel}>
            {WEEK.map((w) => (<div key={w} className="cal-dow">{w}</div>))}
            {cells.map((d) => {
              const k = key(d);
              const items = byDay.get(k) ?? [];
              return (
                <button
                  key={k}
                  className={`cal-cell${d.getMonth() !== cursor.getMonth() ? " muted" : ""}${k === todayKey ? " today" : ""}${k === selected ? " sel" : ""}`}
                  onClick={() => setSelected(k)}
                  aria-label={`${d.toDateString()}, ${items.length} due`}
                >
                  <span className="cal-num">{d.getDate()}</span>
                  <span className="cal-dots">
                    {items.slice(0, 4).map((a) => (<i key={a.id} className={`dot ${statusOf(a, isStaff)}`} />))}
                  </span>
                  {items.length > 0 && <span className="cal-count">{items.length}</span>}
                </button>
              );
            })}
          </div>
          <div className="cal-legend">
            <span><i className="dot done" /> Submitted</span>
            <span><i className="dot soon" /> Due within 3 days</span>
            <span><i className="dot open" /> Upcoming</span>
            <span><i className="dot late" /> Overdue / closed</span>
          </div>
        </div>

        <div>
          <div className="card">
            <div className="list-row">
              <strong>{new Date(selected + "T00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</strong>
            </div>
            {loading && !data ? (
              <Spinner />
            ) : dayItems.length === 0 ? (
              <EmptyState glyph="☼" text="Nothing due this day." />
            ) : (
              dayItems.map((a) => (
                <Link key={a.id} to={linkFor(a)} className="list-row" style={{ textDecoration: "none" }}>
                  <i className={`dot ${statusOf(a, isStaff)}`} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="what">{a.title}</div>
                    <div className="sub">{a.course_title} · {new Date(a.due_at!).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })} · {a.max_marks} marks</div>
                  </div>
                </Link>
              ))
            )}
          </div>
          <div className="card" style={{ marginTop: 14 }}>
            <div className="list-row"><strong>Coming up</strong></div>
            {upcoming.length === 0 ? (
              <EmptyState glyph="✓" text="No upcoming deadlines." />
            ) : (
              upcoming.map((a) => (
                <Link key={a.id} to={linkFor(a)} className="list-row" style={{ textDecoration: "none" }}>
                  <span className="when">{new Date(a.due_at!).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="what">{a.title}</div>
                    <div className="sub">{a.course_title}</div>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
}
