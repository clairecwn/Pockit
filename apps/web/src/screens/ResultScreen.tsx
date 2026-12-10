import { prefetchOutlets } from "../components/OutletsView";
import { useEffect, useMemo, useRef, useState } from "react";
import { Category, type Place, type PriceHit, type ProductGuess, type ScanLog, type SimilarItem } from "@pockit/shared";
import { CameraView } from "../components/CameraView";
import { Icon } from "../components/icons";
import { NearbyView } from "../components/NearbyView";
import { OutletsView } from "../components/OutletsView";
import { Keypad, ProductPic, Sheet, ShopLogo, Toggle } from "../components/ui";
import { useApp } from "../lib/app-context";
import { describeError } from "../lib/api";
import { compare, sameGuess } from "../lib/compare";
import { getHomePrice, putScan, saveHomePrice, setLiked } from "../lib/db";
import { money, parseAmount, shortDate } from "../lib/format";
import { shortShop } from "../lib/shops";
import { tintFor } from "../lib/tint";
import { useRate } from "../lib/use-rate";

type Remote<T> = { state: "loading" } | { state: "ok"; data: T } | { state: "error"; message: string };
type Panel = "sg" | "jp" | "similar";
type SheetKind = null | "yen" | "home" | "edit";

interface Props {
  initial: ProductGuess;
  notice: string | null;
  photoUrl: string | null; // the user's own snapshot, used only until a listing photo arrives
  existing?: ScanLog; // reopened from history or the wishlist
  yen?: number; // a known Japan price, e.g. from a best buy
  onClose: () => void;
}

const CATEGORY_LABEL: Record<string, string> = { makeup: "Makeup", skincare: "Skincare", shoes: "Shoes", clothing: "Clothes", bags: "Bags", food: "Food", electronics: "Electronics", other: "Other" };

/** Walk-in chains in Japan that usually carry this kind of product; tapping one shows its branches near you. */
function jpChains(g: ProductGuess): string[] {
  const brandStore = g.brand && ["shoes", "clothing", "bags"].includes(g.category) ? [g.brand] : [];
  const byCat: Record<string, string[]> = {
    makeup: ["Matsumoto Kiyoshi", "Don Quijote", "Sundrug", "Loft", "@cosme STORE"],
    skincare: ["Matsumoto Kiyoshi", "Don Quijote", "Sundrug", "Welcia", "Loft"],
    electronics: ["Bic Camera", "Yodobashi Camera", "Yamada Denki", "Don Quijote"],
    shoes: ["ABC-Mart", "Don Quijote"], clothing: ["Don Quijote"], bags: ["Don Quijote"],
    food: ["Don Quijote", "Matsumoto Kiyoshi"], other: ["Don Quijote", "Loft", "Tokyu Hands"],
  };
  return [...new Set([...brandStore, ...(byCat[g.category] ?? byCat.other!)])];
}

/** Best home listing to compare against: the same chain first, then a shop you can walk into, then the cheapest. */
function autoPick(hits: PriceHit[]): PriceHit | null {
  const exact = hits.filter((h) => h.matchTier === "exact");
  const pool = exact.length ? exact : hits;
  const byPrice = [...pool].sort((a, b) => a.price - b.price);
  return pool.find((h) => h.sameStore) ?? byPrice.find((h) => h.storeType === "store") ?? byPrice[0] ?? null;
}


