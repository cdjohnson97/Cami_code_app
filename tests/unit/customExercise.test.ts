import { describe, expect, it } from "vitest";
import { CUSTOM_EXAMPLES, cleanCustomExercise, expectedFor, gradeCustom, testWarnings, textToHtml, type CustomExercise } from "@/lib/customExercise";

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

  it("aide le prof : sortie de sa solution pour remplir la sortie attendue", () => {
    expect(expectedFor("python", "def carre(n):\n    return n * n\n", "print(carre(5))")).toEqual({ output: "25", error: null });
    expect(expectedFor("python", 'nom = "nom"\nprint(nom)', "")).toEqual({ output: "nom", error: null });
  });

  it("aide le prof : repère les erreurs fréquentes dans un test", () => {
    const sol = 'nom = "nom"\nprint(nom)';
    // Le cas de la capture : code ajouté = la solution recopiée, sortie attendue entre guillemets.
    const w = testWarnings("python", sol, { call: 'nom = "nom"\nprint(nom)', expected: '"nom"', hidden: false });
    expect(w.map((x) => x.kind)).toEqual(["repeat", "quotes"]);
    expect(testWarnings("python", sol, { call: "", expected: "nom", hidden: false })).toEqual([]);
    // Une fonction jamais appelée : rien ne s'affiche.
    expect(testWarnings("python", "def carre(n):\n    return n * n\n", { call: "", expected: "9", hidden: false }).map((x) => x.kind)).toEqual(["silent"]);
    // print(...) dans la sortie attendue : on attend ce qui S'AFFICHE.
    expect(testWarnings("python", sol, { call: "", expected: "print(nom)", hidden: false }).map((x) => x.kind)).toEqual(["code-in-expected"]);
  });

  it("les exemples proposés aux profs sont justes (leur solution passe leurs tests)", () => {
    expect(CUSTOM_EXAMPLES.length).toBeGreaterThanOrEqual(3);
    for (const ex of CUSTOM_EXAMPLES) {
      expect(cleanCustomExercise(ex.exercise)).toMatchObject({ ok: true });
      expect(gradeCustom(ex.exercise, ex.exercise.starter).passed).toBe(false);
    }
  });
});

