import * as vscode from "vscode";
import { getCompletions, type Completion } from "@/lib/completions";
import { findMission as findGitMission } from "@/lib/git/course";
import { diagnose } from "@/lib/diagnostics";
import { NOTE_MAX } from "@/lib/liveNotes";
import { PASTE_LIMIT, pasteStatus, withPaste } from "@/lib/pasteQuota";
import {
  emptyLocal, exerciseFileName, FILE_GLOB, findExercise as findCourse, finishedChapter, idOfFile, insertedPart, isBlockInsert, isGitMission, mergeWithAccount, missionEntry, missionTree, squash, nextExercise, recordPass, runCode,
  treeOf, verdictFor, type FoundExercise, type LocalProgress,
} from "./core";
import { GitSpace } from "./git";
import { Homework } from "./homework";
import { TeacherSpace } from "./teacher";
import { TeacherExercises } from "./teacherExercises";
import { showWelcome } from "./welcome";
import type { FromPanel, Person, ToPanel } from "./protocol";

const STATE_KEY = "kyacode.progress";
const TOKEN_KEY = "kyacode.token";
const TEACHER_KEY = "kyacode.teacher";
const WELCOME_KEY = "kyacode.bienvenue";

let ctx: vscode.ExtensionContext;
let local: LocalProgress;
let root: vscode.Uri;
const output = vscode.window.createOutputChannel("KyaCode");
const diagnostics = vscode.languages.createDiagnosticCollection("kyacode");
const failedThisSession: Record<string, number> = {};
let panel: vscode.WebviewPanel | undefined;
let panelReady = false;
/** Ce que le compte dit de l'apparence de Kya et Mishka, et des sons (pull au moment de la synchro). */
let prefs: { kyaLook?: unknown; mishkaLook?: unknown; soundOn?: boolean } = {};
let panelExercise: string | undefined;
let signedIn = false;
let me: Person | null = null;
let teacher: TeacherSpace | undefined;
let exercises: TeacherExercises | undefined;
let git: GitSpace;
let homework: Homework | undefined;
/** Un exercice du cours, une mission, ou un exercice écrit par le ou la prof. */
const findExercise = (id: string): FoundExercise | null => homework?.find(id) ?? findCourse(id);
/** Le code gardé pour un exercice : avec la progression, ou à part pour un exercice de prof. */
const savedCode = (f: FoundExercise) => (f.custom ? homework?.codeOf(f.exercise.id) : local.code[f.exercise.id]) ?? f.exercise.starter;
function keepCode(f: FoundExercise, text: string) {
  if (f.custom) homework?.save(f.exercise.id, text);
  else local = { ...local, code: { ...local.code, [f.exercise.id]: text } };
}

// ---------- progression locale ----------

function saveLocal() {
  void ctx.globalState.update(STATE_KEY, local);
  tree.refresh();
}

const serverUrl = () =>
  (vscode.workspace.getConfiguration("kyacode").get<string>("serveur") || "https://cami-ze8d.onrender.com").replace(/\/+$/, "");

/** L'exercice dont `doc` est le fichier, ou null (on ne touche jamais aux autres fichiers de l'élève). */
function exerciseOf(doc: vscode.TextDocument | undefined): FoundExercise | null {
  if (!doc || doc.uri.scheme !== "file") return null;
  const fsRoot = root.fsPath.toLowerCase();
  const file = doc.uri.fsPath.toLowerCase();
  if (!file.startsWith(fsRoot)) return null;
  const name = doc.uri.path.split("/").pop() ?? "";
  return findExercise(idOfFile(name));
}

// ---------- arbre du parcours ----------

type Node =
  | { kind: "phase"; id: string; label: string; short: string }
  | { kind: "chapter"; id: string; label: string; unlocked: boolean; done: number; total: number }
  | { kind: "exercise"; id: string; label: string; done: boolean; started: boolean };

class Tree implements vscode.TreeDataProvider<Node> {
  private emitter = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.emitter.event;
  refresh() { this.emitter.fire(); }

