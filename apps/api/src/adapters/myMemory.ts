import { z } from "zod";
import { AppError } from "../lib/errors";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";

/** MyMemory free anonymous tier: max 500 bytes per request and a daily word quota per IP. */
export const MYMEMORY_MAX_BYTES = 500;

const Reply = z.object({
  responseData: z.object({ translatedText: z.string() }),
  responseStatus: z.union([z.number(), z.string()]).optional(),
  quotaFinished: z.boolean().nullable().optional(),
});

export async function translateMyMemory(text: string, from: string, to: string, f: Fetcher = defaultFetch): Promise<string> {
  if (new TextEncoder().encode(text).length > MYMEMORY_MAX_BYTES) {
    throw new AppError(413, "text_too_long", `MyMemory accepts at most ${MYMEMORY_MAX_BYTES} bytes per request`);
  }
  const params = new URLSearchParams({ q: text, langpair: `${from}|${to}` });
  const r = Reply.safeParse(await fetchJson(f, "MyMemory", `https://api.mymemory.translated.net/get?${params}`));
  const out = r.success ? r.data.responseData.translatedText.trim() : "";
  // When the daily quota is spent MyMemory still answers 200 with a warning in translatedText.
  if (!r.success || r.data.quotaFinished || Number(r.data.responseStatus ?? 200) !== 200 || !out || out.startsWith("MYMEMORY WARNING")) {
    throw new AppError(502, "upstream_error", "MyMemory returned no translation");
  }
  return out;
}
