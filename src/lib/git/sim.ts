// Un petit Git simulé pour le parcours Git (/git) : un dossier, des commits, des branches, des conflits et un
// « GitHub » avec une collègue. Fonctions pures : `run(état, ligne)` renvoie le nouvel état et ce qui s'affiche. Tout est
// déterministe (identifiants compris) : le serveur rejoue les lignes tapées pour vérifier une mission.

export type Files = Record<string, string>;
export type Commit = { id: string; msg: string; parents: string[]; files: Files; author: string };
export type GitState = {
  inited: boolean;
  work: Files;
  index: Files;
  commits: Record<string, Commit>;
  /** Ordre de création (du plus ancien au plus récent). */
  order: string[];
  branches: Record<string, string | null>;
  /** Branche actuelle, ou commit si la tête est détachée. */
  head: { branch: string } | { commit: string };
  /** Fusion en pause ; `files` : les conflits pas encore réglés (git add les enlève). */
  merging: { name: string; commit: string; files: string[] } | null;
  remote: { url: string; branches: Record<string, string>; prs: { branch: string; merged: boolean }[] } | null;
  /** `origin` est connu de ce dossier (git clone, ou git remote add). */
  origin: boolean;
  /** origin/<branche> : ce qu'on a vu de GitHub la dernière fois. */
  tracking: Record<string, string>;
};
export type Line = { text: string; kind?: "ok" | "err" | "add" | "del" | "dim" | "head" };
export type Result = { state: GitState; out: Line[]; error: boolean; open?: string };

export const ME = "Toi";
const MAX_FILE = 2000;
const MAX_FILES = 30;
const MAX_COMMITS = 200;

export const emptyState = (work: Files = {}): GitState => ({
  inited: false, work: { ...work }, index: {}, commits: {}, order: [], branches: {}, head: { branch: "main" }, merging: null, remote: null, origin: false, tracking: {},
});

// ---------- lecture ----------

const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const without = <T,>(o: Record<string, T>, k: string) => Object.fromEntries(Object.entries(o).filter(([x]) => x !== k)) as Record<string, T>;

export const headCommit = (s: GitState): string | null => ("branch" in s.head ? (own(s.branches, s.head.branch) ?? null) : s.head.commit);
export const currentBranch = (s: GitState): string | null => ("branch" in s.head ? s.head.branch : null);
export const filesOf = (s: GitState, id: string | null | undefined): Files => (id ? s.commits[id].files : {});

export function ancestors(s: GitState, id: string | null | undefined): Set<string> {
  const seen = new Set<string>();
  const todo = id ? [id] : [];
  while (todo.length) {
    const c = todo.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    todo.push(...s.commits[c].parents);
  }
  return seen;
}

export type Change = { file: string; type: "nouveau" | "modifié" | "supprimé" };
function changes(from: Files, to: Files): Change[] {
  return [...new Set([...Object.keys(from), ...Object.keys(to)])].sort().flatMap((file): Change[] => {
    const a = own(from, file), b = own(to, file);
    return a === b ? [] : [{ file, type: a === undefined ? "nouveau" : b === undefined ? "supprimé" : "modifié" }];
  });
}
export const staged = (s: GitState) => changes(filesOf(s, headCommit(s)), s.index);
/** Modifié dans le dossier, pas encore préparé (sans les fichiers que Git ne suit pas). */
export const unstaged = (s: GitState) => changes(s.index, s.work).filter((c) => c.type !== "nouveau" && !s.merging?.files.includes(c.file));
export const untracked = (s: GitState) => changes(s.index, s.work).filter((c) => c.type === "nouveau" && !s.merging?.files.includes(c.file)).map((c) => c.file);
/** Rien en cours sur les fichiers suivis. */
export const isClean = (s: GitState) => !s.merging && !staged(s).length && !unstaged(s).length;
export const hasMarkers = (text: string | undefined) => /^(<{7}|={7}|>{7})/m.test(text ?? "");

// ---------- écriture ----------

const ok = (state: GitState, out: Line[] = []): Result => ({ state, out, error: false });
const fail = (state: GitState, text: string, hint?: string): Result => ({ state, error: true, out: [{ text, kind: "err" }, ...(hint ? [{ text: hint, kind: "dim" } as Line] : [])] });
const stat = (from: Files, to: Files): Line[] => changes(from, to).map((c) => ({ text: ` ${c.file} (${c.type})`, kind: "dim" }));

function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return (h * 16).toString(16).padStart(9, "0").slice(0, 7);
}

function addCommit(s: GitState, msg: string, parents: string[], files: Files, author = ME): [GitState, string] {
  let id = hash(`${s.order.length}|${msg}|${parents.join()}|${author}`);
  while (s.commits[id]) id = hash(id + msg);
  return [{ ...s, commits: { ...s.commits, [id]: { id, msg, parents, files: { ...files }, author } }, order: [...s.order, id] }, id];
}
const moveHead = (s: GitState, id: string): GitState =>
  "branch" in s.head ? { ...s, branches: { ...s.branches, [s.head.branch]: id } } : { ...s, head: { commit: id } };

/** Pour préparer une mission : une collègue envoie un commit sur GitHub. */
export function colleague(s: GitState, branch: string, msg: string, files: Files, author = "Merveille"): GitState {
  const r = s.remote ?? { url: "https://github.com/merveille/guide", branches: {} as Record<string, string>, prs: [] };
  const parent = own(r.branches, branch) ?? own(r.branches, "main");
  const [next, id] = addCommit(s, msg, parent ? [parent] : [], { ...filesOf(s, parent), ...files }, author);
  return { ...next, remote: { ...r, branches: { ...r.branches, [branch]: id } } };
}