  getChildren(node?: Node): Node[] {
    const phases = [...treeOf(local), ...missionTree(local, signedIn)];
    if (!node) return phases.map((p) => ({ kind: "phase", id: p.id, label: p.label, short: p.short }));
    if (node.kind === "phase") {
      return phases.find((p) => p.id === node.id)!.chapters.map((c) => ({
        kind: "chapter", id: c.id, label: c.title, unlocked: c.unlocked, done: c.done, total: c.exercises.length,
      }));
    }
    if (node.kind === "chapter" && node.unlocked) {
      const chapter = phases.flatMap((p) => p.chapters).find((c) => c.id === node.id)!;
      return chapter.exercises.map((e) => ({ kind: "exercise", id: e.id, label: e.title, done: e.done, started: e.started }));
    }
    return [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    if (node.kind === "phase") return Object.assign(new vscode.TreeItem(node.label, C.Collapsed), { id: node.id, description: node.short });
    if (node.kind === "chapter") {
      const item = new vscode.TreeItem(node.label, node.unlocked ? C.Collapsed : C.None);
      item.id = node.id;
      item.description = node.unlocked ? `${node.done}/${node.total}` : "verrouillé";
      item.iconPath = new vscode.ThemeIcon(node.unlocked ? (node.done === node.total ? "pass-filled" : "folder") : "lock");
      if (!node.unlocked) {
        const account = !signedIn && missionTree(local, false).some((p) => p.chapters.some((c) => c.id === node.id));
        item.tooltip = account ? "Cette partie demande un compte KyaCode : clique pour te connecter." : "Termine le chapitre précédent pour ouvrir celui-ci.";
        if (account) {
          item.description = "compte requis";
          item.command = { command: "kyacode.signIn", title: "Se connecter" };
        }
      }
      return item;
    }
    const item = new vscode.TreeItem(node.label, C.None);
    item.id = node.id;
    item.iconPath = node.done
      ? new vscode.ThemeIcon("pass-filled", new vscode.ThemeColor("testing.iconPassed"))
      : new vscode.ThemeIcon(node.started ? "circle-filled" : "circle-outline");
    item.command = { command: "kyacode.openExercise", title: "Ouvrir", arguments: [node.id] };
    return item;
  }
}
const tree = new Tree();

// ---------- ouvrir, exécuter, vérifier ----------

async function openExercise(id: string) {
  const mission = missionEntry(id);
  if (mission) {
    const open = missionTree(local, signedIn).flatMap((p) => p.chapters).find((c) => c.id === mission.chapter.id)!.unlocked;
    if (!open) {
      void vscode.window
        .showInformationMessage(signedIn ? "Termine le chapitre précédent pour ouvrir celui-ci." : "Cette partie demande un compte KyaCode.", ...(signedIn ? [] : ["Se connecter"]))
        .then((choice) => (choice ? signIn() : undefined));
      return;
    }
  }
  if (isGitMission(id)) {
    showPanel(id);
    git.open(id);
    return;
  }
  // Un exercice de prof se lit sur le serveur : l'énoncé peut avoir changé, et un examen peut ne pas avoir commencé.
  const custom = id.startsWith("custom:") ? await homework?.load(id) : "known";
  if (!custom) return;
  const found = findExercise(id);
  if (!found) return;
  const uri = vscode.Uri.joinPath(root, ...exerciseFileName(found).split("/"));
  const write = () => vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(savedCode(found)));
  if (custom === "new") await write();
  else await vscode.workspace.fs.stat(uri).then(undefined, write);
  const doc = await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One });
  showPanel(id);
}

/** Le premier exercice ouvert et pas encore réussi. */
async function resume() {
  const next = [...treeOf(local), ...missionTree(local, signedIn)].flatMap((p) => p.chapters).filter((c) => c.unlocked).flatMap((c) => c.exercises).find((e) => !e.done);
  if (next) await openExercise(next.id);
  else if (!signedIn) void vscode.window.showInformationMessage("Tu as fini les quatre premières parties, bravo ! Connecte-toi pour continuer avec Git, SQL, les sites web, les données et les jeux.", "Se connecter").then((c) => c && signIn());
  else void vscode.window.showInformationMessage("Tu as réussi tous les exercices du parcours. Bravo !");
}

function activeExercise(): { found: FoundExercise; doc: vscode.TextDocument } | null {
  const doc = vscode.window.activeTextEditor?.document;
  const found = exerciseOf(doc);
  if (found && doc) return { found, doc };
  // Bouton du panneau : le fichier n'a plus le focus, on reprend l'exercice affiché.
  const id = panelExercise;
  const f = id ? findExercise(id) : null;
  const d = f && vscode.workspace.textDocuments.find((t) => exerciseOf(t)?.exercise.id === f.exercise.id);
  return f && d ? { found: f, doc: d } : null;
}

const errorLine = (r: { error: { message: string; line: number | null } | null }) =>
  (r.error?.line ? `Ligne ${r.error.line} — ` : "") + (r.error?.message || "Erreur inconnue.");

function showOutput(lines: string[] | null, error: string | null) {
  output.clear();
  if (error) output.appendLine(`⚠ ${error}`);
  else output.appendLine(lines?.length ? lines.join("\n") : "(pas de sortie — ajoute un affichage pour voir un résultat)");
  output.show(true);
}

function run() {
  if (exercises?.run(vscode.window.activeTextEditor?.document)) return;
  const a = activeExercise();
  if (!a) return;
  if (a.found.mission) return check(); // une mission lancée est corrigée aussitôt, comme sur le site
  const res = runCode(a.found, a.doc.getText());
  showOutput(res.success ? res.output : null, res.success ? null : errorLine(res));
  post({ type: "result", kind: res.success ? "run" : "error", output: res.success ? res.output : null, error: res.success ? null : errorLine(res) });
}

function check() {
  if (exercises?.check(vscode.window.activeTextEditor?.document)) return;
  const a = activeExercise();
  if (!a) return;
  const id = a.found.exercise.id;
  const text = a.doc.getText();
  if (a.found.mission) return checkMission(a.found, a.doc);
  if (a.found.custom) return void checkCustom(a.found, text);
  const v = verdictFor(a.found, text);
  showOutput(v.result.success ? v.result.output : null, v.result.success ? null : errorLine(v.result));
  const output = v.result.success ? v.result.output : null;
  if (v.pass) {
    const first = !local.completed[id];
    local = recordPass(local, id, failedThisSession[id] ?? 0, Date.now());
    devoirsStale = true;
    saveLocal();
    schedulePush(0);
    if (!panel) showPanel(id);
    post({ type: "pass", message: v.message, output, next: nextExercise(id, local), chapterDone: first ? finishedChapter(id, local) : null });
  } else {
    failedThisSession[id] = (failedThisSession[id] ?? 0) + 1;
    post({ type: "result", kind: "fail", message: v.message, output, error: v.result.success ? null : errorLine(v.result) });
  }
}

/** Le serveur corrige un exercice de prof ; la réussite est gardée là-bas (devoir, suivi, note). */
async function checkCustom(found: FoundExercise, code: string) {
  if (!panel) showPanel(found.exercise.id);
  const r = await homework!.submit(found.exercise.id, code);
  if (r.ok) post({ type: "pass", message: "Tous les tests de ton prof passent.", output: null, next: null, chapterDone: null });
  else post({ type: "result", kind: "fail", message: r.message, output: null, error: null });
}

