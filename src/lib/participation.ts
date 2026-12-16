import type { DevoirCell } from "./devoirs";

// Participation à un exercice donné par le ou la prof (2026-12-16) : qui l'a fait, qui l'a réussi, et une note de
// participation sur 20. Elle dit si l'élève a travaillé, pas son niveau. Pur et testé.

type Cell = Pick<DevoirCell, "status" | "late">;
export const PARTICIPATION_RULE = "20 = réussi à temps · 15 = réussi en retard · 10 = essayé sans réussir · 0 = pas commencé";

export function participationNote(c: Cell): number {
  if (c.status === "passed") return c.late ? 15 : 20;
  return c.status === "started" ? 10 : 0;
}

export function participationStats(cells: Cell[]) {
  const total = cells.length;
  const passed = cells.filter((c) => c.status === "passed").length;
  const tried = cells.filter((c) => c.status === "started").length;
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  const sum = cells.reduce((a, c) => a + participationNote(c), 0);
  return { total, passed, tried, none: total - passed - tried, worked: passed + tried, participation: pct(passed + tried), success: pct(passed), average: total ? Math.round((sum / total) * 10) / 10 : 0 };
}
