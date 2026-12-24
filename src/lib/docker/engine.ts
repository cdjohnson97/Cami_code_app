// Le faux Docker du parcours « Mettre en ligne » : images, conteneurs, volumes, réseaux. Il vit dans un ordinateur du Linux simulé
// (lib/linux/sim.ts), qui lui prête ses fichiers. Pur et déterministe : le serveur de KyaCode rejoue les lignes tapées.
// compose.ts et kube.ts s'appuient dessus. Aucun programme n'est exécuté : app.ts lit ceux du cours.
import type { Node } from "../linux/sim";
import { answer, PIP, readApp, type App, type Reply } from "./app";

export type Files = Record<string, string>;
export type Layer = { text: string; mb: number; cached: boolean };
export type Img = { files: Files; dir: string; cmd: string[]; entry: string[]; env: Record<string, string>; user: string; users: string[]; pkgs: string[]; expose: number[]; mb: number; layers: Layer[]; key: string; python?: true };
export type Mount = { from: string; to: string; ro: boolean };
export type Port = { out: number; in: number; local: boolean };
export type Box = {
  id: string; name: string; ref: string; img: Img; status: "running" | "exited" | "restarting" | "created"; code: number;
  own: Files; env: Record<string, string>; ports: Port[]; mounts: Mount[]; nets: string[]; alias: string[]; cmd: string[]; logs: string[]; restart: string;
  /** Créé par Compose : le projet, le service, et la description qui a servi. */
  of?: { project: string; service: string; conf: string };
};
export type Pod = { name: string; of: string; ref: string; env: Record<string, string>; status: "Running" | "ImagePullBackOff" | "CrashLoopBackOff"; restarts: number; logs: string[] };
export type Deployment = { name: string; app: string; box: string; ref: string; env: Record<string, string>; replicas: number; history: { ref: string; env: Record<string, string> }[] };
export type Kube = { deps: Deployment[]; services: { name: string; app: string; port: number; to: number; node: number | null }[]; pods: Pod[]; turn: number };
export type Docker = { images: { ref: string; img: Img }[]; boxes: Box[]; volumes: Record<string, Files>; nets: string[]; /** Étapes déjà construites. */ cache: string[]; n: number; /** Paquets Python installés sur l'ordinateur lui-même. */ pip: string[]; kube?: Kube };
/** Ce que l'ordinateur prête à Docker. */
export type Host = { d: Docker; hub: Record<string, Img>; fs: Record<string, Node>; path: (p: string) => string; busy: (port: number) => boolean; work: (n: number) => void; mkdir: (p: string) => void };
export type Out = { out: string; err: string; code: number };
export class DockerError extends Error { constructor(message: string, public code = 1) { super(message); } }

export const REGISTRY = "registre.example";
const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined);
export const ok = (out = ""): Out => ({ out, err: "", code: 0 });
const fail = (m: string, code = 1): never => { throw new DockerError(m, code); };
export const table = (rows: string[][]) => rows.map((r) => r.map((c, i) => (i === r.length - 1 ? c : c.padEnd(Math.max(...rows.map((x) => x[i].length)) + 3))).join("")).join("\n");

