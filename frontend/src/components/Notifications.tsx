import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import { AppNotification } from "../api/types";
import Icon, { IconName } from "./Icon";

const SEEN_KEY = "ems.notif.seen";
const KIND_ICON: Record<AppNotification["kind"], IconName> = {
  notice: "megaphone",
  deadline: "clock",
  grade: "award",
  reply: "message",
};

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

function readSeen(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY) || 0);
  } catch {
    return 0;
  }
}

export default function Notifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(readSeen);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api<{ items: AppNotification[] }>("/api/notifications/")
      .then((d) => setItems(d.items))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 90000);
    return () => window.clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const unread = items.filter((i) => new Date(i.at).getTime() > seen).length;

  const toggle = () => {
    if (open) {
      const now = Date.now();
      try {
        localStorage.setItem(SEEN_KEY, String(now));
      } catch {
        /* ignore */
      }
      setSeen(now);
    } else load();
    setOpen((o) => !o);
  };

  return (
    <div className="pop-wrap" ref={box}>
      <button className="icon-btn" onClick={toggle} aria-label={`Notifications${unread ? `, ${unread} new` : ""}`} aria-expanded={open}>
        <Icon name="bell" />
        {unread > 0 && <span className="notif-dot">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="popover notif-pop" role="dialog" aria-label="Notifications">
          <div className="pop-head">
            <strong>Notifications</strong>
            <button
              className="link-btn"
              onClick={() => {
                const now = Date.now();
                try {
                  localStorage.setItem(SEEN_KEY, String(now));
                } catch {
                  /* ignore */
                }
                setSeen(now);
              }}
            >
              Mark all read
            </button>
          </div>
          <div className="pop-list">
            {items.length === 0 && <div className="empty" style={{ padding: 28 }}>You&apos;re all caught up.</div>}
            {items.map((n) => (
              <button
                key={n.id}
                className={`notif-row${new Date(n.at).getTime() > seen ? " unread" : ""}`}
                onClick={() => {
                  setOpen(false);
                  navigate(n.link);
                }}
              >
                <span className={`notif-ico k-${n.kind}`}>
                  <Icon name={KIND_ICON[n.kind]} size={16} />
                </span>
                <span style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                  <span className="n-title">{n.title}</span>
                  <span className="n-text">{n.text}</span>
                </span>
                <span className="n-time">{ago(n.at)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
