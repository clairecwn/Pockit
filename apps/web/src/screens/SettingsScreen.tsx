import { useEffect, useState } from "react";
import { Icon } from "../components/icons";
import { Toggle } from "../components/ui";
import { useApp } from "../lib/app-context";
import { deleteScan, listScans } from "../lib/db";
import { locate } from "../lib/location";
import { HOME_CURRENCIES } from "../lib/settings";

export function SettingsScreen({ onClose }: { onClose: () => void }) {
  const { settings, update } = useApp();
  const [pct, setPct] = useState(String(Math.round(settings.taxFreeRate * 1000) / 10));
  const [count, setCount] = useState(0);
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
  const clearAll = async () => {
    if (!confirm("Delete every check on this phone?")) return;
    for (const x of await listScans()) await deleteScan(x.id).catch(() => undefined);
    setCount(0);
  };

  const chosen = Math.round(settings.taxFreeRate * 100);
  return (
    <div className="settings">
      <header className="head"><button className="iconbtn" onClick={onClose} aria-label="Back">{Icon.back}</button></header>
      <h1 className="title">Settings</h1>

      <section className="sgroup">
        <h2>Home currency</h2>
        <div className="chips">
          {HOME_CURRENCIES.map((c) => (
            <button key={c} className={`chip${settings.homeCurrency === c ? " on" : ""}`} onClick={() => update({ homeCurrency: c })} aria-pressed={settings.homeCurrency === c}>{c}</button>
          ))}
        </div>
      </section>

      <section className="sgroup">
        <h2>Tax back</h2>
        <div className="chips">
          {[0, 8, 10].map((n) => (
            <button key={n} className={`chip wide${chosen === n ? " on" : ""}`} onClick={() => { setPct(String(n)); update({ taxFreeRate: n / 100 }); }} aria-pressed={chosen === n}>{n}%</button>
          ))}
          <span className="chip wide custom"><input inputMode="decimal" aria-label="Custom tax back percent" placeholder="Other" value={[0, 8, 10].includes(chosen) ? "" : pct} onChange={(e) => onPct(e.target.value)} />%</span>
        </div>
      </section>

      <section className="sgroup">
        <div className="srow">
          <div>
            <h2>Location</h2>
            <p style={where && !where.ok ? { color: "var(--red)" } : undefined}>{where?.text ?? (settings.useLocation ? "On" : "Off")}</p>
          </div>
          <Toggle on={settings.useLocation} onChange={setLocation}><span className="sr">Use my location</span></Toggle>
        </div>
      </section>

      <section className="sgroup">
        <div className="srow">
          <div>
            <h2>History</h2>
            <p>{count} {count === 1 ? "check" : "checks"}</p>
          </div>
          <button className="chip wide danger" disabled={!count} onClick={() => void clearAll()}>Delete all</button>
        </div>
      </section>
    </div>
  );
}
