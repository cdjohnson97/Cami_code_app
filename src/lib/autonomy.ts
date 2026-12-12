// L'autonomie de l'élève, chapitre par chapitre, dans l'ordre du parcours (fonctions pures, testées).
// L'app ne garde pas l'historique dans le temps de chaque exercice : on lit donc l'évolution le long
// du parcours, avec ce qu'elle sait vraiment (réussi, essais ratés, solution vue, code collé).
import { accord } from "./genre";
import type { Gender } from "./types";

export type WorkInput = {
  completed: Record<string, boolean>;
  passAttempts: Record<string, number>;
  failedAttempts: Record<string, number>;
  usedSolution: Record<string, boolean>;
  usedPaste: Record<string, boolean>;
};
export type ChapterRef = { id: string; title: string; exerciseIds: string[] };
export type ChapterWork = {
  id: string;
  title: string;
  /** réussis sans essai raté ni aide */
  firstTry: number;
  /** réussis après des essais ratés, sans aide */
  withMisses: number;
  /** réussis avec la solution ou du code collé */
  withHelp: number;
  /** tous les essais ratés du chapitre (exercices pas encore réussis compris) */
  misses: number;
  /** autonomie de 0 à 100 */
  score: number;
};
export type VerdictKind = "tooEarly" | "progress" | "steady" | "effort";
export type Verdict = { kind: VerdictKind; slope: number; first: number; last: number };

/** 100 du premier coup, −15 par essai raté (40 au moins), 0 avec la solution ou un collage. */
export function exerciseScore(failed: number, helped: boolean): number {
  if (helped) return 0;
  return Math.max(40, 100 - 15 * failed);
}

export function chapterWork(chapters: ChapterRef[], w: WorkInput): ChapterWork[] {
  const rows: ChapterWork[] = [];
  for (const c of chapters) {
    let firstTry = 0, withMisses = 0, withHelp = 0, misses = 0, total = 0, n = 0;
    for (const id of c.exerciseIds) {
      const failed = Math.max(w.failedAttempts[id] || 0, w.passAttempts[id] || 0);
      misses += w.failedAttempts[id] || 0;
      if (!w.completed[id]) continue;
      const helped = !!(w.usedSolution[id] || w.usedPaste[id]);
      if (helped) withHelp++;
      else if (failed === 0) firstTry++;
      else withMisses++;
      total += exerciseScore(failed, helped);
      n++;
    }
    if (n) rows.push({ id: c.id, title: c.title, firstTry, withMisses, withHelp, misses, score: Math.round(total / n) });
  }
  return rows;
}

/** Pente de la droite des moindres carrés (points par chapitre). */
export function slope(ys: number[]): number {
  const n = ys.length;
  if (n < 2) return 0;
  const mx = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  ys.forEach((y, x) => {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  });
  return num / den;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function autonomyVerdict(rows: ChapterWork[]): Verdict {
  const scores = rows.map((r) => r.score);
  const k = Math.max(1, Math.round(scores.length / 3));
  const first = Math.round(avg(scores.slice(0, k)));
  const last = Math.round(avg(scores.slice(-k)));
  const s = slope(scores);
  if (rows.length < 3) return { kind: "tooEarly", slope: s, first, last };
  const kind: VerdictKind = s > 3 ? "progress" : s < -3 || last < 50 ? "effort" : "steady";
  return { kind, slope: s, first, last };
}

/** Ce que Mishka pense de l'ensemble : 3 ou 4 phrases. */
export function mishkaReview(rows: ChapterWork[], v: Verdict, who: { name: string | null; gender: Gender }): string[] {
  const g = who.gender;
  const toi = who.name ? `${who.name}, ` : "";
  const sum = (f: (r: ChapterWork) => number) => rows.reduce((n, r) => n + f(r), 0);
  const ft = sum((r) => r.firstTry), wm = sum((r) => r.withMisses), wh = sum((r) => r.withHelp);
  const all = ft + wm + wh;
  if (!all)
    return [
      `${toi}je suis passée voir tes statistiques… elles attendent ton premier exercice !`,
      "Ici, je regarderai comment tu travailles : du premier coup, après quelques essais, ou avec la solution.",
      "Le plus beau, c’est quand on voit quelqu’un devenir autonome. Je compte sur toi !",
    ];
  const pct = (x: number) => Math.round((x / all) * 100);
  const lines = [`${toi}j’ai regardé tes ${all} exercices réussis, chapitre par chapitre.`];
  lines.push(
    `${pct(ft)} % du premier coup, ${pct(wm)} % après des essais ratés, ${pct(wh)} % avec la solution ou du code collé.`,
  );
  if (v.kind === "tooEarly")
    lines.push("C’est encore un peu tôt pour voir une tendance : il me faut au moins trois chapitres.", "Continue comme ça, et je reviendrai te dire comment tu évolues !");
  else if (v.kind === "progress")
    lines.push(
      `Ton autonomie est passée de ${v.first} à ${v.last} sur 100 : tu as besoin de moins en moins d’aide au fil du parcours.`,
      "C’est exactement ce que j’espérais en créant Kya. Je suis fière de toi. 🚀",
    );
  else if (v.kind === "steady")
    lines.push(
      `Ton autonomie reste stable, autour de ${v.last} sur 100. Tu es ${accord(g, "régulier", "régulière", "régulier·e")}, et c’est précieux.`,
      wm > ft ? "Les essais ratés, c’est là qu’on apprend vraiment : continue à chercher avant de demander de l’aide." : "Pour monter encore, attaque les exercices les plus durs sans regarder les indices tout de suite.",
    );
  else
    lines.push(
      `Ton autonomie est passée de ${v.first} à ${v.last} sur 100 : la solution revient de plus en plus souvent.`,
      "Mon conseil : essaie au moins trois fois et relis l’énoncé avant d’ouvrir la solution. Se tromper, c’est normal, c’est même comme ça qu’on progresse.",
    );
  return lines.slice(0, 4);
}
