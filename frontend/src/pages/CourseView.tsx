import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { Course, Lesson, LessonBrief, LessonKind } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { FileViewer, VideoPlayer } from "../components/Media";
import Markdown from "../components/Markdown";
import {
  EmptyState,
  ErrorNote,
  Modal,
  formatDate,
  Ring,
  Spinner,
  useLoad,
  useToast,
} from "../components/ui";
import { Stars } from "./Courses";
import { Discussion, Gradebook, MyCourseGrades } from "./CourseExtras";
import CourseWork from "./CourseWork";
import { LeaderboardPanel } from "./Leaderboard";

export const KIND_ICON: Record<LessonKind, string> = {
  VIDEO: "▶",
  READING: "☰",
  FILE: "▣",
  LINK: "↗",
  QUIZ: "?",
};
const KIND_LABEL: Record<LessonKind, string> = {
  VIDEO: "Video",
  READING: "Reading",
  FILE: "File",
  LINK: "Link",
  QUIZ: "Quiz",
};

type Tab = "learn" | "work" | "discuss" | "grades" | "board" | "reviews";

export default function CourseView() {
  const { id } = useParams();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const studentQ = params.get("student") || undefined;
  const tab = (params.get("tab") as Tab) || "learn";
  const lessonParam = params.get("lesson");
  const [certOpen, setCertOpen] = useState(false);

  const { data: course, error, loading, reload } = useLoad(
    () => api<Course>(`/api/courses/${id}/`, { query: { student: studentQ } }),
    [id, studentQ]
  );

  const isStaff = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER"].includes(user?.role ?? "");
  const isStudent = user?.role === "STUDENT";

  const flat = useMemo(
    () => (course?.modules ?? []).flatMap((m) => m.lessons.map((l) => ({ ...l, module: m.title }))),
    [course]
  );

  const setQuery = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) v === null ? next.delete(k) : next.set(k, v);
    setParams(next, { replace: true });
  };

  // Default to the first unfinished lesson ("continue where you left off")
  const currentId = useMemo(() => {
    if (lessonParam) return Number(lessonParam);
    const first = flat.find((l) => !l.completed) ?? flat[0];
    return first?.id;
  }, [lessonParam, flat]);

  if (loading && !course) return <Spinner />;
  if (error) return <ErrorNote message={error} />;
  if (!course) return null;

  const tabs: { key: Tab; label: string }[] = [
    { key: "learn", label: "Course" },
    { key: "work", label: "Assignments" },
    { key: "discuss", label: "Discussion" },
    { key: "grades", label: isStaff ? "Gradebook" : "Grades" },
    { key: "board", label: "Leaderboard" },
    { key: "reviews", label: "Reviews" },
  ];

  return (
    <>
      <div className={`card course-hero cover-${course.cover}`}>
        <div className="hero-text">
          <div className="page-eyebrow" style={{ color: "rgba(255,255,255,0.8)" }}>
            <Link to="/courses" style={{ textDecoration: "none" }}>← Courses</Link>
            {course.code ? ` · ${course.code}` : ""}
          </div>
          <h1 className="page-title" style={{ color: "#fff" }}>
            {course.title}
            {!course.is_published && <span className="badge gold" style={{ marginLeft: 10, verticalAlign: "middle" }}>Draft</span>}
          </h1>
          <div className="hero-meta">
            {course.created_by_name ?? "—"} · {course.lesson_count} lessons
            {course.subject_name ? ` · ${course.subject_name}` : ""}
          </div>
          <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
            {course.can_edit && (
              <Link to={`/courses/${course.id}/studio`} className="btn sm">
                ✎ Open studio
              </Link>
            )}
            {course.progress === 100 && (isStudent || studentQ) && (
              <button className="btn sm primary" onClick={() => setCertOpen(true)}>
                ★ Certificate
              </button>
            )}
          </div>
        </div>
        {course.progress != null && (
          <div className="hero-ring">
            <Ring value={course.progress} size={86} />
          </div>
        )}
      </div>

      <div className="tabs-row">
        <div className="pill-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={tab === t.key}
              className={tab === t.key ? "active" : ""}
              onClick={() => setQuery({ tab: t.key === "learn" ? null : t.key })}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "learn" && (
        <div className="learn-layout">
          <Outline
            course={course}
            currentId={currentId}
            onPick={(lid) => setQuery({ lesson: String(lid) })}
          />
          <div className="learn-main">
            {!currentId ? (
              <div className="card">
                <EmptyState glyph="▣" text={isStaff ? "No lessons yet — open the studio to add some." : "This course has no lessons yet."} />
              </div>
            ) : (
              <LessonPlayer
                key={currentId}
                lessonId={currentId}
                studentQ={studentQ}
                isStudent={isStudent}
                flat={flat}
                onPick={(lid) => setQuery({ lesson: String(lid) })}
                onChanged={reload}
              />
            )}
          </div>
        </div>
      )}
      {tab === "work" && <CourseWork course={course} studentQ={studentQ} />}
      {tab === "discuss" && <Discussion course={course} />}
      {tab === "grades" &&
        (isStaff ? <Gradebook course={course} /> : <MyCourseGrades course={course} studentQ={studentQ} />)}
      {tab === "board" && <LeaderboardPanel courseId={course.id} studentQ={studentQ} />}
      {tab === "reviews" && <Reviews course={course} onChanged={reload} />}

      {certOpen && <Certificate course={course} studentQ={studentQ} onClose={() => setCertOpen(false)} />}
    </>
  );
}

