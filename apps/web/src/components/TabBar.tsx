import type { ReactNode } from "react";

export type TabId = "scan" | "convert" | "translate" | "deals" | "settings";

const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, viewBox: "0 0 24 24" } as const;
const TABS: { id: TabId; label: string; icon: ReactNode }[] = [
  { id: "scan", label: "Scan", icon: <svg {...p}><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16" /></svg> },
  { id: "convert", label: "Convert", icon: <svg {...p}><path d="M4 8h13l-3-3M20 16H7l3 3" /></svg> },
  { id: "translate", label: "Translate", icon: <svg {...p}><path d="M4 5h9M8.5 3v2M6 5c0 4 3 7 7 8M11 5c0 3-2 6-6 8M13 20l4-9 4 9M14.5 17h5" /></svg> },
  { id: "deals", label: "Deals", icon: <svg {...p}><path d="M3 12V4h8l10 10-8 8L3 12zM7.5 8.5h.01" /></svg> },
  { id: "settings", label: "Settings", icon: <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></svg> },
];

export function TabBar({ current, onChange }: { current: TabId; onChange: (t: TabId) => void }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <button key={t.id} aria-current={current === t.id ? "page" : undefined} onClick={() => onChange(t.id)}>
          {t.icon}
          {t.label}
        </button>
      ))}
    </nav>
  );
}
