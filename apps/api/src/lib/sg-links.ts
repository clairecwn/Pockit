import type { Category, StoreLink } from "@pockit/shared";
import { SG_STORES } from "../data/sg-stores";

export function buildSgLinks(query: string, category: Category): StoreLink[] {
  const q = encodeURIComponent(query.trim());
  return SG_STORES.filter((s) => s.categories.includes(category) && (!s.brand || s.brand.test(query))).map((s) => ({
    store: s.name,
    country: "SG" as const,
    url: s.searchUrl.replace("{q}", q),
  }));
}
