import { FormEvent, useState } from "react";
import { api, unwrapList } from "../api/client";
import { Course, ThreadItem } from "../api/types";
import { ROLE_LABEL } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  Field,
  Modal,
  Ring,
  Spinner,
  StatCard,
  downloadCsv,
  formatDate,
  useLoad,
  useToast,
} from "../components/ui";
import { dueLabel } from "./CourseWork";

/* ------------------------------------------------------------------ */
/* Discussion forum                                                    */
/* ------------------------------------------------------------------ */

export function Discussion({ course }: { course: Course }) {
  const { user } = useAuth();
  const [composing, setComposing] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const { data, error, loading, reload } = useLoad(
    async () => unwrapList<ThreadItem>(await api("/api/threads/", { query: { course: course.id, page_size: 100 } })),
    [course.id]
  );
  const canPost = user?.role !== "PARENT";

  return (
    <>
      {canPost && (
        <div className="toolbar">
          <button className="btn primary" onClick={() => setComposing(true)}>+ Start a discussion</button>
        </div>
      )}
      {error && <ErrorNote message={error} />}
      {loading && !data ? (
        <Spinner />
      ) : (data ?? []).length === 0 ? (
        <div className="card"><EmptyState glyph="💬" text="No discussions yet — ask the first question." /></div>
      ) : (
        <div className="card">
          {(data ?? []).map((t) => (
            <div key={t.id} className="notice-item">
              <button className="thread-head" onClick={() => setOpenId(openId === t.id ? null : t.id)} aria-expanded={openId === t.id}>
                <span style={{ flex: 1, textAlign: "left" }}>
                  {t.is_pinned && <span className="badge gold" style={{ marginRight: 6 }}>Pinned</span>}
                  <span className="notice-title">{t.title}</span>
                  <span className="notice-meta" style={{ display: "block" }}>
                    {t.author_name} ({ROLE_LABEL[t.author_role]}) · {formatDate(t.created_at)} · {t.replies_count} replies
                  </span>
                </span>
                <span className="stat-hint">{openId === t.id ? "▲" : "▼"}</span>
              </button>
              {openId === t.id && <ThreadBody id={t.id} course={course} canPost={canPost} onChanged={reload} />}
            </div>
          ))}
        </div>
      )}
      {composing && <NewThread course={course} onClose={() => setComposing(false)} onSaved={reload} />}
    </>
  );
}

