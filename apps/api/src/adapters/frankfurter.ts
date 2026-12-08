import { z } from "zod";
import type { FxRate } from "@pockit/shared";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";

// v1 is marked deprecated by the service (successor: /v2); this is the v2 single-rate endpoint.
const Reply = z.object({ date: z.string(), base: z.string(), quote: z.string(), rate: z.number() });

export async function fetchRate(from: string, to: string, f: Fetcher = defaultFetch): Promise<FxRate> {
  const r = Reply.parse(await fetchJson(f, "Frankfurter", `https://api.frankfurter.dev/v2/rate/${from}/${to}`));
  return { from: r.base, to: r.quote, rate: r.rate, asOf: r.date };
}
