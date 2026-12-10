import { useEffect, useRef, useState } from "react";
import type { Map as GLMap } from "maplibre-gl";
import { shopLogoUrl, shortShop } from "../lib/shops";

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

/**
 * Map with you and each shop as a pin (logo and label). Pins are map markers, so they show as soon as the map
 * exists, before every tile has loaded, and they move with the map by themselves.
 */
export function ShopMap({ me, shops, picked, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [gl, setGl] = useState<{ map: GLMap; lib: typeof import("maplibre-gl") } | null>(null);
  const [failed, setFailed] = useState(false);
  const first = me ?? shops[0] ?? null;
  const pins = useRef<{ el: HTMLElement; marker: import("maplibre-gl").Marker }[]>([]);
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

  // Pins and the "you" dot.
  useEffect(() => {
    if (!gl) return;
    const { map, lib } = gl;
    const made: { el: HTMLElement; marker: import("maplibre-gl").Marker }[] = [];
    if (me) {
      const el = document.createElement("div");
      el.className = "me";
      el.setAttribute("aria-label", "You are here");
      made.push({ el, marker: new lib.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(map) });
    }
    shops.forEach((s, i) => {
      const el = document.createElement("button");
      el.className = "pin";
      el.setAttribute("aria-label", s.name);
      const logo = shopLogoUrl(s.name, s.website);
      el.innerHTML = `<span class="bub">${logo ? `<img src="${logo}" alt="" width="18" height="18" />` : ""}<span></span></span><span class="stem"></span>`;
      const img = el.querySelector("img");
      img?.addEventListener("load", () => { if (img.naturalWidth < 32) img.remove(); }); // unknown site: Google's globe
      img?.addEventListener("error", () => img.remove());
      el.querySelector(".bub > span")!.textContent = s.label ?? shortShop(s.name);
      el.addEventListener("click", (e) => { e.stopPropagation(); onPickRef.current(i); });
      made.push({ el, marker: new lib.Marker({ element: el, anchor: "bottom" }).setLngLat([s.lng, s.lat]).addTo(map) });
    });
    pins.current = made.slice(me ? 1 : 0);
    const pts = [...(me ? [me] : []), ...shops];
    if (pts.length >= 2) {
      const lngs = pts.map((p) => p.lng);
      const lats = pts.map((p) => p.lat);
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: { top: 90, bottom: 40, left: 50, right: 50 }, maxZoom: 16, duration: 0 });
    }
    return () => made.forEach((p) => p.marker.remove());
  }, [gl, shops.map((s) => s.key).join("|"), me?.lat, me?.lng]);

  useEffect(() => {
    pins.current.forEach((p, i) => p.el.classList.toggle("on", i === picked));
    const s = shops[picked];
    if (gl && s) gl.map.easeTo({ center: [s.lng, s.lat], duration: 400 });
  }, [picked, gl]);

  return (
    <>
      <div ref={box} className="gl" />
      {failed && <p className="map-failed">The map couldn't load. The list below still works.</p>}
      {gl && <a className="attrib" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenFreeMap © OpenStreetMap</a>}
    </>
  );
}

export const walkMin = (m: number) => Math.max(1, Math.round(m / 80)); // about 80 m a minute
