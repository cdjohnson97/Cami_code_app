import * as vscode from "vscode";
import { complete, findMission, MAX_SESSION, packLines, playMission, shown, unpackLines, wordsFor } from "@/lib/git/course";
import { currentBranch, run, writeLine, type Line } from "@/lib/git/sim";
import { LineEditor } from "./lineEditor";

// Les missions Git dans VS Code : un vrai terminal (« KyaCode Git ») et de vrais onglets pour les fichiers, mais un Git simulé
// (lib/git/sim.ts) : rien n'est installé et le dossier de l'élève n'est jamais touché. Comme sur le site, la seule donnée
// gardée est la liste des lignes tapées ; enregistrer un fichier en est une.

export const GIT_SCHEME = "kyacode-git";
const ANSI: Record<NonNullable<Line["kind"]>, string> = { ok: "32", add: "32", err: "31", del: "31", dim: "2", head: "1;36" };
const paint = (code: string, text: string) => `\x1b[${code}m${text}\x1b[0m`;

type Host = {
  code: (id: string) => string | undefined;
  save: (id: string, code: string) => void;
  done: (id: string) => boolean;
  passed: (id: string) => void;
  /** Le dessin du panneau suit chaque commande. */
  show: (id: string, lines: string[], error: boolean) => void;
};

export class GitSpace implements vscode.FileSystemProvider, vscode.Disposable {
  current: string | null = null;
  /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */
  private practice = new Map<string, string[]>();
  private terminal: vscode.Terminal | undefined;
  private out = new vscode.EventEmitter<string>();
  private ready = false;
  private files = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  private changedAt = new Map<string, number>();
  private born = Date.now();
  readonly onDidChangeFile = this.files.event;
  private subs: vscode.Disposable[];

  private line = new LineEditor(
    (s) => this.ready && this.out.fire(s),
    () => {
      const s = this.state();
      const branch = s?.inited ? ` (${currentBranch(s) ?? "HEAD"})` : "";
      return { text: `projet${paint("33", branch)} ${paint("32", "$")} `, width: `projet${branch} $ `.length };
    },
    (text) => complete(text, wordsFor(this.state()!)),
  );

  constructor(private host: Host) {
    this.subs = [
      vscode.workspace.registerFileSystemProvider(GIT_SCHEME, this),
      vscode.window.onDidCloseTerminal((t) => {
        if (t !== this.terminal) return;
        this.terminal = undefined;
        this.ready = false;
      }),
    ];
  }

  dispose() {
    this.terminal?.dispose();
    for (const s of this.subs) s.dispose();
  }

  lines(id: string): string[] {
    return this.practice.get(id) ?? unpackLines(this.host.code(id));
  }

  private play = (id: string) => playMission(findMission(id)!, this.lines(id));
  private state = () => (this.current ? this.play(this.current).s : null);

  // ---------- terminal ----------

  open(id: string) {
    if (!findMission(id)) return;
    const same = this.current === id && !!this.terminal;
    this.current = id;
    if (!this.terminal) {
      this.terminal = vscode.window.createTerminal({
        name: "KyaCode Git",
        iconPath: new vscode.ThemeIcon("git-branch"),
        pty: {
          onDidWrite: this.out.event,
          open: (size: vscode.TerminalDimensions | undefined) => {
            this.ready = true;
            if (size) this.line.cols = size.columns;
            this.replay();
          },
          close: () => undefined,
          setDimensions: (size: vscode.TerminalDimensions) => void (this.line.cols = size.columns),
          handleInput: (data: string) => this.type(data),
        },
      });
    } else if (!same) this.replay();
    this.terminal.show(false);
  }

  /** Ce que l'élève tape dans le terminal. */
  type(data: string) {
    this.line.type(data, (t) => {
      if ("clear" in t || t.line === "clear" || t.line === "cls") {
        this.ready && this.out.fire("\x1b[2J\x1b[3J\x1b[H");
        this.line.fresh();
      } else if (!t.line) this.line.fresh();
      else this.send(t.line);
    });
  }

  /** Une commande proposée par le panneau : posée dans la ligne, pas lancée. */
  pick(chip: string) {
    if (this.current) this.open(this.current);
    this.line.set(chip);
  }

  private print = (lines: Line[]) => {
    if (this.ready) this.out.fire(lines.map((l) => (l.kind ? paint(ANSI[l.kind], l.text) : l.text) + "\r\n").join(""));
  };

  /** Efface l'écran et remontre la mission depuis son début. */
  private replay() {
    const m = findMission(this.current!)!;
    const lines = this.lines(m.id);
    const { trail } = playMission(m, lines);
    if (this.ready) this.out.fire("\x1b[2J\x1b[3J\x1b[H");
    this.print([{ text: m.title, kind: "head" }, { text: "Tape une commande, puis Entrée. « help » montre toutes les commandes.", kind: "dim" }, { text: "" }]);
    lines.forEach((l, i) => this.print([{ text: shown(l) ?? `$ ${l}`, kind: shown(l) ? "head" : undefined }, ...run(trail[i], l).out]));
    this.line.history = lines.filter((l) => !l.startsWith(":"));
    this.line.fresh();
  }

