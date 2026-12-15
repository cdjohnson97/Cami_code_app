import type { Help } from "./teacherDashboard";

// Le défi de la semaine (2026-12-15) : un exercice commun à la classe (du parcours ou écrit par le prof),
// avec un classement. Règles pures, partagées par les routes et testées.

export type ChallengeEntry = {
  studentId: string;
  name: string;
  passed: boolean;
  /** Date de la première réussite (ms), si on la connaît. */
  at: number | null;
  /** Essais ratés (les « Vérifier » ratés). */
  attempts: number;
  help: Help;
  /** Code commencé mais pas réussi. */
  started: boolean;
};
export type RankedEntry = ChallengeEntry & { rank: number };

const DAY = 86_400_000;

/**
 * Le classement : seules comptent les réussites PENDANT le défi. Sans aide (solution, collage) d'abord, puis le
 * moins d'essais ratés, puis le plus rapide. Le reste est rangé à part.
 */
export function challengeBoard(entries: ChallengeEntry[], startAt: number, endAt: number) {
  const ranked: ChallengeEntry[] = [];
  const before: ChallengeEntry[] = [];
  const late: ChallengeEntry[] = [];
  const trying: ChallengeEntry[] = [];
  const waiting: ChallengeEntry[] = [];
  for (const x of entries) {
    if (x.passed) {
      if (x.at === null || x.at < startAt) before.push(x);
      else if (x.at > endAt) late.push(x);
      else ranked.push(x);
    } else (x.started || x.attempts > 0 ? trying : waiting).push(x);
  }
  ranked.sort((a, b) => Number(!!a.help) - Number(!!b.help) || a.attempts - b.attempts || a.at! - b.at!);
  const byName = (a: ChallengeEntry, b: ChallengeEntry) => a.name.localeCompare(b.name, "fr");
  return {
    ranked: ranked.map((x, i): RankedEntry => ({ ...x, rank: i + 1 })),
    before: before.sort(byName),
    late: late.sort(byName),
    trying: trying.sort(byName),
    waiting: waiting.sort(byName),
  };
}

/** Début et fin d'un défi : une semaine par défaut ; entre 1 heure et 31 jours. */
export function challengeWindow(startAt: number, endAt: number | null): { startAt: number; endAt: number } | null {
  const end = endAt ?? startAt + 7 * DAY;
  const len = end - startAt;
  return len >= 3_600_000 && len <= 31 * DAY ? { startAt, endAt: end } : null;
}

export const MEDALS = ["🥇", "🥈", "🥉"];
