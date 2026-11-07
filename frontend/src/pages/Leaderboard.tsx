import { useState } from "react";
import { api } from "../api/client";
import { LeaderRow, StudentProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Avatar } from "../components/Brand";
import { EmptyState, ErrorNote, PageHead, ROLE_COLOR, Spinner, useLoad } from "../components/ui";

interface Board {
  scope: string;
  rows: LeaderRow[];
  me: LeaderRow | null;
  total: number;
}

const MEDAL = ["🥇", "🥈", "🥉"];

export function LeaderboardPanel({ courseId, studentQ }: { courseId?: number; studentQ?: string }) {
  const { user } = useAuth();
  const isStudentSide = user?.role === "STUDENT" || user?.role === "PARENT";
  const [scope, setScope] = useState<"class" | "school">(isStudentSide ? "class" : "school");

  const { data, error, loading } = useLoad(
    () =>
      api<Board>("/api/leaderboard/", {
        query: { course: courseId, scope: isStudentSide ? scope : undefined, student: studentQ },
      }),
    [courseId, scope, studentQ]
  );

  const rows = data?.rows ?? [];
  const top = rows.slice(0, 3);
  // podium order: 2nd, 1st, 3rd
  const podium = [top[1], top[0], top[2]].filter(Boolean) as LeaderRow[];

  return (
    <>
      {isStudentSide && !courseId && (
        <div className="toolbar">
          <div className="pill-tabs">
            <button className={scope === "class" ? "active" : ""} onClick={() => setScope("class")}>My class</button>
            <button className={scope === "school" ? "active" : ""} onClick={() => setScope("school")}>Whole institution</button>
          </div>
        </div>
      )}
      {error && <ErrorNote message={error} />}
      {loading && !data ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <div className="card">
          <EmptyState glyph="🏆" text="No points yet. Complete lessons and submit assignments to climb the board." />
        </div>
      ) : (
        <>
          {data?.me && (
            <div className="card card-pad hero-row me-card">
              <div className="rank-badge">#{data.me.rank}</div>
              <div style={{ flex: 1 }}>
                <div className="stat-label">Your standing</div>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700 }}>
                  {data.me.points} pts · Level {data.me.level}
                </div>
                <div className="stat-hint">
                  Out of {data.total} {data.scope === "class" ? "classmates" : "students"} · {data.me.lessons} lessons done
                </div>
              </div>
            </div>
          )}

          <div className="podium">
            {podium.map((r) => (
              <div key={r.student} className={`card podium-spot p${r.rank}${r.is_me ? " me" : ""}`}>
                <div className="medal">{MEDAL[r.rank - 1] ?? r.rank}</div>
                <div style={{ display: "flex", justifyContent: "center", margin: "6px 0" }}><Avatar name={r.name} src={r.avatar} size={56} userId={r.user} /></div>
                <div className="p-name">{r.name}</div>
                <div className="mono p-pts">{r.points} pts</div>
              </div>
            ))}
          </div>

          <div className="card table-wrap" style={{ marginTop: 14 }}>
            <table className="ledger">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  <th>Level</th>
                  <th>Lessons</th>
                  <th>Avg grade</th>
                  <th style={{ textAlign: "right" }}>Points</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.student} className={r.is_me ? "me-row" : ""}>
                    <td className="num">{MEDAL[r.rank - 1] ?? `#${r.rank}`}</td>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                        <Avatar name={r.name} src={r.avatar} size={30} userId={r.user} />
                        <strong>{r.name}</strong>
                      </span>
                      {r.is_me && <span className="badge blue" style={{ marginLeft: 8 }}>You</span>}
                      <div className="stat-hint">{r.section ?? "—"}</div>
                    </td>
                    <td className="num">L{r.level}</td>
                    <td className="num">{r.lessons}</td>
                    <td className="num">{r.avg != null ? `${r.avg}%` : "—"}</td>
                    <td className="num" style={{ textAlign: "right", fontWeight: 700 }}>{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="stat-hint" style={{ marginTop: 10 }}>
            Points: +10 per completed lesson · quiz bonus up to +10 · assignments up to +50 by marks · +5 for on-time submission.
          </p>
        </>
      )}
    </>
  );
}

export default function Leaderboard() {
  const { user } = useAuth();
  const children: StudentProfile[] = user?.parent_profile?.children_detail ?? [];
  const [childId, setChildId] = useState("");
  return (
    <>
      <PageHead
        eyebrow="Learning"
        title="Leaderboard"
        sub="Friendly competition — points come from lessons, quizzes and assignments."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          user?.role === "PARENT" && children.length > 0 ? (
            <select value={childId} onChange={(e) => setChildId(e.target.value)} aria-label="Choose child"
              style={{ border: "1px solid var(--line-strong)", borderRadius: 14, padding: "8px 12px", background: "var(--paper)" }}>
              {children.map((c) => (
                <option key={c.id} value={c.id}>{c.user.full_name}</option>
              ))}
            </select>
          ) : undefined
        }
      />
      <LeaderboardPanel studentQ={childId || undefined} />
    </>
  );
}
