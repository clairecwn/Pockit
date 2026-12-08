import { useRef, useState } from "react";
import type { IdentifyRequest, ProductGuess } from "@pockit/shared";
import { CameraView } from "../components/CameraView";
import { VoiceInput } from "../components/VoiceInput";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { manualGuess } from "../lib/compare";
import { CompareScreen } from "./CompareScreen";

type Mode = "photo" | "barcode" | "describe";
interface Session {
  guess: ProductGuess;
  notice: string | null;
}

export function ScanScreen() {
  const { api } = useApp();
  const [mode, setMode] = useState<Mode>("photo");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const locked = useRef(false);

  async function identify(req: IdentifyRequest, fallback: ProductGuess | null) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      setSession({ guess: await api.identify(req), notice: null });
    } catch (e) {
      const why = describeError(e);
      if (fallback) setSession({ guess: fallback, notice: `Could not identify automatically (${why}) Check the name below, then enter the price.` });
      else setError(`${why} You can still enter the item by hand.`);
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  if (session) {
    return <CompareScreen initial={session.guess} notice={session.notice} onDone={() => { setSession(null); setText(""); }} />;
  }

  return (
    <>
      <h1>What are you looking at?</h1>
      <div className="seg" role="group" aria-label="Input method">
        {(["photo", "barcode", "describe"] as const).map((m) => (
          <button key={m} aria-pressed={mode === m} onClick={() => { setMode(m); setError(null); }}>
            {m === "photo" ? "Photo" : m === "barcode" ? "Barcode" : "Describe"}
          </button>
        ))}
      </div>

      {busy && <p className="banner" role="status">Identifying... slow signal? You can wait or enter it by hand.</p>}
      {error && <p className="banner warn" role="alert">{error}</p>}

      {mode === "photo" && !busy && (
        <CameraView mode="photo" hint="Fill the frame with the product or its label" onPhoto={(b64) => identify({ imageBase64: b64 }, null)} />
      )}
      {mode === "barcode" && !busy && (
        <CameraView mode="barcode" hint="Line up the barcode inside the box" onBarcode={(code) => identify({ barcode: code }, manualGuess("", code))} />
      )}
      {mode === "describe" && (
        <div className="stack">
          <div className="field">
            <label htmlFor="desc">Brand, product, size or shade</label>
            <textarea id="desc" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Shiseido Anessa sunscreen 60ml" />
          </div>
          <VoiceInput lang="en-US" onText={setText} label="Speak instead" />
          <button className="btn primary block" disabled={!text.trim() || busy} onClick={() => identify({ text: text.trim() }, manualGuess(text))}>
            Find prices
          </button>
        </div>
      )}

      <button className="btn quiet block" onClick={() => setSession({ guess: manualGuess(""), notice: null })}>
        Skip: enter item and price by hand
      </button>
    </>
  );
}
