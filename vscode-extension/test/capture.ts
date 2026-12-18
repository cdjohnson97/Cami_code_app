// Les captures de VS Code montrées sur la page d'accueil du site. Lancé par `captures.mjs`, DANS un VS Code isolé, avec un faux
// serveur : aucun vrai compte, aucun vrai élève.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as vscode from "vscode";
import type { TeacherSpace } from "../src/teacher";
import { findExercise } from "../src/core";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cmd = (name: string, ...args: unknown[]) => Promise.resolve(vscode.commands.executeCommand(name, ...args)).catch(() => {});
const shot = async (name: string) => void (await fetch(`${process.env.KYACODE_SHOT}/${name}`));

async function type(text: string, step = 12) {
  const ed = vscode.window.activeTextEditor!;
  await ed.edit((b) => b.replace(new vscode.Range(0, 0, ed.document.lineCount, 0), ""));
  for (let i = 0; i < text.length; i += step) await ed.edit((b) => b.insert(ed.document.positionAt(ed.document.getText().length), text.slice(i, i + step)));
  const end = ed.document.positionAt(text.length);
  ed.selection = new vscode.Selection(end, end);
}

export async function run() {
  const api = (await vscode.extensions.getExtension("kyacode.kyacode")!.activate()) as { teacher: TeacherSpace; finishSignIn: (c: string) => Promise<void>; signOut: () => Promise<void> };
  const now = Date.now();
  const money = findExercise("p5-2")!;
  const code = money.exercise.solution;
  let role = "student";
  const notes: { id: string; line: number; text: string; createdAt: number; readAt: number | null }[] = [];
  const pupil = (id: string, name: string, state: string, title: string, minutes: number, fails: number, done = false) =>
    ({ id, name, state, seenAt: now, via: "vscode", exerciseId: money.exercise.id, exerciseTitle: title, chapterTitle: "", since: now - minutes * 60_000, fails, done });
  const students = [pupil("e1", "Junior", "stuck", "Le budget courses", 12, 6), pupil("e2", "Merveille", "active", "Le titre bien formaté", 3, 1), pupil("e3", "Clara", "active", "Le prix du menu", 5, 2), pupil("e4", "Rayane", "active", "Découper la liste", 2, 0), pupil("e5", "Dieuson", "active", "Le lexique de voyage", 4, 1, true)];
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const json = (d: unknown, status = 200) => void res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(d));
    const path = decodeURIComponent(req.url!.split("?")[0]);
    if (path === "/api/app/jeton") return json({ token: "essai" });
    if (path === "/api/me") return json(req.method === "PUT" ? { ok: true } : { role, name: role === "student" ? "Merveille" : "Mme Ngoma", progress: { completed: Object.fromEntries(["p1-1", "p1-2", "p2-1", "p2-2", "p3-1", "p3-2", "p4-1", "p4-2", "p5-1"].map((k) => [k, true])) }, preferences: null });
    if (path === "/api/classes") return json({ classes: [{ id: "c1", name: "Terminale D" }] });
    if (path === "/api/classes/c1/live") return json({ now: Date.now(), students });
    if (path.startsWith("/api/classes/c1/live/")) {
      if (req.method === "POST") {
        const n = JSON.parse(body);
        notes.push({ id: "n1", line: n.line, text: n.text, createdAt: Date.now(), readAt: null });
        return json({ id: "n1" }, 201);
      }
      return json({ now: Date.now(), card: students[0], exercise: { ...money.exercise, chapter: "", lang: "python" }, code: code.replace("total + p", "p"), notes });
    }
    if (path === "/api/devoirs") return json({ devoirs: role === "student" ? [{ id: "d1", title: "Pour vendredi", dueDate: "2099-01-08T00:00:00.000Z", startAt: null, endAt: null, exercises: [{ id: money.exercise.id, title: money.exercise.title, chapterTitle: "", custom: false, status: "none" }], passed: 0, total: 1, state: "todo" }] : [{ id: "d1", classId: "c1", title: "Pour vendredi", exercises: [{ id: money.exercise.id, title: money.exercise.title }], dueDate: "2099-01-08T00:00:00.000Z", startAt: null, endAt: null }] });
    if (path === "/api/exercices-profs") return json({ classes: [{ id: "c1", name: "Terminale D" }], exercises: [{ id: "custom:abc", title: "Le prix du taxi", instr: "", lang: "python", starter: "", solution: "", tests: [] }] });
    json({}, 404);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  await vscode.workspace.getConfiguration("kyacode").update("serveur", `http://127.0.0.1:${(server.address() as AddressInfo).port}`, vscode.ConfigurationTarget.Global);

  await cmd("workbench.action.closeAuxiliaryBar");
  await cmd("workbench.view.extension.kyacode");
  await api.finishSignIn("code");
  await wait(1500);
  await cmd("workbench.action.closeAllEditors");

  const open = async (id: string) => {
    await cmd("kyacode.openExercise", id);
    await wait(3500);
    const tab = vscode.window.visibleTextEditors.find((e) => e.document.uri.scheme === "file");
    if (tab) await vscode.window.showTextDocument(tab.document, tab.viewColumn);
    await cmd("workbench.action.closePanel");
    await cmd("notifications.clearAll");
  };
  // 1. l'exercice, et une erreur soulignée pendant la frappe
  await open("p5-2");
  await type(code.replace("prix:", "prix"));
  await wait(2500);
  await shot("exercice");
  // 2. un assistant écrit à la place de l'élève : Mishka arrive
  await type("");
  const ed = vscode.window.activeTextEditor!;
  await vscode.env.clipboard.writeText("rien");
  await ed.edit((b) => b.insert(new vscode.Position(0, 0), code));
  await wait(5500);
  await shot("collage");
  // 3. réussi
  await type(code);
  await wait(7000);
  await cmd("kyacode.check");
  await wait(1700);
  await shot("reussi");
  await wait(6000);
  // 4. le professeur
  await api.signOut();
  role = "teacher";
  await api.finishSignIn("code");
  await wait(1500);
  await cmd("workbench.action.closeAllEditors");
  await cmd("kyacode.openStudent", "c1", "e1");
  await wait(1500);
  const doc = vscode.window.activeTextEditor!.document;
  const thread = { uri: doc.uri, range: new vscode.Range(3, 0, 3, 0), comments: [], dispose() {} } as unknown as vscode.CommentThread;
  await api.teacher.send({ thread, text: "Presque ! Ici, tu remplaces le total au lieu de l’augmenter." });
  await cmd("notifications.clearAll");
  await wait(5000);
  await shot("prof");
  server.close();
}