/** Un commit, une branche, origin/…, HEAD, HEAD~2 → identifiant de commit. */
export function resolve(s: GitState, ref: string): string | null {
  const m = /^([^~^]+)(?:~(\d{0,3})|(\^+))?$/.exec(ref);
  if (!m) return null;
  let id: string | null | undefined;
  if (m[1] === "HEAD" || m[1] === "@") id = headCommit(s);
  else if (own(s.branches, m[1]) !== undefined) id = s.branches[m[1]];
  else if (m[1].startsWith("origin/")) id = own(s.tracking, m[1].slice(7));
  else if (/^[0-9a-f]{4,}$/.test(m[1])) id = s.order.find((c) => c.startsWith(m[1]));
  let back = m[2] !== undefined ? Number(m[2] || 1) : (m[3]?.length ?? 0);
  while (id && back-- > 0) id = s.commits[id].parents[0] ?? null;
  return id ?? null;
}

// ---------- fusion ----------

function diff3(base: string[], ours: string[], theirs: string[], name: string): { text: string; conflict: boolean } {
  const span = (x: string[]) => {
    let a = 0;
    while (a < base.length && a < x.length && base[a] === x[a]) a++;
    let b = 0;
    while (b < base.length - a && b < x.length - a && base[base.length - 1 - b] === x[x.length - 1 - b]) b++;
    return { start: a, end: base.length - b, lines: x.slice(a, x.length - b) };
  };
  const o = span(ours), t = span(theirs);
  // Deux endroits bien séparés (au moins une ligne commune entre les deux) : Git garde les deux.
  if (o.end < t.start || t.end < o.start) {
    const [a, b] = o.end < t.start ? [o, t] : [t, o];
    return { text: [...base.slice(0, a.start), ...a.lines, ...base.slice(a.end, b.start), ...b.lines, ...base.slice(b.end)].join("\n"), conflict: false };
  }
  let p = 0;
  while (p < ours.length && p < theirs.length && ours[p] === theirs[p]) p++;
  let q = 0;
  while (q < ours.length - p && q < theirs.length - p && ours[ours.length - 1 - q] === theirs[theirs.length - 1 - q]) q++;
  return {
    text: [...ours.slice(0, p), "<<<<<<< HEAD", ...ours.slice(p, ours.length - q), "=======", ...theirs.slice(p, theirs.length - q), `>>>>>>> ${name}`, ...ours.slice(ours.length - q)].join("\n"),
    conflict: true,
  };
}

/** Pose `files` dans le dossier sans toucher aux fichiers que Git ne suit pas ; null si l'un d'eux serait écrasé. */
function place(s: GitState, files: Files): Files | null {
  const kept: Files = {};
  for (const f of untracked(s)) {
    if (own(files, f) !== undefined) return null;
    kept[f] = s.work[f];
  }
  return { ...files, ...kept };
}
const overwrite = (s: GitState) => fail(s, "Un fichier que Git ne suit pas encore serait écrasé.", "Enregistre-le d’abord avec git add puis git commit.");

/** `other` fusionné dans la branche actuelle (git merge, et la fin de git pull). */
function merge(s: GitState, other: string, name: string): Result {
  const mine = headCommit(s);
  if (!isClean(s)) return fail(s, "Tu as des changements pas encore enregistrés.", "Fais d’abord un commit (git add puis git commit), ensuite la fusion.");
  const ourSide = ancestors(s, mine), theirSide = ancestors(s, other);
  if (ourSide.has(other)) return ok(s, [{ text: "Déjà à jour." }]);
  if (!mine || theirSide.has(mine)) {
    const f = filesOf(s, other);
    const work = place(s, f);
    if (!work) return overwrite(s);
    return ok({ ...moveHead(s, other), index: { ...f }, work }, [{ text: "Avance rapide : ta branche n’avait rien de nouveau, elle avance simplement.", kind: "ok" }, ...stat(filesOf(s, mine), f)]);
  }
  const baseId = [...s.order].reverse().find((c) => ourSide.has(c) && theirSide.has(c));
  const B = filesOf(s, baseId), O = filesOf(s, mine), T = filesOf(s, other);
  const files: Files = {}, index: Files = {};
  const conflicts: string[] = [];
  for (const f of [...new Set([...Object.keys(O), ...Object.keys(T)])].sort()) {
    const b = own(B, f), o = own(O, f), t = own(T, f);
    if (o === t || t === b || o === b) {
      const keep = o === b ? t : o;
      if (keep !== undefined) files[f] = index[f] = keep;
      continue;
    }
    const r = diff3((b ?? "").split("\n"), (o ?? "").split("\n"), (t ?? "").split("\n"), name);
    files[f] = r.text;
    if (r.conflict) {
      conflicts.push(f);
      if (o !== undefined) index[f] = o;
    } else index[f] = r.text;
  }
  const work = place(s, files);
  if (!work) return overwrite(s);
  if (conflicts.length)
    return ok({ ...s, work, index, merging: { name, commit: other, files: conflicts } }, [
      ...conflicts.map((f): Line => ({ text: `CONFLIT : les deux branches ont changé ${f} au même endroit.`, kind: "err" })),
      { text: "La fusion est en pause. Ouvre le fichier, garde le bon texte, puis git add et git commit." },
    ]);
  const [c, id] = addCommit(s, `Fusion de ${name}`, [mine, other], files);
  return ok({ ...moveHead(c, id), index, work }, [{ text: `Fusion réussie (commit ${id}).`, kind: "ok" }, ...stat(O, files)]);
}

