import { FormEvent, useEffect, useState } from "react";
import { api, getApiBase, setApiBase } from "../api/client";
import { SchoolPublic } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { Field } from "../components/ui";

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
  const [server, setServer] = useState(getApiBase());

  const loadSchools = () => {
    setLoadError("");
    api<SchoolPublic[]>("/api/schools/public/", { auth: false })
      .then((list) => {
        setSchools(list);
        if (list.length && !schoolId) setSchoolId(String(list[0].id));
      })
      .catch(() =>
        setLoadError(
          "Couldn't reach the EMS server. Check the server address below, then retry."
        )
      );
  };

  useEffect(loadSchools, []); // eslint-disable-line react-hooks/exhaustive-deps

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
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <div className="brand-mark">E</div>
          <div className="login-title">EMS</div>
        </div>
        <div className="login-sub">
          Education Management System — sign in to your institution.
        </div>

        {loadError && <div className="login-error">{loadError}</div>}
        {error && <div className="login-error">{error}</div>}

        <Field label="Institution">
          <select value={schoolId} onChange={(e) => setSchoolId(e.target.value)} required>
            <option value="" disabled>
              Select your school / college / university
            </option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.city}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Username or email">
          <input
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="e.g. student1 or you@school.demo"
            autoCapitalize="none"
            required
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>

        <button className="btn primary" disabled={busy || !schoolId} style={{ width: "100%", justifyContent: "center" }}>
          {busy ? "Signing in…" : "Sign in"}
        </button>

        <div className="demo-hint">
          Demo accounts (password ems12345): admin, principal, office, teacher1,
          student1, parent1 — at each seeded institution.
          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              className="btn sm"
              onClick={() => setShowServer((v) => !v)}
            >
              Server: {getApiBase()}
            </button>
          </div>
          {showServer && (
            <div style={{ marginTop: 8, display: "flex", gap: 6 }}>
              <input
                style={{ flex: 1, border: "1px solid var(--line-strong)", borderRadius: 8, padding: "6px 9px", background: "var(--card)" }}
                value={server}
                onChange={(e) => setServer(e.target.value)}
                placeholder="http://192.168.1.10:8000"
              />
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setApiBase(server);
                  loadSchools();
                }}
              >
                Save
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
