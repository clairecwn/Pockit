import { useEffect, useState } from "react";
import type { Deal } from "@pockit/shared";
import { Icon } from "../components/icons";
import { ShopLogo } from "../components/ui";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { shortDate } from "../lib/format";

const GROUPS: [string, string, string[]][] = [
  ["all", "All", []], ["beauty", "Beauty", ["makeup", "skincare"]], ["fashion", "Fashion", ["shoes", "clothing", "bags"]],
  ["electronics", "Electronics", ["electronics"]], ["food", "Food", ["food"]],
];

export function DealsScreen() {
  const { api, online } = useApp();
  const [country, setCountry] = useState<"JP" | "SG">("JP");
  const [group, setGroup] = useState("all");
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setError(null);
    api.deals().then((d) => live && setDeals(d)).catch((e) => live && setError(describeError(e)));
    return () => { live = false; };
  }, [api, online]);

  const cats = GROUPS.find(([g]) => g === group)![2];
  const shown = (deals ?? []).filter((d) => d.country === country && (!cats.length || d.category === "all" || cats.includes(d.category)));

  return (
    <>
      <div className="topbar">
        <h1 className="title">Deals</h1>
        <div className="chips" style={{ margin: 0, padding: 0 }}>
          <button className="chip press" aria-pressed={country === "JP"} onClick={() => setCountry("JP")}><span className="flag jp" />Japan</button>
          <button className="chip press" aria-pressed={country === "SG"} onClick={() => setCountry("SG")}><span className="flag sg" />Home</button>
        </div>
      </div>
      <div className="chips" style={{ marginTop: 12 }}>
        {GROUPS.map(([g, label]) => <button key={g} className="chip press" aria-pressed={group === g} onClick={() => setGroup(g)}>{label}</button>)}
      </div>
      {error && <p className="banner warn" role="alert" style={{ marginTop: 12 }}>Deals unavailable. {error}</p>}
      {!deals && !error && <div className="ladder" style={{ marginTop: 12 }}>{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 72, borderRadius: 20 }} />)}</div>}
      <div className="ladder" style={{ marginTop: 12 }}>
        {shown.map((d) => (
          <a key={d.id} className="rung press" href={d.url} target="_blank" rel="noopener noreferrer">
            <ShopLogo shop={d.title} />
            <span className="t" style={{ whiteSpace: "normal" }}>
              <b style={{ whiteSpace: "normal" }}>{d.title}</b>
              <small style={{ whiteSpace: "normal" }}>{[d.note, d.validUntil ? `Until ${shortDate(d.validUntil)}` : null].filter(Boolean).join(" · ")}</small>
            </span>
            <span style={{ width: 20, height: 20, color: "var(--ink-2)", flex: "none" }}>{Icon.external}</span>
          </a>
        ))}
      </div>
      {deals && !shown.length && (
        <div className="empty"><img src="/mascot/think.webp" alt="" /><p>No deals here right now.</p>{group !== "all" && <button className="btn" onClick={() => setGroup("all")}>Show all</button>}</div>
      )}
    </>
  );
}
