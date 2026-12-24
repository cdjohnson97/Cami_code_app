// Le petit morceau de YAML utile à Compose et à Kubernetes : dictionnaires, listes, textes, nombres, [a, b]. Pur, sans dépendance.
export type Yaml = string | number | boolean | null | Yaml[] | { [k: string]: Yaml };
export class YamlError extends Error {}
type Row = { n: number; at: number; text: string };

/** Enlève un commentaire, sauf dans un texte entre guillemets. */
function bare(line: string): string {
  let q = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === q) q = ""; }
    else if ((c === '"' || c === "'") && /[\s:[,-]/.test(line[i - 1] ?? " ")) q = c;
    else if (c === "#" && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}
function scalar(raw: string, n: number): Yaml {
  const t = raw.trim();
  if (t[0] === '"' || t[0] === "'") {
    if (t.length < 2 || t.at(-1) !== t[0]) throw new YamlError(`yaml: line ${n}: il manque un guillemet pour fermer le texte`);
    return t.slice(1, -1);
  }
  if (t[0] === "[") {
    if (t.at(-1) !== "]") throw new YamlError(`yaml: line ${n}: il manque le crochet ] à la fin de la liste`);
    const inner = t.slice(1, -1).trim();
    return inner ? inner.split(",").map((x) => scalar(x, n)) : [];
  }
  if (t === "{}") return {};
  if (t === "" || t === "~" || t === "null") return null;
  if (t === "true" || t === "false") return t === "true";
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : t;
}
/** « clé: valeur » : le deux-points doit être suivi d'une espace ou finir la ligne. */
function pair(text: string): [string, string] | null {
  const m = /^("[^"]*"|'[^']*'|[^\s"'[{][^:]*?)\s*:(?:\s+(.*))?$/.exec(text) ?? /^([^\s"'[{:][^\s]*?):(?:\s+(.*))?$/.exec(text);
  return m ? [m[1].replace(/^["']|["']$/g, ""), m[2] ?? ""] : null;
}

function block(rows: Row[], from: number, at: number): { value: Yaml; next: number } {
  const list = /^-(\s|$)/.test(rows[from].text);
  const items: Yaml[] = [], map: { [k: string]: Yaml } = {};
  let i = from;
  while (i < rows.length && rows[i].at >= at) {
    const r = rows[i];
    if (r.at > at) throw new YamlError(`yaml: line ${r.n}: cette ligne est trop à droite. Aligne-la avec ses voisines.`);
    if (/^-(\s|$)/.test(r.text) !== list) throw new YamlError(`yaml: line ${r.n}: did not find expected ${list ? "'-' indicator" : "key"} (mélange de liste et de clés)`);
    if (list) {
      const rest = r.text.slice(1).trimStart();
      if (!rest) {
        const deeper = rows[i + 1]?.at > at;
        const sub = deeper ? block(rows, i + 1, rows[i + 1].at) : { value: null, next: i + 1 };
        items.push(sub.value);
        i = sub.next;
      } else if (pair(rest)) {
        const inner = r.at + (r.text.length - rest.length);
        rows[i] = { ...r, at: inner, text: rest };
        const sub = block(rows, i, inner);
        items.push(sub.value);
        i = sub.next;
      } else { items.push(scalar(rest, r.n)); i++; }
      continue;
    }
    const p = pair(r.text);
    if (!p) throw new YamlError(`yaml: line ${r.n}: could not find expected ':' (il faut « clé: valeur », avec une espace après les deux-points)`);
    const [k, v] = p;
    if (k === "__proto__") throw new YamlError(`yaml: line ${r.n}: clé interdite`);
    if (Object.hasOwn(map, k)) throw new YamlError(`yaml: line ${r.n}: mapping key "${k}" already defined`);
    i++;
    if (v) { map[k] = scalar(v, r.n); continue; }
    const next = rows[i];
    if (next && (next.at > at || (next.at === at && /^-(\s|$)/.test(next.text)))) {
      const sub = block(rows, i, next.at);
      map[k] = sub.value;
      i = sub.next;
    } else map[k] = null;
  }
  return { value: list ? items : map, next: i };
}

/** Un ou plusieurs documents, séparés par ---. */
export function parseYaml(text: string): Yaml[] {
  const docs: Row[][] = [[]];
  text.split("\n").forEach((raw, k) => {
    if (/^---\s*$/.test(raw)) { docs.push([]); return; }
    const line = bare(raw).trimEnd();
    if (!line.trim()) return;
    if (/^\s*\t/.test(line)) throw new YamlError(`yaml: line ${k + 1}: found character that cannot start any token (une tabulation : utilise des espaces)`);
    docs.at(-1)!.push({ n: k + 1, at: line.length - line.trimStart().length, text: line.trimStart() });
  });
  return docs.filter((d) => d.length).map((rows) => {
    const r = block(rows, 0, rows[0].at);
    if (r.next < rows.length) throw new YamlError(`yaml: line ${rows[r.next].n}: did not find expected key (cette ligne est trop à gauche)`);
    return r.value;
  });
}
export const isMap = (v: Yaml | undefined): v is { [k: string]: Yaml } => typeof v === "object" && v !== null && !Array.isArray(v);
