import { describe, expect, it } from "vitest";
import { mergeProgress, PROGRESS_KEYS, validateProgress, type ProgressData } from "@/lib/cloud/shape";

const base = (completedAt: Record<string, number>): ProgressData => ({
  completed: {}, code: {}, passAttempts: {}, failedAttempts: {}, usedSolution: {}, usedPaste: {},
  earnedBadges: {}, streak: 0, bestStreak: 0, lastVisitDay: null, storySeen: {}, sandboxCode: {},
  completionDate: null, pasteTimes: [], completedAt, lastPlace: null,
});

describe("la date de réussite de chaque exercice suit le compte", () => {
  it("fait partie de la progression synchronisée", () => {
    expect(PROGRESS_KEYS).toContain("completedAt");
  });
  it("la fusion garde la date la plus ancienne de chaque exercice", () => {
    expect(mergeProgress(base({ a: 5, b: 9 }), { completedAt: { a: 3, c: 7 } }).completedAt).toEqual({ a: 3, b: 9, c: 7 });
  });
  it("le serveur refuse une date invalide", () => {
    expect(validateProgress({ completedAt: { a: 1765500000000 } }).ok).toBe(true);
    expect(validateProgress({ completedAt: { a: "hier" } }).ok).toBe(false);
    expect(validateProgress({ completedAt: { a: -1 } }).ok).toBe(false);
  });
});
