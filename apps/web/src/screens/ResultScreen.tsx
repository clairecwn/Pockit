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
import { getHomePrice, listSightings, putScan, saveHomePrice, setLiked, type Sighting } from "../lib/db";
import { money, parseAmount, shortDate } from "../lib/format";
import { shortShop } from "../lib/shops";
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
  const [yenFrom] = useState(existing ? null : knownYen != null ? "Typical Japan price" : initial.tagPriceYen != null ? "Read from the tag" : null);
  const [homeText, setHomeText] = useState(existing?.homePrice != null ? String(existing.homePrice) : "");
  const [homeFrom, setHomeFrom] = useState<{ shop: string; auto: boolean } | null>(existing?.homeShop ? { shop: existing.homeShop, auto: false } : null);
  const [taxFree, setTaxFree] = useState(true);
  const [store, setStore] = useState(existing?.store ?? "");
  const [hits, setHits] = useState<Remote<PriceHit[]>>({ state: "loading" });
  const [homeHits, setHomeHits] = useState<Remote<PriceHit[]>>({ state: "loading" });
  const [similar, setSimilar] = useState<Remote<SimilarItem[]> | null>(null);
  const [panel, setPanel] = useState<Panel>("sg");
  const [showAll, setShowAll] = useState(false);
  // The keypad only opens when the photo didn't show a price.
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [tagCam, setTagCam] = useState(false);
  const [tagBusy, setTagBusy] = useState(false);
  const [outlets, setOutlets] = useState<null | { shop: string; country: "sg" | "jp"; price: { amount: number; currency: string } | null; url: string | null }>(null);
  const [packshot, setPackshot] = useState<string | null>(null);
  const [nearby, setNearby] = useState(false);
  const [liked, setLikedState] = useState(existing?.liked ?? false);
  const [place, setPlace] = useState<Place | null>(existing?.place ?? null);
  const [sightings, setSightings] = useState<Sighting[]>([]);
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

  useEffect(() => { listSightings(guess, id.current).then(setSightings).catch(() => undefined); }, [guess.name, guess.brand]);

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
  // Cheapest exact match elsewhere in Japan (online prices include tax, so no tax-free here).
  const jpLow = useMemo(() => {
    if (hits.state !== "ok") return null;
    return [...hits.data].filter((h) => h.matchTier === "exact").sort((a, b) => a.price - b.price)[0] ?? null;
  }, [hits]);
  const inShop = !knownYen || !!store; // opened from Deals, you are not in a shop yet
  const lowerElsewhere = inShop && jpLow && jpYen != null && jpLow.price < jpYen * 0.95 ? jpLow : null;
  const verdictText = ((): { w: string; s: string | null; tone: string } => {
    if (jpYen == null) return { w: "What does it cost here?", s: null, tone: "ask" };
    if (homePrice == null) return { w: homeHits.state === "loading" ? "Checking Singapore prices" : "No Singapore price found", s: homeHits.state === "loading" ? null : "Add one below to compare", tone: "wait" };
    if (!fx) return { w: "No exchange rate yet", s: "Connect once to get it", tone: "wait" };
    const elsewhere = lowerElsewhere ? `${money(lowerElsewhere.price, "JPY")} at ${shortShop(lowerElsewhere.shop)}` : null;
    if (result.verdict === "buy-in-japan") return lowerElsewhere
      ? { w: "Cheaper in Japan, but not at this shop", s: `${elsewhere}. Here it's still ${money(saving!, home)} under Singapore`, tone: "yes" }
      : { w: "Cheaper in Japan", s: `${money(saving!, home)} less than in Singapore (${Math.round((saving! / homePrice) * 100)}%)`, tone: "yes" };
    if (result.verdict === "buy-at-home") return lowerElsewhere && lowerElsewhere.price * fx < homePrice
      ? { w: "More expensive at this shop", s: `${elsewhere} is under the Singapore price`, tone: "no" }
      : { w: "More expensive in Japan", s: `${money(-saving!, home)} more than at ${homeFrom ? shortShop(homeFrom.shop) : "home"}`, tone: "no" };
    return { w: "About the same price", s: `Within ${money(Math.abs(saving ?? 0), home)} of Singapore`, tone: "same" };
  })();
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
  const sgCount = homeHits.state === "ok" ? homeHits.data.length : 0;
  const openShop = (h: PriceHit, country: "sg" | "jp") => setOutlets({ shop: h.shop, country, price: { amount: h.price, currency: h.currency }, url: h.url });

  return (
    <div className="screen" style={{ zIndex: 35, paddingBottom: "calc(var(--safe-b) + 32px)" }}>
      <div className="topbar">
        <button className="icon-btn press" onClick={onClose} aria-label="Back">{Icon.back}</button>
        <button className="icon-btn press" onClick={toggleLike} aria-pressed={liked} aria-label={liked ? "Remove from wishlist" : "Add to wishlist"}>{liked ? Icon.heartFill : Icon.heart}</button>
      </div>
      {notice && <p className="banner warn" role="status" style={{ marginTop: 8 }}>{notice}</p>}

      <div className="prod">
        <div className="pic">
          {imageUrl || listingImage ? <ProductPic src={[imageUrl, listingImage]} alt={guess.name} /> : photoUrl ? <img className="cover" src={photoUrl} alt="" /> : <ProductPic src={null} />}
        </div>
        <h2>{[guess.brand, guess.name].filter(Boolean).join(" ")}</h2>
        <button className={`edit${lowConfidence || initial.confidence === 0 ? " warn" : ""}`} onClick={() => setSheet("edit")}>
          {lowConfidence ? "Check the name" : initial.confidence === 0 && !existing ? "Name it" : [store || null, CATEGORY_LABEL[guess.category]].filter(Boolean).join(" · ")}
          <span style={{ width: 16, height: 16, display: "inline-grid" }}>{Icon.pencil}</span>
        </button>
      </div>

      <div className={`verdict ${verdictText.tone}`} aria-live="polite">
        <div className="w">{verdictText.w}</div>
        {verdictText.s && <div className="s num">{verdictText.s}</div>}
        {jpYen == null && (
          <div className="askprice">
            <p>{tagBusy ? "Reading the tag" : existing || knownYen != null ? "Add the price to compare" : "No price tag in your photos"}</p>
            <button className="btn primary" disabled={tagBusy} onClick={() => setTagCam(true)}>{Icon.camera}Snap the price tag</button>
            <button className="btn" disabled={tagBusy} onClick={() => setSheet("yen")}>Type it</button>
          </div>
        )}
      </div>

      <div className="compare">
        <button className="row press" onClick={() => setSheet("yen")}>
          <span className="k">{store ? shortShop(store) : knownYen != null && !existing ? "Japan" : "Here"}</span>
          <span className="v num">{jpYen != null ? money(jpYen, "JPY") : <em>Add price</em>}</span>
          <span className="n num">{hereHome != null ? `≈ ${money(hereHome, home)}${taxFree ? " tax-free" : ""}${yenFrom ? ` · ${yenFrom.toLowerCase()}` : ""}` : "Tap to add"}</span>
        </button>
        <button className="row press" onClick={() => setSheet("home")}>
          <span className="k">Singapore</span>
          <span className="v num">{homePrice != null ? money(homePrice, home) : homeHits.state === "loading" ? "…" : <em>Add price</em>}</span>
          <span className="n">{homeFrom ? shortShop(homeFrom.shop) : homeHits.state === "loading" ? "Checking shops" : "No listing found"}</span>
        </button>
      </div>

      <div className="seg wide" style={{ marginTop: 28 }} role="tablist">
        <button role="tab" aria-selected={panel === "sg"} onClick={() => { setPanel("sg"); setShowAll(false); }}>Singapore{sgCount > 0 && <span className="n"> {sgCount}</span>}</button>
        <button role="tab" aria-selected={panel === "jp"} onClick={() => { setPanel("jp"); setShowAll(false); }}>Japan</button>
        <button role="tab" aria-selected={panel === "similar"} onClick={() => { setPanel("similar"); setShowAll(false); }}>Similar</button>
        <button onClick={() => setNearby(true)}>Nearby</button>
      </div>

      <div style={{ marginTop: 6 }}>
        {panel === "sg" && (
          <Ladder remote={homeHits} showAll={showAll} onMore={() => setShowAll(true)} empty="No Singapore shops list this. Try Similar."
            here={hereHome != null ? { price: hereHome, currency: home, label: store ? `Here · ${store}` : "Here in Japan" } : null}
            row={(h) => ({ key: h.url + h.shop + h.price, shop: h.shop, price: h.price, currency: h.currency, walkIn: h.storeType === "store",
              sub: [h.sameStore ? "Same shop" : h.storeType === "store" ? "See branches" : "Online", h.matchTier === "same-brand" ? "same brand" : null].filter(Boolean).join(" · "),
              used: homeFrom?.shop === h.shop && homePrice === h.price,
              onClick: () => { useHome(h.price, h.shop); if (h.storeType === "store") openShop(h, "sg"); }, href: h.storeType === "store" ? undefined : h.url })}
          />
        )}
        {panel === "jp" && (
          <>
          <h3 className="group">Shops that usually stock it</h3>
          <div className="ladder">
            {jpChains(searchGuess).map((c) => (
              <button key={c} className="rung press" onClick={() => setOutlets({ shop: c, country: "jp", price: null, url: null })}>
                <ShopLogo shop={c} />
                <span className="t"><b>{c}</b><small>See branches near you</small></span>
                <span className="go">{Icon.pin}</span>
              </button>
            ))}
          </div>
          <h3 className="group">Prices elsewhere in Japan</h3>
          <Ladder remote={hits} showAll={showAll} onMore={() => setShowAll(true)} empty="No other Japan prices found."
            here={jpYen != null ? { price: jpYen, currency: "JPY", label: store ? `Here · ${store}` : "Here" } : null}
            row={(h) => ({ key: h.url + h.shop + h.price, shop: h.shop, price: h.price, currency: "JPY", walkIn: h.storeType === "store",
              sub: [h.storeType === "store" ? "Find nearby" : "Online", h.matchTier === "exact" ? null : "same brand"].filter(Boolean).join(" · "),
              onClick: h.storeType === "store" ? () => openShop(h, "jp") : undefined, href: h.storeType === "store" ? undefined : h.url })}
          />
          </>
        )}
        {panel === "similar" && (
          similar === null || similar.state === "loading" ? <Skeletons /> :
          similar.state === "error" ? <p className="muted" style={{ padding: 12 }}>Couldn't load similar products. {similar.message}</p> :
          !similar.data.length ? <div className="empty"><img src="/mascot/think.webp" alt="" /><p>No close alternative sold in Singapore.</p></div> : (
            <div className="ladder">
              {similar.data.map((s) => {
                const d = hereHome != null ? s.hit.price - hereHome : null;
                return (
                  <button key={s.name + s.hit.shop} className={`rung press${homeFrom?.shop === s.hit.shop && homePrice === s.hit.price ? " used" : ""}`} onClick={() => useHome(s.hit.price, s.hit.shop)}>
                    <span className="pic"><ProductPic src={s.hit.imageUrl} /></span>
                    <span className="t">
                      <b>{s.brand} {s.name}</b>
                      <small>{s.score}% similar · {shortShop(s.hit.shop)}</small>
                      {s.matches.length > 0 && <span className="why">{s.matches.slice(0, 3).map((m) => <span key={m}>{m}</span>)}</span>}
                    </span>
                    <span className="pr"><b>{money(s.hit.price, s.hit.currency)}</b>{d != null && <small className={d > 0 ? "up" : "down"}>{d > 0 ? "+" : "−"}{money(Math.abs(d), home)}</small>}</span>
                  </button>
                );
              })}
            </div>
          )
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
        <OutletsView shop={outlets.shop} country={outlets.country} price={outlets.price} listingUrl={outlets.url} near={outlets.country === "jp" ? place : null} onClose={() => setOutlets(null)} />
      )}
      {nearby && (
        <NearbyView guess={searchGuess} hereYen={jpYen} sightings={sightings} onPlace={setPlace} onClose={() => setNearby(false)}
          elsewhereYen={hits.state === "ok" ? hits.data.filter((h) => h.matchTier === "exact").map((h) => h.price) : []} />
      )}
    </div>
  );
}

