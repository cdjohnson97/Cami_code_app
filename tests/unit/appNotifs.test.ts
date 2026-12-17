import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";

// Notifications du logiciel PC : rangées par sendPush, lues par api/app/notifications, avec une fausse base.
const moi = new ObjectId();
type Note = { userId: ObjectId; title: string; body: string; url: string; tag: string; createdAt: Date };
const db = vi.hoisted(() => ({ me: null as string | null, notes: [] as unknown[], apps: [] as unknown[], filtre: null as unknown, vu: 0 }));

vi.mock("@/lib/app/requestUser", () => ({ currentUserId: async () => db.me }));
vi.mock("@/lib/cloud/deadlines", () => ({ checkDeadlines: () => {} }));
vi.mock("@/lib/cloud/mongo", () => ({
  collections: () => ({
    users: { updateOne: async () => void db.vu++, find: (f: unknown) => ((db.filtre = f), { toArray: async () => db.apps }) },
    pushSubs: { find: () => ({ toArray: async () => [] }) },
    appNotifs: {
      insertMany: async (d: unknown[]) => void db.notes.push(...d),
      deleteMany: async () => {},
      find: (f: { userId: ObjectId; createdAt: { $gt: Date } }) => {
        const docs = (db.notes as Note[]).filter((n) => n.userId.equals(f.userId) && n.createdAt > f.createdAt.$gt);
        return { sort: () => ({ limit: () => ({ toArray: async () => docs }) }) };
      },
    },
  }),
}));
const { GET } = await import("@/app/api/app/notifications/route");
const { sendPush } = await import("@/lib/cloud/push");
const lire = (q = "") => GET(new Request(`http://x/api/app/notifications${q}`));
const message = { title: "Nouveau devoir", body: "« Boucles »", url: "/eleve/devoirs", tag: "devoir:1" };

beforeEach(() => {
  db.me = moi.toHexString();
  db.notes = [];
  db.apps = [{ _id: moi }];
  db.vu = 0;
});

describe("notifications du logiciel PC", () => {
  it("refuse sans compte", async () => {
    db.me = null;
    expect((await lire()).status).toBe(401);
    expect(db.vu).toBe(0);
  });
  it("la première fois, rien d'ancien : seulement le point de départ", async () => {
    await sendPush([moi], "devoirs", message);
    const d = await (await lire()).json();
    expect(d.notifs).toEqual([]);
    expect(d.depuis).toBeGreaterThan(0);
    expect(db.vu).toBe(1);
  });
  it("rend ce qui est arrivé depuis, une seule fois", async () => {
    const depuis = Date.now() - 1000;
    await sendPush([moi], "devoirs", message);
    const d = await (await lire(`?depuis=${depuis}`)).json();
    expect(d.notifs).toEqual([message]);
    expect((await (await lire(`?depuis=${d.depuis}`)).json()).notifs).toEqual([]);
  });
  it("ne range que pour qui a le logiciel et n'a pas coupé cette sorte", async () => {
    db.apps = [];
    await sendPush([moi], "devoirs", message);
    expect(db.notes).toEqual([]);
    expect(db.filtre).toMatchObject({ "notif.devoirs": { $ne: false }, appSeenAt: { $gt: expect.any(Date) } });
  });
});
