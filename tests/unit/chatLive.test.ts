import { describe, expect, it } from "vitest";
import { applyEvent, applyTyping, DELETED, type ChatMsg } from "@/lib/chatLive";
import { TYPING_MS } from "@/lib/classNews";

const msg = (id: string, createdAt: number, replyTo: ChatMsg["replyTo"] = null): ChatMsg => ({ id, authorId: `a-${id}`, authorName: id, role: "student", text: id, createdAt, replyTo });

describe("ce que l'écran fait d'un événement", () => {
  it("ajoute un message à sa place, une seule fois", () => {
    const list = [msg("a", 1), msg("c", 3)];
    const next = applyEvent(list, { type: "message", message: msg("b", 2) });
    expect(next.map((m) => m.id)).toEqual(["a", "b", "c"]);
    expect(applyEvent(next, { type: "message", message: msg("b", 2) })).toBe(next);
  });
  it("retire un message supprimé, et sa citation", () => {
    const list = [msg("a", 1), msg("b", 2, { id: "a", authorName: "a", text: "a" })];
    expect(applyEvent(list, { type: "supprime", id: "a" })).toMatchObject([{ id: "b", replyTo: { id: "a", text: DELETED } }]);
  });
  it("« écrit » : pas moi, s'efface après un délai ou à l'arrivée du message", () => {
    const one = applyTyping([], { type: "ecrit", id: "x", name: "X" }, "moi", 1000);
    expect(one.map((w) => w.id)).toEqual(["x"]);
    expect(applyTyping(one, { type: "ecrit", id: "moi", name: "Moi" }, "moi", 1000).map((w) => w.id)).toEqual(["x"]);
    expect(applyTyping(one, null, "moi", 1000 + TYPING_MS + 1)).toEqual([]);
    expect(applyTyping(one, { type: "message", message: { ...msg("m", 1), authorId: "x" } }, "moi", 1500)).toEqual([]);
  });
});
