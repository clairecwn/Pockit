import { AppError } from "./errors";

export type Fetcher = typeof fetch;

/** Late-bound so tests can stub globalThis.fetch. */
export const defaultFetch: Fetcher = (input, init) => fetch(input, init);

/**
 * fetch with a timeout. Errors carry only the provider name and status, never the URL
 * (URLs may contain API keys).
 */
export async function fetchJson(
  f: Fetcher,
  provider: string,
  url: string,
  init: RequestInit = {},
  timeoutMs = 8000,
  retryDelaysMs: number[] = [400, 1100],
): Promise<unknown> {
  let res: Response;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await f(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (e) {
      if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
        throw new AppError(504, "upstream_timeout", `${provider} timed out`);
      }
      throw new AppError(502, "upstream_unreachable", `${provider} is unreachable`);
    }
    // Serper allows 5 requests a second; one screen can briefly need more, so wait and try again.
    const wait = retryDelaysMs[attempt];
    if (res.status !== 429 || wait === undefined) break;
    await new Promise((r) => setTimeout(r, wait + Math.random() * 300));
  }
  if (res.status === 429) throw new AppError(429, "upstream_rate_limited", `${provider} rate limit reached`);
  if (res.status === 400 && provider === "Serper" && /credits/i.test(await res.clone().text().catch(() => ""))) {
    throw new AppError(503, "search_quota", "Price search credits are used up");
  }
  if (!res.ok) throw new AppError(502, "upstream_error", `${provider} returned HTTP ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new AppError(502, "upstream_invalid", `${provider} returned invalid JSON`);
  }
}
