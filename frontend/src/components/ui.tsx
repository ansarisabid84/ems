import { CSSProperties, ReactNode, useCallback, useEffect, useState } from "react";
import { Role, ROLE_LABEL } from "../api/types";

export const ROLE_COLOR: Record<Role, string> = {
  STUDENT: "var(--role-student)",
  TEACHER: "var(--role-teacher)",
  PARENT: "var(--role-parent)",
  MANAGEMENT: "var(--role-management)",
  PRINCIPAL: "var(--role-principal)",
  ADMIN: "var(--role-admin)",
};

export function PageHead({
  eyebrow,
  title,
  sub,
  spine,
  actions,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
  spine?: string;
  actions?: ReactNode;
}) {
  return (
    <div
      className="page-head"
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 12,
        ...(spine ? ({ ["--spine" as string]: spine } as CSSProperties) : {}),
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="page-eyebrow">{eyebrow}</div>
        <h1 className="page-title">{title}</h1>
        {sub && <div className="page-sub">{sub}</div>}
      </div>
      {actions}
    </div>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return (
    <span className="badge">
      <span className="role-dot" style={{ background: ROLE_COLOR[role] }} />
      {ROLE_LABEL[role]}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="card stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  );
}

export function EmptyState({ glyph = "◌", text }: { glyph?: string; text: string }) {
  return (
    <div className="empty">
      <div className="glyph">{glyph}</div>
      <div>{text}</div>
    </div>
  );
}

export function Spinner() {
  return (
    <div className="empty" aria-live="polite">
      <div className="glyph">…</div>
      <div>Loading</div>
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return <div className="login-error">{message}</div>;
}

/** Simple data-loading hook with reload support. */
export function useLoad<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(true);

  const run = useCallback(() => {
    setLoading(true);
    setError("");
    loader()
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    run();
  }, [run]);

  return { data, error, loading, reload: run, setData };
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function todayISO(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}
