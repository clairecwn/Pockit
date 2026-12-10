import { useEffect, useRef, useState } from "react";
import { SPEECH_MESSAGES, speechSupported, startListening, type SpeechErrorKind, type SpeechSession } from "../lib/speech";
import { Icon } from "./icons";
import { useApp } from "../lib/app-context";
import { canRecord, startRecording, unlockAudio, type Recording } from "../lib/voice";

interface Props {
  lang: string; // BCP-47, e.g. "en-US" or "ja-JP"
  onText: (text: string) => void;
  compact?: boolean; // round mic button, for inside a search field
  autoStart?: boolean;
  label?: string;
}

/** Mic button. Explains when speech is blocked, and never blocks typing. */
export function VoiceInput({ lang, onText, compact, autoStart, label = "Speak" }: Props) {
  const { api } = useApp();
  const server = canRecord();
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SpeechErrorKind | null>(server || speechSupported() ? null : "unsupported");
  const session = useRef<SpeechSession | null>(null);
  const rec = useRef<Recording | null>(null);
  const timer = useRef<number>(0);
  useEffect(() => () => { session.current?.stop(); window.clearTimeout(timer.current); }, []);

  const finish = async () => {
    window.clearTimeout(timer.current);
    setListening(false);
    const r = rec.current; rec.current = null;
    const clip = r ? await r.stop() : null;
    if (!clip) return;
    setBusy(true);
    try {
      const { text } = await api.transcribe(clip.audio, clip.mime, lang);
      if (text.trim()) onText(text.trim()); else setError("no-speech");
    } catch { setError("network"); } finally { setBusy(false); }
  };

  const toggle = async () => {
    if (busy) return;
    if (listening) return server ? void finish() : session.current?.stop();
    setError(null);
    if (!server) {
      setListening(true);
      session.current = startListening(lang, { onText, onError: setError, onEnd: () => setListening(false) });
      return;
    }
    unlockAudio();
    try {
      rec.current = await startRecording(() => void finish());
      setListening(true);
      timer.current = window.setTimeout(() => void finish(), 15000);
    } catch { setError("denied"); }
  };
  useEffect(() => { if (autoStart && (server || speechSupported())) void toggle(); }, []);

  if (error === "unsupported" && compact) return null;
  return (
    <>
      {compact ? (
        <button type="button" className="icon-btn press" style={listening || busy ? { background: "var(--ink)", color: "var(--paper)" } : undefined}
          onClick={toggle} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Speak"}>{Icon.mic}</button>
      ) : (
        <button type="button" className={`btn${listening ? " primary" : ""} press`} onClick={toggle} aria-pressed={listening} disabled={error === "unsupported"}>
          {Icon.mic}{busy ? "…" : listening ? "Listening… tap to stop" : label}
        </button>
      )}
      {error && error !== "unsupported" && <p className="banner warn" role="alert" style={compact ? { position: "absolute", left: 18, right: 18, top: 64 } : undefined}>{SPEECH_MESSAGES[error]}</p>}
    </>
  );
}
