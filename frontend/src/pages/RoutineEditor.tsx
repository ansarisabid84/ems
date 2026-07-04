import { FormEvent, useState } from "react";
import { api, unwrapList } from "../api/client";
import { RoutinePeriod, Section, Subject, TeacherProfile } from "../api/types";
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

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function RoutineEditor() {
  const { user } = useAuth();
  const [sectionId, setSectionId] = useState("");
  const [open, setOpen] = useState(false);

  const { data: sections } = useLoad(
    async () => unwrapList<Section>(await api("/api/sections/")),
    []
  );
  const { data, error, loading, reload } = useLoad(
    async () => {
      if (!sectionId) return [];
      return unwrapList<RoutinePeriod>(
        await api("/api/routine/", { query: { section: sectionId } })
      );
    },
    [sectionId]
  );

  const remove = async (id: number) => {
    await api(`/api/routine/${id}/`, { method: "DELETE" });
    reload();
  };

  const periods = (data ?? []).slice().sort(
    (a, b) => a.day_of_week - b.day_of_week || a.period_no - b.period_no
  );

  return (
    <>
      <PageHead
        eyebrow="Structure"
        title="Routine builder"
        sub="Compose the weekly timetable, one period at a time."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          sectionId ? (
            <button className="btn primary" onClick={() => setOpen(true)}>
              + Add period
            </button>
          ) : undefined
        }
      />

      <div className="toolbar">
        <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">Select section…</option>
          {(sections ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorNote message={error} />}
      {!sectionId ? (
        <div className="card"><EmptyState text="Choose a section to edit its routine." /></div>
      ) : loading ? (
        <Spinner />
      ) : periods.length === 0 ? (
        <div className="card"><EmptyState text="No periods yet. Add the first one." /></div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Day</th><th>Period</th><th>Time</th><th>Subject</th><th>Teacher</th><th>Room</th><th></th>
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.id}>
                  <td>{DAYS[p.day_of_week]}</td>
                  <td className="num">P{p.period_no}</td>
                  <td className="num">
                    {p.start_time.slice(0, 5)}–{p.end_time.slice(0, 5)}
                  </td>
                  <td><strong>{p.subject_name}</strong></td>
                  <td>{p.teacher_name ?? "—"}</td>
                  <td className="num">{p.room || "—"}</td>
                  <td><button className="btn sm danger" onClick={() => remove(p.id)}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open && (
        <AddPeriod
          sectionId={Number(sectionId)}
          onClose={() => setOpen(false)}
          onSaved={reload}
        />
      )}
    </>
  );
}

function AddPeriod({
  sectionId,
  onClose,
  onSaved,
}: {
  sectionId: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [day, setDay] = useState("0");
  const [periodNo, setPeriodNo] = useState("1");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("09:50");
  const [subjectId, setSubjectId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [room, setRoom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { data: subjects } = useLoad(async () => unwrapList<Subject>(await api("/api/subjects/")), []);
  const { data: teachers } = useLoad(
    async () => unwrapList<TeacherProfile>(await api("/api/teachers/", { query: { page_size: 200 } })),
    []
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/routine/", {
        method: "POST",
        body: {
          section: sectionId,
          day_of_week: Number(day),
          period_no: Number(periodNo),
          start_time: start,
          end_time: end,
          subject: Number(subjectId),
          teacher: teacherId ? Number(teacherId) : null,
          room,
        },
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
    <Modal title="Add period" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <div className="form-row">
          <Field label="Day">
            <select value={day} onChange={(e) => setDay(e.target.value)}>
              {DAYS.map((name, i) => (
                <option key={name} value={i}>{name}</option>
              ))}
            </select>
          </Field>
          <Field label="Period no">
            <input type="number" min={1} value={periodNo} onChange={(e) => setPeriodNo(e.target.value)} />
          </Field>
        </div>
        <div className="form-row">
          <Field label="Starts">
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
          </Field>
          <Field label="Ends">
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
          </Field>
        </div>
        <div className="form-row">
          <Field label="Subject">
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
              <option value="">Select…</option>
              {(subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Teacher (optional)">
            <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">None</option>
              {(teachers ?? []).map((t) => (
                <option key={t.id} value={t.id}>{t.user.full_name}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Room (optional)">
          <input value={room} onChange={(e) => setRoom(e.target.value)} />
        </Field>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Add period"}</button>
        </div>
      </form>
    </Modal>
  );
}
