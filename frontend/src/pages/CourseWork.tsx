import { FormEvent, useState } from "react";
import { api, unwrapList } from "../api/client";
import { Course, Homework, Submission } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { QrCode, qrLink } from "../components/Media";
import {
  EmptyState,
  ErrorNote,
  Field,
  Modal,
  Spinner,
  downloadCsv,
  useLoad,
  useToast,
} from "../components/ui";

export function dueLabel(due: string | null): { text: string; cls: string } {
  if (!due) return { text: "No deadline", cls: "" };
  const d = new Date(due);
  const diff = d.getTime() - Date.now();
  const when = d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  if (diff < 0) return { text: `Closed ${when}`, cls: "red" };
  const days = Math.floor(diff / 86400000);
  if (days === 0) return { text: `Due today · ${when}`, cls: "gold" };
  if (days <= 2) return { text: `Due in ${days}d · ${when}`, cls: "gold" };
  return { text: `Due ${when}`, cls: "" };
}

function toInputDate(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Shared by the course tab and the QR landing page. */
export function SubmitForm({
  assignment,
  endpoint,
  onDone,
}: {
  assignment: Homework;
  endpoint: string;
  onDone: () => void;
}) {
  const toast = useToast();
  const prev = assignment.my_submission;
  const [text, setText] = useState(prev?.text ?? "");
  const [link, setLink] = useState(prev?.link ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const graded = prev?.marks != null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("text", text);
      form.set("link", link);
      if (file) form.set("file", file);
      await api(endpoint, { method: "POST", form });
      toast(prev ? "Submission updated." : "Submitted — good luck!");
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (graded)
    return (
      <div className="card card-pad">
        <span className="badge teal">Graded</span>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 800, margin: "6px 0" }}>
          {Number(prev!.marks)} / {assignment.max_marks}
        </div>
        {prev!.feedback && <p style={{ color: "var(--ink-soft)" }}>“{prev!.feedback}”</p>}
        <div className="stat-hint">Graded submissions can&apos;t be edited.</div>
      </div>
    );

  return (
    <form onSubmit={submit}>
      {error && <ErrorNote message={error} />}
      {prev && (
        <div className="badge blue" style={{ marginBottom: 10 }}>
          Submitted {new Date(prev.submitted_at).toLocaleString("en-IN")} — you can resubmit until it&apos;s graded
        </div>
      )}
      <Field label="Your answer">
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your answer…" />
      </Field>
      <div className="form-row">
        <Field label="Link (optional)">
          <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" />
        </Field>
        <Field label={prev?.file_url ? "Replace file (optional)" : "File (optional)"}>
          <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </Field>
      </div>
      <button className="btn primary" disabled={busy}>
        {busy ? "Submitting…" : prev ? "Resubmit" : "Submit assignment"}
      </button>
    </form>
  );
}

