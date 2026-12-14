import * as vscode from "vscode";
import { getCompletions, type Completion } from "@/lib/completions";
import { diagnose } from "@/lib/diagnostics";
import { PASTE_LIMIT, pasteStatus, withPaste } from "@/lib/pasteQuota";
import {
  emptyLocal, exerciseFileName, findExercise, mergeWithAccount, recordPass, runCode, treeOf, verdictFor,
  type FoundExercise, type LocalProgress,
} from "./core";
import { renderPanel, type PanelState } from "./panel";

const STATE_KEY = "kyacode.progress";
const TOKEN_KEY = "kyacode.token";

let ctx: vscode.ExtensionContext;
let local: LocalProgress;
let root: vscode.Uri;
const output = vscode.window.createOutputChannel("KyaCode");
const diagnostics = vscode.languages.createDiagnosticCollection("kyacode");
const failedThisSession: Record<string, number> = {};
const panelState: Record<string, PanelState> = {};
let panel: vscode.WebviewPanel | undefined;
let panelExercise: string | undefined;
let signedIn = false;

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
  return findExercise(name.replace(/\.(algo|py)$/, ""));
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
    const phases = treeOf(local);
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
      if (!node.unlocked) item.tooltip = "Termine le chapitre précédent pour ouvrir celui-ci.";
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
  const found = findExercise(id);
  if (!found) return;
  const uri = vscode.Uri.joinPath(root, ...exerciseFileName(found).split("/"));
  try {
    await vscode.workspace.fs.stat(uri);
  } catch {
    const text = local.code[id] ?? found.exercise.starter;
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(text));
  }
  const doc = await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One });
  showPanel(found);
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
  const a = activeExercise();
  if (!a) return;
  const res = runCode(a.found, a.doc.getText());
  showOutput(res.success ? res.output : null, res.success ? null : errorLine(res));
  updatePanel(a.found.exercise.id, { kya: res.success ? "run" : "error", output: res.success ? res.output : null, error: res.success ? null : errorLine(res) });
}

function check() {
  const a = activeExercise();
  if (!a) return;
  const id = a.found.exercise.id;
  const v = verdictFor(a.found, a.doc.getText());
  showOutput(v.result.success ? v.result.output : null, v.result.success ? null : errorLine(v.result));
  if (v.pass) {
    const first = !local.completed[id];
    local = recordPass(local, id, failedThisSession[id] ?? 0, Date.now());
    saveLocal();
    if (first) void vscode.window.showInformationMessage(`Bravo, « ${a.found.exercise.title} » est validé ! 🌟`);
    schedulePush(0);
  } else {
    failedThisSession[id] = (failedThisSession[id] ?? 0) + 1;
  }
  updatePanel(id, {
    kya: v.pass ? "pass" : "fail",
    verdict: { pass: v.pass, message: v.message },
    output: v.result.success ? v.result.output : null,
    error: v.result.success ? null : errorLine(v.result),
  });
}

async function reset() {
  const a = activeExercise();
  if (!a) return;
  const ok = await vscode.window.showWarningMessage("Remettre l'énoncé de départ ? Ton code actuel sera remplacé.", { modal: true }, "Remettre");
  if (ok !== "Remettre") return;
  const edit = new vscode.WorkspaceEdit();
  edit.replace(a.doc.uri, new vscode.Range(0, 0, a.doc.lineCount, 0), a.found.exercise.starter);
  await vscode.workspace.applyEdit(edit);
}

// ---------- panneau de Kya ----------

function showPanel(found: FoundExercise) {
  panelExercise = found.exercise.id;
  if (!panel) {
    panel = vscode.window.createWebviewPanel("kyacode.panel", "Kya", { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(ctx.extensionUri, "media")],
    });
    panel.iconPath = vscode.Uri.joinPath(ctx.extensionUri, "media", "icon.png");
    panel.onDidDispose(() => { panel = undefined; });
    panel.webview.onDidReceiveMessage((m: { type: string }) => {
      if (m.type === "run") run();
      else if (m.type === "check") check();
      else if (m.type === "reset") void reset();
      else if (m.type === "hint" && panelExercise) {
        const s = panelState[panelExercise] ?? { hints: 0 };
        updatePanel(panelExercise, { hints: s.hints + 1, kya: "hint" });
      } else if (m.type === "signIn") void signIn();
    });
  } else panel.reveal(vscode.ViewColumn.Beside, true);
  render();
}

function updatePanel(id: string, patch: Partial<PanelState>) {
  panelState[id] = { ...{ hints: 0 }, ...panelState[id], ...patch };
  if (panelExercise === id) render();
}

function render() {
  if (!panel || !panelExercise) return;
  const found = findExercise(panelExercise);
  if (!found) return;
  panel.title = `Kya · ${found.exercise.title}`;
  const head = panel.webview.asWebviewUri(vscode.Uri.joinPath(ctx.extensionUri, "media", "kya-head.svg"));
  panel.webview.html = renderPanel({
    found,
    state: panelState[found.exercise.id] ?? { hints: 0 },
    done: !!local.completed[found.exercise.id],
    signedIn,
    kyaSrc: head.toString(),
    cspSource: panel.webview.cspSource,
  });
}

// ---------- erreurs en direct et suggestions ----------

const pendingDiagnose = new Map<string, NodeJS.Timeout>();

