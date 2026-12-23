import * as vscode from "vscode";
import type { LiveCard } from "@/lib/classLive";
import { NOTE_MAX } from "@/lib/liveNotes";

// L'espace enseignant dans VS Code : la vue « Mes élèves en direct » (classes → élèves, bloqué·e·s en tête),
// le code d'un élève en lecture seule, relu toutes les 3 s, et un mot sur une ligne avec les commentaires de
// VS Code (le « + » de la marge). Mêmes routes que l'onglet « En direct » du site.

export const LIVE_SCHEME = "kyacode-eleve";
const BOARD_MS = 10_000;
const CODE_MS = 3_000;

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type ClassRow = { id: string; name: string; students: LiveCard[] | null; denied: boolean };
type Note = { id: string; line: number; text: string; readAt: number | null; reply?: { text: string; at: number } | null };
type LiveData = { card: LiveCard; exercise: { id: string; title: string; chapter: string; instr: string; lang: string; starter: string } | null; code: string | null; notes: Note[] };
type Target = { classId: string; studentId: string; exerciseId: string };
type Node = { kind: "class"; cls: ClassRow } | { kind: "student"; cls: ClassRow; card: LiveCard } | { kind: "text"; label: string };

const minutes = (ms: number) => Math.max(0, Math.floor(ms / 60_000));

