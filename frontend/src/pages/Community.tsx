import { FormEvent, useState } from "react";
import { createPortal } from "react-dom";
import { api, unwrapList } from "../api/client";
import { ForumPost, ROLE_LABEL, Role } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Avatar } from "../components/Brand";
import Icon from "../components/Icon";
import {
  EmptyState,
  ErrorNote,
  Field,
  Modal,
  PageHead,
  ROLE_COLOR,
  Spinner,
  useLoad,
  useToast,
} from "../components/ui";

interface Meta {
  categories: { value: string; label: string; count: number }[];
  tags: { tag: string; count: number }[];
  contributors: { name: string; role: Role; points: number }[];
  total: number;
  unanswered: number;
}

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function RoleChip({ role }: { role: Role }) {
  if (role === "STUDENT") return null;
  return (
    <span className="badge" style={{ color: ROLE_COLOR[role] }}>
      {ROLE_LABEL[role]}
    </span>
  );
}

export default function Community() {
  const { user } = useAuth();
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<"new" | "top" | "active">("new");
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [filter, setFilter] = useState<"" | "unanswered" | "mine">("");
  const [composing, setComposing] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const { data: meta, reload: reloadMeta } = useLoad(() => api<Meta>("/api/forum/posts/meta/"), []);
  const { data, error, loading, reload } = useLoad(
    async () =>
      unwrapList<ForumPost>(
        await api("/api/forum/posts/", {
          query: {
            category: category || undefined,
            sort,
            q: q.trim() || undefined,
            tag: tag || undefined,
            unanswered: filter === "unanswered" ? 1 : undefined,
            mine: filter === "mine" ? 1 : undefined,
            page_size: 100,
          },
        })
      ),
    [category, sort, q, tag, filter]
  );
  const posts = data ?? [];
  const refresh = () => {
    reload();
    reloadMeta();
  };

  const vote = async (p: ForumPost) => {
    await api(`/api/forum/posts/${p.id}/vote/`, { method: "POST" });
    reload();
  };

  return (
    <>
      <PageHead
        eyebrow="Together"
        title="Community"
        sub="Ask questions, share ideas, help each other. Teachers reply and mark the best answers."
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          <button className="btn primary" onClick={() => setComposing(true)}>
            <Icon name="plus" size={16} /> New post
          </button>
        }
      />

      <div className="forum-layout">
        <aside className="forum-side">
          <div className="card card-pad">
            <div className="stat-label" style={{ marginBottom: 8 }}>Browse</div>
            <button className={`f-cat${category === "" && !filter ? " active" : ""}`} onClick={() => { setCategory(""); setFilter(""); }}>
              <span>All posts</span><span className="mono">{meta?.total ?? ""}</span>
            </button>
            {(meta?.categories ?? []).map((c) => (
              <button key={c.value} className={`f-cat${category === c.value ? " active" : ""}`} onClick={() => setCategory(category === c.value ? "" : c.value)}>
                <span>{c.label}</span><span className="mono">{c.count}</span>
              </button>
            ))}
            <div className="stat-label" style={{ margin: "14px 0 8px" }}>Quick filters</div>
            <button className={`f-cat${filter === "unanswered" ? " active" : ""}`} onClick={() => setFilter(filter === "unanswered" ? "" : "unanswered")}>
              <span>Needs an answer</span><span className="mono">{meta?.unanswered ?? ""}</span>
            </button>
            <button className={`f-cat${filter === "mine" ? " active" : ""}`} onClick={() => setFilter(filter === "mine" ? "" : "mine")}>
              <span>My activity</span>
            </button>
          </div>
        </aside>

        <section className="forum-main">
          <div className="toolbar">
            <input
              placeholder="Search the community…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search posts"
              style={{ flex: 1, minWidth: 180 }}
            />
            <div className="pill-tabs">
              {([["new", "Latest"], ["top", "Top"], ["active", "Active"]] as const).map(([k, l]) => (
                <button key={k} className={sort === k ? "active" : ""} onClick={() => setSort(k)}>{l}</button>
              ))}
            </div>
          </div>
          {tag && (
            <div className="chips">
              <span className="chip">#{tag} <button className="link-btn" onClick={() => setTag("")} aria-label="Clear tag">✕</button></span>
            </div>
          )}

          {error && <ErrorNote message={error} />}
          {loading && !data ? (
            <Spinner />
          ) : posts.length === 0 ? (
            <div className="card"><EmptyState glyph="💬" text="Nothing here yet. Start the conversation!" /></div>
          ) : (
            <div className="post-list">
              {posts.map((p) => (
                <article key={p.id} className="card post-card">
                  <button className={`vote-col${p.my_vote ? " on" : ""}`} onClick={() => vote(p)} aria-label={`Upvote (${p.votes})`} aria-pressed={p.my_vote}>
                    <Icon name="up" size={18} />
                    <span className="mono">{p.votes}</span>
                  </button>
                  <div className="post-body" onClick={() => setOpenId(p.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setOpenId(p.id)}>
                    <div className="post-top">
                      {p.is_pinned && <span className="badge gold"><Icon name="pin" size={11} /> Pinned</span>}
                      {p.is_resolved && <span className="badge teal"><Icon name="check" size={11} /> Solved</span>}
                      <span className="badge">{(meta?.categories ?? []).find((c) => c.value === p.category)?.label ?? p.category}</span>
                    </div>
                    <h3 className="post-title">{p.title}</h3>
                    <p className="post-snippet">{p.body}</p>
                    <div className="post-meta">
                      <Avatar name={p.author_name} size={22} userId={p.author_id} />
                      <span>{p.author_name}</span>
                      <RoleChip role={p.author_role} />
                      <span>· {ago(p.created_at)}</span>
                      <span className="grow" />
                      <span className="post-count"><Icon name="message" size={14} /> {p.comments_count}</span>
                    </div>
                  </div>
                  {p.tags.length > 0 && (
                    <div className="post-tags">
                      {p.tags.map((t) => (
                        <button key={t} className="tag-chip" onClick={() => setTag(t)}>#{t}</button>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="forum-side">
          <div className="card card-pad">
            <div className="stat-label" style={{ marginBottom: 8 }}>Trending tags</div>
            <div className="chips">
              {(meta?.tags ?? []).length === 0 && <span className="stat-hint">No tags yet.</span>}
              {(meta?.tags ?? []).map((t) => (
                <button key={t.tag} className="tag-chip" onClick={() => setTag(t.tag)}>#{t.tag} <span className="mono">{t.count}</span></button>
              ))}
            </div>
          </div>
          <div className="card card-pad" style={{ marginTop: 14 }}>
            <div className="stat-label" style={{ marginBottom: 8 }}>Top contributors · 30 days</div>
            {(meta?.contributors ?? []).map((c, i) => (
              <div key={c.name} className="contrib">
                <span className="mono stat-hint">{i + 1}</span>
                <Avatar name={c.name} size={28} role={c.role} />
                <span style={{ flex: 1, fontWeight: 600, fontSize: 13 }}>{c.name}</span>
                <span className="mono stat-hint">{c.points}</span>
              </div>
            ))}
            {(meta?.contributors ?? []).length === 0 && <span className="stat-hint">Be the first!</span>}
          </div>
          <div className="card card-pad" style={{ marginTop: 14 }}>
            <div className="stat-label" style={{ marginBottom: 6 }}>House rules</div>
            <ul className="rules">
              <li>Be kind and respectful.</li>
              <li>Search before you post.</li>
              <li>Accept the answer that helped.</li>
            </ul>
          </div>
        </aside>
      </div>

      {composing && <Composer categories={meta?.categories ?? []} onClose={() => setComposing(false)} onSaved={refresh} />}
      {openId != null && <PostDrawer id={openId} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </>
  );
}

function Composer({
  categories,
  onClose,
  onSaved,
}: {
  categories: Meta["categories"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/forum/posts/", { method: "POST", body: { title, body, category, tags } });
      toast("Posted to the community.");
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Start a conversation" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What do you want to ask or share?" required autoFocus maxLength={200} /></Field>
        <Field label="Details"><textarea value={body} onChange={(e) => setBody(e.target.value)} required style={{ minHeight: 120 }} /></Field>
        <div className="form-row">
          <Field label="Category">
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {categories.map((c) => (<option key={c.value} value={c.value}>{c.label}</option>))}
            </select>
          </Field>
          <Field label="Tags (comma separated, max 5)">
            <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="maths, exams" />
          </Field>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? "Posting…" : "Post"}</button>
        </div>
      </form>
    </Modal>
  );
}

function PostDrawer({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { data: post, loading, reload } = useLoad(() => api<ForumPost>(`/api/forum/posts/${id}/`), [id]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) toast(ok);
      reload();
      onChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await act(() => api(`/api/forum/posts/${id}/comment/`, { method: "POST", body: { body } }));
    setBody("");
    setBusy(false);
  };

  return createPortal(
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Post" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <button className="btn sm" onClick={onClose}>← Back</button>
          <span className="grow" />
          {post?.can_pin && (
            <button className="btn sm" onClick={() => act(() => api(`/api/forum/posts/${id}/pin/`, { method: "POST" }), "Pin updated.")}>
              {post.is_pinned ? "Unpin" : "Pin"}
            </button>
          )}
          {post?.can_delete && (
            <button
              className="btn sm danger"
              onClick={async () => {
                if (!window.confirm("Delete this post and its replies?")) return;
                await act(() => api(`/api/forum/posts/${id}/`, { method: "DELETE" }), "Post deleted.");
                onClose();
              }}
            >
              Delete
            </button>
          )}
        </div>
        {loading && !post ? (
          <Spinner />
        ) : post ? (
          <div className="drawer-body">
            <div className="post-top">
              {post.is_resolved && <span className="badge teal"><Icon name="check" size={11} /> Solved</span>}
              {post.tags.map((t) => (<span key={t} className="tag-chip">#{t}</span>))}
            </div>
            <h2 style={{ fontSize: 22, margin: "6px 0" }}>{post.title}</h2>
            <div className="post-meta">
              <Avatar name={post.author_name} size={26} userId={post.author_id} />
              <span>{post.author_name}</span>
              <RoleChip role={post.author_role} />
              <span>· {ago(post.created_at)}</span>
            </div>
            <p className="notice-body" style={{ fontSize: 15 }}>{post.body}</p>
            <div className="section-title" style={{ marginTop: 22 }}>{post.comments?.length ?? 0} replies</div>
            {(post.comments ?? []).map((c) => (
              <div key={c.id} className={`comment${c.is_answer ? " answer" : ""}`}>
                <div className="post-meta">
                  <Avatar name={c.author_name} size={24} userId={c.author_id} />
                  <strong>{c.author_name}</strong>
                  <RoleChip role={c.author_role} />
                  <span>· {ago(c.created_at)}</span>
                  {c.is_answer && <span className="badge teal"><Icon name="check" size={11} /> Accepted answer</span>}
                </div>
                <div style={{ whiteSpace: "pre-wrap", margin: "6px 0" }}>{c.body}</div>
                <div className="comment-actions">
                  <button className={`btn sm${c.my_vote ? " primary" : ""}`} onClick={() => act(() => api(`/api/forum/comments/${c.id}/vote/`, { method: "POST" }))}>
                    <Icon name="up" size={14} /> {c.votes}
                  </button>
                  {post.can_resolve && (
                    <button className="btn sm" onClick={() => act(() => api(`/api/forum/comments/${c.id}/accept/`, { method: "POST" }), c.is_answer ? "Answer un-accepted." : "Marked as the answer.")}>
                      {c.is_answer ? "Un-accept" : "✓ Accept answer"}
                    </button>
                  )}
                  {c.can_delete && (
                    <button className="btn sm danger" onClick={() => window.confirm("Delete this reply?") && act(() => api(`/api/forum/comments/${c.id}/remove/`, { method: "DELETE" }), "Reply deleted.")}>
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
            <form onSubmit={send} className="reply-form">
              <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a helpful reply…" aria-label="Your reply" />
              <button className="btn primary" disabled={busy || !body.trim()}>{busy ? "Sending…" : "Reply"}</button>
            </form>
          </div>
        ) : null}
      </aside>
    </div>,
    document.body
  );
}
