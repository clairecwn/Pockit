import { z } from "zod";
import { Category, ProductGuess, SimilarityScores } from "@pockit/shared";
import { AppError } from "../lib/errors";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";

const Candidate = z.object({
  brand: z.string(),
  name: z.string(),
  reason: z.string(),
  scores: SimilarityScores,
  matches: z.array(z.string()).default([]),
  differences: z.array(z.string()).default([]),
});
export type SimilarCandidate = z.infer<typeof Candidate>;
const Candidates = z.object({ candidates: z.array(z.unknown()) });

/** Models sometimes score 0-10 or 0-100; bring every score back to 0-1. */
function normaliseScores(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const n = typeof v === "string" ? Number(v) : v;
    out[k] = typeof n === "number" && Number.isFinite(n) ? Math.min(1, Math.max(0, n > 1 ? (n <= 10 ? n / 10 : n / 100) : n)) : v;
  }
  return out;
}

/**
 * Free-tier Flash model per https://ai.google.dev/gemini-api/docs/pricing. With thinking at "minimal" it answered a
 * product lookup in about 2 s on 2026-12-09, against 8 s (flash-lite) and 21 s (flash) with default thinking.
 */
export const GEMINI_MODEL = "gemini-3.5-flash";
const FAST = { thinkingConfig: { thinkingLevel: "minimal" } };
/** Used when the main model's free quota is used up; slower (about 4 s) but has its own quota. */
export const GEMINI_FALLBACK = "gemini-3.5-flash-lite";
let mainBlockedUntil = 0;
const endpoint = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const Reply = z.object({
  candidates: z
    .array(z.object({ content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }).optional() }))
    .min(1),
});

const IDENTIFY_PROMPT = `You identify retail products for a shopper comparing prices between Singapore and Japan.
Look at the input and answer with a single JSON object, no prose, with exactly these keys:
brand (string or null), name (string, product name without brand), category (one of ${Category.options.join(", ")}),
attributes (array of strings: colour, size, model number, shade), barcode (string or null, only if printed and legible),
searchQuery (best English search query: brand + product + model), searchQueryJa (the same product as a Japanese search
query for Rakuten Ichiba, using the Japanese brand/product names Japanese shops use), confidence (0 to 1),
profile (object): purpose (what it is for), form (what kind of thing it is, e.g. "liquid blush", "round cheek brush"),
finish (effect or surface, e.g. "dewy", "matte", "suede"), materials (array, e.g. "goat hair", "leather"),
keyIngredients (array, up to 12, in label order, beauty and food only), claims (array, e.g. "12-hour wear",
"fragrance-free"), priceTier (one of budget, mid, premium, luxury),
tagPriceYen (number or null): the selling price in yen for THIS product, from any image: shelf label, price sticker,
POP sign, receipt or screen. Look at every image, including small or blurry tags. If both 税込 (tax included) and 税抜/本体
(before tax) are shown, use the 税込 amount. If only a before-tax price is shown, multiply it by 1.1 and round. Ignore
unit prices (per 100g/ml), points (ポイント) and crossed-out prices; prefer the sale price. null only when no price is
legible anywhere; never estimate.
Read ingredients, materials and claims from the label or tag when they are visible in the image, including Japanese
text (translate to English). Otherwise fill purpose, form, finish and priceTier from what the product is known to be,
and leave materials, keyIngredients and claims empty rather than guessing.
Only report what you can see or are told. If unsure, lower confidence and use null; never invent a brand or model number.`;

export class GeminiClient {
  constructor(private readonly apiKey: string, private readonly f: Fetcher = defaultFetch) {}

