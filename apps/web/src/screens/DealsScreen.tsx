import { useEffect, useState } from "react";
import type { BestBuy } from "@pockit/shared";
import { ProductPic } from "../components/ui";
import { useApp } from "../lib/app-context";
import { cachedBuys, loadBuys } from "../lib/buys";
import { money } from "../lib/format";
import { tintFor } from "../lib/tint";

const GROUPS: [string, string, string[]][] = [
  ["all", "All", []], ["beauty", "Beauty", ["makeup", "skincare"]],
  ["tech", "Tech", ["electronics"]], ["wear", "Wear", ["shoes", "clothing", "bags"]],
];

/** Cheaper in Japan than in Singapore shops, biggest saving first. One quick request; the last list shows instantly. */
export function DealsScreen({ onOpen }: { onOpen: (b: BestBuy) => void }) {
  const { api, online } = useApp();
  const [buys, setBuys] = useState<BestBuy[]>(cachedBuys);
  const [state, setState] = useState<"loading" | "ok" | "error">(buys.length ? "ok" : "loading");
  const [group, setGroup] = useState("all");

  useEffect(() => {
    let live = true;
    loadBuys(api).then((b) => { if (live) { setBuys(b); setState("ok"); } }).catch(() => live && setState((s) => (s === "loading" ? "error" : s)));
    return () => { live = false; };
  }, [api, online]);

  const cats = GROUPS.find(([g]) => g === group)![2];
  const shown = buys.filter((b) => !cats.length || cats.includes(b.category));

  return (
    <>
      <h1 className="title">Deals</h1>
      <div className="seg" role="tablist">
        {GROUPS.map(([g, label]) => <button key={g} role="tab" aria-selected={group === g} onClick={() => setGroup(g)}>{label}</button>)}
      </div>
      <ul className="grid deals">
        {shown.map((b) => (
          <li key={b.brand + b.name} className="card">
            <button style={{ width: "100%", textAlign: "left" }} onClick={() => { navigator.vibrate?.(5); onOpen(b); }}>
              <span className="ph" style={{ background: tintFor(b.category) }}>{b.imageUrl ? <ProductPic src={b.imageUrl} alt="" /> : <span className="brandname">{b.brand}</span>}<span className="badge num">−{b.savingPct}%</span></span>
              <b>{b.brand} {b.name}</b>
              <span className="px num">{money(b.jpYen, "JPY")}<s>{money(b.sgPrice, "SGD")}</s></span>
            </button>
          </li>
        ))}
        {state === "loading" && [0, 1, 2, 3].map((i) => <li key={i} className="skeleton" style={{ aspectRatio: "1 / 1.25" }} />)}
      </ul>
      {state === "error" && !buys.length && <p className="empty-text">No connection</p>}
      {state === "ok" && !shown.length && <p className="empty-text">Nothing here yet</p>}
    </>
  );
}
