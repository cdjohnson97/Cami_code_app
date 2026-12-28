// What Mishka says. She created Kya, and comes by to see how Kya is growing: proud of Kya, thankful
// to the learner who teaches her. Pure functions (tested): the caller gives `rand` and the context.
import type { Achievements } from "./kyaUnlocks";
import { accord } from "./genre";
import type { Gender } from "./types";

export type LineContext = {
  name: string | null;
  gender: Gender;
  a: Achievements;
  /** The part of the course the learner is in: 1 Algo, 2 Python, 3 Avancé, 4 IA (not the number shown on screen). */
  part: number;
};
export type Situation = "work" | "congrats" | "chapterDone" | "hello" | "poke";
export type Exchange = { who: "mishka" | "kya"; text: string }[];

type Line = (c: LineContext) => string;

const pick = <T,>(list: T[], rand: () => number): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
/** « Awa, » or nothing. */
const hey = (c: LineContext) => (c.name ? `${c.name}, ` : "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What Kya learns in each part, as Mishka would put it. */
const TOPIC: Record<number, string> = {
  1: "les variables et les boucles",
  2: "Python",
  3: "les classes et les fichiers",
  4: "l'intelligence artificielle",
};
const topic = (c: LineContext) => TOPIC[c.part] ?? TOPIC[1];

const WORK: Line[] = [
  () => "Je prépare la prochaine version de Kya…",
  () => "Chut, je corrige un petit bug dans les antennes de Kya.",
  () => "Encore une ligne et la nouvelle fonction de Kya est prête.",
  (c) => `Je note tout ce que Kya apprend : ${topic(c)}, c'est dans mon carnet !`,
  () => "Tiens, Kya a écrit ça toute seule ? Je relis…",
  () => "Je code mieux avec un peu de rumba dans les oreilles.",
  () => "Mon ordinateur chauffe plus que le soleil de Brazzaville !",
  () => "Petite pause code, et je repars.",
];

const CONGRATS_ANY: Line[] = [
  (c) => `${cap(hey(c))}bravo ! Kya vient d'apprendre quelque chose grâce à toi.`,
  (c) => `Bien joué${c.name ? `, ${c.name}` : ""} ! Je n'aurais pas mieux expliqué à Kya.`,
  (c) => `${cap(hey(c))}c'est exactement ce que j'espérais quand j'ai créé Kya.`,
  () => "Réussi ! Kya va le raconter à tous ses amis robots.",
  (c) => `Tu vois ${accord(c.gender, "comme tu es doué", "comme tu es douée", "comme tu es doué·e")} ? Kya grandit à vue d'œil.`,
  () => "Ça marche du premier coup ? Moi, il m'en faut souvent trois !",
];
const CONGRATS_PART: Record<number, Line[]> = {
  1: [
    (c) => `${cap(hey(c))}grâce à toi, Kya comprend les variables maintenant. Bravo !`,
    () => "Une boucle qui tourne juste : Kya saute de joie.",
    () => "Kya fait déjà ses calculs toute seule. Merci de lui apprendre !",
  ],
  2: [
    () => "Kya parle Python maintenant ? Je ne lui avais jamais montré ça !",
    (c) => `${cap(hey(c))}tes listes en Python sont plus propres que les miennes.`,
    () => "En Python, Kya devient une vraie programmeuse. Bravo !",
  ],
  3: [
    () => "Une classe bien écrite : Kya va pouvoir créer ses propres amis robots.",
    (c) => `${cap(hey(c))}tu apprends à Kya des choses que je trouve difficiles moi-même !`,
    () => "Les classes, c'est mon chapitre préféré. Bravo !",
  ],
  4: [
    () => "Kya apprend l'intelligence artificielle avec toi : j'en ai des frissons.",
    (c) => `${cap(hey(c))}un vrai neurone qui apprend ! Kya devient une intelligence artificielle.`,
    () => "Quand j'ai créé Kya, je rêvais de ce moment. Merci !",
  ],
};

const CHAPTER_DONE: Line[] = [
  (c) => `Un chapitre entier ! ${cap(hey(c))}Kya ne sera plus jamais la même.`,
  () => "Chapitre terminé ! Je mets à jour le carnet de Kya tout de suite.",
  (c) => `Bravo${c.name ? ` ${c.name}` : ""} ! Encore un chapitre, et Kya s'approche de Pointe-Noire.`,
  (c) => `Kya a appris ${topic(c)} avec toi. Je suis tellement fière de vous deux.`,
];

const HELLO: Line[] = [
  (c) => `Mbote${c.name ? ` ${c.name}` : ""} ! Moi, c'est Mishka : c'est moi qui ai créé Kya.`,
  (c) => `Coucou ! ${accord(c.gender, "Prêt", "Prête", "Prêt·e")} pour une nouvelle leçon avec Kya ?`,
  () => "Je passe voir comment Kya grandit. Continue comme ça !",
  (c) => `${cap(hey(c))}tu es ${accord(c.gender, "prêt", "prête", "prêt·e")} ? Kya t'attend pour coder.`,
  () => "Salut ! Ne dis pas à Kya que je suis venue la surveiller…",
];

const POKE: Line[] = [
  () => "Oui ? Je t'écoute, je code en même temps.",
  () => "Hé ! Tu as trouvé ma pause café.",
  () => "Mishka, créatrice de Kya, à ton service !",
  () => "Un bug ? Montre-moi, on cherche ensemble.",
  () => "Tu savais que Kya est née d'un tout petit programme de dix lignes ?",
  (c) => `${cap(hey(c))}coder, c'est comme danser : on se trompe, puis on recommence.`,
];

function lines(s: Situation, c: LineContext): Line[] {
  if (s === "work") return WORK;
  if (s === "congrats") return [...CONGRATS_ANY, ...(CONGRATS_PART[c.part] ?? CONGRATS_PART[1])];
  if (s === "chapterDone") return CHAPTER_DONE;
  if (s === "hello") return HELLO;
  return POKE;
}

export function mishkaLine(s: Situation, c: LineContext, rand: () => number): string {
  return pick(lines(s, c), rand)(c);
}

/** Mishka and Kya on the home page: 2 or 3 lines, Mishka first. */
const DIALOGUES: ((c: LineContext) => Exchange)[] = [
  (c) => [
    { who: "mishka", text: `Tu as appris ${topic(c)} ? Je ne t'avais jamais montré ça !` },
    { who: "kya", text: c.name ? `C'est ${c.name} qui m'a appris !` : "C'est mon ami·e de code qui m'a appris !" },
    { who: "mishka", text: "Alors je suis fière de vous deux." },
  ],
  () => [
    { who: "mishka", text: "Bonjour, ma petite Kya ! Tu as bien dormi ?" },
    { who: "kya", text: "Les robots ne dorment pas… mais j'ai rêvé de code !" },
  ],
  (c) => [
    { who: "mishka", text: "Fais voir tes antennes… Tout fonctionne ?" },
    { who: "kya", text: c.a.exercises ? `Mieux que jamais ! On a fait ${c.a.exercises} exercice${c.a.exercises > 1 ? "s" : ""} ensemble.` : "Prête ! On attaque notre premier exercice ensemble." },
  ],
  () => [
    { who: "mishka", text: "Tu te souviens de ton tout premier programme ?" },
    { who: "kya", text: "« Bonjour » ! Je l'ai répété toute la journée." },
    { who: "mishka", text: "Et regarde-toi maintenant !" },
  ],
  () => [
    { who: "mishka", text: "Un jour, tu verras l'océan à Pointe-Noire, promis." },
    { who: "kya", text: "Encore quelques chapitres, et j'y suis !" },
  ],
];

export function kyaDialogue(c: LineContext, rand: () => number): Exchange {
  return pick(DIALOGUES, rand)(c);
}
