// Un petit moteur SQL pour le parcours SQL (/sql) : pur, synchrone, sans rien à télécharger, avec des erreurs en français.
// Mêmes résultats que SQLite sur ce qu'il connaît, sauf UPPER / LOWER / LIKE qui comprennent aussi les accents (vérifié contre le vrai SQLite dans tests/unit/sql.test.ts). Il garde aussi
// les étapes de chaque SELECT (tables, tri des lignes, groupes, colonnes…), que la page montre une à une.

export type Value = number | string | null;
export type Row = Value[];
export type Column = { name: string; type: "INTEGER" | "REAL" | "TEXT"; notNull?: boolean; unique?: boolean; pk?: boolean; def?: Value };
export type Table = { cols: Column[]; rows: Row[] };
export type Db = Record<string, Table>;
/** `keys` : identité de chaque ligne d'une étape à l'autre (pour l'animation). */
export type Step = { clause: string; label: string; columns: string[]; rows: Row[]; keys: string[]; /** Numéro de groupe de chaque ligne (étape GROUP BY). */ groups?: number[] };
export type Result = { columns: string[]; rows: Row[]; ordered: boolean; steps: Step[] };
export type Outcome = { db: Db; results: Result[]; /** Ce que chaque INSERT, UPDATE… a fait. */ notes: string[]; error?: { message: string; hint?: string; line: number } };

class SqlError extends Error {
  constructor(message: string, public hint?: string, public pos = -1) {
    super(message);
  }
}

const MAX_WORK = 400_000;
const MAX_ROWS = 20_000;

// ---------- mots ----------

type Token = { t: "word" | "num" | "str" | "op" | "end"; v: string; up: string; pos: number };
const KEYWORDS = new Set("SELECT DISTINCT FROM WHERE GROUP BY HAVING ORDER LIMIT OFFSET ASC DESC AND OR NOT IN LIKE BETWEEN IS NULL AS JOIN INNER LEFT OUTER CROSS ON INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE DROP CASE WHEN THEN ELSE END PRIMARY KEY UNIQUE DEFAULT REFERENCES EXISTS".split(" "));
export const SQL_KEYWORDS = [...KEYWORDS];
export const SQL_FUNCTIONS = ["COUNT", "SUM", "AVG", "MIN", "MAX", "ROUND", "UPPER", "LOWER", "LENGTH", "COALESCE", "ABS"];
const AGGREGATES = new Set(["COUNT", "SUM", "AVG", "MIN", "MAX"]);

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const pos = i;
    if (/\s/.test(c)) i++;
    else if (src.startsWith("--", i)) while (i < src.length && src[i] !== "\n") i++;
    else if (c === "'") {
      let v = "";
      for (i++; ; i++) {
        if (i >= src.length) throw new SqlError("Il manque une apostrophe à la fin d’un texte.", "Un texte s’écrit entre deux apostrophes : 'Poto-Poto'", pos);
        if (src[i] === "'") {
          if (src[i + 1] !== "'") break;
          i++;
        }
        v += src[i];
      }
      i++;
      out.push({ t: "str", v, up: "", pos });
    } else if (c === '"' || c === "“" || c === "”" || c === "«") throw new SqlError("En SQL, un texte s’écrit entre apostrophes, pas entre guillemets.", "Écris 'Poto-Poto' et non \"Poto-Poto\".", pos);
    else if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const v = /^[0-9]*\.?[0-9]*/.exec(src.slice(i))![0];
      i += v.length;
      out.push({ t: "num", v, up: "", pos });
    } else if (/[\p{L}_]/u.test(c)) {
      const v = /^[\p{L}\p{N}_]+/u.exec(src.slice(i))![0];
      i += v.length;
      out.push({ t: "word", v, up: v.toUpperCase(), pos });
    } else {
      const two = src.slice(i, i + 2);
      const v = ["<=", ">=", "<>", "!=", "||", "=="].includes(two) ? two : c;
      if (v.length === 1 && !"=<>+-*/%(),.;".includes(v)) throw new SqlError(`Je ne comprends pas le caractère « ${v} ».`, undefined, pos);
      i += v.length;
      out.push({ t: "op", v, up: v, pos });
    }
  }
  out.push({ t: "end", v: "", up: "", pos: src.length });
  return out;
}

// ---------- arbre ----------

type Expr =
  | { k: "val"; v: Value; real?: boolean }
  | { k: "col"; table?: string; name: string; pos: number }
  | { k: "un"; op: "-" | "NOT"; a: Expr }
  | { k: "bin"; op: string; a: Expr; b: Expr; pos: number }
  | { k: "like"; a: Expr; b: Expr; not: boolean }
  | { k: "between"; a: Expr; lo: Expr; hi: Expr; not: boolean }
  | { k: "in"; a: Expr; list: Expr[] | Select; not: boolean }
  | { k: "isnull"; a: Expr; not: boolean }
  | { k: "fn"; name: string; args: Expr[]; star: boolean; distinct: boolean; pos: number }
  | { k: "case"; whens: [Expr, Expr][]; other: Expr | null }
  | { k: "exists"; q: Select }
  | { k: "sub"; q: Select };
type Source = { table: string; alias: string; join: "" | "INNER" | "LEFT"; on: Expr | null; pos: number };
type Item = { star: true; table?: string; pos: number } | { star: false; e: Expr; name: string };
type Select = { k: "select"; distinct: boolean; items: Item[]; from: Source[]; where: Expr | null; group: Expr[]; having: Expr | null; order: { e: Expr; desc: boolean }[]; limit: Expr | null; offset: Expr | null };
type Stmt =
  | Select
  | { k: "insert"; table: string; cols: string[] | null; rows: Expr[][]; pos: number }
  | { k: "update"; table: string; set: { col: string; e: Expr; pos: number }[]; where: Expr | null; pos: number }
  | { k: "delete"; table: string; where: Expr | null; pos: number }
  | { k: "create"; table: string; cols: Column[]; pos: number }
  | { k: "drop"; table: string; pos: number };

