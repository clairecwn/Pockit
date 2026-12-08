export interface CacheStore {
  match(key: string): Promise<Response | undefined>;
  put(key: string, res: Response): Promise<void>;
}

const KEEP_SECONDS = 7 * 24 * 3600; // how long a stale copy stays usable as fallback

/** Cloudflare Cache API wrapper; null where unavailable (tests, plain Node). */
export function defaultStore(): CacheStore | null {
  const c = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!c) return null;
  const url = (k: string) => `https://cache.pockit.internal/${encodeURIComponent(k)}`;
  return {
    match: (k) => c.match(url(k)),
    put: (k, r) => c.put(url(k), r),
  };
}

/**
 * Return a fresh cached value (younger than ttlSeconds) or call load().
 * If load() throws and an older copy exists, serve that instead.
 */
export async function cached<T>(
  store: CacheStore | null,
  key: string,
  ttlSeconds: number,
  load: () => Promise<T>,
  now: () => number = Date.now,
): Promise<T> {
  let stale: T | undefined;
  let hasStale = false;
  if (store) {
    try {
      const hit = await store.match(key);
      if (hit) {
        const { at, value } = (await hit.json()) as { at: number; value: T };
        if (now() - at < ttlSeconds * 1000) return value;
        stale = value;
        hasStale = true;
      }
    } catch {
      // unreadable cache entry: treat as a miss
    }
  }
  try {
    const value = await load();
    if (store) {
      const body = JSON.stringify({ at: now(), value });
      await store
        .put(key, new Response(body, { headers: { "Cache-Control": `max-age=${KEEP_SECONDS}`, "Content-Type": "application/json" } }))
        .catch(() => undefined);
    }
    return value;
  } catch (e) {
    if (hasStale) return stale as T;
    throw e;
  }
}
