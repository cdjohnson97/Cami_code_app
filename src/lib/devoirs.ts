import { exerciseStatus, type ExerciseStatus } from "./adminStats";
import { findChapterEntry } from "./progress";
import { findExerciseEntry } from "./staffExercises";

// Les devoirs riches : plusieurs exercices du parcours par devoir, suivi « réussi / essayé / pas fait »
// calculé à partir de la progression (plus de bouton « Rendre »). Pas de note, décision de l'utilisateur.

export const MAX_DEVOIR_EXERCISES = 20;

/** Les exercices d'un devoir ; un ancien devoir n'en a qu'un (`exerciseId`). */
export function devoirExercises(d: { exerciseId?: string; exerciseIds?: string[] }): string[] {
  return d.exerciseIds?.length ? d.exerciseIds : d.exerciseId ? [d.exerciseId] : [];
}

/** Liste reçue du formulaire : exercices connus du cours, sans doublon, 1 à 20 ; sinon null. */
export function cleanExerciseIds(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const ids = [...new Set(v)];
  if (!ids.length || ids.length > MAX_DEVOIR_EXERCISES) return null;
  return ids.every((id) => typeof id === "string" && !!findExerciseEntry(id)) ? (ids as string[]) : null;
}

type Progress = { completed?: Record<string, boolean>; completedAt?: Record<string, number>; code?: Record<string, string> };
export type DevoirCell = { exerciseId: string; status: ExerciseStatus; late: boolean };
export type DevoirRow = { cells: DevoirCell[]; passed: number; total: number; state: "done" | "in_progress" | "todo" };

const starterOf = (id: string) => {
  const entry = findExerciseEntry(id);
  return entry ? findChapterEntry(entry.chapterId)?.chapter.exercises.find((e) => e.id === id)?.starter ?? "" : "";
};

/** Où en est un·e élève sur un devoir. En retard = réussi après la fin du jour de la date limite. */
export function devoirRow(p: Progress | null | undefined, exerciseIds: string[], dueDate: number | null): DevoirRow {
  const deadline = dueDate === null ? null : endOfDay(dueDate);
  const cells = exerciseIds.map((id) => {
    const status = exerciseStatus(p ?? {}, { id, starter: starterOf(id) });
    const at = p?.completedAt?.[id];
    return { exerciseId: id, status, late: status === "passed" && deadline !== null && typeof at === "number" && at > deadline };
  });
  const passed = cells.filter((c) => c.status === "passed").length;
  const state = passed === cells.length && cells.length ? "done" : cells.some((c) => c.status !== "todo") ? "in_progress" : "todo";
  return { cells, passed, total: cells.length, state };
}

function endOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}
