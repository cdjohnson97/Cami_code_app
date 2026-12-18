// L'accueil de l'élève qui revient (HomeDashboard) : où reprendre, depuis quand, sa semaine, la
// prochaine tenue de Kya. Fonctions pures, testées (tests/unit/resume.test.ts).
import { flatChapters, missionPartOf, findChapterEntry, firstUnfinishedChapterId } from "./progress";
import { isProId } from "./pro/course";
import { OUTFITS } from "./kyaLook";
import { achievements, isUnlocked, unlockHint, unlockProgress } from "./kyaUnlocks";
import type { Chapter, Exercise, Phase } from "./types";

/** Le dernier endroit du parcours où l'élève était (chapitre ouvert, exercice touché). Synchronisé. */
export type LastPlace = { chapterId: string; exerciseId: string | null; at: number };

export function withLastPlace(prev: LastPlace | null, chapterId: string, exerciseId: string | null, now: number): LastPlace {
  const keep = exerciseId ?? (prev?.chapterId === chapterId ? prev.exerciseId : null);
  return { chapterId, exerciseId: keep, at: now };
}

/** Le chapitre qui contient cet exercice. */
export function chapterOfExercise(exerciseId: string): string | null {
  for (const e of flatChapters()) if (e.chapter.exercises.some((x) => x.id === exerciseId)) return e.chapter.id;
  return null;
}

export type ResumePoint = {
  chapterId: string;
  chapter: Chapter;
  phase: Phase;
  exerciseId: string;
  exercise: Exercise;
  index: number;
  count: number;
  doneInChapter: number;
  /** Code commencé (différent de l'énoncé), sinon null. */
  draft: string | null;
  /** Quand l'élève y était (null : jamais venu). */
  at: number | null;
  /** Le chapitre où il était est fini : on propose le suivant. */
  moved: boolean;
};

export function resumePoint(s: { completed: Record<string, boolean>; code: Record<string, string>; lastPlace: LastPlace | null }): ResumePoint {
  const last = s.lastPlace && findChapterEntry(s.lastPlace.chapterId) ? s.lastPlace : null;
  let entry = findChapterEntry(last?.chapterId ?? firstUnfinishedChapterId(s.completed))!;
  let moved = false;
  if (entry.chapter.exercises.every((x) => s.completed[x.id])) {
    const next = findChapterEntry(firstUnfinishedChapterId(s.completed));
    if (next && next.chapter.id !== entry.chapter.id) {
      entry = next;
      moved = !!last;
    }
  }
  const list = entry.chapter.exercises;
  const wanted = !moved && last?.exerciseId ? list.findIndex((x) => x.id === last.exerciseId && !s.completed[x.id]) : -1;
  const firstOpen = list.findIndex((x) => !s.completed[x.id]);
  const index = wanted >= 0 ? wanted : firstOpen >= 0 ? firstOpen : list.length - 1;
  const exercise = list[index];
  const code = s.code[exercise.id];
  return {
    chapterId: entry.chapter.id,
    chapter: entry.chapter,
    phase: entry.phase,
    exerciseId: exercise.id,
    exercise,
    index,
    count: list.length,
    doneInChapter: list.filter((x) => s.completed[x.id]).length,
    // (une mission Git ou SQL ne se montre pas comme un brouillon de Python)
    draft: !missionPartOf(entry.chapter.id) && code && code.trim() && code.trim() !== exercise.starter.trim() ? code : null,
    at: last?.at ?? null,
    moved,
  };
}

/** « à l’instant », « il y a 5 min », « il y a 3 h », « hier », « il y a 4 jours ». */
export function timeAgo(at: number, now: number): string {
  const s = Math.max(0, (now - at) / 1000);
  if (s < 60) return "à l’instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  const days = Math.floor(s / 86400);
  return days === 1 ? "hier" : `il y a ${days} jours`;
}

export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Bonjour";
  if (hour >= 12 && hour < 18) return "Bon après-midi";
  if (hour >= 18 && hour < 23) return "Bonsoir";
  return "Encore debout";
}

/** Exercices réussis par jour sur les 7 derniers jours (aujourd'hui en dernier). */
export function weekActivity(completedAt: Record<string, number>, now: number): { label: string; count: number; today: boolean }[] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, k) => {
    const day = new Date(start);
    day.setDate(start.getDate() - (6 - k));
    const from = day.getTime();
    const to = from + 86_400_000;
    const count = Object.entries(completedAt).filter(([id, t]) => t >= from && t < to && !isProId(id)).length;
    return { label: day.toLocaleDateString("fr-FR", { weekday: "short" }), count, today: k === 6 };
  });
}

/** La prochaine tenue de Kya à débloquer, et ce qu'il reste à faire. */
export function nextOutfit(completed: Record<string, boolean>) {
  const a = achievements(completed);
  const o = OUTFITS.find((x) => x.unlock && !isUnlocked(x, a));
  return o ? { id: o.id, name: o.name, emoji: o.emoji, left: unlockHint(o, a), progress: unlockProgress(o, a) } : null;
}

/** Un élève qui revient : connecté, ou qui a déjà travaillé sur cet appareil. */
export function isReturning(s: { signedIn: boolean; done: number; lastPlace: LastPlace | null }): boolean {
  return s.signedIn || s.done > 0 || !!s.lastPlace;
}
