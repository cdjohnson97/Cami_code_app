import { describe, expect, it } from "vitest";
import { GIT_CHAPTERS, GIT_MISSIONS, packLines, playMission } from "@/lib/git/course";
import { ancestors, colleague, emptyState, filesOf, replay, run, staged, unstaged, untracked, words, writeLine, type GitState } from "@/lib/git/sim";
import { resumePoint } from "@/lib/resume";
import { chapterNeedsAccount, completedCount, firstUnfinishedChapterId, flatChapters, isChapterUnlocked, totalExerciseCount } from "@/lib/progress";
import { pathFor, routeForTarget, routeFromPath } from "@/lib/routes";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";

const text = (s: GitState, l: string) => run(s, l).out.map((x) => x.text).join("\n");
const repo = (...lines: string[]) => replay(emptyState({ "a.txt": "un\ndeux\ntrois\nquatre\ncinq" }), ["git init", "git add .", 'git commit -m "A"', ...lines]);

describe("les missions du parcours Git", () => {
  it("6 chapitres, des identifiants uniques et sans point", () => {
    expect(GIT_CHAPTERS).toHaveLength(6);
    expect(new Set(GIT_MISSIONS.map((m) => m.id)).size).toBe(GIT_MISSIONS.length);
    for (const m of GIT_MISSIONS) expect(m.id).toMatch(/^git-\d-\d$/);
  });
  for (const m of GIT_MISSIONS) {
    it(`${m.id} ${m.title} : pas réussie au départ, réussie avec la solution`, () => {
      expect(playMission(m, []).done).toBe(false);
      let s = m.start();
      for (const l of m.solution) {
        const r = run(s, l);
        // Seule erreur voulue : le premier git push refusé de « Envoi refusé ».
        if (!(m.id === "git-5-4" && l === "git push")) expect(r.error, `${l} → ${r.out[0]?.text}`).toBe(false);
        s = r.state;
      }
      const end = playMission(m, m.solution);
      expect(end.goals, JSON.stringify(m.goals.map((g) => g.label))).toEqual(m.goals.map(() => true));
      expect(playMission(m, m.solution.slice(0, -1)).done).toBe(false);
    });
  }
  it("le serveur rejoue la mission : réussite gardée avec les bonnes lignes, retirée sinon", () => {
    const m = GIT_MISSIONS[1];
    const p = (code: string) => verifyNewCompletions({ completed: { [m.id]: true }, completedAt: { [m.id]: 5 }, code: { [m.id]: code } }, {});
    expect(p(packLines(m.solution)).rejected).toEqual([]);
    expect(p("git status").rejected).toEqual([m.id]);
    expect(p("git status").progress.completedAt).toEqual({});
  });
});

describe("Git dans le parcours", () => {
  it("demande un compte et ouvre ses chapitres l'un après l'autre", () => {
    expect(GIT_CHAPTERS.every((c) => chapterNeedsAccount(c.id))).toBe(true);
    expect(isChapterUnlocked("git-1", {})).toBe(true);
    expect(isChapterUnlocked("git-2", {})).toBe(false);
    expect(isChapterUnlocked("git-2", Object.fromEntries(GIT_CHAPTERS[0].missions.map((m) => [m.id, true])))).toBe(true);
  });
  it("compte dans la progression générale", () => {
    const git = Object.fromEntries(GIT_MISSIONS.map((m) => [m.id, true]));
    const cours = Object.fromEntries(flatChapters().flatMap((x) => x.chapter.exercises.map((e) => [e.id, true])));
    expect(completedCount(git)).toBe(GIT_MISSIONS.length);
    expect(completedCount({ ...cours, ...git })).toBe(completedCount(cours) + GIT_MISSIONS.length);
    expect(firstUnfinishedChapterId(cours)).toBe("jeux-1"); // le cours fini, il reste les parties à missions
    expect(resumePoint({ completed: cours, code: { "git-1-1": "git init" }, lastPlace: { chapterId: "git-1", exerciseId: null, at: 1 } })).toMatchObject({ chapterId: "git-1", draft: null });
    expect(routeFromPath("/chapitre/git-1")).toBeNull();
  });
  it("a une adresse par chapitre", () => {
    expect(pathFor(routeForTarget("git-2"))).toBe("/git/git-2");
    expect(routeFromPath("/git/git-2")).toEqual({ view: "git", partChapter: "git-2" });
    expect(routeFromPath("/git/nimporte")).toBeNull();
  });
});

