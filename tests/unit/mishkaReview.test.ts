import { describe, expect, it } from "vitest";
import { reviewTimings, REVIEW_MIN_MS } from "@/lib/mishkaSay";

describe("Mishka prend son temps sur les statistiques", () => {
  it("reste au moins 25 s, même avec des phrases courtes", () => {
    const t = reviewTimings(["Salut !", "Bravo.", "À bientôt."]);
    expect(REVIEW_MIN_MS).toBe(25_000);
    expect(t.reduce((a, b) => a + b, 0)).toBe(25_000);
  });
  it("laisse plus de temps aux phrases longues", () => {
    const [a, b] = reviewTimings(["court", "une phrase bien plus longue que la première, avec des détails"], 0);
    expect(b).toBeGreaterThan(a);
    expect(a).toBeGreaterThanOrEqual(3500);
  });
});
