import { describe, expect, it } from "vitest";
import { DATA_MISSIONS } from "@/lib/data/course";
import { GAME_MISSIONS } from "@/lib/jeux/course";
import { DOCKER_MISSIONS } from "@/lib/docker/course";
import { LINUX_MISSIONS } from "@/lib/linux/course";
import { PROTECTION_MISSIONS } from "@/lib/protection/course";
import { HTML_MISSIONS } from "@/lib/html/course";
import { judgeSql, MARKET, MARKET_SQL, SQL_CHAPTERS, SQL_MISSIONS, VARIANT_SQL } from "@/lib/sql/course";
import { runSql, type Value } from "@/lib/sql/engine";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";
import { getCompletions } from "@/lib/completions";
import { chapterNeedsAccount, evaluateBadges, isChapterUnlocked, totalExerciseCount } from "@/lib/progress";
import { pathFor, routeForTarget, routeFromPath, titleFor } from "@/lib/routes";

// Le vrai SQLite, présent dans Node 22.5+ (sinon ces comparaisons sont sautées).
type Sqlite = { exec(s: string): void; prepare(s: string): { all(): Record<string, Value>[]; setReturnArrays?(b: boolean): void } };
const sqlite = (process as unknown as { getBuiltinModule?: (n: string) => { DatabaseSync: new (p: string) => Sqlite } | undefined }).getBuiltinModule?.("node:sqlite");
const real = (setup: string, q: string): Value[][] => {
  const db = new sqlite!.DatabaseSync(":memory:");
  db.exec(setup);
  const st = db.prepare(q);
  st.setReturnArrays!(true);
  return (st.all() as unknown as Value[][]).map((r) => [...r]);
};
const rows = (q: string, db = MARKET) => {
  const r = runSql(db, q);
  if (r.error) throw new Error(`${r.error.message} (${q})`);
  return r.results[0].rows;
};
const norm = (r: Value[][]) => r.map((x) => JSON.stringify(x.map((v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v))));
const err = (q: string) => { const e = runSql(MARKET, q).error; return e ? `${e.message} ${e.hint ?? ""}` : "pas d'erreur"; };

describe("les missions SQL", () => {
  it("6 chapitres, des identifiants uniques", () => {
    expect(SQL_CHAPTERS).toHaveLength(6);
    expect(new Set(SQL_MISSIONS.map((m) => m.id)).size).toBe(SQL_MISSIONS.length);
    for (const m of SQL_MISSIONS) expect(m.id).toMatch(/^sql-\d-\d$/);
  });
  for (const m of SQL_MISSIONS)
    it(`${m.id} ${m.title}`, () => {
      const v = judgeSql(m, m.solution);
      expect(v.message).toBe(m.win);
      expect(v.ok).toBe(true);
      expect(judgeSql(m, m.starter ?? "").ok).toBe(false);
      expect(judgeSql(m, "SELECT * FROM vendeurs").ok).toBe(false);
      // Tri demandé : la réponse ne doit pas dépendre de l'ordre des lignes dans la table (pas d'ex æquo).
      const r = v.outcome.results[0];
      if (r?.ordered) {
        for (const base of [MARKET, runSql({}, VARIANT_SQL).db]) {
          const upside = Object.fromEntries(Object.entries(base).map(([k, t]) => [k, { ...t, rows: [...t.rows].reverse() }]));
          expect(rows(m.solution, upside)).toEqual(rows(m.solution, base));
        }
      }
      if (sqlite && r) for (const setup of [MARKET_SQL, VARIANT_SQL]) {
        const mine = norm(rows(m.solution, runSql({}, setup).db)), its = norm(real(setup, m.solution));
        expect(r.ordered ? mine : mine.sort()).toEqual(r.ordered ? its : its.sort());
      }
    });
  it("accepte une autre bonne requête, refuse la réponse recopiée et dit ce qui ne va pas", () => {
    const j = (id: string, q: string) => judgeSql(SQL_MISSIONS.find((m) => m.id === id)!, q);
    expect(j("sql-2-3", "select nom, categorie from produits where categorie = 'Fruits' or categorie = 'Poissons'").ok).toBe(true);
    expect(j("sql-6-2", "SELECT p.nom FROM produits p LEFT JOIN ventes v ON v.produit_id = p.id WHERE v.id IS NULL").ok).toBe(true);
    expect(j("sql-3-1", "SELECT 10").message).toMatch(/si elles changent/);
    expect(j("sql-6-4", "SELECT nom, prix FROM produits WHERE prix > 1080").message).toMatch(/si elles changent/);
    expect(j("sql-1-2", "SELECT prix, nom FROM produits").message).toMatch(/ordre demandé/);
    expect(j("sql-1-2", "SELECT nom FROM produits").message).toMatch(/manque des colonnes/);
    expect(j("sql-1-3", "SELECT nom, prix FROM produits ORDER BY prix").message).toMatch(/pas dans l’ordre/);
    expect(j("sql-2-1", "SELECT nom, prix FROM produits WHERE prix <= 500").message).toMatch(/1 ligne en trop/);
    expect(j("sql-3-4", "SELECT categorie, SUM(prix * stock) FROM produits GROUP BY categorie").message).toMatch(/nommer la colonne 2 « valeur »/);
    expect(j("sql-5-2", "UPDATE produits SET stock = 20").message).toMatch(/seulement les bonnes lignes/);
    expect(j("sql-5-4", "DELETE FROM ventes").message).toMatch(/manque 10 lignes/);
    expect(j("sql-5-5", "CREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT, telephone TEXT)").message).toMatch(/NOT NULL/);
  });
});

