import { Link } from "react-router-dom";
import { mediaUrl } from "../api/client";
import { Role } from "../api/types";
import { ROLE_COLOR } from "./ui";

const GRADS = [
  ["#4a6cf7", "#8b5cf6"],
  ["#0f9d94", "#3b6ff0"],
  ["#e0457b", "#f08a5d"],
  ["#e8940c", "#e0457b"],
  ["#8b5cf6", "#ec4899"],
  ["#0ea5e9", "#6366f1"],
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Profile picture, or a coloured initial when none is set. Links to the profile when `userId` is given. */
export function Avatar({
  name,
  src,
  size = 36,
  userId,
  role,
}: {
  name: string;
  src?: string | null;
  size?: number;
  userId?: number;
  role?: Role;
}) {
  const url = mediaUrl(src);
  const [a, b] = GRADS[hash(name) % GRADS.length];
  const inner = url ? (
    <img src={url} alt="" />
  ) : (
    <span style={{ fontSize: size * 0.42 }}>{(name.trim().charAt(0) || "?").toUpperCase()}</span>
  );
  const el = (
    <span
      className="avatar-img"
      title={name}
      style={{
        width: size,
        height: size,
        background: url ? "var(--glass-soft)" : `linear-gradient(135deg, ${a}, ${b})`,
        boxShadow: role ? `0 0 0 2px var(--card-solid, transparent), 0 0 0 3.5px ${ROLE_COLOR[role]}` : undefined,
      }}
    >
      {inner}
    </span>
  );
  return userId ? (
    <Link to={`/people/${userId}`} className="avatar-link" aria-label={`${name}'s profile`}>
      {el}
    </Link>
  ) : (
    el
  );
}

/** The institution's logo, or its initial on the brand colour. */
export function SchoolLogo({
  name,
  logo,
  size = 40,
}: {
  name: string;
  logo?: string | null;
  size?: number;
}) {
  const url = mediaUrl(logo);
  if (url)
    return (
      <span className="school-logo" style={{ width: size, height: size }}>
        <img src={url} alt={`${name} logo`} />
      </span>
    );
  return (
    <span className="brand-mark" style={{ width: size, height: size, fontSize: size * 0.42 }} aria-label={`${name} logo`}>
      {name.trim().charAt(0).toUpperCase() || "E"}
    </span>
  );
}