// ---------- affichage ----------

function diffLines(file: string, a: string | undefined, b: string | undefined): Line[] {
  const x = a === undefined ? [] : a.split("\n"), y = b === undefined ? [] : b.split("\n");
  // Plus longue suite commune : les fichiers du parcours font quelques lignes.
  const L = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: Line[] = [{ text: file, kind: "head" }];
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      out.push({ text: `  ${x[i]}` });
      i++;
      j++;
    } else if (i < x.length && (j >= y.length || L[i + 1][j] >= L[i][j + 1])) out.push({ text: `- ${x[i++]}`, kind: "del" });
    else out.push({ text: `+ ${y[j++]}`, kind: "add" });
  }
  return out;
}

const plural = (n: number) => `${n} commit${n > 1 ? "s" : ""}`;

function status(s: GitState): Line[] {
  const b = currentBranch(s);
  const out: Line[] = [{ text: b ? `Sur la branche ${b}` : `Tête détachée sur ${headCommit(s)}`, kind: "head" }];
  const up = b ? own(s.tracking, b) : undefined;
  if (b && up) {
    const mine = ancestors(s, headCommit(s)), theirs = ancestors(s, up);
    const ahead = [...mine].filter((c) => !theirs.has(c)).length, behind = [...theirs].filter((c) => !mine.has(c)).length;
    out.push({
      text: ahead && behind ? `Ta branche et origin/${b} ont chacune des nouveautés : git pull pour les réunir.` : ahead ? `En avance de ${plural(ahead)} sur origin/${b} : git push pour envoyer.` : behind ? `En retard de ${plural(behind)} sur origin/${b} : git pull pour recevoir.` : `À jour avec origin/${b}.`,
      kind: "dim",
    });
  }
  const bad = s.merging?.files ?? [];
  if (s.merging) out.push({ text: bad.length ? "Fusion en pause : des conflits restent à régler." : "Conflits réglés : termine la fusion avec git commit.", kind: bad.length ? "err" : "ok" });
  const st = staged(s), un = unstaged(s), nw = untracked(s);
  if (st.length) out.push({ text: "Prêt pour le prochain commit :" }, ...st.map((c): Line => ({ text: `   ${c.type} : ${c.file}`, kind: "add" })));
  if (bad.length) out.push({ text: "En conflit (corrige, puis git add) :" }, ...bad.map((f): Line => ({ text: `   ${f}`, kind: "del" })));
  if (un.length) out.push({ text: "Changé, pas encore préparé (git add) :" }, ...un.map((c): Line => ({ text: `   ${c.type} : ${c.file}`, kind: "del" })));
  if (nw.length) out.push({ text: "Fichiers que Git ne suit pas encore (git add) :" }, ...nw.map((f): Line => ({ text: `   ${f}`, kind: "del" })));
  if (!st.length && !un.length && !nw.length && !s.merging) out.push({ text: "Rien à enregistrer, tout est propre.", kind: "ok" });
  return out;
}

export type Label = { name: string; kind: "current" | "branch" | "remote" | "head" };
/** Les étiquettes posées sur un commit : branches, origin/…, HEAD détachée. */
export function labelsOf(s: GitState, id: string): Label[] {
  const cur = currentBranch(s);
  return [
    ...(cur === null && headCommit(s) === id ? [{ name: "HEAD", kind: "head" as const }] : []),
    ...Object.entries(s.branches).filter(([, c]) => c === id).map(([name]) => ({ name, kind: name === cur ? ("current" as const) : ("branch" as const) })),
    ...Object.entries(s.tracking).filter(([, c]) => c === id).map(([n]) => ({ name: `origin/${n}`, kind: "remote" as const })),
  ];
}

// ---------- commandes ----------

/** Découpe une ligne en mots, guillemets compris (aussi ceux des claviers de téléphone). Null : guillemet pas fermé. */
export function words(line: string): string[] | null {
  const text = line.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/ —(?=[a-z])/g, " --");
  const out: string[] = [];
  let cur = "", quote = "", started = false;
  const push = () => {
    if (cur || started) out.push(cur);
    cur = "";
    started = false;
  };
  for (const c of text) {
    if (quote) {
      if (c === quote) quote = "";
      else cur += c;
    } else if (c === '"' || (c === "'" && !cur)) {
      // (une apostrophe au milieu d'un mot, « l'accueil », n'ouvre pas de guillemets)
      quote = c;
      started = true;
    } else if (c === ">") {
      push();
      if (out.at(-1) === ">") out[out.length - 1] = ">>";
      else out.push(">");
    } else if (/\s/.test(c)) push();
    else cur += c;
  }
  if (quote) return null;
  push();
  return out;
}

const badName = (f: string) => !/^[\p{L}\p{N}_][\p{L}\p{N}_.-]{0,39}$/u.test(f);
const badBranch = (b: string) => !/^[\p{L}\p{N}_][\p{L}\p{N}_/.-]{0,39}$/u.test(b) || b.startsWith("origin/") || b === "HEAD";

