// When Mishka comes by. Pure (tested): the caller gives the event, the page and `rand`.
// She never interrupts typing, never shows in Kya's story, and waits 30 s between two visits
// (except to celebrate a finished chapter).

export type VisitKind = "work" | "congrats" | "chapterDone" | "withKya";
export type VisitInput = {
  event: "page" | "exerciseDone" | "chapterDone" | "homeIdle";
  /** `route.view` */
  view: string;
  now: number;
  lastVisit: number | null;
  /** Focus in a code editor. */
  editing: boolean;
  /** Splash screen, an open dialog, or the « Mishka passe me voir » switch off. */
  blocked: boolean;
  /** How many exercises were completed at once (more than 1: the account merge, not a success). */
  burst: number;
};

export const MIN_GAP_MS = 30_000;

const WORK_CHANCE = 0.6;
const CONGRATS_CHANCE = 0.6;
const WITH_KYA_CHANCE = 0.85;

export function nextVisit(i: VisitInput, rand: () => number): VisitKind | null {
  if (i.blocked || i.editing || (i.view === "kya" || i.view === "complexite" || i.view === "complexite-python")) return null;
  if (i.event === "chapterDone") return "chapterDone";
  if (i.event === "exerciseDone" && i.burst > 1) return null;
  if (i.lastVisit !== null && i.now - i.lastVisit < MIN_GAP_MS) return null;
  if (i.event === "exerciseDone") return rand() < CONGRATS_CHANCE ? "congrats" : null;
  if (i.event === "page") return i.view !== "chapter" && rand() < WORK_CHANCE ? "work" : null;
  if (i.event === "homeIdle") return i.view === "home" && rand() < WITH_KYA_CHANCE ? "withKya" : null;
  return null;
}