describe("le Git simulé", () => {
  it("découpe les guillemets, ceux du téléphone et les apostrophes", () => {
    expect(words('git commit -m "Ajoute l\'accueil"')).toEqual(["git", "commit", "-m", "Ajoute l'accueil"]);
    expect(words("git commit -m “Salut toi”")).toEqual(["git", "commit", "-m", "Salut toi"]);
    expect(words('echo "a">>b.txt')).toEqual(["echo", "a", ">>", "b.txt"]);
    expect(words("git log —oneline")).toEqual(["git", "log", "--oneline"]);
    expect(words('git commit -m "oups')).toBeNull();
  });
  it("suit un fichier du dossier à la préparation puis au commit", () => {
    let s = repo('echo "x" > b.txt');
    expect(untracked(s)).toEqual(["b.txt"]);
    s = run(s, "git add b.txt").state;
    expect(staged(s)).toEqual([{ file: "b.txt", type: "nouveau" }]);
    s = run(s, 'echo "y" > b.txt').state; // rechangé après git add : les deux à la fois
    expect(unstaged(s)).toEqual([{ file: "b.txt", type: "modifié" }]);
    s = run(s, 'git commit -m "B"').state;
    expect(filesOf(s, s.branches.main)["b.txt"]).toBe("x");
    expect(text(s, "git diff")).toContain("- x\n+ y");
  });
  it("refuse avec une explication : message oublié, rien à enregistrer, faute de frappe, git oublié", () => {
    const s = repo();
    expect(text(s, "git commit")).toMatch(/message/);
    expect(text(s, 'git commit -m "B"')).toMatch(/Rien à enregistrer/);
    expect(text(s, "git commit -m Ajoute le menu")).toMatch(/guillemets/);
    expect(text(s, "git comit")).toMatch(/git commit/);
    expect(text(s, "git stauts")).toMatch(/git status/);
    expect(text(s, "status")).toMatch(/Il manque « git »/);
    expect(text(emptyState(), "git status")).toMatch(/git init/);
  });
  it("fusionne deux endroits différents d'un même fichier sans conflit", () => {
    const s = repo("git switch -c b", writeLine("a.txt", "UN\ndeux\ntrois\nquatre\ncinq"), 'git commit -am "b"', "git switch main", writeLine("a.txt", "un\ndeux\ntrois\nquatre\nCINQ"), 'git commit -am "m"', "git merge b");
    expect(s.merging).toBeNull();
    expect(s.work["a.txt"]).toBe("UN\ndeux\ntrois\nquatre\nCINQ");
  });
  it("un conflit bloque le commit tant qu'il n'est pas réglé puis ajouté", () => {
    let s = repo("git switch -c b", writeLine("a.txt", "un\nB\ntrois"), 'git commit -am "b"', "git switch main", writeLine("a.txt", "un\nM\ntrois"), 'git commit -am "m"', "git merge b");
    expect(s.work["a.txt"]).toBe("un\n<<<<<<< HEAD\nM\n=======\nB\n>>>>>>> b\ntrois");
    expect(text(s, "git commit")).toMatch(/conflit/);
    expect(text(replay(s, ["git add ."]), "git commit")).toMatch(/marques/);
    expect(run(s, "git switch b").error).toBe(true);
    s = run(s, writeLine("a.txt", "un\nM et B\ntrois")).state;
    expect(text(s, "git commit")).toMatch(/Il reste un conflit/); // corrigé mais pas ajouté
    s = replay(s, ["git add a.txt", "git commit"]);
    expect(s.commits[s.branches.main!].parents).toHaveLength(2);
  });
  it("change de branche en gardant ou en protégeant le travail en cours", () => {
    const s = repo("git switch -c b", 'echo "b" > a.txt', 'git commit -am "b"', "git switch main");
    expect(run(s, 'echo "perdu" > a.txt').state && run(run(s, 'echo "perdu" > a.txt').state, "git switch b").error).toBe(true);
    const kept = replay(s, ['echo "note" > n.txt', "git switch b"]);
    expect(kept.work).toEqual({ "a.txt": "b", "n.txt": "note" });
    // Une fusion n'efface jamais un fichier que Git ne suit pas.
    const m = replay(s, ['echo "note" > n.txt', "git merge b"]);
    expect(m.work).toEqual({ "a.txt": "b", "n.txt": "note" });
  });
  it("reset : --soft garde tout, sans option garde les fichiers, --hard efface", () => {
    const s = repo('echo "2" > a.txt', 'git commit -am "B"');
    expect(staged(run(s, "git reset --soft HEAD~1").state)).toHaveLength(1);
    expect(unstaged(run(s, "git reset HEAD~1").state)).toHaveLength(1);
    expect(run(s, "git reset --hard HEAD~1").state.work["a.txt"]).toContain("cinq");
    expect(run(s, "git reset --hard HEAD~9").error).toBe(true);
  });
  it("GitHub refuse un envoi en retard, même forcé, et la pull request en conflit", () => {
    let s = colleague(emptyState(), "main", "A", { "a.txt": "1" });
    s = replay(s, ["git clone https://github.com/merveille/guide", "git switch -c b", 'echo "2" > a.txt', 'git commit -am "b"', "git push -u origin b", ":pr ouvrir b"]);
    s = colleague(s, "main", "M", { "a.txt": "3" });
    expect(text(s, ":pr fusionner b")).toMatch(/conflit/);
    s = replay(s, ["git switch main", 'echo "x" > c.txt', "git add .", 'git commit -m "c"']);
    expect(text(s, "git push")).toMatch(/refusé/);
    expect(run(s, "git push --force").error).toBe(true);
    s = replay(s, ["git pull", "git push"]);
    expect(ancestors(s, s.remote!.branches.main).size).toBe(4);
  });
  it("ne plante sur aucune ligne bizarre", () => {
    const odd = ["git", "git merge", "git add __proto__", "git switch constructor", "git checkout toString", "cat __proto__", "echo > ", "git reset HEAD~999", ":ecrire x {", ":pr", ":pr ouvrir", "git push origin nulle", "git log zzz", "git branch -d", "git revert", "git diff nope", ">", "git clone x", 'git commit -m ""'];
    for (const start of [emptyState(), repo(), replay(colleague(emptyState(), "main", "A", { a: "1" }), ["git clone https://github.com/merveille/guide"])])
      for (const l of odd) expect(() => run(start, l)).not.toThrow();
  });
});