/** Une lettre d'écart, ou deux lettres inversées : sert à proposer le bon mot. */
function near(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1 || a.length < 3) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const closest = (word: string, list: string[]) => list.find((x) => near(x.toUpperCase(), word.toUpperCase()));
const STARTERS = ["SELECT", "INSERT", "UPDATE", "DELETE", "CREATE", "DROP"];

class Parser {
  i = 0;
  constructor(private toks: Token[], private src: string) {}
  get cur() {
    return this.toks[this.i];
  }
  is(...ups: string[]) {
    return ups.every((u, k) => {
      const t = this.toks[this.i + k];
      return t && t.up === u && t.t !== "str";
    });
  }
  eat(...ups: string[]) {
    if (!this.is(...ups)) return false;
    this.i += ups.length;
    return true;
  }
  need(up: string, hint?: string) {
    if (!this.eat(up)) this.fail(`Il manque ${up}`, hint);
  }
  fail(what: string, hint?: string): never {
    const t = this.cur;
    const typo = t.t === "word" && !KEYWORDS.has(t.up) ? closest(t.v, SQL_KEYWORDS) : undefined;
    throw new SqlError(t.t === "end" ? `${what} à la fin de la requête.` : `${what} avant « ${t.v} ».`, hint ?? (typo ? `Tu voulais peut-être écrire ${typo}.` : undefined), t.pos);
  }
  name(what: string): string {
    const t = this.cur;
    if (t.t !== "word" || KEYWORDS.has(t.up)) this.fail(`Il manque ${what}`);
    this.i++;
    return t.v;
  }
  list<T>(one: () => T): T[] {
    const out = [one()];
    while (this.eat(",")) out.push(one());
    return out;
  }

  script(): Stmt[] {
    const out: Stmt[] = [];
    while (this.cur.t !== "end") {
      if (this.eat(";")) continue;
      out.push(this.statement());
      if (this.toks[this.i].t !== "end" && !this.is(";")) this.fail("Je ne m’attendais pas à autre chose ici : il manque peut-être un mot ou un point-virgule");
    }
    return out;
  }

  statement(): Stmt {
    const pos = this.cur.pos;
    if (this.is("SELECT")) return this.select();
    if (this.eat("INSERT")) {
      this.need("INTO");
      const table = this.name("le nom de la table");
      let cols: string[] | null = null;
      if (this.eat("(")) {
        cols = this.list(() => this.name("un nom de colonne"));
        this.need(")");
      }
      this.need("VALUES", "Exemple : INSERT INTO table (colonnes) VALUES (valeurs)");
      const rows = this.list(() => {
        this.need("(");
        const r = this.list(() => this.expr());
        this.need(")");
        return r;
      });
      return { k: "insert", table, cols, rows, pos };
    }
    if (this.eat("UPDATE")) {
      const table = this.name("le nom de la table");
      this.need("SET", "Exemple : UPDATE produits SET prix = 500 WHERE id = 1");
      const set = this.list(() => {
        const p = this.cur.pos;
        const col = this.name("un nom de colonne");
        this.need("=");
        return { col, e: this.expr(), pos: p };
      });
      return { k: "update", table, set, where: this.eat("WHERE") ? this.expr() : null, pos };
    }
    if (this.eat("DELETE")) {
      this.need("FROM", "Exemple : DELETE FROM produits WHERE id = 1");
      return { k: "delete", table: this.name("le nom de la table"), where: this.eat("WHERE") ? this.expr() : null, pos };
    }
    if (this.eat("CREATE")) {
      this.need("TABLE");
      const table = this.name("le nom de la table");
      this.need("(", "Exemple : CREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT)");
      const cols = this.list(() => this.column());
      this.need(")");
      return { k: "create", table, cols, pos };
    }
    if (this.eat("DROP")) {
      this.need("TABLE");
      return { k: "drop", table: this.name("le nom de la table"), pos };
    }
    const typo = closest(this.cur.v, STARTERS);
    throw new SqlError(`Une requête ne peut pas commencer par « ${this.cur.v} ».`, typo ? `Tu voulais peut-être écrire ${typo}.` : "Elle commence par SELECT, INSERT, UPDATE, DELETE ou CREATE TABLE.", pos);
  }

  column(): Column {
    const name = this.name("un nom de colonne");
    const t = this.cur;
    const type = ({ INTEGER: "INTEGER", INT: "INTEGER", REAL: "REAL", TEXT: "TEXT", VARCHAR: "TEXT" } as const)[t.up as "INT"] as Column["type"] | undefined;
    if (!type) throw new SqlError(`Quel est le type de la colonne « ${name} » ?`, "Choisis INTEGER (nombre entier), REAL (nombre à virgule) ou TEXT (texte).", t.pos);
    this.i++;
    if (this.eat("(")) {
      this.i++;
      this.need(")");
    }
    const col: Column = { name, type };
    for (;;) {
      if (this.eat("PRIMARY", "KEY")) col.pk = true;
      else if (this.eat("NOT", "NULL")) col.notNull = true;
      else if (this.eat("UNIQUE")) col.unique = true;
      else if (this.eat("DEFAULT")) {
        const e = this.unary();
        col.def = evaluate(e, { cols: [], row: [] }, { db: {}, work: 0 });
      } else if (this.eat("REFERENCES")) {
        this.name("le nom de la table");
        if (this.eat("(")) {
          this.name("un nom de colonne");
          this.need(")");
        }
      } else return col;
    }
  }

