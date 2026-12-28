import { describe, expect, it } from "vitest";
import { GIT_CHAPTERS } from "@/lib/git/course";
import { SQL_MISSIONS } from "@/lib/sql/course";
import { HTML_CHAPTERS } from "@/lib/html/course";
import { DATA_MISSIONS } from "@/lib/data/course";
import { GAME_CHAPTERS } from "@/lib/jeux/course";
import { diagnose } from "@/lib/diagnostics";
import { emptyLocal, exerciseFileName, findExercise, idOfFile, finishedChapter, isGitMission, mergeWithAccount, missionTree, nextExercise, recordPass, treeOf, verdictFor, type LocalProgress } from "../../vscode-extension/src/core";
import { LineEditor, type Typed } from "../../vscode-extension/src/lineEditor";

const pass = (ids: string[]): LocalProgress => ids.reduce((l, id) => recordPass(l, id, null, 1), emptyLocal());

describe("extension VS Code : missions", () => {
  it("montre Git et SQL à part du cours, fermés sans compte, puis chapitre après chapitre", () => {
    expect(treeOf(emptyLocal()).map((p) => p.id)).not.toContain("git");
    expect(missionTree(emptyLocal(), false).flatMap((p) => p.chapters).some((c) => c.unlocked)).toBe(false);
    const tree = missionTree(emptyLocal(), true);
    const git = tree.find((p) => p.id === "git")!;
    expect(tree.map((p) => p.id)).toEqual(["jeux", "sql", "data", "html", "git"]);
    expect(git.chapters.map((c) => c.unlocked)).toEqual([true, false, false, false, false, false]);
    const after = missionTree(pass(GIT_CHAPTERS[0].missions.map((m) => m.id)), true).find((p) => p.id === "git")!;
    expect(after.chapters[1].unlocked).toBe(true);
  });

  it("une mission SQL est un fichier .sql, corrigé comme sur le site", () => {
    for (const m of SQL_MISSIONS) {
      const f = findExercise(m.id)!;
      expect(f.lang).toBe("sql");
      expect(exerciseFileName(f)).toBe(`${f.chapter.id}/${m.id}.sql`);
      expect(verdictFor(f, m.solution.replace(/\n/g, "\r\n")).pass, m.id).toBe(true);
      expect(verdictFor(f, m.starter ?? "").pass, m.id).toBe(false);
    }
    const bad = verdictFor(findExercise(SQL_MISSIONS[0].id)!, "SELECT nom\nFROM produit;");
    expect(bad.result.error).toMatchObject({ line: 2 });
  });

  it("une page web, un graphique et un jeu sont corrigés depuis leur fichier", () => {
    const all = [...HTML_CHAPTERS.flatMap((c) => c.missions.map((m) => ({ m, ext: "html" }))), ...DATA_MISSIONS.map((m) => ({ m, ext: "py" })), ...GAME_CHAPTERS.flatMap((c) => c.missions).map((m) => ({ m, ext: "py" }))];
    for (const { m, ext } of all) {
      const f = findExercise(m.id)!;
      const file = exerciseFileName(f);
      expect(file).toBe(`${f.chapter.id}/${m.id}.${ext}`);
      expect(idOfFile(file.split("/")[1])).toBe(m.id);
      expect(verdictFor(f, m.solution.replace(/\n/g, "\r\n")).pass, m.id).toBe(true);
      expect(verdictFor(f, m.starter ?? "").pass, m.id).toBe(false);
      // Pas de fausse erreur soulignée dans une bonne réponse : les données et `jeu` sont connus.
      expect(diagnose(m.solution, f.lang, f.prelude), m.id).toBe(null);
    }
    expect(idOfFile("custom-65a1b2.py")).toBe("custom:65a1b2");
  });

  it("enchaîne les missions, les chapitres, puis Jeux vers SQL", () => {
    const first = GIT_CHAPTERS[0].missions;
    expect(nextExercise(first[0].id, pass([first[0].id]))?.id).toBe(first[1].id);
    const done = pass(first.map((m) => m.id));
    expect(nextExercise(first.at(-1)!.id, done)?.id).toBe(GIT_CHAPTERS[1].missions[0].id);
    expect(finishedChapter(first[0].id, done)).toBe(GIT_CHAPTERS[0].title);
    const all = GIT_CHAPTERS.flatMap((c) => c.missions.map((m) => m.id));
    expect(nextExercise(all.at(-1)!, pass(all))).toBeNull(); // Git est la dernière partie
    const jeux = missionTree(emptyLocal(), true).find((p) => p.id === "jeux")!.chapters.flatMap((c) => c.exercises.map((e) => e.id));
    expect(nextExercise(jeux.at(-1)!, pass(jeux))?.id).toBe(SQL_MISSIONS[0].id);
    expect(isGitMission(all[0]) && !isGitMission(SQL_MISSIONS[0].id)).toBe(true);
  });

  it("ne compte pas d'essais et garde les solutions vues des deux côtés", () => {
    expect(pass(["git-1-1"]).passAttempts).toEqual({});
    const m = mergeWithAccount({ ...emptyLocal(), usedSolution: { "sql-1-1": true } }, { usedSolution: { "git-1-1": true } });
    expect(m.usedSolution).toEqual({ "sql-1-1": true, "git-1-1": true });
  });
});

