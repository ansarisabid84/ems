import { FormEvent, useState } from "react";
import { api, unwrapList } from "../api/client";
import { Admission, AdmissionStatus, SchoolClass } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  Field,
  formatDate,
  Modal,
  PageHead,
  ROLE_COLOR,
  Spinner,
  useLoad,
} from "../components/ui";

const STATUS_META: Record<AdmissionStatus, { label: string; cls: string }> = {
  PENDING: { label: "Pending", cls: "gold" },
  REVIEW: { label: "Under review", cls: "blue" },
  APPROVED: { label: "Approved", cls: "teal" },
  WAITLISTED: { label: "Waitlisted", cls: "violet" },
  REJECTED: { label: "Rejected", cls: "red" },
};

export default function Admissions() {
  const { user } = useAuth();
  const [statusFilter, setStatusFilter] = useState("");
  const [add, setAdd] = useState(false);
  const [deciding, setDeciding] = useState<Admission | null>(null);

  const { data, error, loading, reload } = useLoad(
    async () =>
      unwrapList<Admission>(
        await api("/api/admissions/", {
          query: { status: statusFilter || undefined, page_size: 200 },
        })
      ),
    [statusFilter]
  );
  const apps = data ?? [];

  return (
    <>
      <PageHead
        eyebrow="Operations"
        title="Admissions"
        sub="Track applications from enquiry to decision."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          <button className="btn primary" onClick={() => setAdd(true)}>
            + New application
          </button>
        }
      />

      <div className="toolbar">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(STATUS_META).map(([value, meta]) => (
            <option key={value} value={value}>
              {meta.label}
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : apps.length === 0 ? (
        <div className="card">
          <EmptyState text="No applications match this filter." />
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Applicant</th>
                <th>Applying for</th>
                <th>Guardian</th>
                <th>Contact</th>
                <th>Received</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => {
                const meta = STATUS_META[a.status];
                return (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.applicant_name}</strong>
                      {a.previous_school && (
                        <div style={{ fontSize: 12, color: "var(--ink-faint)" }}>
                          From {a.previous_school}
                        </div>
                      )}
                    </td>
                    <td>{a.applying_class_name ?? "—"}</td>
                    <td>{a.guardian_name || "—"}</td>
                    <td className="num">{a.phone || a.email || "—"}</td>
                    <td className="num">{formatDate(a.created_at)}</td>
                    <td>
                      <span className={`badge ${meta.cls}`}>{meta.label}</span>
                    </td>
                    <td>
                      <button className="btn sm" onClick={() => setDeciding(a)}>
                        Decide
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {add && <AddApplication onClose={() => setAdd(false)} onSaved={reload} />}
      {deciding && (
        <DecideModal
          application={deciding}
          onClose={() => setDeciding(null)}
          onSaved={reload}
        />
      )}
    </>
  );
}

function AddApplication({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [dob, setDob] = useState("");
  const [classId, setClassId] = useState("");
  const [guardian, setGuardian] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [prev, setPrev] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { data: classes } = useLoad(
    async () => unwrapList<SchoolClass>(await api("/api/classes/")),
    []
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/admissions/", {
        method: "POST",
        body: {
          applicant_name: name,
          date_of_birth: dob || null,
          applying_class: classId ? Number(classId) : null,
          guardian_name: guardian,
          phone,
          email,
          previous_school: prev,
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
    <Modal title="New admission application" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Applicant name">
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <div className="form-row">
          <Field label="Date of birth">
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </Field>
          <Field label="Applying for">
            <select value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Select class…</option>
              {(classes ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Guardian name">
          <input value={guardian} onChange={(e) => setGuardian(e.target.value)} />
        </Field>
        <div className="form-row">
          <Field label="Phone">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </div>
        <Field label="Previous school (optional)">
          <input value={prev} onChange={(e) => setPrev(e.target.value)} />
        </Field>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : "Add application"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DecideModal({
  application,
  onClose,
  onSaved,
}: {
  application: Admission;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState<AdmissionStatus>(application.status);
  const [notes, setNotes] = useState(application.notes);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/admissions/${application.id}/decide/`, {
        method: "POST",
        body: { status, notes },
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
    <Modal title={`Decision · ${application.applicant_name}`} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as AdmissionStatus)}>
            {Object.entries(STATUS_META).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Notes">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : "Save decision"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
