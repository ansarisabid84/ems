import { useState } from "react";
import { api } from "../api/client";
import { StudentProfile } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { EmptyState, ErrorNote, PageHead, ROLE_COLOR, Ring, Spinner, useLoad } from "../components/ui";
import { CourseGradeTable, MyGrades } from "./CourseExtras";

export default function Grades() {
  const { user } = useAuth();
  const children: StudentProfile[] = user?.parent_profile?.children_detail ?? [];
  const [childId, setChildId] = useState("");
  const { data, error, loading } = useLoad(
    () => api<MyGrades>("/api/my-grades/", { query: { student: childId || undefined } }),
    [childId]
  );

  return (
    <>
      <PageHead
        eyebrow="Learning"
        title="Course grades"
        sub="Assignment marks and teacher feedback across all your courses."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            {user?.role === "PARENT" && children.length > 0 && (
              <select value={childId} onChange={(e) => setChildId(e.target.value)} aria-label="Choose child"
                style={{ border: "1px solid var(--line-strong)", borderRadius: 14, padding: "8px 12px", background: "var(--paper)" }}>
                {children.map((c) => (
                  <option key={c.id} value={c.id}>{c.user.full_name}</option>
                ))}
              </select>
            )}
            {data && data.courses.length > 0 && (
              <button className="btn no-print" onClick={() => window.print()}>⎙ Print</button>
            )}
          </div>
        }
      />
      {error && <ErrorNote message={error} />}
      {loading && !data ? (
        <Spinner />
      ) : !data || data.courses.length === 0 ? (
        <div className="card"><EmptyState glyph="◔" text="No courses yet, so no grades." /></div>
      ) : (
        <>
          <div className="card card-pad hero-row" style={{ marginBottom: 14 }}>
            <Ring value={data.overall} />
            <div>
              <div className="stat-label">Overall assignment average</div>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700 }}>{data.student}</div>
              <div className="stat-hint">{data.courses.length} courses</div>
            </div>
          </div>
          {data.courses.map((c) => (
            <CourseGradeTable key={c.course} entry={c} />
          ))}
        </>
      )}
    </>
  );
}