/** Une empreinte courte, toujours la même pour le même texte. */
export function mark(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return ((a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}
const newId = (d: Docker, what: string) => mark(`${what}#${(d.n += 1)}`);

// ---------- les images toutes prêtes ----------
const base = (x: Partial<Img> & { mb: number; key: string }): Img => ({ files: {}, dir: "/", cmd: [], entry: [], env: {}, user: "root", users: ["root", "nobody"], pkgs: [], expose: [], layers: [], ...x });
const NGINX_HELLO = "<h1>Welcome to nginx!</h1>";
function official(ref: string): Img | null {
  const [name, tag] = split(ref);
  const alpine = tag.endsWith("alpine");
  const os: Files = { "/etc/os-release": alpine || name === "alpine" ? 'NAME="Alpine Linux"' : name === "ubuntu" ? 'NAME="Ubuntu"' : 'NAME="Debian GNU/Linux"' };
  if (name === "hello-world" && tag === "latest") return base({ key: ref, mb: 0.01, cmd: ["/hello"] });
  if (name === "nginx" && /^(latest|alpine|stable|1\.2[5-9](-alpine)?)$/.test(tag)) return base({ key: ref, mb: alpine ? 52 : 192, cmd: ["nginx"], expose: [80], files: { ...os, "/etc/nginx/nginx.conf": "events { }", "/usr/share/nginx/html/index.html": NGINX_HELLO } });
  if (name === "redis" && /^(latest|alpine|[78](\.\d+)?(-alpine)?)$/.test(tag)) return base({ key: ref, mb: alpine ? 41 : 117, cmd: ["redis-server"], expose: [6379], dir: "/data", files: os });
  if (name === "python" && /^(latest|slim|alpine|3|3\.(9|1[0-4])(-(slim|alpine))?)$/.test(tag)) return base({ key: ref, mb: alpine ? 50 : tag.endsWith("slim") ? 125 : 1020, python: true, cmd: ["python3"], files: os });
  if ((name === "ubuntu" && /^(latest|2[24]\.04)$/.test(tag)) || (name === "alpine" && /^(latest|3(\.\d+)?)$/.test(tag))) return base({ key: ref, mb: name === "alpine" ? 8 : 78, cmd: ["bash"], files: os });
  return null;
}
/** « nginx » → « nginx:latest ». */
export function full(ref: string): string {
  if (!/^[a-z0-9][a-z0-9._/-]*(:[\w][\w.-]*)?$/.test(ref) || ref.length > 120) fail(`invalid reference format${/[A-Z]/.test(ref.split(":")[0]) ? ": repository name must be lowercase" : ""}`, 125);
  return /:[^/]*$/.test(ref) ? ref : `${ref}:latest`;
}
export const split = (ref: string): [string, string] => { const k = ref.lastIndexOf(":"); return [ref.slice(0, k), ref.slice(k + 1)]; };
export const localImage = (h: Host, ref: string) => h.d.images.find((x) => x.ref === ref)?.img;
export const remoteImage = (h: Host, ref: string): Img | null => own(h.hub, ref) ?? official(ref);
export function store(d: Docker, ref: string, img: Img) {
  d.images = [{ ref, img }, ...d.images.filter((x) => x.ref !== ref)].slice(0, 40);
}
/** L'image, prise ici ou téléchargée ; `say` reçoit ce qui s'affiche. */
export function fetchImage(h: Host, ref: string, say: string[]): Img {
  const here = localImage(h, ref);
  if (here) return here;
  const [name, tag] = split(ref);
  say.push(`Unable to find image '${ref}' locally`);
  const img = remoteImage(h, ref) ?? fail(missing(ref), 125);
  say.push(`${tag}: Pulling from ${name.includes("/") ? name : `library/${name}`}`, `Status: Downloaded newer image for ${ref}`);
  store(h.d, ref, img);
  return img;
}
function missing(ref: string): string {
  const [name] = split(ref);
  return official(`${name}:latest`) || name.startsWith(REGISTRY) ? `Error response from daemon: manifest for ${ref} not found: manifest unknown` : `Error response from daemon: pull access denied for ${name}, repository does not exist or may require 'docker login'`;
}

// ---------- les fichiers vus d'un conteneur ----------
const under = (p: string, dir: string) => p === dir || p.startsWith(dir === "/" ? "/" : `${dir}/`);
export function clean(dir: string, p: string): string {
  const parts: string[] = [];
  for (const x of (p[0] === "/" ? p : `${dir}/${p}`).split("/")) if (x === "..") parts.pop(); else if (x && x !== ".") parts.push(x);
  return `/${parts.join("/")}`;
}
const mountOf = (b: Box, p: string) => b.mounts.filter((m) => under(p, m.to)).sort((x, y) => y.to.length - x.to.length)[0];
export function readIn(h: Host, b: Box, p: string): string | null {
  const m = mountOf(b, p);
  if (!m) return own(b.own, p) ?? own(b.img.files, p) ?? null;
  const rest = p.slice(m.to.length);
  return m.from[0] === "/" ? (own(h.fs, m.from + rest)?.t ?? null) : (own(own(h.d.volumes, m.from) ?? {}, rest) ?? null);
}
function writeIn(h: Host, b: Box, p: string, t: string): string | null {
  const m = mountOf(b, p);
  if (m?.ro) return "Read-only file system";
  h.work(t.length);
  if (t.length > 4000) return "No space left on device";
  if (!m) b.own[p] = t;
  else if (m.from[0] === "/") h.fs[m.from + p.slice(m.to.length)] = { t, m: 0o644, u: "root", g: "root" };
  else (h.d.volumes[m.from] ??= {})[p.slice(m.to.length)] = t;
  return null;
}
/** Tous les chemins vus par le conteneur. */
function pathsIn(h: Host, b: Box): string[] {
  const all = [...Object.keys(b.img.files), ...Object.keys(b.own)].filter((p) => !mountOf(b, p));
  for (const m of b.mounts) all.push(...(m.from[0] === "/" ? Object.keys(h.fs).filter((p) => under(p, m.from) && !h.fs[p].d).map((p) => m.to + p.slice(m.from.length)) : Object.keys(own(h.d.volumes, m.from) ?? {}).map((p) => m.to + p)));
  h.work(all.length * 20);
  return [...new Set(all)].sort();
}

// ---------- faire tourner ----------
const programOf = (b: Box) => [...b.img.entry, ...b.cmd];
const HELLO = "Hello from Docker!\nThis message shows that your installation appears to be working correctly.\n\nKya : tu viens de lancer ton premier conteneur. Docker a téléchargé l’image, créé une boîte, lancé son programme, et la boîte s’est arrêtée quand il a eu fini.";
type Run = { kind: "web" | "redis" | "app" | "sleep"; app?: App } | { kind: "end"; logs: string[]; code: number };

function program(h: Host, b: Box): Run {
  const p = programOf(b), [cmd = "", ...a] = p;
  const env = envOf(b);
  if (b.img.user !== "root" && !b.img.users.includes(b.img.user)) return { kind: "end", logs: [`unable to find user ${b.img.user}: no matching entries in passwd file`], code: 126 };
  if (cmd === "nginx" && b.img.files["/etc/nginx/nginx.conf"]) return { kind: "web" };
  if (cmd === "redis-server" && b.img.expose.includes(6379)) return { kind: "redis" };
  if (cmd === "sleep") return a[0] === "infinity" ? { kind: "sleep" } : { kind: "end", logs: [], code: 0 };
  if (/^(python3?|flask|gunicorn)$/.test(cmd) && a.length) {
    if (!isPython(b.img)) return { kind: "end", logs: [`exec: "${cmd}": executable file not found in $PATH`], code: 127 };
    const file = a.find((x) => x[0] !== "-") ?? "", path = clean(b.img.dir, file), src = readIn(h, b, path);
    if (src === null) return { kind: "end", logs: [`python3: can't open file '${path}': [Errno 2] No such file or directory`], code: 2 };
    h.work(src.length);
    const app = readApp(path, src, env, b.img.pkgs);
    return app.dead ? { kind: "end", ...app.dead } : { kind: "app", app };
  }
  const r = inside(h, b, p, true);
  return { kind: "end", logs: [r.out, r.err].filter(Boolean).join("\n").split("\n").filter((x, i, all) => all.length > 1 || x), code: r.code };
}
/** Python vient avec l'image officielle ; tout ce qui est construit dessus le garde. */
const isPython = (i: Img) => i.python === true;
export const envOf = (b: Box): Record<string, string> => ({ PATH: "/usr/local/bin:/usr/bin:/bin", HOSTNAME: b.id, ...b.img.env, ...b.env });

/** Démarre un conteneur. Rend l'erreur de Docker (port déjà pris), ou null. */
export function start(h: Host, b: Box): string | null {
  for (const p of b.ports) if (h.busy(p.out) || h.d.boxes.some((x) => x !== b && x.status === "running" && x.ports.some((q) => q.out === p.out))) {
    b.status = "created";
    return `Error response from daemon: driver failed programming external connectivity on endpoint ${b.name}: Bind for 0.0.0.0:${p.out} failed: port is already allocated`;
  }
  const r = program(h, b);
  if (r.kind === "end") {
    const again = r.code !== 0 && b.restart !== "no" && b.restart !== "";
    b.logs = [...b.logs, ...r.logs, ...(again ? r.logs : [])].slice(-60);
    b.status = again ? "restarting" : "exited";
    b.code = r.code;
    return null;
  }
  b.status = "running";
  b.code = 0;
  b.logs = [...b.logs, ...(r.kind === "web" ? ["nginx: ready for start up", "start worker processes"] : r.kind === "redis" ? [`${readIn(h, b, "/data/dump.rdb") ? "DB loaded from disk" : "Server initialized"}`, "Ready to accept connections tcp"] : r.app ? [" * Serving Flask app", ` * Running on http://${r.app.open ? "0.0.0.0" : "127.0.0.1"}:${r.app.port}`] : [])].slice(-60);
  return null;
}
export const stop = (b: Box) => { if (b.status === "running" || b.status === "restarting") { b.status = "exited"; b.code = 0; } };

/** Le conteneur que `from` appelle par ce nom : il faut un réseau commun, créé exprès (le réseau par défaut ne connaît pas les noms). */
const neighbour = (h: Host, from: Box, name: string) => (name === "localhost" || name === "127.0.0.1" ? from : h.d.boxes.find((x) => x.status === "running" && (x.name === name || x.alias.includes(name)) && x.nets.some((n) => n !== "bridge" && from.nets.includes(n))));
const parseRdb = (t: string | null): Record<string, string> => Object.fromEntries((t ?? "").split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
function redis(h: Host, b: Box, op: string, key = "", val = ""): string {
  const db = parseRdb(readIn(h, b, "/data/dump.rdb"));
  const save = () => writeIn(h, b, "/data/dump.rdb", Object.entries(db).map(([k, v]) => `${k}=${v}`).join("\n"));
  if (op === "incr") { const n = Number(own(db, key) ?? 0) + 1; if (!Number.isFinite(n)) return "(error) ERR value is not an integer or out of range"; db[key] = String(n); save(); return String(n); }
  if (op === "set") { db[key] = val.replace(/\n/g, " ").slice(0, 300); save(); return "OK"; }
  if (op === "del") { const had = own(db, key) !== undefined; delete db[key]; save(); return had ? "1" : "0"; }
  if (op === "keys") return Object.keys(db).join("\n") || "(empty array)";
  if (op === "ping") return "PONG";
  return own(db, key) ?? "(nil)";
}

/** Une page demandée à un conteneur, sur un de ses ports. null : personne n'écoute là. */
export function ask(h: Host, b: Box, port: number, path: string, inner = false): Reply | null {
  if (b.status !== "running") return null;
  h.work(500);
  const r = program(h, b);
  const log = (status: number) => { b.logs = [...b.logs, `"GET ${path.slice(0, 60)} HTTP/1.1" ${status}`].slice(-60); };
  if (r.kind === "web" && port === 80) {
    const page = readIn(h, b, clean("/usr/share/nginx/html", `.${path.endsWith("/") ? `${path}index.html` : path}`));
    const reply = page !== null ? { status: 200, body: page } : pathsIn(h, b).some((p) => under(p, "/usr/share/nginx/html")) && path !== "/" ? { status: 404, body: "<h1>404 Not Found</h1>" } : { status: 403, body: "<h1>403 Forbidden</h1>" };
    log(reply.status);
    return reply;
  }
  if (r.kind !== "app" || !r.app || r.app.port !== port || (!r.app.open && !inner)) return null;
  const a = answer(r.app, path, {
    work: h.work,
    read: (p) => readIn(h, b, clean(b.img.dir, p)),
    db: (host, op, key) => {
      const x = neighbour(h, b, host);
      return x && program(h, x).kind === "redis" ? redis(h, x, op, key) : { error: `redis.exceptions.ConnectionError: ${host === "localhost" || host === "127.0.0.1" ? `Error 111 connecting to ${host}:6379. Connection refused.` : `Error -2 connecting to ${host}:6379. Name or service not known.`}` };
    },
  });
  if (a.log) b.logs = [...b.logs, a.log].slice(-60);
  log(a.status);
  return a;
}
/** Une page demandée à l'ordinateur : le port publié mène au conteneur. "coupé" : le port existe, mais rien ne répond derrière. */
export function published(h: Host, port: number, path: string, outside: boolean): Reply | "coupé" | null {
  const b = h.d.boxes.find((x) => x.status === "running" && x.ports.some((p) => p.out === port && !(outside && p.local)));
  return b ? (ask(h, b, b.ports.find((p) => p.out === port)!.in, path) ?? "coupé") : null;
}

/** Une commande lancée dans un conteneur (docker exec, ou à la place de son programme). */
export function inside(h: Host, b: Box, all: string[], alone = false): Out {
  let [cmd = "", ...a] = all;
  if ((cmd === "sh" || cmd === "bash") && a[0] === "-c") { [cmd = "", ...a] = (a[1] ?? "").trim().split(/\s+/); }
  const bad = (m: string, code = 1): Out => ({ out: "", err: m, code });
  const at = (p: string) => clean(b.img.dir, p);
  switch (cmd) {
    case "/hello": return ok(HELLO);
    case "sh": case "bash": case "python": case "python3": case "":
      if (a[0] === "-V" || a[0] === "--version") return ok("Python 3.12.3");
      return alone ? ok() : bad(`Ouvrir ${cmd || "un terminal"} dans la boîte n’est pas simulé ici. Donne la commande d’un coup, par exemple : docker exec ${b.name} ls`);
    case "echo": return ok(a.join(" "));
    case "pwd": return ok(b.img.dir);
    case "whoami": return ok(b.img.user);
    case "id": return ok(b.img.user === "root" ? "uid=0(root) gid=0(root)" : `uid=1000(${b.img.user}) gid=1000(${b.img.user})`);
    case "hostname": return ok(b.id);
    case "env": case "printenv": return a[0] ? (own(envOf(b), a[0]) !== undefined ? ok(envOf(b)[a[0]]) : bad("")) : ok(Object.entries(envOf(b)).map(([k, v]) => `${k}=${v}`).join("\n"));
    case "ls": {
      const dir = at(a.find((x) => x[0] !== "-") ?? "."), files = pathsIn(h, b), flat = dir === "/" ? "" : dir;
      const inIt = [...new Set(files.filter((p) => p.startsWith(`${flat}/`)).map((p) => p.slice(flat.length + 1).split("/")[0]))];
      const hidden = a.some((x) => /^-\w*a/.test(x));
      return inIt.length || dir === b.img.dir || b.mounts.some((m) => m.to === dir) ? ok(inIt.filter((x) => hidden || x[0] !== ".").join("  ")) : files.includes(dir) ? ok(dir) : bad(`ls: cannot access '${dir}': No such file or directory`, 2);
    }
    case "cat": {
      const got = a.map((p) => readIn(h, b, at(p)));
      const lost = got.findIndex((x) => x === null);
      return a.length === 0 ? bad("cat : donne un fichier") : lost < 0 ? ok(got.join("\n")) : bad(`cat: ${a[lost]}: No such file or directory`);
    }
    case "touch": case "rm": case "mkdir":
      if (b.img.user !== "root" && !under(at(a.at(-1) ?? ""), "/tmp")) return bad(`${cmd}: ${a.at(-1)}: Permission denied`);
      if (cmd === "touch" && a[0]) { const e = writeIn(h, b, at(a[0]), readIn(h, b, at(a[0])) ?? ""); return e ? bad(`touch: ${a[0]}: ${e}`) : ok(); }
      return cmd === "mkdir" ? ok() : bad(`${cmd} dans une boîte n’est pas simulé ici.`);
    case "redis-cli":
      if (program(h, b).kind !== "redis") return bad(`exec: "redis-cli": executable file not found in $PATH`, 127);
      return ok(redis(h, b, (a[0] ?? "ping").toLowerCase(), a[1] === "*" ? "" : a[1], a.slice(2).join(" ")));
    case "ping": case "getent": {
      const name = a.filter((x) => !/^(-|\d|hosts$)/.test(x))[0] ?? "", x = neighbour(h, b, name);
      return x ? ok(`64 bytes from ${name} (172.18.0.${2 + h.d.boxes.indexOf(x)}): icmp_seq=1 ttl=64 time=0.1 ms`) : bad(`ping: ${name}: Name or service not known`, 2);
    }
    case "curl": case "wget": {
      const u = /^(?:http:\/\/)?([\w.-]+)(?::(\d{1,5}))?(\/\S*)?$/.exec(a.find((x) => x[0] !== "-") ?? ""), x = u && neighbour(h, b, u[1]);
      const r = x ? ask(h, x, Number(u[2] ?? 80), u[3] ?? "/", x === b) : null;
      return r ? ok(r.body) : bad(`${cmd}: ${u && !x ? `(6) Could not resolve host: ${u[1]}` : "(7) Failed to connect"}`, 7);
    }
    default: return bad(`exec: "${cmd}": executable file not found in $PATH`, 127);
  }
}

// ---------- créer un conteneur ----------
export type Wish = { name?: string; ref: string; cmd: string[]; env: Record<string, string>; ports: Port[]; mounts: Mount[]; nets: string[]; alias: string[]; restart: string; of?: Box["of"] };
const NAMES = ["mbote", "nabemba", "loango", "djoue", "poto", "mayombe", "likouala", "sangha"];
export function create(h: Host, w: Wish, img: Img): Box {
  const { d } = h;
  if (w.name && !/^[a-zA-Z0-9][\w.-]{0,60}$/.test(w.name)) fail(`Error response from daemon: Invalid container name (${w.name}), only [a-zA-Z0-9][a-zA-Z0-9_.-] are allowed`, 125);
  const same = d.boxes.find((x) => x.name === w.name);
  if (same) fail(`docker: Error response from daemon: Conflict. The container name "/${w.name}" is already in use by container "${same.id}". You have to remove (or rename) that container to be able to reuse that name.`, 125);
  if (d.boxes.length >= 30) fail("Trop de conteneurs pour ce Docker simulé : supprimes-en avec docker rm.");
  for (const n of w.nets) if (n !== "bridge" && !d.nets.includes(n)) fail(`docker: Error response from daemon: network ${n} not found`, 125);
  const id = newId(d, w.ref);
  for (const m of w.mounts) {
    if (m.from[0] === "/") { if (!own(h.fs, m.from)) h.mkdir(m.from); }
    // Un volume neuf reçoit d'abord ce que l'image contenait à cet endroit, comme avec le vrai Docker.
    else if (!own(d.volumes, m.from)) d.volumes[m.from] = Object.fromEntries(Object.entries(img.files).filter(([p]) => under(p, m.to) && p !== m.to).map(([p, t]) => [p.slice(m.to.length), t]));
  }
  if (Object.keys(d.volumes).length > 30) fail("Trop de volumes pour ce Docker simulé.");
  const b: Box = { id, name: w.name ?? `${NAMES[d.n % NAMES.length]}_${d.n}`, ref: w.ref, img, status: "created", code: 0, own: {}, env: w.env, ports: w.ports, mounts: w.mounts, nets: w.nets.length ? w.nets : ["bridge"], alias: w.alias, cmd: w.cmd.length ? w.cmd : img.cmd, logs: [], restart: w.restart, of: w.of };
  d.boxes.push(b);
  return b;
}
export function portOf(p: string): Port {
  const m = /^(?:(127\.0\.0\.1|0\.0\.0\.0):)?(\d{1,5}):(\d{1,5})(?:\/tcp)?$/.exec(p);
  if (!m || Number(m[2]) > 65535 || Number(m[3]) > 65535) fail(`docker: invalid port « ${p} ». Il faut deux numéros : le port de l’ordinateur, puis celui du conteneur. Exemple : 8080:80`, 125);
  return { out: Number(m![2]), in: Number(m![3]), local: m![1] === "127.0.0.1" };
}
export function mountFrom(h: Host, v: string): Mount {
  const [from, to, mode] = v.split(":");
  if (!from || !to || to[0] !== "/") fail(`docker: invalid volume specification: '${v}'. Il faut « source:/chemin/dans/le/conteneur ».`, 125);
  if (/^[./~]/.test(from)) return { from: h.path(from), to: clean("/", to), ro: mode === "ro" };
  if (!/^[a-zA-Z0-9][\w.-]{0,60}$/.test(from)) fail(`docker: Error response from daemon: create ${from}: "${from}" includes invalid characters for a local volume name.`, 125);
  return { from, to: clean("/", to), ro: mode === "ro" };
}
export function envFile(h: Host, p: string): Record<string, string> {
  const t = own(h.fs, h.path(p))?.t;
  if (t === undefined) fail(`open ${p}: no such file or directory`, 125);
  return Object.fromEntries(t!.split("\n").map((l) => l.trim()).filter((l) => l && l[0] !== "#" && l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["'](.*)["']$/, "$1")]));
}
/** « --name=web » devient « --name web ». */
export const loose = (a: string[]) => a.flatMap((x) => { const m = /^(--[a-z-]+)=(.*)$/.exec(x); return m ? [m[1], m[2]] : [x]; });

function run(h: Host, raw: string[]): Out {
  const w: Wish = { ref: "", cmd: [], env: {}, ports: [], mounts: [], nets: [], alias: [], restart: "no" };
  let back = false, drop = false, i = 0;
  const a = loose(raw);
  const need = (o: string) => a[++i] ?? fail(`flag needs an argument: ${o}`, 125);
  for (; i < a.length && a[i][0] === "-"; i++) {
    const o = a[i];
    if (o === "-d" || o === "--detach") back = true;
    else if (o === "--rm") drop = true;
    else if (/^-[dit]+$/.test(o)) back ||= o.includes("d");
    else if (o === "--interactive" || o === "--tty") continue;
    else if (o === "--name") w.name = need(o);
    else if (o === "-p" || o === "--publish") w.ports.push(portOf(need(o)));
    else if (o === "-v" || o === "--volume") w.mounts.push(mountFrom(h, need(o)));
    else if (o === "-e" || o === "--env") { const v = need(o), k = v.indexOf("="); if (k > 0) w.env[v.slice(0, k)] = v.slice(k + 1); }
    else if (o === "--env-file") Object.assign(w.env, envFile(h, need(o)));
    else if (o === "--network" || o === "--net") w.nets.push(need(o));
    else if (o === "--network-alias") w.alias.push(need(o));
    else if (o === "--restart") w.restart = need(o);
    else fail(`unknown ${o.startsWith("--") ? "flag" : "shorthand flag"}: ${o}\nSee 'docker run --help'.`, 125);
  }
  if (!a[i]) fail(`"docker run" requires at least 1 argument.\nExemple : docker run hello-world`);
  w.ref = full(a[i]);
  w.cmd = a.slice(i + 1);
  const say: string[] = [], img = fetchImage(h, w.ref, say), b = create(h, w, img), e = start(h, b);
  if (e) return { out: say.join("\n"), err: `docker: ${e}`, code: 125 };
  if (back) { if (drop && b.status === "exited") h.d.boxes = h.d.boxes.filter((x) => x !== b); return ok([...say, b.id].join("\n")); }
  const out = [...say, ...b.logs];
  if (b.status === "running") {
    out.push("^C", "Kya : sans -d, le conteneur occupe tout ton terminal. J’ai fait Ctrl+C pour te le rendre, et il s’est arrêté. Ajoute -d pour le laisser tourner en arrière-plan.");
    stop(b);
  }
  if (drop) h.d.boxes = h.d.boxes.filter((x) => x !== b);
  return { out: out.join("\n"), err: "", code: b.code };
}

// ---------- construire une image ----------
type Ctx = { files: Files; hidden: string[] };
function context(h: Host, dir: string): Ctx {
  const root = own(h.fs, dir);
  if (!root?.d) fail(`ERROR: unable to prepare context: path "${dir}" not found`);
  const rules = (own(h.fs, `${dir}/.dockerignore`)?.t ?? "").split("\n").map((l) => l.trim().replace(/^\.?\/|\/$/g, "")).filter((l) => l && l[0] !== "#").slice(0, 40);
  const files: Files = {}, hidden: string[] = [];
  for (const [p, n] of Object.entries(h.fs)) {
    if (n.d || !under(p, dir) || p === dir) continue;
    const rel = p.slice(dir.length + 1);
    h.work(rules.length * 40 + 20);
    if (rules.some((r) => fits(r.replace(/^\*\*\//, ""), rel))) hidden.push(rel); else files[rel] = n.t ?? "";
  }
  return { files, hidden };
}
/** Une règle de .dockerignore : un nom, un dossier, ou *.fin. */
function fits(rule: string, rel: string): boolean {
  if (rule === rel || rel.startsWith(`${rule}/`)) return true;
  if (!rule.includes("*")) return false;
  const [a, b] = [rule.slice(0, rule.indexOf("*")), rule.slice(rule.lastIndexOf("*") + 1)];
  return rel.length >= a.length + b.length && rel.startsWith(a) && rel.endsWith(b);
}
const VERBS = ["FROM", "RUN", "CMD", "LABEL", "EXPOSE", "ENV", "ADD", "COPY", "ENTRYPOINT", "VOLUME", "USER", "WORKDIR", "ARG", "HEALTHCHECK"];
export type Recipe = { n: number; verb: string; rest: string }[];
export function recipe(text: string): Recipe {
  const out: Recipe = [];
  const rows = text.split("\n");
  for (let i = 0; i < rows.length; i++) {
    const n = i + 1;
    let l = rows[i].trim();
    if (!l || l[0] === "#") continue;
    while (l.endsWith("\\") && i + 1 < rows.length) l = `${l.slice(0, -1).trim()} ${rows[++i].trim()}`;
    const m = /^(\S+)\s*(.*)$/.exec(l)!, verb = m[1].toUpperCase();
    if (!VERBS.includes(verb)) fail(`ERROR: failed to solve: dockerfile parse error on line ${n}: unknown instruction: ${m[1]}`);
    if (!m[2]) fail(`ERROR: failed to solve: dockerfile parse error on line ${n}: ${verb} requires at least one argument`);
    out.push({ n, verb, rest: m[2] });
  }
  if (!out.length) fail("ERROR: failed to solve: the Dockerfile cannot be empty");
  if (out.find((x) => x.verb !== "ARG")?.verb !== "FROM") fail("ERROR: failed to solve: dockerfile parse error on line 1: no build stage in current context (la recette commence toujours par FROM)");
  return out;
}
function argv(rest: string): string[] {
  if (rest[0] !== "[") return rest.trim().split(/\s+/).map((x) => x.replace(/^["'](.*)["']$/, "$1"));
  try { const v: unknown = JSON.parse(rest); if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v as string[]; } catch { /* message ci-dessous */ }
  return fail(`ERROR: la liste ${rest} est mal écrite : des guillemets doubles et des virgules, comme ["python", "app.py"]`);
}

export function build(h: Host, ref: string, dir: string, file = "Dockerfile"): string {
  const text = own(h.fs, clean(dir, file))?.t;
  if (text === undefined) fail(`ERROR: failed to solve: failed to read dockerfile: open ${file}: no such file or directory`);
  const all = recipe(text!), ctx = context(h, dir), stages: Record<string, Img> = {};
  const say = [`[+] Building ${ref}`], count = all.filter((x) => !["CMD", "ENV", "EXPOSE", "USER", "LABEL", "ENTRYPOINT", "ARG", "VOLUME", "HEALTHCHECK"].includes(x.verb)).length;
  let img: Img | null = null, step = 0, stage = 0;
  for (const { n, verb, rest } of all) {
    if (verb === "ARG" || verb === "HEALTHCHECK" || verb === "VOLUME") continue;
    if (verb === "FROM") {
      const m = /^(\S+)(?:\s+as\s+(\S+))?$/i.exec(rest) ?? fail(`ERROR: failed to solve: dockerfile parse error on line ${n}: FROM requires either one or three arguments`);
      const from = own(stages, m[1]) ?? (() => { const r = full(m[1]); const x = localImage(h, r) ?? remoteImage(h, r); if (!x) fail(`ERROR: failed to solve: ${r}: ${r} : cette image n’existe pas`); store(h.d, r, x!); return x!; })();
      img = { ...from, files: { ...from.files }, env: { ...from.env }, users: [...from.users], pkgs: [...from.pkgs], expose: [...from.expose], layers: [{ text: `FROM ${rest}`, mb: from.mb, cached: true }], key: mark(`${from.key}|FROM`) };
      stages[m[2] ?? String(stage)] = img;
      stage++;
      say.push(` => [${++step}/${count}] FROM ${m[1]}`);
      continue;
    }
    const x: Img = img!;
    const line = `${verb} ${rest}`;
    if (verb === "ENV") { for (const [, k, v] of (rest.includes("=") ? rest.matchAll(/(\w+)=("[^"]*"|\S*)/g) : [["", rest.split(/\s+/)[0], rest.split(/\s+/).slice(1).join(" ")]])) x.env[k] = v.replace(/^"(.*)"$/, "$1"); }
    else if (verb === "EXPOSE") x.expose.push(...rest.split(/\s+/).map((p) => parseInt(p, 10)).filter(Number.isFinite));
    else if (verb === "CMD") x.cmd = argv(rest);
    else if (verb === "ENTRYPOINT") { x.entry = argv(rest); x.cmd = []; }
    else if (verb === "USER") x.user = rest.split(":")[0];
    let mb = 0, extra = "";
    if (verb === "WORKDIR") x.dir = clean(x.dir, rest);
    if (verb === "COPY" || verb === "ADD") {
      const parts = argv(rest), flags = parts.filter((p) => p.startsWith("--")), names = parts.filter((p) => !p.startsWith("--")), to = names.pop();
      if (!to || !names.length) fail(`ERROR: failed to solve: dockerfile parse error on line ${n}: ${verb} requires at least two arguments, but only one was provided`);
      const src = flags.find((f) => f.startsWith("--from="))?.slice(7);
      const pool: Files = src === undefined ? ctx.files : Object.fromEntries(Object.entries((own(stages, src) ?? fail(`ERROR: failed to solve: ${src} : étape inconnue`)).files).map(([p, t]) => [p.slice(1), t]));
      const got: [string, string][] = [];
      for (const s of names) {
        const rel = clean("/", s).slice(1), hits = Object.entries(pool).filter(([p]) => !rel || p === rel || p.startsWith(`${rel}/`) || (rel.includes("*") && fits(rel, p)));
        if (!hits.length) fail(`${say.join("\n")}\nERROR: failed to solve: failed to compute cache key: "/${rel}": not found${src === undefined && ctx.hidden.some((p) => p === rel) ? " (il est dans .dockerignore)" : ""}`);
        const many = names.length > 1 || /\/$|^\.$/.test(to!) || clean(x.dir, to!) === x.dir;
        for (const [p, t] of hits) got.push([p === rel ? (many ? clean(clean(x.dir, to!), p.split("/").pop()!) : clean(x.dir, to!)) : clean(clean(x.dir, to!), rel && !rel.includes("*") ? p.slice(rel.length + 1) : p), t]);
      }
      h.work(got.reduce((k, [, t]) => k + t.length, 0) * 2);
      for (const [p, t] of got) x.files[p] = t;
      if (Object.keys(x.files).length > 400) fail("Trop de fichiers pour cette image simulée.");
      extra = got.map(([p, t]) => `${p}=${t}`).join("\u0001");
      mb = 0.01;
    }
    if (verb === "RUN") {
      for (const cmd of rest.split("&&")) {
        const [c, ...a] = argv(cmd.trim());
        const stopHere = (m: string, code = 1): never => fail(`${say.join("\n")}\n => ERROR [${step + 1}/${count}] ${line}\n${m}\nERROR: failed to solve: process "/bin/sh -c ${rest}" did not complete successfully: exit code: ${code}`);
        const pip = /^python3?$/.test(c) && a[0] === "-m" && a[1] === "pip" ? a.slice(2) : /^pip3?$/.test(c) ? a : null;
        if (pip) {
          if (!isPython(x)) stopHere(`/bin/sh: ${c}: not found`, 127);
          if (pip[0] !== "install") continue;
          const list: string[] = [];
          for (let k = 1; k < pip.length; k++) {
            if (pip[k] === "-r") {
              const f = pip[++k] ?? "", t = own(x.files, clean(x.dir, f));
              if (t === undefined) stopHere(`ERROR: Could not open requirements file: [Errno 2] No such file or directory: '${f}'`);
              list.push(...t!.split("\n").map((l) => l.replace(/#.*/, "").trim()).filter(Boolean));
            } else if (pip[k][0] !== "-") list.push(pip[k]);
          }
          for (const raw of list.slice(0, 30)) {
            const name = raw.split(/[=<>~![]/)[0].trim().toLowerCase();
            if (own(PIP, name) === undefined) stopHere(`ERROR: No matching distribution found for ${raw}`);
            if (!x.pkgs.includes(name)) { x.pkgs.push(name); mb += PIP[name]; }
          }
          if (!pip.includes("--no-cache-dir")) mb *= 1.5;
        } else if (c === "useradd" || c === "adduser") { const u = a.filter((o) => /^[a-z][\w-]*$/.test(o)).at(-1); if (u) x.users.push(u); }
        else if (c === "apt-get" || c === "apt" || c === "apk") mb += a.includes("install") || a.includes("add") ? 30 : 5;
        else if (!["mkdir", "chown", "chmod", "echo", "rm", "true", "groupadd", "addgroup", "ls", "cd"].includes(c)) stopHere(`/bin/sh: ${c}: not found`, 127);
      }
      extra = "";
    }
    x.key = mark(`${x.key}|${line}|${extra}`);
    if (["WORKDIR", "COPY", "ADD", "RUN"].includes(verb)) {
      const cached = h.d.cache.includes(x.key);
      if (!cached) h.d.cache = [...h.d.cache, x.key].slice(-300);
      x.layers = [...x.layers, { text: line, mb, cached }];
      say.push(` => ${cached ? "CACHED " : ""}[${++step}/${count}] ${line}${cached ? "" : verb === "RUN" ? `   ${mb > 5 ? "24,6" : "1,2"} s` : "   0,1 s"}`);
      x.mb += mb;
    } else x.layers = [...x.layers, { text: line, mb: 0, cached: true }];
  }
  store(h.d, ref, img!);
  return [...say, ` => naming to ${ref}`].join("\n");
}

// ---------- les commandes ----------
export const size = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(2)}GB` : mb < 1 ? `${Math.max(1, Math.round(mb * 1000))}kB` : `${Math.round(mb)}MB`);
export const statusOf = (b: Box) => (b.status === "running" ? "Up 2 minutes" : b.status === "restarting" ? `Restarting (${b.code}) 5 seconds ago` : b.status === "created" ? "Created" : `Exited (${b.code}) 1 minute ago`);
const portsText = (b: Box) => (b.status !== "running" ? "" : [...b.ports.map((p) => `${p.local ? "127.0.0.1" : "0.0.0.0"}:${p.out}->${p.in}/tcp`), ...b.img.expose.filter((e) => !b.ports.some((p) => p.in === e)).map((e) => `${e}/tcp`)].join(", "));
export const list = (boxes: Box[]) => table([["CONTAINER ID", "IMAGE", "STATUS", "PORTS", "NAMES"], ...boxes.map((b) => [b.id.slice(0, 12), b.ref.replace(/:latest$/, ""), statusOf(b), portsText(b), b.name])]);
export function findBox(h: Host, name: string | undefined, verb: string): Box {
  if (!name) fail(`"docker ${verb}" requires at least 1 argument. Donne le nom du conteneur (docker ps -a les montre).`);
  return h.d.boxes.find((b) => b.name === name) ?? h.d.boxes.find((b) => name!.length > 2 && b.id.startsWith(name!)) ?? fail(`Error response from daemon: No such container: ${name}`);
}
/** Une action sur plusieurs conteneurs : les noms réussis d'un côté, les erreurs de l'autre. */
function each(names: string[], verb: string, h: Host, act: (b: Box) => string | null): Out {
  if (!names.length) findBox(h, undefined, verb);
  const done: string[] = [], bad: string[] = [];
  for (const n of names) try { const b = findBox(h, n, verb), e = act(b); if (e) bad.push(e); else done.push(n); } catch (e) { if (!(e instanceof DockerError)) throw e; bad.push(e.message); }
  return { out: done.join("\n"), err: bad.join("\n"), code: bad.length ? 1 : 0 };
}
export function remove(h: Host, b: Box, force: boolean): string | null {
  if (b.status !== "exited" && b.status !== "created" && !force) return `Error response from daemon: cannot remove container "/${b.name}": container is running: stop the container before removing or force remove`;
  h.d.boxes = h.d.boxes.filter((x) => x !== b);
  return null;
}
const HELP = "Images : docker images | build -t nom . | pull | push | tag | rmi\nConteneurs : docker run | ps -a | logs | exec | stop | start | restart | rm\nLe reste : docker volume | network | compose | inspect | history | system df";

export function docker(h: Host, a: string[]): Out {
  const { d } = h, [verb = "", ...raw] = a, rest = loose(raw);
  const names = rest.filter((x) => x[0] !== "-"), has = (...f: string[]) => f.some((x) => rest.includes(x));
  switch (verb) {
    case "": case "help": case "--help": return ok(HELP);
    case "version": case "--version": case "-v": return ok("Docker version 28.1.0 (simulé par KyaCode)");
    case "run": return run(h, raw);
    case "ps": return ok(list(d.boxes.filter((b) => has("-a", "--all") || b.status === "running" || b.status === "restarting").reverse()));
    case "container": return names[0] === "prune" ? (d.boxes = d.boxes.filter((b) => b.status === "running" || b.status === "restarting"), ok("Deleted Containers")) : docker(h, raw[0] === "ls" ? ["ps", ...raw.slice(1)] : raw);
    case "images": return ok(table([["REPOSITORY", "TAG", "IMAGE ID", "SIZE"], ...d.images.map(({ ref, img }) => [...split(ref), mark(img.key), size(img.mb)])]));
    case "image": return raw[0] === "prune" ? docker(h, ["system", "prune", ...raw.slice(1)]) : docker(h, raw[0] === "ls" ? ["images"] : raw[0] === "rm" ? ["rmi", ...raw.slice(1)] : raw);
    case "pull": {
      const ref = full(names[0] ?? fail('"docker pull" requires exactly 1 argument.')), img = remoteImage(h, ref) ?? fail(missing(ref));
      const same = localImage(h, ref)?.key === img.key;
      store(d, ref, img);
      return ok(`${split(ref)[1]}: Pulling from ${split(ref)[0]}\nStatus: ${same ? "Image is up to date" : "Downloaded newer image"} for ${ref}`);
    }
    case "push": {
      const ref = full(names[0] ?? fail('"docker push" requires exactly 1 argument.')), img = localImage(h, ref) ?? fail(`An image does not exist locally with the tag: ${split(ref)[0]}`);
      if (!ref.startsWith(`${REGISTRY}/`)) fail(`The push refers to repository [docker.io/${split(ref)[0].includes("/") ? "" : "library/"}${split(ref)[0]}]\ndenied: requested access to the resource is denied\nKya : notre registre s’appelle ${REGISTRY}. Le nom de l’image doit commencer par ${REGISTRY}/`);
      if (Object.keys(h.hub).length > 40) fail("Le registre simulé est plein.");
      h.hub[ref] = img;
      return ok(`The push refers to repository [${split(ref)[0]}]\n${split(ref)[1]}: digest: sha256:${mark(img.key)} size: ${img.layers.length}`);
    }
    case "tag": {
      if (names.length !== 2) fail('"docker tag" requires exactly 2 arguments. Exemple : docker tag boutique boutique:1.0');
      const img = localImage(h, full(names[0])) ?? fail(`Error response from daemon: No such image: ${full(names[0])}`);
      store(d, full(names[1]), img);
      return ok();
    }
    case "rmi": {
      if (!names.length) fail('"docker rmi" requires at least 1 argument.');
      for (const n of names) {
        const ref = full(n), img = localImage(h, ref) ?? fail(`Error response from daemon: No such image: ${ref}`), used = d.boxes.find((b) => b.ref === ref && b.img.key === img.key);
        if (used && !(has("-f") && used.status !== "running")) fail(`Error response from daemon: conflict: unable to remove repository reference "${n}" (must force) - container ${used.id} is using its referenced image`);
        d.images = d.images.filter((x) => x.ref !== ref);
      }
      return ok(names.map((n) => `Untagged: ${full(n)}`).join("\n"));
    }
    case "history": { const img = localImage(h, full(names[0] ?? "x")) ?? fail(`Error response from daemon: No such image: ${names[0] ?? ""}`); return ok(table([["CREATED BY", "SIZE"], ...[...img.layers].reverse().map((l) => [l.text.slice(0, 60), size(l.mb)])])); }
    case "build": {
      let ref = "", file: string | undefined, dir: string | undefined;
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === "-t" || rest[i] === "--tag") ref = full(rest[++i] ?? "");
        else if (rest[i] === "-f" || rest[i] === "--file") file = rest[++i];
        else if (rest[i] === "--no-cache") d.cache = [];
        else if (rest[i][0] === "-") fail(`unknown flag: ${rest[i]}\nSee 'docker build --help'.`, 125);
        else dir = rest[i];
      }
      if (!dir) fail('"docker build" requires exactly 1 argument.\nKya : il manque le point à la fin. Il veut dire « le dossier où je suis ».');
      return ok(build(h, ref || full(`sans-nom-${(d.n += 1)}`), h.path(dir!), file));
    }
    case "stop": return each(names.filter((x) => !/^\d$/.test(x)), verb, h, (b) => (stop(b), null));
    case "kill": return each(names, verb, h, (b) => (stop(b), null));
    case "start": return each(names, verb, h, (b) => (b.status === "running" ? null : start(h, b)));
    case "restart": return each(names, verb, h, (b) => (stop(b), start(h, b)));
    case "rm": return each(names, verb, h, (b) => remove(h, b, rest.some((x) => /^-\w*f|^--force/.test(x))));
    case "logs": {
      const k = rest.findIndex((x) => x === "--tail" || x === "-n"), n = k >= 0 ? Number(rest[k + 1]) : 60;
      return ok(findBox(h, names.filter((x) => !/^\d+$/.test(x))[0], verb).logs.slice(-Math.max(1, n || 60)).join("\n"));
    }
    case "exec": {
      let i = 0;
      while (raw[i]?.[0] === "-") i++;
      const b = findBox(h, raw[i], verb);
      if (b.status !== "running") fail(`Error response from daemon: container ${b.id} is not running`);
      if (!raw[i + 1]) fail(`"docker exec" requires at least 2 arguments. Exemple : docker exec ${b.name} ls`);
      return inside(h, b, raw.slice(i + 1));
    }
    case "inspect": {
      const b = findBox(h, names[0], verb);
      return ok(JSON.stringify({ Name: b.name, Image: b.ref, Status: b.status, ExitCode: b.code, Cmd: programOf(b), Env: Object.entries(envOf(b)).map(([k, v]) => `${k}=${v}`), Ports: b.ports.map((p) => `${p.out}->${p.in}`), Mounts: b.mounts.map((m) => `${m.from}:${m.to}`), Networks: b.nets, RestartPolicy: b.restart, User: b.img.user }, null, 2));
    }
    case "volume": {
      const [what, name] = names;
      if (what === "ls") return ok(table([["DRIVER", "VOLUME NAME"], ...Object.keys(d.volumes).map((v) => ["local", v])]));
      if (what === "create" && name) { mountFrom(h, `${name}:/x`); d.volumes[name] ??= {}; return ok(name); }
      if (what === "rm" && name) {
        if (!own(d.volumes, name)) fail(`Error response from daemon: get ${name}: no such volume`);
        const b = d.boxes.find((x) => x.mounts.some((m) => m.from === name));
        if (b) fail(`Error response from daemon: remove ${name}: volume is in use - [${b.id}]`);
        delete d.volumes[name];
        return ok(name);
      }
      if (what === "inspect" && name) return own(d.volumes, name) ? ok(`Nom : ${name}\nFichiers : ${Object.keys(d.volumes[name]).join("  ") || "(vide)"}`) : fail(`Error response from daemon: get ${name}: no such volume`);
      return fail("Usage : docker volume ls | create nom | inspect nom | rm nom");
    }
    case "network": {
      const [what, name, who] = names;
      if (what === "ls") return ok(table([["NAME", "DRIVER"], ["bridge", "bridge"], ...d.nets.map((n) => [n, "bridge"])]));
      if (what === "create" && name) { if (d.nets.includes(name) || name === "bridge") fail(`Error response from daemon: network with name ${name} already exists`); if (d.nets.length > 20 || name.length > 60) fail("Trop de réseaux pour ce Docker simulé."); d.nets.push(name); return ok(newId(d, name)); }
      if (what && ["rm", "connect", "inspect"].includes(what) && !d.nets.includes(name ?? "")) fail(`Error response from daemon: network ${name ?? ""} not found`);
      if (what === "rm") { if (d.boxes.some((b) => b.status === "running" && b.nets.includes(name))) fail(`Error response from daemon: error while removing network: network ${name} has active endpoints`); d.nets = d.nets.filter((n) => n !== name); return ok(name); }
      if (what === "connect") { const b = findBox(h, who, "network connect"); if (!b.nets.includes(name)) b.nets = [...b.nets, name]; return ok(); }
      if (what === "inspect") return ok(`Réseau : ${name}\nConteneurs : ${d.boxes.filter((b) => b.nets.includes(name)).map((b) => b.name).join("  ") || "(aucun)"}`);
      return fail("Usage : docker network ls | create nom | connect réseau conteneur | inspect nom | rm nom");
    }
    case "system": {
      if (names[0] === "df") return ok(table([["TYPE", "TOTAL", "SIZE"], ["Images", String(d.images.length), size(d.images.reduce((n, x) => n + x.img.mb, 0))], ["Containers", String(d.boxes.length), "0kB"], ["Local Volumes", String(Object.keys(d.volumes).length), "1MB"]]));
      if (names[0] !== "prune") fail("Usage : docker system df | prune");
      if (verb === "system") d.boxes = d.boxes.filter((b) => b.status === "running" || b.status === "restarting");
      const before = d.images.length;
      if (has("-a", "--all")) d.images = d.images.filter((x) => d.boxes.some((b) => b.ref === x.ref));
      return ok(`Images supprimées : ${before - d.images.length}. Conteneurs arrêtés : supprimés. Les volumes ne sont pas touchés.`);
    }
    case "login": return ok("Ici, tu es déjà connecté·e au registre. Dans la vraie vie, docker login demande ton compte.");
    default: return fail(`docker: '${verb}' is not a docker command.\nSee 'docker --help'`);
  }
}

export const emptyDocker = (more: Partial<Docker> = {}): Docker => ({ images: [], boxes: [], volumes: {}, nets: [], cache: [], n: 0, pip: [], ...more });
/** Copie de travail : les images, jamais modifiées après leur construction, sont partagées. */
export const cloneDocker = (d: Docker): Docker => ({
  ...d,
  images: [...d.images],
  boxes: d.boxes.map((b) => ({ ...b, own: { ...b.own }, nets: [...b.nets] })),
  volumes: Object.fromEntries(Object.entries(d.volumes).map(([k, v]) => [k, { ...v }])),
  nets: [...d.nets],
  cache: [...d.cache],
  pip: [...d.pip],
  ...(d.kube && { kube: { turn: d.kube.turn, deps: d.kube.deps.map((x) => ({ ...x, history: [...x.history] })), services: d.kube.services.map((x) => ({ ...x })), pods: d.kube.pods.map((x) => ({ ...x })) } }),
});
