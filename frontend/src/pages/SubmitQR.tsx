import { FormEvent, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { Homework } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { parseQrToken } from "../components/Media";
import { ErrorNote, Field, PageHead, ROLE_COLOR, Spinner, useLoad } from "../components/ui";
import { SubmitForm, dueLabel } from "./CourseWork";

/** Landing page for a scanned assignment QR code: /#/submit/<token> */
export function SubmitByQR() {
  const { token } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [done, setDone] = useState(false);
  const { data, error, loading, reload } = useLoad(() => api<Homework>(`/api/homework/qr/${token}/`), [token]);

  return (
    <>
      <PageHead
        eyebrow="Submit by QR"
        title={data?.title ?? "Assignment"}
        sub={data ? `${data.course_title} · ${dueLabel(data.due_at).text} · ${data.max_marks} marks` : undefined}
        spine={user ? ROLE_COLOR[user.role] : undefined}
      />
      {error && <ErrorNote message={error.includes("Not found") ? "This QR code is invalid or no longer active." : error} />}
      {loading && !data ? (
        <Spinner />
      ) : data ? (
        user?.role !== "STUDENT" ? (
          <div className="card card-pad">
            <p>Only students can submit. You&apos;re signed in as {user?.role.toLowerCase()}.</p>
            <button className="btn" onClick={() => navigate(`/courses/${data.course}`)}>Open course</button>
          </div>
        ) : done ? (
          <div className="card card-pad" style={{ textAlign: "center" }}>
            <div style={{ fontSize: 44 }}>✓</div>
            <h3>Submitted!</h3>
            <p className="stat-hint">Your teacher will grade it soon. You can resubmit until it is graded.</p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button className="btn" onClick={() => setDone(false)}>Edit submission</button>
              <button className="btn primary" onClick={() => navigate(`/courses/${data.course}?tab=work`)}>Back to course</button>
            </div>
          </div>
        ) : (
          <div className="card card-pad">
            {data.instructions && <p className="notice-body" style={{ marginTop: 0 }}>{data.instructions}</p>}
            <SubmitForm
              assignment={data}
              endpoint={`/api/homework/qr/${token}/`}
              onDone={() => {
                setDone(true);
                reload();
              }}
            />
          </div>
        )
      ) : null}
    </>
  );
}

/** Camera scanner (BarcodeDetector) with a manual-code fallback. */
interface BarcodeDetectorLike {
  detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
  }
}

export function ScanQR() {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState("Starting camera…");
  const [manual, setManual] = useState("");
  const [manualError, setManualError] = useState("");
  const supported = typeof window !== "undefined" && !!window.BarcodeDetector;

  useEffect(() => {
    if (!supported || !navigator.mediaDevices?.getUserMedia) {
      setStatus("Live scanning isn't available in this browser. Use your phone's camera app, or paste the code below.");
      return;
    }
    let stream: MediaStream | null = null;
    let stop = false;
    const detector = new window.BarcodeDetector!({ formats: ["qr_code"] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((s) => {
        stream = s;
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = s;
        v.play().catch(() => undefined);
        setStatus("Point the camera at the assignment QR code.");
        const tick = async () => {
          if (stop) return;
          try {
            const codes = await detector.detect(v);
            for (const c of codes) {
              const token = parseQrToken(c.rawValue);
              if (token) {
                navigate(`/submit/${token}`, { replace: true });
                return;
              }
            }
          } catch {
            /* frame not ready */
          }
          window.setTimeout(tick, 350);
        };
        tick();
      })
      .catch(() => setStatus("Camera permission was denied. Paste the code or link below instead."));
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [supported, navigate]);

  const go = (e: FormEvent) => {
    e.preventDefault();
    const token = parseQrToken(manual);
    if (!token) return setManualError("That doesn't look like a valid assignment code.");
    navigate(`/submit/${token}`);
  };

  return (
    <>
      <PageHead eyebrow="Assignments" title="Scan & submit" sub="Scan the QR code your teacher shows to open the assignment instantly." />
      <div className="grid cols-2" style={{ alignItems: "start" }}>
        <div className="card card-pad">
          {supported && (
            <div className="scan-frame">
              <video ref={videoRef} muted playsInline />
              <i className="scan-line" />
            </div>
          )}
          <p className="stat-hint" style={{ marginTop: 10 }}>{status}</p>
        </div>
        <form className="card card-pad" onSubmit={go}>
          <h3 style={{ fontSize: 16, marginBottom: 12 }}>Enter code manually</h3>
          {manualError && <ErrorNote message={manualError} />}
          <Field label="Assignment link or code">
            <input value={manual} onChange={(e) => { setManual(e.target.value); setManualError(""); }} placeholder="Paste the link under the QR code" />
          </Field>
          <button className="btn primary" disabled={!manual.trim()}>Open assignment</button>
        </form>
      </div>
    </>
  );
}