/** Le panneau montre le résultat (tableau, page, graphique, jeu) : il rejoue lui-même le code, les moteurs sont purs. */
function checkMission(found: FoundExercise, doc: vscode.TextDocument) {
  const id = found.exercise.id;
  const code = doc.getText().replace(/\r\n/g, "\n");
  const v = verdictFor(found, code);
  if (!panel) showPanel(id);
  else if (id.startsWith("jeux-")) panel.reveal(undefined, false); // les flèches vont au jeu, pas au fichier
  diagnostics.delete(doc.uri);
  if (v.pass) {
    local = { ...local, code: { ...local.code, [id]: code } };
    passMission(id, v.message, code);
    return;
  }
  const error = v.result.error;
  if (error?.line) {
    const line = doc.lineAt(Math.min(error.line, doc.lineCount) - 1);
    diagnostics.set(doc.uri, [Object.assign(new vscode.Diagnostic(line.range, error.message, vscode.DiagnosticSeverity.Error), { source: "KyaCode" })]);
  }
  post({ type: "result", kind: error ? "error" : "fail", message: error ? undefined : v.message, output: null, error: error ? errorLine(v.result) : null, code });
}

/** Mission réussie. La suivante ne s'ouvre pas toute seule : on veut regarder son résultat. */
function passMission(id: string, message: string, code?: string) {
  const first = !local.completed[id];
  local = recordPass(local, id, null, Date.now());
  saveLocal();
  schedulePush(0);
  post({ type: "pass", message, output: null, next: nextExercise(id, local), chapterDone: first ? finishedChapter(id, local) : null, wait: true, code });
}

async function reset() {
  if (panelExercise && isGitMission(panelExercise)) return git.restart();
  const a = activeExercise();
  if (!a) return;
  const ok = await vscode.window.showWarningMessage("Remettre l'énoncé de départ ? Ton code actuel sera remplacé.", { modal: true }, "Remettre");
  if (ok !== "Remettre") return;
  const edit = new vscode.WorkspaceEdit();
  edit.replace(a.doc.uri, new vscode.Range(0, 0, a.doc.lineCount, 0), a.found.exercise.starter);
  resetting = true;
  try {
    await vscode.workspace.applyEdit(edit);
  } finally {
    resetting = false;
  }
}

// ---------- panneau de Kya (webview/main.tsx) ----------

function post(m: ToPanel) {
  if (panel && panelReady) void panel.webview.postMessage(m);
}

function postExercise() {
  const isGit = !!panelExercise && isGitMission(panelExercise);
  const found = panelExercise ? (missionEntry(panelExercise) ?? findExercise(panelExercise)) : null;
  if (!panel || !found) return;
  panel.title = `Kya · ${found.exercise.title}`;
  post({
    type: "exercise",
    signedIn,
    me: signedIn ? me : null,
    sound: prefs.soundOn ?? true,
    kyaLook: prefs.kyaLook,
    mishkaLook: prefs.mishkaLook,
    exercise: {
      id: found.exercise.id,
      title: found.exercise.title,
      chapter: found.chapter.title,
      lang: isGit ? "git" : findExercise(found.exercise.id)!.lang,
      instr: found.exercise.instr,
      hints: found.exercise.hints,
      part: isGit || findExercise(found.exercise.id)!.mission ? found.phase.id : null,
      done: !!local.completed[found.exercise.id] || !!homework?.passed(found.exercise.id),
    },
    code: isGit ? undefined : savedCode(findExercise(found.exercise.id)!),
    lines: isGit ? git.lines(found.exercise.id) : undefined,
  });
}

