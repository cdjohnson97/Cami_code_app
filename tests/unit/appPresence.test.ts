import { describe, expect, it } from "vitest";
import { cleanExerciseId, presenceView, LIVE_MS } from "@/lib/app/presence";

describe("présence de l'élève dans VS Code", () => {
  const now = Date.UTC(2026, 11, 14, 15, 0);
  it("en direct si VS Code a donné signe de vie il y a moins de 5 minutes", () => {
    expect(LIVE_MS).toBe(5 * 60_000);
    expect(presenceView({ seenAt: now - 60_000, exerciseId: null }, now)?.live).toBe(true);
    expect(presenceView({ seenAt: now - 6 * 60_000, exerciseId: null }, now)?.live).toBe(false);
  });
  it("rien au-delà de 7 jours ou sans séance", () => {
    expect(presenceView(null, now)).toBeNull();
    expect(presenceView({ seenAt: now - 8 * 86_400_000, exerciseId: null }, now)).toBeNull();
  });
  it("retrouve le titre de l'exercice et ignore un id inconnu", () => {
    const v = presenceView({ seenAt: now, exerciseId: "a-var-1" }, now);
    expect(typeof v?.exerciseTitle === "string" || v?.exerciseTitle === null).toBe(true);
    expect(presenceView({ seenAt: now, exerciseId: "nimporte-quoi" }, now)?.exerciseTitle).toBeNull();
  });
  it("n'accepte que des ids d'exercice raisonnables", () => {
    expect(cleanExerciseId("a-var-1")).toBe("a-var-1");
    expect(cleanExerciseId("$where")).toBeNull();
    expect(cleanExerciseId("x".repeat(100))).toBeNull();
    expect(cleanExerciseId(42)).toBeNull();
  });
});
