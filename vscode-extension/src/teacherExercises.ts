import * as vscode from "vscode";
import { gradeCustom, runCustom, type CustomTest } from "@/lib/customExercise";
import { emptyLocal, findExercise, treeOf, verdictFor, type Lang } from "./core";
import { LIVE_SCHEME } from "./teacher";

// Côté prof, à la place du parcours de l'élève : « Exercices à donner » (les siens et ceux du cours, tous ouverts, avec
// la solution) et « Devoirs donnés » (qui a réussi). Mêmes routes que le site : un exercice donné = un devoir par classe.

const PREVIEW_SCHEME = "kyacode-enonce";

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type Cls = { id: string; name: string };
type Custom = { id: string; title: string; instr: string; lang: string; starter: string; solution: string; tests: CustomTest[] };
type Devoir = { id: string; classId: string; title: string; exercises: { id: string; title: string }[]; dueDate: string | null; startAt: string | null; endAt: string | null };
type Student = { id: string; name: string; passed: number; total: number; cells: { exerciseId?: string; status: string; late?: boolean }[] };

export type ExNode =
  | { kind: "mine" } | { kind: "phase"; id: string; label: string; short: string } | { kind: "chapter"; id: string; label: string }
  | { kind: "exercise"; id: string; title: string } | { kind: "text"; label: string };
type DevNode =
  | { kind: "class"; cls: Cls } | { kind: "devoir"; cls: Cls; devoir: Devoir }
  | { kind: "student"; cls: Cls; devoir: Devoir; student: Student } | { kind: "text"; label: string };

const htmlToText = (html: string) =>
  html.replace(/<pre[^>]*>(?:<code[^>]*>)?([\s\S]*?)(?:<\/code>)?<\/pre>/g, "\n```\n$1\n```\n").replace(/<\/?code[^>]*>/g, "`")
    .replace(/<(br|\/p|\/li)[^>]*>/g, "\n").replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
const fence = (code: string) => "```python\n" + code + "\n```";
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return day(d); };

