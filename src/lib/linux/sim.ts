// Un petit Linux simulé (Ubuntu en français) pour le parcours Linux : fichiers, droits, utilisateurs, programmes, services, paquets,
// pare-feu, et un serveur qu'on rejoint par ssh. `run(état, ligne)` renvoie le nouvel état et ce qui s'affiche, sans toucher à
// l'ancien. Tout est déterministe (date comprise) : le serveur de KyaCode rejoue les lignes tapées pour vérifier une mission.
// Aucune expression régulière ne vient de l'élève (voir `matches`) : une recherche piégée bloquerait le serveur.
import type { Line } from "../git/sim";
import { compose } from "../docker/compose";
import { cloneDocker, docker, DockerError, published, type Docker, type Host, type Img } from "../docker/engine";
import { readApp } from "../docker/app";
import { cluster, kubectl } from "../docker/kube";

/** `d` : dossier ; `t` : texte ; `m` : droits (0o644) ; `u`, `g` : propriétaire et groupe ; `z` : taille en Mo d'un gros fichier. */
export type Node = { d?: true; t?: string; m: number; u: string; g: string; z?: number };
export type Proc = { pid: number; user: string; cpu: number; cmd: string; /** N'écoute que kill -9. */ stuck?: true };
export type Service = { active: boolean; enabled: boolean; /** La configuration lue au dernier démarrage. */ conf: string; log: string[] };
export type Machine = {
  host: string;
  fs: Record<string, Node>;
  users: Record<string, { home: string; groups: string[] }>;
  procs: Proc[];
  services: Record<string, Service>;
  installed: string[];
  listed: boolean;
  /** Paquets installés mais pas à jour. */
  old: string[];
  fw: { on: boolean; allow: string[] };
  cron: Record<string, string>;
  /** Place du disque, en Mo, et ce que prend le système. */
  disk: number;
  system: number;
  /** Seulement dans le parcours Docker : sans lui, les commandes docker et kubectl n'existent pas. */
  docker?: Docker;
};
type Seat = { machine: string; user: string; cwd: string; old: string };
export type LinuxState = { machines: Record<string, Machine>; /** Les connexions ouvertes : la dernière est celle où l'on est. */ seats: Seat[]; /** 0 si la dernière commande a réussi. */ code: number; /** Le registre d'images commun aux ordinateurs (parcours Docker). */ hub?: Record<string, Img> };
export type Result = { state: LinuxState; out: Line[]; error: boolean; open?: string };

const NOW = "déc. 24 10:00";
const TODAY = "2026-12-24";
const MAX_FILE = 4000;
const MAX_NODES = 200;
/** Le travail permis à une seule ligne : le serveur rejoue des lignes venues de n'importe qui. */
const MAX_WORK = 1_000_000;
const NOT_FOUND = "Aucun fichier ou dossier de ce nom";
const DENIED = "Permission non accordée";
const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined);

// ---------- fabriquer un ordinateur ----------
const dir = (u = "root", m = 0o755): Node => ({ d: true, m, u, g: u });
export const file = (t: string, u = "kya", m = 0o644, z?: number): Node => ({ t, m, u, g: u, ...(z ? { z } : {}) });
export const folder = (u = "kya", m = 0o755): Node => dir(u, m);
export const SSHD = "# Réglages du service ssh\nPort 22\nPermitRootLogin yes\nPasswordAuthentication yes\n";
export const NGINX = "events { }\nhttp {\n    server {\n        listen 80;\n        root /var/www/html;\n    }\n}\n";
const HELLO = "<h1>Bienvenue sur nginx !</h1>";
const FILES_OF: Record<string, Record<string, Node>> = {
  nginx: { "/etc/nginx": dir(), "/etc/nginx/nginx.conf": file(NGINX, "root"), "/var/www": dir(), "/var/www/html": dir(), "/var/www/html/index.html": file(HELLO, "root"), "/var/log/nginx": dir() },
};
const PACKAGES: Record<string, string> = { tree: "2.1.1", nginx: "1.24.0", ufw: "0.36.2", htop: "3.3.0", curl: "8.5.0", git: "2.43.0", python3: "3.12.3", fail2ban: "1.0.2" };

export function machine(host: string, users: string[], extra: Record<string, Node> = {}, more: Partial<Machine> = {}): Machine {
  const fs: Record<string, Node> = {
    "/": dir(), "/home": dir(), "/root": dir("root", 0o700), "/etc": dir(), "/etc/ssh": dir(), "/var": dir(), "/var/log": dir(), "/srv": dir(), "/tmp": dir("root", 0o777),
    "/etc/hostname": file(host, "root"), "/etc/os-release": file('NAME="Ubuntu"\nVERSION="24.04 LTS"', "root"), "/etc/ssh/sshd_config": file(SSHD, "root"),
  };
  const m: Machine = {
    host, fs, users: { root: { home: "/root", groups: ["root"] } }, installed: ["curl", "ufw", "python3"], listed: false, old: [], fw: { on: false, allow: [] }, cron: {}, disk: 20_000, system: 5200,
    procs: [{ pid: 1, user: "root", cpu: 0, cmd: "/sbin/init" }, { pid: 612, user: "root", cpu: 0, cmd: "/usr/sbin/cron" }],
    services: { ssh: { active: true, enabled: true, conf: SSHD, log: [] }, cron: { active: true, enabled: true, conf: "", log: [] } },
    ...more,
  };
  for (const u of users) addUser(m, u, true);
  // Les dossiers au-dessus d'un fichier donné existent toujours.
  for (const [p, n] of Object.entries(extra)) {
    for (let i = p.indexOf("/", 1); i > 0; i = p.indexOf("/", i + 1)) fs[p.slice(0, i)] ??= dir(n.u);
    fs[p] = n;
  }
  return m;
}
function addUser(m: Machine, name: string, admin = false) {
  m.users[name] = { home: `/home/${name}`, groups: admin ? [name, "sudo"] : [name] };
  m.fs[`/home/${name}`] = dir(name, 0o750);
}
export function addPackage(m: Machine, name: string) {
  if (!m.installed.includes(name)) m.installed.push(name);
  for (const [p, n] of Object.entries(FILES_OF[name] ?? {})) m.fs[p] ??= { ...n };
  if (name === "nginx" || name === "fail2ban") m.services[name] ??= { active: true, enabled: true, conf: m.fs["/etc/nginx/nginx.conf"]?.t ?? "", log: [] };
}
/** `where` : l'ordinateur et la personne au départ. */
export const boot = (machines: Record<string, Machine>, where = "pc", user = "kya"): LinuxState => {
  const home = machines[where].users[user].home;
  return { machines, seats: [{ machine: where, user, cwd: home, old: home }], code: 0 };
};

// ---------- lecture (missions et affichage) ----------
export const seat = (s: LinuxState) => s.seats[s.seats.length - 1];
export const here = (s: LinuxState) => s.machines[seat(s).machine];
export const at = (s: LinuxState, path: string, m = "pc"): Node | undefined => own(s.machines[m].fs, path);
export const textAt = (s: LinuxState, path: string, m = "pc"): string | null => at(s, path, m)?.t ?? null;
export const usedDisk = (m: Machine) => Math.min(m.disk, m.system + Object.values(m.fs).reduce((n, f) => n + (f.z ?? 0), 0));
/** Le chemin court d'une invite : ~ pour le dossier personnel. */
export function promptOf(s: LinuxState): string {
  const { user, cwd } = seat(s);
  const m = here(s);
  const home = m.users[user].home;
  return `${user}@${m.host}:${cwd === home ? "~" : cwd.startsWith(`${home}/`) ? `~${cwd.slice(home.length)}` : cwd}${user === "root" ? "#" : "$"}`;
}
export const modeText = (n: Node) => (n.d ? "d" : "-") + [6, 3, 0].map((k) => ((n.m >> k) & 4 ? "r" : "-") + ((n.m >> k) & 2 ? "w" : "-") + ((n.m >> k) & 1 ? "x" : "-")).join("");
const children = (m: Machine, p: string) => {
  const base = p === "/" ? "/" : `${p}/`;
  return Object.keys(m.fs).filter((k) => k !== "/" && k.startsWith(base) && !k.slice(base.length).includes("/")).map((k) => k.slice(base.length)).sort((a, b) => a.localeCompare(b, "fr"));
};
export const listing = (s: LinuxState): { name: string; node: Node }[] => {
  const { cwd } = seat(s);
  return children(here(s), cwd).map((name) => ({ name, node: here(s).fs[cwd === "/" ? `/${name}` : `${cwd}/${name}`] }));
};
/** Une page demandée au serveur web de cette machine. */
export function web(m: Machine, outside: boolean): { status: number; body: string } | null {
  if (!m.services.nginx?.active) return null;
  if (outside && m.fw.on && !m.fw.allow.includes("80")) return null;
  const root = /root\s+(\S+);/.exec(m.services.nginx.conf)?.[1] ?? "/var/www/html";
  const page = own(m.fs, `${root}/index.html`);
  if (!page) return { status: 404, body: "<h1>404 Not Found</h1>" };
  return page.m & 4 ? { status: 200, body: page.t ?? "" } : { status: 403, body: "<h1>403 Forbidden</h1>" };
}

// ---------- la ligne de commande ----------
type Word = { v: string; quoted: boolean };
type Token = Word | { op: string };
class Oops extends Error {}
const cloneAll = <T extends object>(o: Record<string, T>, copy: (x: T) => T = (x) => ({ ...x })) => Object.fromEntries(Object.entries(o).map(([k, x]) => [k, copy(x)]));
/** Copie de l'état : les textes sont partagés, pas recopiés (structuredClone les doublait à chaque ligne). */
export const clone = (s: LinuxState): LinuxState => ({
  code: s.code,
  seats: s.seats.map((x) => ({ ...x })),
  machines: cloneAll(s.machines, (m) => ({ ...m, fs: cloneAll(m.fs), users: cloneAll(m.users, (u) => ({ ...u, groups: [...u.groups] })), procs: [...m.procs], services: cloneAll(m.services, (x) => ({ ...x, log: [...x.log] })), installed: [...m.installed], old: [...m.old], fw: { ...m.fw, allow: [...m.fw.allow] }, cron: { ...m.cron }, ...(m.docker && { docker: cloneDocker(m.docker) }) })),
  ...(s.hub && { hub: { ...s.hub } }),
});
function charge(sh: Sh, work: number) {
  if ((sh.budget.work -= work) < 0) throw new Oops("Trop de travail d’un coup pour ce Linux simulé.");
}

