export type CameraErrorKind = "denied" | "unsupported" | "no-camera" | "failed";

export class CameraError extends Error {
  constructor(readonly kind: CameraErrorKind, message: string) {
    super(message);
  }
}

export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraError("unsupported", "This browser cannot open the camera.");
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    if (name === "NotAllowedError" || name === "SecurityError") throw new CameraError("denied", "Camera access is blocked. Allow it in Settings > Safari > Camera, or use the text and voice options.");
    if (name === "NotFoundError" || name === "OverconstrainedError") throw new CameraError("no-camera", "No camera found on this device.");
    throw new CameraError("failed", "The camera could not start.");
  }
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
export function captureJpeg(video: HTMLVideoElement, maxSide = 1024, quality = 0.7): { base64: string; blob: Promise<Blob> } {
  const c = drawScaled(video, video.videoWidth, video.videoHeight, maxSide);
  const base64 = c.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
  const blob = new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("capture failed"))), "image/jpeg", 0.85));
  return { base64, blob };
}

/** A photo picked from the library, scaled the same way as a camera frame. */
export async function imageFileToJpeg(file: File, maxSide = 1024, quality = 0.7): Promise<{ base64: string; blob: Promise<Blob> }> {
  const bmp = await createImageBitmap(file);
  const c = drawScaled(bmp, bmp.width, bmp.height, maxSide);
  bmp.close();
  const base64 = c.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
  const blob = new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("capture failed"))), "image/jpeg", 0.85));
  return { base64, blob };
}
