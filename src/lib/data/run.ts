// Lance le Python d'une mission de données : l'interpréteur du cours (algoEngine), avec les données de la mission et un faux
// `plt` qui retient les graphiques demandés. Mêmes commandes que matplotlib (plt.bar, plt.title…), pour que ça serve ailleurs.
// Pur : même résultat dans le navigateur et sur le serveur. Le dessin est dans components/data/ChartView.tsx.
import { runPython } from "../algoEngine";

export type Value = number | string | boolean | null | Value[] | Map<Value, Value>;
export type ChartKind = "bar" | "plot" | "scatter" | "pie";
export type Series = { kind: ChartKind; x: (string | number)[]; y: number[] };
export type Chart = { series: Series[]; title: string; xlabel: string; ylabel: string; ylim: [number, number] | null };
export type DataRun = { output: string[]; vars: Record<string, Value>; charts: Chart[]; error: { message: string; line: number | null } | null };

type Row = Record<string, string | number | null>;
export type Dataset = Row[] | Record<string, number> | (string | number)[];

// ---------- les données ----------
const rows = (names: string[], list: (string | number | null)[][]): Row[] => list.map((r) => Object.fromEntries(names.map((n, i) => [n, r[i]])));
const VENTE = ["jour", "produit", "quantite", "prix"];
const MOIS = ["jan", "fév", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"];

/** Des chiffres d'exemple, inventés pour les exercices. */
export const DATA: Record<string, Dataset> = {
  ventes: rows(VENTE, [
    ["lundi", "Mangues", 12, 200], ["lundi", "Ananas", 5, 700], ["lundi", "Manioc", 4, 1000], ["mardi", "Mangues", 18, 200], ["mardi", "Safou", 10, 300], ["mercredi", "Ananas", 3, 700],
    ["mercredi", "Manioc", 6, 1000], ["jeudi", "Mangues", 9, 200], ["jeudi", "Safou", 7, 300], ["vendredi", "Ananas", 8, 700], ["samedi", "Mangues", 25, 200], ["samedi", "Manioc", 5, 1000],
  ]),
  carnet: rows(["client", "quantite"], [["Junior", 3], ["Grâce", null], ["Merveille", 5], ["Destin", 2], ["Bénie", null], ["Exaucé", 8]]),
  prix_textes: ["200", "1 500", " 700 ", "12 000"],
  commandes: ["A12", "A13", "A12", "A14", "A15", "A13"],
  poids: [48, 52, 50, 5100, 49, 51],
  salaires: [80000, 1500000, 75000, 95000, 70000, 85000, 90000],
  mois: MOIS,
  pluie: [125, 130, 180, 200, 125, 6, 1, 4, 35, 140, 245, 180],
  heures: [1, 2, 2, 3, 4, 5, 6, 7],
  notes: [6, 8, 7, 10, 11, 13, 14, 16],
  boutiques: ["Poto-Poto", "Moungali", "Bacongo"],
  clients: [1010, 1000, 1025],
  fruits: ["Mangue", "Ananas", "Safou"],
  pourcentages: [70, 45, 30],
  visiteurs: { "Poto-Poto": 400, Bacongo: 100 },
  acheteurs: { "Poto-Poto": 120, Bacongo: 90 },
};

/** Les mêmes tableaux avec d'autres valeurs : une réponse recopiée à la main n'y marche plus. */
export const VARIANT: Record<string, Dataset> = {
  ventes: rows(VENTE, [
    ["lundi", "Ananas", 9, 750], ["lundi", "Mangues", 7, 250], ["mardi", "Safou", 14, 300], ["mardi", "Ananas", 11, 750], ["mercredi", "Manioc", 2, 900],
    ["jeudi", "Mangues", 16, 250], ["vendredi", "Safou", 5, 300], ["vendredi", "Manioc", 3, 900], ["samedi", "Ananas", 6, 750], ["samedi", "Mangues", 21, 250],
  ]),
  carnet: rows(["client", "quantite"], [["Grâce", 4], ["Junior", null], ["Bénie", 9], ["Destin", 6], ["Exaucé", 1]]),
  prix_textes: ["3 000", "50", " 1 250"],
  commandes: ["B2", "B2", "B7", "B1", "B7", "B2", "B9"],
  poids: [47, 4900, 53, 50, 5200, 48, 51],
  salaires: [60000, 110000, 2000000, 72000, 65000],
  mois: MOIS,
  pluie: [110, 145, 170, 190, 140, 9, 3, 2, 48, 155, 230, 165],
  heures: [1, 1, 3, 4, 4, 6, 8],
  notes: [5, 7, 9, 12, 10, 15, 17],
  boutiques: ["Poto-Poto", "Moungali", "Bacongo"],
  clients: [990, 1020, 1005],
  fruits: ["Mangue", "Ananas", "Safou"],
  pourcentages: [64, 52, 21],
  visiteurs: { "Poto-Poto": 200, Bacongo: 500 },
  acheteurs: { "Poto-Poto": 150, Bacongo: 200 },
};

const literal = (v: unknown): string =>
  v === null ? "None" : typeof v === "number" ? String(v) : typeof v === "string" ? JSON.stringify(v) : Array.isArray(v) ? `[${v.map(literal).join(", ")}]` : `{${Object.entries(v as object).map(([k, x]) => `${JSON.stringify(k)}: ${literal(x)}`).join(", ")}}`;

const PLT = [
  "class Graphique:",
  "    def __init__(self):",
  "        self.appels = []",
  ...[["bar", "x, y"], ["plot", "x, y"], ["scatter", "x, y"], ["title", "x"], ["xlabel", "x"], ["ylabel", "x"], ["ylim", "x, y"]].flatMap(([name, args]) => [`    def ${name}(self, ${args}):`, `        self.appels.append(["${name}", ${args}])`]),
  "    def pie(self, x, *noms):",
  '        self.appels.append(["pie", x, noms])',
  "    def show(self):",
  '        self.appels.append(["show"])',
  "plt = Graphique()",
];

/** Le code caché avant celui de l'élève : `plt` et les données de la mission. */
export const dataPrelude = (names: string[], data = DATA): string => [...PLT, ...names.map((n) => `${n} = ${literal(data[n])}`)].join("\n");

/** Du Python écrit comme partout ailleurs, que l'interpréteur du cours ne connaît pas : l'import de matplotlib et `labels=`. Le nombre de lignes ne change pas. */
export const plainPython = (code: string): string =>
  code.replace(/^(import|from)\s+matplotlib\b.*$/gm, "").replace(/^.*\bplt\.pie\(.*$/gm, (l) => l.replace(/\blabels\s*=\s*/, ""));

const isNumbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((x) => typeof x === "number" && Number.isFinite(x));
const isLabels = (v: unknown): v is (string | number)[] => Array.isArray(v) && v.every((x) => typeof x === "string" || typeof x === "number");
const blank = (): Chart => ({ series: [], title: "", xlabel: "", ylabel: "", ylim: null });

/** Les appels à `plt`, rangés en graphiques ; ou la première erreur. */
function readCharts(calls: unknown[][]): { charts: Chart[]; error: string | null; kind?: string } {
  const charts = [blank()];
  for (const [kind, x, y] of calls) {
    const c = charts[charts.length - 1];
    if (kind === "show") charts.push(blank());
    else if (kind === "title" || kind === "xlabel" || kind === "ylabel") c[kind] = typeof x === "string" ? x : String(x);
    else if (kind === "ylim") {
      if (typeof x !== "number" || typeof y !== "number" || x >= y) return { charts: [], kind, error: "plt.ylim attend deux nombres, le plus petit d’abord : plt.ylim(0, 100)." };
      c.ylim = [x, y];
    } else {
      const pie = kind === "pie";
      const values = pie ? x : y;
      const names = pie ? ((y as unknown[])?.[0] ?? (Array.isArray(x) ? x.map((_, i) => String(i + 1)) : [])) : x;
      const call = `plt.${kind}`;
      if (!Array.isArray(values) || !Array.isArray(names)) return { charts: [], kind: kind as string, error: `${call} attend deux listes. Avec un dictionnaire, écris list(d.keys()) et list(d.values()).` };
      if (!isNumbers(values)) return { charts: [], kind: kind as string, error: `${call} a reçu une valeur qui n’est pas un nombre. Vérifie l’ordre : ${pie ? "les valeurs, puis labels=les noms" : "les noms, puis les valeurs"}.` };
      if (!isLabels(names) || (kind === "scatter" && !isNumbers(names))) return { charts: [], kind: kind as string, error: kind === "scatter" ? "plt.scatter attend deux listes de nombres." : `${call} : les noms doivent être des textes ou des nombres.` };
      if (names.length !== values.length) return { charts: [], kind: kind as string, error: `${call} a reçu ${names.length} nom(s) mais ${values.length} valeur(s) : il en faut autant.` };
      if (!values.length) return { charts: [], kind: kind as string, error: `${call} a reçu des listes vides : il n’y a rien à dessiner.` };
      if (values.length > 60) return { charts: [], kind: kind as string, error: "Plus de 60 valeurs, c’est illisible : résume tes données d’abord." };
      if (pie && values.some((v) => v < 0)) return { charts: [], kind: "pie", error: "Un camembert ne peut pas avoir de part négative." };
      if (c.series.length >= 3) return { charts: [], kind: kind as string, error: "Trois séries au plus sur le même graphique. Ajoute plt.show() pour en commencer un autre." };
      c.series.push({ kind: kind as ChartKind, x: names, y: values });
    }
  }
  return { charts: charts.filter((c) => c.series.length).slice(0, 4), error: null };
}

export function runData(code: string, names: string[], data = DATA): DataRun {
  const prelude = dataPrelude(names, data);
  const offset = prelude.split("\n").length;
  const res = runPython(prelude + "\n" + plainPython(code), { maxSteps: 5000 });
  const output = (res.output ?? []).slice(0, 200);
  const fail = (message: string, line: number | null): DataRun => ({ output, vars: {}, charts: [], error: { message, line } });
  if (!res.success) {
    const line = res.error?.line ?? null;
    return fail(res.error?.message ?? "Ton code s’est arrêté.", line !== null && line > offset ? line - offset : null);
  }
  const vars = res.globals as Record<string, Value>;
  const calls = (vars.plt as unknown as { attrs?: Map<string, unknown[][]> })?.attrs?.get("appels");
  if (!calls) return fail("Le nom plt est réservé aux graphiques : choisis un autre nom pour ta variable.", null);
  const read = readCharts(calls);
  if (read.error) {
    const at = code.split("\n").findIndex((l) => l.includes(`plt.${read.kind}(`));
    return fail(read.error, at < 0 ? null : at + 1);
  }
  return { output, vars, charts: read.charts, error: null };
}

/** Deux valeurs Python égales. Une moyenne arrondie à un chiffre après la virgule est acceptée ; l'ordre d'un dictionnaire ne compte pas. */
export function same(got: Value | undefined, want: Value | undefined): boolean {
  if (typeof got === "number" && typeof want === "number") return Math.abs(got - want) <= (Number.isInteger(want) ? 0.001 : 0.051);
  if (Array.isArray(got) && Array.isArray(want)) return got.length === want.length && got.every((x, i) => same(x, want[i]));
  if (got instanceof Map && want instanceof Map) return got.size === want.size && [...want].every(([k, v]) => got.has(k) && same(got.get(k), v));
  return got === want;
}
