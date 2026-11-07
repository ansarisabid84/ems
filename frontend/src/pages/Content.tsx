import { FormEvent, useState } from "react";
import { api, getApiBase, unwrapList } from "../api/client";
import {
  ContentCategory,
  ContentItem,
  Section,
  Subject,
} from "../api/types";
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

const CATEGORIES: { value: ContentCategory; label: string }[] = [
  { value: "NOTES", label: "Notes" },
  { value: "ASSIGNMENT", label: "Assignment" },
  { value: "SYLLABUS", label: "Syllabus" },
  { value: "VIDEO", label: "Video / recording" },
  { value: "LINK", label: "External link" },
  { value: "OTHER", label: "Other" },
];

export default function Content() {
  const { user } = useAuth();
  const canUpload = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER"].includes(user?.role ?? "");
  const [category, setCategory] = useState("");
  const [upload, setUpload] = useState(false);
  const [search, setSearch] = useState("");
  const toast = useToast();

  const { data, error, loading, reload } = useLoad(
    async () =>
      unwrapList<ContentItem>(
        await api("/api/content/", { query: { category: category || undefined, page_size: 100 } })
      ),
    [category]
  );
  const term = search.trim().toLowerCase();
  const items = (data ?? []).filter(
    (i) =>
      !term ||
      `${i.title} ${i.description} ${i.subject_name ?? ""} ${i.uploaded_by_name ?? ""}`
        .toLowerCase()
        .includes(term)
  );

  const remove = async (id: number) => {
    if (!window.confirm("Remove this content item?")) return;
    try {
      await api(`/api/content/${id}/`, { method: "DELETE" });
      toast("Content removed.");
      reload();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <>
      <PageHead
        eyebrow="Learning"
        title="Content library"
        sub="Notes, assignments, syllabus and recordings shared by your institution."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          canUpload ? (
            <button className="btn primary" onClick={() => setUpload(true)}>
              + Upload content
            </button>
          ) : undefined
        }
      />

      <div className="toolbar">
        <input
          placeholder="Search title, subject, uploader…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 230 }}
          aria-label="Search content"
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState text="Nothing in the library yet for this filter." />
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Subject</th>
                <th>For</th>
                <th>By</th>
                <th>Added</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.title}</strong>
                    {item.description && (
                      <div style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>
                        {item.description}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="badge blue">
                      {CATEGORIES.find((c) => c.value === item.category)?.label ?? item.category}
                    </span>
                  </td>
                  <td>{item.subject_name ?? "—"}</td>
                  <td>{item.section_label ?? "Everyone"}</td>
                  <td>{item.uploaded_by_name ?? "—"}</td>
                  <td className="num">{formatDate(item.created_at)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {item.file && (
                      <a
                        className="btn sm"
                        style={{ textDecoration: "none" }}
                        href={item.file.startsWith("http") ? item.file : `${getApiBase()}${item.file}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        ⇩ File
                      </a>
                    )}{" "}
                    {item.external_url && (
                      <a
                        className="btn sm"
                        style={{ textDecoration: "none" }}
                        href={item.external_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        ↗ Open
                      </a>
                    )}{" "}
                    {canUpload && (
                      <button className="btn sm danger" onClick={() => remove(item.id)}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {upload && <UploadContent onClose={() => setUpload(false)} onSaved={reload} />}
    </>
  );
}

function UploadContent({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ContentCategory>("NOTES");
  const [subjectId, setSubjectId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { data: subjects } = useLoad(
    async () => unwrapList<Subject>(await api("/api/subjects/")),
    []
  );
  const { data: sections } = useLoad(
    async () => unwrapList<Section>(await api("/api/sections/")),
    []
  );

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("title", title);
      form.set("description", description);
      form.set("category", category);
      if (subjectId) form.set("subject", subjectId);
      if (sectionId) form.set("section", sectionId);
      if (url) form.set("external_url", url);
      if (file) form.set("file", file);
      await api("/api/content/", { method: "POST", form });
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Upload content" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Title">
          <input value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
        <Field label="Description (optional)">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div className="form-row">
          <Field label="Category">
            <select value={category} onChange={(e) => setCategory(e.target.value as ContentCategory)}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Subject (optional)">
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">General</option>
              {(subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Visible to (optional)">
          <select value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
            <option value="">Whole institution</option>
            {(sections ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </Field>
        <div className="form-row">
          <Field label="File">
            <input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          <Field label="Or external link">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
            />
          </Field>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || (!file && !url)}>
            {busy ? "Uploading…" : "Add to library"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
