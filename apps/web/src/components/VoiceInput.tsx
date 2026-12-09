import { useEffect, useRef, useState } from "react";
import { SPEECH_MESSAGES, speechSupported, startListening, type SpeechErrorKind, type SpeechSession } from "../lib/speech";
import { Icon } from "./icons";

interface Props {
  lang: string; // BCP-47, e.g. "en-US" or "ja-JP"
  onText: (text: string) => void;
  compact?: boolean; // round mic button, for inside a search field
  autoStart?: boolean;
  label?: string;
}

/** Mic button. Explains when speech is blocked, and never blocks typing. */
export function VoiceInput({ lang, onText, compact, autoStart, label = "Speak" }: Props) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<SpeechErrorKind | null>(speechSupported() ? null : "unsupported");
  const session = useRef<SpeechSession | null>(null);
  useEffect(() => () => session.current?.stop(), []);

  const toggle = () => {
    if (listening) return session.current?.stop();
    setError(null);
    setListening(true);
    session.current = startListening(lang, { onText, onError: setError, onEnd: () => setListening(false) });
  };
  useEffect(() => { if (autoStart && speechSupported()) toggle(); }, []);

  if (error === "unsupported" && compact) return null;
  return (
    <>
      {compact ? (
        <button type="button" className="icon-btn press" style={listening ? { background: "var(--esp)", color: "var(--card)" } : { boxShadow: "none", background: "var(--card)" }}
          onClick={toggle} aria-pressed={listening} aria-label={listening ? "Stop listening" : "Speak"}>{Icon.mic}</button>
      ) : (
        <button type="button" className={`btn${listening ? " primary" : ""} press`} onClick={toggle} aria-pressed={listening} disabled={error === "unsupported"}>
          {Icon.mic}{listening ? "Listening… tap to stop" : label}
        </button>
      )}
      {error && error !== "unsupported" && <p className="banner warn" role="alert" style={compact ? { position: "absolute", left: 18, right: 18, top: 64 } : undefined}>{SPEECH_MESSAGES[error]}</p>}
    </>
  );
}