  async identify(input: { images?: string[]; text?: string }): Promise<ProductGuess> {
    const parts: unknown[] = [{ text: IDENTIFY_PROMPT }];
    if (input.text) parts.push({ text: `User description: ${input.text}` });
    const images = input.images ?? [];
    if (images.length > 1) parts.push({ text: `${images.length} photos of the same product follow (front, back, price tag); combine what they show.` });
    for (const data of images) parts.push({ inlineData: { mimeType: "image/jpeg", data } });
    const text = await this.generate(parts, { responseMimeType: "application/json", temperature: 0.2, ...FAST });
    let json: unknown;
    try {
      json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch {
      throw new AppError(502, "invalid_model_output", "Gemini did not return JSON");
    }
    const r = ProductGuess.safeParse(json);
    if (!r.success) throw new AppError(502, "invalid_model_output", "Gemini output did not match ProductGuess");
    return r.data;
  }

  /** Products that do the same job, sold by Singapore retailers. Prices come from a separate search, never from here. */
  async similar(guess: ProductGuess, store?: string): Promise<SimilarCandidate[]> {
    const prompt = `A shopper in Japan is looking at this product${store ? ` in ${store}` : ""}:
${JSON.stringify({ brand: guess.brand, name: guess.name, category: guess.category, attributes: guess.attributes, profile: guess.profile })}
Use the profile; where a field is empty, infer it from what the product is known to be.
List up to 5 different products, new and currently sold by mainstream Singapore retailers (for example Sephora,
Watsons, Guardian, Uniqlo, ZALORA, Challenger, brand stores), that are closest on those properties. Prefer widely
stocked products. Only include products with the same purpose; list fewer rather than a weak match. Not the same product.
For each, score how close it is on each property from 0 (different) to 1 (the same):
purpose, form, finish, materials (ingredients for beauty and food), priceTier.
Answer with JSON only: {"candidates":[{"brand":"...","name":"exact product name as sold","reason":"one short sentence",
"scores":{"purpose":0.0,"form":0.0,"finish":0.0,"materials":0.0,"priceTier":0.0},
"matches":["shared property, a few words each"],"differences":["property that differs, a few words each"]}]}`;
    const text = await this.generate([{ text: prompt }], { responseMimeType: "application/json", temperature: 0.3, ...FAST });
    let json: unknown;
    try {
      json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch {
      throw new AppError(502, "invalid_model_output", "Gemini did not return JSON");
    }
    // The model sometimes answers with the bare list instead of {"candidates": [...]}.
    const r = Candidates.safeParse(Array.isArray(json) ? { candidates: json } : json);
    if (!r.success) throw new AppError(502, "invalid_model_output", "Gemini output did not match the similar-products shape");
    // Skip any malformed candidate rather than failing the whole answer.
    return r.data.candidates
      .map((c) => Candidate.safeParse(c && typeof c === "object" ? { ...c, scores: normaliseScores((c as { scores?: unknown }).scores) } : c))
      .flatMap((p) => (p.success ? [p.data] : []))
      .slice(0, 5);
  }

  async translate(text: string, from: string, to: string): Promise<string> {
    const prompt = `Translate the following text from ${from} to ${to}. Reply with the translation only.\n\n${text}`;
    const out = (await this.generate([{ text: prompt }], { temperature: 0, ...FAST })).trim();
    if (!out) throw new AppError(502, "invalid_model_output", "Gemini returned an empty translation");
    return out;
  }

  /** Japanese shop names and listing titles -> short natural English, in the same order. */
  async toEnglish(texts: string[]): Promise<string[]> {
    if (!texts.length) return [];
    const prompt = `Translate each Japanese shop name or product listing title to short, natural English as a shopper would say it.
Keep brand names in their usual English spelling (e.g. コーセー -> KOSE, マツモトキヨシ -> Matsumoto Kiyoshi). Drop promo
filler such as おまけ付, 送料無料, 【公式】. Keep sizes. Answer with JSON only: {"en":["..."]} in the same order, same count.
${JSON.stringify(texts)}`;
    const text = await this.generate([{ text: prompt }], { responseMimeType: "application/json", temperature: 0, ...FAST });
    const r = z.object({ en: z.array(z.string()) }).safeParse(JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")));
    if (!r.success || r.data.en.length !== texts.length) throw new AppError(502, "invalid_model_output", "Translation count mismatch");
    return r.data.en;
  }

  private async generate(parts: unknown[], generationConfig: Record<string, unknown>): Promise<string> {
    const retryable = (e: unknown) => e instanceof AppError && (e.status === 429 || e.status === 502 || e.status === 504);
    // After the main model reports its quota is used up, go straight to the other one for a few minutes.
    if (Date.now() >= mainBlockedUntil) {
      try {
        return await this.generateWith(GEMINI_MODEL, parts, generationConfig);
      } catch (e) {
        if (!retryable(e)) throw e;
        if (e instanceof AppError && e.status === 429) mainBlockedUntil = Date.now() + 5 * 60_000;
      }
    }
    try {
      return await this.generateWith(GEMINI_FALLBACK, parts, generationConfig);
    } catch (e) {
      if (!retryable(e)) throw e;
      await new Promise((r) => setTimeout(r, 600));
      return this.generateWith(GEMINI_FALLBACK, parts, generationConfig);
    }
  }

  /** Speech to text. Returns just the words spoken, in the language they were said in. */
  async transcribe(audio: string, mime: string, lang: string): Promise<string> {
    const hint = lang.startsWith("ja") ? "Japanese" : "English";
    const text = await this.generate(
      [{ inlineData: { mimeType: mime, data: audio } }, { text: `Transcribe this ${hint} speech exactly. Reply with only the words spoken, nothing else. If there is no speech, reply with an empty line.` }],
      FAST,
    );
    return text.trim();
  }

  /** Text to speech with Gemini's TTS model; returns a 24 kHz mono WAV, base64. */
  async speak(text: string, lang: string): Promise<string> {
    try { return await this.speakWith("gemini-3.8-flash-lite-tts", text, lang); } catch { return this.speakWith("gemini-2.5-flash-preview-tts", text, lang); }
  }

  private async speakWith(model: string, text: string, lang: string): Promise<string> {
    const body = await fetchJson(
      this.f,
      "Gemini speech",
      endpoint(model),
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: text }] }],
          generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } } },
        }),
      },
      25000,
      [],
    );
    const r = z.object({ candidates: z.array(z.object({ content: z.object({ parts: z.array(z.object({ inlineData: z.object({ data: z.string() }).optional() })) }) })) }).safeParse(body);
    const pcm = r.success ? r.data.candidates[0]?.content.parts.find((p) => p.inlineData)?.inlineData?.data : undefined;
    if (!pcm) throw new AppError(502, "invalid_model_output", "Gemini returned no audio");
    return wavFromPcm(pcm);
  }

  private async generateWith(model: string, parts: unknown[], generationConfig: Record<string, unknown>): Promise<string> {
    const body = await fetchJson(
      this.f,
      "Gemini",
      endpoint(model),
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({ contents: [{ parts }], generationConfig }),
      },
      25000,
      [], // on a rate limit, switch model at once instead of waiting
    );
    const r = Reply.safeParse(body);
    const text = r.success ? r.data.candidates[0]?.content?.parts.map((p) => p.text ?? "").join("") : "";
    if (!text) throw new AppError(502, "invalid_model_output", "Gemini returned no content");
    return text;
  }
}

/** Wrap raw 16-bit 24 kHz mono PCM (base64) in a WAV header so any browser can play it. */
function wavFromPcm(b64: string): string {
  const pcm = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const h = new DataView(new ArrayBuffer(44));
  const w = (o: number, t: string) => [...t].forEach((c, k) => h.setUint8(o + k, c.charCodeAt(0)));
  w(0, "RIFF"); h.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt ");
  h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, 24000, true); h.setUint32(28, 48000, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true);
  w(36, "data"); h.setUint32(40, pcm.length, true);
  const out = new Uint8Array(44 + pcm.length);
  out.set(new Uint8Array(h.buffer), 0); out.set(pcm, 44);
  let bin = "";
  for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode(...out.subarray(i, i + 0x8000));
  return btoa(bin);
}
