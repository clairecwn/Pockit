import { useEffect, useState } from "react";
import type { ScanLog } from "@pockit/shared";
import { Icon } from "../components/icons";
import { ProductPic } from "../components/ui";
import { deleteScan, listScans } from "../lib/db";
import { money, shortDate } from "../lib/format";

const nameOf = (s: ScanLog) => {
  const g = s.userCorrectedGuess ?? s.guess;
  return [g.brand, g.name].filter(Boolean).join(" ") || "Unnamed item";
};

const VERDICT: Record<string, string> = { "buy-in-japan": "Cheaper in Japan", "buy-at-home": "Cheaper in Singapore", close: "About the same" };

function useScans(version: number) {
  const [scans, setScans] = useState<ScanLog[] | null>(null);
  const reload = () => listScans().then(setScans).catch(() => setScans([]));
  useEffect(() => { void reload(); }, [version]);
  return { scans, reload };
}

/** One line per check: photo, name, the verdict in words, the price. Optional delete. */
function ScanRow({ s, onOpen, onDelete }: { s: ScanLog; onOpen: (s: ScanLog) => void; onDelete?: (s: ScanLog) => void }) {
  return (
    <li className="scanrow">
      <button className="main" onClick={() => onOpen(s)}>
        <span className="thumb"><ProductPic src={s.imageUrl} /></span>
        <span className="t">
          <b>{nameOf(s)}</b>
          <small className={s.verdict === "buy-in-japan" ? "yes" : undefined}>{VERDICT[s.verdict] ?? (s.jpPriceJpy == null ? "No price yet" : "Needs a Singapore price")}</small>
        </span>
        <span className="pr num">{s.jpPriceJpy != null ? money(s.jpPriceJpy, "JPY") : ""}</span>
      </button>
      {onDelete && <button className="del" onClick={() => onDelete(s)} aria-label={`Delete ${nameOf(s)}`}>{Icon.trash}</button>}
    </li>
  );
}

interface HomeProps {
  version: number;
  onScan: () => void;
  onType: (voice: boolean) => void;
  onOpen: (s: ScanLog) => void;
  onSettings: () => void;
  onHistory: () => void;
}

export function HomeScreen({ version, onScan, onType, onOpen, onSettings, onHistory }: HomeProps) {
  const { scans, reload } = useScans(version);
  const [view, setView] = useState<"recent" | "saved">("recent");
  const [editing, setEditing] = useState(false);
  const list = (scans ?? []).filter((s) => view === "recent" || s.liked);
  const remove = async (s: ScanLog) => { await deleteScan(s.id).catch(() => undefined); await reload(); };
  return (
    <>
      <header className="head">
        <span className="wordmark">pockit</span>
        <button className="iconbtn" onClick={onSettings} aria-label="Settings">{Icon.gear}</button>
      </header>
      <h1 className="hero-q">Is it cheaper here,<br />or back home?</h1>
      <div className="ask">
        <button className="primary" onClick={onScan}>{Icon.camera}Scan a product</button>
        <button className="q" onClick={() => onType(false)}>{Icon.search}<span>Search by name</span></button>
        <button className="mic" onClick={() => onType(true)} aria-label="Say it">{Icon.mic}</button>
      </div>

      {scans && scans.length > 0 && (
        <section>
          <div className="listhead">
            <div className="seg" role="tablist">
              <button role="tab" aria-selected={view === "recent"} onClick={() => setView("recent")}>Recent</button>
              <button role="tab" aria-selected={view === "saved"} onClick={() => setView("saved")}>Saved</button>
            </div>
            {view === "recent" && <button className="textlink" onClick={() => setEditing((e) => !e)}>{editing ? "Done" : "Edit"}</button>}
          </div>
          <ul className="scanlist">
            {list.slice(0, 12).map((s) => <ScanRow key={s.id} s={s} onOpen={onOpen} onDelete={editing && view === "recent" ? (x) => void remove(x) : undefined} />)}
          </ul>
          {view === "saved" && !list.length && <p className="empty-text">Tap the heart on a result to save it here.</p>}
          {view === "recent" && scans.length > 12 && <button className="textlink" onClick={onHistory}>See all {scans.length}</button>}
        </section>
      )}
    </>
  );
}

export function HistoryScreen({ version, onOpen, onClose }: { version: number; onOpen: (s: ScanLog) => void; onClose: () => void }) {
  const { scans, reload } = useScans(version);
  const days = new Map<string, ScanLog[]>();
  for (const s of scans ?? []) {
    const d = shortDate(s.at);
    days.set(d, [...(days.get(d) ?? []), s]);
  }
  const clear = async () => {
    if (!confirm("Delete every check on this phone?")) return;
    for (const s of scans ?? []) await deleteScan(s.id).catch(() => undefined);
    await reload();
  };
  return (
    <>
      <header className="head">
        <button className="iconbtn" onClick={onClose} aria-label="Back">{Icon.back}</button>
        {!!scans?.length && <button className="textlink danger" onClick={() => void clear()}>Delete all</button>}
      </header>
      <h1 className="title">History</h1>
      {[...days].map(([day, list]) => (
        <section key={day}>
          <h2 className="label">{day}{list[0]?.place ? ` · ${list[0].place.area}` : ""}</h2>
          <ul className="scanlist">{list.map((s) => <ScanRow key={s.id} s={s} onOpen={onOpen} onDelete={(x) => void deleteScan(x.id).then(reload)} />)}</ul>
        </section>
      ))}
      {scans && !scans.length && <p className="empty-text">Your checks will show up here.</p>}
    </>
  );
}