interface Row { key: string; shop: string; price: number; currency: string; sub: string; used?: boolean; href?: string; onClick?: () => void; walkIn?: boolean }

/** Every shop ranked cheapest first, with the shop you're standing in placed among them. */
function Ladder<T>({ remote, row, here, empty, showAll, onMore }: {
  remote: Remote<T[]>; row: (h: T) => Row; here: { price: number; currency: string; label: string } | null; empty: string; showAll: boolean; onMore: () => void;
}) {
  if (remote.state === "loading") return <Skeletons />;
  if (remote.state === "error") return <p className="muted" style={{ padding: 12 }}>Prices unavailable. {remote.message}</p>;
  const seen = new Set<string>();
  const rows = remote.data.map(row).filter((r) => { const k = `${shortShop(r.shop)}|${r.price}`; return seen.has(k) ? false : (seen.add(k), true); }).sort((a, b) => a.price - b.price);
  if (!rows.length) return <div className="empty"><img src="/mascot/think.webp" alt="" /><p>{empty}</p></div>;
  type Item = Row & { here?: boolean };
  const items: Item[] = [...rows];
  if (here) items.push({ key: "here", shop: here.label, price: here.price, currency: here.currency, sub: "Where you are", here: true, walkIn: true });
  // Shops you can walk into first, cheapest first; online sellers after.
  items.sort((a, b) => Number(!a.walkIn) - Number(!b.walkIn) || a.price - b.price);
  const shown = showAll ? items : items.slice(0, Math.max(5, items.findIndex((i) => i.here) + 1));
  return (
    <div className="ladder">
      {shown.map((r, i) => {
        const d = here && !r.here ? r.price - here.price : null;
        const body = (
          <>
            {r.here ? <span className="logo mono here">{Icon.pin}</span> : <ShopLogo shop={r.shop} />}
            <span className="t"><b>{r.here ? r.shop : shortShop(r.shop)}</b><small>{r.sub}</small></span>
            <span className="pr">
              <b>{money(r.price, r.currency)}</b>
              {d != null && Math.abs(d) >= (r.currency === "JPY" ? 1 : 0.01) && <small className={d > 0 ? "up" : "down"}>{d > 0 ? "+" : "−"}{money(Math.abs(d), r.currency)}</small>}
            </span>
          </>
        );
        const cls = `rung press${r.here ? " here" : ""}${r.used ? " used" : ""}${r.walkIn ? "" : " online"}`;
        const firstOnline = !r.walkIn && (i === 0 || shown[i - 1]!.walkIn);
        const el = r.href
          ? <a key={r.key} className={cls} href={r.href} target="_blank" rel="noopener noreferrer">{body}</a>
          : <button key={r.key} className={cls} onClick={r.onClick} disabled={r.here}>{body}</button>;
        return firstOnline ? [<h3 key="online-h" className="group">Online</h3>, el] : el;
      })}
      {!showAll && items.length > shown.length && <button className="more" onClick={onMore}>Show {items.length - shown.length} more</button>}
    </div>
  );
}

function Skeletons() {
  return <div className="ladder">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 64, borderRadius: 20 }} />)}</div>;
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
