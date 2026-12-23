// Test d'intégration lancé DANS VS Code (`npm run test:vscode`) : vraies commandes, vrai éditeur.
import * as assert from "node:assert/strict";
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as vscode from "vscode";
import { findMission, GIT_CHAPTERS } from "@/lib/git/course";
import { findSqlMission } from "@/lib/sql/course";
import { findHtmlMission } from "@/lib/html/course";
import { findDataMission } from "@/lib/data/course";
import { findGameMission } from "@/lib/jeux/course";
import type { GitSpace } from "../src/git";
import type { Homework } from "../src/homework";
import { describe, type TeacherSpace } from "../src/teacher";
import { dueError, type TeacherExercises } from "../src/teacherExercises";
import { emptyLocal, findExercise, treeOf, type LocalProgress } from "../src/core";

const log = (line: string) => {
  console.log(line);
  if (process.env.KYACODE_TEST_OUT) appendFileSync(process.env.KYACODE_TEST_OUT, line + "\n");
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    log(`  ✓ ${name}`);
  } catch (e) {
    log(`  ✗ ${name}\n    ${(e as Error).message}`);
    throw e;
  }
}

async function setText(editor: vscode.TextEditor, text: string) {
  await editor.edit((b) => b.replace(new vscode.Range(0, 0, editor.document.lineCount, 0), text));
}

/** Comme une frappe : par petits morceaux, pour ne pas compter comme un collage (les 5 du jour sont déjà pris). */
async function typeText(editor: vscode.TextEditor, text: string) {
  await setText(editor, "");
  for (let i = 0; i < text.length; i += 20) await editor.edit((b) => b.insert(editor.document.positionAt(editor.document.getText().length), text.slice(i, i + 20)));
}

