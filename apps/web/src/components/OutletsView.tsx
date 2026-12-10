import { useEffect, useState } from "react";
import type { Outlet } from "@pockit/shared";
import { useApp } from "../lib/app-context";
import { locate } from "../lib/location";
import { describeError } from "../lib/api";
import { money } from "../lib/format";
import { shortShop } from "../lib/shops";
import { Icon } from "./icons";
import { ShopMap, walkMin } from "./ShopMap";
import { ShopLogo } from "./ui";

type Remote<T> = { state: "loading" } | { state: "ok"; data: T } | { state: "error"; message: string };

interface Props {
  shop: string;
  country: "sg" | "jp";
  price?: { amount: number; currency: string } | null;
  near?: { lat: number; lng: number } | null; // Japan: sort branches by distance from you
  listingUrl?: string | null;
  onClose: () => void;
}

/** Where a chain's branches are: Singapore island-wide, or the ones around you in Japan. */
export function OutletsView({ shop, country, price, near: given, listingUrl, onClose }: Props) {
  const { api, update } = useApp();
  const [near, setNear] = useState(given ?? null);
  const [asked, setAsked] = useState(country === "sg" || !!given);
  // Japan branches are sorted around you, so ask for the position once (it is reused for 15 minutes).
  useEffect(() => {
    if (asked) return;
    locate().then((p) => { setNear(p); update({ useLocation: true }); }).catch(() => undefined).finally(() => setAsked(true));
  }, []);
  const [list, setList] = useState<Remote<Outlet[]>>({ state: "loading" });
  const [picked, setPicked] = useState(0);
  const name = shortShop(shop);

  useEffect(() => {
    if (!asked) return;
    let live = true;
    api.outlets({ shop: name, country, lat: near?.lat, lng: near?.lng })
      .then((d) => live && setList({ state: "ok", data: d }))
      .catch((e) => live && setList({ state: "error", message: describeError(e) }));
    return () => { live = false; };
  }, [name, country, asked]);

  const outlets = list.state === "ok" ? list.data : [];
  const website = outlets.find((o) => o.website)?.website ?? null;

  return (
    <div className="map" role="dialog" aria-label={`${name} branches`}>
      {outlets.length > 0 ? (
        <ShopMap me={country === "jp" ? near : null} picked={picked} onPick={setPicked}
          shops={outlets.map((o) => ({ key: o.mapsUrl, name: o.name, lat: o.lat, lng: o.lng, website: o.website, label: o.distanceM != null ? `${walkMin(o.distanceM)} min` : undefined }))} />
      ) : (
        <div className="empty map-empty">
          <img src="/mascot/think.webp" alt="" />
          <strong>{list.state === "loading" ? `Finding ${name}` : list.state === "error" ? "Couldn't load branches" : `No ${name} branches found`}</strong>
          {list.state === "error" && <p>{list.message}</p>}
        </div>
      )}
      <button className="icon-btn back" onClick={onClose} aria-label="Back">{Icon.back}</button>

      <div className={outlets.length ? "panel" : "panel fit"}>
        <div className="grab" />
        <div className="inner">
          <div className="shophead">
            <ShopLogo shop={shop} website={website} size={40} />
            <div>
              <h2>{name}</h2>
              <small>{list.state === "ok" ? `${outlets.length} ${outlets.length === 1 ? "branch" : "branches"} ${country === "sg" ? "in Singapore" : near ? "near you" : "in Tokyo"}` : country === "sg" ? "Singapore" : "Japan"}</small>
            </div>
            {price && <b className="num">{money(price.amount, price.currency)}</b>}
          </div>
          {listingUrl && <a className="linkrow" href={listingUrl} target="_blank" rel="noopener noreferrer">See the listing {Icon.external}</a>}
          {list.state === "loading" && <div className="rows">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 58, borderRadius: 14, margin: "8px 0" }} />)}</div>}
          <ol className="outlets">
            {outlets.map((o, i) => (
              <li key={o.mapsUrl} className={i === picked ? "on" : undefined}>
                <button className="o" onClick={() => setPicked(i)}>
                  <b>{o.address?.split(",").map((x) => x.trim()).find((x) => x && !/^(japan|singapore|〒|\d{3}-?\d{4}$)/i.test(x)) ?? o.name}</b>
                  <small>{[o.distanceM != null ? `${walkMin(o.distanceM)} min walk` : null, o.hoursToday].filter(Boolean).join(" · ") || o.address}</small>
                </button>
                <a className="go" href={o.mapsUrl} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${o.name}`}>{Icon.arrow}</a>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
