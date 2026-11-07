import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, unwrapList } from "../api/client";
import { Course, Section, StudentProfile, Subject } from "../api/types";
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
  useToast,
} from "../components/ui";

export const COVERS = ["indigo", "teal", "rose", "amber", "violet", "sky"];

export function Stars({ value }: { value: number | null }) {
  if (value == null) return <span className="stat-hint">No ratings yet</span>;
  return (
    <span className="stars" title={`${value} / 5`}>
      {"★".repeat(Math.round(value))}
      <span style={{ opacity: 0.25 }}>{"★".repeat(5 - Math.round(value))}</span>
      <span className="stat-hint" style={{ marginLeft: 6 }}>{value}</span>
    </span>
  );
}

export default function Courses() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isStaff = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER"].includes(user?.role ?? "");
  const children: StudentProfile[] = user?.parent_profile?.children_detail ?? [];
  const [childId, setChildId] = useState("");
  const [filter, setFilter] = useState<"all" | "mine" | "draft">("all");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  const { data, error, loading } = useLoad(
    async () =>
      unwrapList<Course>(
        await api("/api/courses/", { query: { student: childId || undefined, page_size: 100 } })
      ),
    [childId]
  );

  const term = search.trim().toLowerCase();
  const courses = (data ?? []).filter((c) => {
    if (filter === "mine" && !c.can_edit) return false;
    if (filter === "draft" && c.is_published) return false;
    return !term || `${c.title} ${c.code} ${c.subject_name ?? ""}`.toLowerCase().includes(term);
  });

  return (
    <>
      <PageHead
        eyebrow="Learning"
        title="Courses"
        sub={isStaff ? "Build, publish and track courses for your institution." : "Your enrolled courses — pick up where you left off."}
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          isStaff ? (
            <button className="btn primary" onClick={() => setCreating(true)}>
              + New course
            </button>
          ) : undefined
        }
      />

      <div className="toolbar">
        <input
          placeholder="Search courses…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search courses"
          style={{ minWidth: 220 }}
        />
        {isStaff && (
          <div className="pill-tabs">
            {(["all", "mine", "draft"] as const).map((f) => (
              <button key={f} className={filter === f ? "active" : ""} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f === "mine" ? "Mine" : "Drafts"}
              </button>
            ))}
          </div>
        )}
        {user?.role === "PARENT" && children.length > 0 && (
          <select value={childId} onChange={(e) => setChildId(e.target.value)} aria-label="Choose child">
            {children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.user.full_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : courses.length === 0 ? (
        <div className="card">
          <EmptyState glyph="▣" text={isStaff ? "No courses yet — create the first one." : "No courses have been assigned to you yet."} />
        </div>
      ) : (
        <div className="course-grid">
          {courses.map((c) => (
            <Link
              key={c.id}
              to={`/courses/${c.id}${childId ? `?student=${childId}` : ""}`}
              className="card course-card"
            >
              <div className={`course-cover cover-${c.cover}`}>
                <span className="cover-code">{c.code || c.subject_name || "Course"}</span>
                {!c.is_published && <span className="badge gold cover-flag">Draft</span>}
                <span className="cover-glyph">{c.title.charAt(0)}</span>
              </div>
              <div className="course-body">
                <div className="course-title">{c.title}</div>
                <div className="stat-hint">
                  {c.created_by_name ?? "—"} · {c.lesson_count} lessons
                </div>
                <Stars value={c.rating_avg} />
                {c.progress != null && (
                  <div style={{ marginTop: 10 }}>
                    <div className="bar">
                      <i style={{ width: `${c.progress}%` }} />
                    </div>
                    <div className="stat-hint" style={{ marginTop: 4 }}>
                      {c.progress === 100 ? "✓ Completed" : `${c.progress}% complete`}
                    </div>
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}

      {creating && (
        <NewCourse
          onClose={() => setCreating(false)}
          onCreated={(id) => navigate(`/courses/${id}/studio`)}
        />
      )}
    </>
  );
}

function NewCourse({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [subject, setSubject] = useState("");
  const [cover, setCover] = useState("indigo");
  const [sectionIds, setSectionIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { data: sections } = useLoad(async () => unwrapList<Section>(await api("/api/sections/")), []);
  const { data: subjects } = useLoad(async () => unwrapList<Subject>(await api("/api/subjects/")), []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const c = await api<Course>("/api/courses/", {
        method: "POST",
        body: {
          title,
          code,
          description,
          cover,
          subject: subject ? Number(subject) : null,
          sections: sectionIds,
          is_published: false,
        },
      });
      toast("Course created — add your first lessons.");
      onCreated(c.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="New course" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
        </Field>
        <div className="form-row">
          <Field label="Course code">
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. MAT101" />
          </Field>
          <Field label="Subject">
            <select value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">— none —</option>
              {(subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Description">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Cover colour">
          <div className="swatches">
            {COVERS.map((c) => (
              <button
                type="button"
                key={c}
                aria-label={c}
                aria-pressed={cover === c}
                className={`swatch cover-${c}${cover === c ? " sel" : ""}`}
                onClick={() => setCover(c)}
              />
            ))}
          </div>
        </Field>
        <Field label="Enrol sections (none selected = whole institution)">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {(sections ?? []).map((s) => (
              <button
                type="button"
                key={s.id}
                className={`btn sm${sectionIds.includes(s.id) ? " primary" : ""}`}
                onClick={() =>
                  setSectionIds((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))
                }
              >
                {s.label}
              </button>
            ))}
          </div>
        </Field>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Creating…" : "Create course"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
