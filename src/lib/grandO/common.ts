// Outils communs aux défis des voyages du grand O : exécuter le code de l'élève avec des appels de
// test, et mesurer la complexité d'un appel (étapes de « préparation + appel » moins celles de la
// préparation seule, pour ne compter que la fonction de l'élève).
import { compterEtapes, devinerComplexite, type Classe, type Lang, type Mesure } from "../complexityLab";
import { exec, testValues, broken, NL, type Verdict, type Say } from "../storyChallenges";

export { NL };
export type { Verdict, Say };

/** Lance le code de l'élève suivi d'appels de test ; renvoie les valeurs affichées par `@t`. */
export function tester(lang: Lang, code: string, appels: string[]): { ok: true; valeurs: string[] } | { ok: false; verdict: Verdict } {
  const after = appels.map((a) => (lang === "python" ? `print("@t|" + str(${a}))` : `AFFICHER("@t", ${a})`)).join(NL);
  const r = exec(lang, code, "", after);
  if (!r.ok) return { ok: false, verdict: broken(r) };
  return { ok: true, valeurs: testValues(r.out, lang === "python" ? "|" : " ") };
}

/** Les étapes de l'appel seul, pour chaque n. */
export function mesurerAppel(lang: Lang, code: string, preparer: (n: number) => string, appel: (n: number) => string, ns: number[]): { points: Mesure[]; classe: Classe } | null {
  const points: Mesure[] = [];
  for (const n of ns) {
    const base = compterEtapes(`${code}${NL}${preparer(n)}`, lang);
    const tout = compterEtapes(`${code}${NL}${preparer(n)}${NL}${appel(n)}`, lang);
    if (!("etapes" in base) || !("etapes" in tout)) return null;
    points.push({ n, etapes: Math.max(1, tout.etapes - base.etapes) });
  }
  return { points, classe: devinerComplexite(points) };
}

export const aUneBoucle = (code: string) => /^\s*(POUR|TANT QUE|for|while)\b/im.test(code.replace(/#.*$/gm, ""));

/** Une réussite, avec les mesures montrées sur le graphique. */
export const reussi = (say: Say[], m?: { points: Mesure[]; classe: Classe } | null): Verdict => ({ ok: true, say, measures: m?.points, classe: m?.classe });
export const rate = (text: string, mood: Say["mood"] = "think", m?: { points: Mesure[]; classe: Classe } | null, line?: number): Verdict => ({
  ok: false,
  say: [{ text, mood }],
  measures: m?.points,
  classe: m?.classe,
  line,
});
