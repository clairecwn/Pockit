import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { FxRate, ProductGuess, ScanLog } from "@pockit/shared";

export interface SavedHomePrice {
  key: string;
  amount: number; // in home currency
  currency: string;
  at: string;
}

interface PockitDB extends DBSchema {
  scans: { key: string; value: ScanLog; indexes: { "by-at": string } };
  sgPrices: { key: string; value: SavedHomePrice }; // store name kept from v1; holds home prices in any currency
  fx: { key: string; value: FxRate };
}

let dbp: Promise<IDBPDatabase<PockitDB>> | null = null;

function getDb() {
  dbp ??= openDB<PockitDB>("pockit", 1, {
    upgrade(db) {
      db.createObjectStore("scans", { keyPath: "id" }).createIndex("by-at", "at");
      db.createObjectStore("sgPrices", { keyPath: "key" });
      db.createObjectStore("fx"); // out-of-line key "FROM>TO"
    },
  });
  return dbp;
}

/** Stable key for "same product" across scans: barcode if present, else normalised brand+name. */
export function productKey(g: Pick<ProductGuess, "brand" | "name" | "barcode">): string {
  if (g.barcode) return `bc:${g.barcode}`;
  return `nm:${[g.brand ?? "", g.name].join(" ").toLowerCase().replace(/\s+/g, " ").trim()}`;
}

export async function putScan(log: ScanLog): Promise<void> {
  await (await getDb()).put("scans", log);
}

export async function listScans(): Promise<ScanLog[]> {
  const all = await (await getDb()).getAllFromIndex("scans", "by-at");
  return all.reverse();
}

export interface Sighting { yen: number; store: string | null; area: string | null; at: string }

/** Earlier shelf prices the user entered for the same product, newest first. */
export async function listSightings(guess: Pick<ProductGuess, "brand" | "name" | "barcode">, excludeId?: string): Promise<Sighting[]> {
  const key = productKey(guess);
  return (await listScans())
    .filter((s) => s.id !== excludeId && s.jpPriceJpy != null && productKey(s.userCorrectedGuess ?? s.guess) === key)
    .map((s) => ({ yen: s.jpPriceJpy!, store: s.store ?? null, area: s.place?.area ?? null, at: s.at }));
}

export async function getScan(id: string): Promise<ScanLog | undefined> {
  return (await getDb()).get("scans", id);
}

/** Heart or un-heart a check; hearted checks make up the wishlist. */
export async function setLiked(id: string, liked: boolean): Promise<void> {
  const db = await getDb();
  const s = await db.get("scans", id);
  if (s) await db.put("scans", { ...s, liked });
}

export async function deleteScan(id: string): Promise<void> {
  await (await getDb()).delete("scans", id);
}

export async function exportScansJson(): Promise<string> {
  return JSON.stringify({ app: "pockit", exportedAt: new Date().toISOString(), scans: await listScans() }, null, 2);
}

export async function saveHomePrice(guess: Pick<ProductGuess, "brand" | "name" | "barcode">, amount: number, currency: string): Promise<void> {
  await (await getDb()).put("sgPrices", { key: productKey(guess), amount, currency, at: new Date().toISOString() });
}

export async function getHomePrice(guess: Pick<ProductGuess, "brand" | "name" | "barcode">): Promise<SavedHomePrice | undefined> {
  return (await getDb()).get("sgPrices", productKey(guess));
}

const fxKey = (from: string, to: string) => `${from}>${to}`;

export async function cacheFx(rate: FxRate): Promise<void> {
  await (await getDb()).put("fx", rate, fxKey(rate.from, rate.to));
}

export async function getCachedFx(from: string, to: string): Promise<FxRate | undefined> {
  return (await getDb()).get("fx", fxKey(from, to));
}

/** Test helper: close the connection and wipe the database. */
export async function resetDbForTests(): Promise<void> {
  if (dbp) (await dbp).close();
  dbp = null;
  await new Promise<void>((resolve, reject) => {
    const r = indexedDB.deleteDatabase("pockit");
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
  });
}
