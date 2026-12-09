import { useEffect, useState } from "react";
import type { ScanLog } from "@pockit/shared";
import { RateChip } from "../components/Converter";
import { Icon } from "../components/icons";
import { ProductPic } from "../components/ui";
import { useApp } from "../lib/app-context";
import { listScans } from "../lib/db";
import { money, shortDate } from "../lib/format";

const nameOf = (s: ScanLog) => {
  const g = s.userCorrectedGuess ?? s.guess;
  return [g.brand, g.name].filter(Boolean).join(" ");
};

function VerdictPill({ s, home }: { s: ScanLog; home: string }) {
  if (s.verdict === "buy-in-japan") return <span className="pill good">Buy here</span>;
  if (s.verdict === "buy-at-home") return <span className="pill wait">Buy at home</span>;
  if (s.verdict === "close") return <span className="pill close">Same price</span>;
  return s.jpPriceJpy == null ? <span className="pill soft">No price</span> : <span className="pill soft">{home} price?</span>;
}

function useScans(version: number) {
  const [scans, setScans] = useState<ScanLog[] | null>(null);
  useEffect(() => { listScans().then(setScans).catch(() => setScans([])); }, [version]);
  return scans;
}

export function ProductCard({ s, onOpen }: { s: ScanLog; onOpen: (s: ScanLog) => void }) {
  const { settings } = useApp();
  return (
    <button className="pcard press" onClick={() => onOpen(s)}>
      <span className="pic"><ProductPic src={s.imageUrl} alt="" /><VerdictPill s={s} home={settings.homeCurrency} /></span>
      <b>{nameOf(s)}</b>
      <span className="meta num">
        <span>{s.jpPriceJpy != null ? money(s.jpPriceJpy, "JPY") : "–"}</span>
        <span>{s.homePrice != null ? money(s.homePrice, settings.homeCurrency) : ""}</span>
      </span>
    </button>
  );
}

interface HomeProps {
  version: number;
  onScan: () => void;
  onType: (voice: boolean) => void;
  onOpen: (s: ScanLog) => void;
  onRate: () => void;
  onSettings: () => void;
  onHistory: () => void;
}

export function HomeScreen({ version, onScan, onType, onOpen, onRate, onSettings, onHistory }: HomeProps) {
  const scans = useScans(version);
  return (
    <>
      <div className="topbar">
        <span className="logo">pockit<span>.</span></span>
        <div style={{ display: "flex", gap: 8 }}>
          <RateChip className="chip" onClick={onRate} />
          <button className="icon-btn press" onClick={onSettings} aria-label="Settings">{Icon.gear}</button>
        </div>
      </div>
      <div className="hero">
        <h1>Cheaper here or at home?</h1>
        <img src="/mascot/wave.webp" alt="" />
        <button className="btn primary press" onClick={onScan}>{Icon.scan}Scan a product</button>
      </div>
      <div className="tiles">
        <button className="tile press" onClick={onScan}><span className="ic" style={{ background: "var(--sand)" }}>{Icon.barcode}</span>Barcode</button>
        <button className="tile press" onClick={() => onType(false)}><span className="ic" style={{ background: "var(--peach)" }}>{Icon.search}</span>Search</button>
        <button className="tile press" onClick={() => onType(true)}><span className="ic" style={{ background: "var(--good)" }}>{Icon.mic}</span>Say it</button>
      </div>
      {scans && scans.length > 0 && (
        <>
          <div className="section"><h2>Recent</h2><button onClick={onHistory}>See all</button></div>
          <div className="rail">{scans.slice(0, 8).map((s) => <ProductCard key={s.id} s={s} onOpen={onOpen} />)}</div>
        </>
      )}
    </>
  );
}

export function WishlistScreen({ version, onOpen, onScan }: { version: number; onOpen: (s: ScanLog) => void; onScan: () => void }) {
  const scans = useScans(version);
  const [filter, setFilter] = useState<"all" | "buy-in-japan" | "buy-at-home">("all");
  const liked = (scans ?? []).filter((s) => s.liked);
  const shown = liked.filter((s) => filter === "all" || s.verdict === filter);
  const count = (v: string) => liked.filter((s) => s.verdict === v).length;
  return (
    <>
      <div className="topbar"><h1 className="title">Wishlist</h1></div>
      {liked.length > 0 && (
        <div className="chips" style={{ marginTop: 12 }}>
          <button className="chip press" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All<span className="n">{liked.length}</span></button>
          <button className="chip press" aria-pressed={filter === "buy-in-japan"} onClick={() => setFilter("buy-in-japan")}>Buy here<span className="n">{count("buy-in-japan")}</span></button>
          <button className="chip press" aria-pressed={filter === "buy-at-home"} onClick={() => setFilter("buy-at-home")}>Buy at home<span className="n">{count("buy-at-home")}</span></button>
        </div>
      )}
      {scans && !liked.length && (
        <div className="empty" style={{ marginTop: 40 }}>
          <img src="/mascot/think.webp" alt="" />
          <strong>Nothing hearted yet</strong>
          <p>Tap the heart on any result to keep it here.</p>
          <button className="btn primary" style={{ marginTop: 10 }} onClick={onScan}>{Icon.scan}Scan a product</button>
        </div>
      )}
      <div className="grid2" style={{ marginTop: 14 }}>{shown.map((s) => <ProductCard key={s.id} s={s} onOpen={onOpen} />)}</div>
    </>
  );
}

export function HistoryScreen({ version, onOpen, onClose }: { version: number; onOpen: (s: ScanLog) => void; onClose: () => void }) {
  const { settings } = useApp();
  const scans = useScans(version) ?? [];
  // Group by day, newest first.
  const days = new Map<string, ScanLog[]>();
  for (const s of scans) {
    const d = shortDate(s.at);
    days.set(d, [...(days.get(d) ?? []), s]);
  }
  return (
    <>
      <div className="topbar">
        <button className="icon-btn press" onClick={onClose} aria-label="Back">{Icon.back}</button>
        <h1 className="title" style={{ flex: 1 }}>History</h1>
      </div>
      {[...days].map(([day, list]) => (
        <div key={day}>
          <div className="section"><h2 style={{ fontSize: 15, color: "var(--ink-2)" }}>{day}{list[0]?.place ? ` · ${list[0].place.area}` : ""}</h2></div>
          <div className="card" style={{ padding: "4px 12px" }}>
            {list.map((s) => (
              <button key={s.id} className="hrow" onClick={() => onOpen(s)}>
                <span className="thumb"><ProductPic src={s.imageUrl} /></span>
                <span className="t"><b>{nameOf(s)}</b><small className="num">{[s.jpPriceJpy != null ? money(s.jpPriceJpy, "JPY") : null, s.store].filter(Boolean).join(" · ") || "No price"}</small></span>
                <VerdictPill s={s} home={settings.homeCurrency} />
              </button>
            ))}
          </div>
        </div>
      ))}
      {!scans.length && <div className="empty"><img src="/mascot/think.webp" alt="" /><p>Your checks will show up here.</p></div>}
    </>
  );
}
