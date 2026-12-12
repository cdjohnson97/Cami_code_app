/**
 * The coding challenges of « L'histoire de Kya ». The reader writes real code — the course's
 * pseudocode or Python — and it runs in the course's own interpreter (`algoEngine`), with a few
 * hidden helpers (the prelude) that print markers (« @monter », « @Bip|sauter »). Each challenge
 * then looks at what happened and picks Kya's reaction: one explanation per mistake, case by case.
 * Pure (no DOM): testable in Node.
 */

import { runPseudo, runPython } from "./algoEngine";
import type { MascotMood } from "./types";
import type { Act, Step } from "./storyScripts";

export type Say = { text: string; mood: MascotMood };
/** One row of a test table (« Exaucé · 110 cm → attend ✓ »). */
export type Check = { label: string; detail: string; ok: boolean };
export type ChatMsg = { from: "you" | "bot"; text: string };
/** One thing a robot does on stage. */
export type BotEvent = { who: string; act?: Act; say?: string };
/** What robots do at the same moment: the same gesture, each robot at most once. */
export type Beat = BotEvent[];

export type Verdict = {
  ok: boolean;
  /** What Kya says once the program has been played. */
  say: Say[];
  /** Line of the reader's code the problem is on (1-based). */
  line?: number;
  /** Kya acts the program out first. */
  steps?: Step[];
  /** The robots act the program out first. */
  beats?: Beat[];
  checks?: Check[];
  chat?: ChatMsg[];
  /** Pique-nique: what went into the bag, in order. */
  bag?: string[];
  /** Grand O: steps measured on the reader's code, and the complexity they show. */
  measures?: { n: number; etapes: number }[];
  classe?: string;
};

export type Challenge = {
  id: string;
  emoji: string;
  title: string;
  /** The task, shown above the editor. */
  goal: string;
  lang: "pseudo" | "python";
  file: string;
  starter: string;
  hint: string;
  solution: string;
  /** What Kya says when the challenge is opened. */
  intro: Say[];
  visual?: "rows" | "rocket" | "stairs" | "bag" | "chat";
  /** Robots of the « classes » scene play it (not Kya). */
  crew?: boolean;
  /** Only one robot may move, or the whole team at once (label on the challenge). */
  scope?: "un" | "tous";
  judge: (code: string) => Verdict;
  /** Free chat with the reader's own function (the chatbot). */
  ask?: (code: string, message: string) => { text: string } | { error: string };
};

// ---- Running the reader's code ------------------------------------------------------------------

export const NL = "\n";
const LOOPING = "Le programme met trop de temps";
export type Run = { ok: boolean; out: string[]; error: string | null; line?: number };

/** Runs `prelude` + the reader's code + `after`; error lines are given in the reader's code. */
export function exec(lang: "pseudo" | "python", code: string, prelude = "", after = ""): Run {
  const pre = prelude ? prelude + NL : "";
  const offset = pre ? pre.split(NL).length - 1 : 0;
  const own = code.split(NL).length;
  const run = lang === "python" ? runPython : runPseudo;
  const res = run(pre + code + (after ? NL + after : ""), { maxSteps: 30_000 });
  const raw = res.error?.line;
  const line = raw != null && raw > offset && raw <= offset + own ? raw - offset : undefined;
  return { ok: res.success, out: res.output ?? [], error: res.error?.message ?? null, line };
}

/** Kya's words for an interpreter error (the engine's French message, made a bit friendlier). */
export function engineSay(r: Run): Say {
  const msg = r.error ?? "";
  if (msg.startsWith(LOOPING)) return { text: "Je tourne en rond, je n'en sors jamais ! 😵 Ta boucle ne s'arrête pas : sa condition reste toujours vraie.", mood: "crossed" };
  if (msg.startsWith("Erreur interne") || msg.startsWith("Erreur :")) return { text: "Hmm, quelque chose cloche dans ce code… Relis-le ligne par ligne ?", mood: "think" };
  let text = msg;
  if (/près de "INDENT"/.test(msg)) text = "Il y a un décalage en trop au début de la ligne.";
  else if (/près de "NEWLINE"/.test(msg)) text = "La ligne s'arrête trop tôt : il manque une parenthèse ou un guillemet ?";
  else {
    const v = /La variable "([^"]+)" n'existe pas/.exec(msg);
    if (v) text = `« ${v[1]} » ? Cette variable n'existe pas (encore). Une faute de frappe ? Ou des guillemets oubliés autour d'un texte ?`;
  }
  return { text: r.line ? `Ligne ${r.line} : ${text}` : text, mood: "think" };
}
export const broken = (r: Run, say?: Say): Verdict => ({ ok: false, say: [say ?? engineSay(r)], line: r.line });

const pseudoFns = (names: string[]) => names.map((n) => `FONCTION ${n}()${NL}    AFFICHER("@${n}")${NL}FINFONCTION`).join(NL);
const marks = (out: string[], m: string) => out.filter((l) => l === `@${m}`).length;
const said = (out: string[]) => out.filter((l) => !l.startsWith("@"));
/** Values printed by the test harness: `AFFICHER("@t", x)` / `print("@t|" + …)`. */
export const testValues = (out: string[], sep: " " | "|") => out.filter((l) => l.startsWith("@t" + sep)).map((l) => l.slice(3));

// ---- 1. Le grand huit (variables + SI … ET …) ---------------------------------------------------

const RIDERS = [
  { nom: "Exaucé", taille: 110, age: 9, rides: false, why: "Exaucé ne mesure que 110 cm ! Le grand huit, c'est 120 cm minimum : il ne doit pas monter. 😱" },
  { nom: "Grâce", taille: 135, age: 10, rides: true, why: "Grâce mesure 135 cm et a 10 ans : elle coche toutes les cases… et elle reste en bas ? 😢" },
  { nom: "Junior", taille: 120, age: 8, rides: true, why: "Junior mesure pile 120 cm et a pile 8 ans : il a le droit de monter ! Regarde bien : > ou >= ?" },
  { nom: "Merveille", taille: 140, age: 6, rides: false, why: "Merveille est grande, mais elle n'a que 6 ans : il faut aussi avoir 8 ans. Ajoute une deuxième condition avec ET !" },
];

