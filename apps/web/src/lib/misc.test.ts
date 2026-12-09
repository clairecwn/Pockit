import { describe, expect, it } from "vitest";
import { cleanOcr } from "./ocr";
import { parseAmount } from "./format";
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from "./settings";
import { mapSpeechError } from "./speech";

describe("helpers", () => {
  it("cleans OCR spacing between CJK characters only", () => {
    expect(cleanOcr("日 本 語 text here  \n\n\n\nok")).toBe("日本語 text here\n\nok");
  });
  it("parses typed amounts", () => {
    expect(parseAmount("1,980")).toBe(1980);
    expect(parseAmount("１２００")).toBe(1200);
    expect(parseAmount("12.5")).toBe(12.5);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
  it("round-trips settings and rejects bad values", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    saveSettings({ homeCurrency: "USD", taxFreeRate: 0.08, apiUrl: "http://a", useLocation: true }, store);
    expect(loadSettings(store)).toMatchObject({ taxFreeRate: 0.08, useLocation: true });
    mem.set("pockit.settings", JSON.stringify({ taxFreeRate: 5 }));
    expect(loadSettings(store).taxFreeRate).toBe(0.1);
  });
  it("maps speech errors", () => {
    expect(mapSpeechError("not-allowed")).toBe("denied");
    expect(mapSpeechError("no-speech")).toBe("no-speech");
    expect(mapSpeechError("weird")).toBe("failed");
  });
});
