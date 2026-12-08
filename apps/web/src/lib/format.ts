export function money(amount: number, currency: string): string {
  const digits = currency === "JPY" || currency === "KRW" || currency === "IDR" ? 0 : 2;
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);
  } catch {
    return `${amount.toFixed(digits)} ${currency}`;
  }
}

/** Parse a user-typed number; accepts comma thousands separators and full-width digits. */
export function parseAmount(s: string): number | null {
  const norm = s.replace(/[０-９．]/g, (c) => (c === "．" ? "." : String(c.charCodeAt(0) - 0xff10))).replace(/[,\s]/g, "");
  if (!norm) return null;
  const n = Number(norm);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
