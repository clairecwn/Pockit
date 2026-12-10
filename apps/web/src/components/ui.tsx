import { useEffect, useRef, useState, type ReactNode } from "react";
import { shopLogoUrl, shortShop } from "../lib/shops";
import { Icon } from "./icons";

/** Shop's own icon as it is, no tile around it; the name in type when we don't know the site. Google answers unknown sites with a 16 px globe. */
export function ShopLogo({ shop, website, size = 28 }: { shop: string; website?: string | null; size?: number }) {
  const url = shopLogoUrl(shop, website);
  const [failed, setFailed] = useState(false);
  if (!url || failed) return <span className="logo mono" aria-hidden style={{ width: size, height: size, fontSize: size * 0.5 }}>{shortShop(shop).slice(0, 1).toUpperCase()}</span>;
  return <img className="logo" src={url} alt="" aria-hidden width={size} height={size} loading="lazy" onError={() => setFailed(true)} onLoad={(e) => e.currentTarget.naturalWidth < 32 && setFailed(true)} />;
}

/** Product photo shown whole on white. Tries each source in turn (some shops block embedding), then the mascot. */
export function ProductPic({ src, alt = "" }: { src: string | null | undefined | (string | null | undefined)[]; alt?: string }) {
  const list = (Array.isArray(src) ? src : [src]).filter((x): x is string => !!x);
  const [i, setI] = useState(0);
  const url = list[i];
  if (!url) return <img className="placeholder" src="/mascot/think.webp" alt="" />;
  return <img key={url} className="photo" src={url} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setI((n) => n + 1)} />;
}

/** Bottom sheet: tap the scrim, press Escape or drag the handle down to close. */
export function Sheet({ onClose, children, label }: { onClose: () => void; children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const down = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, t: performance.now(), dy: 0 };
    if (ref.current) ref.current.style.transition = "none";
  };
  const move = (e: React.PointerEvent) => {
    if (!drag.current || !ref.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    ref.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !ref.current) return;
    const velocity = d.dy / Math.max(1, performance.now() - d.t); // px per ms
    if (d.dy > 120 || velocity > 0.6) return onClose();
    ref.current.style.transition = "transform 240ms var(--ease)";
    ref.current.style.transform = "";
  };
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" ref={ref} role="dialog" aria-modal="true" aria-label={label}>
        <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ padding: "4px 0 2px", cursor: "grab", touchAction: "none" }}>
          <div className="grab" />
        </div>
        {children}
      </div>
    </>
  );
}

/** Number keys. Yen has no decimals, so the bottom-left key is 00; other currencies get a decimal point. */
export function Keypad({ value, onChange, decimals }: { value: string; onChange: (v: string) => void; decimals: boolean }) {
  const extra = decimals ? "." : "00";
  const press = (k: string) => {
    if (k === "back") return onChange(value.slice(0, -1));
    if (k === ".") return value.includes(".") ? undefined : onChange((value || "0") + ".");
    if (value.replace(".", "").length >= 8) return;
    if (decimals && /\.\d\d$/.test(value)) return;
    const next = value === "0" ? k : value + k;
    onChange(next.replace(/^0+(?=\d)/, ""));
  };
  return (
    <div className="keys" role="group" aria-label="Number keys">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", extra, "0", "back"].map((k) => (
        <button key={k} onPointerDown={(e) => { e.preventDefault(); press(k); }} aria-label={k === "back" ? "Delete" : k}>
          {k === "back" ? Icon.backspace : k}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button className="toggle" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      {children}<span className="sw" />
    </button>
  );
}
