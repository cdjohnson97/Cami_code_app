// docker compose : lit compose.yaml et met les conteneurs dans l'état qu'il décrit. Voir engine.ts.
import { build, clean, create, DockerError, docker, envFile, fetchImage, full, inside, list, localImage, mark, mountFrom, ok, portOf, remove, start, stop, type Box, type Host, type Mount, type Out, type Port } from "./engine";
import { isMap, parseYaml, YamlError, type Yaml } from "./yaml";

type Service = { name: string; ref: string; build: { dir: string; file?: string } | null; ports: Port[]; env: Record<string, string>; mounts: Mount[]; after: string[]; restart: string; cmd: string[] };
export type Project = { name: string; services: Service[]; volumes: string[]; warn: string[] };
const FILES = ["compose.yaml", "compose.yml", "docker-compose.yml", "docker-compose.yaml"];
const KEYS = ["image", "build", "ports", "environment", "env_file", "volumes", "depends_on", "restart", "command", "container_name", "networks", "healthcheck", "expose"];
const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined);
const fail = (m: string): never => { throw new DockerError(m, 1); };
const str = (v: Yaml | undefined) => (v === null || v === undefined ? "" : String(v));

/** Lit le fichier du dossier `dir`, ou explique ce qui ne va pas. */
export function readProject(h: Host, dir: string, file?: string): Project {
  const name = file ?? FILES.find((f) => own(h.fs, clean(dir, f))) ?? fail("no configuration file provided: not found\nKya : il faut un fichier compose.yaml dans ce dossier.");
  const raw = own(h.fs, clean(dir, name))?.t ?? fail(`open ${name}: no such file or directory`);
  const warn: string[] = [];
  const dot = own(h.fs, clean(dir, ".env")) ? envFile(h, clean(dir, ".env")) : {};
  const text = raw.replace(/\$\{(\w+)(?::?-([^}]*))?\}/g, (_all, k: string, or?: string) => {
    const v = own(dot, k) ?? or;
    if (v === undefined) warn.push(`WARN[0000] The "${k}" variable is not set. Defaulting to a blank string.`);
    return (v ?? "").slice(0, 200);
  });
  h.work(text.length * 4);
  let doc: Yaml;
  try { doc = parseYaml(text)[0] ?? null; } catch (e) { if (e instanceof YamlError) return fail(e.message); throw e; }
  if (!isMap(doc) || !isMap(doc.services)) return fail(`${name} : il faut une clé « services » avec au moins un service dessous.`);
  for (const k of Object.keys(doc)) if (!["services", "volumes", "networks", "name", "version"].includes(k)) fail(`validating ${name}: additional properties '${k}' not allowed`);
  const project = (str(doc.name) || (dir.split("/").pop() ?? "projet")).toLowerCase().replace(/[^a-z0-9_-]/g, "") || "projet";
  const volumes = isMap(doc.volumes) ? Object.keys(doc.volumes) : [];
  const all = Object.keys(doc.services);
  if (all.length > 10) fail("Trop de services pour ce Docker simulé.");
  const services = all.map((svc): Service => {
    const s = (doc as { services: Record<string, Yaml> }).services[svc];
    if (!isMap(s)) return fail(`services.${svc} must be a mapping\nKya : sous « ${svc}: », décale image ou build de deux espaces.`);
    const wrong = Object.keys(s).find((k) => !KEYS.includes(k));
    if (wrong) fail(`validating ${name}: services.${svc} additional properties '${wrong}' not allowed`);
    if (!s.image && !s.build) fail(`service "${svc}" has neither an image nor a build context specified: invalid compose project`);
    const list = (k: string): string[] => { const v = s[k]; if (v === undefined || v === null) return []; if (!Array.isArray(v)) return fail(`services.${svc}.${k} must be a list\nKya : commence chaque ligne par un tiret.`); return v.map(str); };
    const env: Record<string, string> = {};
    for (const f of Array.isArray(s.env_file) ? s.env_file : s.env_file ? [s.env_file] : []) Object.assign(env, envFile(h, clean(dir, str(f))));
    if (Array.isArray(s.environment)) for (const l of s.environment.map(str)) { const k = l.indexOf("="); if (k > 0) env[l.slice(0, k)] = l.slice(k + 1); else fail(`services.${svc}.environment : écris « NOM=valeur » après le tiret, ou « NOM: valeur » sans tiret.`); }
    else if (isMap(s.environment)) for (const [k, v] of Object.entries(s.environment)) env[k] = str(v);
    const mounts = list("volumes").map((v) => {
      const m = mountFrom({ ...h, path: (p) => (/^[~/]/.test(p) ? h.path(p) : clean(dir, p)) }, v);
      if (m.from[0] === "/") return m;
      if (!volumes.includes(m.from)) fail(`service "${svc}" refers to undefined volume ${m.from}: invalid compose project\nKya : déclare-le tout en bas du fichier, sous « volumes: ».`);
      return { ...m, from: `${project}_${m.from}` };
    });
    const after = isMap(s.depends_on) ? Object.keys(s.depends_on) : list("depends_on");
    for (const d of after) if (!all.includes(d)) fail(`service "${svc}" depends on undefined service "${d}": invalid compose project`);
    const b = isMap(s.build) ? { dir: clean(dir, str(s.build.context) || "."), ...(s.build.dockerfile ? { file: str(s.build.dockerfile) } : {}) } : s.build ? { dir: clean(dir, str(s.build)) } : null;
    return { name: svc, ref: full(str(s.image) || `${project}-${svc.toLowerCase()}`), build: b, ports: list("ports").map(portOf), env, mounts, after, restart: str(s.restart) || "no", cmd: Array.isArray(s.command) ? s.command.map(str) : str(s.command).split(/\s+/).filter(Boolean) };
  });
  return { name: project, services, volumes: volumes.map((v) => `${project}_${v}`), warn };
}

