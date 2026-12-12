// Ask Mishka to come and say something right now (MishkaCameo listens), e.g. the paste rule.
// A DOM event rather than store state: it is a one-off message, nothing to persist or sync.
export const MISHKA_SAY = "mishka-say";
export type MishkaSay = { text: string; stern?: boolean };

export function mishkaSay(detail: MishkaSay) {
  window.dispatchEvent(new CustomEvent<MishkaSay>(MISHKA_SAY, { detail }));
}

// Her opinion on the whole of the learner's work (stats page): several lines, and she takes her
// time — at least REVIEW_MIN_MS on screen, unless closed.
export const MISHKA_REVIEW = "mishka-review";
export const REVIEW_MIN_MS = 25_000;
export type MishkaReview = { lines: string[]; mood: "cheer" | "clap" | "talk" | "wave" };

export function mishkaSayReview(detail: MishkaReview) {
  window.dispatchEvent(new CustomEvent<MishkaReview>(MISHKA_REVIEW, { detail }));
}

/** How long each line stays, so the whole visit lasts at least `min` ms. */
export function reviewTimings(lines: string[], min = REVIEW_MIN_MS): number[] {
  const t = lines.map((l) => 3500 + l.length * 55);
  const total = t.reduce((a, b) => a + b, 0);
  if (total < min && t.length) t[t.length - 1] += min - total;
  return t;
}