function Outline({
  course,
  currentId,
  onPick,
}: {
  course: Course;
  currentId?: number;
  onPick: (id: number) => void;
}) {
  return (
    <aside className="card outline">
      <div className="outline-head">Course outline</div>
      {(course.modules ?? []).map((m) => {
        const done = m.lessons.filter((l) => l.completed).length;
        const open = m.lessons.some((l) => l.id === currentId) || m.order === 1;
        return (
          <details key={m.id} open={open} className="outline-mod">
            <summary>
              <span>{m.title}</span>
              <span className="stat-hint mono">
                {done}/{m.lessons.length}
              </span>
            </summary>
            {m.lessons.map((l: LessonBrief) => (
              <button
                key={l.id}
                className={`outline-lesson${l.id === currentId ? " active" : ""}${l.completed ? " done" : ""}`}
                onClick={() => onPick(l.id)}
              >
                <span className="ol-mark">{l.completed ? "✓" : KIND_ICON[l.kind]}</span>
                <span className="ol-title">
                  {l.title}
                  {!l.is_published && <span className="badge gold" style={{ marginLeft: 6 }}>Draft</span>}
                </span>
                {l.duration_min > 0 && <span className="stat-hint mono">{l.duration_min}m</span>}
              </button>
            ))}
          </details>
        );
      })}
      {(course.modules ?? []).length === 0 && <EmptyState text="Nothing here yet." />}
    </aside>
  );
}

