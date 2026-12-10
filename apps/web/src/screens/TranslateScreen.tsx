import { useEffect, useRef, useState } from "react";
import { CameraView } from "../components/CameraView";
import { Icon } from "../components/icons";
import { VoiceInput } from "../components/VoiceInput";
import { playWav, stopPlaying, unlockAudio } from "../lib/voice";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { usePersisted } from "../lib/persist";
import { recognizeText } from "../lib/ocr";

const canSpeak = typeof speechSynthesis !== "undefined";

/** Translates as you type or speak, reads the answer aloud, and reads labels from a photo. */
export function TranslateScreen() {
  const { api } = useApp();
  const [jaToEn, setJaToEn] = usePersisted("tr.jaToEn", false);
  const [camera, setCamera] = useState(false);
  const [text, setText] = usePersisted("tr.text", "");
  const [out, setOut] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [talking, setTalking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [from, to] = jaToEn ? ["ja", "en"] : ["en", "ja"];
  const seq = useRef(0);
  const viaVoice = useRef(false);
  const cache = useRef(new Map<string, string>());

  const speak = (t: string, lang: string) => {
    if (!t) return;
    unlockAudio();
    setTalking(true);
    const done = () => setTalking(false);
    const native = () => {
      if (!canSpeak) return done();
      const synth = speechSynthesis;
      synth.cancel(); synth.resume();
      const u = new SpeechSynthesisUtterance(t);
      u.lang = lang === "ja" ? "ja-JP" : "en-US";
      u.onend = u.onerror = done;
      synth.speak(u);
    };
    api.speak(t, lang).then((r) => playWav(r.wav, done, r.mime)).catch(native);
  };
  const hush = () => { stopPlaying(); if (canSpeak) speechSynthesis.cancel(); setTalking(false); };

  useEffect(() => {
    const input = text.trim();
    if (!input) { setOut(""); setError(null); setStatus(null); return; }
    const key = `${from}|${input}`;
    const hit = cache.current.get(key);
    if (hit) { setOut(hit); return; }
    const n = ++seq.current;
    const t = setTimeout(() => {
      setStatus("…");
      api.translate(input.slice(0, 2000), from, to)
        .then((r) => {
          if (n !== seq.current) return;
          cache.current.set(key, r.text);
          setOut(r.text);
          setError(null);
          if (viaVoice.current) { viaVoice.current = false; speak(r.text, to); }
        })
        .catch((e) => n === seq.current && setError(describeError(e)))
        .finally(() => n === seq.current && setStatus(null));
    }, 250);
    return () => clearTimeout(t);
  }, [text, from, to, api]);

  useEffect(() => () => { if (canSpeak) speechSynthesis.cancel(); }, []);

  async function onPhoto(blob: Promise<Blob>) {
    setCamera(false);
    setError(null);
    setStatus("…");
    try {
      const read = await recognizeText(await blob, (p) => setStatus(`${Math.round(p * 100)}%`));
      if (!read) setError("No text found");
      setText(read);
    } catch {
      setError("Couldn't read the photo");
    } finally {
      setStatus(null);
    }
  }
  const copy = () => { void navigator.clipboard?.writeText(out); setCopied(true); setTimeout(() => setCopied(false), 1200); };
  const swap = () => { setJaToEn((v) => !v); setText(out); setOut(text); };

  return (
    <div className="tr">
      <div className="lang top">{jaToEn ? "日本語" : "English"}</div>
      <div className="src">
        <textarea lang={from} value={text} onChange={(e) => { viaVoice.current = false; setText(e.target.value); }} placeholder="…" aria-label="Text to translate" />
        <div className="acts">
          <button className="round" onClick={() => setCamera(true)} aria-label="Photo of a label">{Icon.camera}</button>
          <VoiceInput lang={jaToEn ? "ja-JP" : "en-US"} onText={(t) => { viaVoice.current = true; setText(t); }} compact />
          {text && <button className="round" onClick={() => setText("")} aria-label="Clear">{Icon.close}</button>}
        </div>
      </div>
      <div className="mid"><button className="swap" onClick={swap} aria-label="Swap languages">{Icon.convert}</button></div>
      <div className="out" aria-live="polite">
        <div className="lang">{jaToEn ? "English" : "日本語"}</div>
        {error ? <p className="answer">{error}</p> : <p lang={to} className={`answer${out ? "" : " empty"}`}>{out || (status ? "…" : "")}</p>}
        <div className="acts">
          <button className={`round${talking ? " on" : ""}`} disabled={!out} onClick={() => (talking ? hush() : speak(out, to))} aria-label={talking ? "Stop" : "Read aloud"}>{talking ? Icon.stop : Icon.speaker}</button>
          <button className={`round${copied ? " on" : ""}`} disabled={!out} onClick={copy} aria-label="Copy">{copied ? Icon.check : Icon.copy}</button>
        </div>
      </div>
      {camera && <CameraView onClose={() => setCamera(false)} onPhoto={(_b64, blob) => void onPhoto(blob)} />}
    </div>
  );
}
