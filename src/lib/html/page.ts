// Un petit lecteur de HTML et de CSS, pur (navigateur et serveur) : il lit la page de l'élève pour la corriger. L'affichage,
// lui, est fait par le vrai navigateur (components/html/Preview.tsx). Plus strict qu'un navigateur : une balise oubliée est une
// erreur expliquée, au lieu d'être réparée en silence. Ce qui n'est pas lu (@keyframes, :hover…) est ignoré, jamais refusé.

export type Problem = { line: number; message: string };
export type El = { tag: string; attrs: Record<string, string>; children: (El | string)[]; parent: El | null; line: number };
type Rule = { selector: Compound[]; spec: number; decls: Record<string, string>; maxWidth: number | null; minWidth: number | null };
/** Un morceau de sélecteur ; `child` : séparé du précédent par `>`. */
type Compound = { tag: string | null; id: string | null; classes: string[]; attrs: [string, string | null][]; first: boolean; child: boolean };

const VOID = new Set(["img", "br", "hr", "input", "meta", "link", "source", "wbr", "col"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", agrave: "à", ccedil: "ç", copy: "©", euro: "€", rsquo: "’" };
const decode = (s: string) => s.replace(/&(#\d+|\w+);/g, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(Math.min(+e.slice(1), 0x10ffff)) : ENTITIES[e] ?? m));
const lineAt = (s: string, i: number) => s.slice(0, i).split("\n").length;

/** Minuscules, sans accents ni espaces en double : pour comparer des textes. */
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

export function parseHtml(src: string): { root: El; comments: string[]; problem: Problem | null } {
  const root: El = { tag: "#page", attrs: {}, children: [], parent: null, line: 1 };
  const comments: string[] = [];
  let at = root;
  let i = 0;
  const stop = (pos: number, message: string) => ({ root, comments, problem: { line: lineAt(src, pos), message } });
  while (i < src.length) {
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i);
      if (end < 0) return stop(i, "Ce commentaire n’est pas fermé : il doit finir par -->.");
      comments.push(src.slice(i + 4, end));
      i = end + 3;
    } else if (/^<![a-z]/i.test(src.slice(i, i + 3))) {
      const end = src.indexOf(">", i);
      if (end < 0) return stop(i, "Il manque > à la fin de <!DOCTYPE html>.");
      i = end + 1;
    } else if (src[i] === "<" && src[i + 1] === "/") {
      const m = /^<\/\s*([a-z][\w-]*)\s*>/i.exec(src.slice(i));
      if (!m) return stop(i, "Cette balise fermante est incomplète : elle s’écrit par exemple </p>.");
      const tag = m[1].toLowerCase();
      if (VOID.has(tag)) return stop(i, `<${tag}> ne se ferme pas : enlève </${tag}>.`);
      if (at === root) return stop(i, `</${tag}> ferme une balise qui n’a pas été ouverte.`);
      if (at.tag !== tag) {
        let up: El | null = at;
        while (up && up.tag !== tag) up = up.parent;
        return up ? stop(i, `Avant </${tag}>, il faut fermer <${at.tag}> (ouverte ligne ${at.line}) avec </${at.tag}>.`) : stop(i, `</${tag}> ne correspond à rien : la balise ouverte est <${at.tag}> (ligne ${at.line}).`);
      }
      at = at.parent!;
      i += m[0].length;
    } else if (src[i] === "<" && /[a-z]/i.test(src[i + 1] ?? "")) {
      const start = i;
      const tag = /^[a-z][\w-]*/i.exec(src.slice(i + 1))![0].toLowerCase();
      i += 1 + tag.length;
      const attrs: Record<string, string> = {};
      let closed = false;
      while (i < src.length) {
        i += /^\s*/.exec(src.slice(i))![0].length;
        if (src[i] === ">") { i++; closed = true; break; }
        if (src.startsWith("/>", i)) {
          if (!VOID.has(tag)) return stop(start, `<${tag} /> ne suffit pas : écris <${tag}> puis </${tag}>.`);
          i += 2; closed = true; break;
        }
        if (src[i] === "<") return stop(start, `Il manque > à la fin de la balise <${tag}.`);
        const name = /^[^\s=<>"'/]+/.exec(src.slice(i));
        if (!name) {
          if (i >= src.length) break;
          return stop(i, `Il y a un « ${src[i]} » de trop dans la balise <${tag}>. Vérifie les guillemets.`);
        }
        i += name[0].length;
        const eq = /^\s*=\s*/.exec(src.slice(i));
        let value = "";
        if (eq) {
          i += eq[0].length;
          const q = src[i];
          if (q !== '"' && q !== "'") return stop(i, `La valeur de ${name[0]} s’écrit entre guillemets : ${name[0]}="…".`);
          const end = src.indexOf(q, i + 1);
          if (end < 0 || src.slice(i, end).includes("\n")) return stop(i, `Il manque le guillemet à la fin de ${name[0]}="…".`);
          value = decode(src.slice(i + 1, end));
          i = end + 1;
        }
        attrs[name[0].toLowerCase()] ??= value;
      }
      if (!closed) return stop(start, `Il manque > à la fin de la balise <${tag}.`);
      const el: El = { tag, attrs, children: [], parent: at, line: lineAt(src, start) };
      at.children.push(el);
      if (tag === "style" || tag === "script" || tag === "title" || tag === "textarea") {
        const end = src.toLowerCase().indexOf(`</${tag}>`, i);
        if (end < 0) return stop(start, `La balise <${tag}> n’est pas fermée : ajoute </${tag}>.`);
        el.children.push(tag === "style" || tag === "script" ? src.slice(i, end) : decode(src.slice(i, end)));
        i = end + tag.length + 3;
      } else if (!VOID.has(tag)) at = el;
    } else {
      const next = src.indexOf("<", i + 1);
      const end = next < 0 ? src.length : next;
      at.children.push(decode(src.slice(i, end)));
      i = end;
    }
  }
  if (at !== root) return { root, comments, problem: { line: at.line, message: `La balise <${at.tag}> n’est pas fermée : ajoute </${at.tag}>.` } };
  return { root, comments, problem: null };
}

// ---------- CSS ----------

function parseSelector(text: string): Compound[] | null {
  const out: Compound[] = [];
  let child = false;
  for (const part of text.trim().replace(/\s*>\s*/g, " > ").split(/\s+/)) {
    if (part === ">") { child = true; continue; }
    const c: Compound = { tag: null, id: null, classes: [], attrs: [], first: false, child };
    child = false;
    let rest = part;
    while (rest) {
      const m = /^(\*|[a-z][\w-]*|\.[\w-]+|#[\w-]+|\[([\w-]+)(?:=["']?([^"'\]]*)["']?)?\]|:first-child|:root)/i.exec(rest);
      if (!m) return null;
      const t = m[0];
      if (t[0] === ".") c.classes.push(t.slice(1));
      else if (t[0] === "#") c.id = t.slice(1);
      else if (t[0] === "[") c.attrs.push([m[2], m[3] ?? null]);
      else if (t === ":first-child") c.first = true;
      else if (t === ":root") c.tag = "html";
      else if (t !== "*") c.tag = t.toLowerCase();
      rest = rest.slice(t.length);
    }
    out.push(c);
  }
  return out.length ? out : null;
}

const specOf = (s: Compound[]) => s.reduce((n, c) => n + (c.id ? 10000 : 0) + (c.classes.length + c.attrs.length + (c.first ? 1 : 0)) * 100 + (c.tag ? 1 : 0), 0);

export function parseCss(src: string, firstLine = 1): { rules: Rule[]; problem: Problem | null } {
  const css = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  const rules: Rule[] = [];
  let problem: Problem | null = null;
  const bad = (i: number, message: string) => void (problem ??= { line: firstLine + lineAt(css, i) - 1, message });
  const start = (i: number) => i + /^\s*/.exec(css.slice(i))![0].length;

  const declarations = (from: number, to: number) => {
    const decls: Record<string, string> = {};
    let i = from;
    while (i < to) {
      const semi = css.indexOf(";", i);
      const end = semi < 0 || semi > to ? to : semi;
      const text = css.slice(i, end);
      const s = start(i);
      if (text.trim()) {
        const colon = text.indexOf(":");
        if (colon < 0) bad(s, `« ${text.trim().slice(0, 30)} » : il manque « : » entre la propriété et sa valeur, comme color: green;`);
        else {
          const name = text.slice(0, colon).trim().toLowerCase();
          const value = text.slice(colon + 1).trim();
          if (/\n\s*[\w-]+\s*:/.test(value)) bad(s, `Il manque « ; » à la fin de la ligne « ${text.trim().split("\n")[0].trim()} ».`);
          else if (!/^-{0,2}[a-z][\w-]*$/.test(name)) bad(s, `« ${name.slice(0, 30)} » n’est pas un nom de propriété.`);
          else if (!value) bad(s, `La propriété ${name} n’a pas de valeur.`);
          else decls[name] = value.replace(/\s*!important$/i, "").replace(/\s+/g, " ");
        }
      }
      i = end + 1;
    }
    return decls;
  };

  const block = (from: number, to: number, maxWidth: number | null, minWidth: number | null) => {
    let i = from;
    while (start(i) < to) {
      i = start(i);
      const open = css.indexOf("{", i);
      if (open < 0 || open >= to) return bad(i, css[i] === "}" ? "Il y a une accolade } en trop." : "Après le sélecteur, les règles s’écrivent entre { et }.");
      const head = css.slice(i, open).trim();
      if (head.includes("}")) return bad(i, "Il y a une accolade } en trop.");
      let depth = 1;
      let j = open + 1;
      while (j < to && depth) depth += css[j] === "{" ? 1 : css[j] === "}" ? -1 : 0, j++;
      const nested = css.slice(open + 1, j).includes("{");
      if (depth || (nested && !head.startsWith("@"))) return bad(i, `Il manque l’accolade } à la fin des règles de « ${head} ».`);
      if (head.startsWith("@media")) {
        const max = /max-width\s*:\s*(\d+)px/.exec(head);
        const min = /min-width\s*:\s*(\d+)px/.exec(head);
        block(open + 1, j - 1, max ? +max[1] : null, min ? +min[1] : null);
      } else if (!head.startsWith("@")) {
        if (!head) return bad(open, "Il manque le nom de ce que tu veux habiller avant {.");
        const decls = declarations(open + 1, j - 1);
        for (const one of head.split(",")) {
          const selector = parseSelector(one);
          if (selector) rules.push({ selector, spec: specOf(selector), decls, maxWidth, minWidth });
        }
      }
      i = j;
    }
  };
  block(0, css.length, null, null);
  return { rules, problem };
}

// ---------- la page ----------

const fits = (el: El, c: Compound) =>
  (!c.tag || el.tag === c.tag) &&
  (!c.id || el.attrs.id === c.id) &&
  c.classes.every((k) => (el.attrs.class ?? "").split(/\s+/).includes(k)) &&
  c.attrs.every(([k, v]) => k in el.attrs && (v === null || el.attrs[k] === v)) &&
  (!c.first || el.parent?.children.find((x) => typeof x !== "string") === el);

function matches(el: El, sel: Compound[], i = sel.length - 1): boolean {
  if (!fits(el, sel[i])) return false;
  if (i === 0) return true;
  if (sel[i].child) return !!el.parent && matches(el.parent, sel, i - 1);
  for (let up = el.parent; up; up = up.parent) if (matches(up, sel, i - 1)) return true;
  return false;
}

const INHERITED = new Set(["color", "font-family", "font-size", "font-weight", "text-align", "line-height"]);
/** Le navigateur leur donne sa propre couleur : elles n'héritent pas de celle de la page. */
const OWN_COLOR = new Set(["a", "button", "input", "select", "textarea"]);
/** Les propriétés courtes qui règlent aussi une plus longue. */
const SHORT: Record<string, string> = { "background-color": "background", "margin-left": "margin", "margin-right": "margin", "flex-direction": "flex-flow" };
export const DESKTOP = 1000;
export const PHONE = 360;

export const textOf = (n: El | string): string => (typeof n === "string" ? n : n.tag === "style" || n.tag === "script" ? "" : n.children.map(textOf).join(n.tag === "tr" || n.tag === "ul" ? " " : ""));

export class Page {
  readonly root: El;
  readonly comments: string[];
  readonly problem: Problem | null;
  readonly elements: El[] = [];
  private rules: Rule[] = [];

  constructor(readonly source: string) {
    const { root, comments, problem } = parseHtml(source);
    this.root = root;
    this.comments = comments;
    const walk = (el: El) => el.children.forEach((c) => typeof c !== "string" && (this.elements.push(c), walk(c)));
    walk(root);
    let css: Problem | null = null;
    for (const s of this.elements.filter((e) => e.tag === "style")) {
      const r = parseCss(String(s.children[0] ?? ""), s.line);
      this.rules.push(...r.rules);
      css ??= r.problem;
    }
    this.problem = problem ?? css;
  }

  all(selector: string, within?: El): El[] {
    const sels = selector.split(",").map((s) => parseSelector(s)!);
    const inside = (e: El) => {
      for (let up = e.parent; up; up = up.parent) if (up === within) return true;
      return false;
    };
    return this.elements.filter((e) => (!within || inside(e)) && sels.some((s) => matches(e, s)));
  }
  one(selector: string, within?: El): El | undefined {
    return this.all(selector, within)[0];
  }
  /** Le texte visible, espaces réduits. */
  text(el: El = this.root): string {
    return textOf(el).replace(/\s+/g, " ").trim();
  }
  has(text: string, el?: El): boolean {
    return fold(this.text(el)).includes(fold(text));
  }
  /** La valeur d'une propriété pour cet élément, sur un écran de cette largeur ; null si rien ne la règle. */
  css(el: El, prop: string, width = DESKTOP): string | null {
    const names = [prop, SHORT[prop]].filter(Boolean);
    let best: string | null = null;
    let spec = -1;
    for (const r of this.rules) {
      if ((r.maxWidth !== null && width > r.maxWidth) || (r.minWidth !== null && width < r.minWidth) || r.spec < spec || !matches(el, r.selector)) continue;
      const name = Object.keys(r.decls).findLast((d) => names.includes(d));
      if (name) [best, spec] = [r.decls[name], r.spec];
    }
    const inline = parseCss(`x{${el.attrs.style ?? ""}}`).rules[0]?.decls ?? {};
    const own = Object.keys(inline).findLast((d) => names.includes(d));
    if (own) best = inline[own];
    if (best === null && INHERITED.has(prop) && el.parent && !(prop === "color" && OWN_COLOR.has(el.tag))) return this.css(el.parent, prop, width);
    return best;
  }
  /** Contraste entre le texte de cet élément et son fond (1 à 21) ; null si une couleur n'est pas connue. */
  contrast(el: El): number | null {
    const ink = color(this.css(el, "color") ?? (el.tag === "a" ? "#0000ee" : "#000"));
    let back: Rgb | null = [255, 255, 255];
    for (let up: El | null = el; up; up = up.parent) {
      const b = this.css(up, "background-color");
      if (b && b !== "none" && b !== "transparent") {
        back = color(b);
        break;
      }
      if (up.tag === "button") {
        back = [239, 239, 239];
        break;
      }
    }
    if (!ink || !back) return null;
    const [a, b] = [light(ink), light(back)].sort((x, y) => y - x);
    return (a + 0.05) / (b + 0.05);
  }
}

// ---------- couleurs ----------
type Rgb = [number, number, number];
const NAMES: Record<string, string> = {
  black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", orange: "#ffa500", purple: "#800080", pink: "#ffc0cb", brown: "#a52a2a",
  gray: "#808080", grey: "#808080", silver: "#c0c0c0", lightgray: "#d3d3d3", lightgrey: "#d3d3d3", darkgray: "#a9a9a9", darkgrey: "#a9a9a9", dimgray: "#696969", gold: "#ffd700", tomato: "#ff6347",
  crimson: "#dc143c", darkred: "#8b0000", maroon: "#800000", firebrick: "#b22222", coral: "#ff7f50", salmon: "#fa8072", darkorange: "#ff8c00", chocolate: "#d2691e", beige: "#f5f5dc", ivory: "#fffff0",
  navy: "#000080", darkblue: "#00008b", royalblue: "#4169e1", steelblue: "#4682b4", skyblue: "#87ceeb", lightblue: "#add8e6", teal: "#008080", cyan: "#00ffff", turquoise: "#40e0d0",
  darkgreen: "#006400", forestgreen: "#228b22", seagreen: "#2e8b57", olive: "#808000", lime: "#00ff00", limegreen: "#32cd32", lightgreen: "#90ee90", lightyellow: "#ffffe0", whitesmoke: "#f5f5f5",
  indigo: "#4b0082", violet: "#ee82ee", magenta: "#ff00ff", darkslategray: "#2f4f4f", linen: "#faf0e6", seashell: "#fff5ee", honeydew: "#f0fff0", aliceblue: "#f0f8ff", lavender: "#e6e6fa",
};

/** Une couleur CSS en rouge, vert, bleu ; null si elle n'est pas reconnue (dégradé, faute de frappe…). */
export function color(value: string): Rgb | null {
  const v = NAMES[value.trim().toLowerCase()] ?? value.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) return [...m[1]].map((x) => parseInt(x + x, 16)) as Rgb;
  m = /^#([0-9a-f]{6})$/.exec(v);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)) as Rgb;
  m = /^rgb\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)\s*\)$/.exec(v);
  return m ? ([+m[1], +m[2], +m[3]] as Rgb) : null;
}
const light = (c: Rgb) => {
  const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Une longueur en pixels (`rem` et `em` = 16 px) ; null pour %, auto… */
export function px(value: string | null): number | null {
  const m = /^(\d*\.?\d+)(px|rem|em)?$/.exec(value?.trim() ?? "");
  return m && (m[2] || +m[1] === 0) ? +m[1] * (m[2] && m[2] !== "px" ? 16 : 1) : null;
}