function LessonPlayer({
  lessonId,
  studentQ,
  isStudent,
  flat,
  onPick,
  onChanged,
}: {
  lessonId: number;
  studentQ?: string;
  isStudent: boolean;
  flat: (LessonBrief & { module: string })[];
  onPick: (id: number) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const { data: lesson, error, loading, reload } = useLoad(
    () => api<Lesson>(`/api/lessons/${lessonId}/`, { query: { student: studentQ } }),
    [lessonId, studentQ]
  );
  const idx = flat.findIndex((l) => l.id === lessonId);
  const prev = idx > 0 ? flat[idx - 1] : undefined;
  const next = idx >= 0 ? flat[idx + 1] : undefined;

  const toggle = async (complete: boolean) => {
    try {
      await api(`/api/lessons/${lessonId}/${complete ? "complete" : "uncomplete"}/`, { method: "POST" });
      if (complete) toast("Lesson completed · +10 points");
      reload();
      onChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  if (loading && !lesson) return <Spinner />;
  if (error) return <ErrorNote message={error} />;
  if (!lesson) return null;

  return (
    <div>
      <div className="card lesson-card">
        <div className="lesson-head">
          <div>
            <div className="page-eyebrow">
              {KIND_LABEL[lesson.kind]}
              {lesson.duration_min ? ` · ${lesson.duration_min} min` : ""}
            </div>
            <h2 style={{ fontSize: 22 }}>{lesson.title}</h2>
          </div>
          {lesson.completed && <span className="badge teal">✓ Completed</span>}
        </div>

        {lesson.kind === "VIDEO" && (lesson.video_url || lesson.file_url) && (
          <VideoPlayer
            url={lesson.video_url || lesson.file_url!}
            title={lesson.title}
            onEnded={isStudent && !lesson.completed ? () => toggle(true) : undefined}
          />
        )}
        {lesson.kind === "FILE" && lesson.file_url && <FileViewer url={lesson.file_url} title={lesson.title} />}
        {lesson.kind === "LINK" && lesson.video_url && (
          <a className="btn primary" href={lesson.video_url} target="_blank" rel="noreferrer noopener">
            ↗ Open resource
          </a>
        )}
        {lesson.body && lesson.kind !== "QUIZ" && <Markdown text={lesson.body} />}
        {lesson.kind === "QUIZ" && (
          <Quiz lesson={lesson} canAttempt={isStudent} onDone={() => { reload(); onChanged(); }} />
        )}
      </div>

      <div className="lesson-nav">
        <button className="btn" disabled={!prev} onClick={() => prev && onPick(prev.id)}>
          ← Previous
        </button>
        <div style={{ flex: 1 }} />
        {isStudent && lesson.kind !== "QUIZ" &&
          (lesson.completed ? (
            <button className="btn" onClick={() => toggle(false)}>
              Mark as not done
            </button>
          ) : (
            <button className="btn primary" onClick={() => toggle(true)}>
              ✓ Mark complete
            </button>
          ))}
        <button className="btn" disabled={!next} onClick={() => next && onPick(next.id)}>
          Next →
        </button>
      </div>

      {isStudent && <Notes lessonId={lessonId} />}
    </div>
  );
}

function Notes({ lessonId }: { lessonId: number }) {
  const key = `ems.note.${lessonId}`;
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        if (text) localStorage.setItem(key, text);
        else localStorage.removeItem(key);
      } catch {
        /* storage unavailable */
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [text, key]);
  return (
    <div className="card card-pad" style={{ marginTop: 14 }}>
      <div className="stat-label" style={{ marginBottom: 6 }}>My notes · private, saved on this device</div>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Jot down key points…"
        style={{ width: "100%", minHeight: 80, border: "1px solid var(--line-strong)", borderRadius: 14, padding: 10, background: "var(--paper)", resize: "vertical" }}
        aria-label="Lesson notes"
      />
    </div>
  );
}

function Quiz({ lesson, canAttempt, onDone }: { lesson: Lesson; canAttempt: boolean; onDone: () => void }) {
  const toast = useToast();
  const [answers, setAnswers] = useState<(number | null)[]>(() => lesson.quiz.map(() => null));
  const [result, setResult] = useState<{ score: number; correct: number; total: number; passed: boolean; key: number[] } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!lesson.quiz.length) return <EmptyState text="This quiz has no questions yet." />;

  const submit = async () => {
    setBusy(true);
    try {
      const r = await api<NonNullable<typeof result>>(`/api/lessons/${lesson.id}/attempt/`, {
        method: "POST",
        body: { answers },
      });
      setResult(r);
      toast(r.passed ? `Passed with ${r.score}%` : `Scored ${r.score}% — try again`, r.passed ? "ok" : "error");
      onDone();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="stat-hint">
        Pass mark {lesson.pass_percent}%
        {lesson.score != null && ` · your best: ${lesson.score}%`}
      </p>
      {lesson.quiz.map((q, qi) => (
        <fieldset key={qi} className="quiz-q">
          <legend>
            {qi + 1}. {q.q}
          </legend>
          {q.options.map((opt, oi) => {
            const chosen = answers[qi] === oi;
            const reveal = result
              ? result.key[qi] === oi ? "right" : chosen ? "wrong" : ""
              : !canAttempt && q.answer === oi ? "right" : "";
            return (
              <label key={oi} className={`quiz-opt${chosen ? " chosen" : ""} ${reveal}`}>
                <input
                  type="radio"
                  name={`q${qi}`}
                  checked={chosen}
                  disabled={!canAttempt || !!result}
                  onChange={() => setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))}
                />
                {opt}
              </label>
            );
          })}
        </fieldset>
      ))}
      {canAttempt && !result && (
        <button className="btn primary" disabled={busy || answers.some((a) => a === null)} onClick={submit}>
          {busy ? "Checking…" : "Submit answers"}
        </button>
      )}
      {result && (
        <div className={`card card-pad quiz-result ${result.passed ? "pass" : "fail"}`}>
          <strong>
            {result.passed ? "Well done!" : "Not quite."} {result.correct}/{result.total} correct ({result.score}%)
          </strong>
          <button
            className="btn sm"
            onClick={() => {
              setResult(null);
              setAnswers(lesson.quiz.map(() => null));
            }}
          >
            Retake
          </button>
        </div>
      )}
      {!canAttempt && <p className="stat-hint">Preview — correct answers are highlighted for staff.</p>}
    </div>
  );
}

