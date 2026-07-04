import { FormEvent, useState } from "react";
import { api, unwrapList } from "../api/client";
import { ALL_ROLES, ROLE_LABEL, Role, User } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import {
  EmptyState,
  ErrorNote,
  Field,
  Modal,
  PageHead,
  ROLE_COLOR,
  RoleBadge,
  Spinner,
  useLoad,
} from "../components/ui";

export default function Users() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const creatableRoles: Role[] = isAdmin
    ? ALL_ROLES
    : ALL_ROLES.filter((r) => r !== "ADMIN");

  const [roleFilter, setRoleFilter] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<User | "new" | null>(null);

  const { data, error, loading, reload } = useLoad(
    async () =>
      unwrapList<User>(
        await api("/api/users/", {
          query: { role: roleFilter || undefined, search: search || undefined, page_size: 200 },
        })
      ),
    [roleFilter, search]
  );
  const users = data ?? [];

  const deactivate = async (u: User) => {
    if (!window.confirm(`Deactivate ${u.full_name}? They won't be able to sign in.`)) return;
    await api(`/api/users/${u.id}/`, { method: "DELETE" });
    reload();
  };

  return (
    <>
      <PageHead
        eyebrow="Administration"
        title="User accounts"
        sub={
          isAdmin
            ? "Create, edit and deactivate accounts for every role."
            : "Manage every account except admins."
        }
        spine={user ? ROLE_COLOR[user.role] : undefined}
        actions={
          <button className="btn primary" onClick={() => setEditing("new")}>
            + New account
          </button>
        }
      />

      <div className="toolbar">
        <input
          placeholder="Search name, username or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ minWidth: 240 }}
        />
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="">All roles</option>
          {creatableRoles.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </div>

      {error && <ErrorNote message={error} />}
      {loading ? (
        <Spinner />
      ) : users.length === 0 ? (
        <div className="card">
          <EmptyState text="No accounts match this filter." />
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="ledger">
            <thead>
              <tr>
                <th>Name</th>
                <th>Username</th>
                <th>Role</th>
                <th>Phone</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.full_name}</strong>
                    <div style={{ fontSize: 12, color: "var(--ink-faint)" }}>{u.email}</div>
                  </td>
                  <td className="num">{u.username}</td>
                  <td>
                    <RoleBadge role={u.role} />
                  </td>
                  <td className="num">{u.phone || "—"}</td>
                  <td>
                    {u.is_active ? (
                      <span className="badge teal">Active</span>
                    ) : (
                      <span className="badge red">Disabled</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn sm" onClick={() => setEditing(u)}>
                      Edit
                    </button>{" "}
                    {u.is_active && u.id !== user?.id && (
                      <button className="btn sm danger" onClick={() => deactivate(u)}>
                        Deactivate
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <UserForm
          existing={editing === "new" ? null : editing}
          creatableRoles={creatableRoles}
          onClose={() => setEditing(null)}
          onSaved={reload}
        />
      )}
    </>
  );
}

function UserForm({
  existing,
  creatableRoles,
  onClose,
  onSaved,
}: {
  existing: User | null;
  creatableRoles: Role[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [username, setUsername] = useState(existing?.username ?? "");
  const [email, setEmail] = useState(existing?.email ?? "");
  const [first, setFirst] = useState(existing?.first_name ?? "");
  const [last, setLast] = useState(existing?.last_name ?? "");
  const [role, setRole] = useState<Role>(existing?.role ?? "STUDENT");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [password, setPassword] = useState("");
  const [active, setActive] = useState(existing?.is_active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body: Record<string, unknown> = {
      username,
      email,
      first_name: first,
      last_name: last,
      role,
      phone,
      is_active: active,
    };
    if (password) body.password = password;
    try {
      if (existing) {
        await api(`/api/users/${existing.id}/`, { method: "PATCH", body });
      } else {
        await api("/api/users/", { method: "POST", body });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={existing ? `Edit · ${existing.full_name}` : "New account"} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote message={error} />}
        <div className="form-row">
          <Field label="First name">
            <input value={first} onChange={(e) => setFirst(e.target.value)} />
          </Field>
          <Field label="Last name">
            <input value={last} onChange={(e) => setLast(e.target.value)} />
          </Field>
        </div>
        <div className="form-row">
          <Field label="Username">
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" required />
          </Field>
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
        </div>
        <div className="form-row">
          <Field label="Role">
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {creatableRoles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phone">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        </div>
        <Field label={existing ? "New password (leave blank to keep)" : "Password"}>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required={!existing}
            minLength={8}
          />
        </Field>
        {existing && (
          <label style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 13.5 }}>
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Account is active
          </label>
        )}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : existing ? "Save changes" : "Create account"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