/** La ligne grise à côté du nom : ce que fait l'élève, en quelques mots. */
export function describe(card: LiveCard, now: number): string {
  if (card.state === "never") return "jamais vu·e";
  const where = card.exerciseTitle ?? "hors d’un exercice";
  if (card.state === "idle") {
    const m = minutes(now - (card.seenAt ?? now));
    return `${where} · vu·e il y a ${m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} j`}`;
  }
  const bits = [where];
  if (card.done) bits.push("réussi");
  else if (card.exerciseId) {
    bits.push(`${minutes(now - (card.since ?? now))} min`);
    if (card.fails) bits.push(`${card.fails} essai${card.fails > 1 ? "s" : ""} raté${card.fails > 1 ? "s" : ""}`);
  }
  return bits.join(" · ");
}

const ICONS: Record<LiveCard["state"], vscode.ThemeIcon> = {
  stuck: new vscode.ThemeIcon("warning", new vscode.ThemeColor("list.warningForeground")),
  active: new vscode.ThemeIcon("circle-filled", new vscode.ThemeColor("testing.iconPassed")),
  idle: new vscode.ThemeIcon("circle-outline"),
  never: new vscode.ThemeIcon("circle-slash"),
};

function uriFor(t: Target, name: string, lang: string): vscode.Uri {
  // Le nom sert de titre d'onglet ; l'exercice est figé dans l'adresse (voir `lenses`).
  const file = `${name.replace(/[\\/:*?"<>|#%]/g, " ").trim() || "Élève"} (${t.exerciseId}).${lang === "python" ? "py" : "algo"}`;
  return vscode.Uri.from({ scheme: LIVE_SCHEME, path: `/${t.studentId}/${file}`, query: new URLSearchParams(t).toString() });
}
function targetOf(uri: vscode.Uri): Target {
  const q = new URLSearchParams(uri.query);
  return { classId: q.get("classId") ?? "", studentId: q.get("studentId") ?? "", exerciseId: q.get("exerciseId") ?? "" };
}
const pathOf = (t: Target) => `/api/classes/${t.classId}/live/${t.studentId}`;

const photoUri = (photo?: string | null) => (photo ? vscode.Uri.parse(photo) : undefined);

export class TeacherSpace implements vscode.Disposable {
  private on = false;
  private classes: ClassRow[] | null = null;
  private now = Date.now();
  private tick = 0;
  private loadingBoard = false;
  private loadingCode = new Set<string>();
  private faces = new Map<string, string | null>();
  private data = new Map<string, LiveData>();
  private threads = new Map<string, { key: string; list: vscode.CommentThread[] }>();
  private treeChanged = new vscode.EventEmitter<void>();
  private codeChanged = new vscode.EventEmitter<vscode.Uri>();
  private lensChanged = new vscode.EventEmitter<void>();
  private view: vscode.TreeView<Node>;
  private comments = vscode.comments.createCommentController("kyacode.mots", "Mots pour l’élève");
  private timers: NodeJS.Timeout[];
  private subs: vscode.Disposable[];

  constructor(private api: Api, private photoOf: (id: string) => Promise<string | null>, private me: () => { name: string; photo: string | null } | null) {
    this.view = vscode.window.createTreeView<Node>("kyacode.eleves", {
      treeDataProvider: { onDidChangeTreeData: this.treeChanged.event, getChildren: (n) => this.children(n), getTreeItem: (n) => this.item(n) },
    });
    this.comments.options = { prompt: "Laisser un mot sur cette ligne", placeHolder: `Ton mot pour l’élève (${NOTE_MAX} caractères au plus)` };
    this.comments.commentingRangeProvider = {
      provideCommentingRanges: (doc) => (doc.uri.scheme === LIVE_SCHEME && this.data.get(doc.uri.toString())?.exercise ? [new vscode.Range(0, 0, doc.lineCount - 1, 0)] : []),
    };
    this.timers = [setInterval(() => this.boardTick(), BOARD_MS), setInterval(() => this.codeTick(), CODE_MS)];
    this.subs = [
      this.view, this.comments, this.treeChanged, this.codeChanged, this.lensChanged,
      this.view.onDidChangeVisibility((e) => e.visible && void this.loadBoard()),
      vscode.workspace.registerTextDocumentContentProvider(LIVE_SCHEME, {
        onDidChange: this.codeChanged.event,
        provideTextDocumentContent: (uri) => this.data.get(uri.toString())?.code ?? "",
      }),
      vscode.languages.registerCodeLensProvider({ scheme: LIVE_SCHEME }, { onDidChangeCodeLenses: this.lensChanged.event, provideCodeLenses: (doc) => this.lenses(doc.uri) }),
      vscode.workspace.onDidCloseTextDocument((doc) => doc.uri.scheme === LIVE_SCHEME && this.forget(doc.uri.toString())),
      vscode.commands.registerCommand("kyacode.openStudent", (classId: string, studentId: string, exerciseId?: string) => this.open(classId, studentId, exerciseId)),
      vscode.commands.registerCommand("kyacode.refreshStudents", () => this.loadBoard()),
      vscode.commands.registerCommand("kyacode.sendNote", (r: vscode.CommentReply) => this.send(r)),
      vscode.commands.registerCommand("kyacode.studentTask", (title: string, text: string) => vscode.window.showInformationMessage(title, { modal: true, detail: text })),
    ];
  }

  /** Compte enseignant ou admin connecté : la vue apparaît. Sinon tout est effacé. */
  async setActive(on: boolean) {
    if (this.on === on) return;
    this.on = on;
    if (on) return this.loadBoard();
    this.classes = null;
    this.view.badge = undefined;
    for (const key of [...this.data.keys()]) {
      this.forget(key);
      this.codeChanged.fire(vscode.Uri.parse(key));
    }
    this.treeChanged.fire();
  }

  // ---------- la liste des élèves ----------

  private boardTick() {
    // Vue cachée : seulement la pastille des élèves bloqué·e·s, trois fois moins souvent.
    if (this.on && (this.view.visible || ++this.tick % 3 === 0)) void this.loadBoard();
  }

  async loadBoard() {
    if (!this.on || this.loadingBoard) return;
    this.loadingBoard = true;
    try {
      const res = await this.api("/api/classes");
      if (!res.ok) throw new Error(String(res.status));
      const { classes = [] } = (await res.json()) as { classes?: { id: string; name: string }[] };
      const rows = await Promise.all(classes.map(async (c): Promise<ClassRow> => {
        const r = await this.api(`/api/classes/${c.id}/live`);
        if (r.status === 403) return { id: c.id, name: c.name, students: null, denied: true };
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as { now: number; students: LiveCard[] };
        this.now = d.now;
        return { id: c.id, name: c.name, students: d.students, denied: false };
      }));
      if (!this.on) return;
      this.classes = rows;
      // Les photos arrivent après la liste, qui n'attend pas.
      void Promise.all(rows.flatMap((c) => c.students ?? []).filter((s) => !this.faces.has(s.id)).map(async (s) => this.faces.set(s.id, await this.photoOf(s.id)))).then(() => this.treeChanged.fire());
      this.view.message = undefined;
      const stuck = rows.flatMap((c) => c.students ?? []).filter((s) => s.state === "stuck").length;
      this.view.badge = stuck ? { value: stuck, tooltip: `${stuck} élève${stuck > 1 ? "s" : ""} bloqué·e${stuck > 1 ? "·s" : ""}` } : undefined;
    } catch {
      if (this.on) this.view.message = "Connexion perdue : la liste n’est plus à jour. Nouvel essai dans un instant…";
    } finally {
      this.loadingBoard = false;
      this.treeChanged.fire();
    }
  }

  children(node?: Node): Node[] {
    if (!node) {
      if (!this.classes) return [{ kind: "text", label: "Chargement de tes classes…" }];
      if (!this.classes.length) return [{ kind: "text", label: "Pas encore de classe : l’administrateur·rice te la confie sur le site" }];
      return this.classes.map((cls) => ({ kind: "class", cls }));
    }
    if (node.kind !== "class") return [];
    if (node.cls.denied) return [{ kind: "text", label: "Suivi réservé à l’enseignant·e responsable de la classe" }];
    if (!node.cls.students?.length) return [{ kind: "text", label: "Pas encore d’élève dans cette classe" }];
    return node.cls.students.map((card) => ({ kind: "student", cls: node.cls, card }));
  }

  private item(node: Node): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    if (node.kind === "text") return new vscode.TreeItem(node.label, C.None);
    if (node.kind === "class") {
      const item = new vscode.TreeItem(node.cls.name, C.Expanded);
      item.id = node.cls.id;
      item.iconPath = new vscode.ThemeIcon("organization");
      const at = (node.cls.students ?? []).filter((s) => s.state === "active" || s.state === "stuck").length;
      item.description = node.cls.students ? `${at} au travail / ${node.cls.students.length}` : "";
      return item;
    }
    const { card, cls } = node;
    const item = new vscode.TreeItem(card.name, C.None);
    item.id = `${cls.id}:${card.id}`;
    item.iconPath = ICONS[card.state];
    item.description = describe(card, this.now);
    const tip = [card.state === "stuck" ? "Semble bloqué·e" : "", card.chapterTitle ?? "", card.via === "vscode" ? "Dans VS Code" : card.via === "web" ? "Sur le site" : ""].filter(Boolean).join(" · ") || card.name;
    item.tooltip = this.tip(card.name, tip, this.faces.get(card.id));
    item.command = { command: "kyacode.openStudent", title: "Voir son code en direct", arguments: [cls.id, card.id] };
    return item;
  }

  /** L'infobulle d'un·e élève : sa photo de profil, s'il ou elle en a une. Le nom est du texte, jamais du Markdown. */
  private tip(name: string, text: string, photo?: string | null): vscode.MarkdownString {
    const md = new vscode.MarkdownString();
    if (photo) md.appendMarkdown(`![Photo](${photo}|width=72,height=72)\n\n`);
    return md.appendText(`${name}\n${text}`);
  }

  // ---------- le code d'un élève ----------

  private async fetchCode(classId: string, studentId: string, exerciseId?: string): Promise<LiveData> {
    const res = await this.api(`/api/classes/${classId}/live/${studentId}${exerciseId ? `?exercice=${encodeURIComponent(exerciseId)}` : ""}`);
    if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "le serveur KyaCode ne répond pas");
    return (await res.json()) as LiveData;
  }

  private async open(classId: string, studentId: string, exerciseId?: string) {
    try {
      const d = await this.fetchCode(classId, studentId, exerciseId);
      if (!d.exercise) return void vscode.window.showInformationMessage(`${d.card.name} n’a pas encore ouvert d’exercice. Son code apparaîtra dès qu’il ou elle commencera.`);
      const uri = uriFor({ classId, studentId, exerciseId: d.exercise.id }, d.card.name, d.exercise.lang);
      this.receive(uri, d);
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc, { preview: true });
    } catch (e) {
      void vscode.window.showErrorMessage(`Impossible d’ouvrir le code : ${(e as Error).message}.`);
    }
  }

  private codeTick() {
    if (!this.on) return;
    const uris = new Map(vscode.window.visibleTextEditors.filter((e) => e.document.uri.scheme === LIVE_SCHEME).map((e) => [e.document.uri.toString(), e.document.uri]));
    for (const uri of uris.values()) void this.refreshCode(uri);
  }

  private async refreshCode(uri: vscode.Uri) {
    const key = uri.toString();
    if (this.loadingCode.has(key)) return;
    this.loadingCode.add(key);
    try {
      const t = targetOf(uri);
      const d = await this.fetchCode(t.classId, t.studentId, t.exerciseId);
      if (this.on) this.receive(uri, d);
    } catch {
      // coupure passagère : on garde le dernier code reçu, nouvel essai dans 3 s
    } finally {
      this.loadingCode.delete(key);
    }
  }

  private receive(uri: vscode.Uri, d: LiveData) {
    const key = uri.toString();
    const before = this.data.get(key);
    this.data.set(key, d);
    if (before && before.code !== d.code) this.codeChanged.fire(uri);
    this.lensChanged.fire();
    this.showNotes(uri, d.notes, d.card);
  }

  private forget(key: string) {
    this.data.delete(key);
    this.threads.get(key)?.list.forEach((t) => t.dispose());
    this.threads.delete(key);
  }

  /**
   * La ligne au-dessus du code. L'onglet reste sur un exercice : s'il suivait l'élève tout seul, un mot en train
   * d'être écrit partirait sur le mauvais exercice. Quand l'élève change, un clic suffit pour le ou la suivre.
   */
  private lenses(uri: vscode.Uri): vscode.CodeLens[] {
    const d = this.data.get(uri.toString());
    if (!d?.exercise) return [];
    const t = targetOf(uri);
    const top = new vscode.Range(0, 0, 0, 0);
    const here = d.card.exerciseId === d.exercise.id;
    const live = d.card.state === "active" || d.card.state === "stuck";
    const state = d.code === d.exercise.starter ? "énoncé de départ, pas encore modifié" : here && live ? "en direct" : "dernier code enregistré";
    const fails = here && !d.card.done && d.card.fails ? ` · ${d.card.fails} essai(s) raté(s)` : "";
    const out = [
      new vscode.CodeLens(top, {
        title: `👁 ${d.card.name} · ${d.exercise.title} · ${state}${fails}`, command: "kyacode.studentTask",
        arguments: [d.exercise.title, d.exercise.instr.replace(/<(br|\/p|\/li|\/pre)[^>]*>/g, "\n").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&(quot|#39|nbsp);/g, (_m, c: string) => ({ quot: '"', "#39": "'", nbsp: " " })[c]!).replace(/&amp;/g, "&").trim()],
        tooltip: "Voir l’énoncé",
      }),
    ];
    if (d.card.exerciseId && !here)
      out.push(new vscode.CodeLens(top, { title: `➡ Travaille maintenant sur « ${d.card.exerciseTitle} » : suivre`, command: "kyacode.openStudent", arguments: [t.classId, t.studentId, d.card.exerciseId] }));
    return out;
  }

  // ---------- un mot sur une ligne ----------

  private showNotes(uri: vscode.Uri, notes: Note[], student: { id: string; name: string }) {
    const key = uri.toString();
    const state = JSON.stringify(notes);
    const old = this.threads.get(key);
    if (old?.key === state) return; // ne pas recréer les fils : une réponse est peut-être en train d'être tapée
    // Les fils déjà là sont gardés : si l'élève répond pendant que le ou la prof écrit, son texte ne disparaît pas.
    const kept = new Map((old?.list ?? []).map((t) => [t.range!.start.line + 1, t]));
    const lines = [...new Set(notes.map((n) => n.line))];
    this.threads.set(key, {
      key: state,
      list: lines.map((line) => {
        const list: vscode.Comment[] = notes.filter((n) => n.line === line).flatMap((n) => [
          { body: n.text, mode: vscode.CommentMode.Preview, author: { name: "Toi", iconPath: photoUri(this.me()?.photo) }, label: n.readAt ? "✓ lu" : "envoyé" },
          ...(n.reply ? [{ body: n.reply.text, mode: vscode.CommentMode.Preview, author: { name: student.name }, label: "a répondu" }] : []),
        ]);
        const same = kept.get(line);
        kept.delete(line);
        if (same) {
          same.comments = list;
          return same;
        }
        const thread = this.comments.createCommentThread(uri, new vscode.Range(line - 1, 0, line - 1, 0), list);
        thread.label = `Ligne ${line}`;
        thread.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded;
        return thread;
      }),
    });
    kept.forEach((t) => t.dispose());
  }

  /** Envoie le mot, puis relit les mots du serveur : ce qu'on voit est ce qui est vraiment parti. */
  async send(reply: { thread: vscode.CommentThread; text: string }) {
    const { thread } = reply;
    const text = reply.text.trim();
    if (!text) return;
    const t = targetOf(thread.uri);
    try {
      if (text.length > NOTE_MAX) throw new Error(`il fait ${text.length} caractères, ${NOTE_MAX} au plus`);
      const res = await this.api(pathOf(t), { method: "POST", body: JSON.stringify({ exerciseId: t.exerciseId, line: (thread.range?.start.line ?? 0) + 1, text }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "le serveur KyaCode ne répond pas");
      if (!thread.comments.length) thread.dispose(); // le fil neuf de VS Code, remplacé par celui du serveur
      await this.refreshCode(thread.uri);
    } catch (e) {
      const choice = await vscode.window.showErrorMessage(`Ton mot n’est pas parti : ${(e as Error).message}.`, "Copier mon texte");
      if (choice) await vscode.env.clipboard.writeText(text);
    }
  }

  dispose() {
    this.timers.forEach(clearInterval);
    this.subs.forEach((s) => s.dispose());
  }
}
