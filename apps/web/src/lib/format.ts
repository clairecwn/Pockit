const SYMBOL: Record<string, string> = { JPY: "¥", SGD: "S$", USD: "US$", EUR: "€", GBP: "£", KRW: "₩", AUD: "A$", CNY: "CN¥", HKD: "HK$", MYR: "RM", THB: "฿" };

/** Compact money: ¥1,320 and S$17.43, the same on every phone. */
export function money(amount: number, currency: string): string {
  const digits = currency === "JPY" || currency === "KRW" || currency === "IDR" ? 0 : 2;
  const n = amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const sym = SYMBOL[currency];
  return sym ? `${sym}${n}` : `${currency} ${n}`;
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
