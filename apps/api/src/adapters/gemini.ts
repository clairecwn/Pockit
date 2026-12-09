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

/** Free-tier Flash model per https://ai.google.dev/gemini-api/docs/pricing (3.8-flash hung in testing on 2026-12-09). */
export const GEMINI_MODEL = "gemini-3.5-flash-lite";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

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
"fragrance-free"), priceTier (one of budget, mid, premium, luxury).
Read ingredients, materials and claims from the label or tag when they are visible in the image, including Japanese
text (translate to English). Otherwise fill purpose, form, finish and priceTier from what the product is known to be,
and leave materials, keyIngredients and claims empty rather than guessing.
Only report what you can see or are told. If unsure, lower confidence and use null; never invent a brand or model number.`;

export class GeminiClient {
  constructor(private readonly apiKey: string, private readonly f: Fetcher = defaultFetch) {}

  async identify(input: { imageBase64?: string; text?: string }): Promise<ProductGuess> {
    const parts: unknown[] = [{ text: IDENTIFY_PROMPT }];
    if (input.text) parts.push({ text: `User description: ${input.text}` });
    if (input.imageBase64) parts.push({ inlineData: { mimeType: "image/jpeg", data: input.imageBase64 } });
    const text = await this.generate(parts, { responseMimeType: "application/json", temperature: 0.2 });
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
    const text = await this.generate([{ text: prompt }], { responseMimeType: "application/json", temperature: 0.3 });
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
    const out = (await this.generate([{ text: prompt }], { temperature: 0 })).trim();
    if (!out) throw new AppError(502, "invalid_model_output", "Gemini returned an empty translation");
    return out;
  }

  private async generate(parts: unknown[], generationConfig: Record<string, unknown>): Promise<string> {
    const body = await fetchJson(
      this.f,
      "Gemini",
      ENDPOINT,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({ contents: [{ parts }], generationConfig }),
      },
      25000,
    );
    const r = Reply.safeParse(body);
    const text = r.success ? r.data.candidates[0]?.content?.parts.map((p) => p.text ?? "").join("") : "";
    if (!text) throw new AppError(502, "invalid_model_output", "Gemini returned no content");
    return text;
  }
}
