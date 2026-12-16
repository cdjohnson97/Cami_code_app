import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";

// Seul·e l'admin crée une classe et choisit son ou sa prof (api/classes), avec une fausse base.
const admin = new ObjectId();
const prof = new ObjectId();
const prof2 = new ObjectId();
const eleve = new ObjectId();
const classe = new ObjectId();
const db = vi.hoisted(() => ({ me: "", inserted: [] as Record<string, unknown>[], updates: [] as Record<string, unknown>[], cls: null as unknown }));
const roles: Record<string, string> = { [admin.toHexString()]: "admin", [prof.toHexString()]: "teacher", [prof2.toHexString()]: "teacher", [eleve.toHexString()]: "student" };

vi.mock("@/lib/app/requestUser", () => ({ currentUserId: async () => db.me }));
vi.mock("@/app/admin/access", () => ({ checkAdminAccess: async () => ({ ok: false, message: "" }) }));
vi.mock("@/lib/cloud/config", () => ({ cloudEnabled: true }));
vi.mock("@/lib/cloud/mongo", () => ({
  collections: () => ({
    users: { findOne: async (f: { _id: ObjectId }) => (roles[f._id.toHexString()] ? { _id: f._id, role: roles[f._id.toHexString()] } : null), updateOne: async () => ({}) },
    classes: {
      findOne: async (f: { _id?: ObjectId }) => (f._id ? db.cls : null),
      insertOne: async (d: Record<string, unknown>) => (db.inserted.push(d), { insertedId: d._id }),
      updateOne: async (_f: unknown, u: Record<string, unknown>) => void db.updates.push(u),
    },
  }),
}));
const { POST } = await import("@/app/api/classes/route");
const { PATCH } = await import("@/app/api/classes/[id]/route");

const post = (who: ObjectId, body: object) => ((db.me = who.toHexString()), POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) })));
const patch = (who: ObjectId, body: object) =>
  ((db.me = who.toHexString()), PATCH(new Request("http://x", { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ id: classe.toHexString() }) }));

beforeEach(() => {
  db.inserted.length = db.updates.length = 0;
  db.cls = { _id: classe, name: "3e A", code: "ABC234", teacherId: prof, members: [{ userId: prof, role: "teacher" }, { userId: eleve, role: "student" }] };
});

describe("créer une classe", () => {
  it("refusé à un·e prof comme à un·e élève", async () => {
    for (const who of [prof, eleve]) {
      const r = await post(who, { action: "create", name: "3e A" });
      expect(r.status).toBe(403);
      expect((await r.json()).error).toContain("administrateur");
    }
    expect(db.inserted).toHaveLength(0);
  });
  it("l'admin la confie à un·e prof, qui en devient responsable", async () => {
    expect((await post(admin, { action: "create", name: "3e A", teacherId: prof.toHexString() })).status).toBe(200);
    expect(db.inserted[0]).toMatchObject({ teacherId: prof, members: [{ userId: prof, role: "teacher" }] });
  });
  it("sans prof choisi·e, elle reste à l'admin ; un compte élève est refusé", async () => {
    expect((await post(admin, { action: "create", name: "3e A" })).status).toBe(200);
    expect(db.inserted[0]).toMatchObject({ teacherId: admin });
    expect((await post(admin, { action: "create", name: "3e A", teacherId: eleve.toHexString() })).status).toBe(400);
    expect((await post(admin, { action: "create", name: "3e A", teacherId: "n'importe quoi" })).status).toBe(400);
    expect(db.inserted).toHaveLength(1);
  });
});

describe("changer le ou la prof d'une classe", () => {
  it("réservé à l'admin", async () => {
    expect((await patch(prof, { teacherId: prof2.toHexString() })).status).toBe(403);
    expect(db.updates).toHaveLength(0);
  });
  it("remplace l'ancien·ne prof et garde les élèves", async () => {
    expect((await patch(admin, { teacherId: prof2.toHexString() })).status).toBe(200);
    expect(db.updates[0]).toMatchObject({ $set: { teacherId: prof2, members: [{ userId: prof2, role: "teacher" }, { userId: eleve, role: "student" }] } });
  });
  it("le ou la prof responsable ne peut pas être retiré·e des membres", async () => {
    expect((await post(admin, { action: "removeMember", classId: classe.toHexString(), userId: prof.toHexString() })).status).toBe(400);
    expect((await post(admin, { action: "removeMember", classId: classe.toHexString(), userId: eleve.toHexString() })).status).toBe(200);
  });
});
