import { lazy, Suspense, useCallback, useRef, useState } from "react";
import { ProductProfile, type BestBuy, type IdentifyRequest, type ProductGuess, type ScanLog } from "@pockit/shared";
import { CameraView } from "./components/CameraView";
import { ConverterScreen } from "./components/Converter";
import { TabBar, type TabId } from "./components/TabBar";
import { describeError } from "./lib/api";
import { useApp } from "./lib/app-context";
import { usePersisted } from "./lib/persist";
import { signatureDiff } from "./lib/camera";
import { manualGuess } from "./lib/compare";
import { DealsScreen } from "./screens/DealsScreen";
import { HistoryScreen, HomeScreen } from "./screens/HomeScreen";
import { ResultScreen } from "./screens/ResultScreen";
import { SearchScreen } from "./screens/SearchScreen";
import { SettingsScreen } from "./screens/SettingsScreen";

const TranslateScreen = lazy(() => import("./screens/TranslateScreen").then((m) => ({ default: m.TranslateScreen })));

type Flow =
  | null
  | { step: "camera"; forTag?: true }
  | { step: "result"; guess: ProductGuess; notice: string | null; photoUrl: string | null; existing?: ScanLog; yen?: number };

/** A best buy already has a known product and Japan price, so it opens straight on the comparison. */
const guessFromBuy = (b: BestBuy): ProductGuess => ({
  brand: b.brand, name: b.name, category: b.category, attributes: [], barcode: null, searchQuery: `${b.brand} ${b.name}`,
  searchQueryJa: b.queryJa, confidence: 1, profile: ProductProfile.parse({}), tagPriceYen: null,
});

export function App() {
  const { api, online } = useApp();
  const [tab, setTab] = usePersisted<TabId>("tab", "home");
  const [seen, setSeen] = useState<Set<TabId>>(new Set(["home", tab]));
  // A pull-to-refresh reopens the same product and screen instead of the home page.
  const [flow, setFlowRaw] = usePersisted<Flow>("flow", null);
  const setFlow = (f: Flow) => setFlowRaw(f && f.step === "result" && f.photoUrl && f.photoUrl.length > 400_000 ? { ...f, photoUrl: null } : f);
  const [search, setSearch] = usePersisted<null | { voice: boolean }>("search", null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = usePersisted<null | "settings" | "history">("page", null);
  const [version, setVersion] = useState(0); // bumps when a check closes so lists reload
  const locked = useRef(false);
  // While the camera is held steady, the guess is already loading; if the photo that follows looks the same, it is used at once.
  const spec = useRef<{ sig: number[]; guess: Promise<ProductGuess> } | null>(null);
  const specCount = useRef(0);
  const speculate = (frame: string, sig: number[]) => {
    if (specCount.current >= 3 || (spec.current && signatureDiff(spec.current.sig, sig) < 0.1)) return;
    specCount.current += 1;
    const guess = api.identify({ images: [frame] });
    spec.current = { sig, guess };
    guess.catch(() => { if (spec.current?.guess === guess) spec.current = null; });
  };

  const go = (t: TabId) => {
    setTab(t);
    setSeen((s) => new Set(s).add(t)); // tabs stay mounted once opened, so nothing is lost when switching
  };

  const identify = useCallback(async (req: IdentifyRequest, fallback: ProductGuess, photoUrl: string | null, pre?: Promise<ProductGuess>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      setFlow({ step: "result", guess: await (pre ?? api.identify(req)).catch(() => api.identify(req)), notice: null, photoUrl });
    } catch (e) {
      setFlow({ step: "result", guess: fallback, notice: `Couldn't identify it (${describeError(e)}). Tap the name to fix it.`, photoUrl });
    } finally {
      setBusy(false);
      setSearch(null);
      locked.current = false;
    }
  }, [api]);

  const close = () => { setFlow(null); setVersion((v) => v + 1); };
  const open = (s: ScanLog) => setFlow({ step: "result", guess: s.userCorrectedGuess ?? s.guess, notice: null, photoUrl: null, existing: s });
  const scan = () => { spec.current = null; specCount.current = 0; setFlow({ step: "camera" }); };

  return (
    <div className="app">
      {!online && <div className="offline" role="status">Offline</div>}
      <main>
        <section className="screen" hidden={tab !== "home"}>
          <HomeScreen version={version} onScan={scan} onType={(voice) => setSearch({ voice })} onOpen={open}
            onSettings={() => setPage("settings")} onHistory={() => setPage("history")} />
        </section>
        {seen.has("deals") && (
          <section className="screen" hidden={tab !== "deals"}>
            <DealsScreen onOpen={(b) => setFlow({ step: "result", guess: guessFromBuy(b), notice: null, photoUrl: b.imageUrl, yen: b.jpYen })} />
          </section>
        )}
        {seen.has("convert") && <section className="screen" hidden={tab !== "convert"}><ConverterScreen /></section>}
        {seen.has("translate") && (
          <section className="screen" hidden={tab !== "translate"}>
            <Suspense fallback={null}><TranslateScreen /></Suspense>
          </section>
        )}
      </main>
      <TabBar current={tab} onChange={go} onScan={scan} />

      {page === "settings" && <div className="screen overlay"><SettingsScreen onClose={() => setPage(null)} /></div>}
      {page === "history" && <div className="screen overlay"><HistoryScreen version={version} onOpen={open} onClose={() => setPage(null)} /></div>}

      {search && (
        <SearchScreen voice={search.voice} busy={busy} onClose={() => setSearch(null)}
          onSearch={(t) => void identify({ text: t }, manualGuess(t), null)}
          onManual={() => { setSearch(null); setFlow({ step: "result", guess: manualGuess(""), notice: null, photoUrl: null }); }} />
      )}
      {flow?.step === "camera" && (
        <CameraView busy={busy} status={busy ? "Reading your photos" : null} onClose={() => setFlow(null)} onType={() => { setFlow(null); setSearch({ voice: false }); }}
          onBarcode={(code, frame) => { navigator.vibrate?.(10); void identify({ barcode: code, images: frame ? [frame] : undefined }, manualGuess("", code), null); }}
          onSpeculate={speculate}
          onDone={(shots, sig) => {
            const hit = shots.length === 1 && sig && spec.current && signatureDiff(spec.current.sig, sig) < 0.12 ? spec.current.guess : undefined;
            void identify({ images: shots }, manualGuess(""), `data:image/jpeg;base64,${shots[0]}`, hit);
          }}
        />
      )}
      {flow?.step === "result" && (
        <ResultScreen key={flow.existing?.id ?? flow.guess.name} initial={flow.guess} notice={flow.notice} photoUrl={flow.photoUrl} existing={flow.existing} yen={flow.yen} onClose={close} />
      )}
    </div>
  );
}
