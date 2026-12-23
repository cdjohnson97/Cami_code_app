import { describe, expect, it } from "vitest";
import { INDEXES, nameOf, run } from "../../scripts/index-liste.mjs";

type Ix = { name: string; key: Record<string, number> };
/** Une fausse base qui retient ses index et tout ce qu'on lui demande d'écrire. */
function fakeDb(start: Record<string, Ix[]> = {}) {
  const tables: Record<string, Ix[]> = structuredClone(start);
  const writes: string[] = [];
  const collection = (t: string) => ({
    indexes: async () => {
      if (!tables[t]) throw Object.assign(new Error("ns does not exist"), { code: 26 });
      return tables[t];
    },
    createIndex: async (key: Ix["key"], o: { name: string }) => void (writes.push(`+${t}`), (tables[t] ??= [{ name: "_id_", key: { _id: 1 } }]).push({ name: o.name, key })),
    dropIndex: async (name: string) => void (writes.push(`-${t}`), (tables[t] = tables[t].filter((x) => x.name !== name))),
  });
  return { tables, writes, collection };
}
const etats = async (db: unknown, mode: string) => ((await run(db, mode)) as { etat: string }[]).map((r) => r.etat);

describe("commande des index", () => {
  it("chaque index a un nom à lui dans sa table", () => {
    const names = INDEXES.map((i: { table: string }) => `${i.table}.${nameOf(i)}`);
    expect(new Set(names).size).toBe(names.length);
  });
  it("« voir » ne change rien", async () => {
    const db = fakeDb();
    expect(new Set(await etats(db, "voir"))).toEqual(new Set(["manque"]));
    expect(db.writes).toEqual([]);
  });
  it("« creer » crée tout, et la relancer ne refait rien", async () => {
    const db = fakeDb();
    await run(db, "creer");
    expect(db.writes).toHaveLength(INDEXES.length);
    expect(new Set(await etats(db, "creer"))).toEqual(new Set(["present"]));
    expect(db.writes).toHaveLength(INDEXES.length);
  });
  it("un même index posé à la main est reconnu, et « retirer » n'y touche pas", async () => {
    const db = fakeDb({ users: [{ name: "email_1", key: { email: 1 } }] });
    await run(db, "creer");
    expect(db.tables.users).toHaveLength(1);
    await run(db, "retirer");
    expect(db.tables.users.map((x) => x.name)).toEqual(["email_1"]);
    expect(Object.values(db.tables).flat().filter((x) => x.name.startsWith("kya_"))).toEqual([]);
  });
});
