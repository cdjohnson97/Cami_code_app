import { exerciseStatus, type ExerciseStatus } from "./adminStats";
import { findChapterEntry } from "./progress";
import { findExerciseEntry } from "./staffExercises";
import { helpOf, type Help } from "./teacherDashboard";

// Les devoirs riches : plusieurs exercices du parcours par devoir, suivi « réussi / essayé / pas fait »
// calculé à partir de la progression (plus de bouton « Rendre »). Pas de note, décision de l'utilisateur.

export const MAX_DEVOIR_EXERCISES = 20;

/** Les exercices d'un devoir ; un ancien devoir n'en a qu'un (`exerciseId`). */
export function devoirExercises(d: { exerciseId?: string; exerciseIds?: string[] }): string[] {
  return d.exerciseIds?.length ? d.exerciseIds : d.exerciseId ? [d.exerciseId] : [];
}

/** Liste reçue du formulaire : exercices connus du cours, sans doublon, 1 à 20 ; sinon null. */
/** Un exercice écrit par un·e prof, dans un devoir : `custom:<id Mongo>` (lib/customExercise.ts). */
export const isCustomId = (id: unknown): id is string => typeof id === "string" && /^custom:[0-9a-f]{24}$/.test(id);
export const customObjectId = (id: string) => id.slice("custom:".length);
/** Où en est un·e élève sur un exercice de prof (collection custom_submissions, corrigé par le serveur). */
export type CustomState = { passed: boolean; passedAt: number | null; started: boolean; pasted: boolean; attempts?: number };

export function cleanExerciseIds(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const ids = [...new Set(v)];
  if (!ids.length || ids.length > MAX_DEVOIR_EXERCISES) return null;
  return ids.every((id) => isCustomId(id) || (typeof id === "string" && !!findExerciseEntry(id))) ? (ids as string[]) : null;
}

type Progress = { completed?: Record<string, boolean>; completedAt?: Record<string, number>; code?: Record<string, string>; usedSolution?: Record<string, boolean>; usedPaste?: Record<string, boolean> };
/** `help` : solution vue ou code collé pour cet exercice (même s'il n'est pas encore réussi). */
export type DevoirCell = { exerciseId: string; status: ExerciseStatus; late: boolean; help: Help; early: boolean };
/** Examen : heure de début et heure de fin exactes (ms). Sans elles, la date limite vaut jusqu'à la fin du jour. */
export type ExamWindow = { startAt?: number | null; endAt?: number | null };
export type DevoirRow = { cells: DevoirCell[]; passed: number; total: number; state: "done" | "in_progress" | "todo" };

export const starterOf = (id: string) => {
  const entry = findExerciseEntry(id);
  return entry ? findChapterEntry(entry.chapterId)?.chapter.exercises.find((e) => e.id === id)?.starter ?? "" : "";
};

/** Où en est un·e élève sur un devoir. En retard = réussi après la fin du jour de la date limite. */
export function devoirRow(p: Progress | null | undefined, exerciseIds: string[], dueDate: number | null, exam: ExamWindow = {}, custom: Record<string, CustomState> = {}): DevoirRow {
  const deadline = devoirDeadline(dueDate, exam.endAt);
  const start = exam.startAt ?? null;
  const cells = exerciseIds.map((id): DevoirCell => {
    if (isCustomId(id)) {
      const c = custom[id];
      const status: ExerciseStatus = c?.passed ? "passed" : c?.started ? "started" : "todo";
      const at = c?.passedAt;
      const timed = status === "passed" && typeof at === "number";
      return { exerciseId: id, status, late: timed && deadline !== null && at > deadline, help: c?.pasted ? "paste" : null, early: timed && start !== null && at < start };
    }
    const status = exerciseStatus(p ?? {}, { id, starter: starterOf(id) });
    const at = p?.completedAt?.[id];
    return { exerciseId: id, status, late: status === "passed" && deadline !== null && typeof at === "number" && at > deadline, help: helpOf(p ?? {}, id), early: status === "passed" && start !== null && typeof at === "number" && at < start };
  });
  const passed = cells.filter((c) => c.status === "passed").length;
  const state = passed === cells.length && cells.length ? "done" : cells.some((c) => c.status !== "todo") ? "in_progress" : "todo";
  return { cells, passed, total: cells.length, state };
}

/** Le dernier instant pour rendre : la fin exacte d'un examen, sinon la fin du jour de la date limite. */
export function devoirDeadline(dueDate: number | null, endAt?: number | null): number | null {
  return endAt ?? (dueDate === null ? null : endOfDay(dueDate));
}

function endOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
/** « 8 h », « 10 h 30 ». */
function hour(d: Date) {
  return d.getMinutes() ? `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}` : `${d.getHours()} h`;
}

/**
 * Quand se passe un devoir : à venir (examen pas commencé), ouvert, ou terminé ; avec le texte à afficher.
 * Un devoir simple est ouvert jusqu'à la fin du jour de sa date limite ; un examen, entre ses deux heures.
 */
export function devoirWhen(d: { dueDate: string | null; startAt?: string | null; endAt?: string | null }, now: number): { phase: "upcoming" | "open" | "closed"; text: string } {
  if (d.startAt && d.endAt) {
    const s = new Date(d.startAt);
    const e = new Date(d.endAt);
    if (now < s.getTime()) return { phase: "upcoming", text: `Examen le ${dayFmt.format(s)}, de ${hour(s)} à ${hour(e)}` };
    if (now <= e.getTime()) return { phase: "open", text: `Examen en cours, jusqu’à ${hour(e)}` };
    return { phase: "closed", text: `Examen terminé (${dayFmt.format(e)}, ${hour(e)})` };
  }
  if (!d.dueDate) return { phase: "open", text: "Sans date limite" };
  const due = new Date(d.dueDate);
  return now > endOfDay(due.getTime()) ? { phase: "closed", text: `Terminé le ${dayFmt.format(due)}` } : { phase: "open", text: `Pour le ${dayFmt.format(due)}` };
}

