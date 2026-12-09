import { z } from "zod";
import { Category, ProductGuess } from "@pockit/shared";
import { AppError } from "../lib/errors";
import { defaultFetch, fetchJson, type Fetcher } from "../lib/http";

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
query for Rakuten Ichiba, using the Japanese brand/product names Japanese shops use), confidence (0 to 1).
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
