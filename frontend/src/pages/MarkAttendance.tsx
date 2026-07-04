import { useEffect, useState } from "react";
import { api, unwrapList } from "../api/client";
import {
  AttendanceRecord,
  AttendanceStatus,
  Section,
  StudentProfile,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  PageHead,
  ROLE_COLOR,
  Spinner,
  todayISO,
  useLoad,
} from "../components/ui";

const STATUSES: AttendanceStatus[] = ["P", "A", "L", "H"];

export default function MarkAttendance() {
  const { user } = useAuth();
  const [sectionId, setSectionId] = useState<string>("");
  const [date, setDate] = useState(todayISO());
  const [marks, setMarks] = useState<Record<number, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const { data: sections } = useLoad(
    async () => unwrapList<Section>(await api("/api/sections/")),
    []
  );

  const { data: students, loading } = useLoad(
    async () => {
      if (!sectionId) return [];
      const raw = await api("/api/students/", {
        query: { section: sectionId, page_size: 200 },
      });
      return unwrapList<StudentProfile>(raw);
    },
    [sectionId]
  );

  // Pre-fill from existing records for the chosen date
  useEffect(() => {
    setMessage("");
    setError("");
    if (!sectionId || !date) return;
    api("/api/attendance/", { query: { section: sectionId, date } })
      .then((raw) => {
        const existing = unwrapList<AttendanceRecord>(raw);
        const next: Record<number, AttendanceStatus> = {};
        for (const rec of existing) next[rec.student] = rec.status;
        setMarks(next);
      })
      .catch(() => setMarks({}));
  }, [sectionId, date]);

  const roster = students ?? [];
  const setAll = (status: AttendanceStatus) => {
    const next: Record<number, AttendanceStatus> = {};
    for (const s of roster) next[s.id] = status;
    setMarks(next);
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const records = roster.map((s) => ({ student: s.id, status: marks[s.id] ?? "P" }));
      const res = await api<{ saved: number; section: string }>(
        "/api/attendance/bulk_mark/",
        { method: "POST", body: { section: Number(sectionId), date, records } }
      );
      setMessage(`Saved ${res.saved} entries for ${res.section} on ${date}.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHead
        eyebrow="Register"
        title="Mark attendance"
        sub="Pick a section and date, mark each student, then save the register."
        spine={user ? ROLE_COLOR[user.role] : undefined}
      />

      <div className="toolbar">
        <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">Select section…</option>
          {(sections ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.label} · {s.students_count} students
            </option>
          ))}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <div className="grow" />
        {roster.length > 0 && (
          <>
            <button className="btn sm" onClick={() => setAll("P")}>
              All present
            </button>
            <button className="btn sm" onClick={() => setAll("A")}>
              All absent
            </button>
            <button className="btn primary" onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save register"}
            </button>
          </>
        )}
      </div>

      {message && (
        <div className="badge teal" style={{ marginBottom: 12 }}>
          {message}
        </div>
      )}
      {error && <ErrorNote message={error} />}

      {!sectionId ? (
        <div className="card">
          <EmptyState text="Choose a section to load its roster." />
        </div>
      ) : loading ? (
        <Spinner />
      ) : roster.length === 0 ? (
        <div className="card">
          <EmptyState text="This section has no students yet." />
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Roll</th>
                <th>Student</th>
                <th>P / A / L / H</th>
              </tr>
            </thead>
            <tbody>
              {roster.map((s) => {
                const current = marks[s.id] ?? "P";
                return (
                  <tr key={s.id}>
                    <td className="num">{s.roll_no}</td>
                    <td>{s.user.full_name}</td>
                    <td>
                      <div className="att-status-group" role="radiogroup" aria-label={`Status for ${s.user.full_name}`}>
                        {STATUSES.map((st) => (
                          <button
                            key={st}
                            type="button"
                            className={current === st ? `sel-${st}` : ""}
                            aria-pressed={current === st}
                            onClick={() => setMarks((m) => ({ ...m, [s.id]: st }))}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