/** Découpe une ligne en mots et en signes (|, &&, ||, ;, >, >>). */
export function tokens(line: string, get: (name: string) => string): Token[] {
  const out: Token[] = [];
  let cur: Word | null = null;
  const add = (c: string, quoted = false) => { cur ??= { v: "", quoted: false }; cur.v += c; cur.quoted ||= quoted; };
  const end = () => { if (cur) out.push(cur); cur = null; };
  const variable = (i: number, quoted: boolean): number => {
    const sub = /^\$\(date(?: \+(\S+?))?\)/.exec(line.slice(i));
    if (sub) { add(sub[1] === "%F" || !sub[1] ? TODAY : TODAY.replace(/-/g, ""), quoted); return i + sub[0].length - 1; }
    if (line.startsWith("$(pwd)", i)) { add(get("PWD"), quoted); return i + 5; }
    const name = /^\$(\w+|\?)/.exec(line.slice(i));
    if (!name) { add("$", quoted); return i; }
    add(get(name[1]), quoted);
    return i + name[0].length - 1;
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "'" || c === '"') {
      const close = line.indexOf(c, i + 1);
      if (close < 0) throw new Oops(`Il manque un guillemet ${c} pour fermer le texte.`);
      add("", true);
      for (i++; i < close; i++) if (c === '"' && line[i] === "$") i = variable(i, true); else add(line[i], true);
      i = close;
    } else if (c === "\\" && i + 1 < line.length) add(line[++i], true);
    else if (c === "$") i = variable(i, false);
    else if (/\s/.test(c)) end();
    else if (c === "#" && !cur) break;
    else if ("|&;><".includes(c)) {
      const two = line.slice(i, i + 2);
      const op = ["||", "&&", ">>"].includes(two) ? two : c;
      if (op === ">" && (cur as Word | null)?.v === "2") throw new Oops("Rediriger les erreurs (2>) n’est pas simulé ici.");
      if (two === "<<") throw new Oops("Écrire plusieurs lignes avec << n’est pas simulé ici : utilise nano.");
      if (op === "&") throw new Oops("Lancer un programme en arrière-plan (&) n’est pas simulé ici.");
      end();
      out.push({ op });
      i += op.length - 1;
    } else add(c);
  }
  end();
  return out;
}

/** « * » et « ? » comme dans le terminal, sans expression régulière. */
export function glob(pattern: string, text: string): boolean {
  let p = 0, t = 0, star = -1, mark = 0;
  while (t < text.length) {
    if (p < pattern.length && pattern[p] === "*") { star = p++; mark = t; }
    else if (p < pattern.length && (pattern[p] === "?" || pattern[p] === text[t])) { p++; t++; }
    else if (star >= 0) { p = star + 1; t = ++mark; }
    else return false;
  }
  while (pattern[p] === "*") p++;
  return p === pattern.length;
}
/** grep : texte simple, avec ^ (début), $ (fin) et .* (n'importe quoi). */
export function matches(pattern: string, line: string): boolean {
  const start = pattern.startsWith("^"), stop = pattern.endsWith("$");
  const parts = pattern.slice(start ? 1 : 0, stop ? -1 : undefined).split(".*");
  let from = 0;
  for (let i = 0; i < parts.length; i++) {
    const last = i === parts.length - 1;
    const k = i === 0 && start ? (line.startsWith(parts[0]) ? 0 : -1) : last && stop ? (line.endsWith(parts[i]) ? line.length - parts[i].length : -1) : line.indexOf(parts[i], from);
    if (k < from) return false;
    if (last && stop && k + parts[i].length !== line.length) return false;
    from = k + parts[i].length;
  }
  return true;
}

// ---------- les commandes ----------
type Io = { out: string; err: string; code: number; open?: string };
const ok = (out = ""): Io => ({ out, err: "", code: 0 });
const no = (err: string, code = 1, out = ""): Io => ({ out, err, code });
type Sh = { s: LinuxState; m: Machine; user: string; root: boolean; budget: { n: number; work: number }; depth: number };
type Cmd = (sh: Sh, a: string[], input: string | null) => Io;

