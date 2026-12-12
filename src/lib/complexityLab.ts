// Le labo du grand O (pur, testé) : compter les étapes qu'exécute vraiment un programme, mesurer
// comment ce nombre grandit avec n, deviner la classe de complexité, et dire combien de temps ça
// prendrait à une étape par microseconde. Sert aux voyages du grand O (/complexite…).
import { runPseudo, runPython, type RunResult } from "./algoEngine";

export type Lang = "pseudo" | "python";
export type Mesure = { n: number; etapes: number };
export type Classe = "O(1)" | "O(log n)" | "O(n)" | "O(n log n)" | "O(n²)" | "O(2ⁿ)";

/** Au-delà, on arrête : c'est trop long pour être mesuré dans la page. */
export const MAX_ETAPES = 60_000;
export const TEMPS_PAR_ETAPE_US = 1;

/** Exécute le code et renvoie le nombre d'instructions exécutées (la trace du moteur). */
export function executer(code: string, lang: Lang, prelude = ""): RunResult & { decalage: number } {
  const source = prelude ? `${prelude}\n${code}` : code;
  const opts = { trace: true, maxTraceLen: MAX_ETAPES + 1, maxSteps: MAX_ETAPES };
  const r = lang === "python" ? runPython(source, opts) : runPseudo(source, opts);
  return { ...r, decalage: prelude ? prelude.split("\n").length : 0 };
}

const lancer = (source: string, lang: Lang, maxSteps: number) => (lang === "python" ? runPython(source, { maxSteps }) : runPseudo(source, { maxSteps }));
const tropLong = (r: RunResult) => !r.success && /trop de temps/i.test(r.error?.message ?? "");

/**
 * Le nombre d'étapes (les « tics » du moteur : instructions, tours de boucle, appels). Le moteur ne
 * le renvoie pas et sa trace recopie toutes les variables à chaque pas (trop lourd avec de grandes
 * listes) : on cherche donc par dichotomie la plus petite limite d'étapes qui laisse le programme
 * finir. Sans copie, sans toucher au moteur.
 */
export function compterEtapes(code: string, lang: Lang, prelude = ""): { etapes: number; sortie: string[] } | { erreur: string; ligne: number | null } {
  const source = prelude ? `${prelude}\n${code}` : code;
  const decalage = prelude ? prelude.split("\n").length : 0;
  const r = lancer(source, lang, MAX_ETAPES);
  if (!r.success || r.error) {
    if (tropLong(r)) return { erreur: "Trop d’étapes : ton programme tourne trop longtemps (ou sans fin).", ligne: null };
    const ligne = r.error?.line != null ? r.error.line - decalage : null;
    return { erreur: r.error?.message ?? "Erreur", ligne: ligne !== null && ligne > 0 ? ligne : null };
  }
  // galop (64, 128, 256…) puis dichotomie : le coût total reste de l'ordre de quelques exécutions
  let lo = 0, hi = 64;
  while (hi < MAX_ETAPES && tropLong(lancer(source, lang, hi))) {
    lo = hi;
    hi = Math.min(MAX_ETAPES, hi * 2);
  }
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tropLong(lancer(source, lang, mid))) lo = mid;
    else hi = mid;
  }
  return { etapes: hi, sortie: r.output };
}

/** Le nombre d'étapes pour chaque taille n (les tailles en erreur sont sautées). */
export function mesurer(make: (n: number) => string, lang: Lang, ns: number[], prelude = ""): Mesure[] {
  const out: Mesure[] = [];
  for (const n of ns) {
    const r = compterEtapes(make(n), lang, prelude);
    if ("etapes" in r) out.push({ n, etapes: r.etapes });
  }
  return out;
}

export const CLASSES: { classe: Classe; f: (n: number) => number }[] = [
  { classe: "O(1)", f: () => 1 },
  { classe: "O(log n)", f: (n) => Math.log2(Math.max(1, n)) },
  { classe: "O(n)", f: (n) => n },
  { classe: "O(n log n)", f: (n) => n * Math.log2(Math.max(1, n)) },
  { classe: "O(n²)", f: (n) => n * n },
  { classe: "O(2ⁿ)", f: (n) => 2 ** n },
];

/** Erreur relative de l'ajustement etapes ≈ a·f(n) + b (moindres carrés, a ≥ 0). */
function ecart(pts: Mesure[], f: (n: number) => number): number {
  const xs = pts.map((p) => f(p.n)), ys = pts.map((p) => p.etapes);
  if (!xs.every(Number.isFinite)) return Infinity;
  const k = pts.length;
  const mx = xs.reduce((s, v) => s + v, 0) / k, my = ys.reduce((s, v) => s + v, 0) / k;
  const vx = xs.reduce((s, v) => s + (v - mx) ** 2, 0);
  const a = vx > 0 ? Math.max(0, xs.reduce((s, v, i) => s + (v - mx) * (ys[i] - my), 0) / vx) : 0;
  const b = my - a * mx;
  const err = ys.reduce((s, y, i) => s + (y - (a * xs[i] + b)) ** 2, 0);
  const tot = ys.reduce((s, y) => s + y * y, 0) || 1;
  return Math.sqrt(err / tot);
}

/** La classe dont la courbe colle le mieux aux mesures (la plus simple en cas d'égalité). */
export function devinerComplexite(pts: Mesure[]): Classe {
  if (pts.length < 2 || pts.every((p) => p.etapes === pts[0].etapes)) return "O(1)";
  const errs = CLASSES.map((c) => ecart(pts, c.f));
  const best = Math.min(...errs);
  return CLASSES[errs.findIndex((e) => e <= best + 0.002)].classe;
}

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const virgule = (x: number) => {
  const r = Math.round(x * 10) / 10;
  return (Number.isInteger(r) ? String(r) : r.toFixed(1)).replace(".", ",");
};

/** Combien de temps prendraient ces étapes, à une étape par microseconde. */
export function dureeLisible(etapes: number): string {
  const us = etapes * TEMPS_PAR_ETAPE_US;
  if (us < 1000) return `${virgule(us)} µs`;
  const s = us / 1e6;
  if (s < 1) return `${virgule(s * 1000)} ms`;
  if (s < 60) return `${virgule(s)} s`;
  if (s < 3600) return `${virgule(s / 60)} min`;
  if (s < 86400) return `${virgule(s / 3600)} h`;
  const jours = s / 86400;
  if (jours < 365) return `${virgule(jours)} jours`;
  const ans = jours / 365.25;
  if (ans < 1e6) return `${virgule(ans).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} ans`;
  const exp = Math.floor(Math.log10(ans));
  const mant = ans / 10 ** exp;
  return `${virgule(mant)} × 10${String(exp).split("").map((d) => SUP[+d]).join("")} ans`;
}
