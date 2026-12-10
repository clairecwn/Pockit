import type { BestBuy } from "@pockit/shared";
import type { Api } from "./api";

const KEY = "pockit.buys";

/** Last list seen, so Deals and search suggestions show something at once, even offline. */
export function cachedBuys(): BestBuy[] {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "null") as { items: BestBuy[] } | null)?.items ?? [];
  } catch {
    return [];
  }
}

export async function loadBuys(api: Pick<Api, "buys">): Promise<BestBuy[]> {
  const { items } = await api.buys();
  try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), items })); } catch { /* private mode */ }
  return items;
}
