import { FormEvent, useEffect, useState } from "react";
import { api, getApiBase, setApiBase } from "../api/client";
import { SchoolPublic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { SchoolLogo } from "../components/Brand";
import Icon, { IconName } from "../components/Icon";
import { Field } from "../components/ui";

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: "play", text: "Video lessons, quizzes and assignments" },
  { icon: "qr", text: "Submit homework by scanning a QR code" },
  { icon: "trophy", text: "Points, badges and class leaderboards" },
  { icon: "message", text: "A community to ask, answer and share" },
];

export default function Login() {
  const { login } = useAuth();
  const [schools, setSchools] = useState<SchoolPublic[]>([]);
  const [schoolId, setSchoolId] = useState<string>("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [showServer, setShowServer] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [server, setServer] = useState(getApiBase());

  const loadSchools = () => {
    setLoadError("");
    api<SchoolPublic[]>("/api/schools/public/", { auth: false })
      .then((list) => {
        setSchools(list);
        if (list.length && !schoolId) setSchoolId(String(list[0].id));
      })
      .catch(() => setLoadError("Couldn't reach the EMS server. Check the server address below, then retry."));
  };

  useEffect(loadSchools, []); // eslint-disable-line react-hooks/exhaustive-deps

  const school = schools.find((s) => String(s.id) === schoolId);
  const accent = school && /^#[0-9a-fA-F]{6}$/.test(school.accent_color) ? school.accent_color : undefined;

  // Preview the institution's brand colour before signing in
  useEffect(() => {
    const root = document.documentElement.style;
    if (accent) {
      root.setProperty("--accent", accent);
      root.setProperty("--accent-2", `color-mix(in srgb, ${accent} 55%, #8b5cf6)`);
      root.setProperty("--accent-soft", `color-mix(in srgb, ${accent} 16%, transparent)`);
    }
    return () => {
      ["--accent", "--accent-2", "--accent-soft"].forEach((k) => root.removeProperty(k));
    };
  }, [accent]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(Number(schoolId), identifier, password);
    } catch (err) {
      setError((err as Error).message || "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-split">
      <section className="login-art">
        <div className="la-orb a" />
        <div className="la-orb b" />
        <div style={{ position: "relative" }}>
          <SchoolLogo name={school?.name ?? "EMS"} logo={school?.logo} size={64} />
          <h1 className="la-title">{school?.name ?? "Education Management System"}</h1>
          <p className="la-sub">
            {school ? `${school.city} · ${school.kind.toLowerCase()}` : "One place for learning, teaching and campus life."}
          </p>
          <ul className="la-list">
            {FEATURES.map((f) => (
              <li key={f.text}>
                <span className="la-ico"><Icon name={f.icon} size={18} /></span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="login-pane">
        <form className="login-card" onSubmit={submit}>
          <div className="login-title">Welcome back</div>
          <div className="login-sub">Sign in to your institution to continue.</div>

          {loadError && <div className="login-error">{loadError}</div>}
          {error && <div className="login-error">{error}</div>}

          <Field label="Institution">
            <select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} required>
              <option value="" disabled>Select your school / college / university</option>
              {schools.map((s) => (<option key={s.id} value={s.id}>{s.name} · {s.city}</option>))}
            </select>
          </Field>
          <Field label="Username or email">
            <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="e.g. student1 or you@school.demo" autoCapitalize="none" autoComplete="username" required />
          </Field>
          <Field label="Password">
            <div className="pw-wrap">
              <input type={showPw ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              <button type="button" className="pw-toggle" onClick={() => setShowPw((v) => !v)}>{showPw ? "Hide" : "Show"}</button>
            </div>
          </Field>

          <button className="btn primary" disabled={busy || !schoolId} style={{ width: "100%", padding: "11px 16px" }}>
            {busy ? "Signing in…" : "Sign in"}
          </button>

          <div className="demo-hint">
            Demo accounts (password ems12345): admin, principal, office, teacher1, student1, parent1.
            <div style={{ marginTop: 8 }}>
              <button type="button" className="btn sm" onClick={() => setShowServer((v) => !v)}>Server: {getApiBase()}</button>
            </div>
            {showServer && (
              <div style={{ marginTop: 8, display: "flex", gap: 6 }}>
                <input
                  style={{ flex: 1, border: "1px solid var(--line-strong)", borderRadius: 12, padding: "6px 11px", background: "var(--paper)" }}
                  value={server}
                  onChange={(e) => setServer(e.target.value)}
                  placeholder="http://192.168.1.10:8000"
                />
                <button type="button" className="btn sm" onClick={() => { setApiBase(server); loadSchools(); }}>Save</button>
              </div>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
