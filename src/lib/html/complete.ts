// Suggestions de l'éditeur HTML : des balises après `<`, des attributs dans une balise, du CSS dans <style>. Voir completions.ts.
import type { Completion, CompletionResult } from "../completions";

const tag = (name: string, detail: string, insert = `<${name}>$0</${name}>`): Completion => ({ label: name, insert, kind: "snippet", detail });
const TAGS: Completion[] = [
  tag("h1", "grand titre"), tag("h2", "titre de partie"), tag("h3", "petit titre"), tag("p", "paragraphe"), tag("strong", "important"),
  tag("a", "lien", '<a href="$0"></a>'), tag("img", "image", '<img src="$0" alt="">'), tag("br", "à la ligne", "<br>"),
  tag("ul", "liste à puces", "<ul>\n\t<li>$0</li>\n</ul>"), tag("li", "élément de liste"),
  tag("header", "haut de page", "<header>\n\t$0\n</header>"), tag("nav", "menu", "<nav>\n\t$0\n</nav>"), tag("main", "contenu", "<main>\n\t$0\n</main>"), tag("footer", "bas de page", "<footer>\n\t$0\n</footer>"),
  tag("div", "boîte", "<div>\n\t$0\n</div>"), tag("article", "bloc", "<article>\n\t$0\n</article>"),
  tag("table", "tableau", "<table>\n\t<tr>\n\t\t<th>$0</th>\n\t</tr>\n</table>"), tag("tr", "ligne de tableau", "<tr>\n\t$0\n</tr>"), tag("th", "titre de colonne"), tag("td", "case"),
  tag("form", "formulaire", "<form>\n\t$0\n</form>"), tag("label", "étiquette", '<label for="$0"></label>'), tag("input", "champ", '<input id="$0" type="text">'), tag("button", "bouton"),
  tag("style", "les règles CSS", "<style>\n\t$0\n</style>"), tag("title", "nom de l’onglet"),
];
const ATTRS: Completion[] = [["href", "adresse du lien"], ["src", "fichier de l’image"], ["alt", "description"], ["id", "nom unique"], ["class", "classe CSS"], ["for", "id du champ"], ["type", "sorte de champ"], ["placeholder", "exemple"], ["lang", "langue"]].map(
  ([label, detail]) => ({ label, insert: `${label}="$0"`, kind: "keyword", detail })
);
const PROPS: Completion[] = [
  ["color", "couleur du texte"], ["background", "fond"], ["padding", "espace intérieur"], ["margin", "espace autour"], ["border", "bordure"], ["border-radius", "coins arrondis"],
  ["font-family", "écriture"], ["font-size", "taille"], ["font-weight", "graisse"], ["text-align", "alignement"], ["display", "affichage"], ["gap", "espace entre"], ["flex-direction", "sens"],
  ["width", "largeur fixe"], ["max-width", "largeur au plus"],
].map(([label, detail]) => ({ label, insert: `${label}: $0;`, kind: "function", detail }));
const VALUES: Record<string, string[]> = {
  display: ["flex", "block", "none"], "flex-direction": ["column", "row"], "font-family": ["sans-serif", "serif"], "font-weight": ["bold", "normal"], "text-align": ["center", "left", "right"], border: ["none"],
  color: ["green", "darkgreen", "white", "black", "navy", "darkred", "orange"], background: ["green", "darkgreen", "white", "black", "navy", "darkred", "orange"], margin: ["0 auto"],
};
const NO_END = new Set(["img", "br", "hr", "input", "meta", "link"]);

/** La dernière balise ouverte et pas encore fermée. */
function openTag(before: string): string | null {
  const stack: string[] = [];
  for (const m of before.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(\/?)([a-z][\w-]*)[^<>]*>/gi)) {
    const name = m[2].toLowerCase();
    if (!m[1]) {
      if (!NO_END.has(name)) stack.push(name);
    } else if (stack.includes(name)) stack.length = stack.lastIndexOf(name);
  }
  return stack.at(-1) ?? null;
}

export function htmlCompletions(code: string, cursor: number, manual: boolean): CompletionResult | null {
  const before = code.slice(0, cursor);
  const prefix = /[\w-]*$/.exec(before)![0];
  const to = cursor + /^[\w-]*/.exec(code.slice(cursor))![0].length;
  const from = cursor - prefix.length;
  const head = code.slice(0, from);
  const pick = (list: Completion[], at = from): CompletionResult | null => {
    const items = list.filter((c) => c.label.startsWith(prefix.toLowerCase())).sort((a, b) => a.label.length - b.label.length || a.label.localeCompare(b.label)).slice(0, 12);
    return items.length ? { from: at, to, items } : null;
  };
  if (head.endsWith("</")) {
    const name = openTag(head.slice(0, -2));
    if (!name?.startsWith(prefix)) return null;
    return { from, to: code[to] === ">" ? to + 1 : to, items: [{ label: `/${name}`, insert: `${name}>`, kind: "keyword", detail: "fermer la balise" }] };
  }
  if (head.lastIndexOf("<style") > head.lastIndexOf("</style")) {
    const line = head.slice(head.lastIndexOf("\n") + 1);
    const value = /([\w-]+)\s*:[^;{}]*$/.exec(line);
    if (value) return prefix || manual ? pick((VALUES[value[1]] ?? []).filter((v) => v !== prefix).map((v) => ({ label: v, insert: v, kind: "variable" }))) : null;
    const inside = head.lastIndexOf("{") > head.lastIndexOf("}");
    return inside && (prefix || manual) ? pick(PROPS) : null;
  }
  if (head.endsWith("<")) return pick(TAGS, from - 1);
  if (/<[a-z][\w-]*(\s+[\w-]+(="[^"]*")?)*\s+$/i.test(head.slice(head.lastIndexOf("<")))) return prefix || manual ? pick(ATTRS) : null;
  return null;
}
