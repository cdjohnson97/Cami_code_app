import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { dernierJour, isHeureRappel, messageRappel, prochainsRappels, rappelDu } from "@/lib/rappels";
import { allChapters, flatChapters } from "@/lib/progress";
import { cleanTz } from "@/lib/push/kinds";

// « Reviens coder » : 1, 2, 3, 7 et 14 jours après la dernière visite, à l'heure choisie, avec l'endroit où reprendre.
const at = (j: number, h: number) => new Date(2026, 11, j, h).getTime();
const ch = flatChapters()[0].chapter;
const ex = ch.exercises[1];
const eleve = { completed: {}, code: {}, lastPlace: { chapterId: ch.id, exerciseId: ex.id, at: at(15, 10) }, streak: 0, name: "Grâce", gender: "f" as const };
const local = { ...eleve, lastVisitDay: "2026-12-15", heure: 18 };

describe("le message", () => {
  it("dit où l'élève s'était arrêté, avec le bon accord, et mène au chapitre", () => {
    const m = messageRappel(1, eleve)!;
    expect(m.title).toBe("On reprend, Grâce ?");
    expect(m.body).toContain(`Tu t’étais arrêtée à « ${ex.title} » (${ch.title}).`);
    expect(m.url).toBe(`/chapitre/${ch.id}`);
    expect(messageRappel(3, { ...eleve, gender: "m" })!.body).toContain("arrêté à");
    expect(messageRappel(14, { ...eleve, gender: null })!.title).toContain("partant·e");
  });
  it("parle du code gardé et de la série, seulement quand c'est vrai", () => {
    expect(messageRappel(1, eleve)!.body).not.toContain("gardé");
    expect(messageRappel(1, { ...eleve, code: { [ex.id]: "x = 12345" } })!.body).toContain("Ton code est gardé.");
    expect(messageRappel(1, { ...eleve, streak: 5 })!.body).toContain("ta série de 5 jours");
    expect(messageRappel(2, { ...eleve, streak: 5 })!.body).not.toContain("série");
  });
  it("jamais commencé : le premier exercice ; tout fini : aucun rappel", () => {
    expect(messageRappel(1, { ...eleve, lastPlace: null })!.body).toContain(`Ton prochain exercice : « ${ch.exercises[0].title} »`);
    const completed = Object.fromEntries(allChapters().flatMap((c) => c.chapter.exercises.map((x) => [x.id, true])));
    expect(messageRappel(1, { ...eleve, completed })).toBeNull();
  });
});

describe("quand", () => {
  const brazza = (iso: string) => Date.parse(`${iso}+01:00`);
  const tz = "Africa/Brazzaville";
  it("à partir de l'heure choisie, quatre heures au plus, dans le fuseau de l'élève", () => {
    const du = (iso: string, heure: number | null = 18) => rappelDu("2026-12-15", heure, brazza(iso), tz);
    expect(du("2026-12-16T17:59")).toBeNull();
    expect(du("2026-12-16T18:00")).toBe(1);
    expect(du("2026-12-16T21:59")).toBe(1);
    expect(du("2026-12-16T22:00")).toBeNull();
    expect(du("2026-12-15T18:30")).toBeNull(); // venu·e aujourd'hui
    expect(du("2026-12-19T18:30")).toBeNull(); // 4 jours : pas tous les jours
    expect(du("2026-12-22T18:30")).toBe(7);
    expect(du("2027-01-30T18:30")).toBeNull(); // plus rien après 14 jours
    expect(du("2026-12-16T18:30", null)).toBeNull();
    expect(rappelDu(null, 18, brazza("2026-12-16T18:30"), tz)).toBeNull();
  });
  it("la dernière visite compte aussi le travail dans VS Code", () => {
    expect(dernierJour("2026-12-10", [null, brazza("2026-12-14T23:30")], tz)).toBe("2026-12-14");
    expect(dernierJour(null, [undefined], tz)).toBeNull();
  });
  it("l'heure et le fuseau reçus sont vérifiés", () => {
    expect([null, 7, 22].every(isHeureRappel)).toBe(true);
    expect([3, 23, "18", undefined, 18.5].some(isHeureRappel)).toBe(false);
    expect(cleanTz("Africa/Brazzaville")).toBeTruthy();
    expect(cleanTz("Nulle/Part")).toBeNull();
    expect(cleanTz(3)).toBeNull();
  });
});

describe("rappels programmés par le logiciel PC", () => {
  it("cinq, de plus en plus espacés ; ceux déjà passés sont laissés", () => {
    const r = prochainsRappels(local, at(15, 11));
    expect(r.map((x) => x.dans + at(15, 11))).toEqual([16, 17, 18, 22, 29].map((j) => at(j, 18)));
    expect(prochainsRappels(local, at(16, 19)).map((x) => x.id)).toEqual([2, 3, 4, 5]);
  });
  it("aucun si coupés ou jamais venu", () => {
    expect(prochainsRappels({ ...local, heure: null }, at(15, 11))).toEqual([]);
    expect(prochainsRappels({ ...local, lastVisitDay: null, lastPlace: null }, at(15, 11))).toEqual([]);
  });
});

// L'envoi par le serveur, avec une fausse base.
const id = new ObjectId();
const db = vi.hoisted(() => ({ pref: {} as object, prog: {} as object, user: {} as object, pris: false, envois: [] as unknown[][] }));
vi.mock("@/lib/cloud/push", () => ({ later: (f: () => void) => f(), sendPush: async (...a: unknown[]) => void db.envois.push(a) }));
vi.mock("@/lib/cloud/mongo", () => {
  const liste = (f: () => unknown[]) => ({ find: () => ({ toArray: async () => f() }) });
  return {
    collections: () => ({
      pushSubs: liste(() => [{ userId: id, tz: "Africa/Brazzaville" }, { userId: id, tz: "Africa/Brazzaville" }]),
      users: { ...liste(() => [{ _id: id, ...db.user }]), updateOne: async () => ({ modifiedCount: db.pris ? 0 : ((db.pris = true), 1) }) },
      preferences: liste(() => [{ _id: id, name: "Grâce", ...db.pref }]),
      progress: { ...liste(() => [{ _id: id, ...db.prog }]), findOne: async () => db.prog },
    }),
  };
});
const { sweepRappels } = await import("@/lib/cloud/rappels");
const soir = Date.parse("2026-12-16T18:10+01:00");

describe("envoi par le serveur", () => {
  beforeEach(() => Object.assign(db, { pref: {}, user: {}, pris: false, envois: [], prog: { completed: {}, code: {}, lastVisitDay: "2026-12-15", lastPlace: eleve.lastPlace, streak: 1 } }));
  it("une fois par élève, même avec deux appareils et deux passages", async () => {
    expect(await sweepRappels(soir)).toBe(1);
    expect(await sweepRappels(soir)).toBe(0);
    expect(db.envois).toHaveLength(1);
    expect(db.envois[0]).toMatchObject([[id], "coder", { title: "On reprend, Grâce ?", url: `/chapitre/${ch.id}`, tag: "coder" }]);
  });
  it("rien si coupé, si l'heure choisie est plus tard, ou s'il a codé dans VS Code aujourd'hui", async () => {
    db.pref = { rappelHeure: null };
    expect(await sweepRappels(soir)).toBe(0);
    db.pref = { rappelHeure: 20 };
    expect(await sweepRappels(soir)).toBe(0);
    db.pref = {};
    db.user = { vscode: { seenAt: new Date(soir - 3_600_000), exerciseId: null } };
    expect(await sweepRappels(soir)).toBe(0);
  });
});
