import { useEffect, useState } from "react";
import type { ScanLog } from "@pockit/shared";
import { useApp } from "../lib/app-context";
import { listScans } from "../lib/db";
import { exportScans } from "../lib/export";
import { VERDICT_LABEL } from "../lib/compare";
import { shortDate } from "../lib/format";
import { DEST_CURRENCY, HOME_CURRENCIES } from "../lib/settings";

export function SettingsScreen() {
  const { settings, update } = useApp();
  const [pct, setPct] = useState(String(Math.round(settings.taxFreeRate * 1000) / 10));
  const [scans, setScans] = useState<ScanLog[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { listScans().then(setScans).catch(() => undefined); }, []);

  const onPct = (v: string) => {
    setPct(v);
    const n = Number(v);
    if (v !== "" && Number.isFinite(n) && n >= 0 && n < 100) update({ taxFreeRate: n / 100 });
  };
  const doExport = async () => {
    try {
      setMsg((await exportScans()) === "shared" ? "Shared." : "Downloaded.");
    } catch {
      setMsg("Export failed.");
    }
  };

  return (
    <>
      <h1>Settings</h1>
      <section className="card stack">
        <div className="field">
          <label htmlFor="home">Home currency</label>
          <select id="home" className="input" value={settings.homeCurrency} onChange={(e) => update({ homeCurrency: e.target.value })}>
            {HOME_CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <span className="label">Destination currency</span>
          <p>{DEST_CURRENCY} (Japan)</p>
        </div>
        <div className="field">
          <label htmlFor="tax">Tax-free discount assumed (%)</label>
          <input id="tax" className="input" inputMode="decimal" value={pct} onChange={(e) => onPct(e.target.value)} />
          <p className="muted">Japan's consumption tax is 10% on most goods. Tourist tax-free rules, minimum spend and how refunds work have changed before and may change again. Pockit only estimates, so confirm in the shop.</p>
        </div>
        <label className="switch">
          <input type="checkbox" checked={settings.useLocation} onChange={(e) => update({ useLocation: e.target.checked })} />
          <span>Use my location</span>
        </label>
        <p className="muted">Finds shops near you and remembers which area you saw a price in. Saved on this phone only, rounded to about 100 m.</p>
        <div className="field">
          <label htmlFor="api">API URL</label>
          <input id="api" className="input" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder={import.meta.env.VITE_API_URL || "https://..."} value={settings.apiUrl} onChange={(e) => update({ apiUrl: e.target.value.trim() })} />
          <p className="muted">Leave empty to use the build default.</p>
        </div>
      </section>

      <section className="card stack">
        <h2>History on this phone ({scans.length})</h2>
        <button className="btn primary" disabled={!scans.length} onClick={doExport}>Export JSON</button>
        <p className="muted" role="status">{msg}</p>
        <ul className="list">
          {scans.slice(0, 15).map((s) => (
            <li key={s.id} className="card" style={{ padding: 12 }}>
              <strong>{(s.userCorrectedGuess ?? s.guess).name}</strong>
              <p className="muted">{VERDICT_LABEL[s.verdict]} · {shortDate(s.at)}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
