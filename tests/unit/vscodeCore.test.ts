import { describe, expect, it } from "vitest";
import {
  emptyLocal, exerciseFileName, findExercise, finishedChapter, insertedPart, isBlockInsert, mergeWithAccount, squash, nextExercise, recordPass, treeOf, verdictFor,
} from "../../vscode-extension/src/core";

describe("extension VS Code : logique du parcours", () => {
  it("retrouve un exercice, son chapitre et son langage", () => {
    const found = findExercise("pcx-3");
    expect(found?.chapter.id).toBe("p-complexite");
    expect(found?.lang).toBe("python");
    expect(exerciseFileName(found!)).toMatch(/^p-complexite[\\/]pcx-3\.py$/);
    const algo = findExercise(treeOf(emptyLocal())[0].chapters[0].exercises[0].id)!;
    expect(algo.lang).toBe("pseudo");
    expect(exerciseFileName(algo)).toMatch(/\.algo$/);
    expect(findExercise("nexiste-pas")).toBeNull();
  });

  it("verrouille les chapitres comme sur le site", () => {
    const tree = treeOf(emptyLocal());
    expect(tree[0].chapters[0].unlocked).toBe(true);
    expect(tree[0].chapters[1].unlocked).toBe(false);
  });

  it("l'énoncé de départ échoue et la solution réussit, avec le correcteur du cours", () => {
    const ex = findExercise(treeOf(emptyLocal())[0].chapters[0].exercises[0].id)!;
    expect(verdictFor(ex, ex.exercise.starter).pass).toBe(false);
    expect(verdictFor(ex, ex.exercise.solution).pass).toBe(true);
  });

  it("note une réussite une seule fois, avec sa date et les essais ratés", () => {
    const a = recordPass(emptyLocal(), "ex1", 2, 1000);
    expect(a.completed.ex1).toBe(true);
    expect(a.completedAt.ex1).toBe(1000);
    expect(a.passAttempts.ex1).toBe(2);
    const b = recordPass(a, "ex1", 0, 5000);
    expect(b.completedAt.ex1).toBe(1000);
    expect(b.passAttempts.ex1).toBe(2);
  });

  it("fusionne avec le compte sans rien perdre d'un côté ni de l'autre", () => {
    const local = { ...recordPass(emptyLocal(), "a", 0, 2000), code: { a: "x = 1" }, pasteTimes: [10] };
    const account = { completed: { b: true }, completedAt: { a: 1000, b: 1500 }, code: { b: "y = 2" }, pasteTimes: [20], passAttempts: { b: 1 } };
    const m = mergeWithAccount(local, account);
    expect(m.completed).toEqual({ a: true, b: true });
    expect(m.completedAt).toEqual({ a: 1000, b: 1500 });
    expect(m.code).toEqual({ a: "x = 1", b: "y = 2" });
    expect(m.pasteTimes).toEqual([10, 20]);
    expect(m.passAttempts).toEqual({ a: 0, b: 1 });
  });

  it("ignore un compte vide ou mal formé", () => {
    const local = recordPass(emptyLocal(), "a", 0, 2000);
    expect(mergeWithAccount(local, null).completed).toEqual({ a: true });
    expect(mergeWithAccount(local, { completed: "nimporte" }).completed).toEqual({ a: true });
  });

  it("après une réussite, propose l'exercice suivant, puis le chapitre suivant une fois ouvert", () => {
    const [c1, c2] = treeOf(emptyLocal())[0].chapters;
    expect(nextExercise(c1.exercises[0].id, emptyLocal())?.id).toBe(c1.exercises[1].id);
    const last = c1.exercises[c1.exercises.length - 1].id;
    expect(nextExercise(last, emptyLocal())).toBeNull();
    let all = emptyLocal();
    for (const e of c1.exercises) all = recordPass(all, e.id, 0, 1);
    expect(nextExercise(last, all)?.id).toBe(c2.exercises[0].id);
    expect(finishedChapter(last, all)).toBe(c1.title);
    expect(finishedChapter(last, emptyLocal())).toBeNull();
  });

  it("repère un bloc inséré d'un coup, sauf les blocs de KyaCode et la frappe ordinaire", () => {
    const ai = "for i in range(10):\n    if i % 2 == 0:\n        print(i)\n";
    expect(isBlockInsert(ai, new Set())).toBe(true);
    expect(isBlockInsert("\n        ", new Set())).toBe(false);
    expect(isBlockInsert("x", new Set())).toBe(false);
    expect(isBlockInsert("print", new Set())).toBe(false);
    const own = "POUR i DE 1 A 10 FAIRE\n\t\nFINPOUR";
    expect(isBlockInsert("POUR i DE 1 A 10 FAIRE\n        \n    FINPOUR", new Set([squash(own)]))).toBe(false);
    expect(isBlockInsert("total = total + prix * quantite - remise_du_jour", new Set())).toBe(true);
  });

  it("retrouve ce qu'un agent a ajouté, même en plusieurs morceaux ou fichier réécrit", () => {
    expect(insertedPart("a = 1\nAFFICHER(a)", "a = 1\nb = a * 2\nc = b + 1\nAFFICHER(a)")).toBe("b = a * 2\nc = b + 1\n");
    // Deux morceaux d'un coup : tout ce qui est entre la première et la dernière différence.
    expect(insertedPart("x\ny\nz", "x\nAAA\ny\nBBB\nz")).toBe("AAA\ny\nBBB");
    expect(insertedPart("abc", "abc")).toBe("");
    expect(insertedPart("abcdef", "abf")).toBe("");
    expect(insertedPart("", "total = 0")).toBe("total = 0");
    // Fins de ligne Windows réécrites par un agent : pas un ajout.
    expect(insertedPart("a\nb", "a\r\nb")).toBe("");
  });
});
