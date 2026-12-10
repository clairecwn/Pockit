import type { PriceHit } from "@pockit/shared";

// Japanese merchant names as Google Shopping reports them -> the English name a visitor would recognise.
// kind "store": a chain you can walk into in Japan. Marketplaces keep only the marketplace name, not the seller.
const KNOWN: { re: RegExp; en: string; kind: "store" | "online" }[] = [
  { re: /^amazon/i, en: "Amazon Japan", kind: "online" },
  { re: /^yahoo!?\s*ショッピング|^yahoo!? shopping/i, en: "Yahoo! Shopping", kind: "online" },
  { re: /^楽天ラクマ/, en: "Rakuma", kind: "online" },
  { re: /^楽天|rakuten/i, en: "Rakuten", kind: "online" },
  { re: /qoo10/i, en: "Qoo10", kind: "online" },
  { re: /メルカリ|mercari/i, en: "Mercari", kind: "online" },
  { re: /lohaco/i, en: "LOHACO", kind: "online" },
  { re: /マツモトキヨシ|マツキヨ|matsukiyo/i, en: "Matsumoto Kiyoshi", kind: "store" },
  { re: /ココカラ|cocokara/i, en: "Cocokara Fine", kind: "store" },
  { re: /サンドラッグ|sundrug/i, en: "Sundrug", kind: "store" },
  { re: /ウエルシア|welcia/i, en: "Welcia", kind: "store" },
  { re: /ツルハ|tsuruha/i, en: "Tsuruha Drug", kind: "store" },
  { re: /スギ薬局|sugi/i, en: "Sugi Pharmacy", kind: "store" },
  { re: /ダイコク|daikoku/i, en: "Daikoku Drug", kind: "store" },
  { re: /ドン・?キホーテ|don ?quijote|donki/i, en: "Don Quijote", kind: "store" },
  { re: /アットコスメ|@cosme/i, en: "@cosme", kind: "store" },
  { re: /ロフト|^loft/i, en: "LOFT", kind: "store" },
  { re: /プラザ|^plaza/i, en: "PLAZA", kind: "store" },
  { re: /ハンズ|tokyu hands|^hands/i, en: "Hands", kind: "store" },
  { re: /カインズ|cainz/i, en: "Cainz", kind: "store" },
  { re: /ビックカメラ|bic ?camera/i, en: "Bic Camera", kind: "store" },
  { re: /ヨドバシ|yodobashi/i, en: "Yodobashi Camera", kind: "store" },
  { re: /ヤマダ|yamada/i, en: "Yamada Denki", kind: "store" },
  { re: /エディオン|edion/i, en: "EDION", kind: "store" },
  { re: /コジマ|kojima/i, en: "Kojima", kind: "store" },
  { re: /ユニクロ|uniqlo/i, en: "Uniqlo", kind: "store" },
  { re: /ジーユー|^gu\b/i, en: "GU", kind: "store" },
  { re: /無印|muji/i, en: "Muji", kind: "store" },
  { re: /abc-?マート|abc-?mart/i, en: "ABC-Mart", kind: "store" },
  { re: /伊勢丹|isetan/i, en: "Isetan", kind: "store" },
  { re: /高島屋|takashimaya/i, en: "Takashimaya", kind: "store" },
  { re: /大丸|daimaru/i, en: "Daimaru", kind: "store" },
  { re: /アシックス|asics/i, en: "ASICS", kind: "store" },
  { re: /オニツカ|onitsuka/i, en: "Onitsuka Tiger", kind: "store" },
];

const JAPANESE = /[぀-ヿ㐀-鿿]/;
export const hasJapanese = (s: string) => JAPANESE.test(s);

export function knownJpShop(shop: string): { en: string; kind: "store" | "online" } | null {
  const k = KNOWN.find((x) => x.re.test(shop));
  return k ? { en: k.en, kind: k.kind } : null;
}

/**
 * Put shop names and titles into English. Known chains come from the table; anything else still in Japanese goes to
 * `translate` in one batch. If that fails the Japanese text stays rather than the listing being dropped.
 */
export async function englishJpHits(hits: PriceHit[], translate?: (texts: string[]) => Promise<string[]>): Promise<PriceHit[]> {
  const out = hits.map((h) => {
    const k = knownJpShop(h.shop);
    return k ? { ...h, shop: k.en, storeType: k.kind } : { ...h, storeType: h.storeType ?? ("online" as const) };
  });
  const pending = [...new Set(out.flatMap((h) => [h.shop, h.title]).filter(hasJapanese))].slice(0, 60);
  if (!pending.length || !translate) return out;
  try {
    const en = await translate(pending);
    const map = new Map(pending.map((p, i) => [p, en[i] ?? p]));
    return out.map((h) => ({ ...h, shop: map.get(h.shop) ?? h.shop, title: map.get(h.title) ?? h.title }));
  } catch {
    return out;
  }
}
