/** Soft backdrop colour per product type, so a product photo sits on something that suits it. */
export function tintFor(category: string): string {
  if (category === "makeup") return "var(--tint-makeup)";
  if (category === "skincare") return "var(--tint-skincare)";
  if (category === "electronics") return "var(--tint-tech)";
  if (["shoes", "clothing", "bags"].includes(category)) return "var(--tint-wear)";
  return "var(--tint-other)";
}