function scheduleDiagnose(doc: vscode.TextDocument, found: FoundExercise) {
  const key = doc.uri.toString();
  clearTimeout(pendingDiagnose.get(key));
  pendingDiagnose.set(key, setTimeout(() => {
    const d = diagnose(doc.getText(), found.lang);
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
  const [before, after = ""] = text.split("$0");
  const esc = (s: string) => s.replace(/[\\$}]/g, "\\$&");
  return new vscode.SnippetString(esc(before) + (text.includes("$0") ? "$0" : "") + esc(after));
}

const completionProvider: vscode.CompletionItemProvider = {
  provideCompletionItems(doc, position, _token, context) {
    const found = exerciseOf(doc);
    if (!found) return undefined;
    const code = doc.getText();
    const r = getCompletions(code, doc.offsetAt(position), found.lang, context.triggerKind === vscode.CompletionTriggerKind.Invoke);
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

async function onPaste(e: vscode.TextDocumentChangeEvent, found: FoundExercise) {
  if (e.contentChanges.length !== 1) return;
  const inserted = e.contentChanges[0].text;
  if (!(inserted.includes("\n") || inserted.length > 25)) return;
  const clip = await vscode.env.clipboard.readText();
  if (!clip || clip.replace(/\r\n/g, "\n").trim() !== inserted.replace(/\r\n/g, "\n").trim()) return; // pas un collage
  const now = Date.now();
  const st = pasteStatus(local.pasteTimes, now);
  if (!st.allowed) {
    if (vscode.window.activeTextEditor?.document === e.document) await vscode.commands.executeCommand("undo");
    const at = new Date(st.nextAt!).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    void vscode.window.showWarningMessage(`Mishka : stop ! Tu as déjà collé du code ${PASTE_LIMIT} fois en 24 h. Prochain collage possible à ${at}. D’ici là, tape-le toi-même.`);
    return;
  }
  local = { ...local, pasteTimes: withPaste(local.pasteTimes, now), usedPaste: { ...local.usedPaste, [found.exercise.id]: true } };
  saveLocal();
  const left = st.left - 1;
  void vscode.window.showWarningMessage(
    `Mishka : je t’ai vu·e coller du code ! Ce sera noté dans ton parcours (« Code collé »). ${left ? `Il te reste ${left} collage${left > 1 ? "s" : ""} sur 24 h.` : "C’était ton dernier collage pour 24 h."}`,
  );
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
  render();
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
  await sync(true);
}

async function signOut() {
  await ctx.secrets.delete(TOKEN_KEY);
  await setSignedIn(false);
  void vscode.window.showInformationMessage("Tu es déconnecté·e. Ta progression reste sur cet ordinateur.");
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
    const me = (await res.json()) as { progress?: unknown; name?: string | null };
    local = mergeWithAccount(local, me.progress);
    saveLocal();
    const { completed, completedAt, passAttempts, code, pasteTimes, usedPaste } = local;
    const put = await api("/api/me", { method: "PUT", body: JSON.stringify({ progress: { completed, completedAt, passAttempts, code, pasteTimes, usedPaste } }) });
    if (!put.ok) throw new Error(String(put.status));
    if (announce) void vscode.window.showInformationMessage(`Connecté·e${me.name ? ` : ${me.name}` : ""}. Ta progression est synchronisée avec KyaCode.`);
  } catch {
    if (announce) void vscode.window.showWarningMessage("Synchronisation impossible pour l’instant (pas de réseau ?). Ta progression reste sur cet ordinateur.");
  }
}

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
  await vscode.workspace.fs.createDirectory(root);

  const updateContext = () =>
    void vscode.commands.executeCommand("setContext", "kyacode.isExercise", !!exerciseOf(vscode.window.activeTextEditor?.document));

  let saveTimer: NodeJS.Timeout | undefined;
  context.subscriptions.push(
    output,
    diagnostics,
    vscode.window.registerTreeDataProvider("kyacode.exercices", tree),
    vscode.commands.registerCommand("kyacode.openExercise", openExercise),
    vscode.commands.registerCommand("kyacode.run", run),
    vscode.commands.registerCommand("kyacode.check", check),
    vscode.commands.registerCommand("kyacode.reset", reset),
    vscode.commands.registerCommand("kyacode.showPanel", () => {
      const f = exerciseOf(vscode.window.activeTextEditor?.document);
      if (f) showPanel(f);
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
      [{ language: "kyacode-pseudo" }, { language: "python", scheme: "file" }],
      completionProvider, ".",
    ),
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      updateContext();
      const f = exerciseOf(editor?.document);
      if (f && panel) showPanel(f);
    }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      const found = exerciseOf(e.document);
      if (!found || !e.contentChanges.length) return;
      scheduleDiagnose(e.document, found);
      void onPaste(e, found);
      local = { ...local, code: { ...local.code, [found.exercise.id]: e.document.getText() } };
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveLocal, 800);
      schedulePush();
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => diagnostics.delete(doc.uri)),
  );

  updateContext();
  await setSignedIn(!!(await context.secrets.get(TOKEN_KEY)));
  void sync();
  // Lu par les tests d'intégration (test/suite.ts) : la progression locale, en lecture seule.
  return { progress: (): LocalProgress => local };
}

export function deactivate() {
  clearTimeout(pushTimer);
}
