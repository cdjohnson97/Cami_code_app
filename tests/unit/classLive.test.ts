import { describe, expect, it } from "vitest";
import { ACTIVE_MS, STUCK_FAILS, STUCK_MS, liveBoard, liveCard, nextLive, type Live } from "@/lib/classLive";
import { findExerciseEntry } from "@/lib/staffExercises";
import { flatChapters } from "@/lib/progress";

const now = 10_000_000_000;
const ex = flatChapters()[0].chapter.exercises[0].id;
const live = (p: Partial<Live>): Live => ({ seenAt: now, exerciseId: ex, since: now, fails: 0, via: "web", ...p });
const card = (l: Live | null, completed: Record<string, boolean> = {}) => liveCard({ id: "1", name: "Grâce", live: l, completed }, now);

describe("la classe en direct", () => {
  it("garde les seuils du programme", () => {
    expect([ACTIVE_MS, STUCK_MS, STUCK_FAILS]).toEqual([120_000, 600_000, 5]);
  });

  it("garde « depuis » tant que l'exercice ne change pas", () => {
    const a = nextLive(null, { exerciseId: ex, fails: 0, via: "web" }, now);
    expect(a.since).toBe(now);
    expect(nextLive(a, { exerciseId: ex, fails: 2, via: "web" }, now + 30_000)).toMatchObject({ since: now, fails: 2, seenAt: now + 30_000 });
    expect(nextLive(a, { exerciseId: "autre", fails: 0, via: "vscode" }, now + 30_000)).toMatchObject({ since: now + 30_000, via: "vscode" });
  });

  it("bloqué·e : plus de 10 min ou plus de 5 essais ratés, jamais si réussi", () => {
    expect(card(live({ since: now - STUCK_MS })).state).toBe("active");
    expect(card(live({ since: now - STUCK_MS - 1000 })).state).toBe("stuck");
    expect(card(live({ fails: 5 })).state).toBe("active");
    expect(card(live({ fails: 6 })).state).toBe("stuck");
    expect(card(live({ fails: 9 }), { [ex]: true }).state).toBe("active");
  });

  it("inactif après 2 min, « jamais vu » sans signe de vie", () => {
    expect(card(live({ seenAt: now - ACTIVE_MS })).state).toBe("active");
    expect(card(live({ seenAt: now - ACTIVE_MS - 1, fails: 9 })).state).toBe("idle");
    expect(card(null).state).toBe("never");
  });

  it("donne le titre de l'exercice et ignore un id inconnu", () => {
    const c = card(live({}));
    expect(c.exerciseTitle).toBe(findExerciseEntry(ex)!.exerciseTitle);
    expect(card(live({ exerciseId: "inconnu" })).exerciseTitle).toBeNull();
  });

  it("range : bloqués, actifs, inactifs, jamais vus, puis par nom", () => {
    const s = (id: string, name: string, l: Live | null) => ({ id, name, live: l, completed: {} });
    const board = liveBoard(
      [s("a", "Zoé", null), s("b", "Bénie", live({ seenAt: now - 600_000 })), s("c", "Destin", live({})), s("d", "Albertine", live({})), s("e", "Exaucé", live({ fails: 8 }))],
      now,
    );
    expect(board.map((c) => c.name)).toEqual(["Exaucé", "Albertine", "Destin", "Bénie", "Zoé"]);
  });
});
