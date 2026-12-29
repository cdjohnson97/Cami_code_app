import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fold, hasWord, rank, WORDS } from "@/lib/glossary";
import { cleanQuery, pickPage, shorten, type Page } from "@/lib/glossaryOnline";
import { CURRICULUM, GLOSSARY } from "@/lib/curriculum";
import { ALL_PARTS, findChapterEntry, missionPartOf } from "@/lib/progress";
import { runSql } from "@/lib/sql/engine";
import { MARKET } from "@/lib/sql/course";
import { parseHtml } from "@/lib/html/page";
import { Game } from "@/lib/jeux/engine";

type Search = { _id: string; word?: string; count: number; last: Date; checkedAt: Date; answer: unknown };
const base = vi.hoisted(() => ({ rows: new Map<string, Search>(), down: false }));
vi.mock("@/lib/cloud/config", () => ({ cloudEnabled: true }));
vi.mock("@/lib/cloud/mongo", () => ({
  collections: () => ({
    glossarySearches: {
      findOne: async ({ _id }: { _id: string }) => { if (base.down) throw new Error("panne"); const r = base.rows.get(_id); return r ? { ...r } : null; },
      updateOne: async ({ _id }: { _id: string }, u: { $set?: object; $inc?: { count: number } }) => {
        if (base.down) throw new Error("panne");
        const old = base.rows.get(_id);
        base.rows.set(_id, { ...(old ?? { _id, count: 0 }), ...u.$set, count: (old?.count ?? 0) + (u.$inc?.count ?? 0) } as Search);
      },
      deleteMany: async ({ last }: { last: { $lt: Date } }) => { for (const [k, r] of base.rows) if (r.last < last.$lt) base.rows.delete(k); },
      estimatedDocumentCount: async () => base.rows.size,
    },
  }),
}));

describe("les mots", () => {
  it("sont plus de cent, uniques, et couvrent les douze parties", () => {
    expect(WORDS.length).toBe(GLOSSARY.length + 80);
    expect(new Set(WORDS.map((w) => w.id)).size).toBe(WORDS.length);
    expect(new Set(WORDS.map((w) => fold(w.term))).size).toBe(WORDS.length);
    for (const p of ALL_PARTS) expect(WORDS.filter((w) => w.part === p.id).length, p.id).toBeGreaterThanOrEqual(4);
  });
  it("mènent à un vrai chapitre de leur partie, et à des voisins qui existent", () => {
    for (const w of WORDS) {
      expect(findChapterEntry(w.chapter)?.phase.id, w.id).toBe(w.part);
      expect(w.en.trim(), w.id).not.toBe("");
      expect(w.see.length, w.id).toBeGreaterThan(0);
      for (const id of w.see) expect(id !== w.id && WORDS.some((x) => x.id === id), `${w.id} → ${id}`).toBe(true);
    }
  });
  it("ont des exemples qui marchent", () => {
    for (const w of WORDS) {
      const { python, sql, html } = w.example ?? {};
      if (python && w.part === "jeux") { const g = new Game(python, 1); g.run(40, ["droite"]); }
      else if (python && missionPartOf(w.chapter)) expect(CURRICULUM.python.run(python), w.id).toMatchObject({ success: true });
      if (sql) { const o = runSql(MARKET, sql); expect(o.error, w.id).toBeUndefined(); if (/^SELECT/.test(sql)) expect(o.results[0].rows.length, w.id).toBeGreaterThan(0); else expect(o.notes.join(), w.id).toMatch(/[1-9]/); }
      if (html) expect(parseHtml(html).problem, w.id).toBeNull();
    }
  });
  it("se trouvent sans accents et en anglais", () => {
    const find = (q: string) => WORDS.filter((w) => rank(w, fold(q)) >= 2).map((w) => w.id);
    expect(find("Mediane")).toContain("mediane");
    expect(find("phishing")).toEqual(["hameconnage"]);
    expect(find("loop")).toContain("boucle");
    expect([hasWord("jointure"), hasWord("JOIN"), hasWord("blockchain")]).toEqual([true, true, false]);
  });
});

