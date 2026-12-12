// Les défis du voyage du grand O en pseudocode (/complexite). Chaque défi : un énoncé de départ qui
// échoue, une solution qui réussit (tests/unit/grandO.test.ts), et un juge qui vérifie le résultat
// puis MESURE la complexité du code de l'élève (graphique sous l'éditeur).
import type { Challenge } from "../storyChallenges";
import { compterEtapes } from "../complexityLab";
import { aUneBoucle, mesurerAppel, rate, reussi, tester } from "./common";

const NS = [4, 8, 16, 32, 64];

export const COMPTEUR: Challenge = {
  id: "go-compteur",
  emoji: "🔢",
  title: "Compter les étapes",
  goal: "Avec une boucle POUR, affiche les nombres de 1 à 5. Puis regarde combien d’étapes ton programme a faites.",
  lang: "pseudo",
  file: "compter.algo",
  starter: "# affiche 1, 2, 3, 4, 5 avec une boucle POUR\n",
  hint: "POUR i DE 1 A 5, puis AFFICHER(i), puis FINPOUR.",
  solution: "POUR i DE 1 A 5\n    AFFICHER(i)\nFINPOUR",
  intro: [{ text: "Premier défi : une petite boucle. Ensuite, on compte ses étapes ensemble ! 🔢", mood: "happy" }],
  judge(code) {
    const r = compterEtapes(code, "pseudo");
    if ("erreur" in r) return rate(r.ligne ? `Ligne ${r.ligne} : ${r.erreur}` : r.erreur, "think", null, r.ligne ?? undefined);
    if (r.sortie.join(" ") !== "1 2 3 4 5") return rate(`Ton programme affiche « ${r.sortie.join(" ") || "rien"} ». Il faut 1 2 3 4 5, un nombre par tour.`);
    if (!/POUR/i.test(code)) return rate("Ça affiche bien 1 à 5… mais sans boucle POUR ! Imagine avec n = 1 000 000 lignes à écrire. 😅", "crossed");
    return reussi([
      { text: `Bravo ! Ton programme a fait ${r.etapes} étapes pour n = 5.`, mood: "celebrate" },
      { text: "Pour n = 10, il en ferait environ deux fois plus : le nombre d’étapes suit n. On dira T(n) ≈ 2n.", mood: "idea" },
    ]);
  },
};

export const GAUSS: Challenge = {
  id: "go-gauss",
  emoji: "⚡",
  title: "La ruse de Gauss",
  goal: "Écris somme_rapide(n) qui renvoie 1 + 2 + … + n SANS boucle, avec la formule n × (n + 1) / 2 (utilise // pour diviser).",
  lang: "pseudo",
  file: "gauss.algo",
  starter: "FONCTION somme_rapide(n)\n    total = 0\n    POUR i DE 1 A n\n        total = total + i\n    FINPOUR\n    RETOURNER total\nFINFONCTION",
  hint: "Une seule ligne suffit : RETOURNER n * (n + 1) // 2",
  solution: "FONCTION somme_rapide(n)\n    RETOURNER n * (n + 1) // 2\nFINFONCTION",
  intro: [{ text: "Ce code marche… mais il fait une boucle. Remplace-la par la formule de Gauss !", mood: "wink" }],
  judge(code) {
    const t = tester("pseudo", code, ["somme_rapide(1)", "somme_rapide(10)", "somme_rapide(100)", "somme_rapide(1000)"]);
    if (!t.ok) return t.verdict;
    const m = mesurerAppel("pseudo", code, () => "", (n) => `x = somme_rapide(${n})`, NS);
    if (t.valeurs.join(" ") !== "1 55 5050 500500") return rate(`Pour 10 j’obtiens ${t.valeurs[1]}, il faut 55. Vérifie : n * (n + 1) // 2.`, "think", m);
    if (aUneBoucle(code)) return rate(`C’est juste, mais il reste une boucle : ton code est en ${m?.classe ?? "O(n)"}. La formule, elle, fait toujours le même nombre d’étapes !`, "crossed", m);
    return reussi([
      { text: "Une seule ligne : le même petit nombre d’étapes pour n = 1 comme pour n = 1 000 000. C’est O(1) ! ⚡", mood: "victory" },
      { text: "Regarde le graphique : la ligne est toute plate. C’est le rêve de tout programmeur.", mood: "clap" },
    ], m);
  },
};

