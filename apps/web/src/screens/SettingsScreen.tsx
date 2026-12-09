import { useEffect, useState } from "react";
import { Icon } from "../components/icons";
import { Toggle } from "../components/ui";
import { useApp } from "../lib/app-context";
import { listScans } from "../lib/db";
import { exportScans } from "../lib/export";
import { HOME_CURRENCIES } from "../lib/settings";

export function SettingsScreen({ onClose }: { onClose: () => void }) {
  const { settings, update } = useApp();
  const [pct, setPct] = useState(String(Math.round(settings.taxFreeRate * 1000) / 10));
  const [count, setCount] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState(Boolean(settings.apiUrl));
  useEffect(() => { listScans().then((s) => setCount(s.length)).catch(() => undefined); }, []);

  const onPct = (v: string) => {
    setPct(v);
    const n = Number(v);
    if (v !== "" && Number.isFinite(n) && n >= 0 && n < 100) update({ taxFreeRate: n / 100 });
  };
  const doExport = async () => {
    try { setMsg((await exportScans()) === "shared" ? "Shared" : "Downloaded"); } catch { setMsg("Export failed"); }
  };

  return (
    <>
      <div className="topbar">
        <button className="icon-btn press" onClick={onClose} aria-label="Back">{Icon.back}</button>
        <h1 className="title" style={{ flex: 1 }}>Settings</h1>
      </div>
      <div className="rows" style={{ marginTop: 14 }}>
        <div className="r">
          <label htmlFor="home">Home currency</label>
          <select id="home" className="chip" value={settings.homeCurrency} onChange={(e) => update({ homeCurrency: e.target.value })}>
            {HOME_CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div className="r">
          <label htmlFor="tax">Tax back when tax-free<small>Japan's consumption tax is 10%. Rules change, so check at the till.</small></label>
          <span className="chip" style={{ cursor: "text" }}><input id="tax" inputMode="decimal" value={pct} onChange={(e) => onPct(e.target.value)} style={{ width: 36, border: 0, background: "none", textAlign: "right" }} />%</span>
        </div>
        <div className="r">
          <span>Use my location<small>Finds shops near you. Stays on this phone.</small></span>
          <Toggle on={settings.useLocation} onChange={(v) => update({ useLocation: v })}><span className="sr">Use my location</span></Toggle>
        </div>
        <div className="r">
          <span>Your checks<small>{count} saved on this phone</small></span>
          <button className="chip press" disabled={!count} onClick={doExport}>{msg ?? "Export"}</button>
        </div>
      </div>
      <button className="more" onClick={() => setAdvanced((v) => !v)}>{advanced ? "Hide advanced" : "Advanced"}</button>
      {advanced && (
        <div className="field">
          <label htmlFor="api">Server address</label>
          <input id="api" className="input" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder={import.meta.env.VITE_API_URL || "https://…"} value={settings.apiUrl} onChange={(e) => update({ apiUrl: e.target.value.trim() })} />
        </div>
      )}
    </>
  );
}