/** Les services dans l'ordre : ceux dont les autres dépendent d'abord. */
function ordered(p: Project): Service[] {
  const out: Service[] = [], open = new Set<string>();
  const add = (s: Service) => {
    if (out.includes(s)) return;
    if (open.has(s.name)) fail(`dependency cycle detected: ${s.name}`);
    open.add(s.name);
    for (const d of s.after) add(p.services.find((x) => x.name === d)!);
    out.push(s);
  };
  p.services.forEach(add);
  return out;
}
const boxesOf = (h: Host, p: string) => h.d.boxes.filter((b) => b.of?.project === p);

export function compose(h: Host, raw: string[]): Out {
  let file: string | undefined, a = [...raw];
  if (a[0] === "-f") { file = a[1]; a = a.slice(2); }
  const [verb = "", ...rest] = a, dir = h.path("."), names = rest.filter((x) => x[0] !== "-"), has = (...f: string[]) => f.some((x) => rest.includes(x));
  if (!["up", "down", "ps", "logs", "stop", "start", "restart", "exec", "build", "pull", "config", "images"].includes(verb)) return fail(verb ? `unknown docker command: "compose ${verb}"` : "Usage : docker compose up -d | down | ps | logs service | exec service commande | build | restart | config");
  const p = readProject(h, dir, file), mine = () => boxesOf(h, p.name), say = [...p.warn];
  const pick = (what: string[]) => { for (const n of what) if (!p.services.some((s) => s.name === n)) fail(`no such service: ${n}`); return p.services.filter((s) => !what.length || what.includes(s.name)); };
  const boxOf = (svc: string) => mine().find((b) => b.of!.service === svc);
  const make = (s: Service) => { say.push(build(h, s.ref, s.build!.dir, s.build!.file)); };

  switch (verb) {
    case "config": return ok([...say, `name: ${p.name}`, "services:", ...p.services.flatMap((s) => [`  ${s.name}:`, `    image: ${s.ref}`, ...s.ports.map((x) => `    port: ${x.out} -> ${x.in}`), ...Object.entries(s.env).map(([k, v]) => `    ${k}: ${v}`), ...s.mounts.map((m) => `    volume: ${m.from} -> ${m.to}`)])].join("\n"));
    case "build": for (const s of pick(names)) if (s.build) make(s); return ok(say.join("\n"));
    case "pull": for (const s of pick(names)) if (!s.build) say.push(docker(h, ["pull", s.ref]).out); return ok(say.join("\n"));
    case "ps": case "images": return ok(list(mine().filter((b) => has("-a", "--all") || b.status !== "exited")));
    case "logs": return ok(pick(names).flatMap((s) => (boxOf(s.name)?.logs ?? []).slice(-20).map((l) => `${s.name}-1  | ${l}`)).join("\n"));
    case "exec": {
      const svc = names[0] ?? fail("docker compose exec : donne un service, puis une commande."), b = boxOf(svc);
      pick([svc]);
      if (b?.status !== "running") return fail(`service "${svc}" is not running`);
      return inside(h, b, rest.slice(rest.indexOf(svc) + 1));
    }
    case "stop": case "start": case "restart": {
      const bad: string[] = [];
      for (const s of pick(names)) { const b = boxOf(s.name); if (!b) continue; if (verb !== "start") stop(b); if (verb !== "stop") { const e = start(h, b); if (e) bad.push(e); } say.push(` ✔ Container ${b.name}  ${verb === "stop" ? "Stopped" : "Started"}`); }
      return { out: say.join("\n"), err: bad.join("\n"), code: bad.length ? 1 : 0 };
    }
    case "down": {
      for (const b of mine()) { remove(h, b, true); say.push(` ✔ Container ${b.name}  Removed`); }
      if (has("-v", "--volumes")) for (const v of p.volumes) if (own(h.d.volumes, v)) { delete h.d.volumes[v]; say.push(` ✔ Volume ${v}  Removed`); }
      h.d.nets = h.d.nets.filter((n) => n !== `${p.name}_default`);
      return ok([...say, ` ✔ Network ${p.name}_default  Removed`].join("\n"));
    }
  }
  // up : ne touche qu'à ce qui a changé.
  const net = `${p.name}_default`, bad: string[] = [], started: Box[] = [];
  const wanted = pick(names);
  if (!h.d.nets.includes(net)) { h.d.nets.push(net); say.push(` ✔ Network ${net}  Created`); }
  for (const v of p.volumes) if (!own(h.d.volumes, v)) say.push(` ✔ Volume ${v}  Created`);
  for (const s of ordered(p)) {
    if (names.length && !wanted.includes(s) && !wanted.some((w) => w.after.includes(s.name))) continue;
    if (s.build && (has("--build") || !localImage(h, s.ref))) make(s);
    const img = fetchImage(h, s.ref, say), conf = mark(JSON.stringify([s.ref, s.ports, s.env, s.mounts, s.restart, s.cmd])), old = boxOf(s.name);
    let b = old;
    if (old && (old.of!.conf !== conf || old.img.key !== img.key || has("--force-recreate"))) { remove(h, old, true); b = undefined; }
    if (b?.status === "running") { say.push(` ✔ Container ${b.name}  Running`); continue; }
    b ??= create(h, { name: `${p.name}-${s.name}-1`, ref: s.ref, cmd: s.cmd, env: s.env, ports: s.ports, mounts: s.mounts, nets: [net], alias: [s.name], restart: s.restart, of: { project: p.name, service: s.name, conf } }, img);
    const e = start(h, b);
    if (e) bad.push(e); else { say.push(` ✔ Container ${b.name}  ${old ? "Recreated" : "Started"}`); started.push(b); }
  }
  for (const v of p.volumes) h.d.volumes[v] ??= {};
  if (!has("-d", "--detach") && started.length) {
    for (const b of started) say.push(...b.logs.slice(-6).map((l) => `${b.of!.service}-1  | ${l}`));
    say.push("^C", "Kya : sans -d, Compose occupe ton terminal, et Ctrl+C arrête tout. Ajoute -d pour laisser tourner.");
    started.forEach(stop);
  }
  return { out: say.join("\n"), err: bad.join("\n"), code: bad.length ? 1 : 0 };
}
