import type { Comparison } from "../lib/compare";
import { TIER_LABEL, VERDICT_LABEL } from "../lib/compare";
import { money, shortDate } from "../lib/format";
import type { PriceHit } from "@pockit/shared";

interface Props {
  result: Comparison;
  home: string;
  taxFreeRate: number;
  assumeTaxFree: boolean;
  jpYen: number | null;
  rate: { value: number; asOf: string; stale: boolean } | null;
  tier: PriceHit["matchTier"] | null;
}

export function VerdictCard({ result, home, taxFreeRate, assumeTaxFree, jpYen, rate, tier }: Props) {
  const { verdict, savingHome, effectiveJpHome } = result;
  const saving = savingHome == null ? null : Math.abs(savingHome);
  return (
    <section className={`verdict ${verdict}`} aria-live="polite" aria-label="Verdict">
      <div className="headline">{VERDICT_LABEL[verdict]}</div>
      {verdict !== "unknown" && saving != null && (
        <div className="saving num">
          {verdict === "close" ? "Within " : verdict === "buy-in-japan" ? "Save " : "Japan costs "}
          {money(saving, home)}
          {verdict === "buy-at-home" ? " more" : ""}
        </div>
      )}
      {effectiveJpHome != null && jpYen != null && (
        <p className="fine num">
          {money(jpYen, "JPY")} in Japan = {money(effectiveJpHome, home)}
          {assumeTaxFree ? ` after taking off ${Math.round(taxFreeRate * 100)}% tax` : ""}
        </p>
      )}
      {rate && (
        <p className="fine num">
          Rate used: 1 JPY = {rate.value.toFixed(5)} {home}, as of {shortDate(rate.asOf)}
          {rate.stale ? " (last saved rate, you are offline)" : ""}
        </p>
      )}
      {tier && <p className="fine">Japan price from a listing: {TIER_LABEL[tier]}</p>}
      {assumeTaxFree && (
        <p className="fine">Assumes you buy tax-free. Eligibility, minimum spend and refund rules vary by shop and may have changed, so confirm at the till.</p>
      )}
    </section>
  );
}
