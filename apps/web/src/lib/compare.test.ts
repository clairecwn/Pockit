import { describe, expect, it } from "vitest";
import { compare, manualGuess, sameGuess } from "./compare";

const base = { jpYen: 10000, homePrice: 100, jpyToHome: 0.0090, taxFreeRate: 0 };

describe("compare", () => {
  it("is unknown until both prices and a rate exist", () => {
    expect(compare({ ...base, jpYen: null }).verdict).toBe("unknown");
    expect(compare({ ...base, homePrice: null }).verdict).toBe("unknown");
    expect(compare({ ...base, jpyToHome: null }).verdict).toBe("unknown");
    expect(compare({ ...base, homePrice: 0 }).verdict).toBe("unknown");
  });
  it("buy in Japan when the yen price converts to clearly less", () => {
    const r = compare({ ...base, jpYen: 8000, homePrice: 100 }); // 72 vs 100
    expect(r.verdict).toBe("buy-in-japan");
    expect(r.savingHome).toBeCloseTo(28);
  });
  it("buy at home when Japan costs more", () => {
    expect(compare({ ...base, jpYen: 15000 }).verdict).toBe("buy-at-home"); // 135 vs 100
  });
  it("close call within 5%", () => {
    expect(compare({ ...base, jpYen: 11000 }).verdict).toBe("close"); // 99 vs 100
  });
  it("tax-free rate lowers the effective Japan price", () => {
    const r = compare({ ...base, jpYen: 11000, taxFreeRate: 0.1 }); // 99 / 1.1 = 90
    expect(r.effectiveJpHome).toBeCloseTo(90);
    expect(r.verdict).toBe("buy-in-japan");
  });
});

describe("guesses", () => {
  it("builds a manual guess from text or barcode", () => {
    expect(manualGuess("  Shiseido sunscreen ").searchQuery).toBe("Shiseido sunscreen");
    expect(manualGuess("", "4901234567894").name).toContain("4901234567894");
    expect(manualGuess("x").confidence).toBe(0);
  });
  it("detects edits", () => {
    const g = manualGuess("a");
    expect(sameGuess(g, { ...g })).toBe(true);
    expect(sameGuess(g, { ...g, brand: "Nike" })).toBe(false);
  });
});
