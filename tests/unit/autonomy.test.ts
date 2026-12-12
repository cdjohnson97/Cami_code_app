import { describe, expect, it } from "vitest";
import { exerciseScore, chapterWork, autonomyVerdict, slope, mishkaReview, type WorkInput } from "@/lib/autonomy";

const empty: WorkInput = { completed: {}, passAttempts: {}, failedAttempts: {}, usedSolution: {}, usedPaste: {} };
const ch = (id: string, n: number) => ({ id, title: id, exerciseIds: Array.from({ length: n }, (_, i) => `${id}-${i}`) });

/** n exercices du chapitre réussis avec `failed` essais ratés chacun (ou la solution). */
function done(w: WorkInput, chapter: string, n: number, failed = 0, solution = false): WorkInput {
  const r = structuredClone(w);
  for (let i = 0; i < n; i++) {
    const id = `${chapter}-${i}`;
    r.completed[id] = true;
    r.failedAttempts[id] = failed;
    r.passAttempts[id] = failed;
    if (solution) r.usedSolution[id] = true;
  }
  return r;
}

describe("exerciseScore", () => {
  it("vaut 100 du premier coup, baisse avec les essais ratés (plancher 40), 0 avec la solution ou un collage", () => {
    expect(exerciseScore(0, false)).toBe(100);
    expect(exerciseScore(2, false)).toBe(70);
    expect(exerciseScore(10, false)).toBe(40);
    expect(exerciseScore(0, true)).toBe(0);
  });
});

describe("chapterWork", () => {
  it("ignore les chapitres sans exercice réussi et classe chaque exercice réussi", () => {
    let w = done(empty, "a", 2);
    w = done(w, "a", 0);
    w.completed["a-2"] = true;
    w.failedAttempts["a-2"] = 3;
    w.usedPaste["a-3"] = true;
    w.completed["a-3"] = true;
    const rows = chapterWork([ch("a", 4), ch("b", 3)], w);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "a", firstTry: 2, withMisses: 1, withHelp: 1, misses: 3 });
    expect(rows[0].score).toBe(Math.round((100 + 100 + 55 + 0) / 4));
  });
  it("compte les essais ratés d'un exercice pas encore réussi dans `misses`", () => {
    const w = done(empty, "a", 1);
    w.failedAttempts["a-1"] = 4;
    expect(chapterWork([ch("a", 2)], w)[0].misses).toBe(4);
  });
});

describe("slope", () => {
  it("donne la pente de la droite de tendance", () => {
    expect(slope([10, 20, 30])).toBeCloseTo(10);
    expect(slope([50, 50, 50])).toBe(0);
    expect(slope([80])).toBe(0);
  });
});

describe("autonomyVerdict", () => {
  const chapters = ["a", "b", "c", "d"].map((id) => ch(id, 4));
  it("attend au moins 3 chapitres avant de juger", () => {
    const w = done(done(empty, "a", 4), "b", 4);
    expect(autonomyVerdict(chapterWork(chapters, w)).kind).toBe("tooEarly");
  });
  it("progresse seul·e quand la solution disparaît au fil des chapitres", () => {
    let w = done(empty, "a", 4, 0, true);
    w = done(w, "b", 4, 3);
    w = done(w, "c", 4, 1);
    w = done(w, "d", 4, 0);
    expect(autonomyVerdict(chapterWork(chapters, w)).kind).toBe("progress");
  });
  it("demande plus d'efforts quand la solution revient de plus en plus", () => {
    let w = done(empty, "a", 4);
    w = done(w, "b", 4, 2);
    w = done(w, "c", 4, 0, true);
    w = done(w, "d", 4, 0, true);
    expect(autonomyVerdict(chapterWork(chapters, w)).kind).toBe("effort");
  });
  it("est régulier·e quand tout reste stable et bon", () => {
    let w = empty;
    for (const id of ["a", "b", "c"]) w = done(w, id, 4, 1);
    expect(autonomyVerdict(chapterWork(chapters, w)).kind).toBe("steady");
  });
});

describe("mishkaReview", () => {
  it("dit 3 ou 4 phrases accordées, avec le prénom", () => {
    let w = done(empty, "a", 4, 0, true);
    w = done(w, "b", 4, 3);
    w = done(w, "c", 4, 0);
    const rows = chapterWork(["a", "b", "c"].map((id) => ch(id, 4)), w);
    const lines = mishkaReview(rows, autonomyVerdict(rows), { name: "Grâce", gender: "f" });
    expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(lines.length).toBeLessThanOrEqual(4);
    expect(lines.join(" ")).toContain("Grâce");
    expect(lines.join(" ")).not.toMatch(/·/);
  });
  it("encourage à commencer quand il n'y a rien", () => {
    const lines = mishkaReview([], autonomyVerdict([]), { name: null, gender: null });
    expect(lines.length).toBeGreaterThanOrEqual(3);
  });
});
