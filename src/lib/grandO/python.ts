// Les défis du voyage du grand O en Python (/complexite-python). Même principe que pseudo.ts : un
// départ qui échoue, une solution qui réussit, et la complexité MESURÉE sur le code de l'élève. Ici,
// plusieurs départs donnent le bon résultat mais trop lentement : c'est la complexité qui les refuse.
import type { Challenge } from "../storyChallenges";
import { mesurerAppel, rate, reussi, tester } from "./common";

const NS = [10, 20, 40, 80, 160];
const lent = (classe: string | undefined, but: string) => `Les réponses sont justes… mais ${classe ? `ton code est en ${classe}` : "ton code fait beaucoup trop d’étapes quand la liste grandit"}. Avec 1 million d’éléments, ce serait beaucoup trop long. Objectif : ${but}.`;

export const MOBILE_MONEY: Challenge = {
  id: "gop-mobile",
  emoji: "📱",
  title: "Le répertoire Mobile Money",
  goal: "Écris numero_de(contacts, nom) qui renvoie le numéro de nom dans le dictionnaire contacts, ou \"inconnu\". Pas de boucle : le dictionnaire répond en O(1).",
  lang: "python",
  file: "mobile_money.py",
  starter: 'def numero_de(contacts, nom):\n    for cle in contacts:\n        if cle == nom:\n            return contacts[cle]\n    return "inconnu"',
  hint: 'if nom in contacts: return contacts[nom], puis return "inconnu".',
  solution: 'def numero_de(contacts, nom):\n    if nom in contacts:\n        return contacts[nom]\n    return "inconnu"',
  intro: [{ text: "Ce code fouille tout le répertoire, contact après contact. Un dictionnaire sait faire bien mieux ! 📱", mood: "wink" }],
  judge(code) {
    const t = tester("python", code, [
      'numero_de({"Grâce": "06 11", "Destin": "05 22"}, "Destin")',
      'numero_de({"Grâce": "06 11"}, "Bénie")',
      'numero_de({}, "Junior")',
    ]);
    if (!t.ok) return t.verdict;
    if (t.valeurs.join("|") !== "05 22|inconnu|inconnu") return rate(`Pour Destin j’obtiens « ${t.valeurs[0]} », il faut « 05 22 ». Et pour un nom absent : « inconnu ».`);
    const prep = (n: number) => `d = {}\nfor i in range(${n}):\n    d["c" + str(i)] = i`;
    const m = mesurerAppel("python", code, prep, (n) => `x = numero_de(d, "c${n - 1}")`, NS);
    if (!m || m.classe !== "O(1)") return rate(lent(m?.classe, "O(1), avec « in » sur le dictionnaire"), "crossed", m);
    return reussi([
      { text: "Le dictionnaire va droit au bon tiroir : O(1), qu’il y ait 10 contacts ou 10 millions. 📱", mood: "victory" },
      { text: "Sur une LISTE, « in » doit tout regarder : O(n). Sur un dictionnaire : O(1). Retiens bien ça !", mood: "idea" },
    ], m);
  },
};

export const DEJA_VU: Challenge = {
  id: "gop-dejavu",
  emoji: "👀",
  title: "Le « déjà vu »",
  goal: "Écris a_un_doublon(noms) qui renvoie True si un nom apparaît deux fois. En O(n) : un seul parcours, en notant dans un dictionnaire les noms déjà vus.",
  lang: "python",
  file: "doublons.py",
  starter: "def a_un_doublon(noms):\n    for i in range(len(noms)):\n        for j in range(i + 1, len(noms)):\n            if noms[i] == noms[j]:\n                return True\n    return False",
  hint: "vus = {} ; pour chaque nom : s’il est dans vus → True ; sinon vus[nom] = True. À la fin : False.",
  solution: "def a_un_doublon(noms):\n    vus = {}\n    for nom in noms:\n        if nom in vus:\n            return True\n        vus[nom] = True\n    return False",
  intro: [{ text: "Deux boucles imbriquées : chaque nom est comparé à tous les autres. C’est O(n²). On peut faire bien mieux !", mood: "think" }],
  judge(code) {
    const t = tester("python", code, ['a_un_doublon(["Exaucé", "Grâce", "Exaucé"])', 'a_un_doublon(["Junior", "Bénie"])', "a_un_doublon([])"]);
    if (!t.ok) return t.verdict;
    if (t.valeurs.join(" ") !== "True False False") return rate(`J’obtiens ${t.valeurs.join(", ")} ; il faut True, False, False.`);
    const m = mesurerAppel("python", code, (n) => `l = list(range(${n}))`, () => "x = a_un_doublon(l)", NS);
    if (!m || m.classe !== "O(n)") return rate(lent(m?.classe, "O(n), avec un dictionnaire des noms déjà vus"), "crossed", m);
    return reussi([
      { text: "Un seul parcours, et le dictionnaire se souvient de tout : O(n) au lieu de O(n²) !", mood: "celebrate" },
      { text: "Pour 10 000 noms : 10 000 étapes au lieu de 50 millions. C’est la technique du « déjà vu ».", mood: "idea" },
    ], m);
  },
};

