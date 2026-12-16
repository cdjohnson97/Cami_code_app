import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";

// Qui peut ouvrir un exercice écrit par un·e prof (lib/cloud/customs.ts), avec une fausse base.
const db = vi.hoisted(() => ({ devoir: null as unknown, defi: null as unknown, classId: null as unknown }));
const prof = new ObjectId();
const eleve = new ObjectId();
const classe = new ObjectId();
const exo = new ObjectId();
const ID = `custom:${exo.toHexString()}`;

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: eleve.toHexString() } }) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/cloud/config", () => ({ cloudEnabled: true }));
vi.mock("@/lib/cloud/mongo", () => ({
  collections: () => ({
    customExercises: { findOne: async () => ({ _id: exo, teacherId: prof }) },
    users: { findOne: async () => ({ role: "student", classId: db.classId }) },
    devoirs: { findOne: async () => db.devoir },
    classChallenges: { findOne: async (f: { classId: ObjectId; exerciseId: string }) => (f.exerciseId === ID && f.classId === db.classId ? db.defi : null) },
  }),
}));
const { access } = await import("@/lib/cloud/customs");

describe("accès d'un·e élève à un exercice de prof", () => {
  beforeEach(() => Object.assign(db, { devoir: null, defi: null, classId: classe }));
  it("refusé tant que l'exercice n'est donné à personne, ou sans classe", async () => {
    expect((await access(ID)).status).toBe(403);
    Object.assign(db, { devoir: {}, classId: null });
    expect((await access(ID)).status).toBe(403);
  });
  it("ouvert quand il est dans un devoir de sa classe", async () => {
    db.devoir = {};
    expect(await access(ID)).toMatchObject({ status: 200, owner: false });
  });
  it("ouvert quand il est le défi de la semaine (avant : « Accès refusé »)", async () => {
    db.defi = { _id: new ObjectId() };
    expect(await access(encodeURIComponent(ID))).toMatchObject({ status: 200, owner: false });
  });
  it("fermé avant le début d'un examen, même s'il a aussi été un défi", async () => {
    Object.assign(db, { devoir: { startAt: new Date(Date.now() + 3_600_000), endAt: new Date(Date.now() + 7_200_000) }, defi: {} });
    expect((await access(ID)).status).toBe(423);
  });
});
