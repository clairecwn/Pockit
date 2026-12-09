import { useEffect, useRef, useState, type ReactNode } from "react";
import { CameraError, captureJpeg, imageFileToJpeg, openCamera, stopStream } from "../lib/camera";
import { Icon } from "./icons";

interface Props {
  onPhoto: (jpegBase64: string, blob: Promise<Blob>) => void;
  onBarcode?: (code: string) => void; // when set, barcodes are read from the same stream, no mode switch
  onClose: () => void;
  onType?: () => void;
  top?: ReactNode; // centre of the top bar, e.g. the rate chip
  status?: ReactNode; // floating chip above the controls
  busy?: boolean;
}

/** Full-screen camera. The picture fills the whole screen; controls float at the edges. */
export function CameraView({ onPhoto, onBarcode, onClose, onType, top, status, busy }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<CameraError | null>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const onBarcodeRef = useRef(onBarcode);
  onBarcodeRef.current = onBarcode;
  const wantsBarcode = Boolean(onBarcode);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopScan: (() => void) | undefined;
    let cancelled = false;
    setError(null);
    setReady(false);
    openCamera()
      .then(async (s) => {
        if (cancelled) return stopStream(s);
        stream = s;
        const v = videoRef.current!;
        v.srcObject = s;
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

  const shoot = () => {
    if (!videoRef.current || busy) return;
    navigator.vibrate?.(10);
    const shot = captureJpeg(videoRef.current);
    onPhoto(shot.base64, shot.blob);
  };
  const pick = async (file: File | undefined) => {
    if (!file) return;
    const shot = await imageFileToJpeg(file);
    onPhoto(shot.base64, shot.blob);
  };

  return (
    <div className="cam" role="region" aria-label="Camera">
      <video ref={videoRef} playsInline muted aria-hidden />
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
      {status && <div className="status glass" role="status">{status}</div>}
      {!error && (
        <div className="controls">
          <button className="round glass" onClick={() => fileRef.current?.click()} aria-label="Choose a photo">{Icon.gallery}</button>
          <button className="shutter" disabled={!ready || busy} onClick={shoot} aria-label="Take photo"><i /></button>
          {onType ? <button className="round glass" onClick={onType} aria-label="Type or say it">{Icon.type}</button> : <span style={{ width: 54 }} />}
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
    </div>
  );
}
