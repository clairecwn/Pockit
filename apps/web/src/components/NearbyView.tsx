import { useEffect, useState } from "react";
import { priceHereVsElsewhere, type NearbyShop, type Place, type ProductGuess } from "@pockit/shared";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import type { Sighting } from "../lib/db";
import { money, shortDate } from "../lib/format";
import { locate } from "../lib/location";
import { shortShop } from "../lib/shops";
import { Icon } from "./icons";
import { ShopMap, walkMin } from "./ShopMap";
import { ShopLogo } from "./ui";

type Remote<T> = { state: "loading" } | { state: "ok"; data: T } | { state: "error"; message: string };

interface Props {
  guess: ProductGuess;
  hereYen: number | null;
  elsewhereYen: number[];
  sightings: Sighting[];
  onPlace: (p: Place) => void;
  onClose: () => void;
}


/** Map of likely shops around you, and how the price here compares with the rest of Japan. */
export function NearbyView({ guess, hereYen, elsewhereYen, sightings, onPlace, onClose }: Props) {
  const { api, settings, update } = useApp();
  const [place, setPlace] = useState<Remote<Place> | null>(null);
  const [shops, setShops] = useState<Remote<NearbyShop[]> | null>(null);
  const [picked, setPicked] = useState(0);

  const find = () => {
    update({ useLocation: true });
    setPlace({ state: "loading" });
    locate()
      .then((p) => { setPlace({ state: "ok", data: p }); onPlace(p); })
      .catch((e) => setPlace({ state: "error", message: e instanceof Error ? e.message : "Location unavailable." }));
  };
  // Location is read only when this screen opens and the user has allowed it before.
  useEffect(() => { if (settings.useLocation) find(); }, []);
  useEffect(() => {
    if (place?.state !== "ok") return;
    setShops({ state: "loading" });
    api.nearby({ lat: place.data.lat, lng: place.data.lng, category: guess.category, brand: guess.brand })
      .then((data) => setShops({ state: "ok", data }))
      .catch((e) => setShops({ state: "error", message: describeError(e) }));
  }, [place?.state === "ok" ? place.data : null]);

  const check = hereYen != null ? priceHereVsElsewhere(hereYen, elsewhereYen) : null;
  const centre = place?.state === "ok" ? place.data : null;
  const list = shops?.state === "ok" ? shops.data : [];

  return (
    <div className="map" role="region" aria-label="Shops nearby">
      {centre && (
        <ShopMap me={centre} picked={picked} onPick={setPicked}
          shops={list.map((x) => ({ key: x.mapsUrl, name: x.name, lat: x.lat, lng: x.lng, website: x.website, label: `${walkMin(x.distanceM)} min` }))} />
      )}
      {!centre && (
        <div className="empty map-empty">
          <img src="/mascot/think.webp" alt="" />
          {place?.state === "loading" ? <strong>Finding where you are</strong>
            : place?.state === "error" ? <><strong>Can't see where you are</strong><p>{place.message}</p><button className="btn" onClick={find}>Try again</button></>
            : <><strong>Shops near you</strong><p>Uses your location once. It stays on this phone.</p><button className="btn primary" onClick={find}>{Icon.pin} Use my location</button></>}
        </div>
      )}
      <button className="icon-btn back" onClick={onClose} aria-label="Back">{Icon.back}</button>

      <div className={centre ? "panel" : "panel fit"}>
        <div className="grab" />
        <div className="inner">
          <div className="here-now">
            <div style={{ flex: 1 }}>
              <small>{centre ? `Here, near ${centre.area}` : "Here"}</small>
              <div className="big">{hereYen != null ? money(hereYen, "JPY") : "¥ –"}</div>
            </div>
            {check ? (
              <div style={{ textAlign: "right" }}>
                <span className={`pill ${check.position === "above" ? "wait" : "good"}`}>
                  {check.position === "usual" ? "Usual price" : check.position === "above" ? `${money(check.diff, "JPY")} above usual` : `${money(-check.diff, "JPY")} below usual`}
                </span>
                <small style={{ marginTop: 6 }}>Usual {money(check.typical, "JPY")} · lowest {money(check.lowest, "JPY")}</small>
              </div>
            ) : (
              <small style={{ textAlign: "right" }}>{hereYen == null ? "Add the tag price" : "No other Japan prices yet"}</small>
            )}
          </div>
          {sightings.length > 0 && (
            <div className="chips" style={{ marginTop: 10 }}>
              {sightings.slice(0, 4).map((s) => (
                <span key={s.at} className="chip" style={{ cursor: "default" }}>
                  <b className="num">{money(s.yen, "JPY")}</b><span className="n">{[s.store, s.area?.split(",")[0]].filter(Boolean).join(", ") || "Seen before"} · {shortDate(s.at)}</span>
                </span>
              ))}
            </div>
          )}
        </div>
        {shops?.state === "loading" && <div className="shopcards">{[0, 1].map((i) => <div key={i} className="shopcard skeleton" style={{ height: 150 }} />)}</div>}
        {shops?.state === "error" && <p className="inner muted" style={{ marginTop: 14 }}>Shops unavailable: {shops.message}</p>}
        {shops?.state === "ok" && !list.length && <p className="inner muted" style={{ marginTop: 14 }}>No likely shops within 2 km.</p>}
        {list.length > 0 && (
          <div className="shopcards" style={{ marginTop: 12 }}>
            {list.map((s, i) => (
              <div key={s.mapsUrl} className={`shopcard${i === picked ? " on" : ""}`} onClick={() => setPicked(i)}>
                <div className="top"><ShopLogo shop={s.name} website={s.website} /><b>{shortShop(s.name)}</b></div>
                <div className="facts">
                  <span className="pill soft">{Icon.walk}{walkMin(s.distanceM)} min walk</span>
                  {s.hoursToday && <span className={`pill ${/closed/i.test(s.hoursToday) ? "wait" : "good"}`}>{s.hoursToday}</span>}
                  {s.rating != null && <span className="pill soft">★ {s.rating.toFixed(1)}</span>}
                </div>
                <a href={s.mapsUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>Directions</a>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
