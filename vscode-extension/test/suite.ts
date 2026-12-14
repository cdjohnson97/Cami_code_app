// Test d'intégration lancé DANS VS Code (`npm run test:vscode`) : vraies commandes, vrai éditeur.
import * as assert from "node:assert/strict";
import { appendFileSync } from "node:fs";
import * as vscode from "vscode";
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
}