describe("SQL dans le parcours", () => {
  const all = Object.fromEntries(SQL_MISSIONS.map((m) => [m.id, true]));
  it("compte avec le reste, demande un compte, s'ouvre chapitre par chapitre", () => {
    expect(totalExerciseCount()).toBe(144 + HTML_MISSIONS.length + DATA_MISSIONS.length + GAME_MISSIONS.length + PROTECTION_MISSIONS.length + LINUX_MISSIONS.length + DOCKER_MISSIONS.length);
    expect(chapterNeedsAccount("sql-1")).toBe(true);
    expect(isChapterUnlocked("sql-1", {})).toBe(true);
    expect(isChapterUnlocked("sql-2", {})).toBe(false);
    expect(isChapterUnlocked("sql-2", all)).toBe(true);
    expect(evaluateBadges({ completed: all, passAttempts: {}, streak: 0, usedSolution: {}, usedPaste: {} }, {}).map((b) => b.id)).toContain("sql-maitrise");
  });
  it("a ses adresses", () => {
    expect(pathFor(routeForTarget("sql-2"))).toBe("/sql/sql-2");
    expect(routeFromPath("/sql/sql-2")).toEqual({ view: "sql", partChapter: "sql-2" });
    for (const p of ["/git/sql-2", "/sql/git-2", "/chapitre/sql-2", "/sql/sql-9"]) expect(routeFromPath(p)).toBeNull();
    expect(titleFor(routeForTarget("sql-2"))).toBe("Filtrer les lignes · SQL · KyaCode");
  });
  it("le serveur relance la requête avant de croire la réussite", () => {
    const { rejected } = verifyNewCompletions({ completed: all, code: { ...Object.fromEntries(SQL_MISSIONS.map((m) => [m.id, m.solution])), "sql-1-1": "SELECT 1", "sql-5-4": "DELETE FROM ventes" } }, {});
    expect(rejected.sort()).toEqual(["sql-1-1", "sql-5-4"]);
  });
  it("propose les mots SQL et les colonnes", () => {
    const labels = (code: string) => getCompletions(code, code.length, "sql")?.items.map((i) => i.label) ?? [];
    expect(labels("sel")).toContain("SELECT");
    expect(labels("SELECT * FROM pro")).toContain("produits");
    expect(labels("SELECT produits.ca")).toEqual(["categorie"]);
    expect(labels("select")).toEqual([]);
  });
});

