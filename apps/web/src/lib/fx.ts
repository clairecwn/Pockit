import type { FxRate } from "@pockit/shared";
import type { Api } from "./api";
import { cacheFx, getCachedFx } from "./db";

export interface RateResult {
  rate: FxRate;
  stale: boolean; // true when served from the offline cache
}

/** Live rate when reachable (and cached for next time); otherwise the last cached one; otherwise null. */
export async function getRate(api: Pick<Api, "fx">, from: string, to: string): Promise<RateResult | null> {
  if (from === to) return { rate: { from, to, rate: 1, asOf: new Date().toISOString().slice(0, 10) }, stale: false };
  try {
    const rate = await api.fx(from, to);
    await cacheFx(rate).catch(() => undefined);
    return { rate, stale: false };
  } catch {
    const cached = await getCachedFx(from, to).catch(() => undefined);
    return cached ? { rate: cached, stale: true } : null;
  }
}
