import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { NOTE_MAX, cleanReply } from "@/lib/liveNotes";
import { studentNotifs } from "@/lib/classNews";
import { teacherNotifications, type Dashboard } from "@/lib/teacherDashboard";

// L'élève répond au commentaire de son ou sa prof : la vraie route, avec une fausse base.
const s = vi.hoisted(() => ({ me: null as unknown, note: null as unknown as Record<string, unknown>, pushed: [] as { to: string[]; kind: string; title: string; body: string; url: string }[] }));
const eleve = new ObjectId();
const autre = new ObjectId();
const prof = new ObjectId();
const noteId = new ObjectId();
const classe = new ObjectId();

vi.mock("@/lib/app/requestUser", () => ({ userIdFromRequest: async () => s.me }));
vi.mock("@/lib/cloud/push", () => ({ notify: (to: ObjectId[], kind: string, m: { title: string; body: string; url: string }) => s.pushed.push({ to: to.map(String), kind, ...m }) }));
vi.mock("@/lib/cloud/mongo", () => ({
  collections: () => ({
    liveNotes: {
      findOne: async (f: { _id: ObjectId; studentId: ObjectId }) => (f._id.equals(noteId) && f.studentId.equals(s.note.studentId as ObjectId) ? { ...s.note } : null),
      updateOne: async (f: Record<string, unknown>, u: { $set: Record<string, unknown> }) => {
        if ("reply" in f && s.note.reply) return { matchedCount: 0 };
        if ("readAt" in f && s.note.readAt) return { matchedCount: 0 };
        Object.assign(s.note, u.$set);
        return { matchedCount: 1 };
      },
    },
    users: { findOne: async () => ({ name: "Compte" }) },
    preferences: { findOne: async () => ({ name: "Merveille" }) },
  }),
}));
const { POST } = await import("@/app/api/notes/[id]/reponse/route");
const send = (body: unknown, id = noteId.toHexString()) => POST(new Request("http://x", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }), { params: Promise.resolve({ id }) });

describe("répondre à un commentaire du prof", () => {
  beforeEach(() => {
    s.me = eleve;
    s.pushed = [];
    s.note = { _id: noteId, classId: classe, studentId: eleve, teacherId: prof, exerciseId: "a1", line: 4, text: "Et si x vaut 0 ?", createdAt: new Date(), readAt: null };
  });

  it("garde la réponse, marque le mot comme lu et prévient le prof", async () => {
    const r = await send({ text: "  Ah oui, je corrige !  " });
    expect(r.status).toBe(201);
    expect(s.note.reply).toMatchObject({ text: "Ah oui, je corrige !" });
    expect(s.note.readAt).toBeInstanceOf(Date);
    expect(s.pushed).toHaveLength(1);
    expect(s.pushed[0]).toMatchObject({ to: [String(prof)], kind: "reponses", title: "Merveille t’a répondu", body: "Ah oui, je corrige !" });
    expect(s.pushed[0].url).toBe(`/enseignant/classes/${classe}?eleve=${eleve}&exercice=a1`);
  });

  it("garde la date de lecture d'un mot déjà lu", async () => {
    const at = new Date(5);
    s.note.readAt = at;
    await send({ text: "ok" });
    expect(s.note.readAt).toBe(at);
  });

  it("une seule réponse par mot ; le même envoi répété ne prévient pas deux fois", async () => {
    await send({ text: "un" });
    expect((await send({ text: "un" })).status).toBe(200);
    expect((await send({ text: "deux" })).status).toBe(409);
    expect((s.note.reply as { text: string }).text).toBe("un");
    expect(s.pushed).toHaveLength(1);
  });

  it("refuse sans compte, le mot d'un autre élève, un texte vide, trop long ou illisible", async () => {
    s.me = null;
    expect((await send({ text: "x" })).status).toBe(401);
    s.me = autre;
    expect((await send({ text: "x" })).status).toBe(404);
    s.me = eleve;
    expect((await send({ text: "x" }, "zz")).status).toBe(400);
    expect((await send({ text: "   " })).status).toBe(400);
    expect((await send({ text: "x".repeat(NOTE_MAX + 1) })).status).toBe(400);
    expect((await send("{pas du json")).status).toBe(400);
    expect(s.note.reply).toBeUndefined();
    expect(cleanReply({ text: 3 })).toBeNull();
  });
});

describe("les cloches", () => {
  it("le prof voit la réponse et l'exercice à ouvrir", () => {
    const d = { now: 10, classes: [], students: [{ id: "e", name: "Merveille", classIds: ["c"], card: { state: "idle" } }], recent: [], reads: [], hardest: {}, devoirs: [], replies: [{ id: "n", classId: "c", studentId: "e", exerciseId: "a1", title: "Prix", line: 4, text: "Je corrige", at: 5 }] } as unknown as Dashboard;
    expect(teacherNotifications(d, null)).toEqual([{ key: "reponse:n", kind: "reponse", at: 5, classId: "c", studentId: "e", exerciseId: "a1", text: "Merveille t’a répondu sur « Prix », ligne 4 : « Je corrige »" }]);
    expect(teacherNotifications(d, "x")).toEqual([]);
  });

  it("l'élève peut rouvrir dans le chapitre un mot reçu il y a longtemps", () => {
    const note = { id: "n", exerciseId: "a1", line: 0, text: "Bravo", teacher: "Mme Bénie", createdAt: 1 };
    const [n] = studentNotifs({ now: 2, devoirs: [], annonces: [], badges: [], chat: { unread: 0, last: null }, prive: { unread: 0, last: null }, defi: null, comments: [{ id: "n", teacher: "Mme Bénie", exercise: "Prix", text: "Bravo", at: 1, href: "/chapitre/a", note }] });
    expect(n.note).toEqual(note);
  });
});
