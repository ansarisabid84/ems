import { FormEvent, useState } from "react";
import { api } from "../api/client";
import { School } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { SchoolLogo } from "../components/Brand";
import { ErrorNote, Field, PageHead, ROLE_COLOR, Spinner, useLoad, useToast } from "../components/ui";

const PRESETS = ["#4a6cf7", "#0f9d94", "#e0457b", "#e8940c", "#8b5cf6", "#0ea5e9", "#12807c", "#c43d6b"];

export default function Branding() {
  const { user, refreshMe } = useAuth();
  const toast = useToast();
  const { data: school, loading } = useLoad(() => api<School>("/api/school/"), []);
  const [form, setForm] = useState<Partial<School> | null>(null);
  const [logo, setLogo] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (loading && !school) return <Spinner />;
  if (!school) return null;
  const f = form ?? school;
  const set = (patch: Partial<School>) => setForm({ ...f, ...patch });
  const color = /^#[0-9a-fA-F]{6}$/.test(f.accent_color ?? "") ? f.accent_color! : "#4a6cf7";

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      for (const k of ["name", "kind", "city", "address", "phone", "email", "accent_color"] as const) {
        body.set(k, String(f[k] ?? ""));
      }
      if (logo) body.set("logo", logo);
      await api("/api/school/", { method: "PATCH", form: body });
      await refreshMe();
      setLogo(null);
      toast("Branding saved — your colours are live.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const previewLogo = logo ? URL.createObjectURL(logo) : school.logo;

  return (
    <>
      <PageHead
        eyebrow="Institution"
        title="Branding"
        sub="Your logo and colour appear on the login screen, the header and every page."
        spine={user ? ROLE_COLOR[user.role] : undefined}
      />
      <div className="grid cols-2" style={{ alignItems: "start" }}>
        <form className="card card-pad" onSubmit={save}>
          {error && <ErrorNote message={error} />}
          <Field label="Logo">
            <div className="avatar-edit">
              <SchoolLogo name={f.name ?? "EMS"} logo={previewLogo} size={72} />
              <div>
                <label className="btn sm" style={{ cursor: "pointer" }}>
                  Upload logo
                  <input type="file" accept="image/*" hidden onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
                </label>
                <div className="stat-hint" style={{ marginTop: 4 }}>Square PNG or SVG works best.</div>
              </div>
            </div>
          </Field>
          <Field label="Institution name">
            <input value={f.name ?? ""} onChange={(e) => set({ name: e.target.value })} required />
          </Field>
          <div className="form-row">
            <Field label="Type">
              <select value={f.kind} onChange={(e) => set({ kind: e.target.value as School["kind"] })}>
                <option value="SCHOOL">School</option>
                <option value="COLLEGE">College</option>
                <option value="UNIVERSITY">University</option>
              </select>
            </Field>
            <Field label="City"><input value={f.city ?? ""} onChange={(e) => set({ city: e.target.value })} /></Field>
          </div>
          <Field label="Brand colour">
            <div className="swatches" style={{ flexWrap: "wrap" }}>
              {PRESETS.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-label={c}
                  aria-pressed={color === c}
                  className={`swatch${color === c ? " sel" : ""}`}
                  style={{ background: c }}
                  onClick={() => set({ accent_color: c })}
                />
              ))}
              <input type="color" value={color} onChange={(e) => set({ accent_color: e.target.value })} aria-label="Custom colour" className="color-input" />
            </div>
          </Field>
          <Field label="Address"><input value={f.address ?? ""} onChange={(e) => set({ address: e.target.value })} /></Field>
          <div className="form-row">
            <Field label="Phone"><input value={f.phone ?? ""} onChange={(e) => set({ phone: e.target.value })} /></Field>
            <Field label="Contact email"><input type="email" value={f.email ?? ""} onChange={(e) => set({ email: e.target.value })} /></Field>
          </div>
          <button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save branding"}</button>
        </form>

        <div>
          <div className="stat-label" style={{ marginBottom: 8 }}>Live preview</div>
          <div className="card brand-preview" style={{ ["--pv" as string]: color }}>
            <div className="bp-head">
              <SchoolLogo name={f.name ?? "EMS"} logo={previewLogo} size={44} />
              <div>
                <div className="hb-name">{f.name}</div>
                <div className="hb-sub">{f.city} · {f.kind?.toLowerCase()}</div>
              </div>
            </div>
            <div className="bp-bar"><i /></div>
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <span className="bp-btn">Primary action</span>
              <span className="bp-pill">Highlight</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