function panelHtml(webview: vscode.Webview): string {
  const uri = (...p: string[]) => webview.asWebviewUri(vscode.Uri.joinPath(ctx.extensionUri, ...p)).toString();
  const nonce = Array.from({ length: 24 }, () => Math.random().toString(36)[2]).join("");
  const src = webview.cspSource;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${src} data: blob:; style-src ${src} 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src ${src} data: blob:; worker-src blob:; media-src ${src};">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${uri("dist", "site.css")}">
<link rel="stylesheet" href="${uri("dist", "webview.css")}">
</head><body><div id="root"></div>
<script nonce="${nonce}">window.KYA_MEDIA = ${JSON.stringify(uri("media"))};</script>
<script nonce="${nonce}" src="${uri("dist", "webview.js")}"></script>
</body></html>`;
}

function showPanel(id: string) {
  const changed = panelExercise !== id;
  panelExercise = id;
  if (changed) beat(true);
  if (!panel) {
    panel = vscode.window.createWebviewPanel("kyacode.panel", "Kya", { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(ctx.extensionUri, "media"), vscode.Uri.joinPath(ctx.extensionUri, "dist")],
    });
    panel.iconPath = vscode.Uri.joinPath(ctx.extensionUri, "media", "icon.png");
    panelReady = false;
    panel.onDidDispose(() => { panel = undefined; panelReady = false; });
    panel.webview.onDidReceiveMessage((m: FromPanel) => {
      if (m.type === "ready") {
        panelReady = true;
        postExercise();
        for (const n of notes.values()) post({ type: "note", note: { id: n.id, teacher: n.teacher, photo: photos.get(n.teacherId ?? "") ?? null, text: n.text, line: n.line, exercise: findExercise(n.exerciseId)?.exercise.title ?? "" } });
      }
      else if (m.type === "run") run();
      else if (m.type === "check") check();
      else if (m.type === "reset") void reset();
      else if (m.type === "signIn") void signIn();
      else if (m.type === "next") void openExercise(m.id);
      else if (m.type === "gitPick") git.pick(m.text);
      else if (m.type === "gitFile" && git.current) void vscode.window.showTextDocument(git.uri(git.current, m.name), { viewColumn: vscode.ViewColumn.One });
      else if (m.type === "gitPr" && git.current) git.send(`:pr ${m.action} ${m.branch}`, false);
      else if (m.type === "solution" && panelExercise && !local.completed[panelExercise]) {
        local = { ...local, usedSolution: { ...local.usedSolution, [panelExercise]: true } };
        saveLocal();
        schedulePush();
      }
      else if (m.type === "noteShow") void showNoteLine(m.id);
      else if (m.type === "noteSeen") noteSeen(m.id);
      else if (m.type === "noteReply") void replyNote(m.id, m.text).then((error) => error && post({ type: "noteError", id: m.id, error }));
    });
    panel.webview.html = panelHtml(panel.webview);
    return;
  }
  panel.reveal(vscode.ViewColumn.Beside, true);
  if (changed) postExercise();
}

/** Mishka arrive dans le panneau ; sans panneau ouvert, une simple alerte de VS Code. */
function mishkaSays(text: string, stern: boolean, quota?: { left: number; limit: number }) {
  if (panel && panelReady) post({ type: "mishka", text, stern, quota });
  else void (stern ? vscode.window.showWarningMessage(`Mishka : ${text}`) : vscode.window.showInformationMessage(`Mishka : ${text}`));
}

let lastTyping = 0;
function notifyTyping() {
  const now = Date.now();
  if (now - lastTyping < 3000) return;
  lastTyping = now;
  post({ type: "typing" });
}

// ---------- erreurs en direct et suggestions ----------

const pendingDiagnose = new Map<string, NodeJS.Timeout>();

function scheduleDiagnose(doc: vscode.TextDocument, lang: FoundExercise["lang"], prelude?: string) {
  const key = doc.uri.toString();
  clearTimeout(pendingDiagnose.get(key));
  pendingDiagnose.set(key, setTimeout(() => {
    const d = diagnose(doc.getText(), lang, prelude);
    if (!d) return diagnostics.delete(doc.uri);
    const lineNo = Math.min(Math.max((d.line ?? 1) - 1, 0), doc.lineCount - 1);
    const line = doc.lineAt(lineNo);
    const range = new vscode.Range(lineNo, line.firstNonWhitespaceCharacterIndex, lineNo, Math.max(line.text.length, line.firstNonWhitespaceCharacterIndex + 1));
    diagnostics.set(doc.uri, [Object.assign(new vscode.Diagnostic(range, d.message, vscode.DiagnosticSeverity.Error), { source: "KyaCode" })]);
  }, 450));
}

const KIND: Record<Completion["kind"], vscode.CompletionItemKind> = {
  variable: vscode.CompletionItemKind.Variable,
  function: vscode.CompletionItemKind.Function,
  method: vscode.CompletionItemKind.Method,
  keyword: vscode.CompletionItemKind.Keyword,
  snippet: vscode.CompletionItemKind.Snippet,
};

/**
 * Une suggestion du cours en snippet VS Code. Mêmes règles qu'`applyCompletion` (lib/completions.ts), sauf
 * l'indentation de la ligne, que VS Code ajoute lui-même aux lignes suivantes.
 */
/** Les blocs proposés par KyaCode (sans espaces) : les accepter n'est pas « insérer un bloc d'ailleurs ». */
const ownBlocks = new Set<string>();
let resetting = false;

function toSnippet(code: string, to: number, item: Completion): vscode.SnippetString {
  let insert = item.insert;
  if (insert.endsWith("($0)") && code[to] === "(") insert = insert.slice(0, -4) + "$0";
  const text = insert
    .split("\n")
    .map((l, i) => {
      const levels = l.match(/^\t*/)![0].length;
      return (i === 0 ? "" : "    ".repeat(levels)) + l.slice(levels);
    })
    .join("\n");
  ownBlocks.add(squash(text.replace("$0", "")));
  if (ownBlocks.size > 400) ownBlocks.clear();
  const [before, after = ""] = text.split("$0");
  const esc = (s: string) => s.replace(/[\\$}]/g, "\\$&");
  return new vscode.SnippetString(esc(before) + (text.includes("$0") ? "$0" : "") + esc(after));
}

const completionProvider: vscode.CompletionItemProvider = {
  provideCompletionItems(doc, position, _token, context) {
    const lang = exerciseOf(doc)?.lang ?? exercises?.codeOf(doc)?.lang;
    if (!lang) return undefined;
    const code = doc.getText();
    const r = getCompletions(code, doc.offsetAt(position), lang, context.triggerKind === vscode.CompletionTriggerKind.Invoke);
    if (!r) return undefined;
    const range = new vscode.Range(doc.positionAt(r.from), doc.positionAt(r.to));
    return r.items.map((item, i) => {
      const c = new vscode.CompletionItem(item.label, KIND[item.kind]);
      c.detail = item.detail;
      c.range = range;
      c.sortText = String(i).padStart(3, "0");
      c.filterText = code.slice(r.from, r.to) || item.label;
      c.insertText = toSnippet(code, r.to, item);
      return c;
    });
  },
};

// ---------- collages limités (comme sur le site) ----------
// Un collage = texte inséré identique au presse-papiers. Un gros bloc arrivé d'un coup sans presse-papiers
// (suggestion d'un assistant d'intelligence artificielle acceptée avec Tab) compte aussi comme un collage.

// Copie du texte de chaque fichier d'exercice avant la dernière modification : on compare l'avant et
// l'après pour savoir ce qui a été ajouté (frappe, collage, agent qui modifie en plusieurs morceaux ou
// réécrit le fichier), et on remet l'avant tel quel quand un collage est refusé. Avant, seul un
// changement en un morceau était regardé et le retrait passait par « Annuler » dans l'éditeur affiché :
// le code d'un agent d'intelligence artificielle restait (bug signalé le 2026-12-14).
const snapshots = new Map<string, string>();
let restoring = false;

/** Ce qu'il faut faire d'un ajout : rien, le compter, ou le refuser (plus de collage). */
async function judgeInsert(inserted: string, found: FoundExercise, viaDisk: boolean): Promise<"ignore" | "counted" | "refused"> {
  if (!(inserted.includes("\n") || inserted.length > 25)) return "ignore";
  const clip = viaDisk ? "" : await vscode.env.clipboard.readText();
  const pasted = !!clip && clip.replace(/\r\n/g, "\n").trim() === inserted.trim();
  // Écrit sur le disque par un autre programme (agent) : un bloc compte toujours, presse-papiers ou pas.
  const block = !pasted && isBlockInsert(inserted, ownBlocks);
  if (!pasted && !block) return "ignore";
  const what = pasted ? "coller du code" : viaDisk ? "faire écrire du code par un agent d’intelligence artificielle" : "insérer un bloc de code d’un coup (un assistant d’intelligence artificielle ?)";

  const now = Date.now();
  const st = pasteStatus(local.pasteTimes, now);
  if (!st.allowed) {
    const at = new Date(st.nextAt!).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    mishkaSays(`Stop ! Tu as déjà utilisé tes ${PASTE_LIMIT} collages des dernières 24 h, alors j’ai retiré ce code. Prochain collage possible à ${at}. D’ici là, tape-le toi-même : c’est comme ça qu’on apprend.`, true, { left: 0, limit: PASTE_LIMIT });
    return "refused";
  }
  local = { ...local, pasteTimes: withPaste(local.pasteTimes, now), usedPaste: found.custom ? local.usedPaste : { ...local.usedPaste, [found.exercise.id]: true } };
  if (found.custom) homework?.pasted(found.exercise.id);
  saveLocal();
  const left = st.left - 1;
  mishkaSays(
    `Je t’ai vu·e ${what} ! C’est noté dans ton parcours (« Code collé »). ${left ? `Il te reste ${left} collage${left > 1 ? "s" : ""} sur 24 h.` : "C’était ton dernier collage pour 24 h."}`,
    left === 0,
    { left, limit: PASTE_LIMIT },
  );
  return "counted";
}

/** Remet `before` dans le document (ouvert ou non à l'écran), puis l'enregistre. */
async function restoreDocument(doc: vscode.TextDocument, before: string, after: string, inserted: string) {
  const now = doc.getText();
  // Rien n'a bougé depuis : on remet l'avant. Sinon (l'élève a tapé entre-temps), on retire juste l'ajout.
  const text = now === after ? before : now.includes(inserted) ? now.replace(inserted, "") : before;
  const edit = new vscode.WorkspaceEdit();
  edit.replace(doc.uri, new vscode.Range(0, 0, doc.lineCount, 0), text);
  restoring = true;
  try {
    await vscode.workspace.applyEdit(edit);
    await doc.save();
  } finally {
    restoring = false;
  }
  snapshots.set(doc.uri.toString(), doc.getText());
}

async function onDocChange(e: vscode.TextDocumentChangeEvent, found: FoundExercise) {
  const key = e.document.uri.toString();
  const after = e.document.getText();
  const before = snapshots.get(key) ?? savedCode(found);
  snapshots.set(key, after);
  if (resetting || restoring) return;
  if (e.reason === vscode.TextDocumentChangeReason.Undo || e.reason === vscode.TextDocumentChangeReason.Redo) return;
  // Mise en forme (indentation, espaces) : rien de nouveau, même si beaucoup de lignes ont bougé.
  if (squash(before) === squash(after)) return;
  const inserted = insertedPart(before, after);
  if ((await judgeInsert(inserted, found, false)) === "refused") await restoreDocument(e.document, before, after, inserted);
}

/** Fichier d'exercice modifié sur le disque alors qu'il n'est pas ouvert (agent qui écrit directement). */
async function onDiskChange(uri: vscode.Uri) {
  if (restoring || vscode.workspace.textDocuments.some((d) => d.uri.toString() === uri.toString())) return;
  const found = findExercise(idOfFile(uri.path.split("/").pop() ?? ""));
  if (!found) return;
  const after = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
  const before = savedCode(found);
  if (squash(before) === squash(after)) return;
  const inserted = insertedPart(before, after);
  const verdict = await judgeInsert(inserted, found, true);
  if (verdict === "refused") {
    restoring = true;
    try {
      await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(before));
    } finally {
      restoring = false;
    }
    return;
  }
  if (after !== before) {
    keepCode(found, after);
    saveLocal();
    schedulePush();
  }
}

// ---------- présence : le site affiche « En ce moment dans VS Code » ----------

let lastPresence = 0;
/** Signe de vie au serveur, au plus une fois par minute (ou tout de suite si l'exercice change). */
function beat(force = false) {
  if (!signedIn || !vscode.window.state.focused) return;
  const now = Date.now();
  if (!force && now - lastPresence < 60_000) return;
  lastPresence = now;
  void api("/api/app/presence", { method: "POST", body: JSON.stringify({ exerciseId: panelExercise ?? null, fails: panelExercise ? failedThisSession[panelExercise] ?? 0 : 0 }) })
    .then((r) => (r.ok ? (r.json() as Promise<{ notes?: Note[] }>) : null))
    .then((d) => d?.notes?.forEach((n) => void receiveNote(n)))
    .catch(() => undefined);
}

// ---------- commentaires de l'enseignant·e (classe en direct) ----------

type Note = { id: string; exerciseId: string; line: number; text: string; teacher: string; teacherId?: string };
const notes = new Map<string, Note>();
const seenNotes = new Set<string>();
let noteDecoration: vscode.TextEditorDecorationType | undefined;

async function receiveNote(n: Note) {
  if (n.teacherId) await photoOf(n.teacherId); // pour la carte du panneau
  if (notes.has(n.id) || seenNotes.has(n.id)) return;
  const found = findExercise(n.exerciseId);
  if (!found) return;
  notes.set(n.id, n);
  decorateNotes();
  if (panel && panelReady) {
    post({ type: "note", note: { id: n.id, teacher: n.teacher, photo: photos.get(n.teacherId ?? "") ?? null, text: n.text, line: n.line, exercise: found.exercise.title } });
    panel.reveal(vscode.ViewColumn.Beside, true);
  } else {
    void vscode.window
      .showInformationMessage(`💬 ${n.teacher} (« ${found.exercise.title} », ligne ${n.line}) : ${n.text}`, "Voir la ligne", "Répondre", "Compris !")
      .then((choice) => {
        if (choice === "Voir la ligne") void showNoteLine(n.id);
        else if (choice === "Répondre") void askReply(n);
        else if (choice === "Compris !") noteSeen(n.id);
      });
  }
}

/** Surligne, dans chaque exercice ouvert, les lignes commentées (survol = le commentaire). */
function decorateNotes() {
  noteDecoration ??= vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: "rgba(232, 144, 42, 0.18)",
    borderColor: "#E8902A",
    borderStyle: "solid",
    borderWidth: "0 0 0 3px",
    overviewRulerColor: "#E8902A",
    overviewRulerLane: vscode.OverviewRulerLane.Left,
    after: { contentText: "  💬 un mot de ton enseignant·e", color: "#C46F12", fontStyle: "italic" },
  });
  for (const editor of vscode.window.visibleTextEditors) {
    const found = exerciseOf(editor.document);
    const mine = found ? [...notes.values()].filter((n) => n.exerciseId === found.exercise.id) : [];
    editor.setDecorations(
      noteDecoration,
      mine.map((n) => {
        const line = Math.min(Math.max(0, n.line - 1), editor.document.lineCount - 1);
        return { range: editor.document.lineAt(line).range, hoverMessage: new vscode.MarkdownString(`**💬 ${n.teacher}** : ${n.text}`) };
      }),
    );
  }
}

async function showNoteLine(id: string) {
  const n = notes.get(id);
  if (!n) return;
  await openExercise(n.exerciseId);
  const editor = vscode.window.activeTextEditor;
  if (editor) {
    const line = Math.min(Math.max(0, n.line - 1), editor.document.lineCount - 1);
    const pos = new vscode.Position(line, editor.document.lineAt(line).firstNonWhitespaceCharacterIndex);
    editor.selection = new vscode.Selection(pos, pos);
    editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
  }
  decorateNotes();
  post({ type: "note", note: { id: n.id, teacher: n.teacher, photo: photos.get(n.teacherId ?? "") ?? null, text: n.text, line: n.line, exercise: findExercise(n.exerciseId)?.exercise.title ?? "" } });
}

/** « Compris ! » : le surlignage disparaît et l'enseignant·e voit « lu ». */
function noteSeen(id: string, tell = true) {
  notes.delete(id);
  seenNotes.add(id);
  decorateNotes();
  post({ type: "noteDone", id });
  if (tell) void api(`/api/notes/${id}/lu`, { method: "POST" }).catch(() => undefined);
}

/** Envoie la réponse de l'élève (qui vaut « lu »). Renvoie null si elle est partie, sinon ce qui ne va pas. */
async function replyNote(id: string, text: string): Promise<string | null> {
  try {
    const r = await api(`/api/notes/${id}/reponse`, { method: "POST", body: JSON.stringify({ text }) });
    if (!r.ok) return ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "Ta réponse n’est pas partie. Réessaie.";
  } catch {
    return "Pas de connexion : ta réponse n’est pas partie. Réessaie.";
  }
  noteSeen(id, false);
  return null;
}

/** Panneau de Kya fermé : la réponse s'écrit dans la barre du haut, et revient telle quelle si l'envoi échoue. */
async function askReply(n: Note, value = "", problem?: string) {
  const text = await vscode.window.showInputBox({
    title: `Répondre à ${n.teacher}`, prompt: problem ?? n.text, value, ignoreFocusOut: true,
    validateInput: (t) => (t.trim().length > NOTE_MAX ? `${NOTE_MAX} caractères au plus` : null),
  });
  if (!text?.trim()) return;
  const error = await replyNote(n.id, text.trim());
  if (error) await askReply(n, text, error);
}

// ---------- compte et synchronisation ----------

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await ctx.secrets.get(TOKEN_KEY);
  return fetch(serverUrl() + path, {
    ...init,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
}

async function setSignedIn(value: boolean) {
  signedIn = value;
  await vscode.commands.executeCommand("setContext", "kyacode.signedIn", value);
  tree.refresh();
  postExercise();
}

/**
 * Compte prof ou admin : le parcours de l'élève laisse la place à ses élèves, aux exercices à donner et aux devoirs.
 * Gardé sur l'ordinateur pour que VS Code s'ouvre directement sur le bon espace ; le serveur revérifie le rôle partout.
 */
async function setTeacher(on: boolean) {
  void ctx.globalState.update(TEACHER_KEY, on);
  await vscode.commands.executeCommand("setContext", "kyacode.teacher", on);
  await Promise.all([teacher?.setActive(on), exercises?.setActive(on), homework?.setActive(signedIn && !on)]);
}

/** La page « Bienvenue » : à chaque connexion, et une fois pour un compte déjà connecté qui ne l'a jamais vue. */
let justSignedIn = false;
function welcome(force = false) {
  const on = !!ctx.globalState.get<boolean>(TEACHER_KEY);
  const role = on ? "prof" : "eleve";
  if (!force && !justSignedIn && ctx.globalState.get(WELCOME_KEY) === role) return;
  justSignedIn = false;
  void ctx.globalState.update(WELCOME_KEY, role);
  showWelcome(ctx.extensionUri, on, me && me.name !== "Toi" ? me.name : "");
}

async function signIn() {
  const back = `${vscode.env.uriScheme}://kyacode.kyacode/auth`;
  await vscode.env.openExternal(vscode.Uri.parse(`${serverUrl()}/app-connexion?retour=${encodeURIComponent(back)}`));
}

