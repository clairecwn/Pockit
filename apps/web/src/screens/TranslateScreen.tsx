import { useEffect, useRef, useState } from "react";
import { CameraView } from "../components/CameraView";
import { Icon } from "../components/icons";
import { VoiceInput } from "../components/VoiceInput";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { recognizeText } from "../lib/ocr";

/** Translates as you type (after a short pause), from speech, or from a photo of a label. */
export function TranslateScreen() {
  const { api } = useApp();
  const [jaToEn, setJaToEn] = useState(true);
  const [camera, setCamera] = useState(false);
  const [text, setText] = useState("");
  const [out, setOut] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [from, to] = jaToEn ? ["ja", "en"] : ["en", "ja"];
  const seq = useRef(0);

  useEffect(() => {
    const input = text.trim();
    if (!input) { setOut(""); setError(null); return; }
    const n = ++seq.current;
    const t = setTimeout(() => {
      setStatus("Translating");
      api.translate(input.slice(0, 2000), from, to)
        .then((r) => { if (n === seq.current) { setOut(r.text); setError(null); } })
        .catch((e) => n === seq.current && setError(`${describeError(e)} Keep typing or try again.`))
        .finally(() => n === seq.current && setStatus(null));
    }, 450);
    return () => clearTimeout(t);
  }, [text, from, to, api]);

  async function onPhoto(blob: Promise<Blob>) {
    setCamera(false);
    setError(null);
    setStatus("Reading text");
    try {
      const read = await recognizeText(await blob, (p) => setStatus(`Reading text ${Math.round(p * 100)}%`));
      if (!read) setError("No text found. Get closer and hold steady.");
      setText(read);
    } catch {
      setError("Couldn't read the photo. The first read needs a connection to download Japanese.");
    } finally {
      setStatus(null);
    }
  }

  return (
    <>
      <h1 className="title">Translate</h1>
      <button className="direction" onClick={() => { setJaToEn((v) => !v); setText(out); setOut(text); }} aria-label="Switch direction">
        <span>{jaToEn ? "Japanese" : "English"}</span>{Icon.arrow}<span>{jaToEn ? "English" : "Japanese"}</span>
      </button>
      <textarea className="tinput" lang={from} value={text} onChange={(e) => setText(e.target.value)} placeholder={jaToEn ? "Type or paste Japanese" : "Type English"} aria-label="Text to translate" />
      <div className="tools">
        <button className="tool" onClick={() => setCamera(true)}>{Icon.camera}Photo of a label</button>
        <VoiceInput lang={jaToEn ? "ja-JP" : "en-US"} onText={setText} label="Speak" />
        {text && <button className="tool" onClick={() => setText("")}>{Icon.close}Clear</button>}
      </div>
      <div className="tout" aria-live="polite">
        {status && <p className="progress">{status}</p>}
        {error && <p className="err" role="alert">{error}</p>}
        {out && <p lang={to} className="answer">{out}</p>}
      </div>
      {camera && <CameraView onClose={() => setCamera(false)} onPhoto={(_b64, blob) => void onPhoto(blob)} status="Fill the frame with the text" />}
    </>
  );
}