function write(s: GitState, file: string, text: string): Result {
  if (badName(file)) return fail(s, `« ${file} » n’est pas un nom de fichier possible ici.`, "Utilise des lettres, des chiffres, un point ou un tiret, sans espace ni dossier.");
  if (text.length > MAX_FILE) return fail(s, "Ce fichier est trop long pour cet exercice.");
  if (own(s.work, file) === undefined && Object.keys(s.work).length >= MAX_FILES) return fail(s, "Il y a déjà trop de fichiers dans ce dossier.");
  return ok({ ...s, work: { ...s.work, [file]: text } });
}

/** Un fichier enregistré depuis l'éditeur de la page devient aussi une « ligne », pour pouvoir tout rejouer. */
export const writeLine = (file: string, text: string) => `:ecrire ${file} ${JSON.stringify(text)}`;

export function run(s: GitState, raw: string): Result {
  const line = raw.trim();
  if (!line) return ok(s);
  const edit = /^:ecrire (\S+) (.*)$/.exec(line);
  if (edit) {
    try {
      const text: unknown = JSON.parse(edit[2]);
      if (typeof text === "string") return write(s, edit[1], text);
    } catch {
      /* ligne abîmée : refusée juste après */
    }
    return fail(s, "Ce fichier n’a pas pu être enregistré.");
  }
  if (line.startsWith(":pr ")) return pullRequest(s, line.slice(4).split(" "));
  const w = words(line);
  if (!w) return fail(s, "Il manque un guillemet à la fin.", 'Exemple : git commit -m "Mon message"');
  const [cmd, ...args] = w;
  if (cmd === "git") return git(s, args);
  const file = args[0];
  const known = file !== undefined && own(s.work, file) !== undefined;
  switch (cmd) {
    case "ls":
      return ok(s, [{ text: Object.keys(s.work).sort().join("   ") || "(dossier vide)" }]);
    case "cat":
      if (!file) return fail(s, "Quel fichier ? Exemple : cat guide.txt");
      return known ? ok(s, s.work[file].split("\n").map((text) => ({ text }))) : fail(s, `Le fichier ${file} n’existe pas.`, "Tape ls pour voir les fichiers.");
    case "touch":
      if (!file) return fail(s, "Quel fichier ? Exemple : touch guide.txt");
      return known ? ok(s) : write(s, file, "");
    case "rm":
      return known ? ok({ ...s, work: without(s.work, file) }) : fail(s, file ? `Le fichier ${file} n’existe pas.` : "Quel fichier ? Exemple : rm guide.txt");
    case "nano":
    case "code":
      if (!file) return fail(s, "Quel fichier ? Exemple : nano guide.txt");
      return badName(file) ? write(s, file, "") : { ...ok(s), open: file };
    case "echo": {
      const at = args.findIndex((a) => a === ">" || a === ">>");
      if (at < 0) return ok(s, [{ text: args.join(" ") }]);
      const target = args[at + 1];
      if (!target) return fail(s, 'Dans quel fichier ? Exemple : echo "Bonjour" > guide.txt');
      const text = args.slice(0, at).join(" ");
      const before = own(s.work, target);
      return write(s, target, args[at] === ">>" && before ? `${before}\n${text}` : text);
    }
    case "help":
    case "aide":
      return ok(s, [
        { text: "Fichiers", kind: "head" },
        { text: 'ls · cat fichier · nano fichier · echo "texte" > fichier · rm fichier' },
        { text: "Git", kind: "head" },
        { text: "git init · status · add · commit · log · diff · restore · reset · revert" },
        { text: "git branch · switch · merge · clone · remote · push · pull · fetch" },
        { text: "clear efface l’écran. La flèche ↑ rappelle la commande d’avant.", kind: "dim" },
      ]);
    case "cd":
    case "mkdir":
    case "pwd":
      return fail(s, "Ici tu restes dans un seul dossier : tu n’as pas besoin de cette commande.");
  }
  if (GIT.includes(cmd)) return fail(s, `Commande inconnue : ${cmd}`, `Il manque « git » devant : git ${line}`);
  return fail(s, `Commande inconnue : ${cmd}`, "Tape help pour voir les commandes possibles.");
}

const GIT = ["init", "status", "add", "commit", "log", "diff", "restore", "reset", "revert", "branch", "switch", "checkout", "merge", "clone", "remote", "push", "pull", "fetch"];

/** Une seule lettre d'écart (oubliée, en trop, changée) ou deux lettres inversées. */
function typo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || b.length < 3) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

