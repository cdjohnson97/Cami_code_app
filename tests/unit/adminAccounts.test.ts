import { beforeEach, describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";
import { parseAccountQuery, searchPattern } from "@/lib/adminAccounts";
import { flatChapters } from "@/lib/progress";

// Les pages admin par petits groupes : ce qu'on demande à la base, et ce qui en sort.
const ids = Array.from({ length: 3 }, () => new ObjectId());
const db = vi.hoisted(() => ({ total: 60, pipelines: [] as Record<string, unknown>[][], prefFilter: null as unknown, match: null as unknown, progressRuns: 0, fail: false }));
const cursor = (docs: unknown[]) => ({ limit: () => cursor(docs), toArray: async () => docs });
const exercises = flatChapters().flatMap((c) => c.chapter.exercises);

vi.mock("@/lib/cloud/mongo", () => ({
  collections: () => ({
    users: {
      countDocuments: async (f: unknown) => ((db.match = f), db.total),
      find: () => cursor([{ _id: ids[2] }]),
      aggregate: (p: Record<string, unknown>[]) => {
        if ("$group" in p[0]) return cursor([{ _id: null, n: 2 }, { _id: "student", n: 40 }, { _id: "teacher", n: 17 }, { _id: "admin", n: 1 }]);
        db.pipelines.push(p);
        return cursor(ids.slice(0, 2).map((_id, i) => ({ _id, name: `Compte ${i}`, email: `c${i}@exemple.test` })));
      },
    },
    preferences: { find: (f: Record<string, unknown>) => (f.name ? ((db.prefFilter = f), cursor([{ _id: ids[1] }])) : cursor([{ _id: ids[0], name: "Exaucé" }])) },
    progress: {
      find: () => cursor([{ _id: ids[0], completed: { [exercises[0].id]: true, "pro-x": true }, streak: 3, updatedAt: new Date(0) }]),
      aggregate: () => {
        db.progressRuns++;
        if (db.fail) return { toArray: async () => Promise.reject(new Error("panne")) };
        return cursor([
          { _id: ids[0], completed: {}, code: { [exercises[1].id]: "essai" } },
          { _id: ids[2], completed: Object.fromEntries(exercises.map((e) => [e.id, true])), code: {} }, // un·e prof : pas dans la moyenne
        ]);
      },
    },
    classes: { find: () => cursor([{ _id: new ObjectId(), name: "3e A", members: [{ userId: ids[0], role: "student" }, { userId: ids[2], role: "teacher" }] }]) },
  }),
}));
const { listAccounts, overview } = await import("@/lib/cloud/accounts");
const ask = (s: string) => parseAccountQuery(new URLSearchParams(s));
beforeEach(() => void (db.pipelines.length = 0));

describe("la demande", () => {
  it("valeurs par défaut, et rien d'inattendu accepté", () => {
    expect(ask("")).toEqual({ q: "", role: null, sort: "new", page: 1, size: 25 });
    expect(ask("role=chef&sort=$where&page=-4&size=999999&q=%20Ana%20")).toEqual({ q: "Ana", role: null, sort: "new", page: 1, size: 500 });
    expect(ask("page=abc&size=1.5")).toMatchObject({ page: 1, size: 25 });
    expect(ask(`q=${"a".repeat(500)}`).q).toHaveLength(60);
  });
  it("cherche sans tenir compte des accents, et jamais comme une expression", () => {
    const has = (q: string, text: string) => new RegExp(searchPattern(q), "i").test(text);
    expect(has("helene", "Hélène Mabiala")).toBe(true);
    expect(has("Hélène", "helene")).toBe(true);
    expect(has("françois", "FRANÇOIS")).toBe(true);
    expect(has(".*", "Junior")).toBe(false);
    expect(has("a+b@exemple.test", "a+b@exemple.test")).toBe(true);
    expect(has("(a+)+$", "aaaaaaaa")).toBe(false);
  });
});

describe("une page de comptes", () => {
  it("la base ne renvoie que la page demandée, sans les mots de passe", async () => {
    const r = await listAccounts(ask("page=2&role=student"));
    expect(db.match).toEqual({ role: { $in: [null, "student"] } });
    expect(db.pipelines[0]).toContainEqual({ $skip: 25 });
    expect(db.pipelines[0]).toContainEqual({ $limit: 25 });
    expect(db.pipelines[0].at(-1)).toEqual({ $project: { name: 1, email: 1, role: 1 } });
    expect(r).toMatchObject({ total: 60, page: 2, pages: 3, counts: { student: 42, teacher: 17, admin: 1 } });
    expect(r.users[0]).toMatchObject({ name: "Exaucé", role: "student", done: 1, streak: 3, classes: [{ name: "3e A", role: "student" }] });
    expect(r.users[1]).toMatchObject({ name: "Compte 1", done: 0, updatedAt: null, classes: [] });
  });
  it("une page trop loin ramène à la dernière", async () => {
    expect((await listAccounts(ask("page=99"))).page).toBe(3);
    expect(db.pipelines[0]).toContainEqual({ $skip: 50 });
  });
  it("cherche aussi le prénom choisi dans l'app", async () => {
    await listAccounts(ask("q=ana"));
    expect(db.prefFilter).toEqual({ name: { $regex: searchPattern("ana"), $options: "i" } });
    expect((db.match as { $or: unknown[] }).$or).toContainEqual({ _id: { $in: [ids[1]] } });
  });
  it("chaque tri finit par un ordre fixe, pour ne pas perdre de comptes entre deux pages", async () => {
    for (const sort of ["new", "recent", "progress", "name"]) await listAccounts(ask(`sort=${sort}`));
    for (const p of db.pipelines) expect(Object.keys(p.find((s) => "$sort" in s)!.$sort as object).at(-1)).toBe("_id");
  });
});

describe("les chiffres du haut", () => {
  it("une panne ne se garde pas ; un résultat se garde deux minutes", async () => {
    db.fail = true;
    await expect(overview(0)).rejects.toThrow("panne");
    db.fail = false;
    const o = await overview(1);
    expect(o).toMatchObject({ counts: { student: 42 }, avgPct: 0, finished: 0 });
    expect(o.hardest.find((h) => h.id === exercises[1].id)).toMatchObject({ stuck: 1 });
    await overview(60_000);
    expect(db.progressRuns).toBe(2);
    await overview(121_002);
    expect(db.progressRuns).toBe(3);
  });
});
