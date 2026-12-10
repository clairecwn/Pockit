import { useEffect, useRef, useState } from "react";
import { CameraError, captureJpeg, imageFileToJpeg, openCamera, parkCamera } from "../lib/camera";
import { Icon } from "./icons";

const MAX_SHOTS = 4;

interface Props {
  /** Called with every photo taken (front, back, price tag), as JPEG base64. */
  onDone?: (jpegBase64: string[]) => void;
  /** Single-shot mode (the translator): each photo is handed over at once. */
  onPhoto?: (jpegBase64: string, blob: Promise<Blob>) => void;
  /** Barcodes are read from the live picture; the frame at that moment comes along so a shelf tag in view is read too. */
  onBarcode?: (code: string, frame: string | null) => void;
  onClose: () => void;
  onType?: () => void;
  status?: string | null; // only while something is happening
  busy?: boolean;
}

/**
 * Full-screen camera. Barcodes are read on their own; the shutter collects up to four photos of one product.
 * The stream is shared between visits, so reopening is instant and the phone does not ask for permission again.
 */
export function CameraView({ onDone, onPhoto, onBarcode, onClose, onType, status, busy }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<CameraError | null>(null);
  const [shown, setShown] = useState(false); // hidden until frames arrive at their final size
  const [attempt, setAttempt] = useState(0);
  const [shots, setShots] = useState<string[]>([]);
  const onBarcodeRef = useRef(onBarcode);
  onBarcodeRef.current = onBarcode;
  const wantsBarcode = Boolean(onBarcode);

  useEffect(() => {
    let stopScan: (() => void) | undefined;
    let cancelled = false;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const v = videoRef.current!;
    setError(null);
    // Reveal once the picture has stopped changing size: phones often send a first frame in another shape.
    const onResize = () => { clearTimeout(settle); settle = setTimeout(() => !cancelled && setShown(true), 120); };
    v.addEventListener("resize", onResize);
    v.addEventListener("loadeddata", onResize);
    openCamera()
      .then(async (s) => {
        if (cancelled) return;
        v.srcObject = s;
        await v.play().catch(() => undefined);
        if (v.videoWidth) onResize();
        if (!wantsBarcode) return;
        const { createBarcodeScanner } = await import("../lib/barcode");
        if (!cancelled) stopScan = createBarcodeScanner().start(v, (c) => {
          const frame = v.videoWidth ? captureJpeg(v).base64 : null;
          onBarcodeRef.current?.(c, frame);
        });
      })
      .catch((e) => !cancelled && setError(e instanceof CameraError ? e : new CameraError("failed", "The camera could not start.")));
    return () => {
      cancelled = true;
      clearTimeout(settle);
      v.removeEventListener("resize", onResize);
      v.removeEventListener("loadeddata", onResize);
      stopScan?.();
      v.srcObject = null;
      parkCamera();
    };
  }, [attempt, wantsBarcode]);

  const add = (b64: string) => setShots((s) => (s.length < MAX_SHOTS ? [...s, b64] : s));
  const shoot = () => {
    const v = videoRef.current;
    if (!v?.videoWidth || busy || shots.length >= MAX_SHOTS) return;
    navigator.vibrate?.(10);
    const shot = captureJpeg(v);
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
  const hint = busy ? status : !onPhoto && shots.length === 1 ? "Add the price tag if it's not in view" : status;

  return (
    <div className="cam" role="region" aria-label="Camera">
      <video ref={videoRef} playsInline muted autoPlay aria-hidden className={shown ? "on" : undefined} />
      {error && (
        <div className="blocked">
          <strong>{error.kind === "denied" ? "Camera is blocked" : "Camera unavailable"}</strong>
          <p>{error.message}</p>
          {error.kind !== "unsupported" && <button className="btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
          {onType && <button className="btn primary" onClick={onType}>Type it instead</button>}
        </div>
      )}
      <div className="bar">
        <button className="round" onClick={onClose} aria-label="Close camera">{Icon.close}</button>
        {shots.length > 0 && !busy && (
          <button className="done" onClick={() => onDone?.(shots)}>Done</button>
        )}
      </div>
      {hint && <p className="hint" role="status">{hint}</p>}
      {!error && (
        <div className="controls">
          <div className="tray">
            {shots.length === 0
              ? <button className="round" onClick={() => fileRef.current?.click()} aria-label="Choose photos">{Icon.gallery}</button>
              : shots.map((b, i) => (
                <button key={i} className="shot" onClick={() => setShots((s) => s.filter((_, j) => j !== i))} aria-label={`Remove photo ${i + 1}`}>
                  <img src={`data:image/jpeg;base64,${b}`} alt="" />
                </button>
              ))}
          </div>
          <button className="shutter" disabled={!shown || busy} onClick={shoot} aria-label="Take photo"><i /></button>
          <div className="tray end">
            {onType && shots.length === 0 && <button className="round" onClick={onType} aria-label="Type or say it">{Icon.type}</button>}
          </div>
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e.target.files)} />
    </div>
  );
}
