import { Icon } from "./icons";

export type TabId = "home" | "deals" | "convert" | "translate";

const TABS: { id: TabId; label: string; icon: keyof typeof Icon }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "deals", label: "Deals", icon: "tag" },
  { id: "convert", label: "Convert", icon: "convert" },
  { id: "translate", label: "Translate", icon: "translate" },
];

/** Floating pill; icons only, the open tab is lit. Scan sits raised in the middle. */
export function TabBar({ current, onChange, onScan }: { current: TabId; onChange: (t: TabId) => void; onScan: () => void }) {
  const tab = (t: (typeof TABS)[number]) => (
    <button key={t.id} aria-label={t.label} aria-current={current === t.id ? "page" : undefined} onClick={() => { navigator.vibrate?.(5); onChange(t.id); }}>
      {Icon[t.icon]}
    </button>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.slice(0, 2).map(tab)}
      <button className="scan" aria-label="Scan a product" onClick={onScan}>{Icon.camera}</button>
      {TABS.slice(2).map(tab)}
    </nav>
  );
}