function ThreadBody({ id, course, canPost, onChanged }: { id: number; course: Course; canPost: boolean; onChanged: () => void }) {
  const toast = useToast();
  const { data, reload } = useLoad(() => api<ThreadItem>(`/api/threads/${id}/`), [id]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  if (!data) return <Spinner />;

  const reply = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/threads/${id}/reply/`, { method: "POST", body: { body } });
      setBody("");
      reload();
      onChanged();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  const act = async (path: string, method: "POST" | "DELETE", ok: string) => {
    try {
      await api(path, { method });
      toast(ok);
      onChanged();
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <div className="thread-body">
      <p className="notice-body">{data.body}</p>
      <div className="replies">
        {(data.replies ?? []).map((r) => (
          <div key={r.id} className="reply">
            <div className="notice-meta">
              <strong>{r.author_name}</strong>
              {r.author_role !== "STUDENT" && <span className="badge blue" style={{ marginLeft: 6 }}>{ROLE_LABEL[r.author_role]}</span>}
              {" · "}{formatDate(r.created_at)}
            </div>
            <div style={{ whiteSpace: "pre-wrap" }}>{r.body}</div>
          </div>
        ))}
      </div>
      {canPost && (
        <form onSubmit={reply} style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a reply…"
            aria-label="Reply"
            style={{ flex: 1, border: "1px solid var(--line-strong)", borderRadius: 14, padding: "8px 12px", background: "var(--paper)" }}
          />
          <button className="btn primary sm" disabled={busy || !body.trim()}>Reply</button>
        </form>
      )}
      <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
        {course.can_edit && (
          <button className="btn sm" onClick={() => act(`/api/threads/${id}/pin/`, "POST", "Pin updated.")}>
            {data.is_pinned ? "Unpin" : "Pin"}
          </button>
        )}
        {data.can_delete && (
          <button
            className="btn sm danger"
            onClick={() => window.confirm("Delete this discussion?") && act(`/api/threads/${id}/`, "DELETE", "Discussion deleted.")}
          >
            Delete
          </button>
        )}
      </div>
    </div>
  );
}

function NewThread({ course, onClose, onSaved }: { course: Course; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/api/threads/", { method: "POST", body: { course: course.id, title, body } });
      toast("Discussion posted.");
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Start a discussion" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus /></Field>
        <Field label="Details"><textarea value={body} onChange={(e) => setBody(e.target.value)} required /></Field>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? "Posting…" : "Post"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Teacher gradebook                                                   */
/* ------------------------------------------------------------------ */

interface GradebookData {
  assignments: { id: number; title: string; max_marks: number }[];
  rows: {
    student: number;
    name: string;
    roll_no: number;
    section: string | null;
    progress: number;
    marks: Record<string, { marks: number | null; late: boolean; submission: number } | null>;
    average: number | null;
  }[];
  stats: { enrolled: number; avg_progress: number; completed: number; submissions: number; to_grade: number; rating: number | null };
}

export function Gradebook({ course }: { course: Course }) {
  const { data, error, loading } = useLoad(() => api<GradebookData>(`/api/courses/${course.id}/gradebook/`), [course.id]);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorNote message={error} />;
  if (!data) return null;
  const s = data.stats;

  return (
    <>
      <div className="grid cols-4" style={{ marginBottom: 14 }}>
        <StatCard label="Enrolled" value={s.enrolled} />
        <StatCard label="Avg progress" value={`${s.avg_progress}%`} hint={`${s.completed} completed`} />
        <StatCard label="To grade" value={s.to_grade} hint={`${s.submissions} submissions`} />
        <StatCard label="Rating" value={s.rating ?? "—"} hint={s.rating ? "Student feedback" : "No ratings"} />
      </div>
      <div className="toolbar">
        <div className="grow" />
        <button
          className="btn sm"
          onClick={() =>
            downloadCsv(`${course.title}-gradebook.csv`, [
              ["Roll", "Student", "Section", "Progress %", ...data.assignments.map((a) => `${a.title} (/${a.max_marks})`), "Average %"],
              ...data.rows.map((r) => [
                r.roll_no, r.name, r.section, r.progress,
                ...data.assignments.map((a) => r.marks[String(a.id)]?.marks ?? ""),
                r.average,
              ]),
            ])
          }
        >
          ⇩ Export CSV
        </button>
      </div>
      <div className="card table-wrap">
        <table className="ledger">
          <thead>
            <tr>
              <th>Student</th>
              <th>Progress</th>
              {data.assignments.map((a) => (
                <th key={a.id} title={a.title}>{a.title.length > 16 ? a.title.slice(0, 15) + "…" : a.title} /{a.max_marks}</th>
              ))}
              <th>Avg</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.student}>
                <td><strong>{r.name}</strong><div className="stat-hint">{r.section ?? "—"} · #{r.roll_no}</div></td>
                <td style={{ minWidth: 110 }}>
                  <div className="bar"><i style={{ width: `${r.progress}%` }} /></div>
                  <span className="stat-hint mono">{r.progress}%</span>
                </td>
                {data.assignments.map((a) => {
                  const m = r.marks[String(a.id)];
                  return (
                    <td key={a.id} className="num">
                      {m == null ? <span className="badge red">—</span> : m.marks == null ? <span className="badge gold">review</span> : m.marks}
                    </td>
                  );
                })}
                <td className="num">{r.average != null ? `${r.average}%` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Student / parent grades for one course                              */
/* ------------------------------------------------------------------ */

interface MyGrades {
  student: string;
  overall: number | null;
  courses: {
    course: number;
    title: string;
    progress: number | null;
    average: number | null;
    items: {
      id: number; title: string; max_marks: number; due_at: string | null;
      status: "graded" | "submitted" | "missing"; marks: number | null; feedback: string; late: boolean;
    }[];
  }[];
}

export function CourseGradeTable({ entry }: { entry: MyGrades["courses"][number] }) {
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="card-pad hero-row" style={{ borderBottom: "1px solid var(--line)" }}>
        <Ring value={entry.average} size={64} />
        <div style={{ flex: 1 }}>
          <h3 style={{ fontSize: 17 }}>{entry.title}</h3>
          <div className="stat-hint">
            {entry.average != null ? `Assignment average ${entry.average}%` : "No graded work yet"}
            {entry.progress != null && ` · ${entry.progress}% of lessons done`}
          </div>
        </div>
      </div>
      {entry.items.length === 0 ? (
        <EmptyState text="No assignments yet." />
      ) : (
        entry.items.map((i) => (
          <div key={i.id} className="list-row" style={{ alignItems: "flex-start" }}>
            <div style={{ flex: 1 }}>
              <div className="what">{i.title}</div>
              <div className="sub">{dueLabel(i.due_at).text}{i.late ? " · submitted late" : ""}</div>
              {i.feedback && <div className="feedback-note">“{i.feedback}”</div>}
            </div>
            {i.status === "graded" ? (
              <span className="badge teal">{i.marks}/{i.max_marks}</span>
            ) : i.status === "submitted" ? (
              <span className="badge blue">Awaiting grade</span>
            ) : (
              <span className="badge red">Missing</span>
            )}
          </div>
        ))
      )}
    </div>
  );
}

export function MyCourseGrades({ course, studentQ }: { course: Course; studentQ?: string }) {
  const { data, error, loading } = useLoad(() => api<MyGrades>("/api/my-grades/", { query: { student: studentQ } }), [studentQ]);
  if (loading && !data) return <Spinner />;
  if (error) return <ErrorNote message={error} />;
  const entry = data?.courses.find((c) => c.course === course.id);
  if (!entry) return <div className="card"><EmptyState text="No grades for this course yet." /></div>;
  return <CourseGradeTable entry={entry} />;
}

export type { MyGrades };