export const GRAND8: Challenge = {
  id: "grand8",
  emoji: "🎢",
  title: "Le grand huit",
  goal: "On monte si on mesure au moins 120 cm ET qu'on a au moins 8 ans. Corrige la condition pour mes quatre amis.",
  lang: "pseudo",
  file: "grand8.algo",
  starter: `SI taille > 120 ALORS${NL}    monter()${NL}SINON${NL}    attendre()${NL}FINSI`,
  hint: "Deux conditions à la fois : taille >= 120 ET age >= 8. Et « au moins 120 », c'est >= : 120 compris !",
  solution: `SI taille >= 120 ET age >= 8 ALORS${NL}    monter()${NL}SINON${NL}    attendre()${NL}FINSI`,
  intro: [
    { text: "Fête du 15 août à Brazzaville : mes amis veulent tous faire le grand huit ! 🎢", mood: "celebrate" },
    { text: "taille et age sont des variables : leur valeur change pour chaque ami. Ton programme décide qui monte.", mood: "idea" },
  ],
  visual: "rows",
  judge(code) {
    if (/^\s*(taille|age)\s*=/im.test(code))
      return { ok: false, say: [{ text: "Ne range pas de valeur dans taille ou age : elles changent pour chaque ami, c'est la file d'attente qui les remplit !", mood: "think" }] };
    const rows: { r: (typeof RIDERS)[number]; got: boolean }[] = [];
    for (const r of RIDERS) {
      const run = exec("pseudo", code, `${pseudoFns(["monter", "attendre"])}${NL}taille = ${r.taille}${NL}age = ${r.age}`);
      if (!run.ok) return broken(run);
      const up = marks(run.out, "monter");
      const wait = marks(run.out, "attendre");
      if (up + wait === 0) return { ok: false, say: [{ text: `Pour ${r.nom}, ton programme n'a rien décidé : il faut appeler monter() ou attendre() !`, mood: "curious" }] };
      if (up + wait > 1) return { ok: false, say: [{ text: `${r.nom} monte ET attend ? Il faut choisir : SI … ALORS … SINON … FINSI.`, mood: "curious" }] };
      rows.push({ r, got: up === 1 });
    }
    const checks = rows.map(({ r, got }) => ({ label: `${r.nom} · ${r.taille} cm · ${r.age} ans`, detail: got ? "🎢 monte" : "⏳ attend", ok: got === r.rides }));
    const bad = rows.filter((x) => x.got !== x.r.rides);
    if (!bad.length)
      return {
        ok: true,
        checks,
        say: [
          { text: "Tout le monde est en sécurité, et personne n'est privé de grand huit ! 🎢", mood: "celebrate" },
          { text: "Les valeurs changent pour chaque ami, et ta condition s'adapte : c'est ça, des variables !", mood: "idea" },
        ],
      };
    // safety first: someone who shouldn't ride, then someone left out
    const first = bad.find((x) => !x.r.rides) ?? bad[0];
    return { ok: false, checks, say: [{ text: first.r.why, mood: first.r.rides ? "think" : "crossed" }] };
  },
};

// ---- 2. La fusée (boucle POUR, compter à l'envers) -----------------------------------------------

export const FUSEE: Challenge = {
  id: "fusee",
  emoji: "🚀",
  title: "La fusée",
  goal: "Affiche 5, 4, 3, 2, 1, puis appelle decoller() une seule fois, après la boucle.",
  lang: "pseudo",
  file: "fusee.algo",
  starter: `POUR i DE 1 A 5${NL}    AFFICHER(i)${NL}FINPOUR${NL}decoller()`,
  hint: "Quand i vaut 1, 2, 3, 4, 5… 6 - i vaut 5, 4, 3, 2, 1 !",
  solution: `POUR i DE 1 A 5${NL}    AFFICHER(6 - i)${NL}FINPOUR${NL}decoller()`,
  intro: [
    { text: "Un jour, je partirai dans l'espace ! 🚀 Mais une fusée, ça compte à rebours.", mood: "celebrate" },
    { text: "Ce programme compte… mais dans le mauvais sens. À toi de le réparer !", mood: "wink" },
  ],
  visual: "rocket",
  judge(code) {
    if (/\bPAS\b/.test(code))
      return { ok: false, say: [{ text: "PAS n'est pas dans mon cours (et il me fait sauter des nombres !). Essaie plutôt AFFICHER(6 - i) dans POUR i DE 1 A 5.", mood: "think" }] };
    const r = exec("pseudo", code, pseudoFns(["decoller"]));
    if (!r.ok) return broken(r);
    const steps: Step[] = r.out.slice(0, 12).map((l) => (l === "@decoller" ? { kind: "act", act: "sauter" } : { kind: "say", text: l }));
    const nums = said(r.out);
    const launches = marks(r.out, "decoller");
    const v = (ok: boolean, text: string, mood: MascotMood): Verdict => ({ ok, steps, say: [{ text, mood }] });
    if (!nums.length) return v(false, "Je ne vois aucun nombre… Mets AFFICHER(...) dans ta boucle !", "curious");
    if (nums.join() === "1,2,3,4,5") return v(false, "1, 2, 3, 4, 5… c'est compter à l'endroit ! Une fusée compte à rebours : 5, 4, 3, 2, 1. Astuce : AFFICHER(6 - i).", "think");
    if (nums.join() !== "5,4,3,2,1")
      return v(false, nums.length !== 5 ? `J'ai compté ${nums.slice(0, 8).join(", ")}${nums.length > 8 ? "…" : ""}. Il faut exactement 5, 4, 3, 2, 1 !` : "Presque ! L'ordre doit être 5, 4, 3, 2, 1.", "think");
    if (launches === 0) return v(false, "5, 4, 3, 2, 1… et rien ! 😅 Appelle decoller() après la boucle.", "crossed");
    if (launches > 1) return v(false, `La fusée a décollé ${launches} fois ?! decoller() doit être APRÈS FINPOUR, pas dedans.`, "crossed");
    if (r.out[r.out.length - 1] !== "@decoller") return v(false, "La fusée part avant la fin du compte ! decoller() vient après la boucle.", "crossed");
    return {
      ok: true,
      steps,
      say: [
        { text: "3… 2… 1… Décollage ! 🚀 Tu as fait compter une boucle à l'envers.", mood: "victory" },
        ...(/TANT\s*QUE/i.test(code) ? [{ text: "Et avec TANT QUE, en plus ! Bravo.", mood: "clap" as const }] : []),
      ],
    };
  },
};