export const BUS: Challenge = {
  id: "go-bus",
  emoji: "🚌",
  title: "Le bus de Mpila",
  goal: "Le bus s’arrête aux arrêts 1 à n ; il ne prend des passagers qu’aux arrêts multiples de 3. Écris multiples_de_3(n) qui compte ces arrêts avec une boucle.",
  lang: "pseudo",
  file: "bus.algo",
  starter: "FONCTION multiples_de_3(n)\n    compteur = 0\n    # parcours les arrêts de 1 à n\n    RETOURNER compteur\nFINFONCTION",
  hint: "POUR i DE 1 A n, puis SI i % 3 == 0 ALORS compteur = compteur + 1 FINSI.",
  solution: "FONCTION multiples_de_3(n)\n    compteur = 0\n    POUR i DE 1 A n\n        SI i % 3 == 0 ALORS\n            compteur = compteur + 1\n        FINSI\n    FINPOUR\n    RETOURNER compteur\nFINFONCTION",
  intro: [{ text: "Le bus passe à chaque arrêt, un par un : c’est le parcours typique en O(n). 🚌", mood: "happy" }],
  judge(code) {
    const t = tester("pseudo", code, ["multiples_de_3(10)", "multiples_de_3(30)", "multiples_de_3(31)", "multiples_de_3(2)"]);
    if (!t.ok) return t.verdict;
    if (t.valeurs.join(" ") !== "3 10 10 0") return rate(`Pour 10 arrêts j’obtiens ${t.valeurs[0]} ; il en faut 3 (les arrêts 3, 6 et 9).`);
    const m = mesurerAppel("pseudo", code, () => "", (n) => `x = multiples_de_3(${n})`, NS);
    return reussi([
      { text: "Exact ! Le bus visite les n arrêts une fois chacun : le nombre d’étapes grandit comme n.", mood: "celebrate" },
      { text: `Mes mesures sur ton code le confirment : ${m?.classe ?? "O(n)"}. Deux fois plus d’arrêts, deux fois plus de travail.`, mood: "idea" },
    ], m);
  },
};

export const POIGNEES: Challenge = {
  id: "go-poignees",
  emoji: "🤝",
  title: "Les poignées de main",
  goal: "À la fête du 15 août, chacun des n invités serre la main de tous les autres, une seule fois. Écris poignees(n) avec DEUX boucles : POUR i DE 1 A n, puis POUR j DE i + 1 A n.",
  lang: "pseudo",
  file: "poignees.algo",
  starter: "FONCTION poignees(n)\n    total = 0\n    POUR i DE 1 A n\n        # une deuxième boucle ici\n    FINPOUR\n    RETOURNER total\nFINFONCTION",
  hint: "Dans la boucle sur i : POUR j DE i + 1 A n … total = total + 1 … FINPOUR.",
  solution: "FONCTION poignees(n)\n    total = 0\n    POUR i DE 1 A n\n        POUR j DE i + 1 A n\n            total = total + 1\n        FINPOUR\n    FINPOUR\n    RETOURNER total\nFINFONCTION",
  intro: [{ text: "Une boucle dans une boucle : chaque tour de la première relance toute la deuxième. Attention aux étapes ! 🤝", mood: "curious" }],
  judge(code) {
    const t = tester("pseudo", code, ["poignees(2)", "poignees(4)", "poignees(10)"]);
    if (!t.ok) return t.verdict;
    if (t.valeurs.join(" ") !== "1 6 45") return rate(`Avec 4 invités j’obtiens ${t.valeurs[1]} poignées ; il en faut 6. La boucle j commence à i + 1 : on ne se serre pas la main à soi-même !`);
    const m = mesurerAppel("pseudo", code, () => "", (n) => `x = poignees(${n})`, NS);
    return reussi([
      { text: "45 poignées pour 10 invités : n × (n − 1) / 2. Avec 1 000 invités, presque 500 000 !", mood: "celebrate" },
      { text: `Ton code est en ${m?.classe ?? "O(n²)"} : deux fois plus d’invités, QUATRE fois plus d’étapes. Regarde la courbe monter…`, mood: "idea" },
    ], m);
  },
};