export async function run() {
  const ext = vscode.extensions.getExtension("kyacode.kyacode")!;
  const api = (await ext.activate()) as { progress: () => LocalProgress };
  const first = findExercise(treeOf(emptyLocal())[0].chapters[0].exercises[0].id)!;
  const py = findExercise("pcx-3")!;

  await step("ouvre l'exercice avec l'énoncé de départ, en pseudocode", async () => {
    await vscode.commands.executeCommand("kyacode.openExercise", first.exercise.id);
    const ed = vscode.window.activeTextEditor!;
    assert.equal(ed.document.getText(), first.exercise.starter);
    assert.equal(ed.document.languageId, "kyacode-pseudo");
    assert.match(ed.document.fileName, /\.algo$/);
  });

  await step("signale une erreur en direct sur la bonne ligne", async () => {
    const ed = vscode.window.activeTextEditor!;
    await setText(ed, 'x = 1\nAFFICHER("oups)\n');
    await wait(900);
    const d = vscode.languages.getDiagnostics(ed.document.uri);
    assert.equal(d.length, 1, `diagnostics=${JSON.stringify(vscode.languages.getDiagnostics())} code=${JSON.stringify(api.progress().code[first.exercise.id])} uri=${ed.document.uri.toString()}`);
    assert.equal(d[0].range.start.line, 1);
  });

  await step("propose les blocs du cours (SI … ALORS / FINSI)", async () => {
    const ed = vscode.window.activeTextEditor!;
    await setText(ed, "SI");
    const list = await vscode.commands.executeCommand<vscode.CompletionList>(
      "vscode.executeCompletionItemProvider", ed.document.uri, new vscode.Position(0, 2));
    const labels = list.items.map((i) => (typeof i.label === "string" ? i.label : i.label.label));
    assert.ok(labels.some((l) => l.startsWith("SI")), labels.join(", "));
  });

  await step("Vérifier refuse l'énoncé et ne valide rien", async () => {
    const ed = vscode.window.activeTextEditor!;
    await setText(ed, first.exercise.starter);
    await vscode.commands.executeCommand("kyacode.check");
    assert.equal(api.progress().completed[first.exercise.id], undefined);
  });

  await step("Vérifier valide la solution, avec la date", async () => {
    const ed = vscode.window.activeTextEditor!;
    await setText(ed, first.exercise.solution);
    await vscode.commands.executeCommand("kyacode.check");
    assert.equal(api.progress().completed[first.exercise.id], true);
    assert.ok(api.progress().completedAt[first.exercise.id] > 0);
    assert.equal(api.progress().passAttempts[first.exercise.id], 1);
  });

  await step("garde le code tapé pour la prochaine fois", async () => {
    await wait(1000);
    assert.equal(api.progress().code[first.exercise.id], first.exercise.solution);
  });

  await step("ouvre un exercice Python et n'y touche pas aux autres fichiers .py", async () => {
    await vscode.commands.executeCommand("kyacode.openExercise", py.exercise.id);
    const ed = vscode.window.activeTextEditor!;
    assert.equal(ed.document.languageId, "python");
    const other = await vscode.workspace.openTextDocument({ language: "python", content: "x = (\n" });
    await vscode.window.showTextDocument(other);
    await wait(900);
    assert.equal(vscode.languages.getDiagnostics(other.uri).filter((d) => d.source === "KyaCode").length, 0);
  });

  await step("un bloc arrivé d'un coup sans presse-papiers compte comme un collage", async () => {
    await vscode.commands.executeCommand("kyacode.openExercise", py.exercise.id);
    const ed = vscode.window.activeTextEditor!;
    await vscode.env.clipboard.writeText("autre chose");
    const before = api.progress().pasteTimes.length;
    await ed.edit((b) => b.insert(ed.document.positionAt(ed.document.getText().length), "\nfor i in range(10):\n    if i % 2 == 0:\n        print(i)\n"));
    await wait(600);
    assert.equal(api.progress().usedPaste[py.exercise.id], true);
    assert.equal(api.progress().pasteTimes.length, before + 1);
  });

  await step("après 5 collages, le code d'un agent est retiré (plusieurs morceaux, fichier en arrière-plan)", async () => {
    await vscode.commands.executeCommand("kyacode.openExercise", py.exercise.id);
    const doc = vscode.window.activeTextEditor!.document;
    // Épuiser les collages restants.
    for (let i = 0; api.progress().pasteTimes.filter((t) => Date.now() - t < 86_400_000).length < 5 && i < 8; i++) {
      const ed = vscode.window.activeTextEditor!;
      await ed.edit((b) => b.insert(ed.document.positionAt(ed.document.getText().length), `\nfor k${i} in range(3):\n    total_${i} = k${i} * 2 + 1\n`));
      await wait(500);
    }
    const kept = doc.getText();
    // Un autre fichier passe au premier plan : l'agent écrit dans l'exercice en arrière-plan, en deux morceaux.
    const other = await vscode.workspace.openTextDocument({ language: "python", content: "x = 1\n" });
    await vscode.window.showTextDocument(other);
    const edit = new vscode.WorkspaceEdit();
    edit.insert(doc.uri, new vscode.Position(0, 0), "def solution(liste):\n    vus = set()\n");
    edit.insert(doc.uri, doc.positionAt(kept.length), "\n    return [x for x in liste if x in vus or vus.add(x)]\n");
    await vscode.workspace.applyEdit(edit);
    await wait(1200);
    assert.equal(doc.getText(), kept);
  });

  await step("un agent qui écrit un fichier d'exercice fermé, sur le disque : le fichier est remis", async () => {
    await vscode.commands.executeCommand("kyacode.openExercise", first.exercise.id);
    const doc = vscode.window.activeTextEditor!.document;
    const uri = doc.uri;
    const kept = doc.getText();
    await vscode.commands.executeCommand("workbench.action.files.save");
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    await wait(800);
    const agent = kept + "\nprix = 89\nnuits = 4\ntotal = prix * nuits\nAFFICHER(total)\n";
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(agent));
    await wait(2500);
    const now = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
    assert.equal(now.replace(/\r\n/g, "\n"), kept.replace(/\r\n/g, "\n"));
  });

  await step("compte enseignant : élèves en direct, code relu tout seul, mot sur une ligne", async () => {
    const t0 = Date.now();
    let code = first.exercise.starter;
    let role = "teacher";
    const notes: { id: string; line: number; text: string; createdAt: number; readAt: number | null; reply?: { text: string; at: number } }[] = [];
    const posted: unknown[] = [];
    const given: { classId: string; exerciseIds: string[]; title: string; dueDate: string | null }[] = [];
    const own = { id: "custom:abc", title: "Table de sept", instr: "Affiche la table", lang: "python", starter: "# ici", solution: "print(7)", tests: [{ call: "", expected: "7", hidden: false }] };
    const anonymous: string[] = [];
    const prof = "custom:65a1b2c3d4e5f60718293a4b";
    const sent: { code: string; check: boolean }[] = [];
    const card = { id: "e1", name: "Merveille", state: "stuck", seenAt: t0, via: "web", exerciseId: first.exercise.id, exerciseTitle: first.exercise.title, chapterTitle: "", since: t0 - 720_000, fails: 6, done: false };
    const server = createServer(async (req, res) => {
      let body = "";
      for await (const c of req) body += c;
      const json = (d: unknown, status = 200) => void res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(d));
      const path = req.url!.split("?")[0];
      if (path === "/api/app/jeton") return json({ token: "essai" });
      if (req.headers.authorization !== "Bearer essai") anonymous.push(path);
      if (path === "/api/me") return json(req.method === "PUT" ? { ok: true } : { role, progress: null, preferences: null });
      if (path === "/api/classes") return json({ classes: [{ id: "c1", name: "3e A" }, { id: "c2", name: "Autre" }] });
      if (path === "/api/classes/c2/live") return json({ error: "Accès refusé" }, 403);
      if (path === "/api/classes/c1/live") return json({ now: t0, students: [card] });
      if (path === "/api/classes/c1/live/e1") {
        if (req.method === "POST") {
          const n = JSON.parse(body);
          posted.push(n);
          notes.push({ id: "n1", line: n.line, text: n.text, createdAt: t0, readAt: null });
          return json({ id: "n1" }, 201);
        }
        return json({ now: t0, card, exercise: { ...first.exercise, chapter: "", lang: "pseudo" }, code, notes });
      }
      if (role === "student" && path === "/api/devoirs") {
        const passed = sent.some((x) => x.check && x.code.includes("print(7)"));
        return json({ devoirs: [
          { id: "dv1", title: "Pour vendredi", dueDate: "2099-01-08T00:00:00.000Z", startAt: null, endAt: null, exercises: [{ id: prof, title: "Table de sept", chapterTitle: "", custom: true, status: passed ? "passed" : "none" }, { id: first.exercise.id, title: first.exercise.title, chapterTitle: "", custom: false, status: "passed" }], passed: passed ? 2 : 1, total: 2, state: passed ? "done" : "in_progress" },
          { id: "dv2", title: "Examen", dueDate: null, startAt: "2099-01-08T08:00:00.000Z", endAt: "2099-01-08T10:00:00.000Z", exercises: [{ id: prof, title: "Table de sept", chapterTitle: "", custom: true }], passed: 0, total: 1, state: "todo" },
        ] });
      }
      if (path === "/api/eleve/nouveautes") return json({ defi: { title: first.exercise.title, endAt: t0 + 86_400_000, href: `/chapitre/${first.chapter.id}` } });
      if (decodeURIComponent(path) === `/api/exercices-profs/${prof}`) return json({ owner: false, comments: [{ line: 1, text: "Courage <b>!</b>" }], work: { code: "# déjà commencé", passed: false }, exercise: { id: prof, title: "Table de sept", instr: "Affiche `7`.", lang: "python", starter: "# ici", tests: [{ hidden: false, call: "", expected: "7" }, { hidden: true }] } });
      if (decodeURIComponent(path) === `/api/exercices-profs/${prof}/rendu`) {
        const x = JSON.parse(body);
        sent.push(x);
        const ok = x.code.includes("print(7)");
        return json({ ok: true, ...(x.check ? { passed: ok, results: [ok ? { ok } : { ok, expected: "7", got: "" }, { ok, hidden: true }] } : {}) });
      }
      if (path === "/api/exercices-profs") return json({ classes: [{ id: "c1", name: "3e A" }], exercises: [own] });
      if (path === "/api/devoirs" && req.method === "POST") { given.push(JSON.parse(body)); return json({ ok: true }); }
      if (path === "/api/devoirs") return json({ devoirs: given.map((g, i) => ({ id: `d${i}`, classId: g.classId, title: g.title, exercises: g.exerciseIds.map((id) => ({ id, title: g.title })), dueDate: g.dueDate, startAt: null, endAt: null })) });
      if (path === "/api/devoirs/d0/suivi") return json({ students: [{ id: "e1", name: "Merveille", passed: 1, total: 1, cells: [{ status: "passed", late: false }] }] });
      json({}, 404);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const config = vscode.workspace.getConfiguration("kyacode");
    try {
      await config.update("serveur", `http://127.0.0.1:${(server.address() as AddressInfo).port}`, vscode.ConfigurationTarget.Global);
      const { teacher, exercises, finishSignIn, signOut } = api as unknown as { teacher: TeacherSpace; exercises: TeacherExercises; finishSignIn: (c: string) => Promise<void>; signOut: () => Promise<void> };
      await finishSignIn("code");
      await wait(1000);
      const [cls, other] = teacher.children();
      assert.equal((teacher.children(cls)[0] as { card: { name: string } }).card.name, "Merveille");
      assert.match((teacher.children(other)[0] as { label: string }).label, /réservé/);
      assert.match(describe(card as never, t0), /12 min · 6 essais ratés/);

      await vscode.commands.executeCommand("kyacode.openStudent", "c1", "e1");
      const doc = vscode.window.activeTextEditor!.document;
      assert.equal(doc.uri.scheme, "kyacode-eleve");
      assert.equal(doc.languageId, "kyacode-pseudo");
      assert.equal(doc.getText(), first.exercise.starter);
      const lenses = await vscode.commands.executeCommand<vscode.CodeLens[]>("vscode.executeCodeLensProvider", doc.uri);
      assert.match(lenses[0].command!.title, /Merveille/);

      code = "x = 1\nAFFICHER(x)";
      await wait(4000);
      assert.equal(doc.getText(), code);

      const thread = { uri: doc.uri, range: new vscode.Range(1, 0, 1, 0), comments: [], dispose() {} } as unknown as vscode.CommentThread;
      await teacher.send({ thread, text: " Bien vu ! " });
      assert.deepEqual(posted, [{ exerciseId: first.exercise.id, line: 2, text: "Bien vu !" }]);
      assert.deepEqual(anonymous, []);

      // L'élève répond : sa réponse arrive sous le mot, dans le même fil (celui où le prof écrit peut-être).
      const threadsOf = () => (teacher as unknown as { threads: Map<string, { list: vscode.CommentThread[] }> }).threads.get(doc.uri.toString())!.list;
      const wordThread = threadsOf()[0];
      notes[0].reply = { text: "Merci, je corrige", at: t0 };
      await wait(4000);
      assert.equal(threadsOf()[0], wordThread);
      assert.deepEqual(wordThread.comments.map((c) => [c.author.name, c.body]), [["Toi", "Bien vu !"], ["Merveille", "Merci, je corrige"]]);

      // Exercices à donner : les siens en premier, puis tout le cours, sans verrou.
      const roots = exercises.children();
      assert.deepEqual(exercises.children(roots[0]), [{ kind: "exercise", id: own.id, title: own.title }]);
      const lastPhase = exercises.children(roots.at(-1)!);
      assert.ok(exercises.children(lastPhase.at(-1)!).every((n) => n.kind === "exercise"));
      await vscode.commands.executeCommand("kyacode.previewExercise", own.id);
      const preview = await vscode.workspace.openTextDocument(vscode.Uri.from({ scheme: "kyacode-enonce", path: "/x.md", query: own.id }));
      assert.match(preview.getText(), /Affiche la table[\s\S]*print\(7\)/);
      await exercises.send(own.id, [{ id: "c1", label: "3e A" }], "2027-01-08");
      assert.deepEqual(given, [{ classId: "c1", exerciseIds: [own.id], title: own.title, dueDate: "2027-01-08" }]);
      // Essayer : une copie à part, exécutée et corrigée, sans toucher à la progression.
      const tabs = () => vscode.window.tabGroups.all.flatMap((g) => g.tabs).map((t) => t.label);
      assert.ok(tabs().some((l) => l.startsWith("Bienvenue")), tabs().join(", "));
      const before = JSON.stringify((api as { progress: () => LocalProgress }).progress());
      await vscode.commands.executeCommand("kyacode.tryExercise", { kind: "exercise", id: own.id, title: own.title });
      const essai = vscode.window.activeTextEditor!;
      assert.match(essai.document.fileName, /custom-abc\.py$/);
      assert.deepEqual(exercises.codeOf(essai.document), { id: own.id, lang: "python", check: true });
      await setText(essai, "print(7)");
      assert.equal(exercises.run(essai.document), true);
      assert.equal(exercises.check(essai.document), true);
      assert.equal(exercises.codeOf(doc)?.lang, "pseudo"); // le code d'un·e élève : exécutable, pas corrigeable
      assert.equal(exercises.codeOf(doc)?.check, false);
      assert.equal(JSON.stringify((api as { progress: () => LocalProgress }).progress()), before);
      const [devClass] = await exercises.devoirChildren();
      const [devoir] = await exercises.devoirChildren(devClass);
      const [who] = await exercises.devoirChildren(devoir);
      assert.equal((who as { student: { name: string } }).student.name, "Merveille");
      assert.match(dueError("demain")!, /2026-12-24/);
      assert.ok(dueError("2027-02-30"));
      assert.match(dueError("2020-01-01")!, /passée/);
      assert.equal(dueError("2030-01-01"), null);
      assert.deepEqual(anonymous, []);

      await signOut();
      assert.match((teacher.children()[0] as { label: string }).label, /Chargement/);
      role = "student";
      await vscode.commands.executeCommand("kyacode.openExercise", "git-1-1");
      assert.equal(vscode.window.terminals.some((t) => t.name === "KyaCode Git"), false, "Git ouvert sans compte");
      await finishSignIn("code");
      await wait(500);
      assert.match((teacher.children()[0] as { label: string }).label, /Chargement/);
      const { homework } = api as unknown as { homework: Homework };
      await step("Mes devoirs : la liste, puis un exercice de prof écrit, raté, réussi", async () => {
        const [defi, devoir, examen] = homework.getChildren();
        assert.equal(defi.kind, "defi");
        assert.equal(homework.getTreeItem(defi).command?.arguments?.[0], first.exercise.id);
        assert.match(String(homework.getTreeItem(devoir).description), /^1\/2 · Pour le/);
        assert.equal(homework.getTreeItem(homework.getChildren(examen)[0]).command, undefined, "examen ouvert avant l'heure");
        await vscode.commands.executeCommand("kyacode.openExercise", prof);
        const ed = vscode.window.activeTextEditor!;
        assert.match(ed.document.fileName, /custom-65a1b2c3d4e5f60718293a4b\.py$/);
        assert.equal(ed.document.getText(), "# déjà commencé");
        assert.match(homework.find(prof)!.exercise.instr, /<code>7<\/code>[\s\S]*1 test caché[\s\S]*&lt;b&gt;/);
        await vscode.commands.executeCommand("kyacode.check");
        await wait(300);
        assert.equal(homework.passed(prof), false);
        await setText(ed, "print(7)");
        await vscode.commands.executeCommand("kyacode.check");
        await wait(500);
        assert.equal(homework.passed(prof), true);
        assert.deepEqual(sent.map((x) => x.check), [true, true]);
        const after = homework.getChildren().find((n) => n.kind === "devoir" && n.devoir.id === "dv1")!;
        assert.match(String(homework.getTreeItem(after).description), /^2\/2/);
        const { code, completed } = (api as { progress: () => LocalProgress }).progress();
        assert.equal(prof in code || prof in completed, false, "un exercice de prof ne va pas dans la progression du cours");
      });
      await missions(api as never);
      await signOut();
    } finally {
      await config.update("serveur", undefined, vscode.ConfigurationTarget.Global);
      server.close();
    }
  });
}