// ---- 3. L'escalier (TANT QUE) ------------------------------------------------------------------

export const STAIRS = 6;

export const ESCALIER: Challenge = {
  id: "escalier",
  emoji: "🪜",
  title: "L'escalier",
  goal: `Il reste ${STAIRS} marches jusqu'au toit de la tour. Fais-moi monter jusqu'en haut avec TANT QUE, sans tomber dans le vide !`,
  lang: "pseudo",
  file: "escalier.algo",
  starter: `marche = 0${NL}TANT QUE marche < ${STAIRS}${NL}    monter()${NL}FINTANTQUE`,
  hint: "La boucle répète tant que marche < 6. Mais si marche ne change jamais… elle ne s'arrête jamais ! Ajoute marche = marche + 1.",
  solution: `marche = 0${NL}TANT QUE marche < ${STAIRS}${NL}    monter()${NL}    marche = marche + 1${NL}FINTANTQUE`,
  intro: [
    { text: "Du haut de la tour Nabemba, on voit tout Brazzaville et le fleuve Congo ! 🏙️", mood: "curious" },
    { text: "Lance le programme… je crois qu'il y a un piège. 😬", mood: "think" },
  ],
  visual: "stairs",
  judge(code) {
    const r = exec("pseudo", code, pseudoFns(["monter"]));
    const climbs = marks(r.out, "monter");
    const steps: Step[] = Array.from({ length: Math.min(climbs, 9) }, () => ({ kind: "act", act: "sauter" }));
    if (!r.ok) {
      if (r.error?.startsWith(LOOPING) && !/marche\s*=\s*marche\s*[+-]/.test(code))
        return { ok: false, steps, say: [{ text: "Je monte, je monte… et je n'arrive jamais en haut ! 🥵 Ta variable marche ne change jamais : ajoute marche = marche + 1 dans la boucle.", mood: "crossed" }] };
      return { ...broken(r), steps };
    }
    if (climbs === 0) return { ok: false, say: [{ text: "Je n'ai pas monté une seule marche ! Ta condition est fausse dès le départ ?", mood: "curious" }] };
    if (climbs < STAIRS) return { ok: false, steps, say: [{ text: `Je me suis arrêtée à la marche ${climbs} : il en reste ${STAIRS - climbs} ! Regarde ta condition : < ou <= ?`, mood: "think" }] };
    if (climbs > STAIRS) return { ok: false, steps, say: [{ text: `${climbs} marches ? L'escalier n'en a que ${STAIRS} : je marche dans le vide ! 😱`, mood: "crossed" }] };
    if (!/TANT\s*QUE/i.test(code))
      return { ok: false, steps, say: [{ text: "Arrivée en haut… mais sans TANT QUE ! Avec 1 000 marches, tu écrirais 1 000 lignes ? 😉", mood: "wink" }] };
    return {
      ok: true,
      steps,
      say: [
        { text: "Tout en haut ! 🏁 Quelle vue sur le fleuve !", mood: "victory" },
        { text: "TANT QUE répète tant que la condition est vraie, et marche = marche + 1 la rend fausse au bon moment.", mood: "idea" },
      ],
    };
  },
};

// ---- 4. Le guichet (une FONCTION, testée sur plusieurs visiteurs) --------------------------------

const VISITORS = [
  { nom: "Bénie", age: 8, prix: 500 },
  { nom: "Destin", age: 12, prix: 1000 },
  { nom: "Tonton Serge", age: 30, prix: 1000 },
  { nom: "Papa Mabiala", age: 70, prix: 0 },
  { nom: "Maman Albertine", age: 65, prix: 0 },
];

