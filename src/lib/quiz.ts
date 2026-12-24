// Les exercices « à cocher » et « à ranger », communs à KyaCode Pro et à la partie Protection. Affichés par components/parts/Quiz.tsx.
/** Une ligne ou une carte à cocher. `ok` : elle fait partie de la bonne réponse. */
export type PickItem = { t: string; ok?: boolean; why: string };
export type PickQuiz = { kind: "pick"; view: "cards" | "doc"; docTitle?: string; items: PickItem[] };
export type SortQuiz = { kind: "sort"; cats: string[]; items: { t: string; cat: number; why: string }[] };
export type Quiz = PickQuiz | SortQuiz;

/** La réponse : les numéros cochés (« 0,2 »), ou la catégorie de chaque élément (« 1,-,0 »). */
export const picked = (answer: string): number[] => answer.split(",").filter((x) => /^\d+$/.test(x)).map(Number);
export const sorted = (answer: string, n: number): (number | null)[] => {
  const parts = answer.split(",");
  return Array.from({ length: n }, (_, i) => (/^\d+$/.test(parts[i] ?? "") ? Number(parts[i]) : null));
};

/** `marks` : vrai ou faux pour chaque élément répondu. */
export type QuizVerdict = { ok: boolean; message: string; marks: (boolean | null)[] };

/** `tu` : on tutoie l'élève, on vouvoie un professionnel. */
export function judgeQuiz(ex: Quiz & { win: string }, answer: string, tu = false): QuizVerdict {
  if (ex.kind === "pick") {
    const sel = new Set(picked(answer));
    const marks = ex.items.map((it, i) => (sel.has(i) ? !!it.ok : null));
    const extra = marks.filter((m) => m === false).length;
    const missing = ex.items.filter((it, i) => it.ok && !sel.has(i)).length;
    if (!sel.size) return { ok: false, message: tu ? "Choisis au moins une réponse." : "Choisissez au moins une réponse.", marks };
    if (!extra && !missing) return { ok: true, message: ex.win, marks };
    const parts = [extra && (extra > 1 ? `${extra} choix sont en trop` : "1 choix est en trop"), missing && (missing > 1 ? `il en manque ${missing}` : "il en manque 1")].filter(Boolean).join(", et ");
    return { ok: false, message: `Pas encore : ${parts}.`, marks };
  }
  const got = sorted(answer, ex.items.length);
  const marks = got.map((c, i) => (c === null ? null : c === ex.items[i].cat));
  if (got.includes(null)) return { ok: false, message: tu ? "Range chaque élément avant de vérifier." : "Rangez chaque élément avant de vérifier.", marks: marks.map(() => null) };
  const wrong = marks.filter((m) => !m).length;
  return wrong ? { ok: false, message: wrong > 1 ? `${wrong} éléments sont mal rangés.` : "Un élément est mal rangé.", marks } : { ok: true, message: ex.win, marks };
}

export const quizSolution = (ex: Quiz): string => (ex.kind === "pick" ? ex.items.flatMap((it, i) => (it.ok ? [i] : [])).join(",") : ex.items.map((it) => it.cat).join(","));
