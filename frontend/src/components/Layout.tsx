import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Role } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { RoleBadge } from "./ui";

interface NavEntry {
  to: string;
  label: string;
  icon: string;
  roles: Role[];
}

const EVERYONE: Role[] = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER", "PARENT", "STUDENT"];
const STAFF: Role[] = ["ADMIN", "PRINCIPAL", "MANAGEMENT", "TEACHER"];
const MANAGERS: Role[] = ["ADMIN", "PRINCIPAL", "MANAGEMENT"];

const NAV: { group: string; items: NavEntry[] }[] = [
  {
    group: "Daily",
    items: [
      { to: "/", label: "Dashboard", icon: "▤", roles: EVERYONE },
      { to: "/routine", label: "Class routine", icon: "▦", roles: EVERYONE },
      { to: "/attendance", label: "Attendance", icon: "✓", roles: ["STUDENT", "PARENT"] },
      { to: "/attendance/mark", label: "Mark attendance", icon: "✓", roles: ["TEACHER", ...MANAGERS] },
      { to: "/notices", label: "Notice board", icon: "◈", roles: EVERYONE },
    ],
  },
  {
    group: "Learning",
    items: [
      { to: "/results", label: "Results", icon: "◔", roles: ["STUDENT", "PARENT"] },
      { to: "/content", label: "Content library", icon: "▣", roles: EVERYONE },
      { to: "/exams", label: "Exams & marks", icon: "◔", roles: ["TEACHER", ...MANAGERS] },
    ],
  },
  {
    group: "Administration",
    items: [
      { to: "/people", label: "Students & staff", icon: "◉", roles: ["TEACHER", ...MANAGERS] },
      { to: "/academics", label: "Classes & subjects", icon: "◫", roles: MANAGERS },
      { to: "/routine/manage", label: "Routine builder", icon: "▦", roles: MANAGERS },
      { to: "/admissions", label: "Admissions", icon: "✎", roles: MANAGERS },
      { to: "/users", label: "User accounts", icon: "⚙", roles: ["ADMIN", "PRINCIPAL"] },
    ],
  },
  {
    group: "Account",
    items: [{ to: "/profile", label: "Profile & settings", icon: "●", roles: EVERYONE }],
  },
];

export default function Layout() {
  const { user, logout, theme, toggleTheme } = useAuth();
  const [open, setOpen] = useState(false);
  if (!user) return null;

  const visible = NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(user.role)),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="shell">
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <aside className={`sidebar${open ? " open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">E</div>
          <div>
            <div className="brand-name">EMS</div>
            <div className="brand-school" title={user.school?.name}>
              {user.school?.name ?? "—"}
            </div>
          </div>
        </div>
        {visible.map((group) => (
          <div key={group.group}>
            <div className="nav-group-label">{group.group}</div>
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) => `nav-item${isActive ? " active" : ""}`}
                onClick={() => setOpen(false)}
              >
                <span className="nav-icon">{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
        <div className="sidebar-footer">
          <button className="nav-item" onClick={toggleTheme}>
            <span className="nav-icon">{theme === "light" ? "☾" : "☀"}</span>
            {theme === "light" ? "Dark theme" : "Light theme"}
          </button>
          <button className="nav-item" onClick={logout}>
            <span className="nav-icon">⇤</span>
            Sign out
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            className="btn sm hamburger"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
          >
            ☰
          </button>
          <div>
            <strong style={{ fontFamily: "var(--font-display)" }}>{user.full_name}</strong>
          </div>
          <RoleBadge role={user.role} />
          <div className="spacer" />
          <span className="mono" style={{ fontSize: 11, color: "var(--ink-faint)" }}>
            {user.school?.code?.toUpperCase()}
          </span>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
