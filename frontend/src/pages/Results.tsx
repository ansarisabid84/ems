import { useMemo, useState } from "react";
import { api, unwrapList } from "../api/client";
import { ExamResult, StudentProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  PageHead,
  ROLE_COLOR,
  Spinner,
  useLoad,
} from "../components/ui";

export default function Results() {
  const { user } = useAuth();
  const children: StudentProfile[] = user?.parent_profile?.children_detail ?? [];
  const [childId, setChildId] = useState<string>("");

  const { data, error, loading } = useLoad(
    async () => {
      const raw = await api("/api/results/", {
        query: { student: childId || undefined, page_size: 500 },
      });
      return unwrapList<ExamResult>(raw);
    },
    [childId]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, ExamResult[]>();
    for (const r of data ?? []) {
      const list = map.get(r.exam_name) ?? [];
      list.push(r);
      map.set(r.exam_name, list);
    }
    return [...map.entries()];
  }, [data]);

  return (
    <>
      <PageHead
        eyebrow="Academics"
        title="Exam results"
        sub="Only results published by the institution appear here."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          grouped.length > 0 ? (
            <button className="btn no-print" onClick={() => window.print()}>
              ⎙ Print / save PDF
            </button>
          ) : undefined
        }
      />

      {user?.role === "PARENT" && children.length > 0 && (
        <div className="toolbar">
          <select value={childId} onChange={(e) => setChildId(e.target.value)}>
            {children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.user.full_name}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : grouped.length === 0 ? (
        <div className="card">
          <EmptyState text="No published results yet. They'll appear here once released." />
        </div>
      ) : (
        grouped.map(([examName, rows]) => {
          const total = rows.reduce((sum, r) => sum + Number(r.marks_obtained), 0);
          const max = rows.reduce((sum, r) => sum + Number(r.max_marks), 0);
          const pct = max ? ((100 * total) / max).toFixed(1) : "—";
          return (
            <div key={examName} className="card" style={{ marginBottom: 16 }}>
              <div
                className="card-pad"
                style={{ display: "flex", alignItems: "baseline", gap: 10, borderBottom: "1px solid var(--line)" }}
              >
                <h3 style={{ fontSize: 17 }}>{examName}</h3>
                <div style={{ flex: 1 }} />
                <span className="mono" style={{ fontSize: 13 }}>
                  {total} / {max}
                </span>
                <span className={`badge ${Number(pct) >= 75 ? "teal" : Number(pct) >= 45 ? "gold" : "red"}`}>
                  {pct}%
                </span>
              </div>
              <div className="table-wrap">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Marks</th>
                      <th>Max</th>
                      <th>Grade</th>
                      <th>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td>{r.subject_name}</td>
                        <td className="num">{Number(r.marks_obtained)}</td>
                        <td className="num">{Number(r.max_marks)}</td>
                        <td>
                          <span className="badge blue">{r.grade || "—"}</span>
                        </td>
                        <td style={{ color: "var(--ink-soft)" }}>{r.remarks || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })
      )}
    </>
  );
}
