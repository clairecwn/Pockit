import { useState } from "react";
import { useApp } from "../lib/app-context";
import { money, parseAmount, shortDate } from "../lib/format";
import { useRate } from "../lib/use-rate";
import { Icon } from "./icons";
import { Keypad, Sheet } from "./ui";

/** Always-visible live rate; tapping it opens the converter. */
export function RateChip({ className, onClick }: { className: string; onClick: () => void }) {
  const { settings } = useApp();
  const { result } = useRate();
  return (
    <button className={`${className} press num`} onClick={onClick} aria-label="Open currency converter">
      {result ? `¥100 = ${money(100 * result.rate.rate, settings.homeCurrency)}` : "Rate"}
    </button>
  );
}

export function ConverterSheet({ onClose }: { onClose: () => void }) {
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
    <Sheet label="Currency converter" onClose={onClose}>
      <div className="amount">
        <div className={`big${value ? "" : " empty"}`} style={{ fontSize: 48 }}>{money(amount, from)}</div>
        <button className="icon-btn press" style={{ margin: "8px auto" }} onClick={() => { setFromYen((f) => !f); setValue(""); }} aria-label={`Swap, now ${from} to ${to}`}>{Icon.swap}</button>
        <div className="big num" style={{ fontSize: 40, color: "var(--good-ink)" }}>{out == null ? "–" : money(out, to)}</div>
        <p className="muted num" style={{ fontSize: 13, marginTop: 6 }}>
          {loading ? "Fetching rate…" : result ? `1 JPY = ${result.rate.rate.toFixed(5)} ${home} · ${shortDate(result.rate.asOf)}${result.stale ? " · saved rate" : ""}` : "No rate yet. Connect once to fetch it."}
        </p>
      </div>
      <Keypad value={value} onChange={setValue} decimals={!fromYen} />
    </Sheet>
  );
}