function git(s: GitState, [sub, ...a]: string[]): Result {
  if (!sub) return fail(s, "Git attend une commande.", "Exemple : git status");
  if (!GIT.includes(sub)) {
    const near = GIT.find((g) => typo(g, sub));
    return fail(s, `Git ne connaît pas « ${sub} » ici.`, near ? `Tu voulais peut-être dire : git ${near}` : "Tape help pour voir les commandes possibles.");
  }
  if (sub === "init") {
    if (s.inited) return ok(s, [{ text: "Git suit déjà ce dossier." }]);
    return ok({ ...s, inited: true, branches: { main: null }, head: { branch: "main" } }, [{ text: "Dépôt Git vide créé dans ce dossier.", kind: "ok" }]);
  }
  if (sub === "clone") {
    if (s.inited) return fail(s, "Ce dossier est déjà un dépôt Git.");
    if (!a[0]) return fail(s, "Quelle adresse ? Exemple : git clone https://github.com/merveille/guide");
    if (!s.remote || a[0].replace(/\.git$/, "") !== s.remote.url) return fail(s, `Dépôt introuvable : ${a[0]}`, "Vérifie l’adresse donnée dans la mission.");
    const tip = s.remote.branches.main;
    const f = filesOf(s, tip);
    return ok({ ...s, inited: true, origin: true, branches: { main: tip }, head: { branch: "main" }, tracking: { ...s.remote.branches }, index: { ...f }, work: { ...s.work, ...f } }, [{ text: "Projet copié sur ton ordinateur, avec tout son historique.", kind: "ok" }]);
  }
  if (!s.inited) return fail(s, "Ce dossier n’est pas encore un dépôt Git.", s.remote ? `Copie d’abord le projet : git clone ${s.remote.url}` : "Commence par : git init");
  const opts = a.filter((x) => x.startsWith("-")), args = a.filter((x) => !x.startsWith("-"));
  const head = headCommit(s);

  switch (sub) {
    case "status":
      return ok(s, status(s));
    case "add": {
      const settle = (files: string[]) => (s.merging ? { ...s.merging, files: s.merging.files.filter((f) => !files.includes(f)) } : null);
      if (args.includes(".") || opts.includes("-A") || opts.includes("--all")) return ok({ ...s, index: { ...s.work }, merging: settle(s.merging?.files ?? []) });
      if (!args.length) return fail(s, "Ajouter quoi ? Exemple : git add guide.txt, ou git add . pour tout.");
      let index = s.index;
      for (const f of args) {
        const v = own(s.work, f);
        if (v === undefined && own(index, f) === undefined) return fail(s, `Le fichier ${f} n’existe pas.`, "Tape ls pour voir les fichiers.");
        index = v === undefined ? without(index, f) : { ...index, [f]: v };
      }
      return ok({ ...s, index, merging: settle(args) });
    }
    case "commit":
      return commit(s, a, head);
    case "log": {
      if (!head) return fail(s, "Il n’y a encore aucun commit.");
      const from = args[0] ? resolve(s, args[0]) : head;
      if (!from) return fail(s, `Je ne trouve pas « ${args[0]} ».`);
      const seen = opts.includes("--all") ? new Set([...Object.values(s.branches), ...Object.values(s.tracking)].flatMap((b) => [...ancestors(s, b)])) : ancestors(s, from);
      const list = s.order.filter((c) => seen.has(c)).reverse().map((c) => s.commits[c]);
      const names = (c: string) => {
        const l = labelsOf(s, c).map((x) => (x.kind === "current" ? `HEAD -> ${x.name}` : x.name));
        return l.length ? ` (${l.join(", ")})` : "";
      };
      if (opts.includes("--oneline")) return ok(s, list.map((c) => ({ text: `${c.id}${names(c.id)} ${c.msg}` })));
      return ok(s, list.flatMap((c): Line[] => [{ text: `commit ${c.id}${names(c.id)}`, kind: "head" }, { text: `Auteur : ${c.author}`, kind: "dim" }, { text: `    ${c.msg}` }]));
    }
    case "diff": {
      const ready = opts.includes("--staged") || opts.includes("--cached");
      const refs = args.filter((x) => resolve(s, x));
      const only = args.find((x) => !resolve(s, x));
      const from = refs[0] ? filesOf(s, resolve(s, refs[0])) : ready ? filesOf(s, head) : s.index;
      const to = refs[1] ? filesOf(s, resolve(s, refs[1])) : ready ? s.index : s.work;
      if (only && own(from, only) === undefined && own(to, only) === undefined) return fail(s, `Je ne connais ni commit ni fichier nommé « ${only} ».`);
      const list = changes(from, to).filter((c) => (!only || c.file === only) && (refs.length || ready || c.type !== "nouveau"));
      return ok(s, list.length ? list.flatMap((c) => diffLines(c.file, own(from, c.file), own(to, c.file))) : [{ text: "Aucune différence.", kind: "dim" }]);
    }
    case "restore": {
      const ready = opts.includes("--staged");
      if (!args.length) return fail(s, "Quel fichier ? Exemple : git restore guide.txt");
      const last = filesOf(s, head);
      const names = args.includes(".") ? Object.keys(ready ? { ...last, ...s.index } : s.index) : args;
      let { index, work } = s;
      for (const f of names) {
        const v = own(ready ? last : index, f);
        if (ready) {
          if (v === undefined && own(index, f) === undefined) return fail(s, `${f} n’est pas dans la zone de préparation.`);
          index = v === undefined ? without(index, f) : { ...index, [f]: v };
        } else {
          if (v === undefined) return fail(s, `Git ne suit pas ${f} : il ne peut pas le remettre comme avant.`);
          work = { ...work, [f]: v };
        }
      }
      return ok({ ...s, index, work });
    }
    case "reset": {
      const id = resolve(s, args[0] ?? "HEAD");
      if (!id) return fail(s, `Je ne trouve pas le commit « ${args[0] ?? "HEAD"} ».`, "Exemple : git reset --soft HEAD~1");
      const next: GitState = { ...moveHead(s, id), merging: null };
      const f = filesOf(s, id);
      if (opts.includes("--soft")) return ok(next, [{ text: `La branche est revenue sur ${id}. Tes changements restent préparés.`, kind: "ok" }]);
      if (opts.includes("--hard")) {
        const kept = Object.fromEntries(untracked(s).map((k) => [k, s.work[k]]));
        return ok({ ...next, index: { ...f }, work: { ...kept, ...f } }, [{ text: `Tout est comme dans ${id} : ce qui venait après est parti.`, kind: "ok" }]);
      }
      return ok({ ...next, index: { ...f } }, [{ text: `La branche est sur ${id}. Tes fichiers n’ont pas bougé, mais plus rien n’est préparé.`, kind: "ok" }]);
    }
    case "revert":
      return revert(s, args[0], head);
    case "branch": {
      const del = opts.find((o) => o === "-d" || o === "-D" || o === "--delete");
      if (del) {
        const b = args[0];
        if (!b || own(s.branches, b) === undefined) return fail(s, `La branche « ${b ?? ""} » n’existe pas.`);
        if (b === currentBranch(s)) return fail(s, `Tu es sur ${b} : change d’abord de branche.`, "Exemple : git switch main");
        if (del !== "-D" && !ancestors(s, head).has(s.branches[b]!)) return fail(s, `${b} contient des commits pas encore fusionnés ici.`, `Fusionne-la d’abord : git merge ${b}`);
        return ok({ ...s, branches: without(s.branches, b) }, [{ text: `Branche ${b} supprimée. Ses commits fusionnés restent.`, kind: "ok" }]);
      }
      if (args[0]) return newBranch(s, args[0], args[1], false);
      return ok(s, [
        ...Object.keys(s.branches).map((b): Line => (b === currentBranch(s) ? { text: `* ${b}`, kind: "ok" } : { text: `  ${b}` })),
        ...(opts.includes("-a") ? Object.keys(s.tracking).map((b): Line => ({ text: `  origin/${b}`, kind: "dim" })) : []),
      ]);
    }
    case "switch":
    case "checkout": {
      if (opts.some((o) => ["-c", "-b", "--create"].includes(o))) return args[0] ? newBranch(s, args[0], args[1], true) : fail(s, "Quel nom pour la branche ? Exemple : git switch -c menu");
      const t = args[0];
      if (!t) return fail(s, "Aller sur quelle branche ? Exemple : git switch main");
      if (t === currentBranch(s)) return ok(s, [{ text: `Tu es déjà sur ${t}.` }]);
      if (own(s.branches, t) !== undefined) return go(s, { branch: t }, s.branches[t]);
      if (own(s.tracking, t)) return go({ ...s, branches: { ...s.branches, [t]: s.tracking[t] } }, { branch: t }, s.tracking[t], s);
      if (sub === "checkout" && own(s.index, t) !== undefined) return git(s, ["restore", t]);
      const id = resolve(s, t);
      if (id && (sub === "checkout" || opts.includes("--detach"))) return go(s, { commit: id }, id);
      return fail(s, `La branche « ${t} » n’existe pas.`, `Pour la créer : git switch -c ${t}`);
    }
    case "merge": {
      if (opts.includes("--abort")) {
        if (!s.merging) return fail(s, "Il n’y a pas de fusion en pause.");
        const f = filesOf(s, head);
        const kept = Object.fromEntries(untracked(s).map((k) => [k, s.work[k]]));
        return ok({ ...s, merging: null, index: { ...f }, work: { ...kept, ...f } }, [{ text: "Fusion abandonnée : tout est comme avant.", kind: "ok" }]);
      }
      if (s.merging) return fail(s, "Une fusion est déjà en pause.", "Termine-la avec git add puis git commit, ou abandonne avec git merge --abort.");
      if (!args[0]) return fail(s, "Fusionner quelle branche ? Exemple : git merge menu");
      const id = resolve(s, args[0]);
      return id ? merge(s, id, args[0]) : fail(s, `La branche « ${args[0]} » n’existe pas.`, "git branch montre les branches.");
    }
    case "remote": {
      if (args[0] !== "add") return ok(s, s.origin ? [{ text: opts.includes("-v") ? `origin  ${s.remote!.url}` : "origin" }] : [{ text: "Aucun dépôt en ligne relié.", kind: "dim" }]);
      if (s.origin) return fail(s, "origin existe déjà pour ce dossier.");
      if (args[1] !== "origin" || !args[2] || !/^https:\/\/\S+$/.test(args[2])) return fail(s, "Il faut un nom et une adresse.", "Exemple : git remote add origin https://github.com/toi/guide");
      if (s.remote && args[2].replace(/\.git$/, "") !== s.remote.url) return fail(s, "Ce dépôt n’existe pas sur GitHub.", `Le tien est à l’adresse ${s.remote.url}`);
      return ok({ ...s, origin: true, remote: s.remote ?? { url: args[2].replace(/\.git$/, ""), branches: {}, prs: [] } });
    }
    default: {
      // push, pull, fetch
      if (!s.origin || !s.remote) return fail(s, "Ce dossier n’est relié à aucun dépôt en ligne.", "Relie-le : git remote add origin <adresse>");
      if (args[0] && args[0] !== "origin") return fail(s, `Je ne connais pas « ${args[0]} ».`, `Le dépôt en ligne s’appelle origin : git ${sub} origin ${args[0]}`);
      if (sub === "push") return push(s, args[1], opts);
      const { branches } = s.remote;
      const news = Object.keys(branches).filter((b) => own(s.tracking, b) !== branches[b]).map((b): Line => ({ text: `Nouveautés reçues sur origin/${b}`, kind: "ok" }));
      const got = { ...s, tracking: { ...s.tracking, ...branches } };
      if (sub === "fetch") return ok(got, news.length ? news : [{ text: "Rien de nouveau sur GitHub." }]);
      const b = args[1] ?? currentBranch(s);
      if (s.merging) return fail(s, "Une fusion est en pause : termine-la d’abord.");
      if (!b || !own(branches, b)) return fail(s, `La branche ${b ?? ""} n’existe pas encore sur GitHub.`);
      const r = merge(got, branches[b], `origin/${b}`);
      return r.error ? { ...r, state: s } : { ...r, out: [...news, ...r.out] };
    }
  }
}

