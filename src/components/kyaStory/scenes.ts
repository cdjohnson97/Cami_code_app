import { accord } from "@/lib/genre";
import { PART_META } from "@/lib/partMeta";
import { ClassWidget, FinaleWidget, LoopScene, NameWidget, NeuronScene, PythonScene, SecretWidget, SuitcaseScene } from "./widgets";
import type { Scene } from "./types";

/**
 * « L'histoire de Kya », scene by scene. Each scene: what Kya says on arrival (typed out, one
 * line after the other), then its interactive part. See
 * docs/superpowers/specs/2026-12-09-histoire-de-kya-design.md.
 */
export const SCENES: Scene[] = [
  {
    id: "sommeil",
    backdrop: "night",
    intro: () => [{ text: "Chut… Kya dort encore.", mood: "sleep", narrator: true }],
  },
  {
    id: "bonjour",
    backdrop: "hello",
    intro: ({ name }) => [
      { text: "Bonjour ! Moi, c'est Kya. 👋", mood: "wave" },
      { text: "Je suis un petit robot né à Brazzaville, au bord du fleuve Congo. 🌊", mood: "happy" },
      { text: "J'ai appris à coder… et je rêvais de devenir une vraie intelligence artificielle.", mood: "idea" },
      name ? { text: `Oh, mais je te reconnais : ${name} ! 😊`, mood: "clap" } : { text: "Et toi, comment tu t'appelles ?", mood: "curious" },
    ],
    Widget: NameWidget,
  },
  {
    id: "valise",
    chip: "Partie 1 · Algo",
    color: PART_META.algo.color,
    backdrop: "algo",
    intro: () => [
      { text: "Mon histoire commence par un rêve : voir l'océan, à Pointe-Noire. ✈️", mood: "happy" },
      { text: "Mais avant de partir, il faut compter. Alors j'ai appris les variables : des boîtes avec une étiquette.", mood: "think" },
      { text: "Aide-moi à faire ma valise. Mon budget : 150 000 francs CFA.", mood: "curious" },
      { text: "Et quand ce sera fait, un défi t'attend au-dessus : le grand huit ! 🎢", mood: "wink" },
    ],
    Widget: SuitcaseScene,
  },
  {
    id: "boucle",
    chip: "Partie 1 · Algo",
    color: PART_META.algo.color,
    backdrop: "algo",
    intro: () => [
      { text: "Ensuite, j'ai appris à répéter sans me fatiguer : les boucles. 🔁", mood: "happy" },
      { text: "Une ligne de code, et je saute autant de fois que tu veux. Essaie !", mood: "wink" },
      { text: "Après, choisis un défi en haut : la fusée, l'escalier, le guichet… à toi d'écrire le code !", mood: "happy" },
    ],
    Widget: LoopScene,
  },
  {
    id: "python",
    chip: "Partie 2 · Python",
    color: PART_META.python.color,
    backdrop: "python",
    intro: () => [
      { text: "Le grand jour est arrivé : j'ai pris l'avion pour Pointe-Noire… 🛫", mood: "celebrate" },
      { text: "… et j'ai appris une vraie langue de programmeuse : Python ! 🐍", mood: "coding" },
      { text: "Appuie sur le bouton pour voir mon carnet changer de langue.", mood: "happy" },
      { text: "Et ensuite, on prépare un pique-nique en Python ! 🧺", mood: "wink" },
    ],
    Widget: PythonScene,
  },
  {
    id: "classes",
    chip: "Partie 3 · Avancé",
    color: PART_META.avance.color,
    backdrop: "avance",
    intro: () => [
      { text: "De retour à Brazzaville, j'ai fabriqué des outils plus costauds.", mood: "think" },
      { text: "Avec des classes, je peux même créer des amis robots, chacun avec ses propres talents.", mood: "idea" },
      { text: "Mais d'abord, une petite leçon : qu'est-ce qu'une classe ? Je t'explique ligne par ligne. 📘", mood: "happy" },
    ],
    Widget: ClassWidget,
  },
  {
    id: "ia",
    chip: "Partie 4 · Intelligence artificielle",
    color: PART_META.ia.color,
    backdrop: "ia",
    intro: ({ gender }) => [
      { text: "Et puis un jour, je me suis posé une grande question… 🤔", mood: "think" },
      { text: "Et si, au lieu de tout m'expliquer, on me montrait des exemples ?", mood: "idea" },
      { text: `Apprends-moi à reconnaître ce qui est sucré. Je n'ai qu'un seul neurone, sois ${accord(gender, "patient", "patiente", "patient·e")} !`, mood: "curious" },
      { text: "Et ensuite, apprends-moi à discuter : l'onglet « Le chatbot » t'attend. 💬", mood: "wink" },
    ],
    Widget: NeuronScene,
  },
  {
    id: "secret",
    chip: "Le projet final",
    color: "var(--accent)",
    backdrop: "secret",
    intro: () => [
      { text: "Tu veux savoir un secret ? 🤫", mood: "wink" },
      { text: "Le tout dernier projet du parcours… c'est moi !", mood: "victory" },
      { text: "Dans la Partie 4, tu codes un assistant qui répond et qui classe. Son nom ? Kya.", mood: "happy" },
      { text: "Et ensuite, tu pourras créer ta propre intelligence artificielle. Comment s'appellera-t-elle ?", mood: "curious" },
    ],
    Widget: SecretWidget,
  },
  {
    id: "finale",
    backdrop: "finale",
    confettiOnEnter: true,
    intro: ({ name, gender, aiName }) => [
      { text: name ? `${name}, mon histoire, c'est maintenant la tienne.` : "Mon histoire, c'est maintenant la tienne.", mood: "celebrate" },
      {
        text: `Variables, boucles, Python, intelligence artificielle… et au bout du voyage, ${aiName ? `${aiName} t'attend` : "ta propre intelligence artificielle t'attend"}.`,
        mood: "victory",
      },
      { text: "Et après, on la rendra beaucoup plus intelligente : des réseaux de neurones, et même un modèle de langage qui parle !", mood: "idea" },
      { text: `${accord(gender, "Prêt", "Prête", "Prêt·e")} ? On y va ! 🚀`, mood: "wave" },
    ],
    Widget: FinaleWidget,
  },
];
