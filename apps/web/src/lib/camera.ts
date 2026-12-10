export type CameraErrorKind = "denied" | "unsupported" | "no-camera" | "failed";

export class CameraError extends Error {
  constructor(readonly kind: CameraErrorKind, message: string) {
    super(message);
  }
}

// One stream for the whole visit. Reopening the camera reuses it, so the phone does not ask again
// and the picture appears at once. It is let go after a minute unused, or when the app is hidden.
let live: MediaStream | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
const IDLE_MS = 60_000;

function alive(s: MediaStream | null): s is MediaStream {
  return !!s && s.getVideoTracks().some((t) => t.readyState === "live");
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (document.hidden) releaseCamera(); });
}

export async function openCamera(): Promise<MediaStream> {
  clearTimeout(idle);
  if (alive(live)) return live;
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("unsupported", "This browser cannot open the camera.");
  try {
    // Portrait-shaped request, so the first frame already has the screen's shape and nothing resizes.
    live = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1080 }, height: { ideal: 1920 } }, audio: false });
    return live;
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") throw new CameraError("denied", "Camera access is blocked. On iPhone: Settings > Safari > Camera > Allow. Or type the product instead.");
    if (name === "NotFoundError" || name === "OverconstrainedError") throw new CameraError("no-camera", "No camera found on this device.");
    throw new CameraError("failed", "The camera could not start.");
  }
}

/** The camera screen closed: keep the stream for a minute in case it opens again. */
export function parkCamera(): void {
  clearTimeout(idle);
  idle = setTimeout(releaseCamera, IDLE_MS);
}

export function releaseCamera(): void {
  clearTimeout(idle);
  stopStream(live);
  live = null;
}

export function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((t) => t.stop());
}

function drawScaled(source: CanvasImageSource, w: number, h: number, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  c.getContext("2d")!.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

/** Grab the current frame as a JPEG scaled to fit the API's ~1MB limit. */
export function captureJpeg(video: HTMLVideoElement, maxSide = 800, quality = 0.65): { base64: string; blob: Promise<Blob> } {
  const c = drawScaled(video, video.videoWidth, video.videoHeight, maxSide);
  const base64 = c.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
  const blob = new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("capture failed"))), "image/jpeg", 0.85));
  return { base64, blob };
}

/** A photo picked from the library, scaled the same way as a camera frame. */
export async function imageFileToJpeg(file: File, maxSide = 800, quality = 0.65): Promise<{ base64: string; blob: Promise<Blob> }> {
  const bmp = await createImageBitmap(file);
  const c = drawScaled(bmp, bmp.width, bmp.height, maxSide);
  bmp.close();
  const base64 = c.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
  const blob = new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("capture failed"))), "image/jpeg", 0.85));
  return { base64, blob };
}