const lines = (t: string) => (t === "" ? [] : t.replace(/\n$/, "").split("\n"));
const parent = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";
const name = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const join = (d: string, n: string) => (d === "/" ? `/${n}` : `${d}/${n}`);
export function resolve(cwd: string, home: string, p: string): string {
  const full = p === "~" || p.startsWith("~/") ? home + p.slice(1) : p.startsWith("/") ? p : `${cwd}/${p}`;
  const parts: string[] = [];
  for (const x of full.split("/")) if (x === "..") parts.pop(); else if (x && x !== ".") parts.push(x);
  return `/${parts.join("/")}`;
}
const abs = (sh: Sh, p: string) => resolve(seat(sh.s).cwd, sh.m.users[seat(sh.s).user].home, p);
function may(sh: Sh, n: Node, bit: 4 | 2 | 1): boolean {
  if (sh.user === "root") return bit !== 1 || !!n.d || (n.m & 0o111) !== 0;
  const shift = n.u === sh.user ? 6 : sh.m.users[sh.user].groups.includes(n.g) ? 3 : 0;
  return ((n.m >> shift) & bit) !== 0;
}
/** Peut-on traverser tous les dossiers au-dessus ? */
function reach(sh: Sh, p: string): boolean {
  for (let d = parent(p); ; d = parent(d)) {
    const n = own(sh.m.fs, d);
    if (n && !(n.d && may(sh, n, 1))) return false;
    if (d === "/") return true;
  }
}
/** Le nœud, ou l'erreur à afficher. */
function find(sh: Sh, p: string, bit?: 4 | 2 | 1): Node | string {
  const path = abs(sh, p);
  if (!reach(sh, path)) return DENIED;
  const n = own(sh.m.fs, path);
  if (!n) return NOT_FOUND;
  return bit && !may(sh, n, bit) ? DENIED : n;
}
/** Écrit un fichier (créé s'il n'existe pas) ; rend une erreur ou null. */
function write(sh: Sh, p: string, text: string, append = false): string | null {
  const path = abs(sh, p);
  const n = own(sh.m.fs, path);
  charge(sh, text.length);
  if (!reach(sh, path)) return DENIED;
  if (path.length > 250) return "Nom de fichier trop long";
  if (n?.d) return "est un dossier";
  const next = append && n?.t ? `${n.t}${n.t.endsWith("\n") ? "" : "\n"}${text}` : text;
  if (next.length > MAX_FILE) return "Fichier trop gros pour ce Linux simulé";
  if (n) {
    if (!may(sh, n, 2)) return DENIED;
    n.t = next;
    if (!append) delete n.z;
    return null;
  }
  const up = own(sh.m.fs, parent(path));
  if (!up) return NOT_FOUND;
  if (!up.d) return "N’est pas un dossier";
  if (!may(sh, up, 2)) return DENIED;
  if (Object.keys(sh.m.fs).length >= MAX_NODES) return "Plus de place : trop de fichiers pour ce Linux simulé";
  sh.m.fs[path] = { t: next, m: 0o644, u: sh.user, g: sh.user };
  return null;
}
/** Sépare les options (« -la », « --help ») du reste. */
function opts(a: string[]) {
  const f = new Set<string>(), rest: string[] = [];
  for (const x of a) if (/^-[a-zA-Z]+$/.test(x)) for (const c of x.slice(1)) f.add(c); else if (x.startsWith("--")) f.add(x); else rest.push(x);
  return { f, rest };
}
const below = (m: Machine, p: string) => Object.keys(m.fs).filter((k) => k === p || k.startsWith(p === "/" ? "/" : `${p}/`)).sort();
const size = (n: Node) => (n.d ? 4096 : n.z ? n.z * 1_048_576 : new TextEncoder().encode(n.t ?? "").length);
const human = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1).replace(".", ",")}G` : `${Math.round(mb)}M`);

/** Lit les fichiers donnés, ou ce qui arrive par le tube. */
function read(sh: Sh, cmd: string, files: string[], input: string | null): { list: { name: string; text: string }[]; err: string } {
  if (!files.length) return input === null ? { list: [], err: `${cmd} : donne le nom d’un fichier, ou place la commande après un tube |` } : (charge(sh, input.length), { list: [{ name: "", text: input }], err: "" });
  const list: { name: string; text: string }[] = [], bad: string[] = [];
  for (const p of files) {
    const n = find(sh, p, 4);
    if (typeof n === "string") bad.push(`${cmd}: ${p}: ${n}`);
    else if (n.d) bad.push(`${cmd}: ${p}: est un dossier`);
    else charge(sh, n.t?.length ?? 0);
    if (typeof n !== "string" && !n.d) list.push({ name: p, text: n.t?.startsWith("\u0000tar") ? "(données compressées, illisibles)" : (n.t ?? "") });
  }
  return { list, err: bad.join("\n") };
}
const filter = (cmd: string, fn: (l: string[], sh: Sh) => string[]): Cmd => (sh, a, input) => {
  const r = read(sh, cmd, a, input);
  return { out: fn(r.list.flatMap((x) => lines(x.text)), sh).join("\n"), err: r.err, code: r.err ? 1 : 0 };
};
const needRoot = (sh: Sh, msg: string): Io | null => (sh.user === "root" ? null : no(msg));

/** nginx refuse de démarrer si sa configuration est mauvaise. */
function nginxProblem(conf: string): string | null {
  let depth = 0;
  for (const [i, raw] of lines(conf).entries()) {
    const l = raw.replace(/#.*/, "").trim();
    if (!l) continue;
    if (!/[;{}]$/.test(l)) return `nginx: [emerg] directive "${l.split(/\s+/)[0]}" is not terminated by ";" in /etc/nginx/nginx.conf:${i + 1}`;
    for (const c of l) depth += c === "{" ? 1 : c === "}" ? -1 : 0;
    if (depth < 0) return `nginx: [emerg] unexpected "}" in /etc/nginx/nginx.conf:${i + 1}`;
  }
  return depth ? `nginx: [emerg] unexpected end of file, expecting "}" in /etc/nginx/nginx.conf:${lines(conf).length}` : null;
}
const confOf = (m: Machine, s: string) => own(m.fs, { ssh: "/etc/ssh/sshd_config", nginx: "/etc/nginx/nginx.conf" }[s] ?? "")?.t ?? "";
const portOf = (w: string) => ({ openssh: "22", ssh: "22", http: "80", "nginx http": "80", https: "443", "nginx https": "443" })[w.toLowerCase()] ?? /^(\d{1,5})(\/tcp)?$/.exec(w)?.[1] ?? null;
const target = (sh: Sh, h: string) => Object.entries(sh.s.machines).find(([k, m]) => k === h || m.host === h || (k === "serveur" && h === "203.0.113.10"));

const COMMANDS: Record<string, Cmd> = {
  help: (sh) => ok([...(sh.m.docker ? ["Docker : docker  docker compose  kubectl (« docker help » les montre)"] : []), "Se déplacer : pwd  ls  cd  tree", "Fichiers : cat  nano  touch  mkdir  cp  mv  rm  rmdir  tar", "Chercher : grep  find  head  tail  wc  sort  uniq  |  >  >>", "Droits : whoami  id  chmod  chown  sudo  adduser  usermod  su", "Programmes : ps  top  kill  apt  systemctl  journalctl  crontab", "Machine et réseau : df  du  free  hostname  ssh  ssh-keygen  ssh-copy-id  scp  exit  ufw  curl", "« man commande » explique une commande. « clear » vide l’écran."].join("\n")),
  man: (_sh, a) => (own(MAN, a[0] ?? "") ? ok(MAN[a[0]]) : no(a[0] ? `Aucune entrée de manuel pour ${a[0]}` : "Quelle page de manuel voulez-vous ? Exemple : man ls")),
  pwd: (sh) => ok(seat(sh.s).cwd),
  whoami: (sh) => ok(sh.user),
  hostname: (sh) => ok(sh.m.host),
  date: (_sh, a) => ok(a[0] === "+%F" ? TODAY : "jeu. 24 déc. 2026 10:00:00 WAT"),
  uptime: () => ok(" 10:00:00 up 12 days,  3:41,  1 user,  load average: 0,08, 0,03, 0,01"),
  echo: (_sh, a) => ok(a[0] === "-n" ? a.slice(1).join(" ") : a.join(" ")),
  id: (sh, a) => {
    const u = a[0] ?? sh.user, x = own(sh.m.users, u);
    return x ? ok(`utilisateur=${u} groupes=${x.groups.join(",")}`) : no(`id: « ${u} » : utilisateur inexistant`);
  },
  groups: (sh, a) => { const x = own(sh.m.users, a[0] ?? sh.user); return x ? ok(x.groups.join(" ")) : no(`groups: « ${a[0]} » : utilisateur inexistant`); },

  ls: (sh, a) => {
    const { f, rest } = opts(a);
    const bad: string[] = [], blocks: string[] = [], files: string[] = [];
    const row = (n: Node, label: string) => (f.has("l") ? `${modeText(n)} ${n.u.padEnd(9)} ${n.g.padEnd(9)} ${(f.has("h") && size(n) > 9999 ? human(size(n) / 1_048_576) : String(size(n))).padStart(6)} ${NOW} ${label}` : label);
    const show = (rows: string[]) => rows.join(f.has("l") || f.has("1") ? "\n" : "  ");
    for (const p of rest.length ? rest : ["."]) {
      const n = find(sh, p);
      if (typeof n === "string") { bad.push(`ls: impossible d’accéder à '${p}': ${n}`); continue; }
      if (!n.d || f.has("d")) { files.push(row(n, p)); continue; }
      if (!may(sh, n, 4)) { bad.push(`ls: impossible d’ouvrir le répertoire '${p}': ${DENIED}`); continue; }
      const path = abs(sh, p);
      const rows = children(sh.m, path).filter((c) => f.has("a") || f.has("A") || c[0] !== ".").map((c) => { const x = sh.m.fs[join(path, c)]; return row(x, c + (x.d && !f.has("l") ? "/" : "")); });
      if (f.has("a")) rows.unshift(row(n, "."), row(sh.m.fs[parent(path)], ".."));
      blocks.push((rest.length > 1 ? `${p} :\n` : "") + show(rows));
    }
    if (files.length) blocks.unshift(show(files));
    return { out: blocks.filter(Boolean).join("\n"), err: bad.join("\n"), code: bad.length ? 2 : 0 };
  },
  cd: (sh, a) => {
    const me = seat(sh.s);
    if (a.length > 1) return no("bash: cd: trop d’arguments");
    const to = a[0] === "-" ? me.old : abs(sh, a[0] ?? "~");
    const n = find(sh, to);
    if (typeof n === "string") return no(`bash: cd: ${a[0]}: ${n}`);
    if (!n.d) return no(`bash: cd: ${a[0]}: N’est pas un dossier`);
    if (!may(sh, n, 1)) return no(`bash: cd: ${a[0]}: ${DENIED}`);
    [me.old, me.cwd] = [me.cwd, to];
    return ok(a[0] === "-" ? to : "");
  },
  tree: (sh, a) => {
    const top = abs(sh, a[0] ?? ".");
    const n = find(sh, top, 4);
    if (typeof n === "string") return no(`${a[0]}  [${n}]`);
    const out = [a[0] ?? "."];
    const walk = (p: string, pad: string) => {
      const kids = children(sh.m, p).filter((c) => c[0] !== ".");
      kids.forEach((c, i) => {
        const end = i === kids.length - 1, x = join(p, c);
        out.push(`${pad}${end ? "└── " : "├── "}${c}`);
        if (sh.m.fs[x].d && may(sh, sh.m.fs[x], 4)) walk(x, pad + (end ? "    " : "│   "));
      });
    };
    walk(top, "");
    return ok(out.join("\n"));
  },

  cat: (sh, a, input) => { const r = read(sh, "cat", opts(a).rest, input); return { out: r.list.map((x) => x.text.replace(/\n$/, "")).join("\n"), err: r.err, code: r.err ? 1 : 0 }; },
  less: (sh, a, input) => COMMANDS.cat(sh, a, input),
  touch: (sh, a) => {
    if (!a.length) return no("touch: opérande de fichier manquant");
    const bad = a.flatMap((p) => { if (own(sh.m.fs, abs(sh, p))) return []; const e = write(sh, p, ""); return e ? [`touch: impossible de faire un touch '${p}': ${e}`] : []; });
    return bad.length ? no(bad.join("\n")) : ok();
  },
  mkdir: (sh, a) => {
    const { f, rest } = opts(a);
    if (!rest.length) return no("mkdir: opérande manquant");
    const bad: string[] = [];
    for (const p of rest) {
      const path = abs(sh, p);
      const todo = [path];
      if (f.has("p")) while (!own(sh.m.fs, parent(todo[0]))) todo.unshift(parent(todo[0]));
      const there = own(sh.m.fs, path);
      if (there) { if (!f.has("p") || !there.d) bad.push(`mkdir: impossible de créer le répertoire « ${p} »: Le fichier existe`); continue; }
      for (const d of todo) {
        const up = own(sh.m.fs, parent(d));
        const e = d.length > 250 ? "Nom de fichier trop long" : !up ? NOT_FOUND : !up.d ? "N’est pas un dossier" : !reach(sh, d) || !may(sh, up, 2) ? DENIED : Object.keys(sh.m.fs).length >= MAX_NODES ? "Plus de place" : null;
        if (e) { bad.push(`mkdir: impossible de créer le répertoire « ${p} »: ${e}`); break; }
        sh.m.fs[d] = dir(sh.user);
      }
    }
    return bad.length ? no(bad.join("\n")) : ok();
  },
  rmdir: (sh, a) => {
    const p = abs(sh, a[0] ?? "");
    const n = a[0] ? find(sh, a[0]) : "opérande manquant";
    if (typeof n === "string") return no(`rmdir: ${a[0] ? `échec de suppression de '${a[0]}': ` : ""}${n}`);
    if (!n.d) return no(`rmdir: échec de suppression de '${a[0]}': N’est pas un dossier`);
    if (children(sh.m, p).length) return no(`rmdir: échec de suppression de '${a[0]}': Le dossier n’est pas vide`);
    return COMMANDS.rm(sh, ["-r", a[0]], null);
  },
  rm: (sh, a) => {
    const { f, rest } = opts(a);
    if (!rest.length) return f.has("f") ? ok() : no("rm: opérande manquant");
    const bad: string[] = [];
    for (const p of rest) {
      const path = abs(sh, p), n = find(sh, p);
      if (typeof n === "string") { if (!(f.has("f") && n === NOT_FOUND)) bad.push(`rm: impossible de supprimer '${p}': ${n}`); continue; }
      if (n.d && !f.has("r") && !f.has("R")) { bad.push(`rm: impossible de supprimer '${p}': est un dossier`); continue; }
      if (path === "/" || seat(sh.s).cwd === path || seat(sh.s).cwd.startsWith(`${path}/`)) { bad.push(path === "/" ? "rm: il est dangereux d’opérer récursivement sur '/'" : `rm: tu es dans '${p}' : sors-en d’abord avec cd ..`); continue; }
      if (!may(sh, sh.m.fs[parent(path)], 2)) { bad.push(`rm: impossible de supprimer '${p}': ${DENIED}`); continue; }
      for (const k of below(sh.m, path)) delete sh.m.fs[k];
    }
    return bad.length ? no(bad.join("\n")) : ok();
  },
  cp: (sh, a) => copy(sh, "cp", a),
  mv: (sh, a) => copy(sh, "mv", a),
  nano: (sh, a) => {
    if (!a[0]) return no("nano : donne le nom du fichier à ouvrir. Exemple : nano notes.txt");
    const n = find(sh, a[0]);
    if (typeof n !== "string" && n.d) return no(`nano : ${a[0]} est un dossier`);
    if (n === DENIED || (typeof n !== "string" && !may(sh, n, 4))) return no(`nano : ${a[0]} : ${DENIED}`);
    return { ...ok(), open: `${sh.root ? "sudo " : ""}${abs(sh, a[0])}` };
  },

  head: (sh, a, i) => some(sh, "head", a, i, (l, n) => l.slice(0, n)),
  tail: (sh, a, i) => some(sh, "tail", a, i, (l, n) => (n ? l.slice(-n) : [])),
  wc: (sh, a, input) => {
    const { f, rest } = opts(a);
    const r = read(sh, "wc", rest, input);
    const out = r.list.map((x) => {
      const n = [lines(x.text).length, x.text.split(/\s+/).filter(Boolean).length, x.text.length];
      return [f.has("l") ? n[0] : f.has("w") ? n[1] : f.has("c") ? n[2] : n.join(" "), x.name].join(" ").trim();
    });
    return { out: out.join("\n"), err: r.err, code: r.err ? 1 : 0 };
  },
  sort: (sh, a, input) => {
    const { f, rest } = opts(a);
    return filter("sort", (l) => {
      const num = (x: string) => parseFloat(x.trim()) || 0;
      const out = [...l].sort((x, y) => (f.has("n") ? num(x) - num(y) : 0) || x.localeCompare(y, "fr"));
      if (f.has("r")) out.reverse();
      return f.has("u") ? [...new Set(out)] : out;
    })(sh, rest, input);
  },
  uniq: (sh, a, input) => {
    const { f, rest } = opts(a);
    return filter("uniq", (l) => {
      const out: [string, number][] = [];
      for (const x of l) if (out.length && out[out.length - 1][0] === x) out[out.length - 1][1]++; else out.push([x, 1]);
      return out.filter(([, n]) => !f.has("d") || n > 1).map(([x, n]) => (f.has("c") ? `${String(n).padStart(7)} ${x}` : x));
    })(sh, rest, input);
  },
  grep: (sh, a, input) => {
    const { f, rest } = opts(a);
    const [pattern, ...files] = rest;
    if (pattern === undefined) return no("Usage : grep [OPTION]... MOTIF [FICHIER]...", 2);
    const deep = f.has("r") || f.has("R");
    const list = deep ? (files.length ? files : ["."]).flatMap((p) => below(sh.m, abs(sh, p)).filter((k) => !sh.m.fs[k].d).map((k) => (p === "." ? k.slice(abs(sh, p).length + 1) : p + k.slice(abs(sh, p).length)))) : files;
    const r = read(sh, "grep", list, input);
    const low = (x: string) => (f.has("i") ? x.toLowerCase() : x);
    const wanted = low(pattern).split(f.has("E") ? "|" : "\\|");
    const many = r.list.length > 1 || deep;
    charge(sh, wanted.length * r.list.reduce((t, x) => t + x.text.length, 0));
    const out: string[] = [];
    let hits = 0;
    for (const x of r.list) {
      const found = lines(x.text).map((l, i) => ({ l, i })).filter(({ l }) => wanted.some((w) => matches(w, low(l))) !== f.has("v"));
      hits += found.length;
      if (f.has("l")) { if (found.length) out.push(x.name); }
      else if (f.has("c")) out.push(`${many ? `${x.name}:` : ""}${found.length}`);
      else for (const { l, i } of found) out.push(`${many ? `${x.name}:` : ""}${f.has("n") ? `${i + 1}:` : ""}${l}`);
    }
    return { out: out.join("\n"), err: r.err, code: r.err ? 2 : hits ? 0 : 1 };
  },
  find: (sh, a) => {
    const from = a[0] && a[0][0] !== "-" ? a[0] : ".";
    let pattern = "*", type = "", fold = false;
    for (let i = from === a[0] ? 1 : 0; i < a.length; i += 2) {
      if (a[i] === "-name" || a[i] === "-iname") { pattern = a[i + 1] ?? "*"; fold = a[i] === "-iname"; }
      else if (a[i] === "-type") type = a[i + 1] ?? "";
      else return no(`find: option inconnue ici : ${a[i]}. Utilise -name "motif" ou -type f.`);
    }
    const top = abs(sh, from), n = find(sh, from);
    if (typeof n === "string") return no(`find: '${from}': ${n}`);
    charge(sh, Object.keys(sh.m.fs).length * (pattern.length + 1) * 20);
    const bad: string[] = [], out: string[] = [];
    const low = (x: string) => (fold ? x.toLowerCase() : x);
    const walk = (p: string) => {
      const x = sh.m.fs[p];
      const label = p === top ? from : `${from === "/" ? "" : from.replace(/\/$/, "")}${p.slice(top === "/" ? 0 : top.length)}`;
      if (glob(low(pattern), low(p === top ? name(from) || from : name(p))) && (!type || (type === "d") === !!x.d)) out.push(label);
      if (!x.d) return;
      if (!may(sh, x, 4) || !may(sh, x, 1)) { bad.push(`find: '${label}': ${DENIED}`); return; }
      for (const c of children(sh.m, p)) walk(join(p, c));
    };
    walk(top);
    return { out: out.join("\n"), err: bad.join("\n"), code: bad.length ? 1 : 0 };
  },

  chmod: (sh, a) => {
    const deep = a[0] === "-R";
    const [mode, ...files] = deep ? a.slice(1) : a;
    if (!files.length) return no("chmod: opérande manquant. Exemple : chmod 600 secret.txt");
    const change = (n: Node): number | null => {
      if (/^0?[0-7]{3}$/.test(mode)) return parseInt(mode, 8);
      let m = n.m;
      for (const part of mode.split(",")) {
        const x = /^([ugoa]*)([+\-=])([rwx]*)$/.exec(part);
        if (!x) return null;
        const bits = [...x[3]].reduce((v, c) => v | { r: 4, w: 2, x: 1 }[c as "r"], 0);
        for (const w of x[1] === "" || x[1].includes("a") ? "ugo" : x[1]) { const k = { u: 6, g: 3, o: 0 }[w as "u"]; m = x[2] === "+" ? m | (bits << k) : x[2] === "-" ? m & ~(bits << k) : (m & ~(7 << k)) | (bits << k); }
      }
      return m;
    };
    const bad: string[] = [];
    for (const p of files) {
      const n = find(sh, p);
      if (typeof n === "string") { bad.push(`chmod: impossible d’accéder à '${p}': ${n}`); continue; }
      for (const k of deep ? below(sh.m, abs(sh, p)) : [abs(sh, p)]) {
        const x = sh.m.fs[k], v = change(x);
        if (v === null) return no(`chmod: mode incorrect : « ${mode} »`);
        if (sh.user !== "root" && x.u !== sh.user) bad.push(`chmod: modification des droits de '${p}': Opération non permise`); else x.m = v;
      }
    }
    return bad.length ? no(bad.join("\n")) : ok();
  },
  chown: (sh, a) => {
    const deep = a[0] === "-R";
    const [who, ...files] = deep ? a.slice(1) : a;
    if (!files.length) return no("chown: opérande manquant. Exemple : sudo chown kya fichier");
    const [u, g] = who.split(":");
    if (u && !own(sh.m.users, u)) return no(`chown: utilisateur incorrect: « ${who} »`);
    if (g && !own(sh.m.users, g) && g !== "sudo" && g !== "www-data") return no(`chown: groupe incorrect: « ${who} »`);
    for (const p of files) {
      const n = find(sh, p);
      if (typeof n === "string") return no(`chown: impossible d’accéder à '${p}': ${n}`);
      if (sh.user !== "root") return no(`chown: modification du propriétaire de '${p}': Opération non permise`);
      for (const k of deep ? below(sh.m, abs(sh, p)) : [abs(sh, p)]) { if (u) sh.m.fs[k].u = u; if (g || who.endsWith(":")) sh.m.fs[k].g = g || u; }
    }
    return ok();
  },
  sudo: (sh, a) => {
    if (!a.length) return no("Usage : sudo commande");
    if (sh.user !== "root" && !sh.m.users[sh.user].groups.includes("sudo")) return no(`${sh.user} n’apparaît pas dans le fichier sudoers.`);
    if (a[0] === "cd") return no("sudo: cd : commande introuvable");
    if (a[0] === "-i" || a[0] === "su") { sit(sh, "root"); return ok(); }
    return call({ ...sh, user: "root", root: true }, a, null);
  },
  su: (sh, a) => {
    const u = a.filter((x) => x !== "-")[0] ?? "root";
    if (!own(sh.m.users, u)) return no(`su: l’utilisateur ${u} n’existe pas`);
    if (sh.user !== "root") return no("su: Échec d’authentification. Essaie avec sudo : sudo su, ou sudo -i.");
    sit(sh, u);
    return ok();
  },
  adduser: (sh, a) => {
    const denied = needRoot(sh, "adduser : Seul root peut ajouter un utilisateur ou un groupe au système.");
    if (denied) return denied;
    const u = opts(a).rest[0] ?? "";
    if (!/^[a-z][a-z0-9_-]{0,20}$/.test(u)) return no("adduser : donne un nom en minuscules, sans espace ni accent.");
    if (own(sh.m.users, u)) return no(`adduser : L’utilisateur « ${u} » existe déjà.`);
    if (Object.keys(sh.m.users).length > 12) return no("adduser : trop de comptes pour ce Linux simulé.");
    addUser(sh.m, u);
    return ok(`Ajout de l’utilisateur « ${u} »...\nCréation du dossier personnel « /home/${u} »...\n(mot de passe choisi et enregistré)`);
  },
  usermod: (sh, a) => {
    const denied = needRoot(sh, `usermod: ${DENIED}.`);
    if (denied) return denied;
    if (a[0] === "-G") return no("Attention : -G tout seul remplace tous les groupes. Écris -aG pour ajouter.");
    const [flag, g, u] = a;
    if (flag !== "-aG" || !g || !u) return no("Usage : usermod -aG groupe utilisateur");
    const x = own(sh.m.users, u);
    if (!x) return no(`usermod : l’utilisateur « ${u} » n’existe pas`);
    if (g !== "sudo" && g !== "www-data" && !own(sh.m.users, g)) return no(`usermod : le groupe « ${g} » n’existe pas`);
    if (!x.groups.includes(g)) x.groups.push(g);
    return ok();
  },

  ps: (sh, a) => ok(["UTILISATEUR   PID  %CPU  COMMANDE", ...procs(sh.m).filter((p) => a.length || p.user === sh.user).map((p) => `${p.user.padEnd(11)} ${String(p.pid).padStart(5)} ${String(p.cpu).padStart(5)}  ${p.cmd}`)].join("\n")),
  top: (sh) => ok(["Les programmes les plus gourmands d’abord :", "  PID  UTILISATEUR   %CPU  COMMANDE", ...[...procs(sh.m)].sort((x, y) => y.cpu - x.cpu).slice(0, 8).map((p) => `${String(p.pid).padStart(5)}  ${p.user.padEnd(12)} ${String(p.cpu).padStart(5)}  ${p.cmd}`)].join("\n")),
  htop: (sh, a, i) => COMMANDS.top(sh, a, i),
  kill: (sh, a) => {
    const hard = a[0] === "-9" || a[0] === "-KILL";
    const pid = Number(a[hard ? 1 : 0]);
    if (!a.length || !Number.isInteger(pid)) return no("kill: utilisation : kill [-9] PID");
    const p = procs(sh.m).find((x) => x.pid === pid);
    if (!p) return no(`bash: kill: (${pid}) - Aucun processus de ce type`);
    if (sh.user !== "root" && p.user !== sh.user) return no(`bash: kill: (${pid}) - Opération non permise`);
    if (pid === 1) return no("kill: (1) - init fait vivre tout le système : on ne l’arrête pas.");
    if (p.stuck && !hard) return ok(); // le vrai kill ne dit rien non plus
    sh.m.procs = sh.m.procs.filter((x) => x.pid !== pid);
    if (pid === 901 && sh.m.services.nginx) sh.m.services.nginx.active = false;
    return ok();
  },
  df: (sh) => { const u = usedDisk(sh.m); return ok(`Sys. de fichiers  Taille  Utilisé  Dispo  Uti%  Monté sur\n/dev/sda1         ${human(sh.m.disk).padStart(6)}  ${human(u).padStart(7)}  ${(sh.m.disk > u ? human(sh.m.disk - u) : "0").padStart(5)}  ${String(Math.round((100 * u) / sh.m.disk)).padStart(3)}%  /`); },
  free: () => ok("            total   utilisé     libre\nMém. :       2,0G      640M      1,4G"),
  du: (sh, a) => {
    const { rest } = opts(a);
    const bad: string[] = [], out: string[] = [];
    for (const p of rest.length ? rest : ["."]) {
      const n = find(sh, p);
      if (typeof n === "string") { bad.push(`du: impossible d’accéder à '${p}': ${n}`); continue; }
      const mb = below(sh.m, abs(sh, p)).reduce((t, k) => t + (sh.m.fs[k].z ?? 0), 0);
      out.push(`${(mb ? human(mb) : "4,0K").padEnd(7)} ${p}`);
    }
    return { out: out.join("\n"), err: bad.join("\n"), code: bad.length ? 1 : 0 };
  },

  apt: (sh, a) => {
    const what = a.filter((x) => x !== "-y");
    if (what[0] === "list") return ok(["En train de lister…", ...sh.m.old.map((p) => `${p}/noble-updates ${PACKAGES[p]} [peut être mis à jour]`)].join("\n"));
    if (!["update", "install", "upgrade", "remove"].includes(what[0])) return no("Usage : apt update | install paquet | upgrade | remove paquet | list --upgradable");
    const denied = needRoot(sh, "E: Impossible d’ouvrir le fichier verrou /var/lib/dpkg/lock-frontend - open (13: Permission non accordée)");
    if (denied) return denied;
    if (what[0] === "update") { sh.m.listed = true; return ok(`Atteint :1 http://archive.ubuntu.com/ubuntu noble InRelease\nLecture des listes de paquets... Fait\n${sh.m.old.length ? `${sh.m.old.length} paquets peuvent être mis à jour. Exécutez « apt list --upgradable » pour les voir.` : "Tous les paquets sont à jour."}`); }
    if (what[0] === "upgrade") {
      if (!sh.m.listed) return no("La liste des paquets est vieille : lance d’abord « sudo apt update ».");
      const n = sh.m.old.length, out = sh.m.old.map((p) => `Paramétrage de ${p} (${PACKAGES[p]}) ...`);
      sh.m.old = [];
      return ok([...out, `${n} mis à jour, 0 nouvellement installés, 0 à enlever et 0 non mis à jour.`].join("\n"));
    }
    if (what.length < 2) return no(`apt ${what[0]} : donne le nom du paquet.`);
    const out: string[] = [];
    for (const p of what.slice(1)) {
      if (what[0] === "remove") {
        if (!sh.m.installed.includes(p)) return no(`Le paquet « ${p} » n’est pas installé, et ne peut donc être supprimé`);
        sh.m.installed = sh.m.installed.filter((x) => x !== p);
        delete sh.m.services[p];
        out.push(`Suppression de ${p} ...`);
      } else if (!own(PACKAGES, p) || (!sh.m.listed && !sh.m.installed.includes(p))) return no(`E: Impossible de trouver le paquet ${p}`, 100);
      else if (sh.m.installed.includes(p)) out.push(`${p} est déjà la version la plus récente (${PACKAGES[p]}).`);
      else { addPackage(sh.m, p); out.push(`Dépaquetage de ${p} (${PACKAGES[p]}) ...`, `Paramétrage de ${p} (${PACKAGES[p]}) ...`); }
    }
    return ok(out.join("\n"));
  },
  systemctl: (sh, a) => {
    const [verb, raw = ""] = a.filter((x) => x !== "--now");
    const svc = raw.replace(/\.service$/, "").replace(/^sshd$/, "ssh");
    if (!["status", "start", "stop", "restart", "reload", "enable", "disable", "is-active"].includes(verb)) return no("Usage : systemctl status | start | stop | restart | enable | disable service");
    const x = own(sh.m.services, svc);
    if (!x) return no(raw ? `Unit ${svc}.service could not be found.` : "systemctl : donne le nom d’un service. Exemple : systemctl status nginx", 4);
    if (verb === "is-active") return x.active ? ok("active") : no("inactive", 3, "inactive");
    if (verb === "status") {
      const t = [`● ${svc}.service`, `     Loaded: loaded (/lib/systemd/system/${svc}.service; ${x.enabled ? "enabled" : "disabled"})`, `     Active: ${x.active ? "active (running) since Thu 2026-12-24 10:00:00 WAT" : x.log.length ? "failed (Result: exit-code)" : "inactive (dead)"}`, ...x.log.slice(-2).map((l) => `déc. 24 10:00:00 ${sh.m.host} ${svc}[901]: ${l}`)].join("\n");
      return x.active ? ok(t) : { out: t, err: "", code: 3 };
    }
    const denied = needRoot(sh, `Failed to ${verb} ${svc}.service: Interactive authentication required.`);
    if (denied) return denied;
    if (verb === "enable" || verb === "disable") { x.enabled = verb === "enable"; if (!a.includes("--now")) return ok(verb === "enable" ? `Created symlink /etc/systemd/system/multi-user.target.wants/${svc}.service.` : `Removed ${svc}.service.`); }
    if (verb === "stop" || verb === "disable") { x.active = false; x.log = []; return ok(); }
    if (verb === "start" && x.active) return ok();
    const conf = confOf(sh.m, svc);
    const problem = usedDisk(sh.m) >= sh.m.disk ? `${svc}: write() to log failed (28: No space left on device)` : svc === "nginx" ? nginxProblem(conf) : null;
    if (problem) { x.active = false; x.log = [...x.log, problem].slice(-6); return no(`Job for ${svc}.service failed because the control process exited with error code.\nSee "systemctl status ${svc}.service" and "journalctl -u ${svc}" for details.`); }
    x.active = true;
    x.conf = conf;
    x.log = [`Started ${svc}.service.`];
    return ok();
  },
  journalctl: (sh, a) => {
    const i = a.indexOf("-u"), svc = (a[i + 1] ?? "").replace(/\.service$/, "");
    const x = i >= 0 ? own(sh.m.services, svc) : undefined;
    if (!x) return no("journalctl : dis de quel service lire le journal. Exemple : journalctl -u nginx");
    return ok(x.log.length ? x.log.map((l) => `déc. 24 10:00:00 ${sh.m.host} ${svc}[901]: ${l}`).join("\n") : "-- No entries --");
  },
  nginx: (sh, a) => {
    if (a[0] !== "-t") return no("Ici, nginx se pilote avec systemctl. « sudo nginx -t » vérifie sa configuration.");
    const denied = needRoot(sh, 'nginx: [emerg] open() "/run/nginx.pid" failed (13: Permission denied)');
    if (denied) return denied;
    const p = nginxProblem(confOf(sh.m, "nginx"));
    return p ? no(`${p}\nnginx: configuration file /etc/nginx/nginx.conf test failed`) : ok("nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful");
  },
  crontab: (sh, a) => {
    const mine = own(sh.m.cron, sh.user);
    if (a[0] === "-l") return mine ? ok(mine) : no(`no crontab for ${sh.user}`);
    if (a[0] === "-e") return { ...ok(), open: `${sh.root ? "sudo " : ""}crontab` };
    if (a[0] === "-r") { delete sh.m.cron[sh.user]; return ok(); }
    return no("Usage : crontab -l (lire) ou crontab -e (modifier)");
  },

  ufw: (sh, a) => {
    const denied = needRoot(sh, "ERROR: You need to be root to run this script");
    if (denied) return denied;
    const verb = a[0], rest = a.slice(1).join(" "), fw = sh.m.fw;
    if (verb === "status") return ok(fw.on ? ["État : actif", "", "Vers        Action      De", ...fw.allow.map((p) => `${`${p}/tcp`.padEnd(11)} ALLOW       Partout`)].join("\n") : "État : inactif");
    if (verb === "enable") { fw.on = true; return ok("Le pare-feu est actif et lancé au démarrage du système"); }
    if (verb === "disable") { fw.on = false; return ok("Pare-feu arrêté et désactivé au démarrage du système"); }
    if (verb === "allow" || verb === "deny" || verb === "delete") {
      const p = portOf(rest.replace(/^(allow|deny) /, ""));
      if (!p) return no("ERROR: Port non valide. Exemples : ufw allow 22, ufw allow OpenSSH, ufw allow 80/tcp");
      fw.allow = fw.allow.filter((x) => x !== p);
      if (verb === "allow") fw.allow.push(p);
      return ok(verb === "delete" ? "Règle supprimée" : fw.on ? "Règle ajoutée" : "Règles mises à jour");
    }
    return no("Usage : ufw status | allow port | deny port | delete allow port | enable | disable");
  },
  ss: (sh) => ok(["État    Port   Programme", ...(sh.m.services.ssh.active ? ["LISTEN  22     sshd"] : []), ...(sh.m.services.nginx?.active ? ["LISTEN  80     nginx"] : [])].join("\n")),
  curl: (sh, a) => {
    const { f, rest } = opts(a);
    const u = /^(?:http:\/\/)?([\w.-]+)(?::(\d{1,5}))?(\/\S*)?$/.exec(rest[0] ?? ""), h = u?.[1], port = Number(u?.[2] ?? 80);
    if (!h) return no(rest[0]?.startsWith("https") ? "curl: (7) Ce Linux simulé ne parle que http. Essaie http://localhost" : "curl: essayez « curl http://localhost »");
    const local = h === "localhost" || h === "127.0.0.1" || h === sh.m.host;
    const m = local ? sh.m : target(sh, h)?.[1];
    if (!m) return no(`curl: (6) Could not resolve host: ${h}`, 6);
    const r = page(sh.s, m, port, u?.[3] ?? "/", !local, (n) => charge(sh, n));
    if (r === "coupé") return no("curl: (56) Recv failure: Connexion ré-initialisée par le correspondant", 56);
    if (!r) return no(`curl: (7) Failed to connect to ${h} port ${port}: Connexion refusée`, 7);
    return ok(f.has("I") ? `HTTP/1.1 ${r.status} ${{ 200: "OK", 403: "Forbidden", 404: "Not Found", 500: "Internal Server Error" }[r.status]}${m.docker ? "" : "\nServer: nginx"}` : r.body);
  },
  ping: (sh, a) => { const h = opts(a).rest.find((x) => !/^\d+$/.test(x)) ?? ""; return h === "localhost" || target(sh, h) ? ok(`64 octets de ${h}: icmp_seq=1 ttl=64 temps=0,8 ms\n1 paquets transmis, 1 reçus, 0% perte de paquets`) : no(`ping: ${h}: Nom ou service inconnu`, 2); },
  "ssh-keygen": (sh) => {
    const d = `${sh.m.users[sh.user].home}/.ssh`;
    if (own(sh.m.fs, `${d}/id_ed25519`)) return no(`${d}/id_ed25519 existe déjà : garde ta clé, elle ouvre déjà des portes.`);
    sh.m.fs[d] ??= dir(sh.user, 0o700);
    sh.m.fs[`${d}/id_ed25519`] = file("-----BEGIN OPENSSH PRIVATE KEY-----\n(clé privée : ne la montre à personne)\n-----END OPENSSH PRIVATE KEY-----", sh.user, 0o600);
    sh.m.fs[`${d}/id_ed25519.pub`] = file(`ssh-ed25519 AAAAC3Kya${sh.m.host}${sh.user} ${sh.user}@${sh.m.host}`, sh.user);
    return ok(`Generating public/private ed25519 key pair.\nYour identification has been saved in ${d}/id_ed25519\nYour public key has been saved in ${d}/id_ed25519.pub`);
  },
  "ssh-copy-id": (sh, a) => {
    const t = remote(sh, a[0]);
    if (typeof t === "string") return no(t);
    const key = own(sh.m.fs, `${sh.m.users[sh.user].home}/.ssh/id_ed25519.pub`)?.t;
    if (!key) return no("/usr/bin/ssh-copy-id: ERROR: No identities found. Crée d’abord une clé avec ssh-keygen.");
    const door = enter(sh, t);
    if (door) return no(door, 255);
    const d = `${t.m.users[t.user].home}/.ssh`;
    t.m.fs[d] ??= dir(t.user, 0o700);
    const f = (t.m.fs[`${d}/authorized_keys`] ??= file("", t.user, 0o600));
    if (!lines(f.t ?? "").includes(key)) f.t = [...lines(f.t ?? ""), key].join("\n");
    return ok(`Number of key(s) added: 1\nEssaie maintenant : ssh ${a[0]}`);
  },
  ssh: (sh, a) => {
    const t = remote(sh, a[0]);
    if (typeof t === "string") return no(t);
    const door = enter(sh, t);
    if (door) return no(door, 255);
    if (sh.s.seats.length > 5) return no("Trop de connexions ouvertes : tape exit.");
    const home = t.m.users[t.user].home, keyed = hasKey(sh, t);
    sh.s.seats.push({ machine: t.key, user: t.user, cwd: home, old: home });
    return ok(`${keyed ? "(clé reconnue, aucun mot de passe demandé)" : "(mot de passe demandé, puis accepté)"}\nWelcome to Ubuntu 24.04 LTS`);
  },
  scp: (sh, a) => {
    const [from, to] = opts(a).rest;
    const x = /^([^:]+@[^:]+):(.*)$/.exec(to ?? "");
    if (!from || !x) return no("Usage : scp fichier utilisateur@serveur:dossier");
    const t = remote(sh, x[1]);
    if (typeof t === "string") return no(t);
    const door = enter(sh, t);
    if (door) return no(door, 255);
    const n = find(sh, from, 4);
    if (typeof n === "string" || n.d) return no(`scp: ${from}: ${typeof n === "string" ? n : "est un dossier"}`);
    const home = t.m.users[t.user].home;
    const there: Sh = { ...sh, m: t.m, user: t.user, root: false };
    let path = resolve(home, home, x[2] || ".");
    if (own(t.m.fs, path)?.d) path = join(path, name(abs(sh, from)));
    const e = write(there, path, n.t ?? "");
    return e ? no(`scp: ${path}: ${e}`) : ok(`${name(from)}    100%`);
  },
  exit: (sh) => {
    if (sh.s.seats.length === 1) return no("C’est ton ordinateur : il n’y a pas d’autre connexion à fermer.");
    sh.s.seats.pop();
    return ok("déconnexion");
  },
  logout: (sh, a, i) => COMMANDS.exit(sh, a, i),

  tar: (sh, a) => {
    const f = (a[0] ?? "").replace(/^-/, ""), archive = a[1];
    if (!archive || !f.includes("f") || !/[cxt]/.test(f)) return no("tar : exemples : tar -czf archive.tar.gz dossier, tar -tzf archive.tar.gz, tar -xzf archive.tar.gz");
    if (f.includes("c")) {
      if (!a[2]) return no("tar: Refus lâche de créer une archive vide");
      const pack: Record<string, Node> = {};
      for (const p of a.slice(2)) {
        const n = find(sh, p, 4);
        if (typeof n === "string") return no(`tar: ${p}: ${n}`, 2);
        const root = abs(sh, p), label = p.replace(/^\/+|\/+$/g, "") || ".";
        for (const k of below(sh.m, root)) { const x = sh.m.fs[k]; if (!may(sh, x, 4)) return no(`tar: ${k}: ${DENIED}`, 2); if (k !== abs(sh, archive)) pack[label + k.slice(root.length)] = x; }
      }
      const e = write(sh, archive, `\u0000tar${JSON.stringify(pack)}`);
      return e ? no(`tar: ${archive}: ${e}`, 2) : ok();
    }
    const n = find(sh, archive, 4);
    if (typeof n === "string") return no(`tar: ${archive}: ${n}`, 2);
    if (!n.t?.startsWith("\u0000tar")) return no("gzip: stdin: not in gzip format", 2);
    const pack = JSON.parse(n.t.slice(4)) as Record<string, Node>;
    if (f.includes("t")) return ok(Object.entries(pack).map(([k, x]) => k + (x.d ? "/" : "")).join("\n"));
    const base = a[2] === "-C" ? a[3] ?? "." : ".";
    for (const [k, x] of Object.entries(pack)) {
      const p = resolve(abs(sh, base), "/", k);
      const e = x.d ? COMMANDS.mkdir(sh, ["-p", p], null).err : COMMANDS.mkdir(sh, ["-p", parent(p)], null).err || write(sh, p, x.t ?? "");
      if (e) return no(`tar: ${k}: ${e}`, 2);
      if (!x.d) sh.m.fs[p].m = x.m;
    }
    return ok();
  },
  bash: (sh, a) => script(sh, a[0] ?? "", a.slice(1), 4),
  sh: (sh, a) => script(sh, a[0] ?? "", a.slice(1), 4),
  true: () => ok(),
  docker: (sh, a) => { const h = hostOf(sh.s, sh.m, (n) => charge(sh, n), sh); return h ? guard(() => (a[0] === "compose" ? compose(h, a.slice(1)) : docker(h, a))) : no("docker : commande introuvable", 127); },
  kubectl: (sh, a) => { const h = hostOf(sh.s, sh.m, (n) => charge(sh, n), sh); return h ? guard(() => kubectl(h, a)) : no("kubectl : commande introuvable", 127); },
  /** Lancer un programme sans Docker, avec les paquets de cet ordinateur. */
  python3: (sh, a) => {
    if (!sh.m.docker) return no("python3 : commande introuvable", 127);
    const n = find(sh, a[0] ?? "", 4);
    if (!a[0]) return no("python3 : donne un fichier. Exemple : python3 app.py");
    if (typeof n === "string" || n.d) return no(`python3: can't open file '${a[0]}': [Errno 2] No such file or directory`, 2);
    charge(sh, n.t?.length ?? 0);
    const app = readApp(a[0], n.t ?? "", { HOME: sh.m.users[sh.user].home }, sh.m.docker.pip);
    if (app.dead) return app.dead.code ? no(app.dead.logs.join("\n"), app.dead.code) : ok(app.dead.logs.join("\n"));
    return ok(` * Serving Flask app\n * Running on http://${app.open ? "0.0.0.0" : "127.0.0.1"}:${app.port}\n^C\nKya : ça marche ! Je l’arrête avec Ctrl+C pour te rendre le terminal.`);
  },
};
const HIDDEN = ["docker", "kubectl", "python3"];
/** Les erreurs de Docker deviennent des messages. */
function guard(f: () => Io): Io {
  try { return f(); } catch (e) { if (e instanceof DockerError) return no(e.message, e.code); throw e; }
}
/** Ce que cet ordinateur prête à Docker : ses fichiers, ses ports. */
export function hostOf(s: LinuxState, m: Machine, work: (n: number) => void, sh?: Sh): Host | null {
  if (!m.docker) return null;
  return {
    d: m.docker,
    hub: (s.hub ??= {}),
    fs: m.fs,
    work,
    path: (p) => (sh ? abs(sh, p) : resolve("/", "/root", p)),
    busy: (port) => (port === 80 && !!m.services.nginx?.active) || (port === 22 && m.services.ssh.active),
    mkdir: (p) => { for (let i = p.indexOf("/", 1); ; i = p.indexOf("/", i + 1)) { const d = i > 0 ? p.slice(0, i) : p; if (Object.keys(m.fs).length < MAX_NODES) m.fs[d] ??= dir(); if (i < 0) return; } },
  };
}
/** Une page demandée à un ordinateur : un conteneur, la grappe Kubernetes, ou le nginx installé dessus. */
export function page(s: LinuxState, m: Machine, port: number, path: string, outside: boolean, work: (n: number) => void = () => {}): { status: number; body: string } | "coupé" | null {
  const h = hostOf(s, m, work);
  return (h && (published(h, port, path, outside) ?? cluster(h, port, path))) ?? (port === 80 ? web(m, outside) : null);
}
const MAN: Record<string, string> = {
  pwd: "pwd : affiche le dossier où tu es.", ls: "ls [-l] [-a] [dossier] : montre le contenu d’un dossier. -l : détails et droits. -a : fichiers cachés.", cd: "cd dossier : entre dans un dossier. cd .. : remonte. cd : revient chez toi. cd - : revient au dossier d’avant.",
  cat: "cat fichier : affiche un fichier.", nano: "nano fichier : ouvre l’éditeur de texte.", touch: "touch fichier : crée un fichier vide.", mkdir: "mkdir [-p] dossier : crée un dossier. -p : crée aussi les dossiers au-dessus.",
  cp: "cp [-r] source destination : copie. -r : un dossier entier.", mv: "mv source destination : déplace ou renomme.", rm: "rm [-r] fichier : supprime, sans corbeille. -r : un dossier entier.",
  grep: "grep [-i] [-n] [-v] [-c] [-r] texte fichier : montre les lignes qui contiennent le texte. -i : majuscules ignorées. -n : numéros. -v : les autres lignes. -c : compte. -r : tout un dossier.", find: 'find dossier -name "motif" : cherche des fichiers par leur nom.',
  head: "head [-n 5] fichier : les premières lignes.", tail: "tail [-n 5] fichier : les dernières lignes.", wc: "wc -l fichier : compte les lignes.", sort: "sort [-n] [-r] fichier : trie. -n : par nombre. -r : à l’envers.", uniq: "uniq [-c] : enlève les lignes identiques qui se suivent. -c : les compte.",
  chmod: "chmod droits fichier : change les droits. chmod 600 f : moi seul. chmod +x f : rend exécutable.", chown: "chown utilisateur[:groupe] fichier : change le propriétaire. -R : tout un dossier.", sudo: "sudo commande : lance la commande avec les pouvoirs de l’administrateur.",
  adduser: "adduser nom : crée un compte.", usermod: "usermod -aG groupe nom : ajoute quelqu’un à un groupe.", ps: "ps aux : tous les programmes qui tournent.", kill: "kill [-9] PID : arrête un programme. -9 : de force, en dernier recours.",
  apt: "apt update : rafraîchit la liste. apt install nom : installe. apt upgrade : met tout à jour.", systemctl: "systemctl status | start | stop | restart | enable service : pilote un service.", journalctl: "journalctl -u service : le journal d’un service.", crontab: "crontab -e : modifie les tâches prévues. Une ligne : minute heure jour mois jour-de-semaine commande.",
  ssh: "ssh nom@serveur : ouvre un terminal sur un autre ordinateur. exit pour revenir.", "ssh-keygen": "ssh-keygen : crée une paire de clés, privée et publique.", "ssh-copy-id": "ssh-copy-id nom@serveur : dépose ta clé publique sur le serveur.", scp: "scp fichier nom@serveur:dossier : copie un fichier vers un serveur.",
  ufw: "ufw status | allow port | enable : le pare-feu.", curl: "curl adresse : demande une page web. -I : seulement l’en-tête.", df: "df -h : la place sur le disque.", du: "du -sh dossier : la taille d’un dossier.", tar: "tar -czf archive.tar.gz dossier : crée une archive. -tzf : liste. -xzf : extrait.",
};
export const COMMAND_NAMES = Object.keys(COMMANDS).filter((c) => !HIDDEN.includes(c));
/** À installer avant de s'en servir. */
const NEEDS: Record<string, string> = { tree: "tree", nginx: "nginx", htop: "htop" };