export default function CourseWork({ course, studentQ }: { course: Course; studentQ?: string }) {
  const { user } = useAuth();
  const toast = useToast();
  const isStaff = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER"].includes(user?.role ?? "");
  const [editing, setEditing] = useState<Homework | "new" | null>(null);
  const [qr, setQr] = useState<Homework | null>(null);
  const [grading, setGrading] = useState<Homework | null>(null);
  const [submitting, setSubmitting] = useState<Homework | null>(null);

  const { data, error, loading, reload } = useLoad(
    async () =>
      unwrapList<Homework>(
        await api("/api/homework/", { query: { course: course.id, student: studentQ, page_size: 100 } })
      ),
    [course.id, studentQ]
  );

  const remove = async (a: Homework) => {
    if (!window.confirm(`Delete “${a.title}” and all its submissions?`)) return;
    try {
      await api(`/api/homework/${a.id}/`, { method: "DELETE" });
      toast("Assignment deleted.");
      reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <>
      {course.can_edit && (
        <div className="toolbar">
          <button className="btn primary" onClick={() => setEditing("new")}>+ New assignment</button>
        </div>
      )}
      {error && <ErrorNote message={error} />}
      {loading && !data ? (
        <Spinner />
      ) : (data ?? []).length === 0 ? (
        <div className="card"><EmptyState glyph="✎" text="No assignments in this course yet." /></div>
      ) : (
        <div className="work-list">
          {(data ?? []).map((a) => {
            const due = dueLabel(a.due_at);
            const sub = a.my_submission;
            return (
              <div key={a.id} className="card card-pad work-item">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="notice-title">
                    {a.title}
                    {!a.is_published && <span className="badge gold" style={{ marginLeft: 8 }}>Draft</span>}
                  </div>
                  <div className="notice-meta">
                    {due.text} · {a.max_marks} marks
                  </div>
                  {a.instructions && <p className="notice-body">{a.instructions}</p>}
                  {isStaff && (
                    <div className="stat-hint" style={{ marginTop: 6 }}>
                      {a.submissions_count} submitted · {a.graded_count} graded
                    </div>
                  )}
                </div>
                <div className="work-actions">
                  {!isStaff && (
                    <>
                      {sub ? (
                        sub.marks != null ? (
                          <span className="badge teal">{Number(sub.marks)}/{a.max_marks}</span>
                        ) : (
                          <span className="badge blue">Submitted{sub.is_late ? " · late" : ""}</span>
                        )
                      ) : (
                        <span className={`badge ${due.cls || "gold"}`}>Not submitted</span>
                      )}
                      {user?.role === "STUDENT" && (
                        <button className="btn sm primary" onClick={() => setSubmitting(a)}>
                          {sub ? (sub.marks != null ? "View" : "Edit") : "Submit"}
                        </button>
                      )}
                      {user?.role === "PARENT" && sub?.feedback && (
                        <div className="stat-hint" style={{ maxWidth: 220 }}>“{sub.feedback}”</div>
                      )}
                    </>
                  )}
                  {isStaff && (
                    <>
                      <button className="btn sm" onClick={() => setQr(a)}>▦ QR</button>
                      <button className="btn sm primary" onClick={() => setGrading(a)}>Grade</button>
                      {course.can_edit && (
                        <>
                          <button className="btn sm" onClick={() => setEditing(a)}>Edit</button>
                          <button className="btn sm danger" onClick={() => remove(a)}>Delete</button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <AssignmentEditor
          course={course}
          assignment={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={reload}
        />
      )}
      {qr && <QrModal assignment={qr} onClose={() => setQr(null)} onChanged={reload} />}
      {grading && <GradingModal assignment={grading} onClose={() => { setGrading(null); reload(); }} />}
      {submitting && (
        <Modal title={submitting.title} onClose={() => setSubmitting(null)}>
          <p className="notice-body" style={{ marginTop: 0 }}>{submitting.instructions}</p>
          <div className="stat-hint" style={{ marginBottom: 12 }}>{dueLabel(submitting.due_at).text} · {submitting.max_marks} marks</div>
          <SubmitForm
            assignment={submitting}
            endpoint={`/api/homework/${submitting.id}/submit/`}
            onDone={() => { setSubmitting(null); reload(); }}
          />
        </Modal>
      )}
    </>
  );
}

function AssignmentEditor({
  course,
  assignment,
  onClose,
  onSaved,
}: {
  course: Course;
  assignment: Homework | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState(assignment?.title ?? "");
  const [instructions, setInstructions] = useState(assignment?.instructions ?? "");
  const [due, setDue] = useState(toInputDate(assignment?.due_at ?? null));
  const [max, setMax] = useState(String(assignment?.max_marks ?? 10));
  const [published, setPublished] = useState(assignment?.is_published ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = {
        course: course.id,
        title,
        instructions,
        due_at: due ? new Date(due).toISOString() : null,
        max_marks: Number(max),
        is_published: published,
      };
      if (assignment) await api(`/api/homework/${assignment.id}/`, { method: "PATCH", body });
      else await api("/api/homework/", { method: "POST", body });
      toast(assignment ? "Assignment updated." : "Assignment created.");
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={assignment ? "Edit assignment" : "New assignment"} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus /></Field>
        <Field label="Instructions"><textarea value={instructions} onChange={(e) => setInstructions(e.target.value)} /></Field>
        <div className="form-row">
          <Field label="Deadline (optional)"><input type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
          <Field label="Max marks"><input type="number" min={1} value={max} onChange={(e) => setMax(e.target.value)} required /></Field>
        </div>
        <label style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 13.5 }}>
          <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
          Visible to students
        </label>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}

function QrModal({ assignment, onClose, onChanged }: { assignment: Homework; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const [token, setToken] = useState(assignment.qr_token ?? "");
  const link = qrLink(token);

  const regenerate = async () => {
    if (!window.confirm("Generate a new QR code? The old printed/projected code will stop working.")) return;
    try {
      const r = await api<{ qr_token: string }>(`/api/homework/${assignment.id}/regenerate_qr/`, { method: "POST" });
      setToken(r.qr_token);
      onChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <Modal title="Submit by QR" onClose={onClose}>
      <div className="qr-sheet">
        <div className="qr-title">{assignment.title}</div>
        <div className="stat-hint">{assignment.course_title}</div>
        <QrCode value={link} size={240} />
        <div className="qr-steps">
          Students: open EMS → <strong>Scan &amp; submit</strong> → point the camera here. Or scan with the phone camera.
        </div>
        <div className="mono qr-link">{link}</div>
      </div>
      <div className="modal-actions no-print">
        <button className="btn" onClick={() => navigator.clipboard?.writeText(link).then(() => toast("Link copied."))}>Copy link</button>
        <button className="btn" onClick={regenerate}>New code</button>
        <button className="btn primary" onClick={() => window.print()}>⎙ Print</button>
      </div>
    </Modal>
  );
}

function GradingModal({ assignment, onClose }: { assignment: Homework; onClose: () => void }) {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(
    () =>
      api<{ submissions: Submission[]; missing: { id: number; name: string; roll_no: number }[] }>(
        `/api/homework/${assignment.id}/submissions/`
      ),
    [assignment.id]
  );

  return (
    <Modal title={`Grade · ${assignment.title}`} onClose={onClose}>
      <div className="grading">
        {error && <ErrorNote message={error} />}
        {loading && !data ? (
          <Spinner />
        ) : (
          <>
            <div className="toolbar" style={{ marginBottom: 8 }}>
              <span className="stat-hint">
                {data?.submissions.length ?? 0} submitted · {data?.missing.length ?? 0} missing · out of {assignment.max_marks}
              </span>
              <div className="grow" />
              <button
                className="btn sm"
                disabled={!data?.submissions.length}
                onClick={() =>
                  downloadCsv(`${assignment.title}-grades.csv`, [
                    ["Roll", "Student", "Submitted", "Late", "Marks", "Max", "Feedback"],
                    ...(data?.submissions ?? []).map((s) => [
                      s.roll_no, s.student_name, s.submitted_at, s.is_late ? "yes" : "no", s.marks, assignment.max_marks, s.feedback,
                    ]),
                  ])
                }
              >
                ⇩ CSV
              </button>
            </div>
            {(data?.submissions ?? []).length === 0 && <EmptyState text="No submissions yet." />}
            {(data?.submissions ?? []).map((s) => (
              <GradeRow key={s.id} sub={s} max={assignment.max_marks} onSaved={() => { toast("Grade saved."); reload(); }} />
            ))}
            {(data?.missing ?? []).length > 0 && (
              <div style={{ marginTop: 14 }}>
                <div className="stat-label">Not submitted</div>
                <div className="chips" style={{ marginTop: 6 }}>
                  {data!.missing.map((m) => (
                    <span key={m.id} className="chip">{m.name}</span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <div className="modal-actions">
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

function GradeRow({ sub, max, onSaved }: { sub: Submission; max: number; onSaved: () => void }) {
  const toast = useToast();
  const [marks, setMarks] = useState(sub.marks != null ? String(Number(sub.marks)) : "");
  const [feedback, setFeedback] = useState(sub.feedback);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await api(`/api/submissions/${sub.id}/grade/`, { method: "PATCH", body: { marks, feedback } });
      onSaved();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grade-row">
      <div className="grade-top">
        <strong>{sub.student_name}</strong>
        <span className="stat-hint">
          #{sub.roll_no} · {new Date(sub.submitted_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
        </span>
        {sub.via_qr && <span className="badge violet">QR</span>}
        {sub.is_late && <span className="badge red">Late</span>}
        {sub.marks != null && <span className="badge teal">Graded</span>}
      </div>
      {sub.text && <p className="notice-body" style={{ margin: "4px 0" }}>{sub.text}</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {sub.file_url && <a className="btn sm" href={sub.file_url} target="_blank" rel="noreferrer">⇩ File</a>}
        {sub.link && <a className="btn sm" href={sub.link} target="_blank" rel="noreferrer noopener">↗ Link</a>}
      </div>
      <div className="grade-inputs">
        <input
          type="number"
          min={0}
          max={max}
          step="0.5"
          value={marks}
          onChange={(e) => setMarks(e.target.value)}
          placeholder={`/ ${max}`}
          aria-label={`Marks for ${sub.student_name}`}
          style={{ width: 90 }}
        />
        <input
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Feedback for the student…"
          aria-label={`Feedback for ${sub.student_name}`}
          style={{ flex: 1, minWidth: 140 }}
        />
        <button className="btn sm primary" disabled={busy} onClick={save}>Save</button>
      </div>
    </div>
  );
}
