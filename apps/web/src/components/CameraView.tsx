import { useEffect, useRef, useState } from "react";
import { CameraError, captureJpeg, openCamera, stopStream } from "../lib/camera";

interface Props {
  mode: "photo" | "barcode";
  onPhoto?: (jpegBase64: string, blob: Promise<Blob>) => void;
  onBarcode?: (code: string) => void;
  hint?: string;
}

/** Owns the camera stream; stops it on unmount and when the app is backgrounded. */
export function CameraView({ mode, onPhoto, onBarcode, hint }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<CameraError | null>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const onBarcodeRef = useRef(onBarcode);
  onBarcodeRef.current = onBarcode;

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
        if (mode !== "barcode") return;
        const { createBarcodeScanner } = await import("../lib/barcode"); // zxing is large; load it only for barcode mode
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
  }, [mode, attempt]);

  if (error) {
    return (
      <div className="banner warn stack" role="alert">
        <p>{error.message}</p>
        {error.kind !== "unsupported" && <button className="btn quiet" onClick={() => setAttempt((n) => n + 1)}>Try the camera again</button>}
      </div>
    );
  }
  return (
    <div className="stack" style={{ alignItems: "center" }}>
      <div className="camera">
        <video ref={videoRef} playsInline muted aria-label={mode === "barcode" ? "Camera view for barcode scanning" : "Camera view"} />
        {mode === "barcode" && <div className="reticle" />}
        {hint && <div className="hint" aria-hidden>{hint}</div>}
      </div>
      {mode === "photo" && (
        <button
          className="shutter"
          aria-label="Take photo of product"
          disabled={!ready}
          onClick={() => {
            if (!videoRef.current) return;
            const shot = captureJpeg(videoRef.current);
            onPhoto?.(shot.base64, shot.blob);
          }}
        />
      )}
    </div>
  );
}
