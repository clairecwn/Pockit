import { useEffect, useState } from "react";
import type { Outlet } from "@pockit/shared";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { locate } from "../lib/location";
import { shortShop } from "../lib/shops";
import { BranchMap, type Branch } from "./BranchMap";

const memo = new Map<string, Outlet[]>();

/** Start fetching a chain's branches before the map is opened. */
export function prefetchOutlets(api: ReturnType<typeof useApp>["api"], shop: string, country: "sg" | "jp"): void {
  const name = shortShop(shop);
  const key = `${country}|${name}`;
  if (memo.has(key) || country !== "sg") return;
  api.outlets({ shop: name, country }).then((d) => memo.set(key, d)).catch(() => undefined);
}

type Remote<T> = { state: "loading" } | { state: "ok"; data: T } | { state: "error"; message: string };

interface Props {
  shop: string;
  country: "sg" | "jp";
  price?: { amount: number; currency: string } | null;
  near?: { lat: number; lng: number } | null;
  onClose: () => void;
}

/** Where a chain's branches are, nearest first. Your position is asked once and reused. */
export function OutletsView({ shop, country, price, near: given, onClose }: Props) {
  const { api, update } = useApp();
  const [me, setMe] = useState(given ?? null);
  const name = shortShop(shop);
  const [list, setList] = useState<Remote<Outlet[]>>(() => {
    const hit = memo.get(`${country}|${name}`);
    return hit ? { state: "ok", data: hit } : { state: "loading" };
  });

  // Position and branch list load side by side; distances are worked out on the phone once both are in.
  useEffect(() => {
    if (given) return;
    locate().then((p) => { setMe(p); update({ useLocation: true }); }).catch(() => undefined);
  }, []);
  useEffect(() => {
    let live = true;
    const key = `${country}|${name}`;
    // Japan results are ranked by distance on the server, so they wait for the position; Singapore chains do not.
    const go = (pos?: { lat: number; lng: number } | null) =>
      api.outlets({ shop: name, country, lat: pos?.lat, lng: pos?.lng })
        .then((d) => { memo.set(key, d); if (live) setList({ state: "ok", data: d }); })
        .catch((e) => { if (live && !memo.has(key)) setList({ state: "error", message: describeError(e) }); });
    if (country === "sg" || me) { void go(me); } else {
      const t = window.setTimeout(() => void go(null), 4000);
      return () => { live = false; window.clearTimeout(t); };
    }
    return () => { live = false; };
  }, [name, country, me?.lat]);

  const branches: Branch[] = list.state === "ok" ? list.data.map((o) => ({ key: o.mapsUrl, name: o.name, address: o.address, lat: o.lat, lng: o.lng, hours: o.hoursToday, website: o.website, distanceM: o.distanceM })) : [];
  return <BranchMap me={me} branches={branches} status={list.state} message={list.state === "error" ? list.message : undefined} price={price} onClose={onClose} label={`${name} branches`} />;
}
