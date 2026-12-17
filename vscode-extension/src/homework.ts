import * as vscode from "vscode";
import { CURRICULUM } from "@/lib/curriculum";
import { runCustom, textToHtml, type TestResult } from "@/lib/customExercise";
import { devoirWhen } from "@/lib/devoirs";
import type { EngineResult, Phase } from "@/lib/types";
import { findExercise, type FoundExercise } from "./core";

// « Mes devoirs » : ce que la classe de l'élève attend de lui ou d'elle (devoirs, examens, défi de la semaine), et les
// exercices écrits par son ou sa prof. Ceux-là ne sont pas dans le cours : l'énoncé vient du serveur, qui corrige aussi.

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type Item = { id: string; title: string; chapterTitle: string; custom: boolean; status?: "passed" | "tried" | "none"; late?: boolean };
type Devoir = { id: string; title: string; dueDate: string | null; startAt: string | null; endAt: string | null; exercises: Item[]; passed?: number; total?: number; state?: "done" | "in_progress" | "todo" };
type Defi = { title: string; endAt: number; href: string | null };
type Node = { kind: "devoir"; devoir: Devoir } | { kind: "item"; parent: string; item: Item; closed: boolean } | { kind: "defi"; defi: Defi };
/** Un exercice de prof déjà ouvert : gardé sur l'ordinateur pour reconnaître son fichier au prochain lancement. */
type Custom = { title: string; instr: string; lang: "pseudo" | "python"; starter: string; code: string; passed: boolean; pasted: boolean };
type Remote = { exercise: { title: string; instr: string; lang: "pseudo" | "python"; starter: string; tests: { hidden: boolean; call?: string; expected?: string }[] }; work: { code: string; passed: boolean } | null; comments?: { line: number; text: string }[] };

const KEY = "kyacode.exercicesProf";
const EVERY = 5 * 60_000;

/** L'énoncé, les tests visibles et les mots du ou de la prof. */
export function customInstr(r: Remote): string {
  const code = (t: string) => textToHtml(t).replace(/^<p>|<\/p>$/g, "");
  const tests = r.exercise.tests.filter((t) => !t.hidden).map((t) => `<li>${t.call?.trim() ? `<pre>${code(t.call)}</pre>doit afficher` : "Ton programme doit afficher"}<pre>${code(t.expected ?? "")}</pre></li>`).join("");
  const hidden = r.exercise.tests.filter((t) => t.hidden).length;
  const words = (r.comments ?? []).map((c) => `<li>${c.line ? `Ligne ${c.line} : ` : ""}${code(c.text)}</li>`).join("");
  return `${textToHtml(r.exercise.instr)}${tests ? `<h3>Ce qui sera vérifié</h3><ul>${tests}</ul>` : ""}${hidden ? `<p>Et ${hidden} test${hidden > 1 ? "s" : ""} caché${hidden > 1 ? "s" : ""}.</p>` : ""}${words ? `<h3>Les mots de ton prof</h3><ul>${words}</ul>` : ""}`;
}

/** Ce qu'on dit d'un code refusé : le premier test raté. */
export function failText(results: TestResult[]): string {
  const bad = results.find((r) => !r.ok);
  const n = `${results.filter((r) => r.ok).length} test${results.filter((r) => r.ok).length > 1 ? "s" : ""} sur ${results.length}.`;
  if (!bad) return n;
  if (bad.hidden) return `${n} Un test caché ne passe pas : essaie ton code avec d’autres valeurs.`;
  return bad.error ? `${n} ${bad.error}` : `${n} Attendu : « ${bad.expected} ». Obtenu : « ${bad.got || "rien"} ».`;
}

