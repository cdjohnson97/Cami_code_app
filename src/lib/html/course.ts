// Le parcours HTML (/html) : 6 chapitres autour de la boutique de Maman Albertine. Le fil : une intelligence artificielle écrit
// une page en une minute ; l'élève apprend à la lire, à trouver ce qui ne va pas, à la réparer et à la livrer. Ses pages sont
// préparées ici, avec des erreurs choisies (aucun appel à une vraie intelligence artificielle).
// Chaque mission regarde la page obtenue (lib/html/page.ts), pas le texte tapé. tests/unit/html.test.ts : chaque départ échoue,
// chaque solution réussit.
import { color, DESKTOP, fold, Page, PHONE, px, type El, type Problem } from "./page";

export type HtmlMission = {
  id: string;
  title: string;
  text: string[];
  hints: string[];
  starter?: string;
  solution: string;
  win: string;
  /** Ce qui ne va pas encore, ou null si la page est bonne. */
  check: (p: Page) => string | null;
  /** L'aperçu s'ouvre sur un écran d'ordinateur (sinon : un téléphone). */
  wide?: boolean;
};
export type HtmlChapter = { id: string; emoji: string; title: string; intro: string[]; real: string; commands: [cmd: string, what: string][]; missions: HtmlMission[] };
export const MAX_HTML = 8000;

// ---------- vérifications communes ----------
const digits = (s: string) => s.replace(/\D/g, "").replace(/^242/, "");
const first = (...checks: (string | null | false | undefined)[]) => checks.find((c): c is string => !!c) ?? null;

/** Les images ont une vraie description. */
function badAlt(p: Page): string | null {
  for (const img of p.all("img")) {
    const alt = (img.attrs.alt ?? "").trim();
    if (!alt) return `Ligne ${img.line} : cette image n’a pas de description. Ajoute alt="…".`;
    if (alt.length < 4 || /^(image|photo|img|picture)\s*\d*$/i.test(alt) || /\.(png|jpe?g|webp)$/i.test(alt)) return `Ligne ${img.line} : « ${alt} » ne décrit pas l’image. Que voit-on dessus ?`;
  }
  return null;
}
/** Les liens internes mènent quelque part, et les numéros appelés sont ceux affichés. */
function badLink(p: Page): string | null {
  for (const a of p.all("a")) {
    const href = a.attrs.href ?? "";
    if (!href || href === "#") return `Ligne ${a.line} : le lien « ${p.text(a)} » ne mène nulle part.`;
    if (href[0] === "#" && !p.elements.some((e) => e.attrs.id === href.slice(1))) return `Ligne ${a.line} : le lien « ${p.text(a)} » cherche ${href}, mais aucun endroit de la page n’a id="${href.slice(1)}".`;
    if (href.startsWith("tel:") && digits(p.text(a)) && digits(p.text(a)) !== digits(href)) return `Ligne ${a.line} : le numéro affiché et le numéro appelé ne sont pas les mêmes.`;
  }
  return null;
}
/** Chaque champ a son étiquette. */
function badLabel(p: Page): string | null {
  for (const i of p.all("input, select, textarea")) {
    if (["submit", "button", "hidden"].includes(i.attrs.type)) continue;
    const label = p.all("label").find((l) => (i.attrs.id && l.attrs.for === i.attrs.id) || i.parent === l);
    if (!label || !p.text(label)) return `Ligne ${i.line} : ce champ n’a pas d’étiquette. Relie un <label for="…"> à son id.`;
  }
  return null;
}
/** Le texte se lit sur son fond (4,5 : la règle suivie par les vrais sites). */
function badContrast(p: Page, selector = "h1, h2, h3, p, li, td, th, a, label, button, footer, span, strong"): string | null {
  for (const e of p.all(selector)) {
    if (!e.children.some((c) => typeof c === "string" && c.trim())) continue;
    const name = p.text(e).slice(0, 30);
    const c = p.contrast(e);
    if (c === null) return `Je ne reconnais pas la couleur ou le fond de « ${name} ». Écris-la comme green ou #1B5E20.`;
    if (c < 4.5) return `« ${name} » se lit mal : le contraste est de ${c.toFixed(1).replace(".", ",")}, il faut au moins 4,5. Éloigne la couleur du texte de celle du fond.`;
  }
  return null;
}
/** Rien n'est plus large que l'écran d'un téléphone. */
function tooWide(p: Page): string | null {
  for (const e of p.elements) {
    const attr = e.tag === "img" && /^\d+$/.test(e.attrs.width ?? "") ? +e.attrs.width : null;
    const w = px(p.css(e, "width", PHONE)) ?? attr;
    const max = p.css(e, "max-width", PHONE);
    const min = px(p.css(e, "min-width", PHONE));
    if (min !== null && min > PHONE) return `Sur un téléphone, <${e.tag}> garde au moins ${min} pixels de large : la page déborde.`;
    if (w !== null && w > PHONE && !(max && (max.endsWith("%") || (px(max) ?? Infinity) <= PHONE))) return `Sur un téléphone, <${e.tag}> (ligne ${e.line}) fait ${w} pixels de large : la page déborde.`;
  }
  return null;
}
const missing = (p: Page, list: string[], items: El[]) => list.find((w) => !items.some((e) => p.has(w, e)));
const isMax = (v: string | null) => !!v && (v.endsWith("%") || px(v) !== null);
const padOf = (p: Page, e: El) => px(p.css(e, "padding")?.split(" ")[0] ?? null) ?? 0;

// ---------- les pages ----------
const DOC = (title: string, css: string, body: string) => `<!DOCTYPE html>
<html lang="fr">
<head>
    <title>${title}</title>
    <style>
${css}
    </style>
</head>
<body>
${body}
</body>
</html>`;

const PRODUITS = `    <h1>Nos produits</h1>
    <div class="produits">
        <article>
            <img src="mangue.png" alt="Des mangues bien mûres">
            <h2>Mangues</h2>
            <p>200 FCFA</p>
        </article>
        <article>
            <img src="ananas.png" alt="Un ananas entier">
            <h2>Ananas</h2>
            <p>700 FCFA</p>
        </article>
        <article>
            <img src="manioc.png" alt="Des bâtons de manioc">
            <h2>Manioc</h2>
            <p>1000 FCFA</p>
        </article>
    </div>`;

const VITRINE = `    <h1>Chez Maman Albertine</h1>
    <p>Des fruits frais tous les matins au marché de Poto-Poto.</p>
    <p class="prix">Mangues : 200 FCFA</p>
    <p class="prix">Ananas : 700 FCFA</p>`;
const VITRINE_SEULE = VITRINE.replace(/^ {4}/gm, "");

const HISTOIRE = `    <main>
        <h1>Notre histoire</h1>
        <p>Maman Albertine vend au marché de Poto-Poto depuis vingt ans. Elle choisit ses fruits chaque matin, avant le lever du soleil, et connaît le prénom de presque tous ses clients.</p>
        <p>Aujourd’hui, ses enfants l’aident à livrer dans tout Brazzaville.</p>
    </main>`;

const LARGE = `    <main>
        <h1>Chez Maman Albertine</h1>
        <img src="mangue.png" alt="Des mangues bien mûres">
        <p>Des fruits frais tous les matins.</p>
    </main>`;

const BOUTON = `    <h1>Commander</h1>
    <p>Livraison à Poto-Poto et Moungali.</p>
    <button>Je commande</button>`;