const procs = (m: Machine): Proc[] => [...m.procs, ...(m.services.ssh?.active ? [{ pid: 655, user: "root", cpu: 0, cmd: "/usr/sbin/sshd" }] : []), ...(m.services.nginx?.active ? [{ pid: 901, user: "root", cpu: 0.1, cmd: "nginx: master process" }] : [])];
function sit(sh: Sh, user: string) {
  const cwd = sh.m.users[user].home;
  if (sh.s.seats.length < 6) sh.s.seats.push({ machine: seat(sh.s).machine, user, cwd, old: cwd });
}
type Remote = { key: string; m: Machine; user: string };
function remote(sh: Sh, who = ""): Remote | string {
  const [u, h] = who.includes("@") ? who.split("@") : [sh.user, who];
  if (!h) return "Usage : ssh utilisateur@serveur";
  const t = target(sh, h);
  return t ? { key: t[0], m: t[1], user: u } : `ssh: Could not resolve hostname ${h}: Nom ou service inconnu`;
}
const hasKey = (sh: Sh, t: Remote) => { const k = own(sh.m.fs, `${sh.m.users[sh.user].home}/.ssh/id_ed25519.pub`)?.t; return !!k && lines(own(t.m.fs, `${own(t.m.users, t.user)?.home}/.ssh/authorized_keys`)?.t ?? "").includes(k); };
/** Le serveur laisse-t-il entrer ? null : oui. */
function enter(sh: Sh, t: Remote): string | null {
  const conf = t.m.services.ssh.conf;
  const says = (k: string) => lines(conf).map((l) => l.trim().split(/\s+/)).find((l) => l[0] === k)?.[1];
  if (!t.m.services.ssh.active) return `ssh: connect to host ${t.m.host} port 22: Connexion refusée`;
  if (t.m.fw.on && !t.m.fw.allow.includes("22")) return `ssh: connect to host ${t.m.host} port 22: Connexion terminée par expiration du délai d’attente`;
  if (!own(t.m.users, t.user) || (t.user === "root" && says("PermitRootLogin") === "no")) return `${t.user}@${t.m.host}: Permission denied (publickey,password).`;
  return hasKey(sh, t) || says("PasswordAuthentication") !== "no" ? null : `${t.user}@${t.m.host}: Permission denied (publickey).`;
}
function some(sh: Sh, cmd: string, a: string[], input: string | null, cut: (l: string[], n: number) => string[]): Io {
  let n = 10;
  const files: string[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] === "-n") n = Number(a[++i]); else if (/^-n?\d+$/.test(a[i])) n = Number(a[i].replace(/^-n?/, "")); else if (a[i][0] !== "-") files.push(a[i]);
  if (!Number.isInteger(n) || n < 0) return no(`${cmd}: nombre de lignes incorrect`);
  return filter(cmd, (l) => cut(l, n))(sh, files, input);
}
function copy(sh: Sh, cmd: "cp" | "mv", a: string[]): Io {
  const { f, rest } = opts(a);
  if (rest.length < 2) return no(`${cmd}: ${rest.length ? `opérande de fichier cible manquant après '${rest[0]}'` : "opérande de fichier manquant"}`);
  const to = rest.pop()!, dest = abs(sh, to), into = own(sh.m.fs, dest);
  if (rest.length > 1 && !into?.d) return no(`${cmd}: la cible '${to}' n’est pas un dossier`);
  const bad: string[] = [];
  for (const p of rest) {
    const from = abs(sh, p), n = find(sh, p, cmd === "cp" ? 4 : undefined);
    if (typeof n === "string") { bad.push(`${cmd}: impossible d’évaluer '${p}': ${n}`); continue; }
    if (n.d && cmd === "cp" && !f.has("r") && !f.has("R") && !f.has("a")) { bad.push(`cp: -r non spécifié ; omission du répertoire '${p}'`); continue; }
    const goal = into?.d ? join(dest, name(from)) : dest, up = own(sh.m.fs, parent(goal)), old = own(sh.m.fs, goal);
    const e = !up ? NOT_FOUND : goal.length > 200 ? "Nom de fichier trop long" : !reach(sh, goal) || !may(sh, up, 2) || (cmd === "mv" && !may(sh, sh.m.fs[parent(from)], 2)) || (cmd === "cp" && old && !may(sh, old, 2)) ? DENIED : goal === from ? "c’est le même fichier" : goal.startsWith(`${from}/`) ? "impossible de se copier dans soi-même" : old?.d ? "un dossier porte déjà ce nom" : null;
    if (e) { bad.push(`${cmd}: impossible de ${cmd === "cp" ? "copier" : "déplacer"} '${p}' vers '${to}': ${e}`); continue; }
    const all = below(sh.m, from);
    if (cmd === "cp" && Object.keys(sh.m.fs).length + all.length > MAX_NODES) { bad.push(`${cmd}: Plus de place : trop de fichiers`); continue; }
    for (const k of all) {
      sh.m.fs[goal + k.slice(from.length)] = cmd === "mv" ? sh.m.fs[k] : { ...sh.m.fs[k], u: sh.user, g: sh.user };
      if (cmd === "mv") delete sh.m.fs[k];
    }
    if (cmd === "mv") for (const x of sh.s.seats) if (sh.s.machines[x.machine] === sh.m && (x.cwd === from || x.cwd.startsWith(`${from}/`))) x.cwd = goal + x.cwd.slice(from.length);
  }
  return bad.length ? no(bad.join("\n")) : ok();
}