/** Un petit écran : rejoue ce que le terminal afficherait. */
function screen(cols: number) {
  let rows = [""], r = 0, c = 0;
  const put = (ch: string) => {
    if (c === cols) { r++; c = 0; }
    rows[r] = (rows[r] ?? "").padEnd(c).slice(0, c) + ch + (rows[r] ?? "").slice(c + 1);
    c++;
  };
  const write = (s: string) => {
    for (const [t, n, k] of s.matchAll(/\x1b\[([0-9;]*)([A-Za-z])|[\s\S]/g)) {
      if (k === "A") r -= Number(n || 1);
      else if (k === "C") c += Number(n || 1);
      else if (k === "J") { rows = rows.slice(0, r + 1); rows[r] = rows[r].slice(0, c); }
      else if (t === "\r") c = 0;
      else if (t === "\n") { r++; rows[r] ??= ""; }
      else if (!k) put(t);
    }
  };
  return { write, get text() { return rows.join("\n"); }, get cursor() { return [r, c]; } };
}

function terminal(cols = 40) {
  const s = screen(cols);
  const ran: Typed[] = [];
  const ed = new LineEditor(s.write, () => ({ text: "$ ", width: 2 }), (t) => (t === "git sta" ? "git status " : t));
  ed.cols = cols;
  ed.fresh();
  return { s, ed, ran, type: (d: string) => ed.type(d, (t) => { ran.push(t); ed.fresh(); }) };
}

describe("terminal « KyaCode Git »", () => {
  it("tape, corrige au milieu, complète et lance", () => {
    const t = terminal();
    t.type("git comit");
    t.type("\x1b[D\x1b[D"); // curseur avant « it »
    t.type("m");
    expect(t.s.text).toBe("$ git commit");
    t.type("\x7f\x7f\x1b[3~");
    expect(t.ed.text).toBe("git cot");
    t.type("\x15\x1b[F\x15");
    t.ed.set("");
    t.type("git sta\t\r");
    expect(t.ran).toEqual([{ line: "git status" }]);
    expect(t.s.text).toBe("$ git status \n$ ");
  });

  it("retrouve les commandes d'avant avec les flèches", () => {
    const t = terminal();
    t.type("un\rdeux\r");
    t.type("\x1b[A\x1b[A");
    expect(t.ed.text).toBe("un");
    t.type("\x1b[B");
    expect(t.ed.text).toBe("deux");
    t.type("\x1b[B");
    expect(t.ed.text).toBe("");
  });

  it("affiche bien une commande plus longue que l'écran, même corrigée au milieu", () => {
    const t = terminal(10);
    t.type("abcdefghijklmnopqrst");
    expect(t.s.text).toBe("$ abcdefgh\nijklmnopqr\nst");
    for (let i = 0; i < 15; i++) t.type("\x1b[D");
    t.type("X");
    expect(t.s.text).toBe("$ abcdeXfg\nhijklmnopq\nrst");
    expect(t.s.cursor).toEqual([0, 8]);
    t.type("\r");
    expect(t.s.text).toBe("$ abcdeXfg\nhijklmnopq\nrst\n$ ");
  });

  it("pose le curseur entre les guillemets d'un commit", () => {
    const t = terminal();
    t.ed.set('git commit -m ""');
    t.type("Ajoute le menu\r");
    expect(t.ran).toEqual([{ line: 'git commit -m "Ajoute le menu"' }]);
  });

  it("ignore les touches inconnues et Ctrl+C abandonne la ligne", () => {
    const t = terminal();
    t.type("ab\x1b[15~\x03");
    expect(t.ed.text).toBe("");
    expect(t.ran).toEqual([]);
  });
});
