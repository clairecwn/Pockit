export type SpeechErrorKind = "unsupported" | "denied" | "no-speech" | "network" | "failed";

export interface SpeechSession {
  stop(): void;
}

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type Ctor = new () => RecognitionLike;

function ctor(): Ctor | undefined {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const speechSupported = (): boolean => typeof window !== "undefined" && !!ctor();

export function mapSpeechError(code: string): SpeechErrorKind {
  if (code === "not-allowed" || code === "service-not-allowed") return "denied";
  if (code === "no-speech" || code === "aborted") return "no-speech";
  if (code === "network") return "network";
  return "failed";
}

export const SPEECH_MESSAGES: Record<SpeechErrorKind, string> = {
  unsupported: "Voice input is not available here. Use the keyboard's microphone key to dictate instead.",
  denied: "Microphone or speech recognition is blocked. Allow it in iOS Settings (Safari > Microphone, Privacy > Speech Recognition), or dictate with the keyboard's microphone key.",
  "no-speech": "Did not catch that. Try again.",
  network: "Speech recognition needs a connection. Type it instead.",
  failed: "Voice input failed. Type it instead.",
};

/** Starts one-shot recognition. Calls onText with interim and final transcripts. */
export function startListening(lang: string, cb: { onText(text: string, final: boolean): void; onError(kind: SpeechErrorKind): void; onEnd(): void }): SpeechSession {
  const C = ctor();
  if (!C) {
    cb.onError("unsupported");
    cb.onEnd();
    return { stop() {} };
  }
  const rec = new C();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (e) => {
    const last = e.results[e.results.length - 1];
    cb.onText(last[0].transcript, last.isFinal);
  };
  rec.onerror = (e) => cb.onError(mapSpeechError(e.error));
  rec.onend = cb.onEnd;
  try {
    rec.start();
  } catch {
    cb.onError("failed");
    cb.onEnd();
  }
  return { stop: () => rec.stop() };
}
