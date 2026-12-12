import { describe, expect, it } from "vitest";
import { mergeProgress, PROGRESS_KEYS, validateProgress, type ProgressData } from "@/lib/cloud/shape";

const base = (pasteTimes: number[]): ProgressData => ({
  completed: {}, code: {}, passAttempts: {}, failedAttempts: {}, usedSolution: {}, usedPaste: {},
  earnedBadges: {}, streak: 0, bestStreak: 0, lastVisitDay: null, storySeen: {}, sandboxCode: {},
  completionDate: null, pasteTimes, completedAt: {}, lastPlace: null,
});

describe("les collages suivent le compte", () => {
  it("font partie de la progression synchronisée", () => {
    expect(PROGRESS_KEYS).toContain("pasteTimes");
  });
  it("la fusion à la connexion garde les collages des deux côtés, sans doublon", () => {
    expect(mergeProgress(base([3, 1]), { pasteTimes: [2, 3] }).pasteTimes).toEqual([1, 2, 3]);
  });
  it("le serveur refuse une liste invalide", () => {
    expect(validateProgress({ pasteTimes: [1, 2] }).ok).toBe(true);
    expect(validateProgress({ pasteTimes: ["x"] }).ok).toBe(false);
    expect(validateProgress({ pasteTimes: Array.from({ length: 51 }, (_, i) => i) }).ok).toBe(false);
  });
});
