import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { ProductProfile, type BestBuy, type IdentifyRequest, type ProductGuess, type ScanLog } from "@pockit/shared";
import { CameraView } from "./components/CameraView";
import { ConverterSheet, RateChip } from "./components/Converter";
import { Icon } from "./components/icons";
import { TabBar, type TabId } from "./components/TabBar";
import { Sheet } from "./components/ui";
import { VoiceInput } from "./components/VoiceInput";
import { describeError } from "./lib/api";
import { useApp } from "./lib/app-context";
import { manualGuess } from "./lib/compare";
import { DealsScreen } from "./screens/DealsScreen";
import { HistoryScreen, HomeScreen, WishlistScreen } from "./screens/HomeScreen";
import { ResultScreen } from "./screens/ResultScreen";
import { SettingsScreen } from "./screens/SettingsScreen";

const TranslateScreen = lazy(() => import("./screens/TranslateScreen").then((m) => ({ default: m.TranslateScreen })));

type Flow =
  | null
  | { step: "camera" }
  | { step: "result"; guess: ProductGuess; notice: string | null; photoUrl: string | null; existing?: ScanLog; yen?: number };

/** A best buy already has a known product and Japan price, so it opens straight on the comparison. */
const guessFromBuy = (b: BestBuy): ProductGuess => ({
  brand: b.brand, name: b.name, category: b.category, attributes: [], barcode: null, searchQuery: `${b.brand} ${b.name}`,
  searchQueryJa: b.queryJa, confidence: 1, profile: ProductProfile.parse({}), tagPriceYen: null,
});

export function App() {
  const { api, online } = useApp();
  const [tab, setTab] = useState<TabId>("home");
  const [seen, setSeen] = useState<Set<TabId>>(new Set(["home"]));
  const [flow, setFlow] = useState<Flow>(null);
  const [typing, setTyping] = useState<null | { voice: boolean }>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [camStatus, setCamStatus] = useState<string | null>(null);
  const [converter, setConverter] = useState(false);
  const [page, setPage] = useState<null | "settings" | "history">(null);
  const [version, setVersion] = useState(0); // bumps when a check closes so lists reload
  const locked = useRef(false);

  const go = (t: TabId) => {
    setTab(t);
    setSeen((s) => new Set(s).add(t)); // tabs stay mounted once opened, so nothing is lost when switching
  };

  const identify = useCallback(async (req: IdentifyRequest, fallback: ProductGuess, photoUrl: string | null) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setCamStatus(req.images && req.images.length > 1 ? `Reading ${req.images.length} photos…` : "Reading the product…");
    try {
      setFlow({ step: "result", guess: await api.identify(req), notice: null, photoUrl });
    } catch (e) {
      setFlow({ step: "result", guess: fallback, notice: `Couldn't identify it (${describeError(e)}). Tap the name to fix it.`, photoUrl });
    } finally {
      setBusy(false);
      setCamStatus(null);
      setTyping(null);
      locked.current = false;
    }
  }, [api]);

  const close = () => { setFlow(null); setVersion((v) => v + 1); };
  const open = (s: ScanLog) => setFlow({ step: "result", guess: s.userCorrectedGuess ?? s.guess, notice: null, photoUrl: null, existing: s });

  return (
    <div className="app">
      {!online && <div className="offline" role="status">Offline</div>}
      <main>
        <section className="screen" hidden={tab !== "home"}>
          <HomeScreen version={version} onScan={() => setFlow({ step: "camera" })} onType={(voice) => setTyping({ voice })} onOpen={open}
            onRate={() => setConverter(true)} onSettings={() => setPage("settings")} onHistory={() => setPage("history")} />
        </section>
        {seen.has("wishlist") && <section className="screen" hidden={tab !== "wishlist"}><WishlistScreen version={version} onOpen={open} onScan={() => setFlow({ step: "camera" })} /></section>}
        {seen.has("translate") && (
          <section className="screen" hidden={tab !== "translate"}>
            <Suspense fallback={null}><TranslateScreen /></Suspense>
          </section>
        )}
        {seen.has("deals") && (
          <section className="screen" hidden={tab !== "deals"}>
            <DealsScreen onOpen={(b) => setFlow({ step: "result", guess: guessFromBuy(b), notice: null, photoUrl: b.imageUrl, yen: b.jpYen })} />
          </section>
        )}
      </main>
      <TabBar current={tab} onChange={go} onScan={() => setFlow({ step: "camera" })} />

      {page === "settings" && <div className="screen" style={{ zIndex: 34, background: "var(--cream)" }}><SettingsScreen onClose={() => setPage(null)} /></div>}
      {page === "history" && <div className="screen" style={{ zIndex: 34, background: "var(--cream)" }}><HistoryScreen version={version} onOpen={open} onClose={() => setPage(null)} /></div>}

      {flow?.step === "camera" && (
        <CameraView busy={busy} onClose={() => setFlow(null)} onType={() => setTyping({ voice: false })}
          top={<RateChip className="rate glass" onClick={() => setConverter(true)} />}
          status={camStatus ?? "Snap the product. Barcodes scan by themselves."}
          onBarcode={(code) => { navigator.vibrate?.(10); void identify({ barcode: code }, manualGuess("", code), null); }}
          onDone={(shots) => void identify({ images: shots }, manualGuess(""), `data:image/jpeg;base64,${shots[0]}`)}
        />
      )}
      {flow?.step === "result" && (
        <ResultScreen key={flow.existing?.id ?? flow.guess.name} initial={flow.guess} notice={flow.notice} photoUrl={flow.photoUrl} existing={flow.existing} yen={flow.yen} onClose={close} />
      )}

      {typing && (
        <Sheet label="Type or say the product" onClose={() => setTyping(null)}>
          <h3>What are you looking at?</h3>
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void identify({ text: text.trim() }, manualGuess(text), null); }}>
            <div className="searchbox">
              <span style={{ width: 22, height: 22, display: "inline-grid", color: "var(--ink-2)" }}>{Icon.search}</span>
              <input className="input" autoFocus={!typing.voice} enterKeyHint="search" placeholder="Brand, product, shade" value={text} onChange={(e) => setText(e.target.value)} aria-label="Product" />
              <VoiceInput lang="en-US" onText={setText} compact autoStart={typing.voice} />
            </div>
            <button className="btn primary block" style={{ marginTop: 14 }} disabled={!text.trim() || busy}>{busy ? "Looking it up…" : "Compare prices"}</button>
          </form>
          <button className="more" onClick={() => { setTyping(null); setFlow({ step: "result", guess: manualGuess(""), notice: null, photoUrl: null }); }}>Just compare two prices</button>
        </Sheet>
      )}
      {converter && <ConverterSheet onClose={() => setConverter(false)} />}
    </div>
  );
}
