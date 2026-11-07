import { FormEvent, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, unwrapList } from "../api/client";
import { Course, CourseModule, Lesson, LessonKind, QuizQuestion, Section, Subject } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import Markdown from "../components/Markdown";
import { embedUrl } from "../components/Media";
import { EmptyState, ErrorNote, Field, Modal, PageHead, ROLE_COLOR, Spinner, useLoad, useToast } from "../components/ui";
import { COVERS } from "./Courses";
import { KIND_ICON } from "./CourseView";

const KINDS: { value: LessonKind; label: string }[] = [
  { value: "VIDEO", label: "Video" },
  { value: "READING", label: "Reading" },
  { value: "FILE", label: "File / PDF" },
  { value: "LINK", label: "External link" },
  { value: "QUIZ", label: "Quiz" },
];

export default function CourseStudio() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data: course, error, loading, reload } = useLoad(() => api<Course>(`/api/courses/${id}/`), [id]);
  const [lessonEdit, setLessonEdit] = useState<{ moduleId: number; lessonId: number | null } | null>(null);

  if (loading && !course) return <Spinner />;
  if (error) return <ErrorNote message={error} />;
  if (!course) return null;
  if (!course.can_edit) return <ErrorNote message="You can only edit your own courses." />;

  const modules = course.modules ?? [];

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const swap = <T extends { id: number; order: number }>(list: T[], idx: number, dir: -1 | 1, path: string) => {
    const a = list[idx];
    const b = list[idx + dir];
    if (!b) return;
    // use positions rather than stored values so duplicated orders can't break swapping
    return run(async () => {
      await api(`${path}/${a.id}/`, { method: "PATCH", body: { order: idx + dir + 1 } });
      await api(`${path}/${b.id}/`, { method: "PATCH", body: { order: idx + 1 } });
    });
  };

  const addModule = () => {
    const title = window.prompt("Module title", `Module ${modules.length + 1}`);
    if (!title?.trim()) return;
    run(() => api("/api/modules/", { method: "POST", body: { course: course.id, title: title.trim(), order: modules.length + 1 } }), "Module added.");
  };

  const renameModule = (m: CourseModule) => {
    const title = window.prompt("Module title", m.title);
    if (!title?.trim() || title === m.title) return;
    run(() => api(`/api/modules/${m.id}/`, { method: "PATCH", body: { title: title.trim() } }));
  };

  const deleteModule = (m: CourseModule) => {
    if (!window.confirm(`Delete “${m.title}” and its ${m.lessons.length} lessons?`)) return;
    run(() => api(`/api/modules/${m.id}/`, { method: "DELETE" }), "Module deleted.");
  };

  const togglePublish = (l: { id: number; is_published: boolean }) =>
    run(() => api(`/api/lessons/${l.id}/`, { method: "PATCH", body: { is_published: !l.is_published } }));

  const deleteLesson = (l: { id: number; title: string }) => {
    if (!window.confirm(`Delete lesson “${l.title}”?`)) return;
    run(() => api(`/api/lessons/${l.id}/`, { method: "DELETE" }), "Lesson deleted.");
  };

  const deleteCourse = async () => {
    if (!window.confirm(`Delete “${course.title}”, all lessons, assignments and submissions? This cannot be undone.`)) return;
    try {
      await api(`/api/courses/${course.id}/`, { method: "DELETE" });
      toast("Course deleted.");
      navigate("/courses");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <>
      <PageHead
        eyebrow="Course studio"
        title={course.title}
        sub="Build the outline, write lessons, add quizzes — students see published lessons only."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="btn" to={`/courses/${course.id}`}>Preview as learner →</Link>
            <button
              className={`btn ${course.is_published ? "" : "primary"}`}
              onClick={() =>
                run(
                  () => api(`/api/courses/${course.id}/`, { method: "PATCH", body: { is_published: !course.is_published } }),
                  course.is_published ? "Course unpublished." : "Course published — students can see it now."
                )
              }
            >
              {course.is_published ? "Unpublish" : "Publish course"}
            </button>
          </div>
        }
      />

      <div className="studio-layout">
        <div>
          <div className="section-title" style={{ marginTop: 0 }}>
            Outline
            <span className="grow" />
            <button className="btn sm primary" onClick={addModule}>+ Module</button>
          </div>
          {modules.length === 0 && (
            <div className="card"><EmptyState glyph="▣" text="Add your first module, then add lessons to it." /></div>
          )}
          {modules.map((m, mi) => (
            <div key={m.id} className="card studio-mod">
              <div className="studio-mod-head">
                <strong style={{ flex: 1 }}>{m.title}</strong>
                <button className="btn sm" aria-label="Move up" disabled={mi === 0} onClick={() => swap(modules, mi, -1, "/api/modules")}>↑</button>
                <button className="btn sm" aria-label="Move down" disabled={mi === modules.length - 1} onClick={() => swap(modules, mi, 1, "/api/modules")}>↓</button>
                <button className="btn sm" onClick={() => renameModule(m)}>Rename</button>
                <button className="btn sm danger" onClick={() => deleteModule(m)}>Delete</button>
              </div>
              {m.lessons.map((l, li) => (
                <div key={l.id} className="studio-lesson">
                  <span className="ol-mark">{KIND_ICON[l.kind]}</span>
                  <button className="link-btn" style={{ flex: 1, textAlign: "left", color: "var(--ink)" }} onClick={() => setLessonEdit({ moduleId: m.id, lessonId: l.id })}>
                    {l.title}
                  </button>
                  <label className="switch" title="Visible to students">
                    <input type="checkbox" checked={l.is_published} onChange={() => togglePublish(l)} aria-label={`Publish ${l.title}`} />
                    <span>{l.is_published ? "Live" : "Draft"}</span>
                  </label>
                  <button className="btn sm" aria-label="Move up" disabled={li === 0} onClick={() => swap(m.lessons, li, -1, "/api/lessons")}>↑</button>
                  <button className="btn sm" aria-label="Move down" disabled={li === m.lessons.length - 1} onClick={() => swap(m.lessons, li, 1, "/api/lessons")}>↓</button>
                  <button className="btn sm danger" onClick={() => deleteLesson(l)}>✕</button>
                </div>
              ))}
              <button className="btn sm" style={{ margin: "10px 14px" }} onClick={() => setLessonEdit({ moduleId: m.id, lessonId: null })}>
                + Add lesson
              </button>
            </div>
          ))}
        </div>

        <div>
          <CourseSettings course={course} onSaved={reload} />
          <button className="btn danger" style={{ marginTop: 14 }} onClick={deleteCourse}>Delete course</button>
        </div>
      </div>

      {lessonEdit && (
        <LessonEditor
          moduleId={lessonEdit.moduleId}
          lessonId={lessonEdit.lessonId}
          nextOrder={(modules.find((m) => m.id === lessonEdit.moduleId)?.lessons.length ?? 0) + 1}
          onClose={() => setLessonEdit(null)}
          onSaved={reload}
        />
      )}
    </>
  );
}

