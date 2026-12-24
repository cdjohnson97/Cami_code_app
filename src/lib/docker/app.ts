// Les petits programmes que les conteneurs simulés savent lancer. `readApp` lit un site écrit avec Flask (celui du cours) sans
// l'exécuter : ses imports, ses réglages, ses pages. Rien de ce que l'élève écrit n'est jamais exécuté sur le serveur de KyaCode.
export type Reply = { status: number; body: string };
type Value = { env: string; or: string | null } | { text: string } | { file: string } | { db: "incr" | "get"; key: string; or: string | null } | { plain: true };
type Step = { name: string; value: Value };
export type App = {
  /** Ce que le programme affiche avant de s'arrêter, s'il plante ou s'il n'attend personne. */
  dead: { logs: string[]; code: number } | null;
  port: number;
  /** Écoute-t-il en dehors de sa boîte (0.0.0.0) ? */
  open: boolean;
  db: string | null;
  vars: Record<string, string>;
  routes: Record<string, { steps: Step[]; answer: string }>;
};
/** Ce dont une page a besoin pour répondre : la base et les fichiers du conteneur. */
export type World = { read: (path: string) => string | null; db: (host: string, op: "incr" | "get", key: string) => string | { error: string }; work: (n: number) => void };

const BUILT_IN = ["os", "sys", "json", "time", "random", "datetime", "socket"];
export const PIP: Record<string, number> = { flask: 12, redis: 5, requests: 4, gunicorn: 3, pandas: 160, numpy: 80 };
const own = <T,>(o: Record<string, T>, k: string): T | undefined => (Object.hasOwn(o, k) ? o[k] : undefined);
const text = (t: string) => t.trim().replace(/^f?(["'])(.*)\1$/, "$2");

function value(src: string): Value {
  const env = /^os\.environ\[["'](\w+)["']\]$/.exec(src) ?? /^os\.(?:environ\.get|getenv)\(["'](\w+)["'](?:,\s*["']([^"']*)["'])?\)$/.exec(src);
  if (env) return { env: env[1], or: src.includes("[") ? null : (env[2] ?? "None") };
  const db = /^\w+\.(incr|get)\(["']([\w-]+)["']\)(?:\s+or\s+["']?([^"']*)["']?)?$/.exec(src);
  if (db) return { db: db[1] as "incr" | "get", key: db[2], or: db[3] ?? null };
  const f = /^open\(["']([^"']+)["']\)\.read\(\)$/.exec(src);
  if (f) return { file: f[1] };
  return /^f?["']/.test(src) ? { text: text(src) } : { plain: true };
}
const fill = (t: string, vars: Record<string, string>) => t.replace(/\{(\w+)\}/g, (all, k: string) => own(vars, k) ?? all).slice(0, 4000);

export function readApp(name: string, src: string, env: Record<string, string>, pkgs: string[]): App {
  const app: App = { dead: null, port: 5000, open: false, db: null, vars: {}, routes: {} };
  const logs: string[] = [];
  const crash = (line: number, code: string, why: string): App => ({ ...app, dead: { logs: [...logs, "Traceback (most recent call last):", `  File "${name}", line ${line}, in <module>`, `    ${code}`, why], code: 1 } });
  const rows = src.split("\n");
  let route: string | null = null, serves = false;
  for (const [i, raw] of rows.entries()) {
    const line = raw.replace(/\s+#.*$/, "").trimEnd(), code = line.trim();
    if (!code || code[0] === "#") continue;
    const mod = /^(?:from|import)\s+(\w+)/.exec(code)?.[1];
    if (mod && !BUILT_IN.includes(mod) && !pkgs.includes(mod.toLowerCase())) return crash(i + 1, code, `ModuleNotFoundError: No module named '${mod}'`);
    const at = /^@app\.(?:route|get)\(["']([^"']+)["']\)$/.exec(code);
    if (at) { route = at[1]; app.routes[route] = { steps: [], answer: "" }; continue; }
    if (/^\s/.test(line) && route) {
      const set = /^(\w+)\s*=\s*(.+)$/.exec(code);
      if (set) app.routes[route].steps.push({ name: set[1], value: value(set[2]) });
      else if (code.startsWith("return ")) app.routes[route].answer = text(code.slice(7));
      continue;
    }
    if (code.startsWith("def ")) continue;
    route = null;
    const db = /redis\.Redis\((?:host=)?(os\.(?:environ\.get|getenv)\([^)]*\)|os\.environ\[[^\]]*\]|["'][^"']*["']|\w+)/i.exec(code);
    if (db) {
      const v = value(db[1].trim());
      if ("env" in v && v.or === null && own(env, v.env) === undefined) return crash(i + 1, code, `KeyError: '${v.env}'`);
      app.db = "env" in v ? (own(env, v.env) ?? v.or) : "text" in v ? v.text : (own(app.vars, db[1].trim()) ?? "localhost");
      continue;
    }
    const run = /^app\.run\((.*)\)$/.exec(code);
    if (run) {
      serves = true;
      app.open = /host=["']0\.0\.0\.0["']/.test(run[1]);
      app.port = Number(/port=(\d{1,5})/.exec(run[1])?.[1] ?? 5000);
      continue;
    }
    const set = /^(\w+)\s*=\s*(.+)$/.exec(code);
    if (set) {
      const v = value(set[2]);
      if ("env" in v) {
        const x = own(env, v.env) ?? v.or;
        if (x === null) return crash(i + 1, code, `KeyError: '${v.env}'`);
        app.vars[set[1]] = x;
      } else if ("text" in v) app.vars[set[1]] = fill(v.text, app.vars);
    }
    const say = /^print\((.+)\)$/.exec(code);
    if (say) logs.push(fill(text(say[1]), app.vars));
  }
  if (!serves) app.dead = { logs, code: 0 };
  return app;
}

/** La réponse à une page demandée, et ce que le programme écrit dans son journal si elle échoue. */
export function answer(app: App, path: string, w: World): Reply & { log?: string } {
  const r = own(app.routes, path);
  if (!r) return { status: 404, body: "404 Not Found" };
  const vars = { ...app.vars };
  for (const { name, value: v } of r.steps.slice(0, 12)) {
    w.work(400);
    let got: string | null = null;
    if ("text" in v) got = fill(v.text, vars);
    else if ("file" in v) got = w.read(v.file) ?? "";
    else if ("db" in v) {
      const x = app.db === null ? { error: "NameError: la base n’est pas déclarée" } : w.db(app.db, v.db, v.key);
      if (typeof x !== "string") return { status: 500, body: "500 Internal Server Error", log: x.error };
      got = x === "(nil)" ? (v.or ?? "None") : x;
    }
    if (got !== null) vars[name] = got;
  }
  return { status: 200, body: fill(r.answer, vars) };
}
