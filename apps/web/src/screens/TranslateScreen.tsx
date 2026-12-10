import { useEffect, useRef, useState } from "react";
import { CameraView } from "../components/CameraView";
import { Icon } from "../components/icons";
import { VoiceInput } from "../components/VoiceInput";
import { playWav, stopPlaying, unlockAudio } from "../lib/voice";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { recognizeText } from "../lib/ocr";

const canSpeak = typeof speechSynthesis !== "undefined";

/** Translates as you type or speak, reads the answer aloud, and reads labels from a photo. */
export function TranslateScreen() {
  const { api } = useApp();
  const [jaToEn, setJaToEn] = useState(true);
  const [camera, setCamera] = useState(false);
  const [text, setText] = useState("");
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
    const tag = lang === "ja" ? "ja-JP" : "en-US";
    const done = () => setTalking(false);
    const server = () => api.speak(t, lang).then((r) => playWav(r.wav, done)).catch(done);
    setTalking(true);
    if (!canSpeak) return void server();
    // iPhone: speak straight from the tap, no cancel() first, and fall back to the server voice if nothing starts.
    const synth = speechSynthesis;
    if (synth.speaking || synth.pending) synth.cancel();
    synth.resume();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = tag;
    const voice = synth.getVoices().find((v) => v.lang.replace("_", "-").toLowerCase() === tag.toLowerCase()) ?? synth.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    if (voice) u.voice = voice;
    let started = false;
    u.onstart = () => { started = true; };
    u.onend = done;
    u.onerror = () => { if (!started) void server(); else done(); };
    synth.speak(u);
    window.setTimeout(() => { if (!started && !synth.speaking) { synth.cancel(); void server(); } }, 1500);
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
      <div className="dir">
        <span>{jaToEn ? "日本語" : "English"}</span>
        <button className="swap" onClick={swap} aria-label="Swap languages">{Icon.convert}</button>
        <span>{jaToEn ? "English" : "日本語"}</span>
      </div>
      <div className="src">
        <textarea lang={from} value={text} onChange={(e) => { viaVoice.current = false; setText(e.target.value); }} placeholder="…" aria-label="Text to translate" />
        <div className="acts">
          <button className="round" onClick={() => setCamera(true)} aria-label="Photo of a label">{Icon.camera}</button>
          <VoiceInput lang={jaToEn ? "ja-JP" : "en-US"} onText={(t) => { viaVoice.current = true; setText(t); }} compact />
          {text && <button className="round" onClick={() => setText("")} aria-label="Clear">{Icon.close}</button>}
        </div>
      </div>
      <div className="out" aria-live="polite">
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
