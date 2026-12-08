import { useEffect, useState } from "react";
import { Category, type Deal } from "@pockit/shared";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { shortDate } from "../lib/format";

type Country = "all" | "SG" | "JP";

export function DealsScreen() {
  const { api, online } = useApp();
  const [country, setCountry] = useState<Country>("all");
  const [category, setCategory] = useState("all");
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    setDeals(null);
    setError(null);
    api.deals()
      .then((d) => live && setDeals(d))
      .catch((e) => live && setError(describeError(e)));
    return () => { live = false; };
  }, [api, online]);

  // Filtering is client-side (the API returns the full list); "all"-category deals match every category.
  const shown = (deals ?? []).filter((d) => (country === "all" || d.country === country) && (category === "all" || d.category === "all" || d.category === category));

  return (
    <>
      <h1>Deals</h1>
      <div className="seg" role="group" aria-label="Country">
        {([["all", "All"], ["SG", "Singapore"], ["JP", "Japan"]] as const).map(([v, l]) => (
          <button key={v} aria-pressed={country === v} onClick={() => setCountry(v)}>{l}</button>
        ))}
      </div>
      <div className="field">
        <label htmlFor="dcat">Category</label>
        <select id="dcat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All categories</option>
          {Category.options.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {error && <p className="banner warn" role="alert">Deals unavailable: {error}</p>}
      {!deals && !error && <p className="muted" role="status">Loading deals...</p>}
      {deals && !shown.length && <p className="muted">No deals match these filters.</p>}
      <ul className="list">
        {shown.map((d) => (
          <li key={d.id}>
            <a href={d.url} target="_blank" rel="noopener noreferrer">
              <strong>{d.title}</strong>
              <span className="muted">
                {d.country === "SG" ? "Singapore" : "Japan"} · {d.category}{d.validUntil ? ` · until ${shortDate(d.validUntil)}` : ""}
              </span>
              {d.note && <span className="muted">{d.note}</span>}
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