/** Connecté·e en élève : une mission SQL dans l'éditeur, des missions Git dans le terminal et les fichiers. */
async function missions(api: { progress: () => LocalProgress; git: GitSpace }) {
  await step("SQL : erreur soulignée, puis mission réussie depuis l'éditeur", async () => {
    await vscode.commands.executeCommand("kyacode.openExercise", "sql-1-1");
    const ed = vscode.window.activeTextEditor!;
    assert.equal(ed.document.languageId, "sql");
    await setText(ed, "SELECT nom\nFROM produit;");
    await vscode.commands.executeCommand("kyacode.run");
    const d = vscode.languages.getDiagnostics(ed.document.uri).filter((x) => x.source === "KyaCode");
    assert.equal(d.length, 1);
    assert.equal(d[0].range.start.line, 1);
    const list = await vscode.commands.executeCommand<vscode.CompletionList>("vscode.executeCompletionItemProvider", ed.document.uri, new vscode.Position(1, 8));
    assert.ok(list.items.some((i) => (typeof i.label === "string" ? i.label : i.label.label) === "produits"));
    await setText(ed, findSqlMission("sql-1-1")!.solution);
    await vscode.commands.executeCommand("kyacode.run");
    assert.equal(api.progress().completed["sql-1-1"], true);
    assert.equal(vscode.languages.getDiagnostics(ed.document.uri).filter((x) => x.source === "KyaCode").length, 0);
  });

  await step("Sites web, Données, Jeux : un fichier, des suggestions, une erreur, puis la mission réussie", async () => {
    const cases: [string, string, string, string, string][] = [
      ["html-1-1", "html", findHtmlMission("html-1-1")!.solution, "<h1>Oups", "<h"],
      ["data-1-1", "python", findDataMission("data-1-1")!.solution, 'print("oups)', "plt."],
      ["jeux-1-1", "python", findGameMission("jeux-1-1")!.solution, "def debut(jeu):\n    jeu.ajouter(", "def debut(jeu):\n    jeu."],
    ];
    for (const [id, lang, solution, broken, typed] of cases) {
      await vscode.commands.executeCommand("kyacode.openExercise", id);
      const ed = vscode.window.activeTextEditor!;
      assert.equal(ed.document.languageId, lang, id);
      await setText(ed, typed);
      const list = await vscode.commands.executeCommand<vscode.CompletionList>("vscode.executeCompletionItemProvider", ed.document.uri, ed.document.positionAt(typed.length));
      assert.ok(list.items.length > 0, `${id} : aucune suggestion`);
      await setText(ed, broken);
      await vscode.commands.executeCommand("kyacode.run");
      assert.equal(vscode.languages.getDiagnostics(ed.document.uri).filter((x) => x.source === "KyaCode").length, 1, `${id} : erreur pas soulignée`);
      assert.ok(!api.progress().completed[id]);
      await vscode.window.showTextDocument(ed.document, vscode.ViewColumn.One);
      await typeText(vscode.window.activeTextEditor!, solution);
      await vscode.commands.executeCommand("kyacode.run");
      assert.equal(api.progress().completed[id], true, `${id} pas réussie`);
      await wait(700);
      assert.equal(vscode.languages.getDiagnostics(ed.document.uri).filter((x) => x.source === "KyaCode").length, 0, `${id} : fausse erreur`);
    }
  });

  await step("Git : le terminal s'ouvre et toutes les missions se font en tapant ou en enregistrant les fichiers", async () => {
    const { git } = api;
    for (const chapter of GIT_CHAPTERS)
      for (const m of chapter.missions) {
        await vscode.commands.executeCommand("kyacode.openExercise", m.id);
        assert.equal(git.current, m.id);
        assert.ok(vscode.window.terminals.some((t) => t.name === "KyaCode Git"));
        for (const line of findMission(m.id)!.solution) {
          const edit = /^:ecrire (\S+) (.*)$/.exec(line);
          if (edit) {
            const doc = await vscode.workspace.openTextDocument(git.uri(m.id, edit[1]));
            await setText(await vscode.window.showTextDocument(doc), JSON.parse(edit[2]) + "\n");
            assert.equal(await doc.save(), true, `${m.id} : ${edit[1]} pas enregistré`);
          } else if (line.startsWith(":")) git.send(line, false);
          else git.type(line + "\r");
        }
        assert.equal(api.progress().completed[m.id], true, `${m.id} pas réussie : ${JSON.stringify(git.lines(m.id))}`);
      }
  });

  await step("Git : un onglet ouvert suit le changement de branche", async () => {
    const { git } = api;
    await vscode.commands.executeCommand("workbench.action.closeAllEditors");
    const m = GIT_CHAPTERS[0].missions[0].id;
    await vscode.commands.executeCommand("kyacode.openExercise", m);
    git.restart();
    for (const l of ["git init", "echo un > essai.txt", "git add .", 'git commit -m "un"', "git switch -c autre", "echo deux > essai.txt", 'git commit -am "deux"']) git.type(l + "\r");
    const doc = await vscode.workspace.openTextDocument(git.uri(m, "essai.txt"));
    await vscode.window.showTextDocument(doc);
    assert.equal(doc.getText(), "deux");
    git.type("git switch main\r");
    await wait(800);
    assert.equal(doc.getText(), "un");
    assert.equal(api.progress().completed[m], true);
  });
}
