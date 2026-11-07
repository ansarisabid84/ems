import { useState } from "react";
import { api, unwrapList } from "../api/client";
import {
  ParentProfile,
  Section,
  StudentProfile,
  TeacherProfile,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  formatDate,
  PageHead,
  ROLE_COLOR,
  Spinner,
  downloadCsv,
  useLoad,
} from "../components/ui";

type Tab = "students" | "teachers" | "parents";

export default function People() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("students");
  const isTeacher = user?.role === "TEACHER";

  return (
    <>
      <PageHead
        eyebrow="Directory"
        title="Students & staff"
        sub={
          isTeacher
            ? "Students in your sections, and the wider staff directory."
            : "Everyone enrolled or employed at this institution."
        }
        spine={user ? ROLE_COLOR[user.role] : undefined}
      />

      <div className="toolbar">
        <div className="pill-tabs" role="tablist">
          {(["students", "teachers", "parents"] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              className={tab === t ? "active" : ""}
              onClick={() => setTab(t)}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {tab === "students" && <StudentsTab />}
      {tab === "teachers" && <TeachersTab />}
      {tab === "parents" && <ParentsTab />}
    </>
  );
}

function StudentsTab() {
  const [search, setSearch] = useState("");
  const [sectionId, setSectionId] = useState("");
  const { data: sections } = useLoad(
    async () => unwrapList<Section>(await api("/api/sections/")),
    []
  );
  const { data, error, loading } = useLoad(
    async () =>
      unwrapList<StudentProfile>(
        await api("/api/students/", {
          query: { search: search || undefined, section: sectionId || undefined, page_size: 200 },
        })
      ),
    [search, sectionId]
  );

  return (
    <>
      <div className="toolbar">
        <input
          placeholder="Search name or admission no…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 220 }}
          aria-label="Search students"
        />
        <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
          <option value="">All sections</option>
          {(sections ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <div className="grow" />
        <button
          className="btn sm"
          disabled={!(data ?? []).length}
          onClick={() =>
            downloadCsv("students.csv", [
              ["Roll", "Name", "Email", "Section", "Admission no", "DOB", "Blood group"],
              ...(data ?? []).map((s) => [
                s.roll_no,
                s.user.full_name,
                s.user.email,
                s.section_label,
                s.admission_no,
                s.date_of_birth,
                s.blood_group,
              ]),
            ])
          }
        >
          ⇩ Export CSV
        </button>
      </div>
      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : (data ?? []).length === 0 ? (
        <div className="card">
          <EmptyState text="No students match this filter." />
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Roll</th>
                <th>Name</th>
                <th>Section</th>
                <th>Admission no</th>
                <th>DOB</th>
                <th>Blood</th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((s) => (
                <tr key={s.id}>
                  <td className="num">{s.roll_no}</td>
                  <td>
                    <strong>{s.user.full_name}</strong>
                    <div style={{ fontSize: 12, color: "var(--ink-faint)" }}>{s.user.email}</div>
                  </td>
                  <td>{s.section_label ?? "—"}</td>
                  <td className="num">{s.admission_no || "—"}</td>
                  <td className="num">{formatDate(s.date_of_birth)}</td>
                  <td>{s.blood_group || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function TeachersTab() {
  const { data, error, loading } = useLoad(
    async () =>
      unwrapList<TeacherProfile>(await api("/api/teachers/", { query: { page_size: 200 } })),
    []
  );
  return (
    <>
      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Name</th>
                <th>Employee ID</th>
                <th>Qualification</th>
                <th>Joined</th>
                <th>Phone</th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((t) => (
                <tr key={t.id}>
                  <td>
                    <strong>{t.user.full_name}</strong>
                    <div style={{ fontSize: 12, color: "var(--ink-faint)" }}>{t.user.email}</div>
                  </td>
                  <td className="num">{t.employee_id || "—"}</td>
                  <td>{t.qualification || "—"}</td>
                  <td className="num">{formatDate(t.joined_on)}</td>
                  <td className="num">{t.user.phone || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function ParentsTab() {
  const { data, error, loading } = useLoad(
    async () =>
      unwrapList<ParentProfile>(await api("/api/parents/", { query: { page_size: 200 } })),
    []
  );
  return (
    <>
      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Name</th>
                <th>Children</th>
                <th>Occupation</th>
                <th>Phone</th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.user.full_name}</strong>
                    <div style={{ fontSize: 12, color: "var(--ink-faint)" }}>{p.user.email}</div>
                  </td>
                  <td>
                    {p.children_detail.length
                      ? p.children_detail
                          .map((c) => `${c.user.full_name} (${c.section_label ?? "—"})`)
                          .join(", ")
                      : "—"}
                  </td>
                  <td>{p.occupation || "—"}</td>
                  <td className="num">{p.user.phone || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
