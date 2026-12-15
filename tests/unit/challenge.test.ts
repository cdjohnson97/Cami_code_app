import { describe, expect, it } from "vitest";
import { challengeBoard, challengeWindow, type ChallengeEntry } from "@/lib/challenge";

const H = 3_600_000;
const start = Date.UTC(2026, 11, 14, 8);
const end = start + 7 * 24 * H;
const e = (id: string, o: Partial<ChallengeEntry>): ChallengeEntry => ({ studentId: id, name: id, passed: false, at: null, attempts: 0, help: null, started: false, ...o });

describe("défi de la semaine", () => {
  it("classe : sans aide d'abord, puis le moins d'essais ratés, puis le plus rapide", () => {
    const b = challengeBoard(
      [
        e("lent", { passed: true, at: start + 30 * H, attempts: 0 }),
        e("rapide", { passed: true, at: start + 2 * H, attempts: 0 }),
        e("essais", { passed: true, at: start + H, attempts: 3 }),
        e("aide", { passed: true, at: start + 10 * 60_000, attempts: 0, help: "solution" }),
      ],
      start,
      end,
    );
    expect(b.ranked.map((r) => r.studentId)).toEqual(["rapide", "lent", "essais", "aide"]);
    expect(b.ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  });
  it("à part : déjà réussi avant le défi, réussi après la fin, en cours, pas commencé", () => {
    const b = challengeBoard(
      [
        e("avant", { passed: true, at: start - H }),
        e("sansDate", { passed: true, at: null }),
        e("apres", { passed: true, at: end + H }),
        e("cours", { started: true }),
        e("rien", {}),
      ],
      start,
      end,
    );
    expect(b.ranked).toEqual([]);
    expect(b.before.map((x) => x.studentId)).toEqual(["avant", "sansDate"]);
    expect(b.late.map((x) => x.studentId)).toEqual(["apres"]);
    expect(b.trying.map((x) => x.studentId)).toEqual(["cours"]);
    expect(b.waiting.map((x) => x.studentId)).toEqual(["rien"]);
  });
  it("une semaine par défaut, entre 1 heure et 31 jours", () => {
    expect(challengeWindow(start, null)).toEqual({ startAt: start, endAt: start + 7 * 24 * H });
    expect(challengeWindow(start, start + 2 * 24 * H)).toEqual({ startAt: start, endAt: start + 2 * 24 * H });
    expect(challengeWindow(start, start + 10 * 60_000)).toBeNull();
    expect(challengeWindow(start, start + 40 * 24 * H)).toBeNull();
  });
});