function Reviews({ course, onChanged }: { course: Course; onChanged: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data, loading, reload } = useLoad(
    () =>
      api<{
        average: number | null;
        count: number;
        distribution: Record<string, number>;
        mine: { rating: number; comment: string } | null;
        items: { rating: number; comment: string; student: string | null; created_at: string }[];
      }>(`/api/courses/${course.id}/feedback/`),
    [course.id]
  );
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  useEffect(() => {
    if (data?.mine) {
      setRating(data.mine.rating);
      setComment(data.mine.comment);
    }
  }, [data?.mine]);

  if (loading && !data) return <Spinner />;
  if (!data) return null;
  const max = Math.max(1, ...Object.values(data.distribution));

  const save = async () => {
    try {
      await api(`/api/courses/${course.id}/feedback/`, { method: "POST", body: { rating, comment } });
      toast("Thanks for your feedback!");
      reload();
      onChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <div className="grid cols-2" style={{ alignItems: "start" }}>
      <div className="card card-pad">
        <div className="hero-row">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 44, fontWeight: 800 }}>{data.average ?? "—"}</div>
          <div>
            <Stars value={data.average} />
            <div className="stat-hint">{data.count} ratings</div>
          </div>
        </div>
        {[5, 4, 3, 2, 1].map((n) => (
          <div key={n} className="dist-row">
            <span className="mono">{n}★</span>
            <div className="bar"><i style={{ width: `${(100 * (data.distribution[String(n)] ?? 0)) / max}%` }} /></div>
            <span className="mono stat-hint">{data.distribution[String(n)] ?? 0}</span>
          </div>
        ))}
        {user?.role === "STUDENT" && (
          <div style={{ marginTop: 18 }}>
            <div className="stat-label">Rate this course</div>
            <div className="star-pick" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={`${n} stars`} className={n <= rating ? "on" : ""} onClick={() => setRating(n)}>
                  ★
                </button>
              ))}
            </div>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="What worked well? What could be better?"
              style={{ width: "100%", minHeight: 70, border: "1px solid var(--line-strong)", borderRadius: 14, padding: 10, background: "var(--paper)" }}
            />
            <button className="btn primary" style={{ marginTop: 8 }} disabled={!rating} onClick={save}>
              {data.mine ? "Update feedback" : "Submit feedback"}
            </button>
          </div>
        )}
      </div>
      <div className="card">
        {data.items.length === 0 ? (
          <EmptyState glyph="☆" text="No written feedback yet." />
        ) : (
          data.items.map((r, i) => (
            <div key={i} className="list-row" style={{ alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <Stars value={r.rating} />
                <div style={{ margin: "4px 0" }}>{r.comment}</div>
                <div className="stat-hint">
                  {r.student ?? "Anonymous student"} · {formatDate(r.created_at)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function Certificate({ course, studentQ, onClose }: { course: Course; studentQ?: string; onClose: () => void }) {
  const { data, error } = useLoad(
    () =>
      api<{ student: string; course: string; school: string; instructor: string | null; date: string; id: string }>(
        `/api/courses/${course.id}/certificate/`,
        { query: { student: studentQ } }
      ),
    [course.id]
  );
  return (
    <Modal title="Certificate of completion" onClose={onClose}>
      {error && <ErrorNote message={error} />}
      {data && (
        <>
          <div className="certificate">
            <div className="cert-school">{data.school}</div>
            <div className="cert-line">This certifies that</div>
            <div className="cert-name">{data.student}</div>
            <div className="cert-line">has successfully completed</div>
            <div className="cert-course">{data.course}</div>
            <div className="cert-foot">
              <span>{formatDate(data.date)}</span>
              <span>{data.instructor ?? ""}</span>
              <span className="mono">{data.id}</span>
            </div>
          </div>
          <div className="modal-actions no-print">
            <button className="btn" onClick={onClose}>Close</button>
            <button className="btn primary" onClick={() => window.print()}>⎙ Print / save PDF</button>
          </div>
        </>
      )}
    </Modal>
  );
}
