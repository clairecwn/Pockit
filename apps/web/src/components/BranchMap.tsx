import { useEffect, useMemo, useRef, useState } from "react";
import { money } from "../lib/format";
import { Icon } from "./icons";
import { metresBetween, ShopMap, walkMin } from "./ShopMap";
import { ShopLogo } from "./ui";

export interface Branch {
  key: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  hours: string | null;
  website: string | null;
  distanceM: number | null;
}

interface Props {
  me: { lat: number; lng: number } | null;
  branches: Branch[];
  status: "loading" | "error" | "ok";
  message?: string;
  price?: { amount: number; currency: string } | null;
  onClose: () => void;
  label: string;
}

const km = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);

/** Full-screen map with logo pins. Swipe the cards or tap a pin; each card has the address, distance, hours and a Directions button. */
export function BranchMap({ me, branches, status, message, price, onClose, label }: Props) {
  const [picked, setPicked] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const list = useMemo(() => {
    const withDist = branches.map((b) => ({ ...b, distanceM: b.distanceM ?? (me ? metresBetween(me, b) : null) }));
    return withDist.sort((a, b) => (a.distanceM ?? 1e9) - (b.distanceM ?? 1e9));
  }, [branches, me?.lat, me?.lng]);

  const step = () => { const c = strip.current?.firstElementChild as HTMLElement | null; return c ? c.offsetWidth + 12 : 0; };
  const pick = (i: number) => {
    setPicked(i);
    const s = strip.current;
    if (s && step() && Math.round(s.scrollLeft / step()) !== i) s.scrollTo({ left: i * step(), behavior: "smooth" });
  };
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const onScroll = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const s = strip.current;
      if (!s || !step()) return;
      const i = Math.min(list.length - 1, Math.max(0, Math.round(s.scrollLeft / step())));
      if (i !== picked) { navigator.vibrate?.(6); setPicked(i); }
    }, 60);
  };
  useEffect(() => { setPicked(0); strip.current?.scrollTo({ left: 0 }); }, [list.length]);

  return (
    <div className="map" role="dialog" aria-label={label}>
      {list.length > 0 && <ShopMap me={me} picked={picked} onPick={pick} shops={list.map((b) => ({ key: b.key, name: b.name, lat: b.lat, lng: b.lng, website: b.website }))} />}
      <div className="topline">
        <button className="back" onClick={onClose} aria-label="Back">{Icon.back}</button>
        {price && <span className="pricechip num">{money(price.amount, price.currency)}</span>}
      </div>
      <div className="bcards" ref={strip} onScroll={onScroll}>
        {status !== "ok" || !list.length ? (
          <div className="bcard msg">
            <strong>{status === "loading" ? "Finding branches" : status === "error" ? "Couldn't load branches" : "No branches found"}</strong>
            {message && <p>{message}</p>}
          </div>
        ) : list.map((b, i) => (
          <div className="bcard" key={b.key} aria-current={i === picked}>
            <div className="head2"><ShopLogo shop={b.name} website={b.website} size={36} /><h2>{b.name.replace(/\s*[(（].*$/, "").replace(/\s*\+\s*Pharmacy.*$/i, "")}</h2></div>
            {b.address && <p className="addr">{b.address.replace(/,?\s*(Singapore|Japan)\s*\d*$/i, "")}</p>}
            <div className="chips2">
              {b.distanceM != null && <span className="badge">{Icon.pin}{km(b.distanceM)}</span>}
              {b.distanceM != null && b.distanceM < 3000 && <span className="badge">{Icon.walk}{walkMin(b.distanceM)} min</span>}
              {b.hours && <span className="badge">{Icon.clock}{b.hours}</span>}
            </div>
            <a className="go" href={`https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`} target="_blank" rel="noopener noreferrer">{Icon.navigate}Directions</a>
          </div>
        ))}
      </div>
    </div>
  );
}
