import type { Category } from "@pockit/shared";

/**
 * Products visitors commonly buy in Japan. Only the names are fixed here; every price shown comes from a live
 * search in both countries, and an item is listed only when Japan comes out clearly cheaper.
 */
export interface BuyCandidate {
  brand: string;
  name: string;
  ja: string; // the query Japanese shops use
  category: Category;
  /** Lowest believable new price; cheaper listings are cases, parts or second-hand. */
  minYen?: number;
  minSgd?: number;
}

export const BUY_CANDIDATES: BuyCandidate[] = [
  { brand: "Biore", name: "UV Aqua Rich Watery Essence", ja: "ビオレUV アクアリッチ ウォータリーエッセンス", category: "skincare" },
  { brand: "Anessa", name: "Perfect UV Skincare Milk", ja: "アネッサ パーフェクトUV スキンケアミルク", category: "skincare" },
  { brand: "Hada Labo", name: "Gokujyun Hyaluronic Lotion", ja: "肌ラボ 極潤 ヒアルロン液", category: "skincare" },
  { brand: "Melano CC", name: "Vitamin C Essence", ja: "メラノCC 薬用しみ集中対策 美容液", category: "skincare" },
  { brand: "Kose", name: "Softymo Speedy Cleansing Oil", ja: "ソフティモ スピーディ クレンジングオイル", category: "skincare" },
  { brand: "Senka", name: "Perfect Whip Cleansing Foam", ja: "センカ パーフェクトホイップ", category: "skincare" },
  { brand: "Curel", name: "Intensive Moisture Cream", ja: "キュレル 潤浸保湿 フェイスクリーム", category: "skincare" },
  { brand: "Canmake", name: "Marshmallow Finish Powder", ja: "キャンメイク マシュマロフィニッシュパウダー", category: "makeup" },
  { brand: "Kate", name: "Lip Monster", ja: "ケイト リップモンスター", category: "makeup" },
  { brand: "Heroine Make", name: "Long & Curl Mascara", ja: "ヒロインメイク ロング&カールマスカラ", category: "makeup" },
  { brand: "Cezanne", name: "UV Silk Cover Powder", ja: "セザンヌ UVシルクカバーパウダー", category: "makeup" },
  { brand: "Sony", name: "WF-1000XM5 Earbuds", ja: "ソニー WF-1000XM5", category: "electronics", minYen: 25000, minSgd: 250 },
  { brand: "Fujifilm", name: "Instax Mini 12", ja: "チェキ instax mini 12", category: "electronics", minYen: 8000, minSgd: 80 },
  { brand: "Panasonic", name: "Nanocare Hair Dryer EH-NA0J", ja: "パナソニック ナノケア EH-NA0J", category: "electronics", minYen: 20000, minSgd: 200 },
  { brand: "Onitsuka Tiger", name: "Mexico 66", ja: "オニツカタイガー メキシコ66", category: "shoes", minYen: 8000, minSgd: 90 },
  { brand: "Uniqlo", name: "Ultra Light Down Jacket", ja: "ユニクロ ウルトラライトダウンジャケット", category: "clothing", minYen: 3990, minSgd: 49 },
];