  restart() {
    const id = this.current;
    if (!id) return;
    const before = this.play(id).s.work;
    this.keep(id, []);
    this.tell(id, before);
    this.host.show(id, [], false);
    this.open(id);
    this.replay();
  }

  private keep(id: string, lines: string[]) {
    if (this.host.done(id)) this.practice.set(id, lines);
    else this.host.save(id, packLines(lines));
  }

  /** Joue une ligne : tapée (`typed`), ou venue d'un fichier enregistré ou d'un bouton du panneau. */
  send(line: string, typed = true) {
    const id = this.current;
    if (!id) return;
    const mission = findMission(id)!;
    const lines = this.lines(id);
    const was = playMission(mission, lines);
    const r = run(was.s, line);
    if (!typed) this.line.hide();
    const next = [...lines, line];
    const label = shown(line);
    if (label) this.print([{ text: label, kind: "head" }]);
    const full = packLines(next).length > MAX_SESSION;
    this.print(full ? [{ text: "Tu as tapé beaucoup de commandes : recommence la mission pour continuer.", kind: "err" }] : r.out);
    if (r.open) void vscode.window.showTextDocument(this.uri(id, r.open), { viewColumn: vscode.ViewColumn.One });
    else if (!full) {
      this.keep(id, next);
      this.tell(id, was.s.work);
      this.host.show(id, next, r.error);
      if (!was.done && playMission(mission, next).done) {
        this.print([{ text: "" }, { text: `Mission réussie ! ${mission.win.replace(/`/g, "")}`, kind: "ok" }]);
        this.host.passed(id);
      }
    }
    if (typed) this.line.fresh();
    else this.line.draw();
  }

  // ---------- fichiers de la mission, ouverts dans l'éditeur ----------

  uri = (id: string, file: string) => vscode.Uri.from({ scheme: GIT_SCHEME, path: `/${id}/${file}` });

  /** La mission d'un onglet ouvert, ou null. */
  missionOf = (uri: vscode.Uri | undefined) => (uri?.scheme === GIT_SCHEME ? (findMission(uri.path.split("/")[1])?.id ?? null) : null);

  /** Une commande a changé des fichiers (changement de branche, fusion…) : les onglets ouverts se mettent à jour. */
  private tell(id: string, before: Record<string, string>) {
    const after = this.play(id).s.work;
    const T = vscode.FileChangeType;
    const events = [...new Set([...Object.keys(before), ...Object.keys(after)])]
      .filter((f) => before[f] !== after[f])
      .map((f) => {
        const uri = this.uri(id, f);
        this.changedAt.set(uri.path, Math.max(Date.now(), (this.changedAt.get(uri.path) ?? 0) + 1));
        return { uri, type: !(f in after) ? T.Deleted : f in before ? T.Changed : T.Created };
      });
    if (events.length) this.files.fire(events);
  }

  private find(uri: vscode.Uri) {
    const id = this.missionOf(uri);
    if (!id) throw vscode.FileSystemError.FileNotFound(uri);
    const name = uri.path.split("/").slice(2).join("/");
    const { work } = this.play(id).s;
    if (name && !Object.prototype.hasOwnProperty.call(work, name)) throw vscode.FileSystemError.FileNotFound(uri);
    return { id, name, work };
  }

  watch = () => new vscode.Disposable(() => undefined);

  stat(uri: vscode.Uri): vscode.FileStat {
    const { name, work } = this.find(uri);
    const text = name ? work[name] : "";
    return { type: name ? vscode.FileType.File : vscode.FileType.Directory, ctime: this.born, mtime: this.changedAt.get(uri.path) ?? this.born, size: Buffer.byteLength(text) };
  }

  readDirectory(uri: vscode.Uri): [string, vscode.FileType][] {
    return Object.keys(this.find(uri).work).map((f) => [f, vscode.FileType.File]);
  }

  readFile(uri: vscode.Uri): Uint8Array {
    const { name, work } = this.find(uri);
    return Buffer.from(work[name] ?? "");
  }

  writeFile(uri: vscode.Uri, content: Uint8Array) {
    const { id, name, work } = this.find(uri);
    const text = Buffer.from(content).toString("utf8").replace(/\r\n/g, "\n").replace(/\s+$/, "");
    if (text === work[name]) return;
    if (this.current !== id) this.open(id);
    const line = writeLine(name, text);
    const r = run(this.state()!, line);
    if (r.error) throw vscode.FileSystemError.Unavailable(r.out[0]?.text ?? "Ce fichier n’a pas pu être enregistré.");
    this.send(line, false);
  }

  private no = (): never => {
    throw vscode.FileSystemError.NoPermissions("Dans une mission Git, les fichiers se créent et se suppriment avec le terminal.");
  };
  createDirectory = this.no;
  delete = this.no;
  rename = this.no;
}
