import { useEffect, useRef, useState } from "react";
import type { Map as GLMap } from "maplibre-gl";
import { ShopLogo } from "./ui";

// Free vector map tiles, no key: https://openfreemap.org (data © OpenStreetMap contributors).
const STYLE = "https://tiles.openfreemap.org/styles/positron";

export interface MapShop {
  key: string;
  name: string;
  lat: number;
  lng: number;
  website?: string | null;
  label?: string; // short text on the pin, e.g. "3 min"
}

interface Props {
  me?: { lat: number; lng: number } | null;
  shops: MapShop[];
  picked: number;
  onPick: (i: number) => void;
}

/** Map with you and each shop as a pin (logo and label). Zooms so everything fits above the bottom panel. */
export function ShopMap({ me, shops, picked, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [gl, setGl] = useState<GLMap | null>(null);
  const [, redraw] = useState(0);
  const first = me ?? shops[0] ?? null;

  // The map library is downloaded only when a map is first shown.
  useEffect(() => {
    if (!first || !box.current) return;
    let m: GLMap | null = null;
    let dead = false;
    void Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl.css")]).then(([lib]) => {
      if (dead || !box.current) return;
      m = new lib.Map({ container: box.current, style: STYLE, center: [first.lng, first.lat], zoom: 15, attributionControl: false });
      m.on("move", () => redraw((n) => n + 1));
      m.on("load", () => setGl(m));
    });
    return () => { dead = true; m?.remove(); setGl(null); };
  }, [first?.lat, first?.lng]);

  useEffect(() => {
    if (!gl) return;
    const pts = [...(me ? [me] : []), ...shops];
    if (pts.length < 2) return;
    const lngs = pts.map((p) => p.lng);
    const lats = pts.map((p) => p.lat);
    gl.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: 110, bottom: 40, left: 50, right: 50 }, maxZoom: 16.5, duration: 0 });
  }, [gl, shops.length, me?.lat, me?.lng]);

  useEffect(() => {
    const s = shops[picked];
    if (gl && s) gl.easeTo({ center: [s.lng, s.lat], duration: 400 });
  }, [picked]);

  const at = (lat: number, lng: number) => gl!.project([lng, lat]);
  return (
    <>
      <div ref={box} className="gl" />
      {gl && me && (() => { const p = at(me.lat, me.lng); return <div className="me" style={{ left: p.x, top: p.y }} aria-label="You are here" />; })()}
      {gl && shops.map((s, i) => {
        const p = at(s.lat, s.lng);
        return (
          <button key={s.key} className={`pin${i === picked ? " on" : ""}`} style={{ left: p.x, top: p.y }} onClick={() => onPick(i)} aria-label={s.name}>
            <span className="bub"><ShopLogo shop={s.name} website={s.website} />{s.label}</span><span className="stem" />
          </button>
        );
      })}
      {gl && <a className="attrib" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenFreeMap © OpenStreetMap</a>}
    </>
  );
}

export const walkMin = (m: number) => Math.max(1, Math.round(m / 80)); // about 80 m a minute
