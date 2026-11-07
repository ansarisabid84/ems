import { FormEvent, useState } from "react";
import { api, getApiBase, setApiBase } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Avatar } from "../components/Brand";
import { ErrorNote, Field, PageHead, ROLE_COLOR, RoleBadge, useToast } from "../components/ui";

export default function Profile() {
  const { user, refreshMe, theme, toggleTheme } = useAuth();
  const [first, setFirst] = useState(user?.first_name ?? "");
  const [last, setLast] = useState(user?.last_name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const toast = useToast();
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [busy, setBusy] = useState(false);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwMessage, setPwMessage] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const [server, setServer] = useState(getApiBase());
  const [serverMessage, setServerMessage] = useState("");

  if (!user) return null;

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProfileError("");
    setProfileMessage("");
    try {
      const form = new FormData();
      form.set("first_name", first);
      form.set("last_name", last);
      form.set("phone", phone);
      form.set("bio", bio);
      if (photo) form.set("avatar", photo);
      else if (removePhoto) form.set("remove_avatar", "1");
      await api("/api/auth/me/", { method: "PATCH", form });
      await refreshMe();
      setPhoto(null);
      setRemovePhoto(false);
      setProfileMessage("Profile updated.");
      toast("Profile updated.");
    } catch (err) {
      setProfileError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwBusy(true);
    setPwError("");
    setPwMessage("");
    try {
      await api("/api/auth/change-password/", {
        method: "POST",
        body: { current_password: currentPw, new_password: newPw },
      });
      setPwMessage("Password updated.");
      setCurrentPw("");
      setNewPw("");
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <>
      <PageHead
        eyebrow="Account"
        title="Profile & settings"
        sub={`Signed in to ${user.school?.name ?? "—"}`}
        spine={ROLE_COLOR[user.role]}
        actions={<RoleBadge role={user.role} />}
      />

      <div className="grid cols-2">
        <form className="card card-pad" onSubmit={saveProfile}>
          <h3 style={{ fontSize: 16, marginBottom: 14 }}>Your details</h3>
          {profileError && <ErrorNote message={profileError} />}
          <div className="avatar-edit">
            {photo ? (
              <img className="avatar-preview" src={URL.createObjectURL(photo)} alt="New profile photo preview" />
            ) : (
              <Avatar name={user.full_name} src={removePhoto ? null : user.avatar} size={72} />
            )}
            <div>
              <label className="btn sm" style={{ cursor: "pointer" }}>
                Change photo
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    setPhoto(e.target.files?.[0] ?? null);
                    setRemovePhoto(false);
                  }}
                />
              </label>
              {(user.avatar || photo) && !removePhoto && (
                <button
                  type="button"
                  className="btn sm"
                  style={{ marginLeft: 6 }}
                  onClick={() => {
                    setPhoto(null);
                    setRemovePhoto(true);
                  }}
                >
                  Remove
                </button>
              )}
              <div className="stat-hint" style={{ marginTop: 4 }}>JPG or PNG, up to 3 MB.</div>
            </div>
          </div>
          {profileMessage && (
            <div className="badge teal" style={{ marginBottom: 12 }}>
              {profileMessage}
            </div>
          )}
          <div className="form-row">
            <Field label="First name">
              <input value={first} onChange={(e) => setFirst(e.target.value)} />
            </Field>
            <Field label="Last name">
              <input value={last} onChange={(e) => setLast(e.target.value)} />
            </Field>
          </div>
          <Field label="Phone">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label={`Bio (${bio.length}/300)`}>
            <textarea value={bio} maxLength={300} onChange={(e) => setBio(e.target.value)} placeholder="A line about you — shown on your public profile" style={{ minHeight: 64 }} />
          </Field>
          <Field label="Username / email">
            <input value={`${user.username} · ${user.email}`} disabled />
          </Field>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : "Save details"}
          </button>
        </form>

        <div>
          <form className="card card-pad" onSubmit={changePassword} style={{ marginBottom: 14 }}>
            <h3 style={{ fontSize: 16, marginBottom: 14 }}>Change password</h3>
            {pwError && <ErrorNote message={pwError} />}
            {pwMessage && (
              <div className="badge teal" style={{ marginBottom: 12 }}>
                {pwMessage}
              </div>
            )}
            <Field label="Current password">
              <input
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                required
              />
            </Field>
            <Field label="New password (min 8 characters)">
              <input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                minLength={8}
                required
              />
            </Field>
            <button className="btn primary" disabled={pwBusy}>
              {pwBusy ? "Updating…" : "Update password"}
            </button>
          </form>

          <div className="card card-pad">
            <h3 style={{ fontSize: 16, marginBottom: 14 }}>App settings</h3>
            <Field label="Theme">
              <button type="button" className="btn" onClick={toggleTheme}>
                {theme === "light" ? "Switch to dark" : "Switch to light"}
              </button>
            </Field>
            <Field label="EMS server address">
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  style={{ flex: 1 }}
                  value={server}
                  onChange={(e) => setServer(e.target.value)}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setApiBase(server);
                    setServerMessage("Saved. New requests use this server.");
                  }}
                >
                  Save
                </button>
              </div>
            </Field>
            {serverMessage && <div className="badge teal">{serverMessage}</div>}
          </div>
        </div>
      </div>
    </>
  );
}
