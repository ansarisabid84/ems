import { FormEvent, useEffect, useState } from "react";
import { api, unwrapList } from "../api/client";
import {
  Exam,
  ExamResult,
  Section,
  StudentProfile,
  Subject,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  Field,
  formatDate,
  Modal,
  PageHead,
  ROLE_COLOR,
  Spinner,
  useLoad,
} from "../components/ui";

export default function Exams() {
  const { user } = useAuth();
  const isManager = ["ADMIN", "PRINCIPAL", "MANAGEMENT"].includes(user?.role ?? "");
  const [create, setCreate] = useState(false);
  const [marksFor, setMarksFor] = useState<Exam | null>(null);
  const [actionError, setActionError] = useState("");

  const { data, error, loading, reload } = useLoad(
    async () => unwrapList<Exam>(await api("/api/exams/", { query: { page_size: 100 } })),
    []
  );
  const exams = data ?? [];

  const setPublish = async (exam: Exam, publish: boolean) => {
    setActionError("");
    try {
      await api(`/api/exams/${exam.id}/${publish ? "publish" : "unpublish"}/`, {
        method: "POST",
      });
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  };

  return (
    <>
      <PageHead
        eyebrow="Academics"
        title="Exams & marks"
        sub={
          isManager
            ? "Create exams, review marks and publish results to students and parents."
            : "Enter marks for the subjects and sections allocated to you."
        }
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          isManager ? (
            <button className="btn primary" onClick={() => setCreate(true)}>
              + New exam
            </button>
          ) : undefined
        }
      />

      {error && <ErrorNote message={error} />}
      {actionError && <ErrorNote message={actionError} />}
      {loading ? (
        <Spinner />
      ) : exams.length === 0 ? (
        <div className="card">
          <EmptyState text="No exams yet." />
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Exam</th>
                <th>Term</th>
                <th>Dates</th>
                <th>Entries</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {exams.map((exam) => (
                <tr key={exam.id}>
                  <td>
                    <strong>{exam.name}</strong>
                  </td>
                  <td>{exam.term || "—"}</td>
                  <td className="num">
                    {formatDate(exam.start_date)} – {formatDate(exam.end_date)}
                  </td>
                  <td className="num">{exam.results_count}</td>
                  <td>
                    {exam.is_published ? (
                      <span className="badge teal">Published</span>
                    ) : (
                      <span className="badge gold">Draft</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn sm" onClick={() => setMarksFor(exam)}>
                      Marks
                    </button>{" "}
                    {isManager &&
                      (exam.is_published ? (
                        <button className="btn sm" onClick={() => setPublish(exam, false)}>
                          Unpublish
                        </button>
                      ) : (
                        <button className="btn sm primary" onClick={() => setPublish(exam, true)}>
                          Publish
                        </button>
                      ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {create && <CreateExam onClose={() => setCreate(false)} onSaved={reload} />}
      {marksFor && <MarksEntry exam={marksFor} onClose={() => setMarksFor(null)} />}
    </>
  );
}

function CreateExam({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/exams/", {
        method: "POST",
        body: { name, term, start_date: start || null, end_date: end || null },
      });
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="New exam" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Exam name">
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Term">
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Term 1 · 2026-27" />
        </Field>
        <div className="form-row">
          <Field label="Start date">
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="End date">
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Creating…" : "Create exam"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MarksEntry({ exam, onClose }: { exam: Exam; onClose: () => void }) {
  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [rows, setRows] = useState<Record<number, { marks: string; max: string; grade: string; existing?: number }>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const { data: sections } = useLoad(
    async () => unwrapList<Section>(await api("/api/sections/")),
    []
  );
  const { data: subjects } = useLoad(
    async () => unwrapList<Subject>(await api("/api/subjects/")),
    []
  );
  const { data: students, loading } = useLoad(
    async () => {
      if (!sectionId) return [];
      return unwrapList<StudentProfile>(
        await api("/api/students/", { query: { section: sectionId, page_size: 200 } })
      );
    },
    [sectionId]
  );

  useEffect(() => {
    setMessage("");
    setError("");
    if (!sectionId || !subjectId) {
      setRows({});
      return;
    }
    api("/api/results/", { query: { exam: exam.id, section: sectionId, page_size: 500 } })
      .then((raw) => {
        const existing = unwrapList<ExamResult>(raw).filter(
          (r) => String(r.subject) === subjectId
        );
        const next: typeof rows = {};
        for (const r of existing) {
          next[r.student] = {
            marks: String(Number(r.marks_obtained)),
            max: String(Number(r.max_marks)),
            grade: r.grade,
            existing: r.id,
          };
        }
        setRows(next);
      })
      .catch(() => setRows({}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, subjectId, exam.id]);

  const save = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    let saved = 0;
    try {
      for (const student of students ?? []) {
        const row = rows[student.id];
        if (!row || row.marks === "") continue;
        const payload = {
          exam: exam.id,
          student: student.id,
          subject: Number(subjectId),
          marks_obtained: row.marks,
          max_marks: row.max || "100",
          grade: row.grade,
        };
        if (row.existing) {
          await api(`/api/results/${row.existing}/`, { method: "PATCH", body: payload });
        } else {
          const created = await api<ExamResult>("/api/results/", { method: "POST", body: payload });
          setRows((prev) => ({
            ...prev,
            [student.id]: { ...prev[student.id], existing: created.id },
          }));
        }
        saved += 1;
      }
      setMessage(`Saved marks for ${saved} students.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Marks · ${exam.name}`} onClose={onClose}>
      {exam.is_published && (
        <div className="badge gold" style={{ marginBottom: 12 }}>
          Published — teachers can no longer edit these marks.
        </div>
      )}
      <div className="form-row">
        <Field label="Section">
          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
            <option value="">Select…</option>
            {(sections ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Subject">
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">Select…</option>
            {(subjects ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {message && (
        <div className="badge teal" style={{ marginBottom: 10 }}>
          {message}
        </div>
      )}
      {error && <ErrorNote message={error} />}

      {sectionId && subjectId && (
        <>
          {loading ? (
            <Spinner />
          ) : (
            <div className="table-wrap">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Roll</th>
                    <th>Student</th>
                    <th>Marks</th>
                    <th>Max</th>
                    <th>Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {(students ?? []).map((s) => {
                    const row = rows[s.id] ?? { marks: "", max: "100", grade: "" };
                    const update = (patch: Partial<typeof row>) =>
                      setRows((prev) => ({ ...prev, [s.id]: { ...row, ...patch } }));
                    return (
                      <tr key={s.id}>
                        <td className="num">{s.roll_no}</td>
                        <td>{s.user.full_name}</td>
                        <td>
                          <input
                            className="mono"
                            style={{ width: 68, border: "1px solid var(--line-strong)", borderRadius: 7, padding: "4px 7px", background: "var(--card)" }}
                            inputMode="decimal"
                            value={row.marks}
                            onChange={(e) => update({ marks: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            className="mono"
                            style={{ width: 58, border: "1px solid var(--line-strong)", borderRadius: 7, padding: "4px 7px", background: "var(--card)" }}
                            inputMode="decimal"
                            value={row.max}
                            onChange={(e) => update({ max: e.target.value })}
                          />
                        </td>
                        <td>
                          <input
                            style={{ width: 52, border: "1px solid var(--line-strong)", borderRadius: 7, padding: "4px 7px", background: "var(--card)" }}
                            value={row.grade}
                            onChange={(e) => update({ grade: e.target.value })}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="modal-actions">
            <button className="btn" onClick={onClose}>
              Close
            </button>
            <button className="btn primary" onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save marks"}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