export const GUICHET: Challenge = {
  id: "guichet",
  emoji: "🎟️",
  title: "Le guichet",
  goal: "Tarifs du zoo de Brazzaville : moins de 12 ans → 500 FCFA, 65 ans et plus → gratuit (0), sinon 1000 FCFA. Complète la fonction prix(age).",
  lang: "pseudo",
  file: "guichet.algo",
  starter: `FONCTION prix(age)${NL}    SI age < 12 ALORS${NL}        RETOURNER 500${NL}    FINSI${NL}    RETOURNER 1000${NL}FINFONCTION`,
  hint: "Ajoute un cas : SINON SI age >= 65 ALORS RETOURNER 0.",
  solution: `FONCTION prix(age)${NL}    SI age < 12 ALORS${NL}        RETOURNER 500${NL}    SINON SI age >= 65 ALORS${NL}        RETOURNER 0${NL}    FINSI${NL}    RETOURNER 1000${NL}FINFONCTION`,
  intro: [
    { text: "Je tiens le guichet du zoo de Brazzaville ! 🎟️ Cinq visiteurs attendent.", mood: "happy" },
    { text: "Une fonction, c'est une recette : on l'écrit une fois, et on l'utilise pour chacun.", mood: "idea" },
  ],
  visual: "rows",
  judge(code) {
    const r = exec("pseudo", code, "", VISITORS.map((v) => `AFFICHER("@t", prix(${v.age}))`).join(NL));
    if (!r.ok) {
      if (/La fonction "prix" n'est pas définie/.test(r.error ?? "")) return broken(r, { text: "Je ne trouve plus la fonction prix… Garde bien la ligne FONCTION prix(age) !", mood: "curious" });
      return broken(r);
    }
    const got = testValues(r.out, " ");
    const none = (g: string | undefined) => g === undefined || g === "None" || g === "";
    const checks = VISITORS.map((v, k) => ({ label: `${v.nom}, ${v.age} ans`, detail: none(got[k]) ? "rien ?" : `${got[k]} FCFA`, ok: got[k] === String(v.prix) }));
    const k = checks.findIndex((c) => !c.ok);
    if (k < 0)
      return { ok: true, checks, say: [{ text: "Cinq visiteurs, une seule fonction, zéro erreur ! 🎟️", mood: "celebrate" }, { text: "Écrite une fois, utilisée cinq fois : c'est toute la force d'une fonction.", mood: "idea" }] };
    const v = VISITORS[k];
    const g = got[k];
    const text = none(g)
      ? `${v.nom} (${v.age} ans) arrive au guichet… et ta fonction ne RETOURNE rien ! Chaque chemin doit finir par RETOURNER.`
      : v.nom === "Destin" && g === "500"
        ? "Destin a 12 ans pile : ce n'est plus « moins de 12 ans », il paie 1000 FCFA."
        : v.nom === "Papa Mabiala"
          ? `Papa Mabiala a 70 ans : à partir de 65 ans, c'est gratuit ! Ta fonction lui fait payer ${g} FCFA.`
          : v.nom === "Maman Albertine"
            ? "Maman Albertine a 65 ans pile : « 65 ans et plus », c'est gratuit ! Regarde bien : > ou >= ?"
            : `${v.nom} a ${v.age} ans : il faut payer ${v.prix} FCFA, ta fonction dit ${g} FCFA.`;
    return { ok: false, checks, say: [{ text, mood: "think" }] };
  },
};

// ---- 5. Le pique-nique (liste + boucle for, Python) ---------------------------------------------

const ITEM_EMOJI: [RegExp, string][] = [
  [/mangue/, "🥭"],
  [/beignet/, "🍩"],
  [/arachide|cacahu[eè]te/, "🥜"],
  [/safou/, "🫐"],
  [/ananas/, "🍍"],
  [/poisson|maboke|maboké/, "🐟"],
  [/poulet/, "🍗"],
  [/manioc|chikwangue|foufou|fufu/, "🍠"],
  [/papaye/, "🍈"],
  [/pomme/, "🍎"],
  [/sandwich/, "🥪"],
  [/chocolat/, "🍫"],
  [/eau/, "💧"],
  [/g[aâ]teau/, "🍰"],
  [/banane/, "🍌"],
  [/fraise/, "🍓"],
  [/jus/, "🧃"],
  [/chips/, "🥔"],
  [/fromage/, "🧀"],
  [/pain/, "🥖"],
  [/ballon/, "⚽"],
  [/couverture|nappe/, "🧺"],
  [/glace/, "🍦"],
];
export const itemEmoji = (item: string) => ITEM_EMOJI.find(([re]) => re.test(item.toLowerCase()))?.[1] ?? "📦";

export const PIQUENIQUE: Challenge = {
  id: "piquenique",
  emoji: "🧺",
  title: "Le pique-nique",
  goal: "Ajoute de l'eau au panier, puis range TOUT le panier dans le sac avec une boucle for.",
  lang: "python",
  file: "piquenique.py",
  starter: `panier = ["mangue", "beignets"]${NL}panier.append("arachides")${NL}ranger(panier[0])`,
  hint: "panier.append(\"eau\") ajoute l'eau. Puis : for objet in panier: et, décalé en dessous, ranger(objet).",
  solution: `panier = ["mangue", "beignets"]${NL}panier.append("arachides")${NL}panier.append("eau")${NL}for objet in panier:${NL}    ranger(objet)`,
  intro: [
    { text: "Pique-nique aux rapides du Djoué ! 🧺 Une liste Python, c'est parfait pour un panier.", mood: "happy" },
    { text: "Mais je n'ai rangé qu'une seule chose dans le sac… et il manque quelque chose d'important !", mood: "think" },
  ],
  visual: "bag",
  judge(code) {
    const r = exec("python", code, `def ranger(objet):${NL}    print("@ranger|" + str(objet))`, `print("@fin")${NL}for objet_du_panier in panier:${NL}    print("@panier|" + str(objet_du_panier))`);
    const end = r.out.indexOf("@fin");
    const before = end < 0 ? r.out : r.out.slice(0, end);
    const bag = before.filter((l) => l.startsWith("@ranger|")).map((l) => l.slice(8));
    const steps: Step[] = bag.slice(0, 10).map((x) => ({ kind: "say", text: `${itemEmoji(x)} ${x}` }));
    if (!r.ok) {
      if (/La variable "panier" n'existe pas/.test(r.error ?? "") && r.line === undefined)
        return { ok: false, say: [{ text: "Où est passé le panier ? Garde la variable panier = [...] !", mood: "curious" }] };
      return { ...broken(r), steps, bag };
    }
    const panier = r.out.slice(end + 1).filter((l) => l.startsWith("@panier|")).map((l) => l.slice(8));
    const no = (text: string, mood: MascotMood = "think"): Verdict => ({ ok: false, steps, bag, say: [{ text, mood }] });
    if (!panier.length) return no("Ton panier est vide ! Mets des choses dedans : panier = [\"mangue\", …]", "curious");
    if (!panier.some((x) => /eau/i.test(x))) return no("Sans eau, on va mourir de soif au soleil ! 🥵 Ajoute-la : panier.append(\"eau\").", "crossed");
    if (!bag.length) return no("Le sac est vide ! Appelle ranger(...) pour mettre les objets dedans.", "curious");
    const left = [...bag];
    const missing = panier.filter((x) => {
      const k = left.indexOf(x);
      if (k < 0) return true;
      left.splice(k, 1);
      return false;
    });
    const loop = /^\s*for\b/m.test(code);
    if (left.length) return no(`« ${left[0]} » n'est pas dans le panier… Range ce qu'il y a DANS la liste !`);
    if (missing.length)
      return no(
        loop
          ? `Il reste ${missing.join(", ")} dans le panier : ta boucle ne passe pas par toute la liste ?`
          : `Il reste ${missing.join(", ")} dans le panier ! Plutôt qu'une ligne par objet, une boucle range tout : for objet in panier:`,
      );
    if (!loop) return no("Tout est rangé… mais à la main ! Avec 50 objets, tu écrirais 50 lignes ? Essaie for objet in panier:", "wink");
    const sweets = panier.filter((x) => /beignet/i.test(x)).length;
    return {
      ok: true,
      steps,
      bag,
      say: [
        { text: `Sac prêt : ${panier.join(", ")}. En route pour le pique-nique ! 🧺`, mood: "celebrate" },
        sweets >= 3 ? { text: `${sweets} paquets de beignets ?! 😂 Je vois que tu as tes priorités.`, mood: "wink" } : { text: "Une liste et une boucle for : le duo préféré des pythonistes. 🐍", mood: "happy" },
      ],
    };
  },
};

// ---- 6. Le chatbot (une fonction Python qui répond) ---------------------------------------------

const CHAT_TESTS = [
  { key: "bonjour", msg: "Bonjour Kya !" },
  { key: "maj", msg: "BONJOUR !!!" },
  { key: "blague", msg: "Raconte-moi une blague" },
  { key: "merci", msg: "Merci beaucoup !" },
  { key: "inconnu", msg: "Quelle heure est-il ?" },
] as const;
const CHAT_PRE = "";
/** The reader's message, made safe to put inside a "…" literal of the program. */
const clean = (s: string) => s.replace(/["\\\r\n]/g, " ").trim().slice(0, 120);

export const CHATBOT: Challenge = {
  id: "chatbot",
  emoji: "💬",
  title: "Le chatbot",
  goal: "Apprends-moi à répondre à « merci » et à raconter une blague. Garde mes autres réponses !",
  lang: "python",
  file: "chatbot.py",
  starter: `def repondre(message):${NL}    message = message.lower()${NL}    if "bonjour" in message:${NL}        return "Mbote ! Je suis Kya"${NL}    return "Je n'ai pas compris…"`,
  hint: "Ajoute des elif avant le dernier return : elif \"blague\" in message: puis return \"…ta blague…\". Pareil pour \"merci\".",
  solution: `def repondre(message):${NL}    message = message.lower()${NL}    if "bonjour" in message:${NL}        return "Mbote ! Je suis Kya"${NL}    elif "blague" in message:${NL}        return "Pourquoi les robots n'ont jamais peur ? Ils ont des nerfs d'acier !"${NL}    elif "merci" in message:${NL}        return "Avec plaisir !"${NL}    return "Je n'ai pas compris…"`,
  intro: [
    { text: "Parler avec les humains, c'est mon rêve ! 💬 Voici mon tout premier cerveau à discussion.", mood: "happy" },
    { text: "Pour l'instant, je ne sais dire que bonjour… Apprends-moi à répondre !", mood: "curious" },
  ],
  visual: "chat",
  judge(code) {
    const r = exec("python", code, CHAT_PRE, CHAT_TESTS.map((t) => `print("@t|" + str(repondre("${t.msg}")))`).join(NL));
    if (!r.ok) {
      if (/La fonction "repondre" n'est pas définie/.test(r.error ?? "")) return broken(r, { text: "Je ne trouve plus la fonction repondre… Garde bien def repondre(message): !", mood: "curious" });
      return broken(r);
    }
    const got = testValues(r.out, "|");
    const a = Object.fromEntries(CHAT_TESTS.map((t, k) => [t.key, got[k]])) as Record<(typeof CHAT_TESTS)[number]["key"], string | undefined>;
    const chat: ChatMsg[] = CHAT_TESTS.flatMap((t) => [
      { from: "you" as const, text: t.msg },
      { from: "bot" as const, text: a[t.key] === undefined || a[t.key] === "None" ? "…" : a[t.key]! },
    ]);
    const no = (text: string, mood: MascotMood = "think"): Verdict => ({ ok: false, chat, say: [{ text, mood }] });
    const silent = CHAT_TESTS.find((t) => a[t.key] === undefined || a[t.key] === "None");
    if (silent)
      return no(
        silent.key === "inconnu"
          ? "À « Quelle heure est-il ? », je ne réponds rien du tout. Garde un return à la fin, pour tout ce que je ne comprends pas."
          : `À « ${silent.msg} », je ne réponds rien : chaque chemin de la fonction doit finir par un return.`,
        "curious",
      );
    const fallback = a.inconnu;
    if (a.bonjour === fallback) return no("Je ne réponds même plus à « Bonjour Kya ! »… Garde le if \"bonjour\" in message: !");
    if (a.maj === fallback) return no("Quand on crie « BONJOUR !!! », je ne comprends plus : garde message = message.lower() pour tout mettre en minuscules !");
    if (a.blague === fallback) return no(`On me demande une blague, et je réponds « ${fallback} ». Ajoute : elif "blague" in message: return "…"`, "wink");
    if (a.merci === fallback) return no(`« Merci beaucoup ! » → « ${fallback} »… un peu impoli ! 😅 Ajoute un elif "merci" in message:`, "crossed");
    if (a.blague === a.bonjour || a.merci === a.bonjour || a.merci === a.blague) return no("Je réponds pareil à deux messages différents : chaque mot-clé mérite sa propre réponse !");
    return {
      ok: true,
      chat,
      say: [
        { text: "Je réponds à tout ça ! 💬 Tu viens de coder une petite intelligence artificielle… à base de if.", mood: "celebrate" },
        { text: "Les vraies apprennent leurs réponses avec des millions d'exemples, comme mon neurone, en beaucoup plus grand. Écris-moi ce que tu veux, en bas !", mood: "idea" },
      ],
    };
  },
  ask(code, message) {
    const m = clean(message);
    if (!m) return { error: "Écris un message !" };
    const r = exec("python", code, CHAT_PRE, `print("@t|" + str(repondre("${m}")))`);
    if (!r.ok) return { error: engineSay(r).text };
    const got = testValues(r.out, "|")[0];
    return { text: got === undefined || got === "None" ? "…" : got };
  },
};

// ---- 7. Les robots de la classe (chaque classe a ses méthodes) -----------------------------------

export type Robot = { v: string; name: string; cls: string; une: string; hue: number; moves: Act[] };
export const ROBOTS: Robot[] = [
  { v: "bip", name: "Bip", cls: "Sauteur", une: "un Sauteur", hue: 140, moves: ["sauter", "tourner"] },
  { v: "nova", name: "Nova", cls: "Danseuse", une: "une Danseuse", hue: 280, moves: ["danser", "tourner"] },
  { v: "pixel", name: "Pixel", cls: "Musicien", une: "un Musicien", hue: 320, moves: ["applaudir", "marcher"] },
];
/** Methods every class has. */
export const SHARED = ["saluer()", "dire(texte)"];
export const methodsOf = (r: Robot) => [...SHARED, ...r.moves.map((m) => `${m}()`)];

const say1 = (m: string, body: string) => `    def ${m}(self${m === "dire" ? ", texte" : ""}):${NL}        print(${body})`;
const CREW_PRE = [
  ...ROBOTS.flatMap((r) => [
    `class ${r.cls}:`,
    `    def __init__(self, nom):`,
    `        self.nom = nom`,
    say1("saluer", `"@" + self.nom + "|saluer"`),
    say1("dire", `"@" + self.nom + "|dire|" + str(texte)`),
    ...r.moves.map((m) => say1(m, `"@" + self.nom + "|${m}"`)),
  ]),
  ...ROBOTS.map((r) => `${r.v} = ${r.cls}("${r.name}")`),
  `equipe = [${ROBOTS.map((r) => r.v).join(", ")}]`,
].join(NL);

/** Everyone who isn't busy moves at the same moment: same gesture, each robot once per beat. */
export function toBeats(events: BotEvent[]): Beat[] {
  const beats: Beat[] = [];
  let cur: Beat = [];
  const sig = (e: BotEvent) => e.act ?? "dire";
  for (const e of events) {
    if (cur.length && (cur.some((x) => x.who === e.who) || sig(cur[0]) !== sig(e))) {
      beats.push(cur);
      cur = [];
    }
    cur.push(e);
  }
  if (cur.length) beats.push(cur);
  return beats;
}

const names = (list: string[]) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} et ${list[list.length - 1]}`);

/** Kya's explanation for an error in the robots' program. */
function crewSay(r: Run): Say {
  const msg = r.error ?? "";
  const at = r.line ? `Ligne ${r.line} : ` : "";
  const noMethod = /La classe "(\w+)" n'a pas de méthode "\.(\w+)\(\)"/.exec(msg);
  if (noMethod) {
    const bot = ROBOTS.find((x) => x.cls === noMethod[1]);
    const m = noMethod[2];
    const can = ROBOTS.filter((x) => x.moves.includes(m as Act)).map((x) => x.name);
    if (bot)
      return {
        text: `${at}Oups ! ${bot.name} est ${bot.une} : sa classe n'a pas de méthode ${m}() ! ${can.length ? `${names(can)} ${can.length > 1 ? "savent" : "sait"} le faire, pas ${bot.name}.` : `Personne ne connaît ${m}().`}`,
        mood: "crossed",
      };
  }
  const noFn = /La fonction "(\w+)" n'est pas définie/.exec(msg);
  if (noFn && ROBOTS.some((x) => x.moves.includes(noFn[1] as Act) || noFn[1] === "saluer" || noFn[1] === "dire"))
    return { text: `${at}${noFn[1]}() tout seul ? Dis QUI doit le faire : bip.${noFn[1]}(), ou r.${noFn[1]}() dans une boucle.`, mood: "curious" };
  const noVar = /La variable "(\w+)" n'existe pas/.exec(msg);
  if (noVar) {
    const v = noVar[1];
    const bot = ROBOTS.find((x) => x.v === v.toLowerCase());
    if (bot) return { text: `${at}Les variables s'écrivent comme on les a créées, en minuscules : ${bot.v}.`, mood: "wink" };
    if (v === "self") return { text: `${at}self, c'est à l'intérieur d'une classe. Ici, on parle directement aux robots : bip.sauter(), ou r.sauter() dans une boucle.`, mood: "idea" };
    if (v === "r") return { text: `${at}r n'existe que dans la boucle : for r in equipe: puis, décalé en dessous, r.saluer().`, mood: "idea" };
    if (v === "nom") return { text: `${at}Le nom d'un robot, c'est r.nom (ou bip.nom) : un attribut de l'objet.`, mood: "idea" };
  }
  const noParens = /L'objet n'a pas \(encore\) d'attribut "\.(\w+)"/.exec(msg);
  if (noParens) return { text: `${at}Il manque les parenthèses : .${noParens[1]}() — sans elles, le robot ne bouge pas !`, mood: "curious" };
  return engineSay(r);
}

type CrewRun = { r: Run; events: BotEvent[]; beats: Beat[] };
function runCrew(code: string): CrewRun {
  const r = exec("python", code, CREW_PRE);
  const events: BotEvent[] = [];
  for (const l of r.out) {
    const m = /^@([^|]+)\|(\w+)(?:\|([\s\S]*))?$/.exec(l);
    if (!m) continue;
    events.push(m[2] === "dire" ? { who: m[1], say: m[3] ?? "" } : { who: m[1], act: m[2] as Act });
  }
  return { r, events, beats: toBeats(events).slice(0, 14) };
}
const did = (ev: BotEvent[], who: string, act: Act) => ev.filter((e) => e.who === who && e.act === act).length;
const usesLoop = (code: string) => /^\s*for\b/m.test(code);

/** Builds a crew challenge: runs the code, explains errors, then `check` decides. */
function crew(c: Omit<Challenge, "judge" | "lang" | "crew" | "file"> & { check: (ev: BotEvent[], beats: Beat[], code: string) => Say[] | { ok: Say[] } }): Challenge {
  const { check, ...rest } = c;
  return {
    ...rest,
    lang: "python",
    file: "equipe.py",
    crew: true,
    judge(code) {
      const { r, events, beats } = runCrew(code);
      if (!r.ok) return { ok: false, beats, line: r.line, say: [crewSay(r)] };
      if (!events.length) return { ok: false, beats, say: [{ text: "Personne n'a bougé ! Parle aux robots : bip.sauter(), nova.danser()…", mood: "curious" }] };
      const res = check(events, beats, code);
      return Array.isArray(res) ? { ok: false, beats, say: res } : { ok: true, beats, say: res.ok };
    },
  };
}

export const CREW_CHALLENGES: Challenge[] = [
  crew({
    id: "bip3",
    emoji: "🦘",
    title: "Bip, 3 sauts",
    scope: "un",
    goal: "Fais sauter Bip 3 fois avec une boucle for. Les autres ne bougent pas !",
    starter: `# Bip doit sauter 3 fois${NL}bip.sauter()`,
    hint: "for i in range(3): puis, décalé en dessous, bip.sauter().",
    solution: `for i in range(3):${NL}    bip.sauter()`,
    intro: [{ text: "Bip est un Sauteur : c'est le roi du saut ! 🦘 Fais-le sauter 3 fois, et lui seul.", mood: "happy" }],
    check(ev, _b, code) {
      const others = [...new Set(ev.filter((e) => e.who !== "Bip").map((e) => e.who))];
      if (others.length) return [{ text: `${names(others)} ${others.length > 1 ? "ont" : "a"} bougé aussi ! Ici, seul Bip doit sauter : bip.sauter() ne parle qu'à Bip.`, mood: "crossed" }];
      const n = did(ev, "Bip", "sauter");
      if (n !== 3) return [{ text: n === 0 ? "Bip n'a pas sauté du tout !" : `Bip a sauté ${n} fois, il en faut 3.`, mood: "think" }];
      if (ev.length !== 3) return [{ text: "Bip doit seulement sauter, rien d'autre !", mood: "think" }];
      if (!usesLoop(code)) return [{ text: "Trois lignes pareilles ? Une boucle fait ça mieux : for i in range(3):", mood: "wink" }];
      return { ok: [{ text: "Trois sauts, et seul Bip a bougé : bip.sauter() ne parle qu'à Bip. 🦘", mood: "clap" }] };
    },
  }),
  crew({
    id: "danse",
    emoji: "💃",
    title: "Qui sait danser ?",
    scope: "un",
    goal: "Un seul robot sait danser. Trouve-le dans la fiche, et fais-le danser deux fois.",
    starter: "bip.danser()",
    hint: "Regarde la fiche des robots : seule la classe Danseuse a la méthode danser().",
    solution: `nova.danser()${NL}nova.danser()`,
    intro: [{ text: "Chaque classe a ses propres méthodes. Lance ce programme… tu vas voir. 😏", mood: "wink" }],
    check(ev) {
      const n = did(ev, "Nova", "danser");
      const others = [...new Set(ev.filter((e) => e.who !== "Nova").map((e) => e.who))];
      if (others.length) return [{ text: `Je n'ai demandé que la danseuse ! ${names(others)} ne doit pas bouger.`, mood: "think" }];
      if (n !== 2) return [{ text: n === 0 ? "Nova n'a pas dansé…" : `Nova a dansé ${n} fois, il en faut 2.`, mood: "think" }];
      return { ok: [{ text: "Nova est une Danseuse : danser() est une méthode de SA classe. Les autres ne l'ont pas ! 💃", mood: "celebrate" }] };
    },
  }),
  crew({
    id: "talents",
    emoji: "⭐",
    title: "Chacun son talent",
    scope: "un",
    goal: "Chaque robot montre sa spécialité, l'un après l'autre : Bip saute, Nova danse, Pixel applaudit.",
    starter: "bip.sauter()",
    hint: "Une ligne par robot : bip.sauter(), nova.danser(), pixel.applaudir().",
    solution: `bip.sauter()${NL}nova.danser()${NL}pixel.applaudir()`,
    intro: [{ text: "Trois classes, trois talents. Montre-moi ce que chacun sait faire ! ⭐", mood: "happy" }],
    check(ev) {
      const missing = [["Bip", "sauter"], ["Nova", "danser"], ["Pixel", "applaudir"]].filter(([w, a]) => !did(ev, w, a as Act));
      if (missing.length) return [{ text: `Il manque : ${missing.map(([w, a]) => `${w} qui ${a === "sauter" ? "saute" : a === "danser" ? "danse" : "applaudit"}`).join(", ")} !`, mood: "think" }];
      return { ok: [{ text: "Bravo ! Chaque objet sait faire ce que SA classe lui apprend. ⭐", mood: "clap" }] };
    },
  }),
  crew({
    id: "salut",
    emoji: "👋",
    title: "Salut général",
    scope: "tous",
    goal: "Fais saluer toute l'équipe EN MÊME TEMPS, avec une boucle for sur equipe.",
    starter: `# equipe = [bip, nova, pixel]${NL}`,
    hint: "for r in equipe: puis, décalé en dessous, r.saluer(). saluer() existe dans les trois classes !",
    solution: `for r in equipe:${NL}    r.saluer()`,
    intro: [{ text: "Maintenant, toute l'équipe ensemble ! equipe est une liste qui contient les trois robots. 👋", mood: "wave" }],
    check(ev, _b, code) {
      const missing = ROBOTS.filter((x) => !did(ev, x.name, "saluer")).map((x) => x.name);
      if (missing.length) return [{ text: `${names(missing)} n'${missing.length > 1 ? "ont" : "a"} pas salué !`, mood: "think" }];
      if (!/for\s+\w+\s+in\s+equipe/.test(code)) return [{ text: "Tout le monde a salué… mais ligne par ligne. Avec 100 robots ? Une boucle : for r in equipe:", mood: "wink" }];
      return { ok: [{ text: "Une boucle, trois robots, un seul geste ! saluer() existe dans les trois classes, alors la boucle marche pour tous. 👋", mood: "clap" }] };
    },
  }),
  crew({
    id: "noms",
    emoji: "🙋",
    title: "Présentez-vous !",
    scope: "tous",
    goal: "Chaque robot dit SON nom, tous en même temps, avec une boucle et r.nom.",
    starter: `for r in equipe:${NL}    r.dire("Je suis Bip")`,
    hint: "Colle le nom de chaque robot au texte : r.dire(\"Je suis \" + r.nom).",
    solution: `for r in equipe:${NL}    r.dire("Je suis " + r.nom)`,
    intro: [{ text: "Mes amis veulent se présenter… mais ce programme a un petit problème. 🙋", mood: "curious" }],
    check(ev) {
      const talk = ev.filter((e) => e.say !== undefined);
      if (!talk.length) return [{ text: "Personne n'a parlé ! Utilise r.dire(\"…\").", mood: "curious" }];
      const wrong = ROBOTS.filter((x) => !talk.some((e) => e.who === x.name && e.say!.includes(x.name)));
      if (wrong.length) {
        const same = new Set(talk.map((e) => e.say)).size === 1 && talk.length > 1;
        return [{ text: same ? `Tout le monde dit « ${talk[0].say} » ! Avec r.nom, chacun dira SON nom.` : `${names(wrong.map((x) => x.name))} ne dit pas son propre nom. Essaie r.nom !`, mood: "think" }];
      }
      return { ok: [{ text: "Chacun a dit SON nom : r.nom, c'est le nom de l'objet sur lequel la boucle est arrivée. 🙋", mood: "idea" }] };
    },
  }),
  crew({
    id: "toupie",
    emoji: "🌀",
    title: "La toupie",
    scope: "tous",
    goal: "Fais tourner tous ceux qui savent tourner, en même temps. Pixel, lui, applaudit !",
    starter: `for r in equipe:${NL}    r.tourner()`,
    hint: "Fais une boucle sur une liste sans Pixel : for r in [bip, nova]: puis pixel.applaudir() à la fin.",
    solution: `for r in [bip, nova]:${NL}    r.tourner()${NL}pixel.applaudir()`,
    intro: [{ text: "Tout le monde tourne comme une toupie ? Pas si vite… lis bien la fiche des robots. 🌀", mood: "wink" }],
    check(ev) {
      const spun = ["Bip", "Nova"].filter((w) => did(ev, w, "tourner"));
      if (spun.length < 2) return [{ text: `${names(["Bip", "Nova"].filter((w) => !spun.includes(w)))} n'a pas tourné !`, mood: "think" }];
      if (!did(ev, "Pixel", "applaudir")) return [{ text: "Bip et Nova tournent… et Pixel ? Il doit applaudir : pixel.applaudir().", mood: "think" }];
      return { ok: [{ text: "Bip et Nova tournent, Pixel applaudit : une boucle sur la bonne liste, et chacun fait ce qu'il sait faire ! 🌀", mood: "celebrate" }] };
    },
  }),
  crew({
    id: "final",
    emoji: "🎉",
    title: "Le grand final",
    scope: "tous",
    goal: "Invente ta chorégraphie : toute l'équipe doit bouger ensemble au moins 3 fois.",
    starter: `for r in equipe:${NL}    r.saluer()`,
    hint: "Plusieurs boucles à la suite : une pour saluer, une pour dire quelque chose, une pour saluer encore…",
    solution: `for r in equipe:${NL}    r.saluer()${NL}for r in equipe:${NL}    r.dire("Ta-da !")${NL}for i in range(2):${NL}    for r in equipe:${NL}        r.saluer()`,
    intro: [{ text: "Le grand final ! 🎉 Invente une chorégraphie où toute l'équipe bouge ensemble, au moins trois fois.", mood: "celebrate" }],
    check(ev, beats) {
      const together = beats.filter((b) => ROBOTS.every((x) => b.some((e) => e.who === x.name))).length;
      if (together < 3) return [{ text: together ? `Toute l'équipe a bougé ensemble ${together} fois, il en faut 3 ! Ajoute une autre boucle.` : "Ils n'ont jamais bougé tous les trois en même temps ! Une boucle for r in equipe: fait bouger tout le monde.", mood: "think" }];
      return { ok: [{ text: `${together} mouvements d'ensemble : quel spectacle ! 🎉 Tu diriges une vraie troupe de robots.`, mood: "victory" }] };
    },
  }),
];
