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