export function ResultScreen({ initial, notice, photoUrl, existing, yen: knownYen, onClose }: Props) {
  const { api, settings, online } = useApp();
  const home = settings.homeCurrency;
  const [guess, setGuess] = useState(existing?.userCorrectedGuess ?? existing?.guess ?? initial);
  const [searchGuess, setSearchGuess] = useState(guess);
  const startYen = existing?.jpPriceJpy ?? knownYen ?? initial.tagPriceYen;
  const [yen, setYen] = useState(startYen != null ? String(startYen) : "");
  const [homeText, setHomeText] = useState(existing?.homePrice != null ? String(existing.homePrice) : "");
  const [homeFrom, setHomeFrom] = useState<{ shop: string; auto: boolean } | null>(existing?.homeShop ? { shop: existing.homeShop, auto: false } : null);
  const [taxFree, setTaxFree] = useState(true);
  const [store, setStore] = useState(existing?.store ?? "");
  const [hits, setHits] = useState<Remote<PriceHit[]>>({ state: "loading" });
  const [homeHits, setHomeHits] = useState<Remote<PriceHit[]>>({ state: "loading" });
  const [similar, setSimilar] = useState<Remote<SimilarItem[]> | null>(null);
  const [panel, setPanel] = useState<Panel>("sg");
  // The keypad only opens when the photo didn't show a price.
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [tagCam, setTagCam] = useState(false);
  const [tagBusy, setTagBusy] = useState(false);
  const [outlets, setOutlets] = useState<null | { shop: string; country: "sg" | "jp"; price: { amount: number; currency: string } | null; url: string | null }>(null);
  const [packshot, setPackshot] = useState<string | null>(null);
  const [nearby, setNearby] = useState(false);
  const [liked, setLikedState] = useState(existing?.liked ?? false);
  const [place, setPlace] = useState<Place | null>(existing?.place ?? null);
  const id = useRef(existing?.id ?? crypto.randomUUID());
  const { result: rate } = useRate();

  useEffect(() => {
    let live = true;
    setHits({ state: "loading" });
    setHomeHits({ state: "loading" });
    setSimilar(null);
    const q = searchGuess.searchQuery || searchGuess.name;
    api.jpPrices({ query: q, queryJa: searchGuess.searchQueryJa, brand: searchGuess.brand })
      .then((d) => live && setHits({ state: "ok", data: d.filter((h) => h.currency === "JPY") }))
      .catch((e) => live && setHits({ state: "error", message: describeError(e) }));
    api.sgPrices({ query: q, brand: searchGuess.brand, category: searchGuess.category, store: store.trim() || undefined })
      .then((d) => live && setHomeHits({ state: "ok", data: d.filter((h) => h.currency === home) }))
      .catch((e) => live && setHomeHits({ state: "error", message: describeError(e) }));
    return () => { live = false; };
  }, [api, searchGuess, online, home]);

  useEffect(() => {
    if (existing?.imageUrl) return;
    let live = true;
    api.productImage(searchGuess.searchQuery || searchGuess.name).then((r) => live && setPackshot(r.url)).catch(() => undefined);
    return () => { live = false; };
  }, [api, searchGuess]);

  const findSimilar = () => {
    setSimilar({ state: "loading" });
    api.similar({ guess: searchGuess, store: store.trim() || undefined })
      .then((d) => setSimilar({ state: "ok", data: d.filter((x) => x.hit.currency === home) }))
      .catch((e) => setSimilar({ state: "error", message: describeError(e) }));
  };
  const noLocalMatch = homeHits.state === "ok" && !homeHits.data.length;
  useEffect(() => {
    if (noLocalMatch && similar === null) { findSimilar(); setPanel("similar"); }
  }, [noLocalMatch]);
  useEffect(() => { if (panel === "similar" && similar === null) findSimilar(); }, [panel]);

  // Home price: a price the user saved before, else the best local listing. Typed prices always win.
  useEffect(() => {
    if (homeText) return;
    let live = true;
    getHomePrice(guess).then((p) => {
      if (live && p && p.currency === home && !homeText) { setHomeText(String(p.amount)); setHomeFrom({ shop: `Saved ${shortDate(p.at)}`, auto: true }); }
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (homeHits.state !== "ok" || (homeText && !homeFrom?.auto)) return;
    const best = autoPick(homeHits.data);
    if (best) { setHomeText(String(best.price)); setHomeFrom({ shop: best.shop, auto: true }); }
  }, [homeHits]);


  const jpYen = parseAmount(yen);
  const homePrice = parseAmount(homeText);
  const fx = rate?.rate.rate ?? null;
  const result = useMemo(() => compare({ jpYen, homePrice, jpyToHome: fx, taxFreeRate: taxFree ? settings.taxFreeRate : 0 }), [jpYen, homePrice, fx, taxFree, settings.taxFreeRate]);
  const hereHome = result.effectiveJpHome ?? (jpYen != null && fx ? jpYen * fx : null);

  const listingImage = useMemo(() => {
    const all = [...(hits.state === "ok" ? hits.data : []), ...(homeHits.state === "ok" ? homeHits.data : [])];
    return all.find((h) => h.matchTier === "exact" && h.imageUrl)?.imageUrl ?? all.find((h) => h.imageUrl)?.imageUrl ?? null;
  }, [hits, homeHits]);
  const imageUrl = existing?.imageUrl ?? packshot ?? listingImage;

  // Every check is history: saved (upsert) shortly after anything changes.
  useEffect(() => {
    const t = setTimeout(() => {
      putScan({
        id: id.current, at: existing?.at ?? new Date().toISOString(), guess: existing?.guess ?? initial, jpPriceJpy: jpYen, homePrice,
        verdict: result.verdict, userCorrectedGuess: sameGuess(existing?.guess ?? initial, guess) ? null : guess,
        store: store.trim() || null, place, imageUrl, homeShop: homeFrom?.shop ?? null, liked,
      }).catch(() => undefined);
    }, 600);
    return () => clearTimeout(t);
  }, [jpYen, homePrice, result.verdict, guess, store, place, imageUrl, homeFrom, liked]);

  const toggleLike = () => {
    navigator.vibrate?.(8);
    setLikedState((v) => !v);
    setLiked(id.current, !liked).catch(() => undefined);
  };
  const useHome = (price: number, shop: string) => { setHomeText(String(price)); setHomeFrom({ shop, auto: false }); };

  const saving = result.savingHome;
  // Cheapest exact match elsewhere in Japan.
  const jpLow = useMemo(() => {
    if (hits.state !== "ok") return null;
    return [...hits.data].filter((h) => h.matchTier === "exact").sort((a, b) => a.price - b.price)[0] ?? null;
  }, [hits]);
  const inShop = !knownYen || !!store; // opened from Deals, you are not in a shop yet
  const lowerElsewhere = inShop && jpLow && jpYen != null && jpLow.price < jpYen * 0.95 ? jpLow : null;
  const readTag = async (b64: string) => {
    setTagCam(false);
    setTagBusy(true);
    try {
      const g = await api.identify({ images: [b64], text: `Price tag for ${[guess.brand, guess.name].filter(Boolean).join(" ")}` });
      if (g.tagPriceYen != null) setYen(String(g.tagPriceYen));
      else setSheet("yen");
    } catch {
      setSheet("yen");
    } finally {
      setTagBusy(false);
    }
  };
  const lowConfidence = guess.confidence > 0 && guess.confidence < 0.6;
  const openShop = (shop: string, country: "sg" | "jp", price: { amount: number; currency: string } | null) => setOutlets({ shop, country, price, url: null });

  // Both prices in the home currency, for the bars.
  const jpHome = hereHome;
  const top = Math.max(jpHome ?? 0, homePrice ?? 0) || 1;
  const jpWins = jpHome != null && homePrice != null && result.verdict === "buy-in-japan";
  const sgWins = jpHome != null && homePrice != null && result.verdict === "buy-at-home";
  const ready = jpHome != null && homePrice != null && fx != null;
  const name = [guess.brand, guess.name].filter(Boolean).join(" ");
  const sgTiles = homeHits.state === "ok" ? dedupe(homeHits.data.map((h) => ({ key: h.url + h.shop + h.price, shop: h.shop, price: h.price, currency: h.currency, walkIn: h.storeType === "store", href: h.url }))) : [];
  const jpTiles = hits.state === "ok" ? dedupe(hits.data.map((h) => ({ key: h.url + h.shop + h.price, shop: h.shop, price: h.price, currency: "JPY", walkIn: h.storeType === "store", href: h.url }))) : [];

  // Warm the branch map while the person reads the price: library, style and the first few shops' branches.
  useEffect(() => {
    if (!sgTiles.length) return;
    void import("maplibre-gl"); void import("maplibre-gl/dist/maplibre-gl.css");
    sgTiles.filter((t) => t.walkIn).slice(0, 3).forEach((t) => prefetchOutlets(api, t.shop, "sg"));
  }, [homeHits.state]);

  return (
    <div className="screen result" style={{ zIndex: 35 }}>
      <div className="stage" style={{ background: tintFor(guess.category) }}>
        <div className="topbar">
          <button className="roundbtn" onClick={onClose} aria-label="Back">{Icon.back}</button>
          <button className="roundbtn" onClick={toggleLike} aria-pressed={liked} aria-label={liked ? "Remove from saved" : "Save"}>{liked ? Icon.heartFill : Icon.heart}</button>
        </div>
        <div className="photo">
          {imageUrl || listingImage ? <ProductPic src={[imageUrl, listingImage]} alt={guess.name} /> : photoUrl ? <img className="cover" src={photoUrl} alt="" /> : <ProductPic src={null} />}
        </div>
      </div>

      <div className="body">
        {notice && <p className="banner warn" role="status">{notice}</p>}
        <div className="pname">
          <h2>{name || "Name it"}</h2>
          <button className={`edit${lowConfidence || (initial.confidence === 0 && !existing) ? " warn" : ""}`} onClick={() => setSheet("edit")} aria-label="Edit product">{Icon.pencil}</button>
        </div>

        <div className="verdict" aria-live="polite">
          {jpYen == null ? (
            <>
              <div className="q">{tagBusy ? "Reading tag…" : "Price here?"}</div>
              <div className="pair">
                <button className="round solid" disabled={tagBusy} onClick={() => setTagCam(true)} aria-label="Snap the price tag">{Icon.camera}</button>
                <button className="round" disabled={tagBusy} onClick={() => setSheet("yen")} aria-label="Type the price">{Icon.keypad}</button>
              </div>
            </>
          ) : !ready ? (
            <>
              <div className="q">{homePrice == null ? (homeHits.state === "loading" ? "Checking Singapore…" : "No Singapore price") : "No rate yet"}</div>
              {homePrice == null && homeHits.state !== "loading" && <div className="pair"><button className="round" onClick={() => setSheet("home")} aria-label="Add Singapore price">{Icon.keypad}</button></div>}
            </>
          ) : result.verdict === "close" ? (
            <>
              <div className="big num">≈</div>
              <div className="what">About the same</div>
            </>
          ) : (
            <>
              <div className="big num"><mark>{money(Math.abs(saving ?? 0), home)}</mark></div>
              <div className="what">{jpWins ? "Cheaper in Japan" : "Cheaper in Singapore"}<span className="badge">{Math.round((Math.abs(saving ?? 0) / homePrice!) * 100)}%</span></div>
              {lowerElsewhere && jpWins !== sgWins && (
                <button className="alt" onClick={() => setPanel("jp")}>{Icon.tag}{money(lowerElsewhere.price, "JPY")} · {shortShop(lowerElsewhere.shop)}</button>
              )}
            </>
          )}
        </div>

        <div className="duel">
          <button className={`side${jpWins ? " win" : ""}`} onClick={() => setSheet("yen")}>
            <span className="lab">{store ? shortShop(store) : "Japan"}</span>
            <span className="amt num">{jpHome != null ? <mark>{money(jpHome, home)}</mark> : jpYen != null ? money(jpYen, "JPY") : <span className="add">Add</span>}</span>
            {jpYen != null && <span className="loc num">{money(jpYen, "JPY")}</span>}
          </button>
          <button className={`side r${sgWins ? " win" : ""}`} onClick={() => setSheet("home")}>
            <span className="lab">Singapore</span>
            <span className="amt num">{homePrice != null ? <mark>{money(homePrice, home)}</mark> : homeHits.state === "loading" ? "…" : <span className="add">Add</span>}</span>
          </button>
          {ready && (
            <div className="scale" aria-hidden>
              <i className="line" />
              <i className="gap" style={{ left: `${Math.min(jpHome!, homePrice!) / top * 100}%`, width: `${Math.abs(jpHome! - homePrice!) / top * 100}%` }} />
              <i className={`dot${jpWins ? " win" : ""}`} style={{ left: `${(jpHome! / top) * 100}%` }}><b>JP</b></i>
              <i className={`dot${sgWins ? " win" : ""}`} style={{ left: `${(homePrice! / top) * 100}%` }}><b>SG</b></i>
            </div>
          )}
        </div>
        {jpYen != null && <div className="taxrow"><Toggle on={taxFree} onChange={setTaxFree}>Tax-free</Toggle></div>}

        <div className="seg mode wide" role="tablist">
          <button role="tab" aria-selected={panel === "sg"} onClick={() => setPanel("sg")}>Singapore</button>
          <button role="tab" aria-selected={panel === "jp"} onClick={() => setPanel("jp")}>Japan</button>
          <button role="tab" aria-selected={panel === "similar"} onClick={() => setPanel("similar")}>Similar</button>
          <button aria-label="Shops near me" style={{ marginLeft: "auto" }} onClick={() => setNearby(true)}><span style={{ display: "inline-grid", width: 22, height: 22 }}>{Icon.pin}</span></button>
        </div>

        {panel === "sg" && (
          <Strip loading={homeHits.state === "loading"} error={homeHits.state === "error"} empty="No Singapore shops list this">
            {sgTiles.map((t) => {
              const on = homeFrom?.shop === t.shop && homePrice === t.price;
              return (
                <button key={t.key} className={`tile press${on ? " on" : ""}`} onClick={() => { navigator.vibrate?.(6); useHome(t.price, t.shop); }}>
                  <span className="kind">{t.walkIn ? Icon.store : Icon.globe}</span>
                  <span className="lg"><ShopLogo shop={t.shop} size={32} /></span>
                  <span className="nm">{shortShop(t.shop)}</span>
                  <span className="pr num">{money(t.price, t.currency)}</span>
                  {on && t.walkIn && <span className="go" role="button" aria-label={`${shortShop(t.shop)} branches`} onClick={(e) => { e.stopPropagation(); openShop(t.shop, "sg", { amount: t.price, currency: t.currency }); }}>{Icon.pin}</span>}
                </button>
              );
            })}
          </Strip>
        )}
        {panel === "jp" && (
          <>
            <Strip loading={false} error={false} empty="">
              {jpChains(searchGuess).map((c) => (
                <button key={c} className="tile press" onClick={() => openShop(c, "jp", null)}>
                  <span className="kind">{Icon.store}</span>
                  <span className="lg"><ShopLogo shop={c} size={32} /></span>
                  <span className="nm">{shortShop(c)}</span>
                  <span className="pr">{Icon.pin}</span>
                </button>
              ))}
            </Strip>
            <Strip loading={hits.state === "loading"} error={hits.state === "error"} empty="No other Japan prices">
              {jpTiles.map((t) => (
                <a key={t.key} className="tile press" href={t.href} target="_blank" rel="noopener noreferrer">
                  <span className="kind">{t.walkIn ? Icon.store : Icon.globe}</span>
                  <span className="lg"><ShopLogo shop={t.shop} size={32} /></span>
                  <span className="nm">{shortShop(t.shop)}</span>
                  <span className="pr num">{money(t.price, "JPY")}</span>
                </a>
              ))}
            </Strip>
          </>
        )}
        {panel === "similar" && (
          <Strip loading={similar === null || similar.state === "loading"} error={similar?.state === "error"} empty="No close alternative in Singapore">
            {similar?.state === "ok" && similar.data.map((x) => {
              const on = homeFrom?.shop === x.hit.shop && homePrice === x.hit.price;
              return (
                <button key={x.name + x.hit.shop} className={`tile item press${on ? " on" : ""}`} onClick={() => useHome(x.hit.price, x.hit.shop)}>
                  <span className="ph"><ProductPic src={x.hit.imageUrl} /></span>
                  <span className="nm">{x.brand} {x.name}</span>
                  <span className="pr num">{money(x.hit.price, x.hit.currency)}</span>
                  <span className="gap">{x.score}%</span>
                </button>
              );
            })}
          </Strip>
        )}
      </div>

      {sheet === "yen" && (
        <Sheet label="Tag price" onClose={() => setSheet(null)}>
          <div className="amount">
            <div className="lbl">Price on the tag</div>
            <div className={`big${yen ? "" : " empty"}`}>{yen ? money(Number(yen), "JPY") : "¥0"}</div>
            <div className="conv">
              <Toggle on={taxFree} onChange={setTaxFree}>Tax-free</Toggle>
              {jpYen != null && fx && <span className="toggle num" style={{ paddingRight: 14 }}>≈ {money(hereHome ?? 0, home)}</span>}
            </div>
          </div>
          <Keypad value={yen} onChange={setYen} decimals={false} />
          <button className="btn primary block" style={{ marginTop: 12 }} onClick={() => setSheet(null)} disabled={!yen}>Compare</button>
        </Sheet>
      )}
      {sheet === "home" && (
        <Sheet label="Singapore price" onClose={() => setSheet(null)}>
          <div className="amount">
            <div className="lbl">{homeFrom ? `From ${shortShop(homeFrom.shop)}` : "Price in Singapore"}</div>
            <div className={`big${homeText ? "" : " empty"}`}>{homeText ? `S$${homeText}` : "S$0"}</div>
          </div>
          <Keypad value={homeText} onChange={(v) => { setHomeText(v); setHomeFrom(null); }} decimals />
          <button className="btn primary block" style={{ marginTop: 12 }} disabled={homePrice == null}
            onClick={() => { if (homePrice != null && !homeFrom) saveHomePrice(guess, homePrice, home).catch(() => undefined); setSheet(null); }}>Done</button>
        </Sheet>
      )}
      {sheet === "edit" && (
        <EditSheet guess={guess} store={store} onClose={() => setSheet(null)}
          onSave={(g, s) => { setGuess(g); setStore(s); setSearchGuess(g); setHomeFrom(null); setHomeText(""); setSheet(null); }} />
      )}
      {tagCam && <CameraView onClose={() => setTagCam(false)} onPhoto={(b64) => void readTag(b64)} status="Point at the price tag" />}
      {outlets && (
        <OutletsView shop={outlets.shop} country={outlets.country} price={outlets.price} near={place} onClose={() => setOutlets(null)} />
      )}
      {nearby && (
        <NearbyView guess={searchGuess} onPlace={setPlace} onClose={() => setNearby(false)} />
      )}
    </div>
  );
}

interface TileData { key: string; shop: string; price: number; currency: string; walkIn: boolean; href: string }

/** Same shop at the same price once, shops you can walk into first, then cheapest. */
function dedupe(items: TileData[]): TileData[] {
  const seen = new Set<string>();
  return items
    .filter((r) => { const k = `${shortShop(r.shop)}|${r.price}`; return seen.has(k) ? false : (seen.add(k), true); })
    .sort((a, b) => Number(!a.walkIn) - Number(!b.walkIn) || a.price - b.price)
    .slice(0, 14);
}

function Strip({ loading, error, empty, children }: { loading: boolean; error: boolean; empty: string; children: React.ReactNode }) {
  if (loading) return <div className="strip">{[0, 1, 2, 3].map((i) => <div key={i} className="tile sk" />)}</div>;
  if (error) return <p className="empty-strip">Unavailable</p>;
  const n = Array.isArray(children) ? (children as unknown[]).flat().filter(Boolean).length : children ? 1 : 0;
  if (!n) return empty ? <p className="empty-strip">{empty}</p> : null;
  return <div className="strip">{children}</div>;
}

function EditSheet({ guess, store, onSave, onClose }: { guess: ProductGuess; store: string; onSave: (g: ProductGuess, store: string) => void; onClose: () => void }) {
  const [brand, setBrand] = useState(guess.brand ?? "");
  const [name, setName] = useState(guess.name);
  const [category, setCategory] = useState(guess.category);
  const [shop, setShop] = useState(store);
  const p = guess.profile;
  const facts = [p.form, p.finish, p.purpose, ...p.materials, ...p.keyIngredients.slice(0, 4), ...p.claims].filter(Boolean) as string[];
  return (
    <Sheet label="Edit product" onClose={onClose}>
      <h3>What is it?</h3>
      <div className="field"><label htmlFor="eb">Brand</label><input id="eb" className="input" value={brand} onChange={(e) => setBrand(e.target.value)} autoComplete="off" /></div>
      <div className="field"><label htmlFor="en">Product</label><input id="en" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></div>
      <div className="field"><span className="label">Category</span>
        <div className="chips">{Category.options.map((c) => <button key={c} className="chip" aria-pressed={category === c} onClick={() => setCategory(c)}>{CATEGORY_LABEL[c]}</button>)}</div>
      </div>
      <div className="field"><label htmlFor="es">Shop you're in</label>
        <input id="es" className="input" value={shop} onChange={(e) => setShop(e.target.value)} placeholder="Sephora, Uniqlo, Matsukiyo…" autoComplete="off" />
      </div>
      {facts.length > 0 && <div className="why" style={{ margin: "0 4px 16px" }}>{facts.map((f) => <span key={f}>{f}</span>)}</div>}
      <button className="btn primary block" disabled={!name.trim()} onClick={() => onSave({ ...guess, brand: brand.trim() || null, name: name.trim(), category, searchQuery: [brand.trim(), name.trim()].filter(Boolean).join(" "), searchQueryJa: name.trim() === guess.name ? guess.searchQueryJa : null }, shop.trim())}>
        Search again
      </button>
    </Sheet>
  );
}
