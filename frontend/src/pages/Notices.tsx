import { FormEvent, useState } from "react";
import { api, getApiBase, unwrapList } from "../api/client";
import { ALL_ROLES, Notice, ROLE_LABEL, Role, Section } from "../api/types";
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
  useToast,
} from "../components/ui";

export default function Notices() {
  const { user } = useAuth();
  const canPost = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER"].includes(user?.role ?? "");
  const canDeleteAny = ["ADMIN", "PRINCIPAL", "MANAGEMENT"].includes(user?.role ?? "");
  const [compose, setCompose] = useState(false);
  const [search, setSearch] = useState("");
  const toast = useToast();

  const { data, error, loading, reload } = useLoad(
    async () => unwrapList<Notice>(await api("/api/notices/", { query: { page_size: 100 } })),
    []
  );
  const term = search.trim().toLowerCase();
  const notices = (data ?? [])
    .filter((n) => !term || `${n.title} ${n.body} ${n.created_by_name ?? ""}`.toLowerCase().includes(term))
    .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.created_at.localeCompare(a.created_at));

  const remove = async (id: number) => {
    if (!window.confirm("Delete this notice?")) return;
    try {
      await api(`/api/notices/${id}/`, { method: "DELETE" });
      toast("Notice deleted.");
      reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <>
      <PageHead
        eyebrow="Communication"
        title="Notice board"
        sub="Announcements for your role at this institution."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          canPost ? (
            <button className="btn primary" onClick={() => setCompose(true)}>
              + New notice
            </button>
          ) : undefined
        }
      />

      <div className="toolbar">
        <input
          placeholder="Search notices…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 240 }}
          aria-label="Search notices"
        />
      </div>

      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : notices.length === 0 ? (
        <div className="card">
          <EmptyState text="No notices yet. When something is announced, it appears here." />
        </div>
      ) : (
        <div className="card">
          {notices.map((n) => (
            <div key={n.id} className="notice-item">
              <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                {n.is_pinned && <span className="badge gold">Pinned</span>}
                <span className="notice-title">{n.title}</span>
                <div style={{ flex: 1 }} />
                {(canDeleteAny || n.created_by_name === user?.full_name) && (
                  <button className="btn sm danger" onClick={() => remove(n.id)}>
                    Delete
                  </button>
                )}
              </div>
              <div className="notice-meta">
                {formatDate(n.created_at)} · {n.created_by_name ?? "—"}
                {n.created_by_role ? ` (${ROLE_LABEL[n.created_by_role]})` : ""} · to{" "}
                {n.audience === "ALL" ? "everyone" : n.audience.toLowerCase()}
                {n.section_label ? ` · ${n.section_label}` : ""}
              </div>
              <p className="notice-body">{n.body}</p>
              {n.attachment && (
                <a
                  className="btn sm"
                  style={{ marginTop: 8, textDecoration: "none" }}
                  href={n.attachment.startsWith("http") ? n.attachment : `${getApiBase()}${n.attachment}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  ⇩ Attachment
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {compose && <ComposeNotice onClose={() => setCompose(false)} onSaved={reload} />}
    </>
  );
}

function ComposeNotice({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [roles, setRoles] = useState<Role[]>([]);
  const [sectionId, setSectionId] = useState("");
  const [pinned, setPinned] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { data: sections } = useLoad(async () => {
    try {
      return unwrapList<Section>(await api("/api/sections/"));
    } catch {
      return [] as Section[];
    }
  }, []);

  const toggleRole = (role: Role) =>
    setRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("title", title);
      form.set("body", body);
      form.set("audience", roles.length ? roles.join(",") : "ALL");
      form.set("is_pinned", String(pinned));
      if (sectionId) form.set("section", sectionId);
      if (file) form.set("attachment", file);
      await api("/api/notices/", { method: "POST", form });
      toast("Notice published.");
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="New notice" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
        <Field label="Message">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} required />
        </Field>
        <Field label="Audience (none selected = everyone)">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {ALL_ROLES.map((role) => (
              <button
                key={role}
                type="button"
                className={`btn sm${roles.includes(role) ? " primary" : ""}`}
                onClick={() => toggleRole(role)}
              >
                {ROLE_LABEL[role]}
              </button>
            ))}
          </div>
        </Field>
        <div className="form-row">
          <Field label="Limit to a section (optional)">
            <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
              <option value="">Whole institution</option>
              {(sections ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Attachment (optional)">
            <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
        </div>
        <label style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 13.5 }}>
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
          Pin to the top of the board
        </label>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Publishing…" : "Publish notice"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