export class Homework implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private customs: Record<string, Custom>;
  private devoirs: Devoir[] = [];
  private defi: Defi | null = null;
  private active = false;
  private timer: NodeJS.Timeout;
  private pushes = new Map<string, NodeJS.Timeout>();
  private view: vscode.TreeView<Node>;

  constructor(private api: Api, private store: vscode.Memento) {
    this.customs = store.get<Record<string, Custom>>(KEY) ?? {};
    this.view = vscode.window.createTreeView("kyacode.mesDevoirs", { treeDataProvider: this });
    this.timer = setInterval(() => vscode.window.state.focused && this.refresh(), EVERY);
  }
  dispose() {
    clearInterval(this.timer);
    this.pushes.forEach((t) => clearTimeout(t));
    this.view.dispose();
  }

  async setActive(on: boolean) {
    if (on === this.active) return;
    this.active = on;
    await vscode.commands.executeCommand("setContext", "kyacode.student", on);
    if (on) return this.refresh();
    this.devoirs = [];
    this.defi = null;
    this.draw();
  }
  /** Déconnexion : les exercices de la classe ne restent pas pour l'élève suivant. */
  forget() {
    this.pushes.forEach((t) => clearTimeout(t));
    this.customs = {};
    void this.store.update(KEY, undefined);
  }

  async refresh() {
    if (!this.active) return;
    try {
      const [d, n] = await Promise.all([this.api("/api/devoirs"), this.api("/api/eleve/nouveautes")]);
      if (!d.ok) return;
      this.devoirs = ((await d.json()) as { devoirs?: Devoir[] }).devoirs ?? [];
      if (n.ok) this.defi = ((await n.json()) as { defi?: Defi | null }).defi ?? null;
      this.draw();
    } catch {
      // pas de réseau : on garde la liste d'avant
    }
  }
  private draw() {
    const todo = this.devoirs.filter((d) => d.state !== "done" && devoirWhen(d, Date.now()).phase === "open").length;
    this.view.badge = todo ? { value: todo, tooltip: `${todo} devoir${todo > 1 ? "s" : ""} à faire` } : undefined;
    this.view.message = this.active && !this.devoirs.length && !this.defi ? "Aucun devoir pour l’instant. Pour rejoindre ta classe, entre son code dans les réglages du site." : undefined;
    this.changed.fire();
  }

  getChildren(node?: Node): Node[] {
    if (!this.active) return [];
    if (node?.kind === "devoir") {
      const closed = devoirWhen(node.devoir, Date.now()).phase === "upcoming";
      return node.devoir.exercises.map((item) => ({ kind: "item", parent: node.devoir.id, item, closed }));
    }
    if (node) return [];
    const rank = (d: Devoir) => (d.state === "done" ? 2 : devoirWhen(d, Date.now()).phase === "closed" ? 1 : 0);
    return [...(this.defi ? [{ kind: "defi" as const, defi: this.defi }] : []), ...[...this.devoirs].sort((a, b) => rank(a) - rank(b)).map((devoir) => ({ kind: "devoir" as const, devoir }))];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    if (node.kind === "defi") {
      const item = new vscode.TreeItem(`Défi : ${node.defi.title}`, C.None);
      item.iconPath = new vscode.ThemeIcon("trophy");
      item.description = `jusqu’au ${new Date(node.defi.endAt).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}`;
      const id = defiExercise(node.defi);
      if (id) item.command = { command: "kyacode.openExercise", title: "Ouvrir", arguments: [id] };
      return item;
    }
    if (node.kind === "devoir") {
      const d = node.devoir;
      const when = devoirWhen(d, Date.now());
      const item = new vscode.TreeItem(d.title, d.state === "done" || when.phase === "closed" ? C.Collapsed : C.Expanded);
      item.id = d.id;
      item.description = `${d.passed ?? 0}/${d.total ?? d.exercises.length} · ${when.text}`;
      item.iconPath = d.state === "done" ? new vscode.ThemeIcon("pass-filled", new vscode.ThemeColor("testing.iconPassed")) : new vscode.ThemeIcon(when.phase === "upcoming" ? "lock" : d.endAt ? "mortar-board" : "notebook");
      item.tooltip = `${d.title}\n${when.text}`;
      return item;
    }
    const { item: e, closed } = node;
    const item = new vscode.TreeItem(e.title, C.None);
    item.id = `${node.parent}/${e.id}`;
    item.description = e.late ? "réussi en retard" : e.custom ? "de ton prof" : e.chapterTitle;
    item.iconPath = e.status === "passed" ? new vscode.ThemeIcon("pass-filled", new vscode.ThemeColor("testing.iconPassed")) : new vscode.ThemeIcon(closed ? "lock" : e.status === "tried" ? "circle-filled" : "circle-outline");
    if (closed) item.tooltip = "L’examen n’a pas encore commencé.";
    else item.command = { command: "kyacode.openExercise", title: "Ouvrir", arguments: [e.id] };
    return item;
  }

  // ---------- exercices de prof ----------

  /** Relit l'énoncé, le travail déjà enregistré et les mots du ou de la prof. `new` : jamais ouvert
   *  sur cet ordinateur avec ce compte, un ancien fichier est donc à remplacer. `null` : pas accessible. */
  async load(id: string): Promise<"new" | "known" | null> {
    let message = "Pas de réseau : impossible d’ouvrir cet exercice pour l’instant.";
    try {
      const r = await this.api(`/api/exercices-profs/${encodeURIComponent(id)}`);
      const body = (await r.json()) as Remote & { error?: string };
      if (r.ok) {
        const { title, lang, starter } = body.exercise;
        const old = this.customs[id];
        this.keep(id, { title, lang, starter, instr: customInstr(body), code: old?.code ?? body.work?.code ?? starter, passed: !!body.work?.passed, pasted: old?.pasted ?? false });
        return old ? "known" : "new";
      }
      message = body.error ?? message;
      if (r.status === 423 || r.status === 403 || r.status === 404) {
        void vscode.window.showWarningMessage(message);
        return null;
      }
    } catch {
      // hors connexion : l'exercice déjà ouvert une fois reste lisible
    }
    if (this.customs[id]) return "known";
    void vscode.window.showWarningMessage(message);
    return null;
  }
  private keep(id: string, c: Custom) {
    this.customs = { ...this.customs, [id]: c };
    void this.store.update(KEY, this.customs);
  }

  find(id: string): FoundExercise | null {
    const c = this.customs[id];
    if (!c) return null;
    const run = (code: string): EngineResult => {
      const r = runCustom(c.lang, code.replace(/\r\n/g, "\n"));
      return { success: !r.error, output: r.output ? r.output.split("\n") : [], globals: {}, error: r.error ? { message: r.error, line: null } : null };
    };
    const exercise = { id, title: c.title, instr: c.instr, hints: [], starter: c.starter, checker: () => ({ pass: false, message: "" }) };
    const chapter = { id: "prof", title: "Exercice de ton prof", exercises: [exercise] };
    return { phase: { id: "prof", label: "Ton prof", shortLabel: "", chapters: [chapter], run } as unknown as Phase, chapter: chapter as unknown as FoundExercise["chapter"], exercise: exercise as unknown as FoundExercise["exercise"], lang: c.lang, custom: true };
  }
  codeOf = (id: string) => this.customs[id]?.code;
  passed = (id: string) => !!this.customs[id]?.passed;
  pasted(id: string) {
    if (this.customs[id]) this.keep(id, { ...this.customs[id], pasted: true });
  }

  /** Le code suit le compte, comme sur le site : le ou la prof peut le voir. */
  save(id: string, code: string) {
    const c = this.customs[id];
    if (!c || c.code === code) return;
    this.keep(id, { ...c, code });
    clearTimeout(this.pushes.get(id));
    this.pushes.set(id, setTimeout(() => void this.send(id, code, false).catch(() => undefined), 3000));
  }
  private send(id: string, code: string, check: boolean) {
    clearTimeout(this.pushes.get(id));
    return this.api(`/api/exercices-profs/${encodeURIComponent(id)}/rendu`, { method: "POST", body: JSON.stringify({ code: code.replace(/\r\n/g, "\n"), check, pasted: !!this.customs[id]?.pasted }) });
  }

  async submit(id: string, code: string): Promise<{ ok: boolean; message: string }> {
    try {
      const r = await this.send(id, code, true);
      const body = (await r.json()) as { passed?: boolean; results?: TestResult[]; error?: string };
      if (!r.ok) return { ok: false, message: body.error ?? "Le serveur n’a pas pu corriger ton code." };
      if (!body.passed) return { ok: false, message: failText(body.results ?? []) };
      if (this.customs[id]) this.keep(id, { ...this.customs[id], passed: true });
      void this.refresh();
      return { ok: true, message: "" };
    } catch {
      return { ok: false, message: "C’est le serveur qui corrige les exercices de ton prof : connecte-toi à internet, puis réessaie." };
    }
  }
}

/** Le défi n'indique que sa page : on en tire l'exercice de prof, ou l'exercice du chapitre qui porte ce titre. */
export function defiExercise(d: Defi): string | null {
  const custom = /^\/eleve\/exercice\/(.+)$/.exec(d.href ?? "");
  if (custom) return decodeURIComponent(custom[1]);
  const chapter = /^\/chapitre\/([\w-]+)$/.exec(d.href ?? "")?.[1];
  const all = (Object.values(CURRICULUM) as Phase[]).flatMap((p) => p.chapters);
  const id = all.find((c) => c.id === chapter)?.exercises.find((e) => e.title === d.title)?.id;
  return id && findExercise(id) ? id : null;
}