const RECU = (ananas: number, total: number) => `<h1>Reçu de Junior</h1>
<table>
    <tr>
        <th>Produit</th>
        <th>Quantité</th>
        <th>Prix</th>
        <th>À payer</th>
    </tr>
    <tr>
        <td>Mangues</td>
        <td>6</td>
        <td>200</td>
        <td>1200</td>
    </tr>
    <tr>
        <td>Ananas</td>
        <td>3</td>
        <td>700</td>
        <td>${ananas}</td>
    </tr>
    <tr>
        <td>Manioc</td>
        <td>2</td>
        <td>1000</td>
        <td>2000</td>
    </tr>
</table>
<p>Total : <strong>${total}</strong> FCFA</p>`;

const MENU = (horaires: string, contact: string, tel: string) => `<h1>Chez Maman Albertine</h1>
<nav>
    <a href="#produits">Produits</a>
    <a href="${horaires}">Horaires</a>
    <a href="${contact}">Contact</a>
</nav>

<h2 id="produits">Produits</h2>
<p>Mangues, ananas, safou, manioc.</p>

<h2 id="horaires">Horaires</h2>
<p>Tous les jours de 7 h à 17 h.</p>

<h2 id="contact">Contact</h2>
<p>Appelle le <a href="tel:${tel}">06 000 00 00</a></p>`;

const SECRET = (commentaire: string, cache: string) => `<!DOCTYPE html>
<html lang="fr">
<head>
    <title>Chez Maman Albertine</title>
    <!-- Page faite pour Maman Albertine -->
</head>
<body>
    <h1>Chez Maman Albertine</h1>
    <p>Des fruits frais tous les matins au marché de Poto-Poto.</p>
${commentaire}    <p>Commande au <a href="tel:+242060000000">06 000 00 00</a></p>
${cache}</body>
</html>`;

const CONTROLE = (lang: string, titre: string, main: string, adresse: string, alt: string) => `<!DOCTYPE html>
<html lang="${lang}">
<head>
    <title>${titre}</title>
    <style>
        body {
            font-family: sans-serif;
            background: #E8F5E9;
        }
        main {
            ${main}: 800px;
        }
        .adresse {
            color: ${adresse};
        }
        img {
            max-width: 100%;
        }
    </style>
</head>
<body>
    <main>
        <h1>Chez Maman Albertine</h1>
        <img src="ananas.png" alt="${alt}">
        <p class="adresse">Marché de Poto-Poto, Brazzaville</p>
        <p>Commande au <a href="tel:+242060000000">06 000 00 00</a></p>
    </main>
</body>
</html>`;

const SANS = "        body {\n            font-family: sans-serif;\n        }";
const IMG = "\n        img {\n            max-width: 100%;\n        }";

