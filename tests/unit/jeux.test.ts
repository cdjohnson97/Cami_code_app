import { describe, expect, it } from "vitest";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";
import { getCompletions } from "@/lib/completions";
import { diagnose } from "@/lib/diagnostics";
import { findGameMission, GAME_CHAPTERS, GAME_MISSIONS, judgeGame, MAX_GAME } from "@/lib/jeux/course";
import { Game, GAME_PRELUDE, GameError } from "@/lib/jeux/engine";
import { pathFor, routeForTarget, routeFromPath } from "@/lib/routes";

const judge = (id: string, code: string) => judgeGame(findGameMission(id)!, code);
const sol = (id: string) => findGameMission(id)!.solution;
const swap = (id: string, a: string, b: string) => { expect(sol(id)).toContain(a); return sol(id).replace(a, b); };

describe("les missions Jeux", () => {
  it.each(GAME_MISSIONS.map((m) => [m.id, m] as const))("%s : le départ se lance mais échoue, la solution réussit", (_id, m) => {
    expect(() => new Game(m.starter).run(60)).not.toThrow();
    const first = judgeGame(m, m.starter);
    expect([first.ok, first.error]).toEqual([false, null]);
    const v = judgeGame(m, m.solution);
    expect(v.message).toBe(m.win);
    expect(v.ok).toBe(true);
    expect(m.solution.length).toBeLessThan(MAX_GAME / 2);
    expect(diagnose(m.solution, "python", GAME_PRELUDE)).toBeNull();
    expect(diagnose(m.starter, "python", GAME_PRELUDE)).toBeNull();
  });

  it("identifiants uniques et bien rangés", () => {
    expect(new Set(GAME_MISSIONS.map((m) => m.id)).size).toBe(GAME_MISSIONS.length);
    for (const c of GAME_CHAPTERS) for (const m of c.missions) expect(m.id.startsWith(`${c.id}-`)).toBe(true);
  });

  it("une correction à moitié faite est refusée, avec la raison", () => {
    expect(judge("jeux-1-2", swap("jeux-1-2", "i * 70", "i * 30")).message).toContain("chevauchent");
    expect(judge("jeux-2-3", swap("jeux-2-3", "jeu.ballon.vx = -jeu.ballon.vx", "jeu.ballon.x = 20")).message).toContain("demi-tour");
    expect(judge("jeux-2-5", findGameMission("jeux-2-5")!.starter.replace("vx = 7\n\n", "vx = 6\n\n").replace("-7", "-6")).message).toContain("vitesse doit rester 7");
    expect(judge("jeux-3-2", swap("jeux-3-2", "jeu.kya.y -= 5", "jeu.kya.y += 5")).message).toContain("diminue");
    expect(judge("jeux-4-1", swap("jeux-4-1", "jeu.hasard(20, 380)", "300")).message).toContain("hasard");
    expect(judge("jeux-4-2", swap("jeux-4-2", "jeu.score == 5", "jeu.score == 3")).message).toContain("avant la dernière");
    expect(judge("jeux-5-3", swap("jeux-5-3", "min(12, 4 + jeu.score)", "8")).message).toContain("accélérer");
    expect(judge("jeux-5-4", swap("jeux-5-4", "    x = jeu.hasard(20, 380)\n    while", "    x = 350\n    while")).message).toContain("au hasard");
    expect(judge("jeux-6-1", swap("jeux-6-1", "    if jeu.piment.y > 320:\n        jeu.piment.y = 0\n        jeu.piment.x = jeu.hasard(20, 380)\n", "")).message).toContain("Troisième");
  });

  it("une autre façon de faire passe aussi", () => {
    expect(judge("jeux-3-3", sol("jeux-3-3").replaceAll(/ and jeu\.kya\.x [<>] \d+/g, "") + "\n    jeu.kya.x = max(20, min(380, jeu.kya.x))").ok).toBe(true);
    expect(judge("jeux-6-2", sol("jeux-4-4").replace("def boucle", '    jeu.ajouter("nuage", 80, 60)\n\ndef boucle')).ok).toBe(true);
    expect(judge("jeux-6-2", sol("jeux-5-3")).message).toContain("trois lutins");
  });
});

describe("le moteur de jeu", () => {
  const err = (code: string) => { try { new Game(code).run(5); return null; } catch (e) { expect(e).toBeInstanceOf(GameError); return e as GameError; } };
  it("explique une erreur, avec la ligne de l'élève", () => {
    expect(err("x = 1")!.message).toContain("debut(jeu)");
    expect(err("def debut():\n    return 1")!.message).toContain("def debut(jeu)");
    expect(err("def debut(jeu):\n    jeu.kya = truc")).toMatchObject({ line: 2 });
    expect(err('def debut(jeu):\n    jeu.a = 1\n\ndef boucle(jeu):\n    jeu.kya.x += 1')).toMatchObject({ line: 5 });
    expect(err('def debut(jeu):\n    jeu.ajouter("dragon", 1, 2)')!.message).toContain("mangue");
    expect(err('def debut(jeu):\n    jeu.ajouter("kya", "a", 2)')!.message).toContain("x doit être un nombre");
    expect(err('def debut(jeu):\n    jeu.fond = "rose"')!.message).toContain("soir");
    expect(err("jeu = 3\ndef debut(jeu):\n    return 1")!.message).toContain("réservé");
    expect(err("def debut(jeu):\n    while True:\n        jeu.a = 1")!.message).toContain("trop de temps");
    expect(err('def debut(jeu):\n    for i in range(80):\n        jeu.ajouter("kya", i, 2)')!.message).toContain("60 lutins");
  });
  it("même graine, même partie ; et la partie s'arrête à la fin", () => {
    const at = (seed: number) => new Game(sol("jeux-5-4"), seed).all("crocodile")[0].x;
    expect(at(3)).toBe(at(3));
    const g = new Game('def debut(jeu):\n    jeu.n = 0\n\ndef boucle(jeu):\n    jeu.n += 1\n    print(jeu.n)\n    if jeu.n == 3:\n        jeu.gagner("ok")').run(10);
    expect([g.get("n"), g.over, g.text, g.printed]).toEqual([3, "gagne", "ok", ["1", "2", "3"]]);
  });
  it("un jeu trop gourmand ne bloque pas la correction", () => {
    const t = Date.now();
    const v = judge("jeux-4-3", sol("jeux-4-3") + "\n    for i in range(2000):\n        a = i");
    expect(v.message).toContain("trop de choses");
    expect(Date.now() - t).toBeLessThan(4000);
  });
  it("l'éditeur suggère ce que sait faire jeu", () => {
    const code = "def debut(jeu):\n    jeu.aj";
    expect(getCompletions(code, code.length, "python")!.items.map((i) => i.label)).toEqual(["ajouter"]);
  });
});

it("a sa propre adresse, et le serveur revérifie", () => {
  expect(pathFor(routeForTarget("jeux-2"))).toBe("/jeux/jeux-2");
  expect(routeFromPath("/jeux/jeux-2")).toEqual({ view: "jeux", partChapter: "jeux-2" });
  const r = verifyNewCompletions({ completed: { "jeux-1-1": true, "jeux-3-4": true }, code: { "jeux-1-1": sol("jeux-1-1"), "jeux-3-4": findGameMission("jeux-3-4")!.starter } }, {});
  expect(r.rejected).toEqual(["jeux-3-4"]);
});