  select(): Select {
    this.need("SELECT");
    const distinct = this.eat("DISTINCT");
    if (this.is("FROM") || this.cur.t === "end") this.fail("Il manque les colonnes à afficher", "Après SELECT, écris des noms de colonnes, ou * pour tout voir.");
    const items = this.list((): Item => {
      const pos = this.cur.pos;
      if (this.eat("*")) return { star: true, pos };
      if (this.cur.t === "word" && this.toks[this.i + 1].v === "." && this.toks[this.i + 2].v === "*") {
        const table = this.cur.v;
        this.i += 3;
        return { star: true, table, pos };
      }
      const e = this.expr();
      const text = this.src.slice(pos, this.toks[this.i - 1].pos + this.width(this.i - 1));
      let name = e.k === "col" ? e.name : text.replace(/\s+/g, " ");
      if (this.eat("AS")) name = this.name("le nouveau nom, après AS");
      else if (this.cur.t === "word" && !KEYWORDS.has(this.cur.up)) {
        const typo = closest(this.cur.v, ["FROM"]);
        if (typo) this.fail("Il manque FROM", `Tu voulais peut-être écrire FROM.`);
        name = this.name("un nom");
      }
      return { star: false, e, name };
    });
    const from: Source[] = [];
    if (this.eat("FROM")) {
      from.push(this.source(""));
      for (;;) {
        if (this.eat(",") || this.eat("CROSS", "JOIN")) from.push(this.source("INNER"));
        else if (this.eat("JOIN") || this.eat("INNER", "JOIN")) from.push(this.on(this.source("INNER")));
        else if (this.eat("LEFT", "JOIN") || this.eat("LEFT", "OUTER", "JOIN")) from.push(this.on(this.source("LEFT")));
        else break;
      }
    }
    const where = this.eat("WHERE") ? this.expr() : null;
    const group = this.eat("GROUP") ? (this.need("BY"), this.list(() => this.expr())) : [];
    const having = this.eat("HAVING") ? this.expr() : null;
    const order = this.eat("ORDER")
      ? (this.need("BY"),
        this.list(() => {
          const e = this.expr();
          const desc = this.eat("DESC");
          if (!desc) this.eat("ASC");
          return { e, desc };
        }))
      : [];
    const limit = this.eat("LIMIT") ? this.expr() : null;
    const offset = this.eat("OFFSET") ? this.expr() : null;
    for (const [w, why] of [["WHERE", "WHERE se place juste après FROM (et les JOIN)."], ["GROUP", "GROUP BY se place après WHERE et avant ORDER BY."], ["HAVING", "HAVING se place juste après GROUP BY."], ["ORDER", "ORDER BY se place après WHERE et GROUP BY, avant LIMIT."], ["JOIN", "JOIN se place juste après FROM, avant WHERE."], ["FROM", "FROM n’apparaît qu’une fois, juste après les colonnes."]])
      if (this.is(w)) throw new SqlError(`${w === "GROUP" || w === "ORDER" ? `${w} BY` : w} n’est pas à sa place.`, why, this.cur.pos);
    return { k: "select", distinct, items, from, where, group, having, order, limit, offset };
  }
  private width(i: number) {
    const t = this.toks[i];
    return t.t === "str" ? t.v.replace(/'/g, "''").length + 2 : t.v.length;
  }
  source(join: Source["join"]): Source {
    const pos = this.cur.pos;
    const table = this.name("le nom de la table");
    let alias = table;
    if (this.eat("AS")) alias = this.name("le nom court, après AS");
    else if (this.cur.t === "word" && !KEYWORDS.has(this.cur.up)) {
      if (this.cur.v.length > 3 && closest(this.cur.v, SQL_KEYWORDS)) this.fail("Il y a un mot de trop");
      alias = this.name("un nom");
    }
    return { table, alias, join, on: null, pos };
  }
  on(s: Source): Source {
    this.need("ON", "Dis comment relier les deux tables : ON produits.vendeuse_id = vendeuses.id");
    return { ...s, on: this.expr() };
  }

  expr(): Expr {
    let a = this.and();
    for (let pos = this.cur.pos; this.eat("OR"); pos = this.cur.pos) a = { k: "bin", op: "OR", a, b: this.and(), pos };
    return a;
  }
  and(): Expr {
    let a = this.not();
    for (let pos = this.cur.pos; this.eat("AND"); pos = this.cur.pos) a = { k: "bin", op: "AND", a, b: this.not(), pos };
    return a;
  }
  not(): Expr {
    return this.eat("NOT") ? { k: "un", op: "NOT", a: this.not() } : this.compare();
  }
  compare(): Expr {
    let a = this.add();
    for (;;) {
      const pos = this.cur.pos;
      if (this.eat("IS")) {
        const not = this.eat("NOT");
        this.need("NULL", "On écrit IS NULL ou IS NOT NULL.");
        a = { k: "isnull", a, not };
        continue;
      }
      const not = this.is("NOT") && ["LIKE", "IN", "BETWEEN"].includes(this.toks[this.i + 1].up) && this.eat("NOT");
      if (this.eat("LIKE")) a = { k: "like", a, b: this.add(), not };
      else if (this.eat("BETWEEN")) {
        const lo = this.add();
        this.need("AND", "On écrit BETWEEN 500 AND 1000.");
        a = { k: "between", a, lo, hi: this.add(), not };
      } else if (this.eat("IN")) {
        this.need("(", "La liste se met entre parenthèses : IN ('Fruits', 'Poissons')");
        const list = this.is("SELECT") ? this.select() : this.list(() => this.expr());
        this.need(")");
        a = { k: "in", a, list, not };
      } else if (this.cur.t === "op" && ["=", "==", "<", ">", "<=", ">=", "<>", "!="].includes(this.cur.v)) {
        const op = this.cur.v;
        this.i++;
        if (this.is("NULL")) throw new SqlError("On ne compare pas avec NULL.", "Pour trouver les cases vides, écris IS NULL (ou IS NOT NULL).", pos);
        a = { k: "bin", op: op === "==" ? "=" : op === "!=" ? "<>" : op, a, b: this.add(), pos };
      } else return a;
    }
  }
  add(): Expr {
    let a = this.mul();
    while (this.cur.t === "op" && ["+", "-"].includes(this.cur.v)) {
      const { v: op, pos } = this.cur;
      this.i++;
      a = { k: "bin", op, a, b: this.mul(), pos };
    }
    return a;
  }
  mul(): Expr {
    let a = this.concat();
    while (this.cur.t === "op" && ["*", "/", "%"].includes(this.cur.v)) {
      const { v: op, pos } = this.cur;
      this.i++;
      a = { k: "bin", op, a, b: this.concat(), pos };
    }
    return a;
  }
  concat(): Expr {
    let a = this.unary();
    for (let pos = this.cur.pos; this.eat("||"); pos = this.cur.pos) a = { k: "bin", op: "||", a, b: this.unary(), pos };
    return a;
  }
  unary(): Expr {
    if (this.eat("-")) return { k: "un", op: "-", a: this.unary() };
    const t = this.cur;
    if (t.t === "num") {
      this.i++;
      return { k: "val", v: Number(t.v), real: t.v.includes(".") };
    }
    if (t.t === "str") {
      this.i++;
      return { k: "val", v: t.v };
    }
    if (this.eat("NULL")) return { k: "val", v: null };
    if (this.eat("(")) {
      const e: Expr = this.is("SELECT") ? { k: "sub", q: this.select() } : this.expr();
      this.need(")");
      return e;
    }
    if (this.eat("EXISTS")) {
      this.need("(");
      const q = this.select();
      this.need(")");
      return { k: "exists", q };
    }
    if (this.eat("CASE")) {
      const whens: [Expr, Expr][] = [];
      while (this.eat("WHEN")) {
        const c = this.expr();
        this.need("THEN");
        whens.push([c, this.expr()]);
      }
      if (!whens.length) this.fail("Il manque WHEN");
      const other = this.eat("ELSE") ? this.expr() : null;
      this.need("END", "Un CASE se termine toujours par END.");
      return { k: "case", whens, other };
    }
    if (t.t !== "word" || KEYWORDS.has(t.up)) this.fail("Il manque une valeur ou une colonne");
    this.i++;
    if (this.eat("(")) {
      const star = this.eat("*");
      const distinct = !star && this.eat("DISTINCT");
      const args = star || this.is(")") ? [] : this.list(() => this.expr());
      this.need(")");
      if (!SQL_FUNCTIONS.includes(t.up)) {
        const typo = closest(t.v, SQL_FUNCTIONS);
        throw new SqlError(`Je ne connais pas la fonction ${t.v}.`, typo ? `Tu voulais peut-être écrire ${typo}.` : `Les fonctions possibles : ${SQL_FUNCTIONS.join(", ")}.`, t.pos);
      }
      if (star ? t.up !== "COUNT" : t.up === "COALESCE" ? args.length < 2 : t.up === "ROUND" ? args.length < 1 || args.length > 2 : args.length !== 1)
        throw new SqlError(`${t.up} n’a pas ce qu’il lui faut entre ses parenthèses.`, t.up === "COUNT" ? "Écris COUNT(*) pour compter les lignes." : `Exemple : ${t.up}(prix)`, t.pos);
      return { k: "fn", name: t.up, args, star, distinct, pos: t.pos };
    }
    if (this.eat(".")) return { k: "col", table: t.v, name: this.name("un nom de colonne, après le point"), pos: t.pos };
    return { k: "col", name: t.v, pos: t.pos };
  }
}

// ---------- calcul ----------

type ColRef = { table: string; name: string; real?: boolean };
type Ctx = { cols: ColRef[]; row: Row; group?: Row[]; outer?: Ctx; alias?: Map<string, Expr> };
type Env = { db: Db; work: number };

const low = (s: string) => s.toLowerCase();
export const findTable = (db: Db, name: string) => Object.keys(db).find((t) => low(t) === low(name));

function tableOf(env: Env, name: string, pos: number): [string, Table] {
  const t = findTable(env.db, name);
  if (t) return [t, env.db[t]];
  const all = Object.keys(env.db);
  const typo = closest(name, all) ?? all.find((x) => low(x).startsWith(low(name)) || low(name).startsWith(low(x)));
  throw new SqlError(`La table « ${name} » n’existe pas.`, typo ? `Tu voulais peut-être écrire ${typo}.` : all.length ? `Les tables sont : ${all.join(", ")}.` : "Il n’y a encore aucune table.", pos);
}

const rank = (v: Value) => (v === null ? 0 : typeof v === "number" ? 1 : 2);
/** L'ordre de SQLite : les cases vides, puis les nombres, puis les textes. */
export function compareValues(a: Value, b: Value): number {
  const d = rank(a) - rank(b);
  if (d) return d;
  return a === b || a === null || b === null ? 0 : a < b ? -1 : 1;
}
/** Compare un nombre et un texte qui contient un nombre (prix < '500') comme deux nombres, à la manière de SQLite. */
function compare(a: Value, b: Value): number {
  const n = (v: Value) => (typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? Number(v) : v);
  return typeof a === "number" ? compareValues(a, n(b)) : typeof b === "number" ? compareValues(n(a), b) : compareValues(a, b);
}
const truth = (v: Value): boolean | null => (v === null ? null : typeof v === "number" ? v !== 0 : (parseFloat(v) || 0) !== 0);
const bool = (b: boolean | null): Value => (b === null ? null : b ? 1 : 0);
const num = (v: Value): number => (typeof v === "number" ? v : parseFloat(v ?? "") || 0);
const isInt = (n: number) => Number.isInteger(n);
const key = (r: Row) => JSON.stringify(r);

function findCol(ctx: Ctx, e: { table?: string; name: string; pos: number }): { ctx: Ctx; i: number } | null {
  const hits = ctx.cols.flatMap((c, i) => (low(c.name) === low(e.name) && (!e.table || low(c.table) === low(e.table)) ? [i] : []));
  if (hits.length > 1) {
    const c = ctx.cols[hits[0]];
    throw new SqlError(`La colonne « ${e.name} » existe dans plusieurs tables.`, `Dis laquelle : ${c.table}.${c.name} ou ${ctx.cols[hits[1]].table}.${c.name}`, e.pos);
  }
  return hits.length ? { ctx, i: hits[0] } : ctx.outer ? findCol(ctx.outer, e) : null;
}

function unknownColumn(ctx: Ctx, e: { table?: string; name: string; pos: number }): never {
  if (e.table && !ctx.cols.some((c) => low(c.table) === low(e.table!))) throw new SqlError(`La table « ${e.table} » n’est pas dans cette requête.`, "Ajoute-la après FROM ou avec JOIN, ou vérifie son nom court.", e.pos);
  const names = [...new Set(ctx.cols.filter((c) => !e.table || low(c.table) === low(e.table)).map((c) => c.name))];
  const typo = closest(e.name, names);
  throw new SqlError(`La colonne « ${e.name} » n’existe pas.`, typo ? `Tu voulais peut-être écrire ${typo}.` : names.length ? `Les colonnes sont : ${names.join(", ")}. Un texte se met entre apostrophes : '${e.name}'` : "Il manque FROM et le nom de la table.", e.pos);
}

const like = (text: string, pattern: string) => new RegExp(`^${low(pattern).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%+/g, "[^]*").replace(/_/g, "[^]")}$`, "u").test(low(text));

function evaluate(e: Expr, ctx: Ctx, env: Env): Value {
  if (++env.work > MAX_WORK) throw new SqlError("Cette requête demande trop de calculs.", "Vérifie les conditions ON de tes JOIN.");
  const ev = (x: Expr) => evaluate(x, ctx, env);
  switch (e.k) {
    case "val":
      return e.v;
    case "col": {
      const c = findCol(ctx, e);
      if (!c) {
        const named = e.table ? undefined : ctx.alias?.get(low(e.name));
        if (named) return evaluate(named, { ...ctx, alias: undefined }, env);
        return unknownColumn(ctx, e);
      }
      const { group } = c.ctx;
      if (!group) return c.ctx.row[c.i];
      const first = group.length ? group[0][c.i] : null;
      if (group.some((r) => r[c.i] !== first)) throw new SqlError(`« ${e.name} » a plusieurs valeurs dans un même groupe : laquelle afficher ?`, `Ajoute ${e.name} après GROUP BY, ou calcule : COUNT, SUM, AVG, MIN, MAX.`, e.pos);
      return first;
    }
    case "un": {
      const v = ev(e.a);
      if (e.op === "NOT") return bool(v === null ? null : !truth(v));
      return v === null ? null : -num(v);
    }
    case "bin":
      return binary(e, ev, ctx);
    case "like": {
      const a = ev(e.a), b = ev(e.b);
      return a === null || b === null ? null : bool(like(String(a), String(b)) !== e.not);
    }
    case "between": {
      const v = ev(e.a), lo = ev(e.lo), hi = ev(e.hi);
      const a = v === null || lo === null ? null : compare(v, lo) >= 0;
      const b = v === null || hi === null ? null : compare(v, hi) <= 0;
      const r = a === false || b === false ? false : a === null || b === null ? null : true;
      return bool(r === null ? null : r !== e.not);
    }
    case "in": {
      const v = ev(e.a);
      let list: Value[];
      if (Array.isArray(e.list)) list = e.list.map(ev);
      else {
        const r = select(e.list, env, ctx);
        if (r.columns.length !== 1) throw new SqlError("La requête après IN doit donner une seule colonne.");
        list = r.rows.map((x) => x[0]);
      }
      if (!list.length) return bool(e.not);
      if (v === null) return null;
      if (list.some((x) => x !== null && compare(x, v) === 0)) return bool(!e.not);
      return list.includes(null) ? null : bool(e.not);
    }
    case "isnull":
      return bool((ev(e.a) === null) !== e.not);
    case "case":
      for (const [c, v] of e.whens) if (truth(ev(c))) return ev(v);
      return e.other ? ev(e.other) : null;
    case "exists":
      return bool(select(e.q, env, ctx).rows.length > 0);
    case "sub": {
      const r = select(e.q, env, ctx);
      if (r.columns.length !== 1) throw new SqlError("Une requête entre parenthèses doit donner une seule colonne.");
      return r.rows[0]?.[0] ?? null;
    }
    case "fn":
      return AGGREGATES.has(e.name) ? aggregate(e, ctx, env) : call(e.name, e.args.map(ev));
  }
}

/** Un nombre à virgule même quand sa valeur tombe juste (2.0, AVG…) : il change le sens de la division. */
function isReal(e: Expr, ctx: Ctx): boolean {
  if (e.k === "val") return !!e.real;
  if (e.k === "col") {
    const c = findCol(ctx, e);
    return !!c?.ctx.cols[c.i].real;
  }
  if (e.k === "un") return isReal(e.a, ctx);
  if (e.k === "bin") return isReal(e.a, ctx) || isReal(e.b, ctx);
  return e.k === "fn" && e.name !== "COUNT" && (e.name === "AVG" || e.name === "ROUND" || e.args.some((a) => isReal(a, ctx)));
}

function binary(e: Expr & { k: "bin" }, ev: (x: Expr) => Value, ctx: Ctx): Value {
  if (e.op === "AND" || e.op === "OR") {
    const stop = e.op === "OR";
    const a = truth(ev(e.a));
    if (a === stop) return bool(stop);
    const b = truth(ev(e.b));
    return b === stop ? bool(stop) : bool(a === null || b === null ? null : !stop);
  }
  const a = ev(e.a), b = ev(e.b);
  if (a === null || b === null) return null;
  if (e.op === "||") return String(a) + String(b);
  if ("+-*/%".includes(e.op)) {
    if (typeof a === "string" || typeof b === "string") throw new SqlError(`On ne peut pas calculer avec le texte « ${typeof a === "string" ? a : b} ».`, "Pour coller des textes, utilise || : nom || ' (' || quartier || ')'", e.pos);
    if (e.op === "+") return a + b;
    if (e.op === "-") return a - b;
    if (e.op === "*") return a * b;
    if (b === 0) return null;
    if (e.op === "%") return Math.trunc(b) === 0 ? null : Math.trunc(a) % Math.trunc(b);
    // Deux entiers donnent un entier, comme dans SQLite : 7 / 2 = 3.
    return isInt(a) && isInt(b) && !isReal(e, ctx) ? Math.trunc(a / b) : a / b;
  }
  const c = compare(a, b);
  return bool(e.op === "=" ? c === 0 : e.op === "<>" ? c !== 0 : e.op === "<" ? c < 0 : e.op === ">" ? c > 0 : e.op === "<=" ? c <= 0 : c >= 0);
}

function call(name: string, a: Value[]): Value {
  if (name === "COALESCE") return a.find((v) => v !== null) ?? null;
  if (a[0] === null) return null;
  if (name === "UPPER") return String(a[0]).toUpperCase();
  if (name === "LOWER") return low(String(a[0]));
  if (name === "LENGTH") return [...String(a[0])].length;
  if (name === "ABS") return Math.abs(num(a[0]));
  const p = 10 ** Math.max(0, Math.min(10, num(a[1] ?? 0)));
  const n = num(a[0]);
  return (Math.sign(n) * Math.round(Math.abs(n) * p + 1e-9)) / p || 0;
}

function aggregate(e: Expr & { k: "fn" }, ctx: Ctx, env: Env): Value {
  if (!ctx.group) throw new SqlError(`${e.name} ne peut pas s’utiliser ici.`, "WHERE regarde les lignes une par une. Pour filtrer après un calcul de groupe, utilise HAVING.", e.pos);
  const rows = ctx.group;
  if (e.star) return rows.length;
  const inner = { ...ctx, group: undefined };
  let vals = rows.map((row) => evaluate(e.args[0], { ...inner, row }, env)).filter((v): v is number | string => v !== null);
  if (e.distinct) vals = [...new Set(vals)];
  if (e.name === "COUNT") return vals.length;
  if (!vals.length) return null;
  if (e.name === "MIN" || e.name === "MAX") return vals.reduce((m, v) => (compareValues(v, m) * (e.name === "MIN" ? -1 : 1) > 0 ? v : m));
  const text = vals.find((v) => typeof v === "string");
  if (text !== undefined) throw new SqlError(`${e.name} calcule avec des nombres, pas avec le texte « ${text} ».`, undefined, e.pos);
  const sum = (vals as number[]).reduce((x, y) => x + y, 0);
  return e.name === "SUM" ? sum : sum / vals.length;
}

function hasAggregate(e: Expr | null): boolean {
  if (!e) return false;
  switch (e.k) {
    case "fn":
      return AGGREGATES.has(e.name) || e.args.some(hasAggregate);
    case "un":
    case "isnull":
      return hasAggregate(e.a);
    case "bin":
    case "like":
      return hasAggregate(e.a) || hasAggregate(e.b);
    case "between":
      return [e.a, e.lo, e.hi].some(hasAggregate);
    case "in":
      return hasAggregate(e.a) || (Array.isArray(e.list) && e.list.some(hasAggregate));
    case "case":
      return hasAggregate(e.other) || e.whens.some((w) => w.some(hasAggregate));
    default:
      return false;
  }
}

// ---------- SELECT ----------

function select(q: Select, env: Env, outer?: Ctx): Result {
  const steps: Step[] = [];
  let cols: ColRef[] = [];
  let rows: { row: Row; id: string }[] = [{ row: [], id: "" }];
  const header = () => cols.map((c) => (cols.filter((x) => low(x.name) === low(c.name)).length > 1 ? `${c.table}.${c.name}` : c.name));
  const snap = (clause: string, label: string) => steps.push({ clause, label, columns: header(), rows: rows.map((r) => r.row), keys: rows.map((r) => r.id) });

  q.from.forEach((s, n) => {
    const [name, t] = tableOf(env, s.table, s.pos);
    if (cols.some((c) => low(c.table) === low(s.alias))) throw new SqlError(`« ${s.alias} » apparaît deux fois.`, "Donne un nom court différent à chaque table : produits AS p", s.pos);
    const next = [...cols, ...t.cols.map((c) => ({ table: s.alias, name: c.name, real: c.type === "REAL" }))];
    const out: typeof rows = [];
    for (const l of rows) {
      let found = false;
      t.rows.forEach((r, i) => {
        const row = [...l.row, ...r];
        if (s.on && !truth(evaluate(s.on, { cols: next, row, outer }, env))) return;
        found = true;
        out.push({ row, id: n ? `${l.id}-${i}` : String(i) });
        if (out.length > MAX_ROWS) throw new SqlError("Cette requête donne beaucoup trop de lignes.", "Il manque sans doute une condition ON pour relier les tables.", s.pos);
      });
      if (!found && s.join === "LEFT") out.push({ row: [...l.row, ...t.cols.map(() => null)], id: `${l.id}-vide` });
    }
    cols = next;
    rows = out;
    if (!n) snap("FROM", `Je prends toutes les lignes de ${name}.`);
    else snap(s.join === "LEFT" ? "LEFT JOIN" : "JOIN", s.join === "LEFT" ? `Je relie chaque ligne à ${name}, et je garde même celles qui n’ont pas de lien.` : s.on ? `Je relie chaque ligne à ${name} quand la condition ON est vraie.` : `Je relie chaque ligne à toutes celles de ${name}.`);
  });

  if (hasAggregate(q.where)) throw new SqlError("On ne peut pas mettre COUNT, SUM, AVG, MIN ou MAX dans WHERE.", "WHERE regarde les lignes une par une. Pour filtrer des groupes, utilise HAVING, après GROUP BY.");
  // Vérifie les colonnes même quand aucune ligne ne reste, pour toujours signaler une faute de frappe.
  if (q.where) {
    const test = q.where;
    if (!rows.length && q.from.length) evaluate(test, { cols, row: cols.map(() => null), outer }, env);
    rows = rows.filter((r) => truth(evaluate(test, { cols, row: r.row, outer }, env)));
    snap("WHERE", "Je garde seulement les lignes où la condition est vraie.");
  }

  const items = q.items.flatMap((it): { e: Expr; name: string }[] => {
    if (!it.star) return [it];
    if (!cols.length) throw new SqlError("Il manque FROM et le nom de la table.", "Exemple : SELECT * FROM produits", it.pos);
    const mine = cols.filter((c) => !it.table || low(c.table) === low(it.table));
    if (!mine.length) throw new SqlError(`La table « ${it.table} » n’est pas dans cette requête.`, undefined, it.pos);
    return mine.map((c) => ({ e: { k: "col", table: c.table, name: c.name, pos: it.pos }, name: c.name }));
  });
  const alias = new Map(q.items.flatMap((it): [string, Expr][] => (it.star ? [] : [[low(it.name), it.e]])));
  // GROUP BY 1 : la première colonne affichée.
  const group = q.group.map((g) => (g.k === "val" && typeof g.v === "number" ? (items[g.v - 1]?.e ?? g) : g));
  const grouped = q.group.length > 0 || items.some((i) => hasAggregate(i.e)) || hasAggregate(q.having) || q.order.some((o) => hasAggregate(o.e));
  if (q.having && !grouped) throw new SqlError("HAVING filtre des groupes, et il n’y en a pas ici.", "Pour filtrer des lignes, utilise WHERE.");

  let ctxs: { ctx: Ctx; id: string }[];
  if (grouped) {
    const groups = new Map<string, Row[]>();
    if (!q.group.length) groups.set("tout", rows.map((r) => r.row));
    for (const r of q.group.length ? rows : []) {
      const k = key(group.map((g) => evaluate(g, { cols, row: r.row, outer, alias }, env)));
      groups.set(k, [...(groups.get(k) ?? []), r.row]);
    }
    if (q.group.length) {
      const order = [...groups.keys()];
      const sorted = rows.map((r) => ({ r, g: order.indexOf(key(group.map((g) => evaluate(g, { cols, row: r.row, outer, alias }, env)))) })).sort((a, b) => a.g - b.g);
      rows = sorted.map((x) => x.r);
      snap("GROUP BY", `Je range ensemble les lignes qui se ressemblent : ${groups.size} groupe${groups.size > 1 ? "s" : ""}.`);
      steps[steps.length - 1].groups = sorted.map((x) => x.g);
    }
    ctxs = [...groups].map(([id, group]) => ({ id, ctx: { cols, row: group[0] ?? cols.map(() => null), group, outer, alias } }));
    if (q.having) ctxs = ctxs.filter((c) => truth(evaluate(q.having!, c.ctx, env)));
  } else {
    ctxs = rows.map((r) => ({ id: r.id, ctx: { cols, row: r.row, outer, alias } }));
    if (!rows.length && q.from.length) for (const i of items) evaluate(i.e, { cols, row: cols.map(() => null), outer }, env);
  }

  let out = ctxs.map(({ ctx, id }) => ({ ctx, id, row: items.map((i) => evaluate(i.e, { ...ctx, alias: undefined }, env)) }));
  const columns = items.map((i) => i.name);
  const show = (clause: string, label: string) => steps.push({ clause, label, columns, rows: out.map((o) => o.row), keys: out.map((o) => o.id) });
  show("SELECT", grouped ? (q.having ? "Je calcule une ligne par groupe, et HAVING garde les bons groupes." : "Je calcule une seule ligne par groupe.") : "Je garde seulement les colonnes demandées.");
  if (q.distinct) {
    const seen = new Set<string>();
    out = out.filter((o) => !seen.has(key(o.row)) && seen.add(key(o.row)));
    show("DISTINCT", "J’enlève les lignes en double.");
  }
  if (q.order.length) {
    const ranks = new Map(
      out.map((o) => [
        o,
        q.order.map(({ e }) => {
          if (e.k === "val" && typeof e.v === "number") {
            if (!(e.v >= 1 && e.v <= columns.length)) throw new SqlError(`Il n’y a pas de colonne numéro ${e.v}.`);
            return o.row[e.v - 1];
          }
          // Le nom donné avec AS passe avant une colonne du même nom, comme dans SQLite.
          const i = e.k === "col" && !e.table ? items.findIndex((x) => low(x.name) === low(e.name)) : -1;
          return i >= 0 ? o.row[i] : evaluate(e, o.ctx, env);
        }),
      ]),
    );
    out = [...out].sort((a, b) => {
      const x = ranks.get(a)!, y = ranks.get(b)!;
      for (let i = 0; i < x.length; i++) {
        const c = compareValues(x[i], y[i]);
        if (c) return q.order[i].desc ? -c : c;
      }
      return 0;
    });
    show("ORDER BY", "Je range les lignes dans l’ordre demandé.");
  }
  if (q.limit) {
    const n = num(evaluate(q.limit, { cols: [], row: [] }, env));
    const from = q.offset ? num(evaluate(q.offset, { cols: [], row: [] }, env)) : 0;
    out = out.slice(from, n < 0 ? undefined : from + n);
    show("LIMIT", "Je garde seulement le nombre de lignes demandé.");
  }
  return { columns, rows: out.map((o) => o.row), ordered: q.order.length > 0, steps };
}

// ---------- modifier ----------

function check(t: Table, name: string, rows: Row[], pos: number): Row[] {
  const out = rows.map((r) =>
    r.map((v, i): Value => {
      const c = t.cols[i];
      if (v === null) {
        if (c.notNull || c.pk) throw new SqlError(`La colonne « ${c.name} » ne peut pas rester vide.`, undefined, pos);
        return null;
      }
      if (c.type === "TEXT") return String(v);
      const n = typeof v === "number" ? v : /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? Number(v) : NaN;
      if (Number.isNaN(n)) throw new SqlError(`La colonne « ${c.name} » attend un nombre, pas « ${v} ».`, undefined, pos);
      return n;
    }),
  );
  t.cols.forEach((c, i) => {
    if (!c.pk && !c.unique) return;
    const seen = new Set<Value>();
    for (const r of out) {
      if (r[i] !== null && seen.has(r[i])) throw new SqlError(`Il y a déjà une ligne avec ${c.name} = ${r[i]} dans ${name}.`, `${c.name} doit être différent pour chaque ligne.`, pos);
      seen.add(r[i]);
    }
  });
  return out;
}
const colIndex = (t: Table, name: string, pos: number) => {
  const i = t.cols.findIndex((c) => low(c.name) === low(name));
  return i >= 0 ? i : unknownColumn({ cols: t.cols.map((c) => ({ table: "", name: c.name })), row: [] }, { name, pos });
};
const lines = (n: number, what: string) => `${n} ligne${n > 1 ? "s" : ""} ${what}${n > 1 ? "s" : ""}`;

function execute(s: Exclude<Stmt, Select>, env: Env): string {
  if (s.k === "create") {
    if (findTable(env.db, s.table)) throw new SqlError(`La table « ${s.table} » existe déjà.`, undefined, s.pos);
    const names = s.cols.map((c) => low(c.name));
    const twice = names.find((n, i) => names.indexOf(n) !== i);
    if (twice) throw new SqlError(`La colonne « ${twice} » est écrite deux fois.`, undefined, s.pos);
    if (Object.keys(env.db).length >= 12) throw new SqlError("Il y a déjà trop de tables ici.", undefined, s.pos);
    env.db = { ...env.db, [s.table]: { cols: s.cols, rows: [] } };
    return `Table ${s.table} créée, avec ${s.cols.length} colonne${s.cols.length > 1 ? "s" : ""}`;
  }
  const [name, t] = tableOf(env, s.table, s.pos);
  if (s.k === "drop") {
    env.db = Object.fromEntries(Object.entries(env.db).filter(([k]) => k !== name));
    return `Table ${name} supprimée`;
  }
  const save = (rows: Row[]) => (env.db = { ...env.db, [name]: { ...t, rows: check(t, name, rows, s.pos) } });
  if (s.k === "insert") {
    const at = s.cols ? s.cols.map((c) => colIndex(t, c, s.pos)) : t.cols.map((_, i) => i);
    const pk = t.cols.findIndex((c) => c.pk && c.type === "INTEGER");
    const rows = [...t.rows];
    for (const vals of s.rows) {
      if (vals.length !== at.length) throw new SqlError(`Il y a ${at.length} colonne${at.length > 1 ? "s" : ""} à remplir, mais ${vals.length} valeur${vals.length > 1 ? "s" : ""}.`, `Les colonnes : ${at.map((i) => t.cols[i].name).join(", ")}`, s.pos);
      const row = t.cols.map((c): Value => c.def ?? null);
      vals.forEach((e, i) => (row[at[i]] = evaluate(e, { cols: [], row: [] }, env)));
      if (pk >= 0 && row[pk] === null) row[pk] = rows.reduce((m, r) => Math.max(m, num(r[pk])), 0) + 1;
      rows.push(row);
    }
    if (rows.length > 500) throw new SqlError("Cette table est pleine pour cet exercice.", undefined, s.pos);
    save(rows);
    return lines(s.rows.length, "ajoutée").replace("ajoutéess", "ajoutées");
  }
  const cols = t.cols.map((c) => ({ table: name, name: c.name, real: c.type === "REAL" }));
  const hit = (row: Row) => !s.where || !!truth(evaluate(s.where, { cols, row }, env));
  const n = t.rows.filter(hit).length;
  if (s.k === "delete") {
    if (s.where && !t.rows.length) evaluate(s.where, { cols, row: cols.map(() => null) }, env);
    save(t.rows.filter((r) => !hit(r)));
    return lines(n, "supprimée");
  }
  const set = s.set.map((x) => ({ i: colIndex(t, x.col, x.pos), e: x.e }));
  save(t.rows.map((row) => (hit(row) ? row.map((v, i) => { const x = set.find((y) => y.i === i); return x ? evaluate(x.e, { cols, row }, env) : v; }) : row)));
  return lines(n, "modifiée");
}

/** Exécute un script. À la première erreur, tout s'arrête et la base reste comme avant. */
export function runSql(db: Db, src: string): Outcome {
  // Les apostrophes courbes des claviers de téléphone.
  const code = src.replace(/[‘’]/g, "'").replace(/\u00a0/g, " ");
  const env: Env = { db, work: 0 };
  const results: Result[] = [];
  const notes: string[] = [];
  try {
    for (const s of new Parser(tokenize(code), code).script()) {
      if (s.k === "select") results.push(select(s, env));
      else notes.push(execute(s, env));
    }
    return { db: env.db, results, notes };
  } catch (e) {
    const err = e instanceof SqlError ? e : new SqlError("Cette requête est trop compliquée pour être lue.");
    return { db, results: [], notes: [], error: { message: err.message, hint: err.hint, line: err.pos < 0 ? 0 : code.slice(0, err.pos).split("\n").length } };
  }
}
