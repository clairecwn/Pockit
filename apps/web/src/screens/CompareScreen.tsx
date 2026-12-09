import { useEffect, useMemo, useRef, useState } from "react";
import { Category, type NearbyShop, type Place, type PriceHit, type ProductGuess, type SimilarItem, type StoreLink } from "@pockit/shared";
import { LocalPrice, type Remote } from "../components/LocalPrice";
import { VerdictCard } from "../components/VerdictCard";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { compare, sameGuess, TIER_LABEL } from "../lib/compare";
import { getHomePrice, listSightings, productKey, putScan, saveHomePrice, type Sighting } from "../lib/db";
import { locate } from "../lib/location";
import { money, parseAmount, shortDate } from "../lib/format";
import { useRate } from "../lib/use-rate";

const SOURCE_LABEL = (h: PriceHit) => (h.sameStore ? "Same store" : h.storeType === "store" ? "Has shops" : h.storeType === "online" ? "Online" : null);

interface Props {
  initial: ProductGuess;
  notice: string | null;
  onDone: () => void;
}

export function CompareScreen({ initial, notice, onDone }: Props) {
  const { api, settings, update, online } = useApp();
  const home = settings.homeCurrency;
  const [guess, setGuess] = useState(initial);
  const [searchGuess, setSearchGuess] = useState(initial);
  const [yen, setYen] = useState("");
  const [pickedHit, setPickedHit] = useState<PriceHit | null>(null);
  const [homeText, setHomeText] = useState("");
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [taxFree, setTaxFree] = useState(true);
  const [hits, setHits] = useState<Remote<PriceHit[]>>({ state: "loading" });
  const [homeHits, setHomeHits] = useState<Remote<PriceHit[]>>({ state: "loading" });
  const [store, setStore] = useState("");
  const [searchStore, setSearchStore] = useState("");
  const [similar, setSimilar] = useState<Remote<SimilarItem[]> | null>(null);
  const [links, setLinks] = useState<Remote<StoreLink[]>>({ state: "loading" });
  const [place, setPlace] = useState<Remote<Place> | null>(null);
  const [nearby, setNearby] = useState<Remote<NearbyShop[]> | null>(null);
  const [sightings, setSightings] = useState<Sighting[]>([]);
  const id = useRef(crypto.randomUUID());

  const findPlace = () => {
    setPlace({ state: "loading" });
    locate()
      .then((p) => setPlace({ state: "ok", data: p }))
      .catch((e) => setPlace({ state: "error", message: e instanceof Error ? e.message : "Location unavailable." }));
  };
  // Location is only read once the user has turned it on.
  useEffect(() => {
    if (settings.useLocation && place === null) findPlace();
  }, [settings.useLocation]);
  const turnOnLocation = () => {
    update({ useLocation: true });
    if (place === null) findPlace();
  };
  const findNearby = () => {
    if (place?.state !== "ok") return;
    setNearby({ state: "loading" });
    api.nearby({ lat: place.data.lat, lng: place.data.lng, category: searchGuess.category, brand: searchGuess.brand })
      .then((data) => setNearby({ state: "ok", data }))
      .catch((e) => setNearby({ state: "error", message: describeError(e) }));
  };
  const { result: rate } = useRate();

  // Fetch listings whenever the guess used for searching changes.
  useEffect(() => {
    let live = true;
    setHits({ state: "loading" });
    setHomeHits({ state: "loading" });
    setLinks({ state: "loading" });
    const q = searchGuess.searchQuery || searchGuess.name;
    api.jpPrices({ query: q, queryJa: searchGuess.searchQueryJa, brand: searchGuess.brand })
      .then((data) => live && setHits({ state: "ok", data: data.filter((h) => h.currency === "JPY") }))
      .catch((e) => live && setHits({ state: "error", message: describeError(e) }));
    setSimilar(null);
    setNearby(null);
    api.sgPrices({ query: q, brand: searchGuess.brand, category: searchGuess.category, store: searchStore })
      .then((data) => live && setHomeHits({ state: "ok", data: data.filter((h) => h.currency === home) }))
      .catch((e) => live && setHomeHits({ state: "error", message: describeError(e) }));
    api.sgLinks({ query: q, category: searchGuess.category })
      .then((data) => live && setLinks({ state: "ok", data }))
      .catch((e) => live && setLinks({ state: "error", message: describeError(e) }));
    return () => { live = false; };
  }, [api, searchGuess, searchStore, online, home]);

  const findSimilar = () => {
    setSimilar({ state: "loading" });
    api.similar({ guess: searchGuess, store: searchStore || undefined })
      .then((data) => setSimilar({ state: "ok", data: data.filter((d) => d.hit.currency === home) }))
      .catch((e) => setSimilar({ state: "error", message: describeError(e) }));
  };
  const noLocalMatch = homeHits.state === "ok" && !homeHits.data.some((h) => h.matchTier !== "similar");
  useEffect(() => {
    if (noLocalMatch && similar === null) findSimilar();
  }, [noLocalMatch]);

  // Prefill a previously saved home price for the product as currently edited (same key "Remember this price" saves under).
  const guessKey = productKey(guess);
  useEffect(() => {
    let live = true;
    getHomePrice(guess).then((p) => {
      if (!live) return;
      if (!p || p.currency !== home) return setSavedNote(null);
      setHomeText((cur) => cur || String(p.amount));
      setSavedNote(`Saved ${shortDate(p.at)}`);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [guessKey, home]);

  useEffect(() => {
    listSightings(guess, id.current).then(setSightings).catch(() => undefined);
  }, [guessKey]);

  const jpYen = parseAmount(yen);
  const homePrice = parseAmount(homeText);
  const rateInfo = rate ? { value: rate.rate.rate, asOf: rate.rate.asOf, stale: rate.stale } : null;
  const result = useMemo(
    () => compare({ jpYen, homePrice, jpyToHome: rateInfo?.value ?? null, taxFreeRate: taxFree ? settings.taxFreeRate : 0 }),
    [jpYen, homePrice, rateInfo?.value, taxFree, settings.taxFreeRate],
  );

  // Every comparison is logged locally (upsert, so one record per session).
  useEffect(() => {
    if (jpYen == null && homePrice == null) return;
    const t = setTimeout(() => {
      putScan({
        id: id.current, at: new Date().toISOString(), guess: initial, jpPriceJpy: jpYen, homePrice,
        store: store.trim() || null, place: place?.state === "ok" ? place.data : null,
        verdict: result.verdict, userCorrectedGuess: sameGuess(initial, guess) ? null : guess,
      }).catch(() => undefined);
    }, 700);
    return () => clearTimeout(t);
  }, [jpYen, homePrice, result.verdict, guess, initial, store, place]);

  const edit = (patch: Partial<ProductGuess>) => setGuess((g) => ({ ...g, ...patch }));
  const rememberHome = async () => {
    if (homePrice == null) return;
    await saveHomePrice(guess, homePrice, home);
    setSavedNote("Saved on this phone");
  };
  const pick = (h: PriceHit) => {
    setPickedHit(h);
    setYen(String(Math.round(h.price)));
  };

  return (
    <>
      <div className="row">
        <h1 className="grow">Compare</h1>
        <button className="btn quiet" onClick={onDone}>New scan</button>
      </div>
      {notice && <p className="banner warn" role="status">{notice}</p>}

      <section className="card stack" aria-label="Product">
        <h2>Product {guess.confidence > 0 && <span className="chip">{Math.round(guess.confidence * 100)}% sure</span>}</h2>
        <div className="field">
          <label htmlFor="brand">Brand</label>
          <input id="brand" className="input" value={guess.brand ?? ""} onChange={(e) => edit({ brand: e.target.value || null })} />
        </div>
        <div className="field">
          <label htmlFor="pname">Name</label>
          <input id="pname" className="input" value={guess.name} onChange={(e) => edit({ name: e.target.value, searchQuery: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="cat">Category</label>
          <select id="cat" className="input" value={guess.category} onChange={(e) => edit({ category: e.target.value as ProductGuess["category"] })}>
            {Category.options.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <ProfileSummary profile={guess.profile} />
        {!sameGuess(searchGuess, guess) && (
          <button className="btn quiet" onClick={() => setSearchGuess(guess)}>Search again with these changes</button>
        )}
      </section>

      <section className="card stack" aria-label="Japan price">
        <h2>Japan</h2>
        <div className="field">
          <label htmlFor="store">Shop you're in (optional)</label>
          <input id="store" className="input" autoComplete="off" placeholder="e.g. Uniqlo, Don Quijote, Matsukiyo" value={store}
            onChange={(e) => setStore(e.target.value)} onBlur={() => store.trim() !== searchStore && setSearchStore(store.trim())} />
        </div>
        <div className="field">
          <label htmlFor="yen">Price on the tag (yen, tax included)</label>
          <input id="yen" className="input big" inputMode="decimal" autoComplete="off" placeholder="¥0" value={yen}
            onChange={(e) => { setYen(e.target.value); setPickedHit(null); }} />
        </div>
        <label className="switch">
          <input type="checkbox" checked={taxFree} onChange={(e) => setTaxFree(e.target.checked)} />
          <span>Assume tax-free purchase ({Math.round(settings.taxFreeRate * 100)}% off)</span>
        </label>
        <LocalPrice hereYen={pickedHit ? null : jpYen} elsewhereYen={hits.state === "ok" ? hits.data.filter((h) => h.matchTier !== "similar").map((h) => h.price) : null}
          sightings={sightings} locationOn={settings.useLocation} place={place} nearby={nearby} onTurnOn={turnOnLocation} onFindNearby={findNearby} />
        <ListingList remote={hits} empty="No Japanese listings found. Use the tag price." render={(h) => (
          <button className="item" aria-pressed={pickedHit === h} onClick={() => pick(h)}>
            <span><strong className="num">{money(h.price, "JPY")}</strong> <span className="chip">{TIER_LABEL[h.matchTier]}</span></span>
            <span className="muted">{h.title} · {h.shop}</span>
          </button>
        )} />
      </section>

      <section className="card stack" aria-label="Home price">
        <h2>Home ({home})</h2>
        <div className="field">
          <label htmlFor="home">Price at home ({home})</label>
          <input id="home" className="input big" inputMode="decimal" autoComplete="off" placeholder="0.00" value={homeText}
            onChange={(e) => { setHomeText(e.target.value); setSavedNote(null); }} />
        </div>
        <div className="row">
          <button className="btn quiet" disabled={homePrice == null} onClick={rememberHome}>Remember this price</button>
          <span className="muted" role="status">{savedNote}</span>
        </div>
        <ListingList remote={homeHits} empty={`No ${home} listings found. Check the store links below.`} render={(h) => (
          <button className="item" onClick={() => { setHomeText(String(h.price)); setSavedNote(null); }}>
            <span><strong className="num">{money(h.price, h.currency)}</strong> <span className="chip">{TIER_LABEL[h.matchTier]}</span>{SOURCE_LABEL(h) && <span className="chip">{SOURCE_LABEL(h)}</span>}</span>
            <span className="muted">{h.title} · {h.shop}</span>
          </button>
        )} />
        <h3>Similar products in {home === "SGD" ? "Singapore" : "your country"}</h3>
        {similar === null ? (
          <button className="btn quiet" onClick={findSimilar}>Find similar products</button>
        ) : (
          <ListingList remote={similar} empty="No comparable products found at local shops." render={(s) => (
            <button className="item" onClick={() => { setHomeText(String(s.hit.price)); setSavedNote(null); }}>
              <span><strong className="num">{money(s.hit.price, s.hit.currency)}</strong> <span className="chip">{s.score}% similar</span>{SOURCE_LABEL(s.hit) && <span className="chip">{SOURCE_LABEL(s.hit)}</span>}</span>
              <span>{s.brand} {s.name}</span>
              {s.matches.length > 0 && <span className="muted">Same: {s.matches.join(", ")}</span>}
              {s.differences.length > 0 && <span className="muted">Differs: {s.differences.join(", ")}</span>}
              <span className="muted">{s.hit.shop}</span>
            </button>
          )} />
        )}
        <ListingList remote={links} empty="No store links found." render={(l) => (
          <a href={l.url} target="_blank" rel="noopener noreferrer"><strong>{l.store}</strong><span className="muted">{l.country === "SG" ? "Singapore" : "Japan"} · opens in browser</span></a>
        )} />
      </section>

      <VerdictCard result={result} home={home} taxFreeRate={settings.taxFreeRate} assumeTaxFree={taxFree} jpYen={jpYen} rate={rateInfo} tier={pickedHit?.matchTier ?? null} />
      {!rateInfo && <p className="banner warn" role="alert">No exchange rate yet. Connect once to fetch it, then it works offline.</p>}
      <p className="muted">Saved to this phone's history automatically.</p>
    </>
  );
}

function ListingList<T>({ remote, empty, render }: { remote: Remote<T[]>; empty: string; render: (item: T) => React.ReactNode }) {
  if (remote.state === "loading") return <p className="muted" role="status">Searching...</p>;
  if (remote.state === "error") return <p className="muted" role="status">Listings unavailable: {remote.message}</p>;
  if (!remote.data.length) return <p className="muted">{empty}</p>;
  return <ul className="list">{remote.data.slice(0, 6).map((d, i) => <li key={i}>{render(d)}</li>)}</ul>;
}

/** What the scan read or inferred about the product; similar products are scored against this. */
function ProfileSummary({ profile }: { profile: ProductGuess["profile"] }) {
  const rows: [string, string][] = [
    ["What it is", [profile.form, profile.finish].filter(Boolean).join(", ")],
    ["For", profile.purpose ?? ""],
    ["Made of", profile.materials.join(", ")],
    ["Key ingredients", profile.keyIngredients.slice(0, 6).join(", ")],
    ["Claims", profile.claims.join(", ")],
    ["Price tier", profile.priceTier ?? ""],
  ];
  const shown = rows.filter(([, v]) => v);
  if (!shown.length) return null;
  return (
    <dl className="profile">
      {shown.map(([k, v]) => (
        <div key={k}><dt className="muted">{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}
