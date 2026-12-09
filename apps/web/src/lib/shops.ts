// Known shop names -> their website, so a listing can show the shop's real logo.
// Anything unknown falls back to a monogram, never a guessed logo.
const DOMAINS: [RegExp, string][] = [
  [/sephora/i, "sephora.sg"], [/guardian/i, "guardian.com.sg"], [/watsons/i, "watsons.com.sg"], [/shopee/i, "shopee.sg"],
  [/lazada/i, "lazada.sg"], [/zalora/i, "zalora.sg"], [/amazon.*(jp|co\.jp|japan)|アマゾン/i, "amazon.co.jp"], [/amazon/i, "amazon.sg"],
  [/uniqlo|ユニクロ/i, "uniqlo.com"], [/\bgu\b|ジーユー/i, "gu-global.com"], [/muji|無印/i, "muji.com"], [/don\s*don\s*donki/i, "dondondonki.com"],
  [/don\s*quijote|donki|ドン・キホーテ/i, "donki.com"], [/onitsuka/i, "onitsukatiger.com"], [/asics|アシックス/i, "asics.com"], [/nike/i, "nike.com"],
  [/adidas/i, "adidas.com"], [/new balance/i, "newbalance.com"], [/salomon/i, "salomon.com"], [/jd sports/i, "jdsports.com.sg"],
  [/foot\s*locker/i, "footlocker.sg"], [/decathlon/i, "decathlon.sg"], [/charles\s*&?\s*keith/i, "charleskeith.com"], [/pedro/i, "pedroshoes.com"],
  [/love\s*bonito/i, "lovebonito.com"], [/cotton\s*on/i, "cottonon.com"], [/zara/i, "zara.com"], [/h&m|\bhm\b/i, "hm.com"],
  [/isetan|伊勢丹/i, "isetan.mistore.jp"], [/takashimaya|高島屋/i, "takashimaya.com.sg"], [/tangs/i, "tangs.com"], [/challenger/i, "challenger.sg"],
  [/courts/i, "courts.com.sg"], [/harvey norman/i, "harveynorman.com.sg"], [/gain city/i, "gaincity.com"], [/best denki/i, "bestdenki.com.sg"],
  [/apple/i, "apple.com"], [/fairprice/i, "fairprice.com.sg"], [/kinokuniya|紀伊國屋/i, "kinokuniya.com.sg"], [/ishopchangi/i, "ishopchangi.com"],
  [/rakuten|楽天/i, "rakuten.co.jp"], [/yahoo|ヤフー/i, "shopping.yahoo.co.jp"], [/bic\s*camera|ビックカメラ/i, "biccamera.com"],
  [/yodobashi|ヨドバシ/i, "yodobashi.com"], [/matsu?kiyo|マツモトキヨシ|マツキヨ/i, "matsukiyococokara-online.com"], [/sundrug|サンドラッグ/i, "sundrug-online.com"],
  [/@cosme|アットコスメ/i, "cosme.com"], [/loft|ロフト/i, "loft.co.jp"], [/plaza|プラザ/i, "plazastyle.com"], [/tokyu\s*hands|hands|ハンズ/i, "hands.net"],
  [/daikoku|ダイコク/i, "daikokudrug.com"], [/welcia|ウエルシア/i, "welcia.co.jp"], [/sugi|スギ薬局/i, "sugi-net.jp"], [/tsuruha|ツルハ/i, "tsuruha.co.jp"],
  [/kojima|コジマ/i, "kojima.net"], [/edion|エディオン/i, "edion.com"], [/qoo10/i, "qoo10.sg"],
];

export function shopDomain(shop: string): string | null {
  return DOMAINS.find(([re]) => re.test(shop))?.[1] ?? null;
}

export function shopLogoUrl(shop: string): string | null {
  const d = shopDomain(shop);
  return d ? `https://www.google.com/s2/favicons?domain=${d}&sz=64` : null;
}

/** "Guardian Health & Beauty" -> "Guardian"; drops country suffixes and marketplace store names. */
export function shortShop(shop: string): string {
  return shop.replace(/\s*(singapore|sg|japan|official( store)?|online( store)?|公式.*|オンライン.*)$/i, "").replace(/\s+-\s+.*$/, "").trim() || shop;
}
