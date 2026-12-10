import { useEffect, useRef, useState } from "react";
import type { Map as GLMap, Marker } from "maplibre-gl";
import { shopLogoUrl } from "../lib/shops";

// Free vector map tiles, no key: https://openfreemap.org (data © OpenStreetMap contributors).
const STYLE = "https://tiles.openfreemap.org/styles/positron";

export interface MapShop {
  key: string;
  name: string;
  lat: number;
  lng: number;
  website?: string | null;
}

interface Props {
  me?: { lat: number; lng: number } | null;
  shops: MapShop[];
  picked: number;
  onPick: (i: number) => void;
  bottomInset?: number; // px covered by the cards, so pins stay in the visible part
}

/** Map with you and each shop as a logo-only pin. The picked pin grows and turns dark; the card below carries the words. */
export function ShopMap({ me, shops, picked, onPick, bottomInset = 260 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [gl, setGl] = useState<{ map: GLMap; lib: typeof import("maplibre-gl") } | null>(null);
  const [failed, setFailed] = useState(false);
  const first = me ?? shops[0] ?? null;
  const pins = useRef<{ el: HTMLElement; marker: Marker }[]>([]);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (!first || !box.current) return;
    let m: GLMap | null = null;
    let dead = false;
    void Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl.css")]).then(([lib]) => {
      if (dead || !box.current) return;
      m = new lib.Map({ container: box.current, style: STYLE, center: [first.lng, first.lat], zoom: 14, attributionControl: false });
      m.on("error", () => undefined);
      setGl({ map: m, lib });
    }).catch(() => !dead && setFailed(true));
    return () => { dead = true; m?.remove(); setGl(null); };
  }, [first?.lat, first?.lng]);

  useEffect(() => {
    if (!gl) return;
    const { map, lib } = gl;
    const made: { el: HTMLElement; marker: Marker }[] = [];
    if (me) {
      const el = document.createElement("div");
      el.className = "me";
      made.push({ el, marker: new lib.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(map) });
    }
    shops.forEach((s, i) => {
      const el = document.createElement("button");
      el.className = "pin";
      el.setAttribute("aria-label", s.name);
      const dot = document.createElement("span");
      dot.className = "dot";
      const logo = shopLogoUrl(s.name, s.website);
      const letter = () => { dot.replaceChildren(); const t = document.createElement("span"); t.textContent = s.name.trim().slice(0, 1).toUpperCase(); dot.append(t); };
      if (logo) {
        const img = document.createElement("img");
        img.alt = "";
        img.src = logo;
        img.addEventListener("load", () => img.naturalWidth < 32 && letter());
        img.addEventListener("error", letter);
        dot.append(img);
      } else letter();
      el.append(dot);
      el.addEventListener("click", (e) => { e.stopPropagation(); onPickRef.current(i); });
      made.push({ el, marker: new lib.Marker({ element: el, anchor: "center" }).setLngLat([s.lng, s.lat]).addTo(map) });
    });
    pins.current = made.slice(me ? 1 : 0);
    const pts = [...(me ? [me] : []), ...shops];
    if (pts.length >= 2) {
      const lngs = pts.map((p) => p.lng);
      const lats = pts.map((p) => p.lat);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: 90, bottom: bottomInset, left: 50, right: 50 }, maxZoom: 16, duration: 0 });
    }
    return () => made.forEach((p) => p.marker.remove());
  }, [gl, shops.map((s) => s.key).join("|"), me?.lat, me?.lng]);

  useEffect(() => {
    pins.current.forEach((p, i) => p.el.classList.toggle("on", i === picked));
    const s = shops[picked];
    if (gl && s) gl.map.easeTo({ center: [s.lng, s.lat], padding: { bottom: bottomInset, top: 0, left: 0, right: 0 }, duration: 350 });
  }, [picked, gl]);

  return (
    <>
      <div ref={box} className="gl" />
      {failed && <p className="map-failed">The map couldn't load.</p>}
      {gl && <a className="attrib" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenFreeMap © OpenStreetMap</a>}
    </>
  );
}

export const walkMin = (m: number) => Math.max(1, Math.round(m / 80)); // about 80 m a minute

/** Straight-line distance in metres. */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
