import { useState } from "react";
import { CameraView } from "../components/CameraView";
import { Icon } from "../components/icons";
import { VoiceInput } from "../components/VoiceInput";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { recognizeText } from "../lib/ocr";

export function TranslateScreen() {
  const { api } = useApp();
  const [jaToEn, setJaToEn] = useState(true);
  const [camera, setCamera] = useState(false);
  const [text, setText] = useState("");
  const [out, setOut] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [from, to] = jaToEn ? ["ja", "en"] : ["en", "ja"];

  async function translate(input = text) {
    if (!input.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setOut((await api.translate(input.trim().slice(0, 2000), from, to)).text);
    } catch (e) {
      setError(`${describeError(e)} Try again.`);
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(blob: Promise<Blob>) {
    setCamera(false);
    setBusy(true);
    setError(null);
    setStatus("Reading text…");
    try {
      const read = await recognizeText(await blob, (p) => setStatus(`Reading text ${Math.round(p * 100)}%`));
      setText(read);
      if (!read) setError("No text found. Get closer and hold steady.");
      else await translate(read);
    } catch {
      setError("Couldn't read the photo. The first read needs a connection to download Japanese.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <>
      <div className="topbar">
        <h1 className="title">Translate</h1>
        <button className="chip press" onClick={() => { setJaToEn((v) => !v); setOut(""); }} aria-label="Switch direction">
          {jaToEn ? "日本語" : "English"} <span style={{ width: 16, height: 16, display: "inline-grid" }}>{Icon.arrow}</span> {jaToEn ? "English" : "日本語"}
        </button>
      </div>
      <div className="tiles" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <button className="tile press" onClick={() => setCamera(true)}><span className="ic" style={{ background: "var(--peach)" }}>{Icon.scan}</span>Point at a label</button>
        <div className="tile" style={{ cursor: "default" }}><VoiceInput lang={jaToEn ? "ja-JP" : "en-US"} onText={(t) => { setText(t); void translate(t); }} compact /><span>Say it</span></div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <textarea className="input" lang={from} value={text} onChange={(e) => setText(e.target.value)} placeholder={jaToEn ? "Type or paste Japanese" : "Type English"} aria-label="Text to translate" />
        <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy || !text.trim()} onClick={() => void translate()}>{busy ? status ?? "Translating…" : "Translate"}</button>
      </div>
      {error && <p className="banner warn" role="alert" style={{ marginTop: 12 }}>{error}</p>}
      {out && (
        <div className="card" style={{ marginTop: 12, background: "var(--esp)", color: "var(--card)" }} aria-live="polite">
          <p lang={to} style={{ fontSize: 24, lineHeight: 1.3, fontWeight: 550 }}>{out}</p>
        </div>
      )}
      {camera && <CameraView onClose={() => setCamera(false)} onPhoto={(_b64, blob) => void onPhoto(blob)} status="Fill the frame with the text" />}
    </>
  );
}
