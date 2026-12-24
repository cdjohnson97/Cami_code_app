// kubectl, pour la découverte de Kubernetes : on décrit ce qu'on veut (tant de copies de telle image), et le chef d'orchestre s'en charge.
import { ask, DockerError, full, localImage, loose, mark, ok, remoteImage, start, table, type Box, type Deployment, type Host, type Img, type Kube, type Out, type Pod } from "./engine";
import type { Reply } from "./app";
import { isMap, parseYaml, YamlError, type Yaml } from "./yaml";

const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined);
const fail = (m: string): never => { throw new DockerError(m, 1); };
const MAX = 12;
const image = (h: Host, ref: string): Img | null => localImage(h, ref) ?? remoteImage(h, ref);
/** Le conteneur d'un pod, recréé à la demande : un pod ne garde rien. */
const boxFor = (p: Pod, img: Img): Box => ({ id: p.name, name: p.name, ref: p.ref, img, status: "created", code: 0, own: {}, env: p.env, ports: [], mounts: [], nets: [], alias: [], cmd: img.cmd, logs: [], restart: "no" });

function pod(h: Host, d: Deployment): Pod {
  const p: Pod = { name: `${d.name}-${mark(d.ref + JSON.stringify(d.env)).slice(0, 5)}-${mark(`pod#${(h.d.n += 1)}`).slice(0, 5)}`, of: d.name, ref: d.ref, env: d.env, status: "Running", restarts: 0, logs: [] };
  const img = image(h, d.ref);
  if (!img) return { ...p, status: "ImagePullBackOff" };
  const b = boxFor(p, img);
  start(h, b);
  return { ...p, logs: b.logs, ...(b.status === "running" ? {} : { status: "CrashLoopBackOff" as const, restarts: 3 }) };
}
const fresh = (p: Pod, d: Deployment) => p.of === d.name && p.ref === d.ref && JSON.stringify(p.env) === JSON.stringify(d.env);

/** Rapproche ce qui tourne de ce qui est demandé. Une nouvelle version cassée ne remplace jamais les anciennes copies. */
function settle(h: Host, k: Kube) {
  k.pods = k.pods.filter((p) => k.deps.some((d) => d.name === p.of));
  for (const d of k.deps) {
    const mine = k.pods.filter((p) => p.of === d.name), others = k.pods.filter((p) => p.of !== d.name);
    let good = mine.filter((p) => fresh(p, d) && p.status === "Running");
    const old = mine.filter((p) => !fresh(p, d) && p.status === "Running");
    while (good.length < d.replicas) {
      const p = pod(h, d);
      if (p.status !== "Running") { good = [...good, mine.find((x) => fresh(x, d) && x.status !== "Running") ?? p]; break; }
      good.push(p);
    }
    const broken = good.some((p) => p.status !== "Running");
    k.pods = [...others, ...(broken ? old.slice(0, d.replicas) : []), ...good.slice(0, Math.max(d.replicas, broken ? 1 : 0))];
  }
}
const set = (k: Kube, d: Deployment, next: { ref: string; env: Record<string, string> }) => {
  if (d.ref === next.ref && JSON.stringify(d.env) === JSON.stringify(next.env)) return false;
  d.history = [...d.history, { ref: d.ref, env: d.env }].slice(-10);
  Object.assign(d, next);
  return true;
};

const at = (v: Yaml | undefined, ...path: (string | number)[]): Yaml | undefined => path.reduce<Yaml | undefined>((x, p) => (typeof p === "number" ? (Array.isArray(x) ? x[p] : undefined) : isMap(x) ? own(x, p) : undefined), v);
const count = (v: Yaml | undefined, what: string) => { const n = Number(v); return Number.isInteger(n) && n >= 0 && n <= MAX ? n : fail(`${what} : il faut un nombre entier entre 0 et ${MAX}, dans ce Kubernetes simulé.`); };

function apply(h: Host, k: Kube, file: string): string {
  const t = own(h.fs, h.path(file))?.t ?? fail(`error: the path "${file}" does not exist`);
  h.work(t.length * 4);
  let docs: Yaml[];
  try { docs = parseYaml(t); } catch (e) { if (e instanceof YamlError) return fail(`error: error parsing ${file}: ${e.message}`); throw e; }
  const say: string[] = [];
  for (const doc of docs) {
    const kind = at(doc, "kind"), name = String(at(doc, "metadata", "name") ?? "");
    if (!at(doc, "apiVersion")) fail(`error: error validating "${file}": apiVersion not set`);
    if (!/^[a-z0-9]([a-z0-9-]{0,40}[a-z0-9])?$/.test(name)) fail(`The ${String(kind)} "${name}" is invalid: metadata.name : des lettres minuscules, des chiffres et des tirets.`);
    if (kind === "Deployment") {
      const c = at(doc, "spec", "template", "spec", "containers", 0), app = at(doc, "spec", "selector", "matchLabels", "app");
      if (!isMap(c) || !c.image) fail(`The Deployment "${name}" is invalid: spec.template.spec.containers[0].image: Required value`);
      if (!app || app !== at(doc, "spec", "template", "metadata", "labels", "app")) fail(`The Deployment "${name}" is invalid: spec.template.metadata.labels: Invalid value: selector does not match template labels`);
      const vars = at(c, "env"), env = Object.fromEntries((Array.isArray(vars) ? vars : []).map((e) => [String(at(e, "name")), String(at(e, "value") ?? "")]));
      const ref = full(String(at(c, "image"))), replicas = count(at(doc, "spec", "replicas") ?? 1, "spec.replicas");
      const d = k.deps.find((x) => x.name === name);
      if (d) { const changed = set(k, d, { ref, env }) || d.replicas !== replicas; d.replicas = replicas; d.app = String(app); say.push(`deployment.apps/${name} ${changed ? "configured" : "unchanged"}`); }
      else {
        if (k.deps.length >= 6) fail("Trop de déploiements pour ce Kubernetes simulé.");
        k.deps.push({ name, app: String(app), box: String(at(c, "name") ?? name), ref, env, replicas, history: [] });
        say.push(`deployment.apps/${name} created`);
      }
    } else if (kind === "Service") {
      const p = at(doc, "spec", "ports", 0), port = Number(at(p, "port")), node = at(p, "nodePort");
      if (!Number.isInteger(port)) fail(`The Service "${name}" is invalid: spec.ports[0].port: Required value`);
      if (node !== undefined && !(Number(node) >= 30000 && Number(node) <= 32767)) fail(`The Service "${name}" is invalid: spec.ports[0].nodePort: Invalid value: ${String(node)}: provided port is not in the valid range. The range of valid ports is 30000-32767`);
      const was = k.services.some((s) => s.name === name);
      k.services = [...k.services.filter((s) => s.name !== name), { name, app: String(at(doc, "spec", "selector", "app") ?? ""), port, to: Number(at(p, "targetPort") ?? port), node: node === undefined ? null : Number(node) }].slice(-6);
      say.push(`service/${name} ${was ? "configured" : "created"}`);
    } else fail(`error: no matches for kind "${String(kind)}" in version "${String(at(doc, "apiVersion"))}"\nKya : ici, on utilise seulement Deployment et Service.`);
  }
  return say.join("\n");
}

/** Une page demandée à un port de la grappe : le service choisit une copie en bonne santé, chacune son tour. */
export function cluster(h: Host, port: number, path: string): Reply | "coupé" | null {
  const k = h.d.kube, s = k?.services.find((x) => x.node === port);
  if (!k || !s) return null;
  const up = k.pods.filter((p) => p.status === "Running" && k.deps.some((d) => d.name === p.of && d.app === s.app));
  if (!up.length) return "coupé";
  const p = up[k.turn++ % up.length], b = boxFor(p, image(h, p.ref)!);
  b.status = "running";
  const r = ask(h, b, s.to, path);
  p.logs = [...p.logs, ...b.logs].slice(-30);
  return r ?? "coupé";
}

export function kubectl(h: Host, raw: string[]): Out {
  const k = h.d.kube;
  if (!k) return fail("The connection to the server localhost:8080 was refused - did you specify the right host or port?");
  const a = loose(raw), [verb = "", ...rest] = a;
  const flag = (...n: string[]) => { const i = rest.findIndex((x) => n.includes(x)); return i < 0 ? undefined : rest[i + 1]; };
  const names = rest.filter((x, i) => x[0] !== "-" && !["-f", "--replicas", "-l", "-o", "--tail"].includes(rest[i - 1]));
  const kindOf = (w = "") => ({ pod: "pod", pods: "pod", po: "pod", deployment: "dep", deployments: "dep", deploy: "dep", "deployment.apps": "dep", service: "svc", services: "svc", svc: "svc", node: "node", nodes: "node", no: "node", all: "all", replicaset: "rs", events: "ev" })[w];
  const [kind, name] = (names[0] ?? "").includes("/") ? names[0].split("/") : names;
  const dep = (n?: string) => k.deps.find((d) => d.name === n) ?? fail(`Error from server (NotFound): deployments.apps "${n ?? ""}" not found`);
  const findPod = (n?: string) => k.pods.find((p) => p.name === n) ?? fail(`Error from server (NotFound): pods "${n ?? ""}" not found`);
  const ready = (d: Deployment) => k.pods.filter((p) => p.of === d.name && p.status === "Running").length;
  const pods = () => (k.pods.length ? table([["NAME", "READY", "STATUS", "RESTARTS"], ...k.pods.map((p) => [p.name, p.status === "Running" ? "1/1" : "0/1", p.status, String(p.restarts)])]) : "No resources found in default namespace.");
  const deps = () => (k.deps.length ? table([["NAME", "READY", "IMAGE"], ...k.deps.map((d) => [d.name, `${ready(d)}/${d.replicas}`, d.ref])]) : "No resources found in default namespace.");
  const svcs = () => (k.services.length ? table([["NAME", "TYPE", "PORT(S)"], ...k.services.map((s) => [s.name, s.node ? "NodePort" : "ClusterIP", `${s.port}${s.node ? `:${s.node}` : ""}/TCP`])]) : "No resources found in default namespace.");
  switch (verb) {
    case "version": return ok("Client Version: v1.33.0 (simulé par KyaCode)");
    case "get": {
      const what = kindOf(kind);
      if (what === "pod") return ok(pods());
      if (what === "dep") return ok(deps());
      if (what === "svc") return ok(svcs());
      if (what === "node") return ok(table([["NAME", "STATUS", "ROLES"], ["brazzaville", "Ready", "control-plane"], ["dolisie", "Ready", "<none>"], ["pointe-noire", "Ready", "<none>"]]));
      if (what === "all") return ok([pods(), svcs(), deps()].join("\n\n"));
      return fail(kind ? `error: the server doesn't have a resource type "${kind}"` : "Usage : kubectl get pods | deployments | services | nodes");
    }
    case "apply": { const f = flag("-f", "--filename") ?? fail("error: must specify one of -f and -k. Exemple : kubectl apply -f boutique.yaml"), out = apply(h, k, f); settle(h, k); return ok(out); }
    case "delete": {
      const f = flag("-f"), w = kindOf(kind);
      if (f || !w || !name) return fail("Usage ici : kubectl delete pod nom | deployment nom | service nom");
      if (w === "pod") { findPod(name); k.pods = k.pods.filter((p) => p.name !== name); }
      else if (w === "dep") { dep(name); k.deps = k.deps.filter((d) => d.name !== name); }
      else if (k.services.some((s) => s.name === name)) k.services = k.services.filter((s) => s.name !== name);
      else fail(`Error from server (NotFound): services "${name}" not found`);
      settle(h, k);
      return ok(`${kind} "${name}" deleted`);
    }
    case "scale": { const d = dep(name), n = flag("--replicas") ?? fail("error: required flag(s) \"replicas\" not set. Exemple : kubectl scale deployment boutique --replicas=4"); d.replicas = count(n, "--replicas"); settle(h, k); return ok(`deployment.apps/${d.name} scaled`); }
    case "set": {
      const [, target = "", n2] = names, d = dep(target.includes("/") ? target.split("/")[1] : n2), pair = names.find((x) => x.includes("="));
      if (names[0] !== "image" || !pair) return fail("Usage : kubectl set image deployment/nom conteneur=image:version");
      const [box, ref] = [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)];
      if (box !== d.box && box !== "*") fail(`error: unable to find container named "${box}"`);
      set(k, d, { ref: full(ref), env: d.env });
      settle(h, k);
      return ok(`deployment.apps/${d.name} image updated`);
    }
    case "rollout": {
      const [what, t = "", n2] = names, d = dep(t.includes("/") ? t.split("/")[1] : n2);
      if (what === "status") { const ok2 = k.pods.filter((p) => fresh(p, d) && p.status === "Running").length; return ok2 >= d.replicas ? ok(`deployment "${d.name}" successfully rolled out`) : { out: `Waiting for deployment "${d.name}" rollout to finish: ${ok2} out of ${d.replicas} new replicas have been updated...\nerror: deployment "${d.name}" exceeded its progress deadline`, err: "", code: 1 }; }
      if (what === "history") return ok(table([["REVISION", "IMAGE"], ...[...d.history, d].map((x, i) => [String(i + 1), x.ref])]));
      if (what === "undo") { const back = d.history.at(-1) ?? fail(`error: no rollout history found for deployment "${d.name}"`); d.history = [...d.history.slice(0, -1), { ref: d.ref, env: d.env }]; Object.assign(d, back); settle(h, k); return ok(`deployment.apps/${d.name} rolled back`); }
      if (what === "restart") { k.pods = k.pods.filter((p) => p.of !== d.name); settle(h, k); return ok(`deployment.apps/${d.name} restarted`); }
      return fail("Usage : kubectl rollout status | history | undo deployment/nom");
    }
    case "logs": { const n = names[0] ?? "", p = n.includes("/") ? k.pods.find((x) => x.of === n.split("/")[1]) : findPod(n); return ok((p ?? findPod(n)).logs.join("\n")); }
    case "describe": {
      if (kindOf(kind) === "dep") { const d = dep(name); return ok(`Name: ${d.name}\nReplicas: ${d.replicas} desired | ${ready(d)} available\nImage: ${d.ref}`); }
      const p = findPod(name);
      const why = p.status === "ImagePullBackOff" ? `Failed to pull image "${p.ref}": not found` : p.status === "CrashLoopBackOff" ? "Back-off restarting failed container" : "Started container";
      return ok(`Name: ${p.name}\nImage: ${p.ref}\nStatus: ${p.status}\nRestart Count: ${p.restarts}\nEvents:\n  ${why}`);
    }
    default: return fail(verb ? `error: unknown command "${verb}" for "kubectl"` : "Usage : kubectl get | apply | delete | scale | set image | rollout | logs | describe");
  }
}
/** Une grappe déjà prête, avec ses déploiements. */
export function startCluster(h: Host, deps: Omit<Deployment, "history">[], services: Kube["services"]) {
  h.d.kube = { deps: deps.map((d) => ({ ...d, history: [] })), services, pods: [], turn: 0 };
  settle(h, h.d.kube);
}
