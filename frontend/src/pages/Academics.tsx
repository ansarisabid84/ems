import { FormEvent, useState } from "react";
import { api, unwrapList } from "../api/client";
import {
  SchoolClass,
  Section,
  Subject,
  TeacherProfile,
  TeachingAssignment,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  Field,
  Modal,
  PageHead,
  ROLE_COLOR,
  Spinner,
  useLoad,
} from "../components/ui";

type Tab = "classes" | "sections" | "subjects" | "allocation";

export default function Academics() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("classes");

  return (
    <>
      <PageHead
        eyebrow="Structure"
        title="Classes & subjects"
        sub="Define classes, split them into sections, and allocate teachers to subjects."
        spine={user ? ROLE_COLOR[user.role] : undefined}
      />
      <div className="toolbar">
        <div className="pill-tabs" role="tablist">
          {(
            [
              ["classes", "Classes"],
              ["sections", "Sections"],
              ["subjects", "Subjects"],
              ["allocation", "Allocation"],
            ] as [Tab, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? "active" : ""}
              onClick={() => setTab(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {tab === "classes" && <ClassesTab />}
      {tab === "sections" && <SectionsTab />}
      {tab === "subjects" && <SubjectsTab />}
      {tab === "allocation" && <AllocationTab />}
    </>
  );
}

function ClassesTab() {
  const { data, error, loading, reload } = useLoad(
    async () => unwrapList<SchoolClass>(await api("/api/classes/")),
    []
  );
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [level, setLevel] = useState("1");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      await api("/api/classes/", { method: "POST", body: { name, level: Number(level) } });
      setOpen(false);
      setName("");
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    if (!window.confirm("Delete this class and everything under it?")) return;
    await api(`/api/classes/${id}/`, { method: "DELETE" });
    reload();
  };

  return (
    <>
      <div className="toolbar">
        <div className="grow" />
        <button className="btn primary" onClick={() => setOpen(true)}>
          + Add class
        </button>
      </div>
      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : (data ?? []).length === 0 ? (
        <div className="card"><EmptyState text="No classes yet — add the first one." /></div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr><th>Class</th><th>Level</th><th>Sections</th><th></th></tr>
            </thead>
            <tbody>
              {(data ?? []).map((c) => (
                <tr key={c.id}>
                  <td><strong>{c.name}</strong></td>
                  <td className="num">{c.level}</td>
                  <td className="num">{c.sections_count}</td>
                  <td>
                    <button className="btn sm danger" onClick={() => remove(c.id)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <Modal title="Add class" onClose={() => setOpen(false)}>
          <form onSubmit={submit}>
            {formError && <ErrorNote message={formError} />}
            <Field label="Class name">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Grade 8 / FY B.Sc / Semester 1" required />
            </Field>
            <Field label="Level (sort order)">
              <input type="number" value={level} onChange={(e) => setLevel(e.target.value)} required />
            </Field>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
              <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Add class"}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function SectionsTab() {
  const { data, error, loading, reload } = useLoad(
    async () => unwrapList<Section>(await api("/api/sections/")),
    []
  );
  const { data: classes } = useLoad(
    async () => unwrapList<SchoolClass>(await api("/api/classes/")),
    []
  );
  const { data: teachers } = useLoad(
    async () => unwrapList<TeacherProfile>(await api("/api/teachers/", { query: { page_size: 200 } })),
    []
  );
  const [open, setOpen] = useState(false);
  const [classId, setClassId] = useState("");
  const [name, setName] = useState("A");
  const [room, setRoom] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      await api("/api/sections/", {
        method: "POST",
        body: {
          school_class: Number(classId),
          name,
          room,
          class_teacher: teacherId ? Number(teacherId) : null,
        },
      });
      setOpen(false);
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    if (!window.confirm("Delete this section?")) return;
    await api(`/api/sections/${id}/`, { method: "DELETE" });
    reload();
  };

  return (
    <>
      <div className="toolbar">
        <div className="grow" />
        <button className="btn primary" onClick={() => setOpen(true)}>+ Add section</button>
      </div>
      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr><th>Section</th><th>Room</th><th>Class teacher</th><th>Students</th><th></th></tr>
            </thead>
            <tbody>
              {(data ?? []).map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.label}</strong></td>
                  <td className="num">{s.room || "—"}</td>
                  <td>{s.class_teacher_name ?? "—"}</td>
                  <td className="num">{s.students_count}</td>
                  <td><button className="btn sm danger" onClick={() => remove(s.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <Modal title="Add section" onClose={() => setOpen(false)}>
          <form onSubmit={submit}>
            {formError && <ErrorNote message={formError} />}
            <Field label="Class">
              <select value={classId} onChange={(e) => setClassId(e.target.value)} required>
                <option value="">Select…</option>
                {(classes ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <div className="form-row">
              <Field label="Section name">
                <input value={name} onChange={(e) => setName(e.target.value)} required />
              </Field>
              <Field label="Room">
                <input value={room} onChange={(e) => setRoom(e.target.value)} />
              </Field>
            </div>
            <Field label="Class teacher (optional)">
              <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                <option value="">None</option>
                {(teachers ?? []).map((t) => (
                  <option key={t.id} value={t.id}>{t.user.full_name}</option>
                ))}
              </select>
            </Field>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
              <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Add section"}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function SubjectsTab() {
  const { data, error, loading, reload } = useLoad(
    async () => unwrapList<Subject>(await api("/api/subjects/")),
    []
  );
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      await api("/api/subjects/", { method: "POST", body: { name, code } });
      setName("");
      setCode("");
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    if (!window.confirm("Delete this subject?")) return;
    await api(`/api/subjects/${id}/`, { method: "DELETE" });
    reload();
  };

  return (
    <>
      {formError && <ErrorNote message={formError} />}
      <form className="toolbar" onSubmit={submit}>
        <input placeholder="Subject name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} style={{ width: 90 }} />
        <button className="btn primary" disabled={busy}>+ Add subject</button>
      </form>
      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead><tr><th>Subject</th><th>Code</th><th></th></tr></thead>
            <tbody>
              {(data ?? []).map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.name}</strong></td>
                  <td className="num">{s.code || "—"}</td>
                  <td><button className="btn sm danger" onClick={() => remove(s.id)}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function AllocationTab() {
  const { data, error, loading, reload } = useLoad(
    async () => unwrapList<TeachingAssignment>(await api("/api/assignments/")),
    []
  );
  const { data: sections } = useLoad(async () => unwrapList<Section>(await api("/api/sections/")), []);
  const { data: subjects } = useLoad(async () => unwrapList<Subject>(await api("/api/subjects/")), []);
  const { data: teachers } = useLoad(
    async () => unwrapList<TeacherProfile>(await api("/api/teachers/", { query: { page_size: 200 } })),
    []
  );
  const [sectionId, setSectionId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError("");
    try {
      await api("/api/assignments/", {
        method: "POST",
        body: { section: Number(sectionId), subject: Number(subjectId), teacher: Number(teacherId) },
      });
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    await api(`/api/assignments/${id}/`, { method: "DELETE" });
    reload();
  };

  return (
    <>
      {formError && <ErrorNote message={formError} />}
      <form className="toolbar" onSubmit={submit}>
        <select value={sectionId} onChange={(e) => setSectionId(e.target.value)} required>
          <option value="">Section…</option>
          {(sections ?? []).map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
          <option value="">Subject…</option>
          {(subjects ?? []).map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} required>
          <option value="">Teacher…</option>
          {(teachers ?? []).map((t) => (
            <option key={t.id} value={t.id}>{t.user.full_name}</option>
          ))}
        </select>
        <button className="btn primary" disabled={busy}>Allocate</button>
      </form>
      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : (data ?? []).length === 0 ? (
        <div className="card"><EmptyState text="No allocations yet." /></div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead><tr><th>Section</th><th>Subject</th><th>Teacher</th><th></th></tr></thead>
            <tbody>
              {(data ?? []).map((a) => (
                <tr key={a.id}>
                  <td>{a.section_label}</td>
                  <td><strong>{a.subject_name}</strong></td>
                  <td>{a.teacher_name}</td>
                  <td><button className="btn sm danger" onClick={() => remove(a.id)}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
