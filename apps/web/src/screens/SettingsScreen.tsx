import { useEffect, useState } from "react";
import { Icon } from "../components/icons";
import { Toggle } from "../components/ui";
import { useApp } from "../lib/app-context";
import { listScans } from "../lib/db";
import { exportScans } from "../lib/export";
import { locate } from "../lib/location";
import { HOME_CURRENCIES } from "../lib/settings";

export function SettingsScreen({ onClose }: { onClose: () => void }) {
  const { settings, update } = useApp();
  const [pct, setPct] = useState(String(Math.round(settings.taxFreeRate * 1000) / 10));
  const [count, setCount] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [where, setWhere] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { listScans().then((s) => setCount(s.length)).catch(() => undefined); }, []);

  const onPct = (v: string) => {
    setPct(v);
    const n = Number(v);
    if (v !== "" && Number.isFinite(n) && n >= 0 && n < 100) update({ taxFreeRate: n / 100 });
  };
  // Turning it on asks the phone straight away, so a blocked permission shows up here and not later in a shop.
  const setLocation = (on: boolean) => {
    update({ useLocation: on });
    setWhere(null);
    if (!on) return;
    setWhere({ ok: true, text: "Finding you…" });
    locate()
      .then((p) => setWhere({ ok: true, text: `Near ${p.area}` }))
      .catch((e) => { setWhere({ ok: false, text: e instanceof Error ? e.message : "Location unavailable." }); update({ useLocation: false }); });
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
          <span>Use my location<small style={where && !where.ok ? { color: "var(--wait-ink)" } : undefined}>{where?.text ?? "Finds shops near you. Stays on this phone."}</small></span>
          <Toggle on={settings.useLocation} onChange={setLocation}><span className="sr">Use my location</span></Toggle>
        </div>
        <div className="r">
          <span>History<small>{count} {count === 1 ? "check" : "checks"} on this phone</small></span>
          <button className="chip press" disabled={!count} onClick={doExport}>{msg ?? "Download"}</button>
        </div>
      </div>
    </>
  );
}
