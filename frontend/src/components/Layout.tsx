import { KeyboardEvent as ReactKeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Role } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Avatar, SchoolLogo } from "./Brand";
import Icon, { IconName } from "./Icon";
import Notifications from "./Notifications";

export interface NavEntry {
  to: string;
  label: string;
  desc: string;
  icon: IconName;
  roles: Role[];
}
interface NavGroup {
  key: string;
  label: string;
  icon: IconName;
  items: NavEntry[];
}

const EVERYONE: Role[] = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER", "PARENT", "STUDENT"];
const MANAGERS: Role[] = ["ADMIN", "PRINCIPAL", "MANAGEMENT"];
const STAFF: Role[] = [...MANAGERS, "TEACHER"];

export const GROUPS: NavGroup[] = [
  { key: "home", label: "Home", icon: "home", items: [{ to: "/", label: "Dashboard", desc: "Your overview", icon: "home", roles: EVERYONE }] },
  {
    key: "learn",
    label: "Learn",
    icon: "play",
    items: [
      { to: "/courses", label: "Courses", desc: "Lessons, quizzes, assignments", icon: "play", roles: EVERYONE },
      { to: "/leaderboard", label: "Leaderboard", desc: "Points and rankings", icon: "trophy", roles: EVERYONE },
      { to: "/scan", label: "Scan & submit", desc: "Hand in work with a QR code", icon: "qr", roles: ["STUDENT"] },
      { to: "/grades", label: "Course grades", desc: "Marks and teacher feedback", icon: "award", roles: ["STUDENT", "PARENT"] },
      { to: "/results", label: "Exam results", desc: "Published exam marks", icon: "file", roles: ["STUDENT", "PARENT"] },
      { to: "/content", label: "Content library", desc: "Notes, syllabus, recordings", icon: "folder", roles: EVERYONE },
      { to: "/exams", label: "Exams & marks", desc: "Create exams, enter marks", icon: "clipboard", roles: STAFF },
    ],
  },
  { key: "community", label: "Community", icon: "message", items: [{ to: "/community", label: "Community", desc: "Ask, answer, discuss", icon: "message", roles: EVERYONE }] },
  { key: "planner", label: "Planner", icon: "calendar", items: [{ to: "/planner", label: "Planner", desc: "Deadlines on a calendar", icon: "calendar", roles: EVERYONE }] },
  {
    key: "campus",
    label: "Campus",
    icon: "layers",
    items: [
      { to: "/routine", label: "Class routine", desc: "Weekly timetable", icon: "clock", roles: EVERYONE },
      { to: "/attendance", label: "Attendance", desc: "Your register and percentage", icon: "checkCircle", roles: ["STUDENT", "PARENT"] },
      { to: "/attendance/mark", label: "Mark attendance", desc: "Take the daily register", icon: "checkCircle", roles: STAFF },
      { to: "/notices", label: "Notice board", desc: "Announcements", icon: "megaphone", roles: EVERYONE },
    ],
  },
  {
    key: "manage",
    label: "Manage",
    icon: "sliders",
    items: [
      { to: "/people", label: "Students & staff", desc: "Directory", icon: "users", roles: STAFF },
      { to: "/academics", label: "Classes & subjects", desc: "Structure of the institution", icon: "layers", roles: MANAGERS },
      { to: "/routine/manage", label: "Routine builder", desc: "Build the timetable", icon: "grid", roles: MANAGERS },
      { to: "/admissions", label: "Admissions", desc: "Applications pipeline", icon: "userPlus", roles: MANAGERS },
      { to: "/users", label: "User accounts", desc: "Create and manage logins", icon: "sliders", roles: ["ADMIN", "PRINCIPAL"] },
      { to: "/branding", label: "Branding", desc: "Logo, colour, institution details", icon: "star", roles: ["ADMIN"] },
    ],
  },
];