export const BUDGET: Challenge = {
  id: "gop-budget",
  emoji: "🛍️",
  title: "Deux articles pour un budget",
  goal: "Écris deux_articles(prix, budget) : True si deux articles différents coûtent exactement budget à eux deux. En O(n) : pour chaque prix p, as-tu déjà vu budget − p ?",
  lang: "python",
  file: "budget.py",
  starter: "def deux_articles(prix, budget):\n    for i in range(len(prix)):\n        for j in range(i + 1, len(prix)):\n            if prix[i] + prix[j] == budget:\n                return True\n    return False",
  hint: "vus = {} ; pour chaque p : si budget - p est dans vus → True ; puis vus[p] = True.",
  solution: "def deux_articles(prix, budget):\n    vus = {}\n    for p in prix:\n        if budget - p in vus:\n            return True\n        vus[p] = True\n    return False",
  intro: [{ text: "Au marché Total, tu as un billet et tu veux deux articles qui font pile le compte. Encore deux boucles… 🛍️", mood: "curious" }],
  judge(code) {
    const t = tester("python", code, ["deux_articles([500, 1500, 2000], 3500)", "deux_articles([500, 1500], 1000)", "deux_articles([1000, 1000], 2000)", "deux_articles([], 100)"]);
    if (!t.ok) return t.verdict;
    if (t.valeurs.join(" ") !== "True False True False") return rate(`J’obtiens ${t.valeurs.join(", ")} ; il faut True, False, True, False. Attention : un même article ne compte pas deux fois.`);
    const m = mesurerAppel("python", code, (n) => `l = list(range(${n}))`, () => "x = deux_articles(l, -1)", NS);
    if (!m || m.classe !== "O(n)") return rate(lent(m?.classe, "O(n), en cherchant budget − p dans un dictionnaire"), "crossed", m);
    return reussi([
      { text: "Bien joué ! Pour chaque prix, une seule question au dictionnaire : O(n). 🛍️", mood: "victory" },
      { text: "C’est la même idée que le « déjà vu » : échanger un peu de mémoire contre beaucoup de temps.", mood: "idea" },
    ], m);
  },
};

export const BINAIRE: Challenge = {
  id: "gop-binaire",
  emoji: "🔎",
  title: "La recherche binaire",
  goal: "La liste est triée. Écris cherche(liste, x) qui renvoie la position de x, ou -1. En O(log n) : regarde le milieu, puis garde la bonne moitié.",
  lang: "python",
  file: "recherche.py",
  starter: "def cherche(liste, x):\n    for i in range(len(liste)):\n        if liste[i] == x:\n            return i\n    return -1",
  hint: "bas = 0, haut = len(liste) - 1 ; tant que bas <= haut : milieu = (bas + haut) // 2 ; compare liste[milieu] à x.",
  solution: "def cherche(liste, x):\n    bas = 0\n    haut = len(liste) - 1\n    while bas <= haut:\n        milieu = (bas + haut) // 2\n        if liste[milieu] == x:\n            return milieu\n        elif liste[milieu] < x:\n            bas = milieu + 1\n        else:\n            haut = milieu - 1\n    return -1",
  intro: [{ text: "Tu te souviens de « devine le nombre » ? Sur une liste triée, c’est exactement pareil ! 🔎", mood: "idea" }],
  judge(code) {
    const t = tester("python", code, ["cherche([2, 5, 8, 12, 20], 12)", "cherche([2, 5, 8, 12, 20], 2)", "cherche([2, 5, 8, 12, 20], 7)", "cherche([], 3)"]);
    if (!t.ok) return t.verdict;
    if (t.valeurs.join(" ") !== "3 0 -1 -1") return rate(`J’obtiens ${t.valeurs.join(", ")} ; il faut 3, 0, -1, -1 (les positions commencent à 0).`);
    const m = mesurerAppel("python", code, (n) => `l = list(range(${n}))`, (n) => `x = cherche(l, ${n - 1})`, [64, 256, 1024, 4096, 16384]);
    if (!m || m.classe !== "O(log n)" && m.classe !== "O(1)") return rate(lent(m?.classe, "O(log n), en coupant la liste en deux"), "crossed", m);
    return reussi([
      { text: "Dans 16 384 éléments, ta recherche trouve en 14 coups maximum : O(log n) ! 🔎", mood: "victory" },
      { text: "C’est pour ça qu’on trie : une fois triée, une liste se fouille presque instantanément.", mood: "clap" },
    ], m);
  },
};

export const PYTHON_CHALLENGES = [MOBILE_MONEY, DEJA_VU, BUDGET, BINAIRE];
