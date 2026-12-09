import { priceHereVsElsewhere, type NearbyShop, type Place } from "@pockit/shared";
import type { Sighting } from "../lib/db";
import { money, shortDate } from "../lib/format";

export type Remote<T> = { state: "loading" } | { state: "ok"; data: T } | { state: "error"; message: string };

interface Props {
  hereYen: number | null;
  elsewhereYen: number[] | null; // null while Japanese listings are still loading
  sightings: Sighting[];
  locationOn: boolean;
  place: Remote<Place> | null;
  nearby: Remote<NearbyShop[]> | null;
  onTurnOn: () => void;
  onFindNearby: () => void;
}

const metres = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

/** Shelf price here against the rest of Japan, the user's own earlier sightings, and shops nearby. */
export function LocalPrice({ hereYen, elsewhereYen, sightings, locationOn, place, nearby, onTurnOn, onFindNearby }: Props) {
  const check = hereYen != null && elsewhereYen ? priceHereVsElsewhere(hereYen, elsewhereYen) : null;
  const where = place?.state === "ok" ? `near ${place.data.area}` : "here";

  return (
    <div className="stack" aria-label="Price here vs elsewhere in Japan">
      <h3>Here vs elsewhere in Japan</h3>
      {check ? (
        <p role="status">
          {check.position === "usual" && <>{money(hereYen!, "JPY")} {where} is the usual price.</>}
          {check.position === "above" && <><strong>{money(check.diff, "JPY")} more</strong> {where} than the usual {money(check.typical, "JPY")}.</>}
          {check.position === "below" && <><strong>{money(-check.diff, "JPY")} less</strong> {where} than the usual {money(check.typical, "JPY")}.</>}
          <span className="muted"> Lowest in Japan {money(check.lowest, "JPY")}, from {check.count} online listings.</span>
        </p>
      ) : (
        <p className="muted">{hereYen == null ? "Enter the tag price to see how it compares." : "No Japanese listings to compare with yet."}</p>
      )}

      {sightings.length > 0 && (
        <ul className="list" aria-label="You saw it before">
          {sightings.slice(0, 3).map((s) => (
            <li key={s.at} className="item static">
              <strong className="num">{money(s.yen, "JPY")}</strong>
              <span className="muted">{[s.store, s.area].filter(Boolean).join(", ") || "Somewhere else"} · {shortDate(s.at)}</span>
            </li>
          ))}
        </ul>
      )}

      {!locationOn ? (
        <button className="btn quiet" onClick={onTurnOn}>Use my location to find shops nearby</button>
      ) : place?.state === "loading" ? (
        <p className="muted" role="status">Finding where you are...</p>
      ) : place?.state === "error" ? (
        <p className="muted" role="status">{place.message}</p>
      ) : nearby === null ? (
        <button className="btn quiet" onClick={onFindNearby}>Shops near {place?.state === "ok" ? place.data.area : "me"}</button>
      ) : nearby.state === "loading" ? (
        <p className="muted" role="status">Looking for shops nearby...</p>
      ) : nearby.state === "error" ? (
        <p className="muted" role="status">Shops unavailable: {nearby.message}</p>
      ) : nearby.data.length === 0 ? (
        <p className="muted">No likely shops within 2 km.</p>
      ) : (
        <ul className="list" aria-label="Shops nearby">
          {nearby.data.map((s) => (
            <li key={s.mapsUrl}>
              <a href={s.mapsUrl} target="_blank" rel="noopener noreferrer">
                <span><strong>{s.name}</strong> <span className="chip">{metres(s.distanceM)}</span></span>
                <span className="muted">{s.type ?? "Shop"} · price not listed, opens in Maps</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