function CommandPalette({ items, onClose }: { items: (NavEntry & { group: string })[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    return term ? items.filter((i) => `${i.label} ${i.group} ${i.desc}`.toLowerCase().includes(term)) : items;
  }, [q, items]);

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => setIdx(0), [q]);

  const go = (item?: NavEntry) => {
    if (!item) return;
    navigate(item.to);
    onClose();
  };
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") go(results[idx]);
    else if (e.key === "Escape") onClose();
  };

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Quick navigation" onClick={(e) => e.stopPropagation()}>
        <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Jump to a page…" aria-label="Search pages" />
        <ul>
          {results.length === 0 && <li style={{ padding: 16, color: "var(--ink-faint)" }}>No matching page.</li>}
          {results.map((r, i) => (
            <li key={r.to}>
              <button className={i === idx ? "sel" : ""} onMouseEnter={() => setIdx(i)} onClick={() => go(r)}>
                <Icon name={r.icon} size={18} />
                <span>
                  {r.label}
                  <span className="p-desc">{r.desc}</span>
                </span>
                <span className="p-group">{r.group}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function Layout() {
  const { user, logout, theme, toggleTheme } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menu, setMenu] = useState<string | null>(null); // open dropdown key or "user"
  const [sheet, setSheet] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setMenu(null);
    setSheet(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === "Escape") {
        setMenu(null);
        setSheet(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setMenu(null);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, []);

  if (!user) return null;

  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => i.roles.includes(user.role)) })).filter(
    (g) => g.items.length > 0
  );
  const flat = groups.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));
  const isActive = (g: NavGroup) =>
    g.items.some((i) => (i.to === "/" ? location.pathname === "/" : location.pathname.startsWith(i.to)));

  const school = user.school;
  const tab = (key: string) => groups.find((g) => g.key === key);
  const tabbar = ["home", "learn", "community", "planner"].map(tab).filter(Boolean) as typeof groups;

  return (
    <div className="app">
      <header className="hdr" ref={headerRef}>
        <button className="hdr-brand" onClick={() => navigate("/")} aria-label="Go to dashboard">
          <SchoolLogo name={school?.name ?? "EMS"} logo={school?.logo} size={38} />
          <span className="hb-text">
            <span className="hb-name">{school?.name ?? "EMS"}</span>
            <span className="hb-sub">{school?.city ? `${school.city} · ` : ""}{school?.kind?.toLowerCase()}</span>
          </span>
        </button>

        <nav className="topnav" aria-label="Main">
          {groups.map((g) =>
            g.items.length === 1 ? (
              <NavLink key={g.key} to={g.items[0].to} end className={({ isActive: a }) => `tn-item${a ? " active" : ""}`}>
                {g.label}
              </NavLink>
            ) : (
              <div key={g.key} className="tn-wrap">
                <button
                  className={`tn-item${isActive(g) ? " active" : ""}${menu === g.key ? " open" : ""}`}
                  aria-expanded={menu === g.key}
                  aria-haspopup="menu"
                  onClick={() => setMenu(menu === g.key ? null : g.key)}
                >
                  {g.label}
                  <Icon name="chevron" size={14} />
                </button>
                {menu === g.key && (
                  <div className="popover mega" role="menu">
                    {g.items.map((i) => (
                      <NavLink key={i.to} to={i.to} end role="menuitem" className={({ isActive: a }) => `mega-item${a ? " active" : ""}`}>
                        <span className="mi-ico">
                          <Icon name={i.icon} size={18} />
                        </span>
                        <span>
                          <span className="mi-title">{i.label}</span>
                          <span className="mi-desc">{i.desc}</span>
                        </span>
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
        </nav>

        <div className="hdr-right">
          <button className="search-trigger" onClick={() => setPaletteOpen(true)} aria-label="Search pages">
            <Icon name="search" size={16} />
            <span className="st-text">Jump to…</span>
            <span className="kbd">Ctrl K</span>
          </button>
          <Notifications />
          <div className="pop-wrap">
            <button className="avatar-btn" onClick={() => setMenu(menu === "user" ? null : "user")} aria-label="Account menu" aria-expanded={menu === "user"}>
              <Avatar name={user.full_name} src={user.avatar} size={38} role={user.role} />
            </button>
            {menu === "user" && (
              <div className="popover user-pop" role="menu">
                <div className="up-head">
                  <Avatar name={user.full_name} src={user.avatar} size={46} />
                  <div style={{ minWidth: 0 }}>
                    <div className="mi-title">{user.full_name}</div>
                    <div className="mi-desc">{user.role.charAt(0) + user.role.slice(1).toLowerCase()} · {school?.code}</div>
                  </div>
                </div>
                <NavLink to={`/people/${user.id}`} className="mega-item" role="menuitem"><span className="mi-ico"><Icon name="user" size={18} /></span><span className="mi-title">My public profile</span></NavLink>
                <NavLink to="/profile" className="mega-item" role="menuitem"><span className="mi-ico"><Icon name="sliders" size={18} /></span><span className="mi-title">Settings & password</span></NavLink>
                <button className="mega-item" role="menuitem" onClick={toggleTheme}>
                  <span className="mi-ico"><Icon name={theme === "light" ? "moon" : "sun"} size={18} /></span>
                  <span className="mi-title">{theme === "light" ? "Dark theme" : "Light theme"}</span>
                </button>
                <button className="mega-item" role="menuitem" onClick={logout}>
                  <span className="mi-ico"><Icon name="logout" size={18} /></span>
                  <span className="mi-title">Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="content">
        <Outlet />
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="tabbar" aria-label="Primary">
        {tabbar.map((g) => (
          <NavLink
            key={g.key}
            to={g.items[0].to}
            end={g.items.length === 1}
            className={() => `tb-item${isActive(g) ? " active" : ""}`}
          >
            <Icon name={g.icon} size={22} />
            <span>{g.label}</span>
          </NavLink>
        ))}
        <button className={`tb-item${sheet ? " active" : ""}`} onClick={() => setSheet(true)}>
          <Icon name="more" size={22} />
          <span>More</span>
        </button>
      </nav>

      {sheet && (
        <div className="sheet-backdrop" onClick={() => setSheet(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="All pages" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            {groups.map((g) => (
              <div key={g.key}>
                {g.items.length > 1 && <div className="nav-group-label">{g.label}</div>}
                {g.items.map((i) => (
                  <NavLink key={i.to} to={i.to} end className="mega-item">
                    <span className="mi-ico"><Icon name={i.icon} size={18} /></span>
                    <span><span className="mi-title">{i.label}</span><span className="mi-desc">{i.desc}</span></span>
                  </NavLink>
                ))}
              </div>
            ))}
            <div className="nav-group-label">Account</div>
            <NavLink to={`/people/${user.id}`} className="mega-item"><span className="mi-ico"><Icon name="user" size={18} /></span><span className="mi-title">My profile</span></NavLink>
            <NavLink to="/profile" className="mega-item"><span className="mi-ico"><Icon name="sliders" size={18} /></span><span className="mi-title">Settings</span></NavLink>
            <button className="mega-item" onClick={toggleTheme}><span className="mi-ico"><Icon name={theme === "light" ? "moon" : "sun"} size={18} /></span><span className="mi-title">{theme === "light" ? "Dark theme" : "Light theme"}</span></button>
            <button className="mega-item" onClick={logout}><span className="mi-ico"><Icon name="logout" size={18} /></span><span className="mi-title">Sign out</span></button>
          </div>
        </div>
      )}

      {paletteOpen && <CommandPalette items={flat} onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}
