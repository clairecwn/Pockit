import { z } from "zod";
import { BestBuy, ENDPOINTS, FxRate, NearbyShop, Outlet, PriceHit, ProductGuess, ProductImage, SimilarItem, StoreLink, SpeakResponse, TranscribeResponse, TranslateResponse, type IdentifyRequest, type SimilarRequest } from "@pockit/shared";

export class ApiError extends Error {
  constructor(readonly kind: "offline" | "timeout" | "http" | "bad-response", message: string, readonly status?: number) {
    super(message);
  }
}

export interface ApiOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export function createApi({ baseUrl, fetchImpl, timeoutMs = 12000 }: ApiOptions) {
  async function request<T>(path: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>, init?: RequestInit, query?: Record<string, string | undefined>): Promise<T> {
    const doFetch = fetchImpl ?? fetch;
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query ?? {})) if (v) qs.set(k, v);
    const url = `${baseUrl}${path}${qs.size ? `?${qs}` : ""}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await doFetch(url, { ...init, signal: ctrl.signal });
    } catch (e) {
      if (ctrl.signal.aborted) throw new ApiError("timeout", "The server took too long to answer.");
      throw new ApiError("offline", e instanceof Error ? e.message : "Network unavailable.");
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      const detail = await res.json().then((b: { error?: { message?: string } }) => b?.error?.message, () => undefined);
      throw new ApiError("http", detail ? `${detail} (${res.status})` : `Server returned ${res.status}.`, res.status);
    }
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new ApiError("bad-response", "Server sent something unreadable.");
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new ApiError("bad-response", "Server response did not match the expected shape.");
    return parsed.data;
  }

  const postJson = (body: unknown): RequestInit => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  return {
    identify: (req: IdentifyRequest) => request(ENDPOINTS.identify, ProductGuess, postJson(req)),
    jpPrices: (q: { query: string; queryJa?: string | null; brand?: string | null }) =>
      request(ENDPOINTS.jpPrices, z.array(PriceHit), undefined, { q: q.query, qJa: q.queryJa ?? undefined, brand: q.brand ?? undefined }),
    sgPrices: (q: { query: string; brand?: string | null; category?: string; store?: string }) =>
      request(ENDPOINTS.sgPrices, z.array(PriceHit), undefined, { q: q.query, brand: q.brand ?? undefined, category: q.category, store: q.store || undefined }),
    similar: (req: SimilarRequest) => request(ENDPOINTS.similar, z.array(SimilarItem), postJson(req)),
    sgLinks: (q: { query: string; category?: string }) => request(ENDPOINTS.sgLinks, z.array(StoreLink), undefined, { q: q.query, category: q.category }),
    fx: (from: string, to: string) => request(ENDPOINTS.fx, FxRate, undefined, { from, to }),
    transcribe: (audio: string, mime: string, lang: string) => request(ENDPOINTS.transcribe, TranscribeResponse, postJson({ audio, mime, lang })),
    speak: (text: string, lang: string) => request(ENDPOINTS.speak, SpeakResponse, postJson({ text, lang })),
    translate: (text: string, from: string, to: string) => request(ENDPOINTS.translate, TranslateResponse, postJson({ text, from, to })),
    productImage: (q: string) => request(ENDPOINTS.productImage, ProductImage, undefined, { q }),
    outlets: (q: { shop: string; country: "sg" | "jp"; lat?: number; lng?: number }) =>
      request(ENDPOINTS.outlets, z.array(Outlet), undefined, { shop: q.shop, country: q.country, lat: q.lat?.toString(), lng: q.lng?.toString() }),
    buys: () => request(ENDPOINTS.buys, z.object({ count: z.number().int(), items: z.array(BestBuy) })),
    buy: (i: number) => request(`${ENDPOINTS.buys}/${i}`, BestBuy.nullable()),
    nearby: (q: { lat: number; lng: number; category?: string; brand?: string | null }) =>
      request(ENDPOINTS.nearby, z.array(NearbyShop), undefined, { lat: String(q.lat), lng: String(q.lng), category: q.category, brand: q.brand ?? undefined }),
  };
}

export type Api = ReturnType<typeof createApi>;

export function describeError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.kind === "offline") return "No connection.";
    if (e.kind === "timeout") return "Slow signal: the server did not answer in time.";
    return e.message;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}