async function finishSignIn(code: string) {
  const res = await fetch(serverUrl() + "/api/app/jeton", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }),
  }).catch(() => null);
  const body = (await res?.json().catch(() => null)) as { token?: string; error?: string } | null;
  if (!res?.ok || !body?.token) {
    void vscode.window.showErrorMessage(`Connexion impossible : ${body?.error ?? "le serveur KyaCode ne répond pas"}.`);
    return;
  }
  await ctx.secrets.store(TOKEN_KEY, body.token);
  await setSignedIn(true);
  justSignedIn = true;
  await sync(true);
}

async function signOut() {
  await ctx.secrets.delete(TOKEN_KEY);
  await setSignedIn(false);
  me = null;
  photos.clear();
  await setTeacher(false);
  homework?.forget();
  void vscode.window.showInformationMessage("Tu es déconnecté·e. Ta progression reste sur cet ordinateur.");
}

/** Photos de profil déjà lues (data:), par compte ; `null` = pas de photo. Relues à chaque session VS Code. */
const photos = new Map<string, string | null>();
async function photoOf(id: string): Promise<string | null> {
  if (!photos.has(id)) {
    try {
      const r = await api(`/api/avatars/${id}?vide=0`);
      if (!r.ok && r.status !== 404) return null; // serveur indisponible : on réessaiera
      photos.set(id, r.ok ? `data:${r.headers.get("content-type")};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}` : null);
    } catch {
      return null;
    }
  }
  return photos.get(id) ?? null;
}