function commit(s: GitState, a: string[], head: string | null): Result {
  const at = a.findIndex((x) => x === "-m" || x === "-am" || x === "--message");
  let msg = at >= 0 ? a[at + 1]?.trim().slice(0, 120) : undefined;
  if (!msg && s.merging && at < 0) msg = `Fusion de ${s.merging.name}`;
  if (!msg) return fail(s, "Il manque un message pour expliquer ce commit.", 'Exemple : git commit -m "Ajoute la page d’accueil"');
  if (at >= 0 && a.length > at + 2 && !a[at + 2].startsWith("-")) return fail(s, "Mets ton message entre guillemets.", `git commit -m "${a.slice(at + 1).join(" ")}"`);
  const all = a.some((o) => o === "-a" || o === "-am" || o === "--all");
  const t: GitState = all
    ? { ...s, index: Object.fromEntries(Object.entries(s.work).filter(([f]) => own(s.index, f) !== undefined || s.merging?.files.includes(f))), merging: s.merging && { ...s.merging, files: [] } }
    : s;
  if (t.merging?.files.length) return fail(s, `Il reste un conflit dans ${t.merging.files[0]}.`, "Ouvre le fichier, garde le bon texte, puis git add.");
  const marked = s.merging && Object.keys(t.index).find((f) => hasMarkers(t.index[f]));
  if (marked) return fail(s, `Il reste des marques de conflit (<<<<<<<) dans ${marked}.`, "Ouvre le fichier, enlève les trois lignes de marques, puis refais git add.");
  if (!staged(t).length && !s.merging)
    return fail(s, "Rien à enregistrer.", unstaged(s).length || untracked(s).length ? "Prépare d’abord tes changements avec git add." : "Tu n’as rien changé depuis le dernier commit.");
  if (s.order.length >= MAX_COMMITS) return fail(s, "Trop de commits dans cet exercice : recommence la mission.");
  const [c, id] = addCommit(t, msg, [...(head ? [head] : []), ...(s.merging ? [s.merging.commit] : [])], t.index);
  return ok({ ...moveHead(c, id), merging: null }, [{ text: `[${currentBranch(s) ?? "tête détachée"} ${id}] ${msg}`, kind: "ok" }, ...stat(filesOf(s, head), t.index)]);
}

