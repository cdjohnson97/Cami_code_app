import { describe, expect, it } from "vitest";
import { NOTE_MAX, NOTE_TTL_MS, cleanNote, pendingNotes } from "@/lib/liveNotes";

describe("les commentaires du prof", () => {
  it("valide un commentaire", () => {
    expect(cleanNote({ exerciseId: "a1", line: 4, text: "  regarde ta condition  " })).toEqual({ exerciseId: "a1", line: 4, text: "regarde ta condition" });
    expect(cleanNote({ exerciseId: "a1", line: -1, text: "x" })).toBeNull();
    // un mot sur tout l'exercice, et un exercice écrit par le prof
    expect(cleanNote({ exerciseId: "a1", line: 0, text: "x" })?.line).toBe(0);
    expect(cleanNote({ exerciseId: `custom:${"a".repeat(24)}`, line: 2, text: "x" })).not.toBeNull();
    expect(cleanNote({ exerciseId: "custom:zz", line: 2, text: "x" })).toBeNull();
    expect(cleanNote({ exerciseId: "a1", line: 2.5, text: "x" })).toBeNull();
    expect(cleanNote({ exerciseId: "a1", line: 3, text: "   " })).toBeNull();
    expect(cleanNote({ exerciseId: "a$1", line: 3, text: "x" })).toBeNull();
    expect(cleanNote({ exerciseId: "a1", line: 3, text: "x".repeat(NOTE_MAX + 1) })).toBeNull();
    expect(cleanNote(null)).toBeNull();
  });

  it("ne montre que les commentaires non lus de moins de 24 h, du plus ancien au plus récent", () => {
    const now = 1_000_000_000_000;
    const n = (id: string, ago: number, read = false) => ({ id, createdAt: now - ago, readAt: read ? now : null });
    expect(NOTE_TTL_MS).toBe(86_400_000);
    const out = pendingNotes([n("b", 1000), n("a", 5000), n("lu", 10, true), n("vieux", NOTE_TTL_MS + 1)], now);
    expect(out.map((x) => x.id)).toEqual(["a", "b"]);
  });
});
