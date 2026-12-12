import { describe, expect, it } from "vitest";
import { kyaDialogue, mishkaLine, type LineContext, type Situation } from "@/lib/mishkaLines";
import { achievements } from "@/lib/kyaUnlocks";

const SITUATIONS: Situation[] = ["work", "congrats", "chapterDone", "hello", "poke"];
const ctx = (over: Partial<LineContext> = {}): LineContext => ({ name: null, gender: null, a: achievements({}), part: 1, ...over });
const fixed = (x: number) => () => x;
/** Every line a situation can give, by walking rand over [0, 1). */
const all = (s: Situation, c: LineContext) => {
  const out = new Set<string>();
  for (let x = 0; x < 1; x += 0.01) out.add(mishkaLine(s, c, fixed(x)));
  return [...out];
};

describe("les répliques de Mishka", () => {
  it("a une réplique pour chaque situation", () => {
    for (const s of SITUATIONS) expect(mishkaLine(s, ctx(), fixed(0)).length).toBeGreaterThan(0);
  });

  it("dit le prénom de l'élève quand elle le connaît", () => {
    expect(all("congrats", ctx({ name: "Awa" })).some((l) => l.includes("Awa"))).toBe(true);
    expect(all("congrats", ctx()).some((l) => l.includes("null"))).toBe(false);
  });

  it("accorde au genre de l'élève", () => {
    const lines = (g: LineContext["gender"]) => all("hello", ctx({ gender: g })).join(" ");
    expect(lines("f")).toMatch(/\bprête\b/);
    expect(lines("m")).toMatch(/\bprêt\b/);
    expect(lines(null)).toMatch(/prêt·e/);
  });

  it("parle de la partie en cours", () => {
    expect(all("congrats", ctx({ part: 2 })).join(" ")).toMatch(/Python/);
    expect(all("congrats", ctx({ part: 4 })).join(" ")).toMatch(/intelligence artificielle/);
  });

  it("n'écrit jamais « IA »", () => {
    for (const s of SITUATIONS)
      for (const part of [1, 2, 3, 4])
        for (const l of all(s, ctx({ part, name: "Awa", gender: "f" }))) expect(l).not.toMatch(/\bIA\b/);
    for (let x = 0; x < 1; x += 0.05)
      for (const r of kyaDialogue(ctx({ part: 4 }), fixed(x))) expect(r.text).not.toMatch(/\bIA\b/);
  });

  it("a une quarantaine de répliques en tout", () => {
    const n = SITUATIONS.reduce((sum, s) => sum + new Set([1, 2, 3, 4].flatMap((part) => all(s, ctx({ part })))).size, 0);
    expect(n).toBeGreaterThanOrEqual(40);
  });
});

describe("Mishka et Kya discutent", () => {
  it("alternent, en commençant par Mishka, en 2 ou 3 répliques", () => {
    for (let x = 0; x < 1; x += 0.1) {
      const d = kyaDialogue(ctx({ name: "Awa" }), fixed(x));
      expect(d.length).toBeGreaterThanOrEqual(2);
      expect(d.length).toBeLessThanOrEqual(3);
      expect(d[0].who).toBe("mishka");
      d.forEach((r, i) => i && expect(r.who).not.toBe(d[i - 1].who));
    }
  });
});

describe("Kya's answer with no exercise yet", () => {
  it("never says « 0 exercice »", () => {
    const ctx = { name: null, gender: null, a: achievements({}), part: 1 } as const;
    for (let i = 0; i < 50; i++) {
      for (const line of kyaDialogue(ctx, () => i / 50)) expect(line.text).not.toMatch(/\b0 exercice/);
    }
  });
});