/** Récupère le compte, fusionne, renvoie le résultat. Un jeton refusé déconnecte. */
async function sync(announce = false) {
  if (!signedIn) return;
  try {
    const res = await api("/api/me");
    if (res.status === 401) {
      await signOut();
      void vscode.window.showWarningMessage("Ta connexion KyaCode a expiré : reconnecte-toi pour synchroniser.");
      return;
    }
    if (!res.ok) throw new Error(String(res.status));
    const account = (await res.json()) as { id?: string; progress?: unknown; preferences?: Record<string, unknown> | null; name?: string | null; role?: string };
    // Espace prof ou parcours de l'élève : le rôle vient du serveur, qui le revérifie à chaque appel.
    void setTeacher(account.role === "teacher" || account.role === "admin");
    const p = account.preferences ?? {};
    const name = (typeof p.name === "string" && p.name) || account.name || "Toi";
    const before = me;
    me = { name, photo: account.id ? await photoOf(account.id) : null };
    if (before?.name !== me.name || before.photo !== me.photo) postExercise();
    welcome();
    prefs = { kyaLook: p.kyaLook ?? undefined, mishkaLook: p.mishkaLook ?? undefined, soundOn: typeof p.soundOn === "boolean" ? p.soundOn : undefined };
    local = mergeWithAccount(local, account.progress);
    saveLocal();
    const { completed, completedAt, passAttempts, code, pasteTimes, usedPaste, usedSolution } = local;
    const put = await api("/api/me", { method: "PUT", body: JSON.stringify({ progress: { completed, completedAt, passAttempts, code, pasteTimes, usedPaste, usedSolution } }) });
    if (!put.ok) throw new Error(String(put.status));
    // Le serveur refuse une réussite dont le code ne passe pas le correcteur : on la retire ici aussi.
    const { rejected } = (await put.json()) as { rejected?: string[] };
    if (rejected?.length) {
      const drop = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([k]) => !rejected.includes(k)));
      local = { ...local, completed: drop(local.completed), completedAt: drop(local.completedAt), passAttempts: drop(local.passAttempts) };
      saveLocal();
    }
    if (announce || devoirsStale) void homework?.refresh();
    devoirsStale = false;
    if (announce) void vscode.window.showInformationMessage(`Connecté·e${account.name ? ` : ${account.name}` : ""}. Ta progression est synchronisée avec KyaCode.`);
  } catch {
    if (announce) void vscode.window.showWarningMessage("Synchronisation impossible pour l’instant (pas de réseau ?). Ta progression reste sur cet ordinateur.");
  }
}

