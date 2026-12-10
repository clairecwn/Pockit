/** Mic recording and spoken playback that work on iPhone Safari, where the built-in speech APIs do not. */

const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
let player: HTMLAudioElement | null = null;

/** Call inside a tap handler: iOS only lets a page play sound it first started from a tap. */
export function unlockAudio(): void {
  if (!player) player = new Audio();
  player.src = SILENCE;
  void player.play().catch(() => undefined);
}

export function playWav(b64: string, onEnd: () => void, mime = "audio/wav"): void {
  if (!player) player = new Audio();
  const a = player;
  a.onended = a.onerror = () => onEnd();
  a.src = `data:${mime};base64,${b64}`;
  a.play().catch(onEnd);
}

export function stopPlaying(): void {
  if (player) { player.pause(); player.onended = null; }
}

export const canRecord = (): boolean => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export interface Recording { stop: () => Promise<{ audio: string; mime: string } | null> }

/** Starts recording the mic. `stop()` resolves with base64 audio, or null if nothing was captured. */
let parked: MediaStream | null = null;
let parkTimer = 0;
async function micStream(): Promise<MediaStream> {
  window.clearTimeout(parkTimer);
  if (parked?.getAudioTracks().some((t) => t.readyState === "live")) return parked;
  parked = await navigator.mediaDevices.getUserMedia({ audio: true });
  return parked;
}
/** Keep the mic open for a few minutes after use so the phone does not ask for permission on every tap. */
function parkMic(): void {
  window.clearTimeout(parkTimer);
  parkTimer = window.setTimeout(() => { parked?.getTracks().forEach((t) => t.stop()); parked = null; }, 180_000);
}

export async function startRecording(onSilence?: () => void): Promise<Recording> {
  const stream = await micStream();
  const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.start();
  // Stop by itself about 1.2 s after the person stops talking.
  try {
    const ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    let spoke = false, quiet = 0;
    const t0 = Date.now();
    const tick = window.setInterval(() => {
      an.getByteTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      if (peak > 14) { spoke = true; quiet = 0; } else if (spoke) quiet += 100;
      if ((spoke && quiet >= 1200) || Date.now() - t0 > 14000) { window.clearInterval(tick); void ctx.close().catch(() => undefined); onSilence?.(); }
    }, 100);
    rec.addEventListener("stop", () => { window.clearInterval(tick); void ctx.close().catch(() => undefined); });
  } catch { /* no analyser: the person taps to stop */ }
  return {
    stop: () => new Promise((resolve) => {
      rec.onstop = async () => {
        parkMic();
        if (!chunks.length) return resolve(null);
        const blob = new Blob(chunks, { type: rec.mimeType || type || "audio/mp4" });
        const buf = new Uint8Array(await blob.arrayBuffer());
        let bin = "";
        for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        resolve({ audio: btoa(bin), mime: blob.type.split(";")[0] || "audio/mp4" });
      };
      if (rec.state === "inactive") { parkMic(); resolve(null); } else rec.stop();
    }),
  };
}
