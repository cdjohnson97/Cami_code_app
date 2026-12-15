import { runPseudo, runPython } from "./algoEngine";

// Exercices écrits par les profs (2026-12-14). Un exercice = énoncé, code de départ, solution du prof
// (jamais montrée à l'élève) et 1 à 10 tests. Un test = du code ajouté après celui de l'élève (`call`,
// facultatif : ex. `print(carre(3))`) et la sortie attendue. Corrigé par le vrai moteur du cours, sur le
// serveur (c'est lui qui décide « réussi ») comme dans le navigateur (pour « Exécuter »).

export type CustomTest = { call: string; expected: string; hidden: boolean };
export type CustomExercise = { title: string; instr: string; lang: "pseudo" | "python"; starter: string; solution: string; tests: CustomTest[] };
export type TestResult = { ok: boolean; hidden?: boolean; expected?: string; got?: string; error?: string };

export const CUSTOM_LIMITS = { title: 100, instr: 4000, code: 8000, tests: 10, call: 1000, expected: 2000 } as const;
const MAX_STEPS = 200_000;

const norm = (text: string) =>
  text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n+$/, "");

/** Exécute du code (sans test) : la sortie, ou l'erreur. */
export function runCustom(lang: CustomExercise["lang"], code: string): { output: string; error: string | null } {
  try {
    const res = (lang === "python" ? runPython : runPseudo)(code, { maxSteps: MAX_STEPS });
    const output = res.output.join("\n");
    if (res.success) return { output, error: null };
    const msg = res.error?.message ?? "Erreur";
    return { output, error: /step|étape/i.test(msg) ? "Le programme ne s’arrête pas (boucle infinie ?)." : `${msg}${res.error?.line ? ` (ligne ${res.error.line})` : ""}` };
  } catch {
    return { output: "", error: "Le programme n’a pas pu être exécuté." };
  }
}

/** Corrige un code d'élève. Un test caché ne révèle rien d'autre que réussi / raté. */
export function gradeCustom(ex: Pick<CustomExercise, "lang" | "tests">, code: string): { passed: boolean; results: TestResult[] } {
  const results = ex.tests.map((t): TestResult => {
    const { output, error } = runCustom(ex.lang, t.call.trim() ? `${code}\n${t.call}` : code);
    const ok = !error && norm(output) === norm(t.expected);
    if (t.hidden) return { ok, hidden: true };
    return ok ? { ok } : { ok, expected: norm(t.expected), got: norm(output), ...(error ? { error } : {}) };
  });
  return { passed: results.length > 0 && results.every((r) => r.ok), results };
}

const str = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v : null);

/** Ce que le prof envoie, vérifié ; sa solution doit passer tous les tests (sinon l'exercice est impossible). */
export function cleanCustomExercise(input: unknown): { ok: true; value: CustomExercise } | { ok: false; error: string } {
  const o = (input ?? {}) as Record<string, unknown>;
  const title = str(o.title, CUSTOM_LIMITS.title)?.trim();
  if (!title) return { ok: false, error: "Donne un titre à l’exercice." };
  const instr = str(o.instr, CUSTOM_LIMITS.instr)?.trim();
  if (!instr) return { ok: false, error: "Écris l’énoncé de l’exercice." };
  if (o.lang !== "pseudo" && o.lang !== "python") return { ok: false, error: "Choisis le langage : pseudocode ou Python." };
  const starter = str(o.starter ?? "", CUSTOM_LIMITS.code);
  const solution = str(o.solution, CUSTOM_LIMITS.code);
  if (starter === null) return { ok: false, error: "Le code de départ est trop long." };
  if (!solution?.trim()) return { ok: false, error: "Écris ta solution : elle sert à vérifier que les tests sont justes." };
  if (!Array.isArray(o.tests) || !o.tests.length || o.tests.length > CUSTOM_LIMITS.tests) return { ok: false, error: `Ajoute entre 1 et ${CUSTOM_LIMITS.tests} tests.` };
  const tests: CustomTest[] = [];
  for (const [i, t] of (o.tests as Record<string, unknown>[]).entries()) {
    const call = str(t?.call ?? "", CUSTOM_LIMITS.call);
    const expected = str(t?.expected, CUSTOM_LIMITS.expected);
    if (call === null || expected === null || !expected.trim()) return { ok: false, error: `Test ${i + 1} : donne la sortie attendue.` };
    tests.push({ call, expected, hidden: t?.hidden === true });
  }
  const value: CustomExercise = { title, instr, lang: o.lang, starter, solution, tests };
  const check = gradeCustom({ ...value, tests: tests.map((t) => ({ ...t, hidden: false })) }, solution);
  const bad = check.results.findIndex((r) => !r.ok);
  if (bad >= 0) {
    const r = check.results[bad];
    return { ok: false, error: `Ta solution ne passe pas le test ${bad + 1} : ${r.error ?? `attendu « ${r.expected} », obtenu « ${r.got} »`}.` };
  }
  return { ok: true, value };
}