function revert(s: GitState, ref: string | undefined, head: string | null): Result {
  const id = ref ? resolve(s, ref) : null;
  if (!id || !head) return fail(s, ref ? `Je ne trouve pas le commit « ${ref} ».` : "Quel commit ? Exemple : git revert HEAD", "git log --oneline montre les identifiants.");
  if (!isClean(s)) return fail(s, "Tu as des changements pas encore enregistrés.", "Fais d’abord un commit.");
  const c = s.commits[id];
  if (c.parents.length > 1) return fail(s, "Annuler une fusion est plus délicat : ce n’est pas possible dans cet exercice.");
  const before = filesOf(s, c.parents[0]);
  const now = { ...filesOf(s, head) };
  for (const { file } of changes(before, c.files)) {
    const then = own(c.files, file), cur = own(now, file), old = own(before, file);
    if (cur === then) {
      if (old === undefined) delete now[file];
      else now[file] = old;
      continue;
    }
    const r = diff3((then ?? "").split("\n"), (cur ?? "").split("\n"), (old ?? "").split("\n"), id);
    if (r.conflict) return fail(s, `Impossible d’annuler ce commit tout seul : ${file} a encore changé depuis, au même endroit.`);
    now[file] = r.text;
  }
  if (!changes(filesOf(s, head), now).length) return fail(s, "Ce commit est déjà annulé.");
  const work = place(s, now);
  if (!work) return overwrite(s);
  const [n, nid] = addCommit(s, `Annule « ${c.msg} »`, [head], now);
  return ok({ ...moveHead(n, nid), index: { ...now }, work }, [
    { text: `[${currentBranch(s) ?? "tête détachée"} ${nid}] Annule « ${c.msg} »`, kind: "ok" },
    { text: "L’ancien commit reste dans l’historique ; un nouveau commit fait l’inverse.", kind: "dim" },
  ]);
}

function newBranch(s: GitState, name: string, from: string | undefined, move: boolean): Result {
  if (badBranch(name)) return fail(s, `« ${name} » n’est pas un nom de branche possible.`, "Utilise des lettres, des chiffres et des tirets, sans espace.");
  if (own(s.branches, name) !== undefined) return fail(s, `La branche ${name} existe déjà.`, `Pour y aller : git switch ${name}`);
  const id = from ? resolve(s, from) : headCommit(s);
  if (!id) return from ? fail(s, `Je ne trouve pas « ${from} ».`) : fail(s, "Fais d’abord un premier commit : une branche part toujours d’un commit.");
  const next = { ...s, branches: { ...s.branches, [name]: id } };
  if (!move) return ok(next);
  if (from) return go(next, { branch: name }, id, s);
  return ok({ ...next, head: { branch: name } }, [{ text: `Nouvelle branche ${name} : tu es dessus.`, kind: "ok" }]);
}

