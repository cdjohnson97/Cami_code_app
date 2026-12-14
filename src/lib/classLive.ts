import { findExerciseEntry } from "./staffExercises";

// La classe en direct (onglet « En direct » de l'enseignant·e). Chaque élève envoie un signe de vie
// (site : toutes les 30 s ; VS Code : toutes les 2 min) qui devient `users.live` ; ces fonctions disent
// qui est actif, qui est bloqué·e, et dans quel ordre les montrer. Voir
// docs/superpowers/specs/2026-12-14-classe-en-direct-design.md.

export const ACTIVE_MS = 120_000;
export const STUCK_MS = 600_000;
export const STUCK_FAILS = 5;

export type Via = "web" | "vscode";
export type Live = { seenAt: number; exerciseId: string | null; since: number; fails: number; via: Via };
export type Beat = { exerciseId: string | null; fails: number; via: Via };
export type LiveState = "stuck" | "active" | "idle" | "never";

export type LiveCard = {
  id: string;
  name: string;
  state: LiveState;
  seenAt: number | null;
  via: Via | null;
  exerciseId: string | null;
  exerciseTitle: string | null;
  chapterTitle: string | null;
  since: number | null;
  fails: number;
  done: boolean;
};

/** Le nouveau `live` après un signe de vie : « depuis » est gardé tant que l'exercice ne change pas. */
export function nextLive(prev: Live | null, beat: Beat, now: number): Live {
  const same = !!prev && prev.exerciseId === beat.exerciseId;
  return { seenAt: now, exerciseId: beat.exerciseId, since: same ? prev!.since : now, fails: Math.max(0, Math.round(beat.fails)), via: beat.via };
}

export function liveCard(s: { id: string; name: string; live: Live | null; completed: Record<string, boolean> }, now: number): LiveCard {
  const l = s.live;
  const entry = l?.exerciseId ? findExerciseEntry(l.exerciseId) : undefined;
  const done = !!(l?.exerciseId && s.completed[l.exerciseId]);
  let state: LiveState = "never";
  if (l) {
    const active = now - l.seenAt <= ACTIVE_MS;
    const stuck = active && !!entry && !done && (now - l.since > STUCK_MS || l.fails > STUCK_FAILS);
    state = stuck ? "stuck" : active ? "active" : "idle";
  }
  return {
    id: s.id,
    name: s.name,
    state,
    seenAt: l?.seenAt ?? null,
    via: l?.via ?? null,
    exerciseId: entry ? l!.exerciseId : null,
    exerciseTitle: entry?.exerciseTitle ?? null,
    chapterTitle: entry?.chapterTitle ?? null,
    since: l?.since ?? null,
    fails: l?.fails ?? 0,
    done,
  };
}

const ORDER: Record<LiveState, number> = { stuck: 0, active: 1, idle: 2, never: 3 };

export function liveBoard(students: { id: string; name: string; live: Live | null; completed: Record<string, boolean> }[], now: number): LiveCard[] {
  return students
    .map((s) => liveCard(s, now))
    .sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name, "fr"));
}