export const HTML_CHAPTERS: HtmlChapter[] = [
  {
    id: "html-1",
    emoji: "🧱",
    title: "Lire une page",
    intro: [
      "Une page web est un texte avec des étiquettes autour, les `balises`. `<h1>Bonjour</h1>` veut dire : « Bonjour est le titre principal ». On ouvre avec `<h1>`, on ferme avec `</h1>`.",
      "Aujourd’hui, une intelligence artificielle écrit une page en une minute. Alors pourquoi apprendre ? Parce qu’elle se trompe, et qu’elle ne te le dit pas. Dans ce parcours, tu apprends à lire ses pages, à trouver ce qui ne va pas, et à le réparer.",
    ],
    real: "Au marché, tu peux acheter un plat déjà prêt. Mais si tu sais cuisiner, tu goûtes et tu dis tout de suite : « Il manque du sel. » Savoir lire le HTML, c’est savoir goûter.",
    commands: [
      ["<h1>…</h1>", "le grand titre, un seul par page (h2, h3 : plus petits)"],
      ["<p>…</p>", "un paragraphe"],
      ["<strong>…</strong>", "un passage important"],
      ["<ul> <li>…</li> </ul>", "une liste à puces, et chacun de ses éléments"],
    ],
    missions: [
      {
        id: "html-1-1",
        title: "Ta première balise",
        text: ["Maman Albertine vend des fruits au marché de Poto-Poto, à Brazzaville. Elle veut sa page.", "Commence par le grand titre : écris `Chez Maman Albertine` dans une balise `h1`."],
        hints: ["Ouvre avec `<h1>`, écris le texte, puis ferme avec `</h1>`.", "La balise fermante a une barre : `</h1>`."],
        solution: "<h1>Chez Maman Albertine</h1>",
        win: "Regarde l’aperçu : ton texte est devenu un titre. Tu viens d’écrire ta première page web.",
        check: (p) => first(!p.one("h1") && "Il manque la balise <h1>.", !p.all("h1").some((h) => p.has("Chez Maman Albertine", h)) && "Le titre doit dire « Chez Maman Albertine »."),
      },
      {
        id: "html-1-2",
        title: "Dire où la trouver",
        text: ["Sous le titre, ajoute un paragraphe qui dit où est la boutique. Il doit contenir `Poto-Poto`.", "Mets `Poto-Poto` en valeur avec la balise `strong`."],
        starter: "<h1>Chez Maman Albertine</h1>\n",
        hints: ["Un paragraphe s’écrit `<p>…</p>`.", "Une balise peut en contenir une autre : `<p>Au marché de <strong>…</strong></p>`."],
        solution: "<h1>Chez Maman Albertine</h1>\n<p>Des fruits frais au marché de <strong>Poto-Poto</strong>, à Brazzaville.</p>",
        win: "Les balises s’emboîtent comme des marmites : la dernière ouverte est la première fermée.",
        check: (p) =>
          first(
            !p.one("h1") && "Garde le grand titre.",
            !p.one("p") && "Il manque un paragraphe <p>.",
            !p.all("p").some((x) => p.has("Poto-Poto", x)) && "Le paragraphe doit contenir Poto-Poto.",
            !p.all("p strong").some((x) => p.has("Poto-Poto", x)) && "Mets Poto-Poto entre <strong> et </strong>, dans le paragraphe."
          ),
      },
      {
        id: "html-1-3",
        title: "Ce qu’elle vend",
        text: ["Ajoute une liste à puces avec trois produits : `Mangues`, `Ananas` et `Safou`."],
        starter: "<h1>Chez Maman Albertine</h1>\n<p>Aujourd’hui sur l’étal :</p>\n",
        hints: ["La liste entière est dans `<ul>…</ul>`.", "Chaque produit a sa balise : `<li>Mangues</li>`."],
        solution: "<h1>Chez Maman Albertine</h1>\n<p>Aujourd’hui sur l’étal :</p>\n<ul>\n    <li>Mangues</li>\n    <li>Ananas</li>\n    <li>Safou</li>\n</ul>",
        win: "Une vraie liste, pas trois lignes avec des tirets : un lecteur d’écran annonce « liste de 3 éléments » à une personne aveugle.",
        check: (p) => {
          const li = p.all("ul > li");
          const miss = missing(p, ["Mangues", "Ananas", "Safou"], li);
          return first(!p.one("ul") && "Il manque la liste <ul>.", !li.length && "Mets chaque produit dans une balise <li>, à l’intérieur de <ul>.", miss && `Il manque ${miss} dans la liste.`, li.length < 3 && "Il faut un <li> par produit.");
        },
      },
      {
        id: "html-1-4",
        title: "Première page à réparer",
        text: ["Maman Albertine a demandé une page à une intelligence artificielle. La page s’affiche, mais elle est mal construite.", "Répare les balises. Les titres des deux parties doivent être des `h2`, et les quatre produits doivent rester dans leurs listes."],
        starter: "<h1>Chez Maman Albertine</h2>\n\n<h2>Fruits</h2>\n<ul>\n    <li>Mangues</li>\n    <li>Ananas\n</ul>\n\n<p>Légumes</p>\n<ul>\n    <li>Manioc</li>\n    <li>Saka-saka</li>\n</ul>",
        hints: ["Appuie sur « Vérifier ma page » : le message te donne la ligne de la première erreur.", "Une balise se ferme toujours avec le même nom : `<h1>` avec `</h1>`.", "`Légumes` est un titre de partie, comme `Fruits`."],
        solution: "<h1>Chez Maman Albertine</h1>\n\n<h2>Fruits</h2>\n<ul>\n    <li>Mangues</li>\n    <li>Ananas</li>\n</ul>\n\n<h2>Légumes</h2>\n<ul>\n    <li>Manioc</li>\n    <li>Saka-saka</li>\n</ul>",
        win: "Le navigateur affichait la page sans rien dire : il répare en silence. C’est pour ça qu’il faut savoir lire le code.",
        check: (p) => {
          const miss = missing(p, ["Mangues", "Ananas", "Manioc", "Saka-saka"], p.all("ul > li"));
          return first(
            !p.one("h1") && "Garde le grand titre <h1>.",
            miss && `${miss} doit rester dans une liste.`,
            p.all("ul").length !== 2 && "Il faut deux listes : les fruits et les légumes.",
            !p.all("h2").some((h) => p.has("Fruits", h)) && "Fruits est un titre de partie : <h2>.",
            !p.all("h2").some((h) => p.has("Légumes", h)) && "Légumes est aussi un titre de partie. Quelle balise utilise Fruits ?"
          );
        },
      },
    ],
  },
  {
    id: "html-2",
    emoji: "🔗",
    title: "Images et liens",
    intro: [
      "Certaines balises ont besoin d’informations en plus, les `attributs`. Ils s’écrivent dans la balise ouvrante, avec des guillemets : `<img src=\"mangue.png\" alt=\"Des mangues\">`. Une image n’a pas de balise fermante.",
      "`alt` décrit l’image avec des mots. Il s’affiche quand l’image ne charge pas, ce qui arrive souvent avec une petite connexion, et il est lu à voix haute aux personnes aveugles.",
    ],
    real: "Un lien est comme un panneau dans la rue : s’il montre le mauvais chemin, tout le monde se perd. Une page livrée par une intelligence artificielle a parfois de beaux panneaux… qui ne mènent nulle part.",
    commands: [
      ["<img src=\"mangue.png\" alt=\"…\">", "une image : le fichier, et sa description"],
      ["<a href=\"tel:+242060000000\">…</a>", "un lien qui appelle un numéro"],
      ["<a href=\"#prix\">…</a>", "un lien vers un endroit de la page"],
      ["<h2 id=\"prix\">…</h2>", "cet endroit s’appelle « prix »"],
    ],
    missions: [
      {
        id: "html-2-1",
        title: "Montrer les mangues",
        text: ["Ajoute l’image `mangue.png` sous le titre, avec une description de ce qu’on voit."],
        starter: "<h1>Chez Maman Albertine</h1>\n",
        hints: ["L’image s’écrit `<img src=\"…\" alt=\"…\">`, sans balise fermante.", "Dans `alt`, écris ce que tu dirais au téléphone à quelqu’un qui ne voit pas l’image."],
        solution: "<h1>Chez Maman Albertine</h1>\n<img src=\"mangue.png\" alt=\"Des mangues bien mûres sur un étal\">",
        win: "Même si l’image ne charge pas, le client sait ce qu’il y a à vendre.",
        check: (p) => first(!p.one("img") && "Il manque la balise <img>.", !p.one('img[src="mangue.png"]') && 'Le fichier s’appelle mangue.png : écris src="mangue.png".', badAlt(p)),
      },
      {
        id: "html-2-2",
        title: "Des descriptions vides de sens",
        text: ["L’intelligence artificielle a bien mis des `alt`… mais ils ne décrivent rien. Remplace-les par de vraies descriptions, une différente par image."],
        starter: "<h1>Nos fruits</h1>\n<img src=\"mangue.png\" alt=\"image\">\n<img src=\"ananas.png\" alt=\"image\">\n<img src=\"manioc.png\" alt=\"manioc.png\">",
        hints: ["« image » n’aide personne. Regarde l’aperçu : que vois-tu ?", "Par exemple `alt=\"Un ananas entier\"`."],
        solution: "<h1>Nos fruits</h1>\n<img src=\"mangue.png\" alt=\"Des mangues bien mûres\">\n<img src=\"ananas.png\" alt=\"Un ananas entier\">\n<img src=\"manioc.png\" alt=\"Des bâtons de manioc\">",
        win: "La case était remplie, donc tout avait l’air bon. Vérifier, c’est regarder si la réponse a du sens.",
        check: (p) => {
          const alts = p.all("img").map((i) => fold(i.attrs.alt ?? ""));
          return first(alts.length < 3 && "Garde les trois images.", badAlt(p), new Set(alts).size < alts.length && "Deux images ont la même description : elles montrent pourtant des choses différentes.");
        },
      },
      {
        id: "html-2-3",
        title: "Un numéro à toucher",
        text: ["Sur un téléphone, un client doit pouvoir appeler d’un seul geste. Transforme le numéro en lien : son adresse commence par `tel:`, suivie de `+242060000000`.", "Le client doit toujours voir le numéro écrit `06 000 00 00`."],
        starter: "<h1>Chez Maman Albertine</h1>\n<p>Commande au 06 000 00 00</p>",
        hints: ["Un lien s’écrit `<a href=\"adresse\">texte visible</a>`.", "Ici, l’adresse est `tel:+242060000000` et le texte visible `06 000 00 00`."],
        solution: "<h1>Chez Maman Albertine</h1>\n<p>Commande au <a href=\"tel:+242060000000\">06 000 00 00</a></p>",
        win: "Un geste, et le client est en ligne. Pour une boutique, ce petit lien vaut plus qu’une belle animation.",
        check: (p) => {
          const a = p.one("a");
          if (!a) return "Il manque un lien <a>.";
          return first(!a.attrs.href?.startsWith("tel:") && 'L’adresse du lien commence par tel: → href="tel:…".', digits(a.attrs.href ?? "") !== "060000000" && "L’adresse doit être tel:+242060000000.", digits(p.text(a)) !== "060000000" && "Le texte du lien doit montrer le numéro 06 000 00 00.");
        },
      },
      {
        id: "html-2-4",
        title: "Un menu",
        text: ["La page devient longue. Ajoute en haut un menu, dans une balise `nav`, avec deux liens : `Produits` qui descend à la partie Produits, et `Horaires` qui descend à la partie Horaires.", "Donne à chaque titre `h2` un `id`, pour que les liens sachent où aller."],
        starter: "<h1>Chez Maman Albertine</h1>\n\n<h2>Produits</h2>\n<p>Mangues, ananas, safou, manioc.</p>\n\n<h2>Horaires</h2>\n<p>Tous les jours de 7 h à 17 h.</p>",
        hints: ["Le titre devient `<h2 id=\"produits\">Produits</h2>`.", "Le lien qui y mène : `<a href=\"#produits\">Produits</a>`, avec un `#`."],
        solution: "<h1>Chez Maman Albertine</h1>\n<nav>\n    <a href=\"#produits\">Produits</a>\n    <a href=\"#horaires\">Horaires</a>\n</nav>\n\n<h2 id=\"produits\">Produits</h2>\n<p>Mangues, ananas, safou, manioc.</p>\n\n<h2 id=\"horaires\">Horaires</h2>\n<p>Tous les jours de 7 h à 17 h.</p>",
        win: "Le # dans le lien et l’id sur la page forment une paire, comme une clé et sa serrure.",
        check: (p) => {
          const links = p.all("nav a");
          const goes = (w: string) => {
            const a = links.find((x) => p.has(w, x));
            if (!a) return `Il manque le lien ${w} dans le menu.`;
            const to = p.elements.find((e) => e.attrs.id && `#${e.attrs.id}` === a.attrs.href);
            return badLink(p) ?? (!to || !p.has(w, to) ? `Le lien ${w} ne mène pas à la partie ${w}.` : null);
          };
          return first(!p.one("nav") && "Il manque le menu <nav>.", goes("Produits"), goes("Horaires"));
        },
      },
      {
        id: "html-2-5",
        title: "Les panneaux qui mentent",
        text: ["Voici la nouvelle version livrée par l’intelligence artificielle. Elle est jolie, mais trois liens sont faux.", "Le vrai numéro de la boutique est celui qui est affiché : `06 000 00 00`. Répare les trois liens sans en enlever."],
        starter: MENU("#horaire", "#", "+242051234567"),
        hints: ["Compare chaque `href` du menu avec les `id` plus bas, lettre par lettre.", "Un `#` tout seul ne mène nulle part.", "Compare le numéro visible et celui du `href`."],
        solution: MENU("#horaires", "#contact", "+242060000000"),
        win: "Le pire était invisible : le client aurait appelé un inconnu. Un lien se vérifie toujours en le touchant.",
        check: (p) => {
          const wrong = p.all("nav a").find((a) => !p.elements.some((e) => e.tag === "h2" && `#${e.attrs.id}` === a.attrs.href && fold(p.text(e)) === fold(p.text(a))));
          const tel = p.all("a").find((a) => a.attrs.href?.startsWith("tel:"));
          return first(
            p.all("nav a").length < 3 && "Garde les trois liens du menu.",
            badLink(p),
            wrong && `Le lien ${p.text(wrong)} ne mène pas à sa partie.`,
            (!tel || digits(tel.attrs.href) !== "060000000" || digits(p.text(tel)) !== "060000000") && "Le lien d’appel doit montrer et appeler le 06 000 00 00."
          );
        },
      },
    ],
  },
  {
    id: "html-3",
    emoji: "📋",
    title: "Ranger les informations",
    intro: [
      "Une page a un haut, un milieu et un bas : `<header>`, `<main>` et `<footer>`. À l’écran, rien ne change. Mais Google, les lecteurs d’écran et les autres développeurs savent tout de suite où est quoi.",
      "Pour des prix ou des comptes, on utilise un tableau : `<table>`. Chaque ligne est un `<tr>`, chaque case un `<td>`, et chaque titre de colonne un `<th>`. Pour recevoir une commande, on utilise un formulaire : `<form>`.",
    ],
    real: "Une intelligence artificielle écrit des phrases qui sonnent juste, mais elle peut mal compter. Sur un reçu, une erreur de 500 francs se paie. Refais toujours les calculs importants.",
    commands: [
      ["<header> <main> <footer>", "le haut, le contenu, le bas de la page"],
      ["<tr> <th>Produit</th> <th>Prix</th> </tr>", "une ligne de tableau, avec ses titres"],
      ["<tr> <td>Mangues</td> <td>200</td> </tr>", "une ligne de tableau, avec ses cases"],
      ["<label for=\"nom\">Ton nom</label>", "l’étiquette du champ dont l’id est « nom »"],
      ["<input id=\"nom\" type=\"text\">", "un champ à remplir (type=\"tel\" pour un numéro)"],
      ["<button>Commander</button>", "un bouton"],
    ],
    missions: [
      {
        id: "html-3-1",
        title: "Le haut, le milieu, le bas",
        text: ["Range la page en trois parties : le titre dans `header`, la liste dans `main`, et l’adresse dans `footer`."],
        starter: "<h1>Chez Maman Albertine</h1>\n\n<ul>\n    <li>Mangues</li>\n    <li>Ananas</li>\n</ul>\n\n<p>Marché de Poto-Poto, Brazzaville</p>",
        hints: ["Ouvre `<header>` avant le titre et ferme `</header>` juste après.", "Fais pareil avec `<main>` autour de la liste, puis `<footer>` autour de l’adresse."],
        solution: "<header>\n    <h1>Chez Maman Albertine</h1>\n</header>\n\n<main>\n    <ul>\n        <li>Mangues</li>\n        <li>Ananas</li>\n    </ul>\n</main>\n\n<footer>\n    <p>Marché de Poto-Poto, Brazzaville</p>\n</footer>",
        win: "L’aperçu n’a pas bougé, et pourtant la page est bien meilleure : elle a maintenant un plan.",
        check: (p) => first(!p.one("header h1") && "Le titre <h1> doit être dans <header>.", !p.one("main ul") && "La liste doit être dans <main>.", !p.all("footer").some((f) => p.has("Poto-Poto", f)) && "L’adresse doit être dans <footer>."),
      },
      {
        id: "html-3-2",
        title: "Le tableau des prix",
        text: ["Écris un tableau à deux colonnes, `Produit` et `Prix`, avec trois lignes : `Mangues` à `200`, `Ananas` à `700`, `Manioc` à `1000`.", "La première ligne contient les titres des colonnes."],
        starter: "<h1>Nos prix en FCFA</h1>\n<table>\n    <tr>\n        <th>Produit</th>\n        \n    </tr>\n    \n</table>",
        hints: ["Il manque le deuxième titre : `<th>Prix</th>`.", "Ensuite, une ligne par produit : `<tr><td>Mangues</td><td>200</td></tr>`."],
        solution: "<h1>Nos prix en FCFA</h1>\n<table>\n    <tr>\n        <th>Produit</th>\n        <th>Prix</th>\n    </tr>\n    <tr>\n        <td>Mangues</td>\n        <td>200</td>\n    </tr>\n    <tr>\n        <td>Ananas</td>\n        <td>700</td>\n    </tr>\n    <tr>\n        <td>Manioc</td>\n        <td>1000</td>\n    </tr>\n</table>",
        win: "Des lignes et des colonnes : c’est la même idée que les tables de SQL.",
        check: (p) => {
          const th = p.all("th").map((x) => fold(p.text(x)));
          const rows = p.all("tr").map((tr) => p.all("td", tr).map((td) => p.text(td)));
          const want: [string, number][] = [["Mangues", 200], ["Ananas", 700], ["Manioc", 1000]];
          const miss = want.find(([name, prix]) => !rows.some((r) => r.length === 2 && fold(r[0]) === fold(name) && digits(r[1]) === String(prix)));
          return first(!p.one("table") && "Il manque le tableau <table>.", (th[0] !== "produit" || th[1] !== "prix") && "Les titres des colonnes sont Produit puis Prix, chacun dans un <th>.", miss && `Il manque la ligne ${miss[0]} à ${miss[1]} : un <tr> avec deux <td>.`);
        },
      },
      {
        id: "html-3-3",
        title: "Le reçu qui compte mal",
        text: ["Junior a commandé, et l’intelligence artificielle a écrit son reçu. Tout a l’air sérieux. Pourtant, il y a deux erreurs de calcul.", "Refais les comptes. Les quantités et les prix à l’unité sont justes : corrige seulement ce qui a été calculé."],
        starter: RECU(2400, 5800),
        hints: ["Pour chaque ligne, multiplie la quantité par le prix.", "Une fois les lignes justes, additionne la dernière colonne et compare avec le total."],
        solution: RECU(2100, 5300),
        win: "Junior allait payer 500 FCFA de trop. Le reçu était bien présenté, et faux : une belle page n’est pas une preuve.",
        check: (p) => {
          const rows = p.all("tr").map((tr) => p.all("td", tr).map((td) => p.text(td))).filter((r) => r.length);
          const want: [string, number, number][] = [["Mangues", 6, 200], ["Ananas", 3, 700], ["Manioc", 2, 1000]];
          let sum = 0;
          for (const [name, q, prix] of want) {
            const r = rows.find((x) => fold(x[0]) === fold(name));
            if (!r || +digits(r[1] ?? "") !== q || +digits(r[2] ?? "") !== prix) return `La ligne ${name} doit garder sa quantité (${q}) et son prix (${prix}).`;
            if (+digits(r[3] ?? "") !== q * prix) return "Une des lignes est mal calculée : quantité fois prix.";
            sum += q * prix;
          }
          const total = p.one("strong");
          return +digits(total ? p.text(total) : "") === sum ? null : "Les lignes sont justes. Maintenant, le total : additionne la dernière colonne.";
        },
      },
      {
        id: "html-3-4",
        title: "Recevoir une commande",
        text: ["Ajoute un formulaire avec deux champs et un bouton `Commander` : le nom du client, et son téléphone avec `type=\"tel\"`.", "Chaque champ doit avoir son étiquette `label`, reliée par `for` et `id`."],
        starter: "<h1>Commander</h1>\n<form>\n    \n</form>",
        hints: ["Une étiquette et son champ vont par deux : `<label for=\"nom\">Ton nom</label>` puis `<input id=\"nom\" type=\"text\">`.", "Avec `type=\"tel\"`, le téléphone ouvre directement le clavier des chiffres.", "Le bouton : `<button>Commander</button>`."],
        solution: "<h1>Commander</h1>\n<form>\n    <label for=\"nom\">Ton nom</label>\n    <input id=\"nom\" type=\"text\">\n    <label for=\"telephone\">Ton téléphone</label>\n    <input id=\"telephone\" type=\"tel\">\n    <button>Commander</button>\n</form>",
        win: "Touche une étiquette dans l’aperçu : le curseur va dans le bon champ. C’est le lien entre for et id.",
        check: (p) => first(p.all("form input").length < 2 && "Il faut deux champs <input> dans le formulaire.", !p.one('form input[type="tel"]') && 'Le champ du téléphone a type="tel".', badLabel(p), !p.all("form button").some((b) => p.has("Commander", b)) && "Il manque le bouton Commander."),
      },
    ],
  },
  {
    id: "html-4",
    emoji: "🎨",
    title: "Les couleurs et le style",
    intro: [
      "HTML dit ce que sont les choses, `CSS` dit à quoi elles ressemblent. Le CSS s’écrit dans une balise `<style>` : on choisit un élément, puis on donne ses règles entre accolades. `h1 { color: green; }` met les titres en vert.",
      "Pour habiller seulement certains éléments, on leur donne une `classe` : `<p class=\"prix\">` dans la page, et `.prix { … }` dans le style, avec un point. Une couleur s’écrit avec son nom anglais (`green`) ou un code (`#1B5E20`).",
    ],
    real: "Une affiche écrite en jaune pâle sur fond blanc est jolie de près et illisible au soleil. Les téléphones se regardent dehors, souvent avec l’écran peu lumineux : le contraste n’est pas un détail.",
    commands: [
      ["h1 { color: green; }", "tous les h1 en vert"],
      [".prix { font-weight: bold; }", "tous les éléments class=\"prix\" en gras"],
      ["background: #FFF8E1;", "la couleur du fond"],
      ["padding: 16px;", "l’espace à l’intérieur, entre le bord et le texte"],
      ["border-radius: 8px;", "des coins arrondis"],
      ["font-family: sans-serif;", "une écriture simple, sans petits traits"],
    ],
    missions: [
      {
        id: "html-4-1",
        title: "Un titre vert",
        text: ["Dans la balise `style`, ajoute une règle pour que le grand titre `h1` soit vert. Choisis le vert que tu veux."],
        starter: `<style>\n    \n</style>\n\n${VITRINE_SEULE}`,
        hints: ["Une règle s’écrit `h1 { color: …; }`.", "Essaie `green`, ou `#1B5E20` pour un vert foncé."],
        solution: `<style>\n    h1 {\n        color: #1B5E20;\n    }\n</style>\n\n${VITRINE_SEULE}`,
        win: "Une seule règle, et tous les titres h1 de la page la suivent.",
        check: (p) => {
          const h = p.one("h1");
          const c = h && color(p.css(h, "color") ?? "");
          return first(!h && "Garde le titre <h1>.", !c && "Le titre n’a pas encore de couleur reconnue. Écris h1 { color: green; }", c && !(c[1] > c[0] && c[1] > c[2]) && "Cette couleur n’est pas un vert.", badContrast(p, "h1"));
        },
      },
      {
        id: "html-4-2",
        title: "Le fond de la page",
        text: ["Habille toute la page, c’est-à-dire `body` : une couleur de fond claire, au moins `16px` d’espace intérieur avec `padding`, et l’écriture `sans-serif`."],
        starter: DOC("Chez Maman Albertine", "        body {\n            \n        }", VITRINE),
        hints: ["Trois règles, une par ligne, chacune finit par un point-virgule.", "`background: #FFF8E1;` puis `padding: 24px;` puis `font-family: sans-serif;`"],
        solution: DOC("Chez Maman Albertine", "        body {\n            background: #FFF8E1;\n            padding: 24px;\n            font-family: sans-serif;\n        }", VITRINE),
        win: "La page respire. Remarque que les paragraphes ont changé d’écriture aussi : ils héritent de body.",
        check: (p) => {
          const b = p.one("body");
          if (!b) return "Garde la balise <body>.";
          const back = p.css(b, "background-color");
          return first(
            !back && "Donne un fond à body avec background.",
            !color(back ?? "") && "Je ne reconnais pas cette couleur de fond.",
            color(back ?? "")?.every((x) => x === 255) && "Le blanc est déjà la couleur par défaut : choisis-en une autre.",
            badContrast(p),
            padOf(p, b) < 16 && "Il faut au moins 16px de padding.",
            !/sans-serif/.test(p.css(b, "font-family") ?? "") && "L’écriture se règle avec font-family: sans-serif;"
          );
        },
      },
      {
        id: "html-4-3",
        title: "Les prix d’abord",
        text: ["Les clients cherchent les prix. Les paragraphes des prix ont déjà `class=\"prix\"` : écris une règle pour cette classe, avec `font-weight: bold` et une taille `font-size` d’au moins `20px`.", "Le paragraphe de présentation ne doit pas changer."],
        starter: DOC("Chez Maman Albertine", SANS, VITRINE),
        hints: ["Une classe se choisit avec un point : `.prix { … }`.", "Si tu écris `p { … }`, tous les paragraphes changent."],
        solution: DOC("Chez Maman Albertine", `${SANS}\n        .prix {\n            font-weight: bold;\n            font-size: 20px;\n        }`, VITRINE),
        win: "L’œil va droit au prix. Mettre en page, c’est choisir ce qu’on voit en premier.",
        check: (p) => {
          const bold = (e: El) => /^(bold|bolder|[6-9]00)$/.test(p.css(e, "font-weight") ?? "");
          const prix = p.all("p.prix");
          const other = p.all("p").filter((x) => !prix.includes(x));
          return first(
            prix.length < 2 && "Garde les deux prix avec leur classe.",
            !prix.every(bold) && "Les prix ne sont pas encore en gras : .prix { font-weight: bold; }",
            !prix.every((e) => (px(p.css(e, "font-size")) ?? 16) >= 20) && "Les prix doivent faire au moins 20px : font-size.",
            !other.length && "Garde le paragraphe de présentation.",
            other.some((e) => bold(e) || (px(p.css(e, "font-size")) ?? 16) >= 20) && "Le paragraphe de présentation a changé aussi. Utilise la classe .prix, pas p."
          );
        },
      },
      {
        id: "html-4-4",
        title: "Joli, mais illisible",
        text: ["L’intelligence artificielle a choisi des couleurs « douces et modernes ». Au soleil, sur un téléphone, on ne lit rien.", "Change les couleurs pour que chaque texte se lise : le contraste avec le fond doit être d’au moins 4,5. Garde un fond de couleur."],
        starter: DOC("Chez Maman Albertine", "        body {\n            background: #FFFDE7;\n            color: #C5CAE9;\n            font-family: sans-serif;\n        }\n        h1 {\n            color: #FFD54F;\n        }\n        .prix {\n            background: #A5D6A7;\n            color: white;\n            padding: 8px;\n        }", VITRINE),
        hints: ["Sur un fond clair, prends un texte très foncé, comme `#212121`.", "Il y a trois textes à vérifier : le titre, la présentation et les prix.", "Pour les prix : soit un fond vert foncé avec du blanc, soit un fond vert clair avec un texte foncé."],
        solution: DOC("Chez Maman Albertine", "        body {\n            background: #FFFDE7;\n            color: #212121;\n            font-family: sans-serif;\n        }\n        h1 {\n            color: #BF360C;\n        }\n        .prix {\n            background: #1B5E20;\n            color: white;\n            padding: 8px;\n        }", VITRINE),
        win: "Le contraste se mesure : ce n’est pas une question de goût. Les vrais sites suivent cette règle de 4,5.",
        check: (p) => {
          const b = p.one("body");
          if (!b) return "Garde la balise <body>.";
          return first((p.all(".prix").length < 2 || !p.one("h1")) && "Garde tous les textes de la page.", !p.css(b, "background-color") && "Garde un fond de couleur sur body.", badContrast(p));
        },
      },
      {
        id: "html-4-5",
        title: "Un bouton qui donne envie",
        text: ["Habille le bouton : un fond de couleur, un texte qui se lit dessus, des coins arrondis, au moins `12px` de `padding`, et aucune bordure (`border: none`)."],
        starter: DOC("Commander", `${SANS}\n        button {\n            \n        }`, BOUTON),
        hints: ["Cinq règles : `background`, `color`, `border-radius`, `padding`, `border`.", "Un fond foncé avec `color: white;` marche presque toujours."],
        solution: DOC("Commander", `${SANS}\n        button {\n            background: #014F86;\n            color: white;\n            border: none;\n            border-radius: 8px;\n            padding: 12px 20px;\n        }`, BOUTON),
        win: "Gros, net, facile à toucher avec le pouce. Un bouton trop petit fait perdre des clients.",
        check: (p) => {
          const b = p.one("button");
          if (!b) return "Garde le bouton.";
          return first(
            !p.css(b, "background-color") && "Donne un fond de couleur au bouton.",
            !p.css(b, "color") && "Donne une couleur au texte du bouton.",
            badContrast(p, "button"),
            !px(p.css(b, "border-radius")?.split(" ")[0] ?? null) && "Arrondis les coins avec border-radius.",
            padOf(p, b) < 12 && "Il faut au moins 12px de padding.",
            !/^(none|0)/.test(p.css(b, "border") ?? "") && "Enlève la bordure : border: none;"
          );
        },
      },
    ],
  },
  {
    id: "html-5",
    emoji: "📱",
    title: "Du téléphone à l’ordinateur",
    intro: [
      "Au Congo, beaucoup de gens ouvrent un site sur un téléphone. Une page doit donc d’abord marcher sur un petit écran, sans qu’on ait à la faire glisser de gauche à droite.",
      "Pour mettre des éléments côte à côte, on donne `display: flex` à la boîte qui les contient. Pour changer le style sur petit écran seulement, on écrit une règle `@media` : elle s’applique quand l’écran est assez étroit.",
    ],
    real: "Une page se montre souvent sur un grand écran, et tout semble parfait. Réduis la fenêtre : c’est là que les problèmes sortent. Au-dessus de l’aperçu, touche « Téléphone » et « Ordinateur » pour comparer.",
    commands: [
      ["display: flex;", "mettre côte à côte ce qu’il y a dans la boîte"],
      ["gap: 16px;", "l’espace entre ces éléments"],
      ["max-width: 600px;", "jamais plus large que 600 pixels"],
      ["margin: 0 auto;", "centrer la boîte dans la page"],
      ["@media (max-width: 600px) { … }", "seulement sur les écrans de 600 pixels ou moins"],
      ["flex-direction: column;", "les éléments l’un sous l’autre"],
    ],
    missions: [
      {
        id: "html-5-1",
        title: "Côte à côte",
        wide: true,
        text: ["Les trois produits sont l’un sous l’autre. Mets-les côte à côte avec `display: flex` sur la boîte `.produits`, avec un espace `gap` d’au moins `12px` entre eux."],
        starter: DOC("Nos produits", `${SANS}\n        .produits {\n            \n        }${IMG}`, PRODUITS),
        hints: ["La règle se met sur la boîte, pas sur les produits.", "`display: flex;` puis `gap: 16px;`"],
        solution: DOC("Nos produits", `${SANS}\n        .produits {\n            display: flex;\n            gap: 16px;\n        }${IMG}`, PRODUITS),
        win: "Une seule propriété range toute la ligne. La plupart des sites que tu visites utilisent flex.",
        check: (p) => {
          const b = p.one(".produits");
          if (!b || p.all("article", b).length < 3) return "Garde les trois produits dans la boîte .produits.";
          return first(p.css(b, "display") !== "flex" && "Ajoute display: flex; à .produits.", (px(p.css(b, "gap")) ?? 0) < 12 && "Ajoute un espace d’au moins 12px avec gap.");
        },
      },
      {
        id: "html-5-2",
        title: "Une colonne au milieu",
        wide: true,
        text: ["Sur un ordinateur, les lignes sont si longues qu’on s’y perd. Limite `main` à `600px` de large au plus avec `max-width`, et centre-le avec `margin: 0 auto`."],
        starter: DOC("Notre histoire", `${SANS}\n        main {\n            \n        }`, HISTOIRE),
        hints: ["`max-width` veut dire « au plus » : sur un téléphone, la colonne reste plus étroite.", "Avec `margin: 0 auto;`, l’espace qui reste est partagé à gauche et à droite."],
        solution: DOC("Notre histoire", `${SANS}\n        main {\n            max-width: 600px;\n            margin: 0 auto;\n        }`, HISTOIRE),
        win: "Avec width, la page aurait débordé sur un téléphone. Avec max-width, elle s’adapte.",
        check: (p) => {
          const m = p.one("main");
          if (!m) return "Garde la balise <main>.";
          const w = px(p.css(m, "max-width"));
          return first(
            px(p.css(m, "width")) !== null && "width fixe la largeur, même sur un téléphone. Utilise max-width.",
            w === null && "Limite la largeur de main avec max-width: 600px;",
            w !== null && (w > 600 || w < 300) && "La largeur au plus doit être entre 300 et 600px.",
            !/auto/.test(p.css(m, "margin-left") ?? "") && "Centre main avec margin: 0 auto;"
          );
        },
      },
      {
        id: "html-5-3",
        title: "La page qui déborde",
        text: ["Sur un grand écran, la page de l’intelligence artificielle était parfaite. Sur le téléphone des clients, elle dépasse de l’écran.", "Trouve les deux largeurs fixes et remplace-les, pour que rien ne dépasse sur un téléphone. Sur ordinateur, `main` doit rester à `900px` au plus."],
        starter: DOC("Chez Maman Albertine", `${SANS}\n        main {\n            width: 900px;\n            margin: 0 auto;\n        }\n        img {\n            width: 700px;\n        }`, LARGE),
        hints: ["Pour `main`, remplace `width` par `max-width`.", "Pour une image, `max-width: 100%` veut dire : jamais plus large que la boîte où elle est."],
        solution: DOC("Chez Maman Albertine", `${SANS}\n        main {\n            max-width: 900px;\n            margin: 0 auto;\n        }${IMG}`, LARGE),
        win: "Une page livrée se vérifie sur un téléphone, toujours. C’est le premier réflexe à prendre.",
        check: (p) => {
          const m = p.one("main");
          const img = p.one("img");
          if (!m || !img) return "Garde main et l’image.";
          return first(tooWide(p), (px(p.css(m, "max-width")) ?? Infinity) > 900 && "Sur ordinateur, main doit rester à 900px au plus : max-width.", !isMax(p.css(img, "max-width", PHONE)) && !p.css(img, "width", PHONE)?.endsWith("%") && "Limite aussi l’image : max-width: 100%;");
        },
      },
      {
        id: "html-5-4",
        title: "Deux écrans, deux rangements",
        text: ["Côte à côte, c’est bien sur un ordinateur. Sur un téléphone, les produits sont écrasés.", "Ajoute une règle `@media (max-width: 600px)` qui met les produits l’un sous l’autre avec `flex-direction: column`. Sur ordinateur, ils doivent rester côte à côte."],
        starter: DOC("Nos produits", `${SANS}\n        .produits {\n            display: flex;\n            gap: 16px;\n        }${IMG}`, PRODUITS),
        hints: ["Une règle `@media` contient d’autres règles : il y a donc des accolades dans des accolades.", "`@media (max-width: 600px) { .produits { flex-direction: column; } }`", "Écris-la après la règle `.produits`."],
        solution: DOC("Nos produits", `${SANS}\n        .produits {\n            display: flex;\n            gap: 16px;\n        }${IMG}\n        @media (max-width: 600px) {\n            .produits {\n                flex-direction: column;\n            }\n        }`, PRODUITS),
        win: "Une seule page, deux rangements. On appelle ça un site « adaptatif ».",
        check: (p) => {
          const b = p.one(".produits");
          if (!b || p.all("article", b).length < 3) return "Garde les trois produits dans .produits.";
          const column = (w: number) => p.css(b, "display", w) === "block" || /column/.test(p.css(b, "flex-direction", w) ?? "");
          return first(p.css(b, "display") !== "flex" && "Sur ordinateur, garde display: flex;", column(DESKTOP) && "Sur ordinateur, les produits doivent rester côte à côte : mets la colonne seulement dans @media.", !column(PHONE) && "Sur un téléphone, les produits sont encore côte à côte. Ajoute la règle @media (max-width: 600px).");
        },
      },
    ],
  },
  {
    id: "html-6",
    emoji: "🔍",
    title: "Vérifier et livrer",
    intro: [
      "Tu sais lire une page : tu peux maintenant travailler avec une intelligence artificielle sans te faire avoir. Tout commence par la demande. « Fais un site pour ma mère » donne n’importe quoi. « Une page pour une vendeuse de fruits : titre, trois produits avec leurs prix, numéro à toucher, lisible sur téléphone » donne une bonne base.",
      "Ensuite, on vérifie toujours quatre choses : les `faits` (prix, horaires, numéros), les `liens`, le `téléphone` (taille et lecture), et les `secrets`. Tout ce qui est dans la page est visible par tout le monde, même les commentaires : sur un ordinateur, il suffit d’afficher le code source.",
    ],
    real: "Un livreur te tend un colis : tu l’ouvres avant de signer. Une page écrite par une intelligence artificielle, c’est pareil. C’est toi qui la mets en ligne, donc c’est toi qui en réponds.",
    commands: [
      ["<!-- … -->", "un commentaire : invisible à l’écran, lisible dans le code"],
      ["<html lang=\"fr\">", "la page est en français"],
      ["<title>…</title>", "le nom de l’onglet, et le titre dans Google"],
    ],
    missions: [
      {
        id: "html-6-1",
        title: "Le secret oublié",
        text: ["Cette page est prête à partir en ligne. Avant, lis tout le code, même ce qui ne s’affiche pas : deux informations ne doivent jamais être publiées.", "Enlève-les, et garde tout ce que le client voit."],
        starter: SECRET("    <!-- Gestion de la boutique : mot de passe mangue2026 -->\n", "    <p style=\"display: none\">Code du compte Mobile Money : 4821</p>\n"),
        hints: ["Cherche ce qui est dans le code mais pas dans l’aperçu.", "Il y en a un dans un commentaire, et un dans un paragraphe caché avec `display: none`.", "Cacher ne suffit pas : il faut effacer."],
        solution: SECRET("", ""),
        win: "Invisible ne veut pas dire secret. Un mot de passe oublié dans une page, c’est la porte de la boutique laissée ouverte la nuit.",
        check: (p) =>
          first(
            /mangue2026/i.test(p.source) && "Le mot de passe de la boutique est encore dans le code.",
            /4821/.test(p.source) && "Le code Mobile Money est encore dans la page, même s’il ne s’affiche pas.",
            (!p.one("h1") || !p.has("fruits frais") || !p.one("a")) && "Garde tout ce que le client voit : le titre, la présentation et le numéro."
          ),
      },
      {
        id: "html-6-2",
        title: "Un formulaire trop curieux",
        text: ["L’intelligence artificielle a fait un formulaire de commande « complet ». Trop complet : une boutique ne doit jamais demander un code secret.", "Enlève ce qui ne devrait pas être demandé, et donne une étiquette aux champs qui n’en ont pas. Le client doit pouvoir donner son nom, son téléphone et son quartier."],
        starter: "<h1>Commander</h1>\n<form>\n    <label for=\"nom\">Ton nom</label>\n    <input id=\"nom\" type=\"text\">\n\n    <input id=\"telephone\" type=\"tel\" placeholder=\"06…\">\n\n    <label for=\"code\">Ton code secret Mobile Money</label>\n    <input id=\"code\" type=\"text\">\n\n    <label for=\"cartier\">Ton quartier</label>\n    <input id=\"quartier\" type=\"text\">\n\n    <button>Commander</button>\n</form>",
        hints: ["Pour livrer des mangues, de quoi a-t-on vraiment besoin ?", "Enlève le code secret : l’étiquette et le champ.", "Regarde bien `for` et `id` : pour le quartier, ils ne sont pas écrits pareil."],
        solution: "<h1>Commander</h1>\n<form>\n    <label for=\"nom\">Ton nom</label>\n    <input id=\"nom\" type=\"text\">\n\n    <label for=\"telephone\">Ton téléphone</label>\n    <input id=\"telephone\" type=\"tel\" placeholder=\"06…\">\n\n    <label for=\"quartier\">Ton quartier</label>\n    <input id=\"quartier\" type=\"text\">\n\n    <button>Commander</button>\n</form>",
        win: "Ne donne jamais ton code secret à une boutique ou à quelqu’un qui t’appelle. Si une page de commande le demande, méfie-toi : c’est souvent une arnaque.",
        check: (p) => {
          const labels = p.all("label");
          const want: [string, string][] = [["nom", "son nom"], ["telephone", "son téléphone"], ["quartier", "son quartier"]];
          const miss = want.find(([w]) => !labels.some((l) => p.has(w, l)));
          return first(
            (p.has("secret") || p.has("mobile money") || p.one("#code")) && "Le formulaire demande encore le code secret.",
            p.all("form input").length < 3 && "Garde les champs nom, téléphone et quartier.",
            badLabel(p),
            miss && `Le client doit pouvoir donner ${miss[1]}.`,
            !p.one("form button") && "Garde le bouton."
          );
        },
      },
      {
        id: "html-6-3",
        title: "Les fausses promesses",
        text: ["Une intelligence artificielle invente parfois, avec beaucoup d’assurance. Voici ce que Maman Albertine a vraiment dit : « J’ouvre de 7 h à 17 h. Les mangues sont à 200, les ananas à 700. La livraison coûte 500 francs, seulement dans Brazzaville. »", "Corrige la page pour qu’elle dise la vérité, et enlève ce qu’elle n’a jamais dit."],
        starter: "<h1>Chez Maman Albertine</h1>\n<p>Élue meilleure boutique du Congo en 2025 !</p>\n<ul>\n    <li>Mangues : 200 FCFA</li>\n    <li>Ananas : 500 FCFA</li>\n</ul>\n<p>Ouvert de 7 h à 19 h.</p>\n<p>Livraison gratuite dans tout le pays.</p>",
        hints: ["Prends chaque phrase de la page et cherche-la dans ce qu’a dit Maman Albertine.", "Il y a quatre choses à changer : le prix de l’ananas, l’heure de fermeture, la livraison, et une phrase à supprimer."],
        solution: "<h1>Chez Maman Albertine</h1>\n<ul>\n    <li>Mangues : 200 FCFA</li>\n    <li>Ananas : 700 FCFA</li>\n</ul>\n<p>Ouvert de 7 h à 17 h.</p>\n<p>Livraison à 500 FCFA, dans Brazzaville.</p>",
        win: "Le HTML était parfait, c’est le contenu qui était faux. Aucun programme ne peut vérifier ça à ta place : il faut quelqu’un qui connaît la vérité.",
        check: (p) => {
          const price = (w: string) => {
            const li = p.all("li").find((x) => p.has(w, x));
            return digits(li ? p.text(li) : "");
          };
          const livraison = p.all("p, li").find((x) => p.has("livraison", x));
          return first(
            (p.has("meilleure") || p.has("2025")) && "Maman Albertine n’a jamais parlé d’un prix gagné : enlève cette phrase.",
            price("Mangues") !== "200" && "Les mangues sont à 200 FCFA.",
            price("Ananas") !== "700" && "Vérifie le prix de l’ananas.",
            !/7 ?h\D+17 ?h/.test(fold(p.text())) && "Vérifie les horaires : de 7 h à 17 h.",
            !livraison && "Garde une phrase sur la livraison.",
            (p.has("gratuit") || !/\b500\b/.test(livraison ? p.text(livraison) : "")) && "La livraison n’est pas gratuite : elle coûte 500.",
            (p.has("pays") || !p.has("Brazzaville", livraison)) && "Elle livre seulement dans Brazzaville."
          );
        },
      },
      {
        id: "html-6-4",
        title: "Le grand contrôle",
        text: ["Dernière page avant la mise en ligne. Cinq choses ne vont pas : la langue, le nom de l’onglet, une image sans vraie description, un texte illisible et une largeur fixe.", "Trouve et corrige les cinq."],
        starter: CONTROLE("en", "Document", "width", "#A5D6A7", "photo"),
        hints: ["La langue est dans `<html lang=\"…\">` : pour le français, c’est `fr`.", "« Document » est le nom donné quand on oublie d’en choisir un.", "Pour le reste, « Vérifier ma page » te dit ce qui bloque, une chose à la fois."],
        solution: CONTROLE("fr", "Chez Maman Albertine, fruits à Brazzaville", "max-width", "#1B5E20", "Un ananas entier"),
        win: "Cinq petits défauts, faciles à rater au premier coup d’œil. Tu as maintenant le regard d’un professionnel.",
        check: (p) => {
          const title = p.one("title");
          return first(
            !/^fr/.test(p.one("html")?.attrs.lang ?? "") && 'La page est en français : <html lang="fr">.',
            (!title || p.text(title).length < 6 || fold(p.text(title)) === "document") && "Donne un vrai nom à l’onglet, dans <title>.",
            (!p.one("h1") || !p.one("img") || !p.one(".adresse") || !p.one("a")) && "Garde tout le contenu de la page.",
            badAlt(p),
            badContrast(p),
            tooWide(p),
            badLink(p)
          );
        },
      },
      {
        id: "html-6-5",
        title: "Ta page à toi",
        text: ["À toi de jouer : fais la page d’un commerce que tu connais, d’une association, ou la tienne. Change tout ce que tu veux.", "Il faut au moins : un `title`, un `h1`, deux parties avec leur `h2`, une liste ou un tableau, une image décrite, un lien qui marche, et un peu de couleur. La page doit se lire facilement et tenir sur un téléphone.", "Images disponibles : `mangue.png`, `ananas.png`, `manioc.png`, `poisson.png`, `pagne.png`, `fleuve.png`."],
        starter: DOC("", SANS, "    "),
        hints: ["Commence par le contenu, sans style : titre, parties, liste, image, lien.", "Ajoute les couleurs ensuite, et regarde l’aperçu « Téléphone ».", "Relis tes missions d’avant : tu as déjà écrit chaque morceau."],
        solution: DOC(
          "Pagnes de Merveille, Bacongo",
          `        body {\n            font-family: sans-serif;\n            background: #FFF3E0;\n            color: #3E2723;\n            padding: 16px;\n        }\n        main {\n            max-width: 600px;\n            margin: 0 auto;\n        }\n        h1 {\n            color: #A52A00;\n        }${IMG}`,
          "    <main>\n        <h1>Les pagnes de Merveille</h1>\n        <img src=\"pagne.png\" alt=\"Un pagne à motifs colorés\">\n\n        <h2>Mes modèles</h2>\n        <ul>\n            <li>Chemise : 8000 FCFA</li>\n            <li>Robe : 15000 FCFA</li>\n        </ul>\n\n        <h2>Me trouver</h2>\n        <p>Marché de Bacongo. Appelle le <a href=\"tel:+242060000000\">06 000 00 00</a></p>\n    </main>"
        ),
        win: "Ta page existe, et tu peux expliquer chaque ligne. Une intelligence artificielle peut t’aider à aller plus vite ; maintenant, c’est toi qui décides.",
        check: (p) => {
          const title = p.one("title");
          const body = p.one("body");
          const h1 = p.all("h1").filter((h) => p.text(h));
          return first(
            !/^fr/.test(p.one("html")?.attrs.lang ?? "") && 'Garde <html lang="fr">.',
            !body && "Garde la balise <body>.",
            (!title || p.text(title).length < 4) && "Donne un nom à ta page, dans <title>.",
            h1.length !== 1 && "Il faut un grand titre <h1>, et un seul.",
            p.all("h2").filter((h) => p.text(h)).length < 2 && "Il faut au moins deux parties, chacune avec son titre <h2>.",
            p.all("li, td").length < 2 && "Ajoute une liste ou un tableau, avec au moins deux éléments.",
            !p.one("img") && "Ajoute une image.",
            badAlt(p),
            !p.one("a") && "Ajoute un lien, par exemple pour appeler.",
            badLink(p),
            badLabel(p),
            !(body && p.css(body, "background-color")) && !(h1[0] && p.css(h1[0], "color")) && "Ajoute un peu de couleur dans <style>.",
            badContrast(p),
            tooWide(p),
            p.all("img").some((i) => !isMax(p.css(i, "max-width", PHONE)) && !p.css(i, "width", PHONE)) && "Limite la taille de l’image : img { max-width: 100%; }"
          );
        },
      },
    ],
  },
];

export const HTML_MISSIONS: HtmlMission[] = HTML_CHAPTERS.flatMap((c) => c.missions);
export const findHtmlMission = (id: string) => HTML_MISSIONS.find((m) => m.id === id);

export type Verdict = { ok: boolean; message: string; problem: Problem | null };

/** Lit la page de l'élève et dit si la mission est réussie. */
export function judgeHtml(m: HtmlMission, code: string): Verdict {
  if (!code.trim()) return { ok: false, message: "Écris ta page, puis vérifie-la.", problem: null };
  if (code.length > MAX_HTML) return { ok: false, message: "Ta page est trop longue pour cette mission : enlève ce qui ne sert pas.", problem: null };
  const page = new Page(code);
  if (page.problem) return { ok: false, message: page.problem.message, problem: page.problem };
  const message = m.check(page);
  return message ? { ok: false, message, problem: null } : { ok: true, message: m.win, problem: null };
}
