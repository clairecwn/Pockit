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
  [/rakuten|楽天/i, "rakuten.co.jp"], [/yahoo|ヤフー/i, "shopping.yahoo.co.jp"], [/bic\s*camera|ビックカメラ/i, "www.biccamera.com"],
  [/yodobashi|ヨドバシ/i, "www.yodobashi.com"], [/matsu?kiyo|マツモトキヨシ|マツキヨ/i, "www.matsukiyo.co.jp"], [/sundrug|サンドラッグ/i, "sundrug-online.com"],
  [/@cosme|アットコスメ/i, "www.cosme.net"], [/loft|ロフト/i, "loft.co.jp"], [/plaza|プラザ/i, "plazastyle.com"], [/tokyu\s*hands|hands|ハンズ/i, "hands.net"],
  [/daikoku|ダイコク/i, "daikokudrug.com"], [/welcia|ウエルシア/i, "welcia.co.jp"], [/sugi|スギ薬局/i, "sugi-net.jp"], [/tsuruha|ツルハ/i, "tsuruha.co.jp"],
  [/kojima|コジマ/i, "kojima.net"], [/edion|エディオン/i, "edion.com"], [/qoo10/i, "qoo10.sg"],
  [/wamazing/i, "wamazing.jp"], [/lohaco/i, "lohaco.yahoo.co.jp"], [/costco/i, "costco.co.jp"], [/cainz|カインズ/i, "cainz.com"],
  [/ana mall/i, "anamall.jp"], [/isehan|伊勢半/i, "isehan.co.jp"], [/rakuma|ラクマ/i, "fril.jp"], [/mercari|メルカリ/i, "jp.mercari.com"],
  [/cocokara|ココカラ/i, "cocokarafine.co.jp"], [/yamada|ヤマダ/i, "yamada-denki.jp"], [/abc-?mart/i, "abc-mart.net"], [/daimaru|大丸/i, "daimaru.co.jp"],
  [/ntuc|fairprice/i, "fairprice.com.sg"], [/metro/i, "metro.com.sg"], [/robinsons/i, "robinsons.com.sg"], [/stylevana/i, "stylevana.com"],
  [/yesstyle/i, "yesstyle.com"], [/olive young/i, "oliveyoung.com"], [/unity/i, "unity.com.sg"], [/mustafa/i, "mustafa.com.sg"],
];

const DOMAIN_LIKE = /^(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i;

/** The shop's own website: from Maps when we have it, else known chains, else a name that already is a domain. */
export function shopDomain(shop: string, website?: string | null): string | null {
  if (website) {
    try {
      return new URL(website).hostname.replace(/^www\./, "");
    } catch {
      // fall through
    }
  }
  return DOMAINS.find(([re]) => re.test(shop))?.[1] ?? shop.trim().match(DOMAIN_LIKE)?.[1] ?? null;
}

export function shopLogoUrl(shop: string, website?: string | null): string | null {
  const d = shopDomain(shop, website);
  return d ? `https://www.google.com/s2/favicons?domain=${d}&sz=128` : null;
}

/** "Guardian Health & Beauty" -> "Guardian"; drops country suffixes and marketplace store names. */
export function shortShop(shop: string): string {
  const domain = shop.trim().match(DOMAIN_LIKE)?.[1];
  if (domain) return domain.split(".")[0]!.replace(/^./, (c) => c.toUpperCase()); // "challenger.sg" -> "Challenger"
  return shop.replace(/\s*(singapore|sg|japan|official( store)?|online( store)?|公式.*|オンライン.*)$/i, "").replace(/\s+-\s+.*$/, "").trim() || shop;
}
