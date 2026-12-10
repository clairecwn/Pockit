import { useEffect, useState } from "react";
import type { BestBuy } from "@pockit/shared";
import { ProductPic } from "../components/ui";
import { useApp } from "../lib/app-context";
import { money } from "../lib/format";
import { shortShop } from "../lib/shops";

const GROUPS: [string, string, string[]][] = [
  ["all", "All", []], ["beauty", "Beauty", ["makeup", "skincare"]],
  ["electronics", "Electronics", ["electronics"]], ["fashion", "Fashion", ["shoes", "clothing", "bags"]],
];

/** Products clearly cheaper in Japan than at Singapore shops, biggest saving first. Each card loads on its own. */
export function DealsScreen({ onOpen }: { onOpen: (b: BestBuy) => void }) {
  const { api, online } = useApp();
  const [buys, setBuys] = useState<BestBuy[]>([]);
  const [pending, setPending] = useState(0);
  const [group, setGroup] = useState("all");

  useEffect(() => {
    let live = true;
    (async () => {
      const { count } = await api.buysCount();
      setPending(count);
      // One at a time: the price search behind each card allows only a few requests a second.
      for (let i = 0; i < count && live; i++) {
        const b = await api.buy(i).catch(() => null);
        if (!live) return;
        setPending((n) => n - 1);
        if (b) setBuys((xs) => [...xs, b].sort((x, y) => y.savingPct - x.savingPct));
      }
    })().catch(() => live && setPending(0));
    return () => { live = false; };
  }, [api, online]);

  const cats = GROUPS.find(([g]) => g === group)![2];
  const shown = buys.filter((b) => !cats.length || cats.includes(b.category));

  return (
    <>
      <div className="topbar"><h1 className="title">Cheaper in Japan</h1></div>
      <div className="chips" style={{ marginTop: 10 }}>
        {GROUPS.map(([g, label]) => <button key={g} className="chip press" aria-pressed={group === g} onClick={() => setGroup(g)}>{label}</button>)}
      </div>
      <div className="buys">
        {shown.map((b) => (
          <button key={b.brand + b.name} className="buy press" onClick={() => onOpen(b)}>
            <span className="pic"><ProductPic src={b.imageUrl} alt="" /></span>
            <span className="save num">−{b.savingPct}%</span>
            <span className="nm"><small>{b.brand}</small>{b.name}</span>
            <span className="px num"><b>{money(b.jpYen, "JPY")}</b> vs {money(b.sgPrice, "SGD")} {shortShop(b.sgShop)}</span>
          </button>
        ))}
        {pending > 0 && [0, 1].map((i) => <div key={i} className="buy skeleton" style={{ height: 250 }} />)}
      </div>
      {pending === 0 && !shown.length && (
        <div className="empty"><img src="/mascot/think.webp" alt="" /><p>Nothing clearly cheaper here right now.</p></div>
      )}
    </>
  );
}
