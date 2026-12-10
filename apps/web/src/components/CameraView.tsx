import { useEffect, useRef, useState, type ReactNode } from "react";
import { CameraError, captureJpeg, imageFileToJpeg, openCamera, stopStream } from "../lib/camera";
import { Icon } from "./icons";

const MAX_SHOTS = 4;

interface Props {
  /** Called with every photo taken (front, back, price tag), as JPEG base64. */
  onDone?: (jpegBase64: string[]) => void;
  /** Single-shot mode (the translator): each photo is handed over at once. */
  onPhoto?: (jpegBase64: string, blob: Promise<Blob>) => void;
  onBarcode?: (code: string) => void; // when set, barcodes are read from the same stream, no mode switch
  onClose: () => void;
  onType?: () => void;
  top?: ReactNode; // centre of the top bar, e.g. the rate chip
  status?: ReactNode; // floating chip above the controls
  busy?: boolean;
}

/**
 * Full-screen camera. Barcodes are read from the live picture on their own; the shutter collects up to four
 * photos of one product, sent together with the check button.
 */
export function CameraView({ onDone, onPhoto, onBarcode, onClose, onType, top, status, busy }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<CameraError | null>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState(false); // hidden until a real frame arrives, so it never jumps size
  const [shots, setShots] = useState<string[]>([]);
  const onBarcodeRef = useRef(onBarcode);
  onBarcodeRef.current = onBarcode;
  const wantsBarcode = Boolean(onBarcode);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopScan: (() => void) | undefined;
    let cancelled = false;
    setError(null);
    setReady(false);
    setShown(false);
    openCamera()
      .then(async (s) => {
        if (cancelled) return stopStream(s);
        stream = s;
        const v = videoRef.current!;
        v.srcObject = s;
        const reveal = () => !cancelled && setShown(true);
        const rvfc = (v as { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback;
        if (rvfc) rvfc.call(v, () => setTimeout(reveal, 80));
        else v.addEventListener("playing", () => setTimeout(reveal, 150), { once: true });
        await v.play().catch(() => undefined);
        setReady(true);
        if (!wantsBarcode) return;
        const { createBarcodeScanner } = await import("../lib/barcode"); // loaded after the first frame so the camera opens fast
        if (!cancelled) stopScan = createBarcodeScanner().start(v, (c) => onBarcodeRef.current?.(c));
      })
      .catch((e) => !cancelled && setError(e instanceof CameraError ? e : new CameraError("failed", "The camera could not start.")));
    const onHide = () => document.hidden && stopStream(stream);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onHide);
      stopScan?.();
      stopStream(stream);
    };
  }, [attempt, wantsBarcode]);

  const add = (b64: string) => setShots((s) => (s.length < MAX_SHOTS ? [...s, b64] : s));
  const shoot = () => {
    if (!videoRef.current || busy || shots.length >= MAX_SHOTS) return;
    navigator.vibrate?.(10);
    const shot = captureJpeg(videoRef.current);
    if (onPhoto) onPhoto(shot.base64, shot.blob);
    else add(shot.base64);
  };
  const pick = async (files: FileList | null) => {
    for (const file of [...(files ?? [])].slice(0, MAX_SHOTS - shots.length)) {
      const shot = await imageFileToJpeg(file);
      if (onPhoto) return onPhoto(shot.base64, shot.blob);
      add(shot.base64);
    }
  };
  const hint = busy ? status : shots.length === 0 ? status : shots.length < MAX_SHOTS ? "Add the back or the price tag, or tap ✓" : "Tap ✓ to compare";

  return (
    <div className="cam" role="region" aria-label="Camera">
      <video ref={videoRef} playsInline muted autoPlay aria-hidden className={shown ? "on" : undefined} />
      {error && (
        <div className="blocked">
          <img src="/mascot/think.webp" alt="" />
          <strong>{error.kind === "denied" ? "Camera is blocked" : "Camera unavailable"}</strong>
          <p className="muted">{error.message}</p>
          {error.kind !== "unsupported" && <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
          {onType && <button className="btn primary" onClick={onType}>Type it instead</button>}
        </div>
      )}
      {!error && <div className="brackets" aria-hidden><i /><i /><i /><i /></div>}
      <div className="bar">
        <button className="round glass" onClick={onClose} aria-label="Close camera">{Icon.close}</button>
        {top}
        <span style={{ width: 46 }} />
      </div>
      {hint && <div className="status glass" role="status">{hint}</div>}
      {shots.length > 0 && (
        <div className="tray" aria-label={`${shots.length} photos`}>
          {shots.map((b, i) => (
            <button key={i} className="shot" onClick={() => setShots((s) => s.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`}>
              <img src={`data:image/jpeg;base64,${b}`} alt="" />
            </button>
          ))}
        </div>
      )}
      {!error && (
        <div className="controls">
          <button className="round glass" onClick={() => fileRef.current?.click()} aria-label="Choose a photo">{Icon.gallery}</button>
          <button className="shutter" disabled={!ready || busy} onClick={shoot} aria-label="Take photo"><i /></button>
          {shots.length > 0
            ? <button className="round go" onClick={() => onDone?.(shots)} disabled={busy} aria-label={`Compare with ${shots.length} photos`}>{Icon.check}</button>
            : onType ? <button className="round glass" onClick={onType} aria-label="Type or say it">{Icon.type}</button> : <span style={{ width: 54 }} />}
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e.target.files)} />
    </div>
  );
}