/** Lance un fichier de commandes. */
function script(sh: Sh, p: string, args: string[], bit: 4 | 1): Io {
  const n = find(sh, p);
  if (typeof n === "string") return no(`bash: ${p}: ${n}`, 127);
  if (n.d) return no(`bash: ${p}: est un dossier`, 126);
  if (!may(sh, n, bit) || !may(sh, n, 4)) return no(`bash: ${p}: ${DENIED}`, 126);
  if (sh.depth >= 3) return no("bash: trop de scripts qui s’appellent les uns les autres");
  const cwd = seat(sh.s).cwd;
  const out: string[] = [], err: string[] = [];
  let code = 0;
  for (const l of lines(n.t ?? "")) {
    const r = execute({ ...sh, depth: sh.depth + 1 }, l, args);
    if (r.open) return no("Un éditeur ne peut pas s’ouvrir dans un script.");
    if (r.out) out.push(r.out);
    if (r.err) err.push(r.err);
    code = r.code;
  }
  seat(sh.s).cwd = cwd; // un script a son propre dossier courant
  return { out: out.join("\n"), err: err.join("\n"), code };
}

function call(sh: Sh, a: string[], input: string | null): Io {
  if (sh.budget.n-- <= 0) return no("Trop de commandes d’un coup.");
  const [cmd, ...args] = a;
  if (args.length > 250) return no(`${cmd} : liste d’arguments trop longue`);
  charge(sh, Object.keys(sh.m.fs).length * (args.length + 1));
  if (cmd.includes("/")) return script(sh, cmd, args, 1);
  const f = own(COMMANDS, cmd);
  if (!f || (own(NEEDS, cmd) && !sh.m.installed.includes(NEEDS[cmd]))) return no(own(NEEDS, cmd) ? `La commande « ${cmd} » n’a pas été trouvée, mais peut être installée avec :\nsudo apt install ${NEEDS[cmd]}` : `${cmd} : commande introuvable`, 127);
  return f(sh, args, input);
}

