export interface Settings {
  homeCurrency: string;
  taxFreeRate: number; // fraction, e.g. 0.1
  apiUrl: string; // empty = use VITE_API_URL
  useLocation: boolean; // off until the user turns it on
}

export const HOME_CURRENCIES = ["SGD", "USD", "EUR", "GBP", "AUD", "NZD", "CAD", "CHF", "HKD", "MYR", "THB", "IDR", "PHP", "INR", "CNY", "TWD", "KRW"] as const;
export const DEST_CURRENCY = "JPY";
export const DEFAULT_SETTINGS: Settings = { homeCurrency: "SGD", taxFreeRate: 0.1, apiUrl: "", useLocation: false };

const KEY = "pockit.settings";

export function loadSettings(storage: Pick<Storage, "getItem"> = localStorage): Settings {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const p = JSON.parse(raw) as Partial<Settings>;
    const rate = typeof p.taxFreeRate === "number" && p.taxFreeRate >= 0 && p.taxFreeRate < 1 ? p.taxFreeRate : DEFAULT_SETTINGS.taxFreeRate;
    return {
      homeCurrency: typeof p.homeCurrency === "string" && p.homeCurrency ? p.homeCurrency : DEFAULT_SETTINGS.homeCurrency,
      taxFreeRate: rate,
      apiUrl: typeof p.apiUrl === "string" ? p.apiUrl : "",
      useLocation: p.useLocation === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(KEY, JSON.stringify(s));
}

export function resolveApiUrl(s: Settings): string {
  return (s.apiUrl || import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
}