/** Une date « 2026-12-24 » qui existe et n'est pas passée, ou le message à afficher. */
export function dueError(text: string, today = day(new Date())): string | null {
  const t = text.trim();
  const d = new Date(`${t}T12:00:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(d.getTime()) || day(d) !== t) return "Écris la date comme ceci : 2026-12-24 (année-mois-jour).";
  return t < today ? "Cette date est déjà passée." : null;
}

export class TeacherExercises implements vscode.Disposable {
  private on = false;
  private loadedAt = 0;
  private previews = new Map<string, vscode.Uri>(); // fiches déjà ouvertes : relues quand un exercice est donné
  private loading: Promise<void> | null = null;
  private classes: Cls[] | null = null;
  private mine: Custom[] = [];
  private devoirs: Devoir[] = [];
  private exChanged = new vscode.EventEmitter<void>();
  private devChanged = new vscode.EventEmitter<void>();
  private previewChanged = new vscode.EventEmitter<vscode.Uri>();
  private exView: vscode.TreeView<ExNode>;
  private devView: vscode.TreeView<DevNode>;
  private subs: vscode.Disposable[];

  constructor(private api: Api, private serverUrl: () => string, private dir: vscode.Uri, private show: (lines: string[] | null, error: string | null) => void) {
    this.exView = vscode.window.createTreeView<ExNode>("kyacode.donner", { treeDataProvider: { onDidChangeTreeData: this.exChanged.event, getChildren: (n) => this.children(n), getTreeItem: (n) => this.item(n) } });
    this.devView = vscode.window.createTreeView<DevNode>("kyacode.devoirs", { treeDataProvider: { onDidChangeTreeData: this.devChanged.event, getChildren: (n) => this.devoirChildren(n), getTreeItem: (n) => this.devoirItem(n) } });
    const shown = (e: { visible: boolean }) => { if (e.visible && Date.now() - this.loadedAt > 60_000) void this.load(); };
    this.subs = [
      this.exView, this.devView, this.exChanged, this.devChanged, this.previewChanged,
      this.exView.onDidChangeVisibility(shown), this.devView.onDidChangeVisibility(shown),
      vscode.workspace.registerTextDocumentContentProvider(PREVIEW_SCHEME, { onDidChange: this.previewChanged.event, provideTextDocumentContent: (uri) => this.preview(uri.query) }),
      vscode.commands.registerCommand("kyacode.previewExercise", (n: ExNode | string) => this.open(typeof n === "string" ? n : n.kind === "exercise" ? n.id : "")),
      vscode.commands.registerCommand("kyacode.giveExercise", (n?: ExNode) => this.give(n?.kind === "exercise" ? n.id : undefined)),
      vscode.commands.registerCommand("kyacode.tryExercise", (n?: ExNode) => n?.kind === "exercise" && this.tryIt(n.id)),
      vscode.commands.registerCommand("kyacode.newDraft", () => this.draft()),
      vscode.commands.registerCommand("kyacode.refreshExercises", () => this.load()),
      vscode.commands.registerCommand("kyacode.writeExercise", () => vscode.env.openExternal(vscode.Uri.parse(`${this.serverUrl()}/enseignant/exercices`))),
    ];
  }

  async setActive(on: boolean) {
    if (this.on === on) return;
    this.on = on;
    if (on) return this.load();
    this.classes = null;
    this.mine = [];
    this.devoirs = [];
    this.loadedAt = 0;
    this.refresh();
  }

  private refresh() {
    this.exChanged.fire();
    this.devChanged.fire();
    for (const uri of this.previews.values()) this.previewChanged.fire(uri);
  }

  load(): Promise<void> {
    if (!this.on) return Promise.resolve();
    return (this.loading ??= this.read().finally(() => { this.loading = null; this.refresh(); }));
  }

  private async read() {
    try {
      const get = async <T,>(path: string): Promise<T> => {
        const r = await this.api(path);
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as T;
      };
      const { classes, exercises } = await get<{ classes: Cls[]; exercises: Custom[] }>("/api/exercices-profs");
      const lists = await Promise.all(classes.map((c) => get<{ devoirs: Devoir[] }>(`/api/devoirs?classId=${c.id}`)));
      if (!this.on) return;
      this.classes = classes;
      this.mine = exercises;
      this.devoirs = lists.flatMap((l) => l.devoirs);
      this.loadedAt = Date.now();
      this.exView.message = this.devView.message = undefined;
    } catch {
      if (this.on) this.exView.message = this.devView.message = "Le serveur KyaCode ne répond pas. Clique sur ↻ pour réessayer.";
    }
  }

  // ---------- exercices à donner ----------

  children(node?: ExNode): ExNode[] {
    const phases = treeOf(emptyLocal());
    if (!node) return [{ kind: "mine" }, ...phases.map((p): ExNode => ({ kind: "phase", id: p.id, label: p.label, short: p.short }))];
    if (node.kind === "mine") {
      if (!this.classes) return [{ kind: "text", label: "Chargement…" }];
      return this.mine.length ? this.mine.map((e) => ({ kind: "exercise", id: e.id, title: e.title })) : [{ kind: "text", label: "Aucun pour l’instant : clique sur le crayon pour en écrire un" }];
    }
    if (node.kind === "phase") return phases.find((p) => p.id === node.id)!.chapters.map((c) => ({ kind: "chapter", id: c.id, label: c.title }));
    if (node.kind === "chapter") return phases.flatMap((p) => p.chapters).find((c) => c.id === node.id)!.exercises.map((e) => ({ kind: "exercise", id: e.id, title: e.title }));
    return [];
  }

  /** Les classes qui ont déjà cet exercice dans un devoir. */
  private givenTo(id: string): Cls[] {
    return (this.classes ?? []).filter((c) => this.devoirs.some((d) => d.classId === c.id && d.exercises.some((e) => e.id === id)));
  }

  private item(node: ExNode): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    if (node.kind === "text") return new vscode.TreeItem(node.label, C.None);
    if (node.kind === "mine") return Object.assign(new vscode.TreeItem("Mes exercices", C.Expanded), { id: "mine", iconPath: new vscode.ThemeIcon("edit"), description: this.mine.length ? String(this.mine.length) : "" });
    if (node.kind !== "exercise") return Object.assign(new vscode.TreeItem(node.label, C.Collapsed), { id: `donner:${node.id}`, iconPath: new vscode.ThemeIcon(node.kind === "phase" ? "book" : "folder"), description: node.kind === "phase" ? node.short : "" });
    const item = new vscode.TreeItem(node.title, C.None);
    const given = this.givenTo(node.id);
    item.id = `donner:${node.id}`;
    item.contextValue = "exerciceADonner";
    item.iconPath = given.length ? new vscode.ThemeIcon("check", new vscode.ThemeColor("testing.iconPassed")) : new vscode.ThemeIcon("file-code");
    item.description = given.length ? `donné à ${given.map((c) => c.name).join(", ")}` : "";
    item.tooltip = "Clique pour voir l’énoncé et la solution. ▶ l’essaie. L’avion en papier le donne à une classe.";
    item.command = { command: "kyacode.previewExercise", title: "Voir l’énoncé et la solution", arguments: [node.id] };
    return item;
  }

  /** Titre, énoncé, code de départ et solution, pour les deux sortes d'exercices. */
  private preview(id: string): string {
    const own = this.mine.find((e) => e.id === id);
    const found = own ? null : findExercise(id);
    if (!own && !found) return "Cet exercice n’est plus disponible.";
    const e = own ?? { title: found!.exercise.title, instr: htmlToText(found!.exercise.instr), starter: found!.exercise.starter, solution: found!.exercise.solution, tests: [] };
    const given = this.givenTo(id);
    return [
      `# ${e.title}`,
      own ? "*Ton exercice*" : `*${found!.phase.label}, ${found!.chapter.title}*`,
      given.length ? `Déjà donné à ${given.map((c) => c.name).join(", ")}.` : "Pas encore donné.",
      "## Énoncé", e.instr,
      "## Code de départ", fence(e.starter),
      "## Solution (l’élève ne la reçoit pas avec le devoir)", fence(e.solution),
      ...(e.tests.length ? ["## Tests", ...e.tests.map((t, i) => `${i + 1}. ${t.hidden ? "Caché à l’élève" : "Visible"}\n\n${t.call ? `${fence(t.call)}\n\n` : ""}Résultat attendu :\n\n${fence(t.expected)}`)] : []),
    ].join("\n\n");
  }

  private async open(id: string) {
    const title = this.titleOf(id);
    if (!title) return;
    const uri = vscode.Uri.from({ scheme: PREVIEW_SCHEME, path: `/${title.replace(/[\\/:*?"<>|#%]/g, " ").trim()}.md`, query: id });
    this.previews.set(id, uri);
    this.previewChanged.fire(uri);
    await vscode.commands.executeCommand("markdown.showPreview", uri);
  }

  private titleOf = (id: string) => this.mine.find((e) => e.id === id)?.title ?? findExercise(id)?.exercise.title ?? "";

  // ---------- essayer ----------
  // Une copie à part (dossier « essais ») : ni progression d'élève, ni limite de collages, rien n'est envoyé.

  private async openFile(name: string, text: string) {
    const uri = vscode.Uri.joinPath(this.dir, name);
    try {
      await vscode.workspace.fs.stat(uri);
    } catch {
      await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(text));
    }
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri), { viewColumn: vscode.ViewColumn.One, preview: false });
  }

  private async tryIt(id: string) {
    const own = this.mine.find((e) => e.id === id);
    const found = own ? null : findExercise(id);
    const lang = own?.lang ?? found?.lang;
    if (lang) await this.openFile(`${id.replace(":", "-")}.${lang === "python" ? "py" : "algo"}`, own?.starter ?? found!.exercise.starter);
  }

  private async draft() {
    const pick = await vscode.window.showQuickPick([{ label: "Python", file: "brouillon.py", text: 'print("Mbote !")\n' }, { label: "Pseudocode", file: "brouillon.algo", text: 'AFFICHER("Mbote !")\n' }], { title: "Un brouillon pour essayer du code" });
    if (pick) await this.openFile(pick.file, pick.text);
  }

  /** Le langage d'un essai du ou de la prof, ou du code d'un·e élève ouvert en lecture seule ; `check` : il a un correcteur. */
  codeOf(doc: vscode.TextDocument | undefined): { id: string; lang: Exclude<Lang, "sql" | "html">; check: boolean } | null {
    if (!doc) return null;
    const essai = doc.uri.scheme === "file" && doc.uri.fsPath.toLowerCase().startsWith(this.dir.fsPath.toLowerCase());
    const m = /([^/]+)\.(py|algo)$/.exec(doc.uri.path);
    if (!m || !(essai || doc.uri.scheme === LIVE_SCHEME)) return null;
    return { id: m[1].replace(/^custom-/, "custom:"), lang: m[2] === "py" ? "python" : "pseudo", check: essai && m[1] !== "brouillon" };
  }

  /** Exécute le fichier affiché si c'est un essai ou le code d'un·e élève (sinon `false` : c'est un exercice d'élève). */
  run(doc: vscode.TextDocument | undefined): boolean {
    const c = this.codeOf(doc);
    if (!c) return false;
    const r = runCustom(c.lang, doc!.getText());
    this.show(r.error ? null : r.output ? r.output.split("\n") : [], r.error && `${r.output ? `${r.output}\n` : ""}${r.error}`);
    return true;
  }

  check(doc: vscode.TextDocument | undefined): boolean {
    const c = this.codeOf(doc);
    if (!c) return false;
    this.run(doc);
    if (!c.check) return true;
    const found = findExercise(c.id);
    const own = this.mine.find((e) => e.id === c.id);
    if (!found && !own) void vscode.window.showWarningMessage("Cet exercice n’est plus disponible : impossible de le corriger.");
    else {
      const v = found ? verdictFor(found, doc!.getText()) : null;
      const results = own ? gradeCustom({ lang: c.lang, tests: own.tests }, doc!.getText()).results : [];
      const pass = v ? v.pass : results.every((r) => r.ok);
      const text = v ? v.message : `${results.filter((r) => r.ok).length} test${results.length > 1 ? "s" : ""} réussi${results.length > 1 ? "s" : ""} sur ${results.length}.`;
      void (pass ? vscode.window.showInformationMessage(`✓ Réussi. ${text}`) : vscode.window.showWarningMessage(`Pas encore. ${text}`));
    }
    return true;
  }

  // ---------- donner ----------

  private async give(id?: string) {
    if (!this.classes) await this.load();
    if (!this.classes) return void vscode.window.showErrorMessage("Le serveur KyaCode ne répond pas : réessaie dans un instant.");
    if (!this.classes.length) return void vscode.window.showInformationMessage("Tu n’as pas encore de classe. C’est l’administrateur·rice de KyaCode qui crée les classes et te les confie.");
    if (!id) {
      const all = [
        ...this.mine.map((e) => ({ label: e.title, description: "Ton exercice", id: e.id })),
        ...treeOf(emptyLocal()).flatMap((p) => p.chapters.flatMap((c) => c.exercises.map((e) => ({ label: e.title, description: c.title, id: e.id })))),
      ];
      id = (await vscode.window.showQuickPick(all, { title: "Quel exercice veux-tu donner ?", placeHolder: "Cherche par titre ou par chapitre", matchOnDescription: true }))?.id;
      if (!id) return;
    }
    const title = this.titleOf(id);
    const had = this.givenTo(id);
    const free = this.classes.filter((c) => !had.includes(c));
    if (!free.length) return void vscode.window.showInformationMessage(`Toutes tes classes ont déjà « ${title} ».`);
    const picked = await vscode.window.showQuickPick(free.map((c) => ({ label: c.name, id: c.id, picked: free.length === 1 })), { title: `Donner « ${title} » à quelle classe ?`, placeHolder: "Coche une ou plusieurs classes, puis OK", canPickMany: true });
    if (!picked?.length) return;
    const when = await vscode.window.showQuickPick(
      [{ label: "Sans date limite", due: null }, { label: "Demain", description: inDays(1), due: inDays(1) }, { label: "Dans 3 jours", description: inDays(3), due: inDays(3) }, { label: "Dans une semaine", description: inDays(7), due: inDays(7) }, { label: "Choisir une date…", due: "" }],
      { title: `« ${title} » : à rendre pour quand ?`, placeHolder: "Ton choix l’envoie tout de suite aux élèves" },
    );
    if (!when) return;
    let due: string | null = when.due;
    if (due === "") {
      const typed = await vscode.window.showInputBox({ title: "À rendre pour quel jour ?", value: inDays(7), prompt: "Année-mois-jour", validateInput: (v) => dueError(v) });
      if (typed === undefined) return;
      due = typed.trim();
    }
    await this.send(id, picked, due);
  }

  /** Un devoir d'un seul exercice par classe ; dit exactement quelles classes l'ont reçu. */
  async send(id: string, classes: { id: string; label: string }[], dueDate: string | null) {
    const title = this.titleOf(id);
    const ok: string[] = [];
    const failed: string[] = [];
    for (const c of classes) {
      const r = await this.api("/api/devoirs", { method: "POST", body: JSON.stringify({ classId: c.id, exerciseIds: [id], title: title.slice(0, 100), dueDate }) }).catch(() => null);
      (r?.ok ? ok : failed).push(c.label);
    }
    if (ok.length) void vscode.window.showInformationMessage(`« ${title} » est donné à ${ok.join(", ")}. Tes élèves le voient dans leurs devoirs.`);
    if (failed.length) void vscode.window.showErrorMessage(`« ${title} » n’a pas pu être donné à ${failed.join(", ")}. Réessaie dans un instant.`);
    await this.load();
  }

  // ---------- devoirs donnés ----------

  async devoirChildren(node?: DevNode): Promise<DevNode[]> {
    if (!node) {
      if (!this.classes) return [{ kind: "text", label: "Chargement…" }];
      return this.classes.length ? this.classes.map((cls) => ({ kind: "class", cls })) : [{ kind: "text", label: "Tu n’as pas encore de classe" }];
    }
    if (node.kind === "class") {
      const list = this.devoirs.filter((d) => d.classId === node.cls.id);
      return list.length ? list.map((devoir) => ({ kind: "devoir", cls: node.cls, devoir })) : [{ kind: "text", label: "Aucun devoir donné à cette classe" }];
    }
    if (node.kind !== "devoir") return [];
    const r = await this.api(`/api/devoirs/${node.devoir.id}/suivi`).catch(() => null);
    if (!r?.ok) return [{ kind: "text", label: "Suivi indisponible pour l’instant" }];
    const { students } = (await r.json()) as { students: Student[] };
    return students.length ? students.map((student) => ({ kind: "student", cls: node.cls, devoir: node.devoir, student })) : [{ kind: "text", label: "Pas encore d’élève dans cette classe" }];
  }

  private devoirItem(node: DevNode): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    if (node.kind === "text") return new vscode.TreeItem(node.label, C.None);
    if (node.kind === "class") return Object.assign(new vscode.TreeItem(node.cls.name, C.Expanded), { id: `dev:${node.cls.id}`, iconPath: new vscode.ThemeIcon("organization") });
    const { devoir } = node;
    if (node.kind === "devoir") {
      const end = devoir.endAt ?? devoir.dueDate;
      return Object.assign(new vscode.TreeItem(devoir.title, C.Collapsed), {
        id: `dev:${devoir.id}`, iconPath: new vscode.ThemeIcon(devoir.endAt ? "clock" : "checklist"),
        description: end ? `${devoir.endAt ? "examen, fin" : "pour"} le ${new Date(end).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}` : "sans date limite",
      });
    }
    const { student } = node;
    const tried = student.cells.some((c) => c.status !== "todo" && c.status !== "none");
    const item = new vscode.TreeItem(student.name, C.None);
    item.id = `dev:${devoir.id}:${student.id}`;
    item.iconPath = student.passed === student.total ? new vscode.ThemeIcon("pass-filled", new vscode.ThemeColor("testing.iconPassed")) : new vscode.ThemeIcon(tried ? "circle-filled" : "circle-outline");
    item.description = student.passed === student.total ? `réussi${student.cells.some((c) => c.late) ? ", en retard" : ""}` : student.total > 1 ? `${student.passed} réussi${student.passed > 1 ? "s" : ""} sur ${student.total}` : tried ? "essayé, pas encore réussi" : "pas commencé";
    const next = devoir.exercises[student.cells.findIndex((c) => c.status !== "passed")] ?? devoir.exercises[0];
    item.command = { command: "kyacode.openStudent", title: "Voir son code", arguments: [node.cls.id, student.id, next?.id] };
    return item;
  }

  dispose() {
    this.subs.forEach((s) => s.dispose());
  }
}
