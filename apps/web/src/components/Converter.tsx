import { useApp } from "../lib/app-context";
import { money, parseAmount, shortDate } from "../lib/format";
import { usePersisted } from "../lib/persist";
import { useRate } from "../lib/use-rate";
import { Icon } from "./icons";
import { Keypad } from "./ui";

/** Yen to home currency and back, with the latest daily reference rate. */
export function ConverterScreen() {
  const { settings } = useApp();
  const home = settings.homeCurrency;
  const { result, loading } = useRate();
  const [fromYen, setFromYen] = usePersisted("cv.fromYen", true);
  const [value, setValue] = usePersisted("cv.value", "");
  const amount = parseAmount(value) ?? 0;
  const r = result?.rate.rate;
  const out = r == null ? null : fromYen ? amount * r : amount / r;
  const [from, to] = fromYen ? ["JPY", home] : [home, "JPY"];
  return (
    <div className="convert">
      <h1 className="title">Convert</h1>
      <div className="amount">
        <div className="from num">{money(amount, from)}</div>
        <button className="swap" onClick={() => setFromYen((f) => !f)} aria-label={`Swap, now ${from} to ${to}`}>{Icon.swap}</button>
        <div className="to num">{out == null ? "–" : money(out, to)}</div>
        <p className="meta num">
          {loading ? "Getting today's rate" : result ? <>¥1,000 = {money(1000 * result.rate.rate, home)}<br />Rate of {shortDate(result.rate.asOf)}{result.stale ? " (saved, offline)" : ""}</> : "No rate yet. Connect once to get it"}
        </p>
      </div>
      <Keypad value={value} onChange={setValue} decimals={!fromYen} />
    </div>
  );
}
