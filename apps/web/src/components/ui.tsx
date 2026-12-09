import { useEffect, useRef, useState, type ReactNode } from "react";
import { shopLogoUrl, shortShop } from "../lib/shops";
import { Icon } from "./icons";

/** Shop's real logo when we know its site, otherwise its initial. */
export function ShopLogo({ shop }: { shop: string }) {
  const url = shopLogoUrl(shop);
  const [failed, setFailed] = useState(false);
  return (
    <span className="logo-dot" aria-hidden>
      {url && !failed ? <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} /> : shortShop(shop).slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Product photo from a listing; falls back to the thinking mascot. */
export function ProductPic({ src, alt = "" }: { src: string | null | undefined; alt?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <img src="/mascot/think.webp" alt="" style={{ width: "62%", height: "auto", objectFit: "contain", background: "transparent" }} />;
  return <img className="photo" src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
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
