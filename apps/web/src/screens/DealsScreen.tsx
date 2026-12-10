import { useEffect, useState } from "react";
import type { BestBuy } from "@pockit/shared";
import { ProductPic } from "../components/ui";
import { useApp } from "../lib/app-context";
import { cachedBuys, loadBuys } from "../lib/buys";
import { money } from "../lib/format";
import { shortShop } from "../lib/shops";

const GROUPS: [string, string, string[]][] = [
  ["all", "All", []], ["beauty", "Beauty", ["makeup", "skincare"]],
  ["electronics", "Electronics", ["electronics"]], ["fashion", "Fashion", ["shoes", "clothing", "bags"]],
];

/** Products clearly cheaper in Japan than in Singapore shops, biggest saving first. One quick request; the last list shows instantly. */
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
      <h1 className="title">Cheaper in Japan</h1>
      <p className="lede">Checked against Singapore shops you can walk into</p>
      <div className="seg" role="tablist">
        {GROUPS.map(([g, label]) => <button key={g} role="tab" aria-selected={group === g} onClick={() => setGroup(g)}>{label}</button>)}
      </div>
      <ol className="deals">
        {shown.map((b) => (
          <li key={b.brand + b.name}>
            <button onClick={() => onOpen(b)}>
              <span className="pic"><ProductPic src={b.imageUrl} alt="" /></span>
              <span className="t">
                <small>{b.brand}</small>
                <b>{b.name}</b>
                <span className="px num">{money(b.jpYen, "JPY")} here · {money(b.sgPrice, "SGD")} at {shortShop(b.sgShop)}</span>
              </span>
              <span className="save num">{b.savingPct}%<small>less</small></span>
            </button>
          </li>
        ))}
        {state === "loading" && [0, 1, 2, 3].map((i) => <li key={i} className="skeleton" style={{ height: 88, margin: "12px 0" }} />)}
      </ol>
      {state === "error" && !buys.length && <p className="empty-text">Couldn't load deals. Check your connection and open this tab again.</p>}
      {state === "ok" && !shown.length && <p className="empty-text">Nothing in this group is clearly cheaper in Japan right now.</p>}
    </>
  );
}