export const MOITIES: Challenge = {
  id: "go-moities",
  emoji: "✂️",
  title: "Couper en deux",
  goal: "Écris nb_moities(n) qui compte combien de fois on peut diviser n par 2 (avec //) avant d’arriver à 1. Utilise TANT QUE.",
  lang: "pseudo",
  file: "moities.algo",
  starter: "FONCTION nb_moities(n)\n    k = 0\n    # tant que n est plus grand que 1, on le coupe en deux\n    RETOURNER k\nFINFONCTION",
  hint: "TANT QUE n > 1 … n = n // 2 … k = k + 1 … FINTANTQUE",
  solution: "FONCTION nb_moities(n)\n    k = 0\n    TANT QUE n > 1\n        n = n // 2\n        k = k + 1\n    FINTANTQUE\n    RETOURNER k\nFINFONCTION",
  intro: [{ text: "Couper en deux, encore et encore : c’est le secret des algorithmes les plus rapides. ✂️", mood: "idea" }],
  judge(code) {
    const t = tester("pseudo", code, ["nb_moities(1)", "nb_moities(2)", "nb_moities(8)", "nb_moities(100)", "nb_moities(1000000)"]);
    if (!t.ok) return t.verdict;
    if (t.valeurs.join(" ") !== "0 1 3 6 19") return rate(`Pour 8 j’obtiens ${t.valeurs[2]} ; il faut 3 (8 → 4 → 2 → 1). Pour 1, il ne faut rien couper : 0.`);
    const m = mesurerAppel("pseudo", code, () => "", (n) => `x = nb_moities(${n})`, [16, 256, 4096, 65536, 1048576]);
    return reussi([
      { text: "Un million… coupé en deux seulement 19 fois ! Car 2¹⁹ ≈ 1 000 000 : c’est le logarithme, log₂(n).", mood: "victory" },
      { text: `Mesuré sur ton code : ${m?.classe ?? "O(log n)"}. Même avec un milliard, ça ne ferait que 30 tours.`, mood: "clap" },
    ], m);
  },
};

export const CHEF: Challenge = {
  id: "go-chef",
  emoji: "🏆",
  title: "Rends-le rapide",
  goal: "Ce code compte les poignées de main avec deux boucles (O(n²)). Réécris poignees_rapide(n) en O(1), avec la formule n × (n − 1) / 2.",
  lang: "pseudo",
  file: "chef.algo",
  starter: "FONCTION poignees_rapide(n)\n    total = 0\n    POUR i DE 1 A n\n        POUR j DE i + 1 A n\n            total = total + 1\n        FINPOUR\n    FINPOUR\n    RETOURNER total\nFINFONCTION",
  hint: "RETOURNER n * (n - 1) // 2",
  solution: "FONCTION poignees_rapide(n)\n    RETOURNER n * (n - 1) // 2\nFINFONCTION",
  intro: [{ text: "Le défi final : transformer un O(n²) en O(1). C’est ça, le travail d’un vrai ingénieur ! 🏆", mood: "victory" }],
  judge(code) {
    const t = tester("pseudo", code, ["poignees_rapide(2)", "poignees_rapide(10)", "poignees_rapide(1000)"]);
    if (!t.ok) return t.verdict;
    const m = mesurerAppel("pseudo", code, () => "", (n) => `x = poignees_rapide(${n})`, NS);
    if (t.valeurs.join(" ") !== "1 45 499500") return rate(`Pour 10 j’obtiens ${t.valeurs[1]}, il faut 45. Attention : n − 1, pas n + 1.`, "think", m);
    if (aUneBoucle(code)) return rate(`Le résultat est bon, mais ton code est encore en ${m?.classe ?? "O(n²)"}. Plus aucune boucle : juste la formule !`, "crossed", m);
    return reussi([
      { text: "De O(n²) à O(1) ! Pour un million d’invités : de 500 milliards d’étapes à… une poignée. 🤯", mood: "victory" },
      { text: "Tu viens de faire ce que font les meilleurs programmeurs : réfléchir avant de boucler.", mood: "celebrate" },
    ], m);
  },
};

export const PSEUDO_CHALLENGES = [COMPTEUR, GAUSS, BUS, POIGNEES, MOITIES, CHEF];
