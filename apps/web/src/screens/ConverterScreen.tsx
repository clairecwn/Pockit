import { useState } from "react";
import { NumberPad } from "../components/NumberPad";
import { useApp } from "../lib/app-context";
import { money, parseAmount, shortDate } from "../lib/format";
import { useRate } from "../lib/use-rate";

export function ConverterScreen() {
  const { settings } = useApp();
  const home = settings.homeCurrency;
  const { result, loading } = useRate();
  const [fromYen, setFromYen] = useState(true);
  const [value, setValue] = useState("");

  const amount = parseAmount(value) ?? 0;
  const r = result?.rate.rate;
  const out = r == null ? null : fromYen ? amount * r : amount / r;
  const [from, to] = fromYen ? ["JPY", home] : [home, "JPY"];

  return (
    <>
      <h1>Convert</h1>
      <div className="card stack" aria-live="polite">
        <div className="display" aria-label={`Amount in ${from}`}>{money(amount, from)}</div>
        <div className="row">
          <button className="btn quiet" onClick={() => { setFromYen((f) => !f); setValue(""); }} aria-label={`Switch direction. Now ${from} to ${to}`}>
            {from} → {to}
          </button>
          <div className="display grow" style={{ color: "var(--accent)" }}>{out == null ? "..." : money(out, to)}</div>
        </div>
        <p className="muted num">
          {loading ? "Fetching rate..." : result
            ? `1 JPY = ${result.rate.rate.toFixed(5)} ${home} · ${shortDate(result.rate.asOf)}${result.stale ? " · last saved rate (offline)" : ""}`
            : "No rate yet. Connect once and it will be saved for offline use."}
        </p>
      </div>
      <NumberPad value={value} onChange={setValue} />
      <button className="btn quiet" onClick={() => setValue("")}>Clear</button>
    </>
  );
}
