import { useEffect, useRef, useState } from "react";
import { SPEECH_MESSAGES, speechSupported, startListening, type SpeechErrorKind, type SpeechSession } from "../lib/speech";

interface Props {
  lang: string; // BCP-47, e.g. "en-US" or "ja-JP"
  onText: (text: string) => void;
  label?: string;
}

/** Mic button. Shows a clear message when iOS/the user blocks speech, and never blocks typing. */
export function VoiceInput({ lang, onText, label = "Speak" }: Props) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<SpeechErrorKind | null>(speechSupported() ? null : "unsupported");
  const session = useRef<SpeechSession | null>(null);
  useEffect(() => () => session.current?.stop(), []);

  const toggle = () => {
    if (listening) return session.current?.stop();
    setError(null);
    setListening(true);
    session.current = startListening(lang, {
      onText: (t) => onText(t),
      onError: setError,
      onEnd: () => setListening(false),
    });
  };

  return (
    <div className="stack">
      <button className={`btn ${listening ? "primary" : "quiet"}`} onClick={toggle} aria-pressed={listening} disabled={error === "unsupported"}>
        {listening ? "Listening... tap to stop" : label}
      </button>
      {error && <p className="banner warn" role="alert">{SPEECH_MESSAGES[error]}</p>}
    </div>
  );
}
