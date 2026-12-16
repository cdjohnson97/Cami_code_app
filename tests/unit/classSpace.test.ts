import { describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { parseAvatar } from "@/lib/avatar";
import { participationNote, participationStats } from "@/lib/participation";
import { pickThreads, receipts, studentNotifs, typingLabel, type StudentNewsInput } from "@/lib/classNews";
import { teacherNotifications, type Dashboard } from "@/lib/teacherDashboard";

vi.mock("@/auth", () => ({ auth: async () => null }));
const { chatRoom } = await import("@/lib/cloud/classAccess");

describe("messages privés : qui peut ouvrir", () => {
  const [prof, junior, grace, admin] = [1, 2, 3, 4].map(() => new ObjectId());
  const cls = { _id: new ObjectId(), teacherId: prof, members: [junior, grace].map((userId) => ({ userId, role: "student" })) };
  const room = (me: ObjectId, role: string, eleve: string | null) => chatRoom({ me, role, cls, staff: role !== "student", name: "x" } as unknown as Parameters<typeof chatRoom>[0], eleve);
  it("la classe entière pour tous, le privé pour l'élève et son prof seulement", () => {
    expect(room(junior, "student", null)).toMatchObject({ studentId: null });
    expect(room(junior, "student", junior.toHexString())).toMatchObject({ key: `prive:${cls._id.toHexString()}:${junior.toHexString()}` });
    expect(room(prof, "teacher", junior.toHexString())).toMatchObject({ key: `prive:${cls._id.toHexString()}:${junior.toHexString()}` });
    expect(room(grace, "student", junior.toHexString())).toBe(403);
    expect(room(admin, "admin", junior.toHexString())).toBe(403);
    expect(room(prof, "teacher", new ObjectId().toHexString())).toBe(403); // pas dans la classe
    expect(room(prof, "teacher", "abc")).toBe(400);
  });
});

describe("photo de profil", () => {
  const url = (bytes: number[], type = "image/jpeg") => `data:${type};base64,${btoa(String.fromCharCode(...bytes))}`;
  it("regarde le contenu, pas le type annoncé", () => {
    expect(parseAvatar(url([0xff, 0xd8, 0xff, 0xe0, 1, 2]))?.mime).toBe("image/jpeg");
    expect(parseAvatar(url([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50], "image/jpeg"))?.mime).toBe("image/webp");
    expect(parseAvatar(url([...new TextEncoder().encode("<svg onload=alert(1)>")], "image/png"))).toBeNull();
    expect(parseAvatar("data:image/svg+xml;base64,AAAA")).toBeNull();
    expect(parseAvatar("data:image/png;base64,A")).toBeNull();
    expect(parseAvatar(`data:image/jpeg;base64,${"/9j/".repeat(40_000)}`)).toBeNull(); // trop lourde
    expect(parseAvatar(42)).toBeNull();
  });
});

describe("participation", () => {
  it("note le travail, pas le niveau", () => {
    const cells = [{ status: "passed", late: false }, { status: "passed", late: true }, { status: "started", late: false }, { status: "todo", late: false }] as const;
    expect(cells.map(participationNote)).toEqual([20, 15, 10, 0]);
    expect(participationStats([...cells])).toEqual({ total: 4, passed: 2, tried: 1, none: 1, worked: 3, participation: 75, success: 50, average: 11.3 });
    expect(participationStats([])).toMatchObject({ participation: 0, average: 0 });
  });
});

describe("cloche de l'élève", () => {
  const now = 1_700_000_000_000;
  const H = 3_600_000;
  const base: StudentNewsInput = { now, devoirs: [], annonces: [], badges: [], comments: [], chat: { unread: 0, last: null }, prive: { unread: 0, last: null }, defi: null };
  const dev = (o: Partial<StudentNewsInput["devoirs"][0]>) => ({ id: "d", title: "Boucles", exam: false, createdAt: now - H, isNew: false, done: false, upcoming: false, deadline: null, ...o });
  it("retard, bientôt, nouveau : une seule alerte par devoir, rien s'il est fini", () => {
    const kinds = (o: Parameters<typeof dev>[0]) => studentNotifs({ ...base, devoirs: [dev(o)] }).map((n) => n.kind);
    expect(kinds({ deadline: now - H, isNew: true })).toEqual(["retard"]);
    expect(kinds({ deadline: now + 5 * H, isNew: true })).toEqual(["bientot"]);
    expect(kinds({ deadline: now + 50 * H, isNew: true })).toEqual(["devoir"]);
    expect(kinds({ deadline: now + 5 * H, upcoming: true, exam: true, isNew: true })).toEqual(["examen"]);
    expect(kinds({ deadline: now - H, done: true, isNew: true })).toEqual([]);
    expect(kinds({ deadline: now - 15 * 24 * H })).toEqual([]);
  });
  it("met les retards en tête puis le plus récent", () => {
    const out = studentNotifs({ ...base, devoirs: [dev({ deadline: now - 48 * H })], annonces: [{ id: "a", title: "Sortie", at: now - 10 }], prive: { unread: 1, last: { author: "Mme B", text: "Bravo", at: now - 5 } }, chat: { unread: 0, last: null } });
    expect(out.map((n) => n.kind)).toEqual(["retard", "prive", "annonce"]);
    expect(out[1].href).toBe("/eleve/prof");
  });
  it("dit qui est en train d'écrire", () => {
    expect(typingLabel([])).toBe("");
    expect(typingLabel(["Junior"])).toBe("Junior est en train d’écrire…");
    expect(typingLabel(["Junior", "Grâce"])).toContain("Junior et Grâce sont");
    expect(typingLabel(["Junior", "Grâce", "Destin"])).toContain("et 1 autre sont");
  });
});

describe("« Vu » dans les messages privés", () => {
  const m = (id: string, authorId: string, createdAt: number) => ({ id, authorId, createdAt });
  const msgs = [m("1", "moi", 10), m("2", "lui", 20), m("3", "moi", 30), m("4", "moi", 40)];
  it("sous mon dernier message lu, et « Envoyé » sous le dernier pas encore lu", () => {
    expect(receipts(msgs, "moi", 0)).toEqual({ seen: undefined, sent: "4" });
    expect(receipts(msgs, "moi", 35)).toEqual({ seen: "3", sent: "4" });
    expect(receipts(msgs, "moi", 40)).toEqual({ seen: "4", sent: undefined });
    expect(receipts([msgs[1]], "moi", 99)).toEqual({ seen: undefined, sent: undefined });
  });
});

describe("liste des messages privés", () => {
  const list = Array.from({ length: 1000 }, (_, i) => ({ name: i === 999 ? "Bénie" : `Élève ${i}`, last: i < 30 ? {} : null }));
  it("1000 élèves : 20 conversations au plus, les autres par la recherche, sans accents", () => {
    expect(pickThreads(list, "", 20)).toMatchObject({ shown: list.slice(0, 20), hidden: 10 });
    expect(pickThreads(list, " benie ", 20).shown.map((s) => s.name)).toEqual(["Bénie"]);
    expect(pickThreads(list, "eleve", 20)).toMatchObject({ hidden: 979 });
  });
  it("petite classe : tout le monde, même sans message", () => {
    expect(pickThreads(list.slice(30, 40), "", 20).shown).toHaveLength(10);
  });
});

describe("cloche du prof", () => {
  it("annonce les retards et les messages privés", () => {
    const st = (id: string, name: string) => ({ id, name, classIds: ["c"], pct: 0, done: 0, card: { state: "idle" } });
    const d = { now: 10, classes: [], students: [st("1", "Junior"), st("2", "Grâce")], recent: [], reads: [], hardest: {}, devoirs: [], late: [{ devoirId: "d", title: "Boucles", classId: "c", at: 1, studentIds: ["1", "2"] }], prive: [{ classId: "c", studentId: "1", unread: 1, text: "Bonjour", at: 5 }] } as unknown as Dashboard;
    expect(teacherNotifications(d, null).map((n) => n.text)).toEqual(["Junior t’a écrit en privé : « Bonjour »", "En retard sur « Boucles » : Junior, Grâce."]);
    expect(teacherNotifications(d, "autre")).toEqual([]);
  });
});
