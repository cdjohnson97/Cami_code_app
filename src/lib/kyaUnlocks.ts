// Which of Kya's outfits are unlocked, from the learner's progress. Pure functions (tested).
import { CURRICULUM, PHASE_ORDER } from "./curriculum";
import type { Unlock } from "./kyaLook";

/** Anything unlocked by progress: one of Kya's outfits, one of Mishka's accessories… */
type Lockable = { unlock: Unlock };
import { chapterDone, completedCount, totalExerciseCount } from "./progress";
import type { Chapter } from "./types";

export type Achievements = { exercises: number; chapters: number; parts: number; total: number };

export function achievements(completed: Record<string, boolean>): Achievements {
  let chapters = 0;
  let parts = 0;
  for (const pid of PHASE_ORDER) {
    const list = CURRICULUM[pid].chapters as Chapter[];
    const done = list.filter((ch) => chapterDone(ch, completed)).length;
    chapters += done;
    if (list.length && done === list.length) parts++;
  }
  return { exercises: completedCount(completed), chapters, parts, total: totalExerciseCount() };
}

export function isUnlocked(outfit: Lockable, a: Achievements): boolean {
  const u = outfit.unlock;
  if (!u) return true;
  if (u.kind === "exercises") return a.exercises >= u.n;
  if (u.kind === "chapters") return a.chapters >= u.n;
  if (u.kind === "part") return a.parts >= 1;
  return a.total > 0 && a.exercises >= a.total;
}

/** « Encore 3 exercices », « Termine un chapitre »… */
export function unlockHint(outfit: Lockable, a: Achievements): string {
  const u = outfit.unlock;
  if (!u) return "";
  if (u.kind === "exercises") {
    const left = Math.max(0, u.n - a.exercises);
    return `Réussis ${u.n} exercices (encore ${left})`;
  }
  if (u.kind === "chapters") return u.n === 1 ? "Termine un chapitre" : `Termine ${u.n} chapitres`;
  if (u.kind === "part") return "Termine une partie entière du parcours";
  return "Termine tout le parcours";
}

/** Progress towards an outfit, in [0, 1] (for the little bar on a locked card). */
export function unlockProgress(outfit: Lockable, a: Achievements): number {
  const u = outfit.unlock;
  if (!u) return 1;
  if (u.kind === "exercises") return Math.min(1, a.exercises / u.n);
  if (u.kind === "chapters") return Math.min(1, a.chapters / u.n);
  if (u.kind === "part") return a.parts >= 1 ? 1 : 0;
  return a.total ? Math.min(1, a.exercises / a.total) : 0;
}

