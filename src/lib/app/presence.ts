import { findExerciseEntry } from "@/lib/staffExercises";

// Ce que le site montre quand l'élève travaille dans VS Code. L'extension donne signe de vie
// (POST /api/app/presence) à l'ouverture d'un exercice puis toutes les 2 minutes tant que VS Code
// a le focus ; le site relit GET /api/app/presence toutes les minutes.

export const LIVE_MS = 5 * 60_000;
const SHOW_MS = 7 * 86_400_000;

export type Presence = { seenAt: number; exerciseId: string | null };
export type PresenceView = {
  live: boolean;
  seenAt: number;
  exerciseId: string | null;
  exerciseTitle: string | null;
  chapterId: string | null;
};

export function cleanExerciseId(v: unknown): string | null {
  return typeof v === "string" && /^[\w-]{1,64}$/.test(v) ? v : null;
}

export function presenceView(p: Presence | null | undefined, now: number): PresenceView | null {
  if (!p || now - p.seenAt > SHOW_MS) return null;
  const entry = p.exerciseId ? findExerciseEntry(p.exerciseId) : undefined;
  return {
    live: now - p.seenAt <= LIVE_MS,
    seenAt: p.seenAt,
    exerciseId: entry ? p.exerciseId : null,
    exerciseTitle: entry?.exerciseTitle ?? null,
    chapterId: entry?.chapterId ?? null,
  };
}
