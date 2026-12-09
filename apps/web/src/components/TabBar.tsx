import { Icon } from "./icons";

export type TabId = "home" | "wishlist" | "translate" | "deals";

const TABS: { id: TabId; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "wishlist", label: "Wishlist" },
  { id: "translate", label: "Translate" },
  { id: "deals", label: "Deals" },
];

/** Floating bar; the scan button sits in the middle so a check is one tap from anywhere. */
export function TabBar({ current, onChange, onScan }: { current: TabId; onChange: (t: TabId) => void; onScan: () => void }) {
  const tab = (t: (typeof TABS)[number]) => (
    <button key={t.id} className="press" aria-label={t.label} aria-current={current === t.id ? "page" : undefined} onClick={() => onChange(t.id)}>
      {t.id === "wishlist" ? (current === t.id ? Icon.heartFill : Icon.heart) : Icon[t.id === "deals" ? "tag" : t.id]}
    </button>
  );
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.slice(0, 2).map(tab)}
      <button className="scan press" aria-label="Scan a product" onClick={onScan}>{Icon.scan}</button>
      {TABS.slice(2).map(tab)}
    </nav>
  );
}
