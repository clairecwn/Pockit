import { useEffect, useState } from "react";
import type { Outlet } from "@pockit/shared";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { locate } from "../lib/location";
import { shortShop } from "../lib/shops";
import { BranchMap, type Branch } from "./BranchMap";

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
  const [asked, setAsked] = useState(!!given);
  const [list, setList] = useState<Remote<Outlet[]>>({ state: "loading" });
  const name = shortShop(shop);

  useEffect(() => {
    if (asked) return;
    locate().then((p) => { setMe(p); update({ useLocation: true }); }).catch(() => undefined).finally(() => setAsked(true));
  }, []);
  useEffect(() => {
    if (!asked) return;
    let live = true;
    api.outlets({ shop: name, country, lat: me?.lat, lng: me?.lng })
      .then((d) => live && setList({ state: "ok", data: d }))
      .catch((e) => live && setList({ state: "error", message: describeError(e) }));
    return () => { live = false; };
  }, [name, country, asked]);

  const branches: Branch[] = list.state === "ok" ? list.data.map((o) => ({ key: o.mapsUrl, name: o.name, address: o.address, lat: o.lat, lng: o.lng, hours: o.hoursToday, website: o.website, distanceM: o.distanceM })) : [];
  return <BranchMap me={me} branches={branches} status={list.state} message={list.state === "error" ? list.message : undefined} price={price} onClose={onClose} label={`${name} branches`} />;
}
