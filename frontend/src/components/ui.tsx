import { createPortal } from "react-dom";
import {
  createContext,
  CSSProperties,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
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
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h3>{title}</h3>
        {children}
      </div>
    </div>,
    document.body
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

/** Data-loading hook with reload support. Ignores stale/out-of-order responses. */
export function useLoad<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const ticket = useRef(0);

  const run = useCallback(() => {
    const mine = ++ticket.current;
    setLoading(true);
    setError("");
    loader()
      .then((d) => {
        if (mine === ticket.current) setData(d);
      })
      .catch((e: Error) => {
        if (mine === ticket.current) setError(e.message);
      })
      .finally(() => {
        if (mine === ticket.current) setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    run();
    return () => {
      ticket.current++; // invalidate in-flight request on unmount / dep change
    };
  }, [run]);

  return { data, error, loading, reload: run, setData };
}

/** Circular progress ring, e.g. attendance percentage. */
export function Ring({
  value,
  size = 96,
  label,
  color: forced,
}: {
  value: number | null | undefined;
  size?: number;
  label?: string;
  color?: string;
}) {
  const pct = Math.max(0, Math.min(100, value ?? 0));
  const stroke = 9;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = forced ?? (value == null ? "var(--line-strong)" : pct >= 85 ? "var(--teal)" : pct >= 75 ? "var(--marigold)" : "var(--danger)");
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          style={{ transition: "stroke-dashoffset 0.6s ease", filter: `drop-shadow(0 0 5px ${color})` }}
        />
      </svg>
      <div className="ring-label">{label ?? (value == null ? "—" : `${pct}%`)}</div>
    </div>
  );
}

/* ---------- Toasts ---------- */
interface ToastItem {
  id: number;
  text: string;
  kind: "ok" | "error";
}
const ToastContext = createContext<(text: string, kind?: "ok" | "error") => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const push = useCallback((text: string, kind: "ok" | "error" = "ok") => {
    const id = ++counter.current;
    setItems((prev) => [...prev, { id, text, kind }]);
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), kind === "error" ? 6000 : 3500);
  }, []);
  // Safety net: failed actions that nobody caught (e.g. a blocked delete) surface as a toast
  useEffect(() => {
    const onReject = (e: PromiseRejectionEvent) => {
      const msg = e.reason instanceof Error ? e.reason.message : "";
      if (msg) push(msg, "error");
    };
    window.addEventListener("unhandledrejection", onReject);
    return () => window.removeEventListener("unhandledrejection", onReject);
  }, [push]);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.kind === "error" ? "error" : ""}`} role="status">
            <i />
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/** Download rows as a CSV file (client side). */
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const esc = (v: string | number | null | undefined) => {
    let t = v == null ? "" : String(v);
    if (/^[=+\-@]/.test(t)) t = `'${t}`; // neutralise spreadsheet formula injection
    return `"${t.replace(/"/g, '""')}"`;
  };
  const body = rows.map((r) => r.map(esc).join(",")).join("\r\n");
  const blob = new Blob([String.fromCharCode(0xfeff) + body], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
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
