import { describe, expect, it } from "vitest";
import { cleanCustomExercise, gradeCustom, textToHtml, type CustomExercise } from "@/lib/customExercise";

const carre: CustomExercise = {
  title: "Le carré",
  instr: "Écris une fonction carre(n) qui renvoie n × n.",
  lang: "python",
  starter: "def carre(n):\n    # à toi\n    return 0\n",
  solution: "def carre(n):\n    return n * n\n",
  tests: [
    { call: "print(carre(3))", expected: "9", hidden: false },
    { call: "print(carre(-4))", expected: "16", hidden: true },
  ],
};

describe("exercices écrits par les profs", () => {
  it("la solution du prof passe, l'énoncé de départ non", () => {
    expect(gradeCustom(carre, carre.solution).passed).toBe(true);
    const r = gradeCustom(carre, carre.starter);
    expect(r.passed).toBe(false);
    expect(r.results[0]).toMatchObject({ ok: false, expected: "9", got: "0" });
  });

  it("un test caché ne montre ni sa sortie attendue ni son code à l'élève", () => {
    const r = gradeCustom(carre, "def carre(n):\n    return 9\n");
    expect(r.passed).toBe(false);
    expect(r.results[0].ok).toBe(true);
    expect(r.results[1]).toEqual({ ok: false, hidden: true });
  });

  it("pseudocode sans appel : on compare toute la sortie (espaces de fin de ligne ignorés)", () => {
    const ex: CustomExercise = { ...carre, lang: "pseudo", starter: "", solution: 'AFFICHER("Mbote")\nAFFICHER(2 + 3)', tests: [{ call: "", expected: "Mbote\n5\n", hidden: false }] };
    expect(gradeCustom(ex, 'AFFICHER("Mbote")\nAFFICHER(5)').passed).toBe(true);
    expect(gradeCustom(ex, 'AFFICHER("Mbote")').passed).toBe(false);
  });

  it("une erreur ou une boucle infinie échoue proprement", () => {
    const err = gradeCustom(carre, "def carre(n):\n    return n *\n");
    expect(err.passed).toBe(false);
    expect(err.results[0].error).toBeTruthy();
    expect(gradeCustom(carre, "def carre(n):\n    while True:\n        n = n + 1\n").passed).toBe(false);
  });

  it("valide ce que le prof envoie, et exige que sa solution passe", () => {
    expect(cleanCustomExercise(carre)).toMatchObject({ ok: true });
    expect(cleanCustomExercise({ ...carre, tests: [] })).toMatchObject({ ok: false });
    expect(cleanCustomExercise({ ...carre, title: " " })).toMatchObject({ ok: false });
    expect(cleanCustomExercise({ ...carre, lang: "java" })).toMatchObject({ ok: false });
    const bad = cleanCustomExercise({ ...carre, solution: "def carre(n):\n    return abs(n) * 3\n" });
    expect(bad).toMatchObject({ ok: false });
    expect((bad as { error: string }).error).toMatch(/test 2/);
  });

  it("l'énoncé du prof est affiché sans pouvoir injecter de HTML", () => {
    expect(textToHtml("Calcule `a + b`.\n<b>gras</b>\n\nFin")).toBe("<p>Calcule <code>a + b</code>.<br>&lt;b&gt;gras&lt;/b&gt;</p><p>Fin</p>");
  });
});