/** Une réussite vient d'être notée : « Mes devoirs » est à relire après l'envoi. */
let devoirsStale = false;
let pushTimer: NodeJS.Timeout | undefined;
function schedulePush(delay = 3000) {
  if (!signedIn) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void sync(), delay);
}

// ---------- activation ----------

export async function activate(context: vscode.ExtensionContext) {
  ctx = context;
  local = { ...emptyLocal(), ...context.globalState.get<LocalProgress>(STATE_KEY) };
  // Un vrai fichier sur le disque (`file:`), pas l'adresse interne de VS Code (`vscode-userdata:`) : sinon
  // l'extension ne reconnaît pas ses propres fichiers d'exercice.
  root = vscode.Uri.joinPath(vscode.Uri.file(context.globalStorageUri.fsPath), "exercices");
  const essais = vscode.Uri.joinPath(vscode.Uri.file(context.globalStorageUri.fsPath), "essais");
  await Promise.all([vscode.workspace.fs.createDirectory(root), vscode.workspace.fs.createDirectory(essais)]);

  const updateContext = () => {
    const doc = vscode.window.activeTextEditor?.document;
    const exercise = !!exerciseOf(doc);
    const code = exercises?.codeOf(doc);
    const set = (key: string, value: boolean) => void vscode.commands.executeCommand("setContext", key, value);
    set("kyacode.isExercise", exercise);
    set("kyacode.canRun", exercise || !!code);
    set("kyacode.canCheck", exercise || !!code?.check);
  };

  let saveTimer: NodeJS.Timeout | undefined;
  const heartbeat = setInterval(() => beat(), 60_000);
  // Fichiers d'exercice écrits sur le disque par un autre programme (un agent) alors qu'ils sont fermés.
  const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(root, FILE_GLOB));
  for (const doc of vscode.workspace.textDocuments) if (exerciseOf(doc)) snapshots.set(doc.uri.toString(), doc.getText());
  git = new GitSpace({
    code: (id) => local.code[id],
    save: (id, code) => {
      local = { ...local, code: { ...local.code, [id]: code } };
      saveLocal();
      schedulePush();
    },
    done: (id) => !!local.completed[id],
    passed: (id) => passMission(id, findGitMission(id)!.win),
    show: (id, lines, error) => {
      if (panelExercise === id) post({ type: "git", lines, error });
      beat();
    },
  });
  teacher = new TeacherSpace(api, photoOf, () => me);
  homework = new Homework(api, context.globalState);
  exercises = new TeacherExercises(api, serverUrl, essais, showOutput);
  context.subscriptions.push(
    git,
    teacher,
    exercises,
    homework,
    { dispose: () => clearInterval(heartbeat) },
    vscode.window.onDidChangeWindowState((w) => w.focused && beat()),
    vscode.window.onDidChangeVisibleTextEditors(() => notes.size && decorateNotes()),
    output,
    diagnostics,
    vscode.window.registerTreeDataProvider("kyacode.exercices", tree),
    vscode.commands.registerCommand("kyacode.openExercise", openExercise),
    vscode.commands.registerCommand("kyacode.resume", resume),
    vscode.commands.registerCommand("kyacode.welcome", () => welcome(true)),
    vscode.commands.registerCommand("kyacode.refreshHomework", () => homework?.refresh()),
    vscode.commands.registerCommand("kyacode.run", run),
    vscode.commands.registerCommand("kyacode.check", check),
    vscode.commands.registerCommand("kyacode.reset", reset),
    vscode.commands.registerCommand("kyacode.showPanel", () => {
      const f = exerciseOf(vscode.window.activeTextEditor?.document);
      if (f) showPanel(f.exercise.id);
      else if (git.current) showPanel(git.current);
    }),
    vscode.commands.registerCommand("kyacode.signIn", signIn),
    vscode.commands.registerCommand("kyacode.signOut", signOut),
    vscode.commands.registerCommand("kyacode.sync", () => sync(true)),
    vscode.window.registerUriHandler({
      handleUri(uri) {
        const code = new URLSearchParams(uri.query).get("code");
        if (uri.path === "/auth" && code) void finishSignIn(code);
      },
    }),
    vscode.languages.registerCompletionItemProvider(
      [{ language: "kyacode-pseudo" }, { language: "python", scheme: "file" }, { language: "sql", scheme: "file" }, { language: "html", scheme: "file" }],
      completionProvider, ".", "<",
    ),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      updateContext();
      const f = exerciseOf(editor?.document);
      if (f && panel) showPanel(f.exercise.id);
      // Un fichier de mission Git rouvert (onglet gardé) : le terminal et le panneau suivent.
      const g = git.missionOf(editor?.document.uri);
      if (g && panel && g !== git.current) void openExercise(g);
      else if (g && panel) showPanel(g);
    }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      const found = exerciseOf(e.document);
      const essai = !found && e.document.uri.scheme === "file" && e.contentChanges.length ? exercises?.codeOf(e.document) : null;
      if (essai) scheduleDiagnose(e.document, essai.lang);
      if (!found || !e.contentChanges.length) return;
      scheduleDiagnose(e.document, found.lang, found.prelude);
      void onDocChange(e, found);
      if (found.exercise.id === panelExercise) {
        notifyTyping();
        beat();
      }
      keepCode(found, e.document.getText());
      if (found.lang === "html" && found.exercise.id === panelExercise) post({ type: "live", code: e.document.getText().replace(/\r\n/g, "\n") });
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveLocal, 800);
      schedulePush();
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      diagnostics.delete(doc.uri);
      snapshots.delete(doc.uri.toString());
    }),
    vscode.workspace.onDidOpenTextDocument((doc) => exerciseOf(doc) && snapshots.set(doc.uri.toString(), doc.getText())),
    watcher,
    watcher.onDidChange(onDiskChange),
    watcher.onDidCreate(onDiskChange),
  );

  updateContext();
  await setSignedIn(!!(await context.secrets.get(TOKEN_KEY)));
  if (signedIn && context.globalState.get(TEACHER_KEY)) void setTeacher(true);
  void sync();
  // Lu par les tests d'intégration (test/suite.ts) : la progression locale, en lecture seule.
  const test = context.extensionMode === vscode.ExtensionMode.Test ? { teacher, exercises, homework, git, finishSignIn, signOut } : {};
  return { progress: (): LocalProgress => local, ...test };
}

export function deactivate() {
  clearTimeout(pushTimer);
}