/** Une ligne entière : enchaînements, tubes et redirections. */
function execute(sh: Sh, line: string, args: string[] = []): Io {
  const get = (v: string) => (v === "HOME" ? sh.m.users[sh.user].home : v === "USER" ? sh.user : v === "PWD" ? seat(sh.s).cwd : v === "?" ? String(sh.s.code) : /^\d$/.test(v) ? (args[Number(v) - 1] ?? "") : "");
  const all = tokens(line, get);
  const out: string[] = [], err: string[] = [];
  let code = 0, open: string | undefined, link = ";";
  let i = 0;
  while (i < all.length) {
    // Un tube : des commandes séparées par |, jusqu'au prochain ; && ou ||.
    let input: string | null = null, io: Io = ok();
    const skip = (link === "&&" && code !== 0) || (link === "||" && code === 0);
    for (;;) {
      const a: string[] = [];
      let to: { path: string; append: boolean } | null = null;
      while (i < all.length) {
        const t = all[i];
        if ("op" in t) {
          if (t.op !== ">" && t.op !== ">>" && t.op !== "<") break;
          const f = all[i + 1];
          if (!f || "op" in f) throw new Oops(`Après ${t.op}, donne le nom du fichier.`);
          if (t.op === "<") { const n = find(sh, f.v, 4); if (typeof n === "string" || n.d) throw new Oops(`bash: ${f.v}: ${typeof n === "string" ? n : "est un dossier"}`); input = n.t ?? ""; i += 2; continue; }
          to = { path: f.v, append: t.op === ">>" };
          i += 2;
        } else { a.push(...expand(sh, t)); i++; }
      }
      const op = i < all.length ? (all[i] as { op: string }).op : null;
      if (!a.length && !to) throw new Oops(`bash: erreur de syntaxe près de « ${op ?? "newline"} »`);
      if (!skip) {
        // Comme le vrai terminal : le fichier est ouvert (et vidé) avant de lancer la commande.
        const before: string | null = to ? write(sh, to.path, "", to.append) : null;
        if (before) io = no(`bash: ${to!.path}: ${before}`);
        else {
          io = a.length ? call(sh, a, input) : ok();
          if (to) { const e = write(sh, to.path, io.out, to.append); io = e ? no(`bash: ${to.path}: ${e}`) : { ...io, out: "" }; }
        }
        if (io.err) err.push(io.err);
        open ??= io.open;
      }
      if (op !== "|") break;
      input = io.out;
      i++;
      if (i >= all.length) throw new Oops("Il manque une commande après le tube |");
    }
    if (!skip) { if (io.out) out.push(io.out); code = io.code; }
    if (i < all.length) { link = (all[i] as { op: string }).op; i++; if (i >= all.length && link !== ";") throw new Oops(`Il manque une commande après ${link}`); }
  }
  return { out: out.join("\n"), err: err.join("\n"), code, open };
}
/** *.jpg devient la liste des fichiers. Sans fichier trouvé, le motif reste tel quel. */
function expand(sh: Sh, w: Word): string[] {
  if (w.quoted || !/[*?]/.test(w.v)) return [w.v];
  const cut = w.v.lastIndexOf("/");
  const base = w.v.slice(0, cut + 1), pattern = w.v.slice(cut + 1);
  if (/[*?]/.test(base)) return [w.v];
  charge(sh, Object.keys(sh.m.fs).length * pattern.length * 20);
  const d = find(sh, base || ".", 4);
  if (typeof d === "string" || !d.d) return [w.v];
  const found = children(sh.m, abs(sh, base || ".")).filter((c) => (c[0] !== "." || pattern[0] === ".") && glob(pattern, c));
  return found.length ? found.map((c) => base + c) : [w.v];
}