describe("le moteur SQL", () => {
  const QUERIES = [
    "SELECT 7 / 2, 7 / 2.0, 7 % 3, -7 / 2, 1 / 0, 2 + 3 * 4, (2 + 3) * 4",
    "SELECT 'a' || 'b', LENGTH('Grâce'), UPPER('abc'), LOWER('ABC'), ABS(-4), COALESCE(NULL, NULL, 3), ROUND(2.567, 2), ROUND(2.5), ROUND(-1.25, 1)",
    "SELECT NULL = 1, NULL IS NULL, NULL AND 0, NULL OR 1, NOT NULL, 1 IN (2, NULL), 2 IN (2, NULL), 1 NOT IN (2, 3), NULL BETWEEN 1 AND 2",
    "SELECT nom FROM produits WHERE nom LIKE '%an%' ORDER BY nom",
    "SELECT nom FROM produits WHERE nom LIKE '_a%' ORDER BY nom DESC LIMIT 2 OFFSET 1",
    "SELECT nom, prix FROM produits WHERE prix BETWEEN 300 AND 700 AND NOT categorie = 'Fruits' ORDER BY 2, 1",
    "SELECT DISTINCT categorie FROM produits ORDER BY categorie",
    "SELECT DISTINCT quartier FROM vendeurs ORDER BY quartier",
    "SELECT COUNT(*), COUNT(client), COUNT(DISTINCT client), MIN(client), MAX(jour) FROM ventes",
    "SELECT client, COUNT(*) AS n FROM ventes GROUP BY client ORDER BY n DESC, client",
    "SELECT client FROM ventes ORDER BY client, id DESC",
    "SELECT jour, AVG(quantite) FROM ventes WHERE quantite > 1 GROUP BY jour HAVING SUM(quantite) > 7 ORDER BY jour",
    "SELECT SUM(prix), AVG(prix), COUNT(*) FROM produits WHERE prix > 99999",
    "SELECT categorie FROM produits WHERE prix > 99999 GROUP BY categorie",
    "SELECT v.nom, COUNT(p.id) FROM vendeurs v LEFT JOIN produits p ON p.vendeur_id = v.id GROUP BY v.id ORDER BY v.id",
    "SELECT v.nom, p.nom FROM vendeurs v LEFT JOIN produits p ON p.vendeur_id = v.id AND p.prix > 1000 ORDER BY v.id, p.id",
    "SELECT a.nom, b.nom FROM vendeurs a JOIN vendeurs b ON a.quartier = b.quartier AND a.id < b.id",
    "SELECT COUNT(*) FROM vendeurs, produits",
    "SELECT nom, CASE WHEN prix < 300 THEN 'petit' WHEN prix < 1000 THEN 'moyen' ELSE 'grand' END AS taille FROM produits ORDER BY id",
    "SELECT nom FROM produits p WHERE prix = (SELECT MAX(prix) FROM produits WHERE categorie = p.categorie) ORDER BY id",
    "SELECT nom FROM vendeurs v WHERE EXISTS (SELECT 1 FROM produits WHERE vendeur_id = v.id AND stock = 0)",
    "SELECT nom, prix * 2 AS prix FROM produits ORDER BY prix DESC LIMIT 3",
    "SELECT UPPER(jour) AS c, MAX(quantite) / 2.0, AVG(quantite) / 2 FROM ventes GROUP BY 1 ORDER BY c",
    "SELECT nom FROM produits WHERE prix < '500' AND stock IN ('40', 60) ORDER BY id",
    "SELECT LOWER(nom) AS c, MAX(prix) - MIN(prix) FROM produits GROUP BY c ORDER BY 1 DESC",
    "SELECT p.*, v.quartier FROM produits p JOIN vendeurs v ON v.id = p.vendeur_id WHERE v.quartier <> 'Poto-Poto' ORDER BY p.id",
    "SELECT nom FROM produits WHERE categorie > 'Fruits' OR stock ORDER BY stock DESC, id",
  ];
  it.runIf(sqlite).each(QUERIES)("comme le vrai SQLite : %s", (q) => {
    const ordered = /ORDER BY/.test(q);
    const mine = norm(rows(q)), its = norm(real(MARKET_SQL, q));
    expect(ordered ? mine : mine.sort()).toEqual(ordered ? its : its.sort());
  });
  it("modifie comme le vrai SQLite", () => {
    const script = `INSERT INTO produits (nom, prix) VALUES ('A', 10), ('B', 5 * 4);
      UPDATE produits SET prix = prix + 50, stock = prix WHERE categorie = 'Fruits' OR categorie IS NULL;
      DELETE FROM produits WHERE stock = 0 OR prix > 3000;
      CREATE TABLE t (id INTEGER PRIMARY KEY, a TEXT NOT NULL, b REAL DEFAULT 2.5); INSERT INTO t (a) VALUES (12), ('x''y');`;
    const r = runSql(MARKET, script);
    expect(r.error).toBeUndefined();
    expect(r.notes).toEqual(["2 lignes ajoutées", "5 lignes modifiées", "1 ligne supprimée", "Table t créée, avec 3 colonnes", "2 lignes ajoutées"]);
    if (sqlite) for (const t of ["produits", "t"]) expect(norm(r.db[t].rows)).toEqual(norm(real(MARKET_SQL + script, `SELECT * FROM ${t}`)));
  });
  it("explique les erreurs simplement", () => {
    expect(err("SELEC nom FROM produits")).toMatch(/SELECT/);
    expect(err("SELECT nom FORM produits")).toMatch(/FROM/);
    expect(err("SELECT nom FROM produit")).toMatch(/produits/);
    expect(err("SELECT nm FROM produits")).toMatch(/écrire nom/);
    expect(err('SELECT nom FROM produits WHERE categorie = "Fruits"')).toMatch(/apostrophes/);
    expect(err("SELECT nom FROM produits WHERE categorie = Fruits")).toMatch(/'Fruits'/);
    expect(err("SELECT nom FROM produits WHERE categorie = 'Fruits")).toMatch(/apostrophe/);
    expect(err("SELECT nom FROM produits WHERE client = NULL")).toMatch(/IS NULL/);
    expect(err("SELECT nom FROM produits WHERE prix > AVG(prix)")).toMatch(/HAVING/);
    expect(err("SELECT nom FROM produits ORDER BY prix WHERE prix > 3")).toMatch(/WHERE n’est pas à sa place/);
    expect(err("SELECT nom FROM produits JOIN vendeurs ON vendeur_id = vendeurs.id")).toMatch(/plusieurs tables/);
    expect(err("SELECT nom, COUNT(*) FROM produits GROUP BY categorie")).toMatch(/plusieurs valeurs/);
    expect(err("SELECT nom, FROM produits")).toMatch(/Il manque/);
    expect(err("INSERT INTO vendeurs VALUES (1, 'x', 'y')")).toMatch(/déjà une ligne/);
    expect(err("INSERT INTO vendeurs (nom) VALUES ('x', 'y')")).toMatch(/1 colonne à remplir, mais 2 valeurs/);
    expect(err("INSERT INTO produits (nom, prix) VALUES ('x', 'cher')")).toMatch(/attend un nombre/);
    expect(runSql(MARKET, "SELECT nom\nFROM produits\nWHERE prx > 3").error?.line).toBe(3);
  });
  it("accepte les apostrophes d'un téléphone et les commentaires", () => {
    expect(rows("-- les fruits\nSELECT nom FROM produits WHERE categorie = ‘Fruits’ ;")).toHaveLength(3);
  });
  it("une erreur annule tout le script ; jamais de plantage ni de blocage", () => {
    expect(runSql(MARKET, "DELETE FROM ventes; SELECT rien FROM ventes").db).toBe(MARKET);
    const t = Date.now();
    for (const q of ["(".repeat(4000), "SELECT " + "NOT ".repeat(4000), ";;;", "SELECT", "SELECT * FROM", "SELECT *", "CREATE TABLE", "SELECT a.b.c FROM produits", "SELECT COUNT(", "SELECT constructor FROM produits", "SELECT * FROM __proto__", "SELECT * FROM ventes a, ventes b, ventes c, ventes d, ventes e, ventes f", "SELECT x'", "UPDATE produits SET", "SELECT nom FROM produits LIMIT 'a'", "🤖"])
      expect(() => runSql(MARKET, q), q.slice(0, 30)).not.toThrow();
    expect(Date.now() - t).toBeLessThan(3000);
  });
  it("garde les étapes d'une requête", () => {
    const { steps } = runSql(MARKET, "SELECT nom FROM produits WHERE prix < 500 ORDER BY prix LIMIT 2").results[0];
    expect(steps.map((s) => [s.clause, s.rows.length])).toEqual([["FROM", 10], ["WHERE", 4], ["SELECT", 4], ["ORDER BY", 4], ["LIMIT", 2]]);
    for (const s of steps) expect(new Set(s.keys).size).toBe(s.rows.length);
  });
});
