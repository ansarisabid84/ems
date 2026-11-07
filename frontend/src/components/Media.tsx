import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";

/** Turn a YouTube / Vimeo page URL into an embeddable URL (or null if it's a direct file). */
export function embedUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}?rel=0`;
    if (host.endsWith("youtube.com")) {
      const id = u.searchParams.get("v") ?? (u.pathname.startsWith("/embed/") ? u.pathname.split("/")[2] : "");
      if (id) return `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
    }
    if (host === "vimeo.com") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      if (id) return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    /* fall through */
  }
  return null;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export function VideoPlayer({
  url,
  title,
  onEnded,
}: {
  url: string;
  title: string;
  onEnded?: () => void;
}) {
  const embed = embedUrl(url);
  const ref = useRef<HTMLVideoElement>(null);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (ref.current) ref.current.playbackRate = speed;
  }, [speed, url]);

  if (embed)
    return (
      <div className="video-frame">
        <iframe
          src={embed}
          title={title}
          allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    );
  return (
    <div>
      <div className="video-frame">
        <video ref={ref} src={url} controls controlsList="nodownload" onEnded={onEnded} />
      </div>
      <div className="speed-row">
        <span className="stat-label">Speed</span>
        {SPEEDS.map((s) => (
          <button key={s} className={`btn sm${speed === s ? " primary" : ""}`} onClick={() => setSpeed(s)}>
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}

export function FileViewer({ url, title }: { url: string; title: string }) {
  const path = url.split("?")[0].toLowerCase();
  if (/\.(png|jpe?g|gif|webp|svg)$/.test(path))
    return <img className="file-img" src={url} alt={title} />;
  if (/\.(mp4|webm|ogg)$/.test(path)) return <VideoPlayer url={url} title={title} />;
  if (/\.(mp3|wav|m4a)$/.test(path)) return <audio src={url} controls style={{ width: "100%" }} />;
  if (/\.pdf$/.test(path))
    return (
      <div className="file-frame">
        <iframe src={url} title={title} />
      </div>
    );
  return (
    <div className="card card-pad" style={{ textAlign: "center" }}>
      <div style={{ fontSize: 36 }}>▣</div>
      <p style={{ color: "var(--ink-soft)" }}>This file type can&apos;t be previewed here.</p>
      <a className="btn primary" href={url} target="_blank" rel="noreferrer">
        ⇩ Download {title}
      </a>
    </div>
  );
}

export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current)
      QRCode.toCanvas(ref.current, value, {
        width: size,
        margin: 1,
        color: { dark: "#141833", light: "#ffffff" },
        errorCorrectionLevel: "M",
      }).catch(() => undefined);
  }, [value, size]);
  return <canvas ref={ref} className="qr-canvas" aria-label="QR code" />;
}

/** The link a QR code opens: the app's own hash route, so it works on web and in the APK. */
export function qrLink(token: string): string {
  return `${window.location.origin}${window.location.pathname}#/submit/${token}`;
}

/** Pull a token out of whatever a scanner returns (full link or bare token). */
export function parseQrToken(raw: string): string | null {
  const m = /#\/submit\/([A-Za-z0-9]+)/.exec(raw) ?? /^([A-Za-z0-9]{16,40})$/.exec(raw.trim());
  return m ? m[1] : null;
}