/** L'énoncé du prof (texte brut) en HTML sûr : caractères échappés, `code` entre accents graves, lignes gardées. */
export function textToHtml(text: string): string {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return esc
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\n/g, "<br>")}</p>`)
    .join("");
}


// ---- Aides pour l'enseignant·e qui écrit ses tests (2026-12-15) ----

/** Ce qu'affiche la solution suivie du code ajouté d'un test : de quoi remplir « Sortie attendue ». */
export function expectedFor(lang: CustomExercise["lang"], solution: string, call: string): { output: string; error: string | null } {
  const r = runCustom(lang, call.trim() ? `${solution}\n${call}` : solution);
  return { output: norm(r.output), error: r.error };
}

export type TestWarning = { kind: "repeat" | "quotes" | "silent" | "code-in-expected"; text: string };

/** Les erreurs fréquentes en écrivant un test, expliquées simplement. */
export function testWarnings(lang: CustomExercise["lang"], solution: string, t: CustomTest): TestWarning[] {
  const out: TestWarning[] = [];
  const lines = (s: string) => s.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean);
  const solLines = new Set(lines(solution));
  const callLines = lines(t.call);
  if (callLines.length && callLines.every((l) => solLines.has(l)))
    out.push({ kind: "repeat", text: "Le code ajouté recopie ta solution : il sera exécuté deux fois. Laisse-le vide, ou mets seulement un appel, par ex. print(carre(3))." });
  const run = solution.trim() ? expectedFor(lang, solution, t.call) : null;
  const exp = t.expected.trim();
  if (/^(["'])[\s\S]*\1$/.test(exp) && exp.length >= 2 && !(run && /^["']/.test(run.output)))
    out.push({ kind: "quotes", text: "Les guillemets ne s’affichent pas à l’écran : écris la sortie attendue sans eux (nom, pas \"nom\")." });
  if (run && !run.error && !run.output)
    out.push({
      kind: "silent",
      text: lang === "python" ? "Ta solution n’affiche rien. S’il s’agit d’une fonction, appelle-la dans le code ajouté : print(ma_fonction(3))." : "Ta solution n’affiche rien : ajoute un AFFICHER(...).",
    });
  if (/\b(print|AFFICHER)\s*\(/.test(exp)) out.push({ kind: "code-in-expected", text: "La sortie attendue est ce qui S’AFFICHE, pas du code : mets le résultat (par ex. 9), pas print(...)." });
  return out;
}

/** Des exercices complets, prêts à reprendre, pour montrer aux profs comment tout remplir. */
export const CUSTOM_EXAMPLES: { name: string; why: string; exercise: CustomExercise }[] = [
  {
    name: "Afficher un message",
    why: "Le plus simple : le programme affiche quelque chose tout seul. Code ajouté vide, sortie attendue = ce qui s’affiche.",
    exercise: {
      title: "Mbote Kya !",
      instr: "Écris un programme qui affiche exactement :\n`Mbote Kya !`",
      lang: "python",
      starter: "# Écris ton code ici\n",
      solution: 'print("Mbote Kya !")\n',
      tests: [{ call: "", expected: "Mbote Kya !", hidden: false }],
    },
  },
  {
    name: "Une fonction, plusieurs cas",
    why: "L’élève écrit une fonction ; chaque test l’appelle avec d’autres valeurs. Le test caché empêche de tricher avec print(9).",
    exercise: {
      title: "Le carré",
      instr: "Écris la fonction `carre(n)` qui renvoie n × n.\n\nExemple : `carre(3)` renvoie 9.",
      lang: "python",
      starter: "def carre(n):\n    # à toi de jouer\n    return 0\n",
      solution: "def carre(n):\n    return n * n\n",
      tests: [
        { call: "print(carre(3))", expected: "9", hidden: false },
        { call: "print(carre(-4))", expected: "16", hidden: true },
        { call: "print(carre(0))", expected: "0", hidden: true },
      ],
    },
  },
  {
    name: "Plusieurs lignes affichées",
    why: "Quand le programme affiche plusieurs lignes, la sortie attendue a les mêmes lignes, dans le même ordre.",
    exercise: {
      title: "Compter jusqu’à 5",
      instr: "Avec une boucle POUR, affiche les nombres de 1 à 5, un par ligne.",
      lang: "pseudo",
      starter: "POUR i DE 1 A 3\n    AFFICHER(i)\nFINPOUR\n",
      solution: "POUR i DE 1 A 5\n    AFFICHER(i)\nFINPOUR\n",
      tests: [{ call: "", expected: "1\n2\n3\n4\n5", hidden: false }],
    },
  },
  {
    name: "Une liste en entrée",
    why: "Le code ajouté peut préparer des données (une liste) avant d’appeler la fonction.",
    exercise: {
      title: "Le total du panier",
      instr: "Écris `total(prix)` qui renvoie la somme des prix de la liste, avec une boucle (sans `sum`).",
      lang: "python",
      starter: "def total(prix):\n    s = 0\n    # parcours la liste\n    return s\n",
      solution: "def total(prix):\n    s = 0\n    for p in prix:\n        s = s + p\n    return s\n",
      tests: [
        { call: "print(total([500, 1000, 250]))", expected: "1750", hidden: false },
        { call: "print(total([]))", expected: "0", hidden: true },
      ],
    },
  },
];
