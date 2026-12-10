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


function useScans(version: number) {
  const [scans, setScans] = useState<ScanLog[] | null>(null);
  const reload = () => listScans().then(setScans).catch(() => setScans([]));
  useEffect(() => { void reload(); }, [version]);
  return { scans, reload };
}

/** A check as a photo tile: price underneath, a short mark for which country was cheaper. */
function ScanTile({ s, onOpen, onDelete }: { s: ScanLog; onOpen: (s: ScanLog) => void; onDelete?: (s: ScanLog) => void }) {
  const mark = s.verdict === "buy-in-japan" ? <span className="badge hi">JP</span> : s.verdict === "buy-at-home" ? <span className="badge out">SG</span> : s.verdict === "close" ? <span className="badge out">=</span> : null;
  return (
    <li className="card">
      <button style={{ width: "100%", textAlign: "left" }} onClick={() => onOpen(s)}>
        <span className="ph"><ProductPic src={s.imageUrl} />{mark}</span>
        <b>{nameOf(s)}</b>
        <span className="px num">{s.jpPriceJpy != null ? money(s.jpPriceJpy, "JPY") : "–"}</span>
      </button>
      {onDelete && <button className="x" onClick={() => onDelete(s)} aria-label={`Delete ${nameOf(s)}`}>{Icon.close}</button>}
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
      <div className="hero"><img src="/mascot/wave.webp" alt="" /></div>
      <div className="actions">
        <button className="round" onClick={() => onType(false)} aria-label="Search">{Icon.search}</button>
        <button className="scanbtn" onClick={onScan}>{Icon.camera}Scan</button>
        <button className="round" onClick={() => onType(true)} aria-label="Say it">{Icon.mic}</button>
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
          <ul className="grid">
            {list.slice(0, 8).map((s) => <ScanTile key={s.id} s={s} onOpen={onOpen} onDelete={editing && view === "recent" ? (x) => void remove(x) : undefined} />)}
          </ul>
          {view === "saved" && !list.length && <p className="empty-text">Hearted items land here</p>}
          {view === "recent" && scans.length > 8 && <button className="textlink" onClick={onHistory}>All {scans.length}</button>}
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
          <ul className="grid">{list.map((s) => <ScanTile key={s.id} s={s} onOpen={onOpen} onDelete={(x) => void deleteScan(x.id).then(reload)} />)}</ul>
        </section>
      ))}
      {scans && !scans.length && <p className="empty-text">Nothing yet</p>}
    </>
  );
}
