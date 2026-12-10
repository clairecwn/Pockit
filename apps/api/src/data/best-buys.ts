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
  { brand: "Shiseido", name: "Senka Perfect UV Gel", ja: "センカ パーフェクトUV ジェル", category: "skincare" },
  { brand: "Skin Aqua", name: "Tone Up UV Essence", ja: "スキンアクア トーンアップUVエッセンス", category: "skincare" },
  { brand: "Hada Labo", name: "Shirojyun Premium Lotion", ja: "肌ラボ 白潤プレミアム 化粧水", category: "skincare" },
  { brand: "Minon", name: "Amino Moist Moist Charge Lotion", ja: "ミノン アミノモイスト モイストチャージ ローション", category: "skincare" },
  { brand: "Fancl", name: "Mild Cleansing Oil", ja: "ファンケル マイルドクレンジングオイル", category: "skincare" },
  { brand: "DHC", name: "Deep Cleansing Oil", ja: "DHC 薬用ディープクレンジングオイル", category: "skincare" },
  { brand: "Shiseido", name: "Elixir Superieur Lifting Moisture Lotion", ja: "エリクシール シュペリエル リフトモイスト ローション", category: "skincare" },
  { brand: "Kiss Me", name: "Heroine Make Smooth Liquid Eyeliner", ja: "ヒロインメイク スムースリキッドアイライナー", category: "makeup" },
  { brand: "Canmake", name: "Perfect Stylist Eyes", ja: "キャンメイク パーフェクトスタイリストアイズ", category: "makeup" },
  { brand: "Shiseido", name: "Integrate Pro Finish Foundation", ja: "インテグレート プロフィニッシュファンデーション", category: "makeup" },
  { brand: "Nintendo", name: "Switch 2", ja: "Nintendo Switch 2 本体", category: "electronics", minYen: 40000, minSgd: 500 },
  { brand: "Sony", name: "WH-1000XM6 Headphones", ja: "ソニー WH-1000XM6", category: "electronics", minYen: 40000, minSgd: 400 },
  { brand: "Fujifilm", name: "X100VI", ja: "富士フイルム X100VI", category: "electronics", minYen: 200000, minSgd: 2000 },
  { brand: "Zojirushi", name: "Stainless Mug SM-ZA48", ja: "象印 ステンレスマグ SM-ZA48", category: "other", minYen: 2000, minSgd: 25 },
  { brand: "Asics", name: "Gel-Kayano 14", ja: "アシックス ゲルカヤノ14", category: "shoes", minYen: 12000, minSgd: 150 },
  { brand: "Porter", name: "Tanker Shoulder Bag", ja: "ポーター タンカー ショルダーバッグ", category: "bags", minYen: 15000, minSgd: 200 },
  { brand: "Uniqlo", name: "Ultra Light Down Jacket", ja: "ユニクロ ウルトラライトダウンジャケット", category: "clothing", minYen: 3990, minSgd: 49 },
];
