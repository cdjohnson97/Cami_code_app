import { describe, expect, it } from "vitest";
import { PASTE_LIMIT, PASTE_WINDOW_MS, pasteStatus, withPaste } from "@/lib/pasteQuota";

const H = 3_600_000;
const NOW = 100 * H;

describe("collages de code limités", () => {
  it("5 collages par 24 h", () => {
    expect(PASTE_LIMIT).toBe(5);
    expect(PASTE_WINDOW_MS).toBe(24 * H);
  });
  it("compte seulement les 24 dernières heures", () => {
    const times = [NOW - 25 * H, NOW - 23 * H, NOW - H];
    expect(pasteStatus(times, NOW)).toEqual({ used: 2, left: 3, allowed: true, nextAt: null });
  });
  it("refuse le 6e collage et dit quand le prochain sera possible", () => {
    const times = [NOW - 20 * H, NOW - 10 * H, NOW - 3 * H, NOW - 2 * H, NOW - H];
    expect(pasteStatus(times, NOW)).toEqual({ used: 5, left: 0, allowed: false, nextAt: NOW + 4 * H });
  });
  it("withPaste ajoute le collage et oublie les vieux", () => {
    expect(withPaste([NOW - 30 * H, NOW - H], NOW)).toEqual([NOW - H, NOW]);
  });
  it("ignore les valeurs qui ne sont pas des dates", () => {
    expect(pasteStatus([Number.NaN, NOW + H, -5] as number[], NOW).used).toBe(0);
  });
});
