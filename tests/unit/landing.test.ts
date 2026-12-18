import { expect, it } from "vitest";
import { runPython } from "@/lib/algoEngine";
import { runData } from "@/lib/data/run";
import { Game } from "@/lib/jeux/engine";
import { attention, PHRASE } from "@/lib/landing/attention";
import { freed, JOBS, STAGES } from "@/lib/landing/delegation";
import { perDay, perProduct } from "@/lib/landing/sales";
import { DEMOS, GIT_STEPS, gitTrail, mesureTravail } from "@/lib/landing/demos";
import { ALL_PARTS } from "@/lib/progress";
import { MARKET } from "@/lib/sql/course";
import { runSql } from "@/lib/sql/engine";
import { espaceAfterPro, startPath } from "@/lib/landing";
import { pickPreferences, validatePreferences } from "@/lib/cloud/shape";
import { routeFromPath } from "@/lib/routes";
import type { AppState } from "@/lib/types";

const nobody = { espace: null, completed: {}, code: {}, lastPlace: null } as const;

it("la première page : la porte commune, puis l'espace choisi", () => {
  expect(startPath(nobody)).toBe("/bienvenue");
  expect(startPath({ ...nobody, espace: "pro" })).toBe("/pro");
  expect(startPath({ ...nobody, espace: "eleve" })).toBe("/");
  expect(routeFromPath("/bienvenue")).toEqual({ view: "bienvenue" });
});

it("un élève d'avant ce choix n'est jamais interrogé, et un exercice pro n'en fait pas un élève", () => {
  expect(startPath({ ...nobody, completed: { "a1-1": true } })).toBe("/");
  expect(startPath({ ...nobody, code: { "a1-1": "x" } })).toBe("/");
  expect(startPath({ ...nobody, lastPlace: { chapterId: "a1", exerciseId: null, at: 1 } })).toBe("/");
  expect(startPath({ ...nobody, completed: { "pro-vente-1": true } })).toBe("/bienvenue");
  expect(espaceAfterPro(nobody)).toBe("pro");
  expect(espaceAfterPro({ ...nobody, completed: { "a1-1": true } })).toBeNull();
  expect(espaceAfterPro({ ...nobody, espace: "eleve" })).toBe("eleve");
});

it("le choix suit le compte, et le serveur refuse autre chose", () => {
  expect(pickPreferences({ espace: "pro" } as AppState).espace).toBe("pro");
  expect(validatePreferences({ espace: "pro" }).ok).toBe(true);
  expect(validatePreferences({ espace: "admin" }).ok).toBe(false);
});

it("chaque démo de la page d'accueil marche telle quelle", () => {
  expect(DEMOS.map((d) => d.id)).toEqual(ALL_PARTS.map((p) => p.id));
  const by = (id: string) => DEMOS.find((d) => d.id === id)!.code;
  expect(runPython(by("python")).output).toEqual(["Total : 1100 FCFA"]);
  expect(runPython(by("avance")).output).toHaveLength(3);
  expect(runPython(by("ia")).output.at(-1)).toMatch(/donne (19\.\d|20)/);
  expect(runSql(MARKET, by("sql")).error).toBeUndefined();
  expect(runSql(MARKET, by("sql")).results[0].rows.length).toBeGreaterThan(2);
  expect(runData(by("data"), []).charts).toHaveLength(1);
  const game = new Game(by("jeux"), 1);
  game.run(200, []);
  expect(game.over).toBe("perdu");
  expect(Object.keys(gitTrail(GIT_STEPS.length).at(-1)!.commits)).toHaveLength(4);
});

it("l'attention : « elle » regarde surtout la mangue, et les parts font 1", () => {
  for (let i = 0; i < PHRASE.length; i++) expect(attention(i).reduce((a, b) => a + b)).toBeCloseTo(1);
  const elle = attention(PHRASE.indexOf("elle"));
  expect(elle.indexOf(Math.max(...elle))).toBe(PHRASE.indexOf("mangue"));
  expect(Math.max(...elle)).toBeGreaterThan(0.6);
});

it("la complexité mesurée du programme de départ est O(n²), et O(n) avec une seule boucle", () => {
  const start = DEMOS.find((d) => d.id === "algo")!.code;
  expect(mesureTravail(start)).toMatchObject({ classe: "O(n²)" });
  expect(mesureTravail("def travail(n):\n    total = 0\n    for i in range(n):\n        total = total + 1\n    return total")).toMatchObject({ classe: "O(n)" });
  expect(mesureTravail("def travail(n):\n    return n * n")).toMatchObject({ classe: "O(1)" });
  expect(mesureTravail("def travail(n)\n    return 1")).toHaveProperty("erreur");
});

it("l'animation des ventes : chaque produit et chaque jour gardent leur compte, et le samedi fait bien un tiers", () => {
  expect(perProduct).toEqual([12, 6, 5, 3]);
  expect(perDay).toEqual([3, 3, 2, 4, 5, 9]);
  expect(perDay[5] / 26).toBeGreaterThan(1 / 3);
});

it("la semaine des professionnels fait 35 heures, et le temps libéré ne fait que monter", () => {
  for (const j of JOBS) {
    expect(j.tasks.reduce((s, t) => s + t.hours, 0)).toBe(35);
    const curve = STAGES.map((_, i) => freed(j, i));
    expect(curve[0]).toBe(0);
    expect([...curve].sort((a, b) => a - b)).toEqual(curve);
    expect(curve.at(-1)).toBeLessThan(20);
  }
});