/** Change de branche ou de commit, en gardant les changements en cours quand ils ne gênent pas. */
function go(s: GitState, head: GitState["head"], id: string | null, before = s): Result {
  if (s.merging) return fail(before, "Une fusion est en pause : termine-la, ou abandonne avec git merge --abort.");
  const from = filesOf(s, headCommit(s)), to = filesOf(s, id);
  const index = { ...to }, work = { ...to };
  for (const f of new Set([...Object.keys(from), ...Object.keys(s.index), ...Object.keys(s.work)])) {
    const i = own(s.index, f), w = own(s.work, f), a = own(from, f);
    if (i === a && w === a) continue;
    if (own(to, f) !== a) return fail(before, `Ton changement dans ${f} serait perdu en changeant de branche.`, "Enregistre-le d’abord avec git add puis git commit.");
    if (i === undefined) delete index[f];
    else index[f] = i;
    if (w === undefined) delete work[f];
    else work[f] = w;
  }
  return ok({ ...s, head, index, work }, "branch" in head
    ? [{ text: `Tu es maintenant sur la branche ${head.branch}.`, kind: "ok" }]
    : [{ text: `Tu regardes le projet comme il était dans ${id}.`, kind: "ok" }, { text: "Tête détachée : pour revenir au présent, git switch main.", kind: "dim" }]);
}

function push(s: GitState, asked: string | undefined, opts: string[]): Result {
  const b = asked ?? currentBranch(s);
  const mine = b ? own(s.branches, b) : undefined;
  if (!b || !mine) return fail(s, b ? `La branche ${b} n’a aucun commit à envoyer.` : "Tu n’es sur aucune branche.", "Vérifie avec git branch et git status.");
  const r = s.remote!;
  const theirs = own(r.branches, b);
  if (!own(s.tracking, b) && !asked) return fail(s, `La branche ${b} n’est pas encore reliée à GitHub.`, `La première fois : git push -u origin ${b}`);
  if (theirs === mine) return ok(s, [{ text: "Tout est déjà sur GitHub." }]);
  if (theirs && !ancestors(s, mine).has(theirs)) {
    const force = opts.some((o) => o.startsWith("--force") || o === "-f");
    return fail(s, force ? "Ici, l’envoi forcé est interdit : il effacerait le travail des autres." : "Envoi refusé : GitHub a des commits que tu n’as pas encore.", "Récupère-les avec git pull, puis recommence git push.");
  }
  return ok({ ...s, remote: { ...r, branches: { ...r.branches, [b]: mine } }, tracking: { ...s.tracking, [b]: mine } }, [{ text: `${b} est envoyée sur GitHub.`, kind: "ok" }]);
}

/** Les boutons du faux GitHub : `:pr ouvrir <branche>` et `:pr fusionner <branche>`. */
function pullRequest(s: GitState, [what, branch]: string[]): Result {
  const r = s.remote;
  const tip = r && branch ? own(r.branches, branch) : undefined;
  if (!r || !tip || branch === "main" || !r.branches.main) return fail(s, "Cette branche n’est pas sur GitHub.");
  const open = r.prs.find((p) => p.branch === branch && !p.merged);
  if (what === "ouvrir") {
    if (open) return fail(s, "Une demande est déjà ouverte pour cette branche.");
    if (ancestors(s, r.branches.main).has(tip)) return fail(s, "Cette branche n’apporte rien de nouveau à main.");
    return ok({ ...s, remote: { ...r, prs: [...r.prs, { branch, merged: false }] } }, [{ text: `Pull request ouverte : ${branch} → main`, kind: "ok" }]);
  }
  if (what !== "fusionner" || !open) return fail(s, "Aucune pull request ouverte pour cette branche.");
  // GitHub fait la fusion de son côté : on la joue dans une copie du dépôt, posée sur main.
  const f = filesOf(s, r.branches.main);
  const m = merge({ ...s, branches: { main: r.branches.main }, head: { branch: "main" }, index: { ...f }, work: { ...f }, merging: null }, tip, branch).state;
  if (m.merging) return fail(s, "GitHub ne peut pas fusionner : il y a un conflit avec main.", "Sur ton ordinateur : git pull origin main dans ta branche, règle le conflit, puis git push.");
  let next: GitState = { ...s, commits: m.commits, order: m.order };
  let main = m.branches.main!;
  // GitHub crée toujours un commit de fusion, même quand une avance rapide suffirait.
  if (main === tip) [next, main] = addCommit(next, `Fusion de ${branch}`, [r.branches.main, tip], filesOf(s, tip));
  return ok({ ...next, remote: { ...r, branches: { ...r.branches, main }, prs: r.prs.map((p) => (p === open ? { ...p, merged: true } : p)) } }, [
    { text: `${branch} est fusionnée dans main, sur GitHub.`, kind: "ok" },
    { text: "Ton ordinateur ne le sait pas encore : git switch main, puis git pull.", kind: "dim" },
  ]);
}

/** Rejoue des lignes depuis un état de départ. */
export const replay = (start: GitState, lines: string[]): GitState => lines.reduce((s, l) => run(s, l).state, start);
