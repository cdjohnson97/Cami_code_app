import { describe, expect, it } from "vitest";
import { CURRICULUM } from "@/lib/curriculum";

// Written by hand (not ported): the complexity chapter closes part 1 (pseudocode), the classic
// algorithms chapter is in part 3 (Python). Every starter must fail its checker; every solution
// (and the last hint, which is the full answer) must pass it.
const cases = [
  { phase: CURRICULUM.algo, id: "a-complexite" },
  { phase: CURRICULUM.python, id: "p-complexite" },
  { phase: CURRICULUM.avance, id: "pa-algos" },
];

describe("chapitres complexité et algorithmes classiques", () => {
  it("la complexité arrive juste après le pseudocode, avant Python", () => {
    const ids = CURRICULUM.algo.chapters.map((c) => c.id);
    expect(ids[ids.length - 1]).toBe("a-complexite");
    expect(ids[ids.length - 2]).toBe("a-projet");
  });
  it("les algorithmes classiques restent dans la partie 3, après la récursivité", () => {
    const ids = CURRICULUM.avance.chapters.map((c) => c.id);
    expect(ids.indexOf("pa-algos")).toBe(ids.indexOf("pa-recursivite") + 1);
    expect(ids).not.toContain("pa-complexite");
  });
  it("la complexité en Python suit les dictionnaires, et le cours est complet", () => {
    const ids = CURRICULUM.python.chapters.map((c) => c.id);
    expect(ids.indexOf("p-complexite")).toBe(ids.indexOf("p-dictionnaires") + 1);
    const algo = CURRICULUM.algo.chapters.find((c) => c.id === "a-complexite")!;
    expect(algo.important).toMatch(/plus important/);
    expect(algo.lesson!.length).toBeGreaterThanOrEqual(10);
  });
  it("une solution en O(n²) est refusée parce que trop lente", () => {
    const ex = CURRICULUM.python.chapters.find((c) => c.id === "p-complexite")!.exercises.find((e) => e.id === "pcx-3")!;
    const slow = `def a_un_doublon(noms):
    for i in range(len(noms)):
        for j in range(i + 1, len(noms)):
            if noms[i] == noms[j]:
                return True
    return False`;
    const v = ex.checker(CURRICULUM.python.run(slow), slow);
    expect(v.pass).toBe(false);
    expect(v.message).toMatch(/O\(n²\)/);
  });
  for (const { phase, id } of cases) {
    const ch = phase.chapters.find((c) => c.id === id)!;
    for (const ex of ch.exercises) {
      it(`${ex.id} : l'énoncé de départ échoue`, () => {
        expect(ex.checker(phase.run(ex.starter), ex.starter).pass).toBe(false);
      });
      it(`${ex.id} : la solution réussit`, () => {
        const v = ex.checker(phase.run(ex.solution), ex.solution);
        expect(v.message).toBeTypeOf("string");
        expect(v.pass).toBe(true);
      });
      it(`${ex.id} : le dernier indice (la réponse) réussit aussi`, () => {
        const last = ex.hints[ex.hints.length - 1];
        expect(ex.checker(phase.run(last), last).pass).toBe(true);
      });
    }
  }
});
