import { describe, expect, it } from "vitest";
import { PSEUDO_CHALLENGES } from "@/lib/grandO/pseudo";
import { PYTHON_CHALLENGES } from "@/lib/grandO/python";

const ALL = [...PSEUDO_CHALLENGES, ...PYTHON_CHALLENGES];

describe("les défis du grand O", () => {
  for (const ch of ALL) {
    it(`${ch.id} : le départ échoue, la solution réussit`, () => {
      const start = ch.judge(ch.starter);
      expect(start.ok, JSON.stringify(start.say)).toBe(false);
      const sol = ch.judge(ch.solution);
      expect(sol.ok, JSON.stringify(sol.say)).toBe(true);
    });
  }
  it("mesure la bonne complexité sur les solutions", () => {
    const want: Record<string, string> = { "go-gauss": "O(1)", "go-bus": "O(n)", "go-poignees": "O(n²)", "go-moities": "O(log n)", "go-chef": "O(1)", "gop-mobile": "O(1)", "gop-dejavu": "O(n)", "gop-budget": "O(n)", "gop-binaire": "O(log n)" };
    for (const ch of ALL) if (want[ch.id]) expect(ch.judge(ch.solution).classe, ch.id).toBe(want[ch.id]);
  });
  it("refuse une solution juste mais avec une boucle quand il faut une formule", () => {
    const gauss = ALL.find((c) => c.id === "go-gauss")!;
    const v = gauss.judge(gauss.starter);
    expect(v.say[0].text).toMatch(/boucle/);
    expect(v.classe).toBe("O(n)");
  });
});