function CourseSettings({ course, onSaved }: { course: Course; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(course.title);
  const [code, setCode] = useState(course.code);
  const [description, setDescription] = useState(course.description);
  const [cover, setCover] = useState(course.cover);
  const [subject, setSubject] = useState(course.subject ? String(course.subject) : "");
  const [sectionIds, setSectionIds] = useState<number[]>(course.sections);
  const [busy, setBusy] = useState(false);
  const { data: sections } = useLoad(async () => unwrapList<Section>(await api("/api/sections/")), []);
  const { data: subjects } = useLoad(async () => unwrapList<Subject>(await api("/api/subjects/")), []);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/api/courses/${course.id}/`, {
        method: "PATCH",
        body: { title, code, description, cover, subject: subject ? Number(subject) : null, sections: sectionIds },
      });
      toast("Course settings saved.");
      onSaved();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card card-pad" onSubmit={save}>
      <h3 style={{ fontSize: 16, marginBottom: 12 }}>Course settings</h3>
      <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} required /></Field>
      <div className="form-row">
        <Field label="Code"><input value={code} onChange={(e) => setCode(e.target.value)} /></Field>
        <Field label="Subject">
          <select value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">— none —</option>
            {(subjects ?? []).map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
          </select>
        </Field>
      </div>
      <Field label="Description"><textarea value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <Field label="Cover">
        <div className="swatches">
          {COVERS.map((c) => (
            <button type="button" key={c} aria-label={c} aria-pressed={cover === c} className={`swatch cover-${c}${cover === c ? " sel" : ""}`} onClick={() => setCover(c)} />
          ))}
        </div>
      </Field>
      <Field label="Enrolled sections (none = everyone)">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(sections ?? []).map((s) => (
            <button type="button" key={s.id} className={`btn sm${sectionIds.includes(s.id) ? " primary" : ""}`}
              onClick={() => setSectionIds((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))}>
              {s.label}
            </button>
          ))}
        </div>
      </Field>
      <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
    </form>
  );
}

function LessonEditor({
  moduleId,
  lessonId,
  nextOrder,
  onClose,
  onSaved,
}: {
  moduleId: number;
  lessonId: number | null;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const { data: existing, loading } = useLoad<Lesson | null>(
    async () => (lessonId ? api<Lesson>(`/api/lessons/${lessonId}/`) : null),
    [lessonId]
  );
  if (lessonId && loading) return <Modal title="Edit lesson" onClose={onClose}><Spinner /></Modal>;
  return <LessonForm lesson={existing} moduleId={moduleId} nextOrder={nextOrder} onClose={onClose} onSaved={() => { toast(lessonId ? "Lesson saved." : "Lesson added."); onSaved(); }} />;
}

function LessonForm({
  lesson,
  moduleId,
  nextOrder,
  onClose,
  onSaved,
}: {
  lesson: Lesson | null;
  moduleId: number;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(lesson?.title ?? "");
  const [kind, setKind] = useState<LessonKind>(lesson?.kind ?? "VIDEO");
  const [body, setBody] = useState(lesson?.body ?? "");
  const [url, setUrl] = useState(lesson?.video_url ?? "");
  const [duration, setDuration] = useState(String(lesson?.duration_min ?? 0));
  const [published, setPublished] = useState(lesson?.is_published ?? true);
  const [quiz, setQuiz] = useState<QuizQuestion[]>(lesson?.quiz ?? []);
  const [pass, setPass] = useState(String(lesson?.pass_percent ?? 60));
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = {
        module: moduleId,
        title,
        kind,
        body,
        video_url: kind === "VIDEO" || kind === "LINK" ? url : "",
        duration_min: Number(duration) || 0,
        is_published: published,
        quiz: kind === "QUIZ" ? quiz : [],
        pass_percent: Number(pass) || 60,
      };
      const saved = lesson
        ? await api<Lesson>(`/api/lessons/${lesson.id}/`, { method: "PATCH", body: payload })
        : await api<Lesson>("/api/lessons/", { method: "POST", body: { ...payload, order: nextOrder } });
      if (file && (kind === "FILE" || kind === "VIDEO")) {
        const form = new FormData();
        form.set("file", file);
        await api(`/api/lessons/${saved.id}/upload/`, { method: "POST", form });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const setQ = (i: number, patch: Partial<QuizQuestion>) =>
    setQuiz((qs) => qs.map((q, n) => (n === i ? { ...q, ...patch } : q)));

  return (
    <Modal title={lesson ? "Edit lesson" : "Add lesson"} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus /></Field>
        <div className="form-row">
          <Field label="Type">
            <select value={kind} onChange={(e) => setKind(e.target.value as LessonKind)}>
              {KINDS.map((k) => (<option key={k.value} value={k.value}>{k.label}</option>))}
            </select>
          </Field>
          <Field label="Duration (minutes)"><input type="number" min={0} value={duration} onChange={(e) => setDuration(e.target.value)} /></Field>
        </div>

        {(kind === "VIDEO" || kind === "LINK") && (
          <Field label={kind === "VIDEO" ? "Video URL (YouTube, Vimeo or direct .mp4)" : "Link URL"}>
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            {kind === "VIDEO" && url && !embedUrl(url) && !/\.(mp4|webm|ogg)(\?|$)/i.test(url) && (
              <span className="stat-hint">Not a recognised video link — upload a file below or use YouTube/Vimeo/.mp4.</span>
            )}
          </Field>
        )}
        {(kind === "FILE" || kind === "VIDEO") && (
          <Field label={`${kind === "VIDEO" ? "…or upload a video" : "File (PDF, image, document)"}${lesson?.file_url ? " — a file is already attached" : ""}`}>
            <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
        )}

        {kind !== "QUIZ" && (
          <Field label="Text (markdown: # heading, **bold**, - list, > quote)">
            <div className="toolbar" style={{ marginBottom: 4 }}>
              <button type="button" className="btn sm" onClick={() => setPreview((p) => !p)}>{preview ? "Edit" : "Preview"}</button>
            </div>
            {preview ? <div className="card card-pad"><Markdown text={body || "_Nothing to preview_"} /></div> : <textarea value={body} onChange={(e) => setBody(e.target.value)} style={{ minHeight: 160 }} />}
          </Field>
        )}

        {kind === "QUIZ" && (
          <div>
            <Field label="Pass mark (%)"><input type="number" min={1} max={100} value={pass} onChange={(e) => setPass(e.target.value)} /></Field>
            {quiz.map((q, i) => (
              <div key={i} className="card card-pad quiz-edit">
                <div style={{ display: "flex", gap: 8 }}>
                  <input value={q.q} onChange={(e) => setQ(i, { q: e.target.value })} placeholder={`Question ${i + 1}`} style={{ flex: 1 }} aria-label={`Question ${i + 1}`} />
                  <button type="button" className="btn sm danger" onClick={() => setQuiz((qs) => qs.filter((_, n) => n !== i))}>✕</button>
                </div>
                {q.options.map((o, oi) => (
                  <label key={oi} className="quiz-edit-opt">
                    <input type="radio" name={`ans${i}`} checked={q.answer === oi} onChange={() => setQ(i, { answer: oi })} aria-label="Correct answer" />
                    <input value={o} onChange={(e) => setQ(i, { options: q.options.map((x, n) => (n === oi ? e.target.value : x)) })} placeholder={`Option ${oi + 1}`} />
                  </label>
                ))}
                <button type="button" className="btn sm" disabled={q.options.length >= 6}
                  onClick={() => setQ(i, { options: [...q.options, ""] })}>+ Option</button>
              </div>
            ))}
            <button type="button" className="btn sm" onClick={() => setQuiz((qs) => [...qs, { q: "", options: ["", ""], answer: 0 }])}>+ Add question</button>
            <div className="stat-hint" style={{ marginTop: 6 }}>Select the radio next to the correct option.</div>
          </div>
        )}

        <label style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 13.5, marginTop: 12 }}>
          <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
          Published (visible to students)
        </label>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save lesson"}</button>
        </div>
      </form>
    </Modal>
  );
}