const page = (title: string, extract: string, category = "Informatique", index = 1): Page => ({ index, title, extract, fullurl: `https://fr.vikidia.org/wiki/${encodeURIComponent(title)}`, categories: [{ title: `Catégorie:${category}` }] });
describe("la recherche en ligne", () => {
  it("n'accepte qu'un mot ou une courte expression", () => {
    expect(["pare-feu", " C++ ", "l’octet", "base de données"].map(cleanQuery)).toEqual(["pare-feu", "C++", "l'octet", "base de données"]);
    for (const bad of ["a", "awa@mail.test", "0601020304", "une phrase beaucoup trop longue", "<b>x</b>", "x".repeat(41), null]) expect(cleanQuery(bad), String(bad)).toBeNull();
  });
  it("prend l'article du mot, jamais un voisin ni un homonyme", () => {
    const python = page("Python (langage de programmation)", "Python est un langage de programmation.", "Langage", 2);
    expect(pickPage([page("Python", "Python : des serpents ; un langage informatique.", "Homonymie"), python], "python")).toBe(python);
    expect(pickPage([page("Bitcoin", "Le bitcoin est une cryptomonnaie. Il utilise internet.")], "blockchain")).toBeNull();
    expect(pickPage([page("Mangue", "La mangue est un fruit.", "Fruit")], "mangue")).toBeNull();
    // un renvoi en tête d'article ne suffit pas à parler d'informatique ; « API management » n'est pas « API »
    const germ = page("Virus", "Pour les virus informatiques, voir la page Virus informatique.\nUn virus est un parasite des cellules.", "Biologie");
    const malware = page("Virus informatique", "Un virus informatique est un logiciel malveillant.", "Logiciel", 3);
    expect(pickPage([germ], "virus")).toBeNull();
    expect(pickPage([germ, malware], "virus")).toBe(malware);
    expect(pickPage([page("API management", "En informatique, l'API management (API management) est une discipline.")], "API")).toBeNull();
    expect(pickPage([{ ...page("Football", "Le football est un sport. Il se joue à onze. On y joue aussi en jeu vidéo.", "Sport"), direct: true }], "football")).toBeNull();
    const cookie = page("Témoin (informatique)", "Un témoin (cookie en anglais) est un petit fichier du navigateur, sur internet.");
    expect(pickPage([cookie], "cookie")).toBe(cookie);
  });
  it("raccourcit le texte et retire la prononciation", () => {
    expect(shorten("Python (prononcé /pi.tɔ̃/) est un langage. Il est libre. Il est vieux.")).toBe("Python est un langage. Il est libre.");
    expect(shorten("mot ".repeat(300)).length).toBeLessThan(410);
  });
});

describe("GET /api/glossaire", () => {
  let calls = 0, reply: (host: string) => Response;
  const json = (pages: Page[]) => Response.json({ query: { pages } });
  const get = async (q: string) => (await import("@/app/api/glossaire/route")).GET(new Request(`http://localhost/api/glossaire?q=${encodeURIComponent(q)}`));
  beforeEach(() => {
    base.rows.clear(); base.down = false; calls = 0;
    reply = () => json([page("Pare-feu (informatique)", "Un pare-feu est un logiciel qui protège un ordinateur.")]);
    vi.stubGlobal("fetch", async (u: string) => { calls++; return reply(new URL(u).host); });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("répond avec la source, puis garde la réponse et compte les recherches", async () => {
    expect((await (await get("pare-feu")).json()).answer).toMatchObject({ source: "Vikidia", url: expect.stringContaining("https://fr.vikidia.org/") });
    expect(calls).toBe(1);
    await get("Pare-Feu");
    expect(calls).toBe(1);
    expect([...base.rows.values()]).toMatchObject([{ _id: "pare-feu", word: "pare-feu", count: 2 }]);
    expect(Object.keys([...base.rows.values()][0]).sort()).toEqual(["_id", "answer", "checkedAt", "count", "last", "word"]);
  });
  it("ne retient pas un mot que le glossaire a déjà, ni une panne", async () => {
    await get("jointure");
    reply = () => new Response("", { status: 503 });
    expect((await get("octet")).status).toBe(502);
    expect(base.rows.size).toBe(0);
  });
  it("retient un mot introuvable, pour l'admin", async () => {
    reply = () => json([]);
    expect(await (await get("zorglub")).json()).toEqual({ answer: null });
    expect(base.rows.get("zorglub")).toMatchObject({ count: 1, answer: null });
  });
  it("répond même si la base est en panne, et refuse le reste", async () => {
    base.down = true;
    expect((await (await get("pare-feu")).json()).answer.title).toBe("Pare-feu (informatique)");
    expect((await get("awa@mail.test")).status).toBe(400);
  });
  it("refuse une adresse qui ne vient pas de la source", async () => {
    reply = () => json([{ ...page("Pare-feu", "Un logiciel."), fullurl: "https://ailleurs.example/" }]);
    expect(await (await get("pare-feu")).json()).toEqual({ answer: null });
  });
});
