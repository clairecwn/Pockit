/** Mic recording and spoken playback that work on iPhone Safari, where the built-in speech APIs do not. */

const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
let player: HTMLAudioElement | null = null;

/** Call inside a tap handler: iOS only lets a page play sound it first started from a tap. */
export function unlockAudio(): void {
  if (!player) player = new Audio();
  player.src = SILENCE;
  void player.play().catch(() => undefined);
}

export function playWav(b64: string, onEnd: () => void): void {
  if (!player) player = new Audio();
  const a = player;
  a.onended = a.onerror = () => onEnd();
  a.src = `data:audio/wav;base64,${b64}`;
  a.play().catch(onEnd);
}

export function stopPlaying(): void {
  if (player) { player.pause(); player.onended = null; }
}

export const canRecord = (): boolean => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export interface Recording { stop: () => Promise<{ audio: string; mime: string } | null> }

/** Starts recording the mic. `stop()` resolves with base64 audio, or null if nothing was captured. */
export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.start();
  return {
    stop: () => new Promise((resolve) => {
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!chunks.length) return resolve(null);
        const blob = new Blob(chunks, { type: rec.mimeType || type || "audio/mp4" });
        const buf = new Uint8Array(await blob.arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        resolve({ audio: btoa(bin), mime: blob.type.split(";")[0] || "audio/mp4" });
      };
      if (rec.state === "inactive") { stream.getTracks().forEach((t) => t.stop()); resolve(null); } else rec.stop();
    }),
  };
}
