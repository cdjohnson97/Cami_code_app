// How many blocks of code a learner may paste into an exercise: 5 per rolling 24 hours. Pure
// (tested). The paste times are kept on the device (`pasteTimes` in the store). Mishka reminds the
// learner of the rule at each paste (MishkaCameo, "mishka-say" event from ExerciseCard).

export const PASTE_LIMIT = 5;
export const PASTE_WINDOW_MS = 24 * 3_600_000;

export type PasteStatus = { used: number; left: number; allowed: boolean; nextAt: number | null };

/** The pastes still counted at `now` (a time in the future or not a number is ignored). */
const recent = (times: number[], now: number) =>
  times.filter((t) => Number.isFinite(t) && t > now - PASTE_WINDOW_MS && t <= now).sort((a, b) => a - b);

export function pasteStatus(times: number[], now: number): PasteStatus {
  const r = recent(times, now);
  const used = r.length;
  const allowed = used < PASTE_LIMIT;
  return { used, left: Math.max(0, PASTE_LIMIT - used), allowed, nextAt: allowed ? null : r[used - PASTE_LIMIT] + PASTE_WINDOW_MS };
}

/** The list after a paste at `now`, without the pastes too old to count. */
export const withPaste = (times: number[], now: number) => [...recent(times, now), now];
