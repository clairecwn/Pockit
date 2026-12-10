import { Icon } from "./icons";

export type TabId = "home" | "deals" | "convert" | "translate";

const TABS: { id: TabId; label: string; icon: keyof typeof Icon }[] = [
  { id: "home", label: "Home", icon: "home" },
  { id: "deals", label: "Deals", icon: "tag" },
  { id: "convert", label: "Convert", icon: "convert" },
  { id: "translate", label: "Translate", icon: "translate" },
];

/** Edge-to-edge bar with labels, as on iOS and Android. Scan sits in the middle, one tap from anywhere. */
export function TabBar({ current, onChange, onScan }: { current: TabId; onChange: (t: TabId) => void; onScan: () => void }) {
  const tab = (t: (typeof TABS)[number]) => (
    <button key={t.id} aria-current={current === t.id ? "page" : undefined} onClick={() => onChange(t.id)}>
      {Icon[t.icon]}<span>{t.label}</span>
    </button>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.slice(0, 2).map(tab)}
      <button className="scan" aria-label="Scan a product" onClick={onScan}><span className="lens">{Icon.camera}</span><span>Scan</span></button>
      {TABS.slice(2).map(tab)}
    </nav>
  );
}