/** Ce que l'éditeur enregistre devient aussi une ligne, pour pouvoir tout rejouer. `open` vient de `run`. */
export const writeLine = (open: string, text: string) => `:ecrire ${open} ${JSON.stringify(text)}`;
export const openedText = (s: LinuxState, open: string): string => {
  const p = open.replace(/^sudo /, ""), user = open.startsWith("sudo ") ? "root" : seat(s).user;
  return p === "crontab" ? (own(here(s).cron, user) ?? "") : (own(here(s).fs, p)?.t ?? "");
};
const CRON = /^(\S+\s+){5}\S/;

export function run(before: LinuxState, typed: string): Result {
  const line = typed.replaceAll("\u0000", ""); // réservé aux archives de tar
  const s = clone(before);
  const sh: Sh = { s, m: here(s), user: seat(s).user, root: false, budget: { n: 30, work: MAX_WORK }, depth: 0 };
  let io: Io;
  try {
    const save = /^:ecrire (sudo )?(\S+) (".*")$/.exec(line);
    if (save) {
      let text = "";
      try { text = String(JSON.parse(save[3])).replaceAll("\u0000", ""); } catch { return { state: { ...s, code: 1 }, out: [], error: true }; }
      const me: Sh = save[1] && sh.m.users[sh.user].groups.includes("sudo") ? { ...sh, user: "root", root: true } : sh;
      if (save[2] === "crontab") {
        const bad = lines(text).find((l) => l.trim() && !l.trim().startsWith("#") && !CRON.test(l.trim()));
        if (!bad && text.length <= MAX_FILE) sh.m.cron[me.user] = text;
        io = bad ? no(`errors in crontab file, can't install.\n« ${bad} » : il faut cinq cases (minute heure jour mois jour-de-semaine), puis la commande.`) : ok("crontab: installing new crontab");
      } else {
        const e = write(me, save[2], text);
        io = e ? no(`nano : ${save[2]} : ${e}`) : ok();
      }
    } else io = execute(sh, line.slice(0, 1000));
  } catch (e) {
    if (!(e instanceof Oops)) throw e;
    io = no(e.message, 2);
  }
  s.code = io.code;
  const out: Line[] = [...lines(io.out).slice(0, 120).map((text): Line => ({ text })), ...lines(io.err).slice(0, 20).map((text): Line => ({ text, kind: "err" }))];
  if (io.err.includes(DENIED) && sh.user !== "root" && !line.startsWith("sudo")) out.push({ text: "Kya : ce fichier ou ce dossier ne t’est pas ouvert. Regarde ses droits avec ls -l ; sudo donne les pouvoirs de l’administrateur, si c’est vraiment nécessaire.", kind: "dim" });
  return { state: s, out, error: io.err !== "", open: io.open };
}
export const replay = (s: LinuxState, all: string[]) => all.reduce((x, l) => run(x, l).state, s);
