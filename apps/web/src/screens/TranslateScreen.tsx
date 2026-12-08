import { useState } from "react";
import { CameraView } from "../components/CameraView";
import { VoiceInput } from "../components/VoiceInput";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { recognizeText } from "../lib/ocr";

type Mode = "camera" | "text" | "voice";

export function TranslateScreen() {
  const { api } = useApp();
  const [mode, setMode] = useState<Mode>("camera");
  const [jaToEn, setJaToEn] = useState(true);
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
    setStatus("Translating...");
    try {
      setOut((await api.translate(input.trim().slice(0, 2000), from, to)).text);
    } catch (e) {
      setError(`${describeError(e)} The text is kept, try again.`);
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  async function onPhoto(blob: Promise<Blob>) {
    setMode("text");
    setBusy(true);
    setError(null);
    setStatus("Reading text... first use downloads the Japanese language data.");
    try {
      const read = await recognizeText(await blob, (p) => setStatus(`Reading text... ${Math.round(p * 100)}%`));
      setText(read);
      if (!read) setError("No text found. Try a closer, steadier shot.");
      else await translate(read);
    } catch {
      setError("Could not read the photo. Reading needs a connection the first time to download language data.");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <>
      <h1>Translate</h1>
      <div className="seg" role="group" aria-label="Input method">
        {(["camera", "text", "voice"] as const).map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>
        ))}
      </div>
      <button className="btn quiet" onClick={() => setJaToEn((v) => !v)} aria-label={`Direction ${jaToEn ? "Japanese to English" : "English to Japanese"}. Tap to switch`}>
        {jaToEn ? "Japanese → English" : "English → Japanese"}
      </button>

      {mode === "camera" && !busy && <CameraView mode="photo" hint="Point at the label or sign" onPhoto={(_b64, blob) => void onPhoto(blob)} />}
      {mode === "voice" && <VoiceInput lang={jaToEn ? "ja-JP" : "en-US"} onText={(t) => { setText(t); }} label={`Speak ${jaToEn ? "Japanese" : "English"}`} />}
      {mode !== "camera" && (
        <div className="field">
          <label htmlFor="tin">{jaToEn ? "Japanese text" : "English text"}</label>
          <textarea id="tin" className="input" lang={from} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
      )}
      {mode !== "camera" && <button className="btn primary block" disabled={busy || !text.trim()} onClick={() => void translate()}>Translate</button>}

      {status && <p className="banner" role="status">{status}</p>}
      {error && <p className="banner warn" role="alert">{error}</p>}
      {out && (
        <section className="card stack" aria-label="Translation">
          <h2>{jaToEn ? "English" : "Japanese"}</h2>
          <p lang={to} style={{ fontSize: 22 }}>{out}</p>
        </section>
      )}
    </>
  );
}
