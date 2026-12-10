import { useEffect, useState } from "react";
import type { NearbyShop, Place, ProductGuess } from "@pockit/shared";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { locate } from "../lib/location";
import { BranchMap, type Branch } from "./BranchMap";

interface Props {
  guess: ProductGuess;
  onPlace: (p: Place) => void;
  onClose: () => void;
}

/** Shops around you that probably stock this product, on the same map as branch search. */
export function NearbyView({ guess, onPlace, onClose }: Props) {
  const { api, update } = useApp();
  const [me, setMe] = useState<Place | null>(null);
  const [shops, setShops] = useState<{ state: "loading" | "error" | "ok"; data: NearbyShop[]; message?: string }>({ state: "loading", data: [] });

  useEffect(() => {
    let live = true;
    locate()
      .then((p) => {
        if (!live) return;
        update({ useLocation: true });
        setMe(p);
        onPlace(p);
        return api.nearby({ lat: p.lat, lng: p.lng, category: guess.category, brand: guess.brand })
          .then((data) => live && setShops({ state: "ok", data }));
      })
      .catch((e) => live && setShops({ state: "error", data: [], message: e instanceof Error ? e.message : describeError(e) }));
    return () => { live = false; };
  }, []);

  const branches: Branch[] = shops.data.map((s) => ({ key: s.mapsUrl, name: s.name, address: s.address, lat: s.lat, lng: s.lng, hours: s.hoursToday, website: s.website, distanceM: s.distanceM }));
  return <BranchMap me={me} branches={branches} status={shops.state} message={shops.message} onClose={onClose} label="Shops nearby" />;
}
