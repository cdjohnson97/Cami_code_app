// Le parcours Protection (/protection) : 6 chapitres. Repérer un piège dans un vrai message, puis programmer sa propre protection
// en Python. Trois sortes de missions : `pick` (cocher), `sort` (ranger), et `code` (écrire ou réparer une fonction).
// On n'apprend ici qu'à se défendre. Les adresses finissent par .example ou .test : elles n'appartiennent à personne.
// L'interpréteur du cours n'a pas ord(), f"…", texte * nombre, ni les variables globales dans une fonction : n'en demande pas.
// tests/unit/protection.test.ts : chaque départ échoue, chaque solution réussit.
import { fmt, runPython } from "../algoEngine";
import { same, type Value } from "../data/run";
import { judgeQuiz, picked, quizSolution, sorted, type Quiz } from "../quiz";

type Base = { id: string; title: string; text: string[]; hints: string[]; win: string };
export type CodeMission = Base & {
  kind: "code";
  /** La fonction demandée. */
  fn: string;
  starter: string;
  solution: string;
  /** Les essais montrés à l'élève, puis d'autres, pour refuser des réponses recopiées. */
  calls: string[];
  extra: string[];
  /** Des fonctions déjà prêtes, montrées dans l'énoncé. */
  given?: string;
};
export type QuizMission = Base & Quiz;
export type ProtectionMission = CodeMission | QuizMission;
export type ProtectionChapter = { id: string; emoji: string; title: string; intro: string[]; real: string; commands: [cmd: string, what: string][]; missions: ProtectionMission[] };
export const MAX_PROTECTION = 6000;

const ALPHABET = '    alphabet = "abcdefghijklmnopqrstuvwxyz"\n';
const DECALER = `def decaler(lettre, cle):\n${ALPHABET}    if lettre not in alphabet:\n        return lettre\n    return alphabet[(alphabet.find(lettre) + cle) % 26]`;
const DECHIFFRER = `${DECALER}\n\ndef dechiffrer(secret, cle):\n    message = ""\n    for lettre in secret:\n        message = message + decaler(lettre, -cle)\n    return message`;
const EMPREINTE = 'def empreinte(texte):\n    signes = " abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"\n    n = 7\n    for c in texte:\n        n = (n * 131 + signes.find(c) + 2) % 1000003\n    return n';
const DOMAINE = 'def domaine(adresse):\n    return adresse.split("//")[-1].split("/")[0].split("@")[-1]';
const COMPTER = 'def compter_signes(message):\n    signes = ["urgent", "gagné", "code", "bloqué"]\n    total = 0\n    for signe in signes:\n        if signe in message.lower():\n            total = total + 1\n    return total';

export const PROTECTION_CHAPTERS: ProtectionChapter[] = [
  {
    id: "protection-1",
    emoji: "🎣",
    title: "Repérer un message piège",
    intro: [
      "La plupart des vols en ligne ne cassent aucun ordinateur. Quelqu’un envoie un message, se fait passer pour un autre, et attend que tu donnes toi-même ton code ou ton argent. On appelle ça l’hameçonnage.",
      "Ces messages appuient presque toujours sur un bouton : la peur (« ton compte est bloqué »), l’envie (« tu as gagné »), ou l’urgence (« dans dix minutes »). Le but est de t’empêcher de réfléchir.",
      "Le bon réflexe est simple : s’arrêter, puis vérifier par un autre chemin. Tu appelles le numéro que tu connais déjà, jamais celui du message.",
    ],
    real: "Dans la rue, si un inconnu court vers toi en criant « donne vite tes clés, ta maison brûle ! », tu vas d’abord regarder ta maison. En ligne, fais pareil.",
    commands: [
      ["s’arrêter", "l’urgence est le premier signe d’un piège"],
      ["vérifier ailleurs", "appeler le numéro connu, ouvrir soi-même l’application"],
      ["ne jamais donner un code", "aucun vrai agent ne te demande ton code secret"],
      ["message.lower()", "en Python : tout mettre en minuscules avant de chercher un mot"],
      ['"urgent" in message', "en Python : vrai si le mot est dans le texte"],
    ],
    missions: [
      {
        id: "protection-1-1",
        title: "Le téléphone gagné",
        kind: "pick",
        view: "doc",
        docTitle: "SMS reçu à 21 h 40, d’un numéro inconnu",
        text: ["Junior reçoit ce message. Coche chaque ligne qui doit le mettre en garde."],
        items: [
          { t: "Bonjour,", why: "Une simple salutation, comme dans tous les messages." },
          { t: "Félicitations ! Votre numéro a gagné un téléphone neuf.", ok: true, why: "Junior n’a participé à aucun jeu : on ne gagne pas sans jouer." },
          { t: "Répondez dans les 10 minutes, sinon le lot sera donné à un autre.", ok: true, why: "L’urgence sert à empêcher de réfléchir." },
          { t: "Pour la livraison, envoyez d’abord 5 000 FCFA.", ok: true, why: "Un cadeau qu’il faut payer n’est pas un cadeau." },
          { t: "Gardez cette nouvelle pour vous.", ok: true, why: "On demande le secret pour que personne ne prévienne Junior." },
          { t: "Bonne soirée.", why: "Être poli ne prouve rien, mais ce n’est pas un signe de piège non plus." },
        ],
        hints: ["Cherche ce qui presse, ce qui fait rêver, ce qui coûte, et ce qui isole.", "Il y a quatre lignes à cocher."],
        win: "L’envie, l’urgence, l’argent d’avance et le secret : les quatre signes sont là. Un seul suffit déjà pour s’arrêter.",
      },
      {
        id: "protection-1-2",
        title: "Le faux agent",
        kind: "pick",
        view: "cards",
        text: ["Maman Albertine reçoit un appel : « Ici le service Mobile Money. J’ai envoyé de l’argent sur votre compte par erreur. Donnez-moi le code que vous venez de recevoir, je vais l’annuler. »", "Que doit-elle faire ? Coche toutes les bonnes réponses."],
        items: [
          { t: "Raccrocher.", ok: true, why: "On a le droit de raccrocher, même si la personne insiste." },
          { t: "Donner le code, puisque l’argent n’est pas à elle.", why: "Ce code permet justement de vider son compte." },
          { t: "Regarder son solde elle-même, dans son application.", ok: true, why: "Souvent, aucun argent n’est arrivé : le SMS aussi était faux." },
          { t: "Appeler le numéro officiel de l’opérateur.", ok: true, why: "C’est elle qui appelle, avec un numéro qu’elle connaît." },
          { t: "Rappeler le numéro qui vient d’appeler, pour vérifier.", why: "Elle retomberait sur la même personne." },
          { t: "Renvoyer vite l’argent pour ne pas avoir de problème.", why: "Si l’argent n’est jamais arrivé, elle enverrait le sien." },
        ],
        hints: ["Un vrai agent n’a jamais besoin de ton code.", "Vérifier, oui, mais par un autre chemin que celui de l’appel."],
        win: "Un code reçu par SMS, c’est comme une clé : il ne se dit à personne, même pas à quelqu’un qui dit travailler pour l’opérateur.",
      },
      {
        id: "protection-1-3",
        title: "Trop bien écrit",
        kind: "sort",
        cats: ["Bon signe", "Ne prouve rien", "Signe de piège"],
        text: ["Avant, on disait : « un message piège est plein de fautes ». Avec l’intelligence artificielle, c’est fini : elle écrit un message parfait, et imite même une voix.", "Range chaque observation."],
        items: [
          { t: "Le message n’a aucune faute.", cat: 1, why: "N’importe qui peut faire écrire un texte parfait par une intelligence artificielle." },
          { t: "Le logo de la banque est bien dessiné.", cat: 1, why: "Un logo se copie en une seconde." },
          { t: "La voix au téléphone ressemble à celle de ton oncle.", cat: 1, why: "Une voix s’imite avec quelques secondes d’enregistrement. Pose une question que lui seul connaît." },
          { t: "On te demande un mot de passe ou un code.", cat: 2, why: "C’est exactement ce que cherche un voleur." },
          { t: "Tu as appelé toi-même le numéro écrit sur ta carte, et la personne confirme.", cat: 0, why: "Tu as vérifié par un autre chemin : c’est la meilleure preuve." },
          { t: "Le message t’interdit d’en parler à tes parents.", cat: 2, why: "Le secret protège celui qui ment, pas toi." },
        ],
        hints: ["Demande-toi : est-ce qu’un voleur peut facilement fabriquer ça ?", "Un seul élément est un vrai bon signe."],
        win: "L’apparence ne prouve plus rien. Ce qui compte : ce qu’on te demande, et ce que tu as vérifié toi-même.",
      },
      {
        id: "protection-1-4",
        title: "Un détecteur de pièges",
        kind: "code",
        fn: "compter_signes",
        text: ["Programme un premier détecteur. La fonction `compter_signes(message)` renvoie combien de mots de la liste `signes` se trouvent dans le message.", "Attention : « URGENT » et « urgent » doivent compter pareil."],
        starter: 'def compter_signes(message):\n    signes = ["urgent", "gagné", "code", "bloqué"]\n    total = 0\n    \n    return total',
        hints: ["Une boucle `for signe in signes:` regarde chaque mot l’un après l’autre.", "Dans la boucle : `if signe in message.lower():`, puis ajoute 1 à `total`."],
        solution: COMPTER,
        calls: ['compter_signes("Bonjour, on se voit à midi ?")', 'compter_signes("URGENT : votre compte est bloqué")', 'compter_signes("Vous avez gagné ! Envoyez votre code")'],
        extra: ['compter_signes("Code Code Code")', 'compter_signes("Urgent, compte bloqué, donnez le code, vous avez gagné")'],
        win: "Les vrais filtres de messages ont commencé comme ça. Ils se trompent aussi : « rendez-vous urgent chez le dentiste » n’est pas un piège. La machine alerte, toi tu décides.",
      },
      {
        id: "protection-1-5",
        title: "Prévenir la famille",
        kind: "code",
        fn: "alerte",
        text: ["Termine ton détecteur : la fonction `alerte(message)` renvoie un texte.", "Deux signes ou plus : `\"piège probable\"`. Un seul signe : `\"à vérifier\"`. Aucun : `\"rien de suspect\"`.", "La fonction `compter_signes(message)` est déjà prête : appelle-la."],
        given: COMPTER,
        starter: "def alerte(message):\n    n = compter_signes(message)\n    ",
        hints: ["Commence par le cas le plus grave : `if n >= 2:`.", "Chaque cas se termine par `return` et son texte."],
        solution: 'def alerte(message):\n    n = compter_signes(message)\n    if n >= 2:\n        return "piège probable"\n    if n == 1:\n        return "à vérifier"\n    return "rien de suspect"',
        calls: ['alerte("Urgent : donnez votre code")', 'alerte("Rendez-vous urgent chez le dentiste")', 'alerte("Bon anniversaire Grâce !")'],
        extra: ['alerte("gagné urgent code bloqué")', 'alerte("Quel est le code du portail ?")'],
        win: "« Rien de suspect » ne veut pas dire « sûr » : ton programme ne connaît que quatre mots. Un bon outil dit aussi ce qu’il ne sait pas.",
      },
    ],
  },
  {
    id: "protection-2",
    emoji: "🔗",
    title: "Lire une adresse",
    intro: [
      "Un faux site peut ressembler au vrai au pixel près. La seule chose qu’il ne peut pas copier, c’est son adresse.",
      "Dans `https://compte.banque-fleuve.example/aide`, ce qui compte est entre `//` et le premier `/`. On appelle ça le domaine, et il se lit de droite à gauche : `.example`, puis `banque-fleuve`, puis `compte`.",
      "Donc `banque-fleuve.example.gagner.test` n’appartient pas à la banque : en partant de la droite, le propriétaire est `gagner.test`. Le reste est un déguisement.",
    ],
    real: "Une adresse, c’est comme « le cousin du voisin du ministre ». Le mot « ministre » y est, mais tu parles bien au cousin.",
    commands: [
      ['adresse.split("//")', "coupe le texte en morceaux, à chaque //"],
      ["morceaux[1]", "le deuxième morceau"],
      ["morceaux[-1]", "le dernier morceau"],
      ['domaine.endswith(".example")', "vrai si le texte se termine ainsi"],
      ['texte.replace("0", "o")', "remplace un signe par un autre"],
    ],
    missions: [
      {
        id: "protection-2-1",
        title: "Qui est derrière ?",
        kind: "sort",
        cats: ["La vraie banque", "Quelqu’un d’autre"],
        text: ["Le site de la Banque du Fleuve est `banque-fleuve.example`. À qui appartient chaque adresse ?"],
        items: [
          { t: "https://banque-fleuve.example/connexion", cat: 0, why: "Le domaine est exactement le bon ; /connexion est une page du site." },
          { t: "https://banque-fleuve.example.gagner.test", cat: 1, why: "De droite à gauche, le propriétaire est gagner.test." },
          { t: "https://aide.banque-fleuve.example", cat: 0, why: "Ce qui est à gauche du domaine est créé par la banque elle-même." },
          { t: "https://banque-fleuve-securite.example", cat: 1, why: "Le tiret colle les mots : c’est un tout autre nom, que n’importe qui peut acheter." },
          { t: "https://gagner.test/banque-fleuve.example", cat: 1, why: "Le nom de la banque est après le premier / : ce n’est qu’une page de gagner.test." },
          { t: "https://banque-f1euve.example", cat: 1, why: "Regarde bien : un chiffre 1 remplace la lettre l." },
        ],
        hints: ["Garde seulement ce qui est entre // et le premier /.", "Lis ensuite de droite à gauche. Un tiret ne sépare pas : seul le point sépare."],
        win: "Tu sais lire une adresse mieux que beaucoup d’adultes. Sur un téléphone, appuie longtemps sur un lien pour la voir avant d’ouvrir.",
      },
      {
        id: "protection-2-2",
        title: "Extraire le domaine",
        kind: "code",
        fn: "domaine",
        text: ["Écris `domaine(adresse)` : elle renvoie ce qui est entre `//` et le `/` suivant.", "Exemple : `https://aide.banque-fleuve.example/carte/perdue` donne `aide.banque-fleuve.example`."],
        starter: "def domaine(adresse):\n    ",
        hints: ['Coupe d’abord sur les deux barres : `suite = adresse.split("//")[1]`.', 'Coupe ensuite sur une barre, et garde le premier morceau : `suite.split("/")[0]`.'],
        solution: 'def domaine(adresse):\n    suite = adresse.split("//")[1]\n    return suite.split("/")[0]',
        calls: ['domaine("https://banque-fleuve.example/connexion")', 'domaine("https://aide.banque-fleuve.example/carte/perdue")', 'domaine("https://gagner.test/banque-fleuve.example")'],
        extra: ['domaine("http://marche.test")', 'domaine("https://a.b.c.example/x/y/z")'],
        win: "Ton programme ne se laisse plus distraire par la fin de l’adresse.",
      },
      {
        id: "protection-2-3",
        title: "Le contrôle trop gentil",
        kind: "code",
        fn: "est_officiel",
        text: ["Une intelligence artificielle a écrit ce contrôle. Il marche avec la vraie banque… et laisse aussi passer les voleurs.", "Répare `est_officiel(domaine)` : elle renvoie `True` seulement pour `banque-fleuve.example` et ce qui se termine par `.banque-fleuve.example`."],
        starter: 'def est_officiel(domaine):\n    if "banque-fleuve.example" in domaine:\n        return True\n    return False',
        hints: ["`in` cherche n’importe où dans le texte. Il faut regarder le texte entier, ou sa fin.", 'Deux cas à accepter : `domaine == "banque-fleuve.example"`, ou `domaine.endswith(".banque-fleuve.example")`.', "Le point devant est important : sans lui, `faux-banque-fleuve.example` passerait."],
        solution: 'def est_officiel(domaine):\n    if domaine == "banque-fleuve.example":\n        return True\n    return domaine.endswith(".banque-fleuve.example")',
        calls: ['est_officiel("banque-fleuve.example")', 'est_officiel("aide.banque-fleuve.example")', 'est_officiel("banque-fleuve.example.gagner.test")', 'est_officiel("faux-banque-fleuve.example")'],
        extra: ['est_officiel("gagner.test")', 'est_officiel("a.b.banque-fleuve.example")', 'est_officiel("banque-fleuve.example.test")'],
        win: "Cette erreur existe dans de vrais logiciels. Le code tournait et les premiers essais étaient bons : il fallait essayer aussi ce que ferait un voleur.",
      },
      {
        id: "protection-2-4",
        title: "Le piège de l’arobase",
        kind: "code",
        fn: "domaine",
        text: ["Encore une ruse : `https://banque-fleuve.example@gagner.test/`. Tout ce qui est avant `@` est ignoré par le navigateur : on arrive sur `gagner.test` !", "Améliore `domaine(adresse)` pour qu’elle renvoie le vrai domaine, avec ou sans arobase."],
        starter: 'def domaine(adresse):\n    suite = adresse.split("//")[1]\n    return suite.split("/")[0]',
        hints: ['Coupe le résultat sur `"@"`.', "Le vrai domaine est le dernier morceau : `[-1]`. Sans arobase, il n’y a qu’un morceau, et c’est aussi le dernier."],
        solution: 'def domaine(adresse):\n    suite = adresse.split("//")[1]\n    nom = suite.split("/")[0]\n    return nom.split("@")[-1]',
        calls: ['domaine("https://banque-fleuve.example@gagner.test/")', 'domaine("https://banque-fleuve.example/aide")'],
        extra: ['domaine("https://a@b@piege.test/x")', 'domaine("https://marche.test/@albertine")'],
        win: "Une arobase dans une adresse web est très rare : si tu en vois une avant le premier /, n’ouvre pas.",
      },
      {
        id: "protection-2-5",
        title: "Les sosies",
        kind: "code",
        fn: "est_sosie",
        text: ["Un voleur remplace une lettre par un chiffre qui lui ressemble : `0` pour `o`, `1` pour `l`, `3` pour `e`.", "Écris `est_sosie(domaine, officiel)` : elle renvoie `True` si le domaine n’est pas le bon, mais le devient quand on remet les lettres."],
        starter: "def est_sosie(domaine, officiel):\n    ",
        hints: ['Range le nom corrigé dans une variable : `net = domaine.replace("0", "o")`, puis continue avec les deux autres.', "Il faut deux choses à la fois : `domaine != officiel and net == officiel`."],
        solution: 'def est_sosie(domaine, officiel):\n    net = domaine.replace("0", "o").replace("1", "l").replace("3", "e")\n    return domaine != officiel and net == officiel',
        calls: ['est_sosie("banque-f1euve.example", "banque-fleuve.example")', 'est_sosie("banque-fleuve.example", "banque-fleuve.example")', 'est_sosie("ec0le.example", "ecole.example")', 'est_sosie("marche.test", "ecole.example")'],
        extra: ['est_sosie("3c013.example", "ecole.example")', 'est_sosie("ecole2.example", "ecole.example")'],
        win: "Les navigateurs font ce contrôle, avec des milliers de signes venus de tous les alphabets. Le plus sûr reste de taper l’adresse soi-même, ou d’utiliser ses favoris.",
      },
    ],
  },
  {
    id: "protection-3",
    emoji: "🔑",
    title: "Un mot de passe solide",
    intro: [
      "Un voleur ne tape pas tes mots de passe un par un : son ordinateur en essaie des milliards par seconde. Il commence par les plus connus, puis ceux déjà volés ailleurs, puis toutes les combinaisons.",
      "Ce qui le bloque, c’est surtout la longueur. `Kya2026!` paraît compliqué, mais il est court. Quatre ou cinq mots au hasard, comme `piment tortue nuage guitare`, sont bien plus solides, et faciles à retenir.",
      "Deux autres règles : un mot de passe différent par compte, et une double vérification (un code en plus) sur les comptes importants, d’abord ta boîte mail.",
    ],
    real: "Un cadenas à trois chiffres : mille essais. À quatre chiffres : dix mille. Un seul chiffre de plus, et le voleur travaille dix fois plus longtemps.",
    commands: [
      ["len(mot)", "le nombre de signes d’un texte"],
      ["mot in connus", "vrai si le mot est dans la liste"],
      ["26 ** 4", "26 × 26 × 26 × 26 : toutes les combinaisons de 4 lettres"],
      ["a // b", "la division, sans les chiffres après la virgule"],
      ["mots.count(x)", "combien de fois x est dans la liste"],
    ],
    missions: [
      {
        id: "protection-3-1",
        title: "Solide ou pas ?",
        kind: "sort",
        cats: ["Se devine vite", "Solide"],
        text: ["Mets-toi à la place d’un voleur très patient, avec un ordinateur rapide. Range ces mots de passe."],
        items: [
          { t: "azerty123", cat: 0, why: "Il est dans toutes les listes de mots de passe connus." },
          { t: "Junior2012", cat: 0, why: "Un prénom et une année : ça se lit sur un profil." },
          { t: "piment tortue nuage guitare", cat: 1, why: "Long, et les mots n’ont aucun rapport entre eux." },
          { t: "P@ssw0rd!", cat: 0, why: "Remplacer a par @ est la première chose qu’essaie un programme." },
          { t: "Kx7!", cat: 0, why: "Des signes variés, mais quatre seulement : quelques millisecondes." },
          { t: "vélo-orage-22-manioc-lune", cat: 1, why: "Long et sans logique : très difficile à trouver." },
        ],
        hints: ["Regarde d’abord la longueur.", "Un prénom, une date ou un mot célèbre ne protège pas, même avec un signe bizarre."],
        win: "Long et sans rapport avec toi : voilà la recette. Et bien sûr, n’utilise pas les exemples de cette page !",
      },
      {
        id: "protection-3-2",
        title: "La règle qui se trompe",
        kind: "code",
        fn: "est_solide",
        text: ["Voici la règle écrite par une intelligence artificielle : une majuscule et huit signes. Elle accepte `Password1` et refuse `piment tortue nuage guitare`. C’est le monde à l’envers !", "Répare `est_solide(mot, connus)` : le mot doit avoir au moins 14 signes, et ne pas être dans la liste `connus`. Plus besoin de majuscule."],
        starter: "def est_solide(mot, connus):\n    if mot == mot.lower():\n        return False\n    return len(mot) >= 8",
        hints: ["Enlève le test de la majuscule.", "Un mot connu est refusé tout de suite : `if mot in connus: return False`, sur deux lignes.", "Il reste à vérifier la longueur."],
        solution: "def est_solide(mot, connus):\n    if mot in connus:\n        return False\n    return len(mot) >= 14",
        calls: ['est_solide("Password1", ["azerty", "Password1"])', 'est_solide("piment tortue nuage guitare", ["azerty", "Password1"])', 'est_solide("motdepassemotdepasse", ["motdepassemotdepasse"])'],
        extra: ['est_solide("Abcdefgh1!", [])', 'est_solide("quatorze signe", [])', 'est_solide("treize signes", [])'],
        win: "Les spécialistes conseillent la même chose aujourd’hui : la longueur et une liste de mots interdits, plutôt que des règles compliquées.",
      },
      {
        id: "protection-3-3",
        title: "Combien de jours ?",
        kind: "code",
        fn: "jours",
        text: ["Calcule la résistance d’un mot de passe. Un ordinateur essaie dix milliards de combinaisons par seconde, et une journée dure 86 400 secondes.", "Écris `jours(signes, longueur)` : `signes` est le nombre de signes possibles (26 pour les minuscules, 94 pour tout le clavier). Renvoie le nombre de jours entiers pour tout essayer."],
        starter: "def jours(signes, longueur):\n    combinaisons = \n    par_jour = 10000000000 * 86400\n    return ",
        hints: ["Une puissance s’écrit `signes ** longueur`.", "Divise par `par_jour` avec `//` pour garder un nombre entier."],
        solution: "def jours(signes, longueur):\n    combinaisons = signes ** longueur\n    par_jour = 10000000000 * 86400\n    return combinaisons // par_jour",
        calls: ["jours(94, 8)", "jours(26, 12)", "jours(26, 16)"],
        extra: ["jours(10, 4)", "jours(94, 10)"],
        win: "Huit signes très compliqués : une semaine. Seize petites lettres au hasard : plus de cent mille ans. La longueur gagne.",
      },
      {
        id: "protection-3-4",
        title: "La même clé partout",
        kind: "code",
        fn: "reutilises",
        text: ["Si un petit site se fait voler ses mots de passe, le voleur les essaie aussitôt partout ailleurs.", "Écris `reutilises(comptes)` : `comptes` est un dictionnaire, du nom du compte vers son mot de passe. Renvoie la liste des comptes dont le mot de passe sert aussi ailleurs, dans le même ordre."],
        starter: "def reutilises(comptes):\n    mots = comptes.values()\n    liste = []\n    \n    return liste",
        hints: ["Parcours les comptes : `for nom in comptes.keys():`.", "`mots.count(comptes[nom])` dit combien de fois ce mot de passe apparaît. S’il apparaît plus d’une fois, ajoute `nom` à la liste."],
        solution: "def reutilises(comptes):\n    mots = comptes.values()\n    liste = []\n    for nom in comptes.keys():\n        if mots.count(comptes[nom]) > 1:\n            liste.append(nom)\n    return liste",
        calls: ['reutilises({"mail": "lune", "jeu": "soleil", "école": "lune"})', 'reutilises({"mail": "a", "jeu": "b"})'],
        extra: ['reutilises({"w": "1", "x": "2", "y": "1", "z": "2", "v": "3"})', "reutilises({})"],
        win: "C’est ce que fait un gestionnaire de mots de passe : il en invente un différent par compte, et les retient pour toi. Un carnet rangé à la maison marche aussi.",
      },
      {
        id: "protection-3-5",
        title: "La deuxième serrure",
        kind: "pick",
        view: "cards",
        text: ["Avec la double vérification, il faut ton mot de passe et un code qui change, reçu sur ton téléphone ou donné par une application.", "Coche ce qui est vrai."],
        items: [
          { t: "Un voleur qui a mon mot de passe reste dehors.", ok: true, why: "Il lui manque le code : c’est tout l’intérêt." },
          { t: "Il faut commencer par protéger sa boîte mail.", ok: true, why: "Avec ta boîte mail, on peut changer tous tes autres mots de passe." },
          { t: "Je peux lire le code à quelqu’un du service client.", why: "Jamais. Le code protège ton compte, même contre un faux agent." },
          { t: "Je dois garder les codes de secours en lieu sûr.", ok: true, why: "Ils servent si tu perds ton téléphone." },
          { t: "Je peux maintenant utiliser azerty partout.", why: "Deux serrures valent mieux qu’une, mais pas si la première est ouverte." },
          { t: "Si je reçois un code que je n’ai pas demandé, quelqu’un a peut-être mon mot de passe.", ok: true, why: "Ne donne le code à personne, et change ton mot de passe." },
        ],
        hints: ["Il y a quatre phrases vraies.", "Souviens-toi du faux agent du premier chapitre."],
        win: "Ce soir, active la double vérification sur ta boîte mail. C’est cinq minutes, et c’est la protection la plus utile de tout ce chapitre.",
      },
    ],
  },
  {
    id: "protection-4",
    emoji: "🕵️",
    title: "Écrire en secret",
    intro: [
      "Chiffrer, c’est transformer un message pour que seule la personne qui a la clé puisse le lire. Tes messages, tes paiements et ce site sont chiffrés.",
      "On commence par un code vieux de deux mille ans : celui de Jules César. Chaque lettre avance de quelques places dans l’alphabet. Avec la clé 3, `a` devient `d`, et `z` revient au début : `c`.",
      "Tu vas l’écrire… puis le casser. C’est la meilleure façon de comprendre pourquoi les vrais codes sont bien plus compliqués, et pourquoi on n’invente jamais le sien pour protéger de vraies données.",
    ],
    real: "Un cadenas dont tout le monde connaît la marque, mais dont toi seul as la clé : un bon code marche comme ça. Le secret, c’est la clé, pas la méthode.",
    commands: [
      ["alphabet.find(lettre)", "la place de la lettre (a est à la place 0)"],
      ["alphabet[3]", "la lettre à la place 3, donc d"],
      ["(place + cle) % 26", "après z, on revient à a"],
      ["secret = secret + lettre", "ajoute une lettre à la fin d’un texte"],
      ["for cle in range(26):", "essaie toutes les clés, de 0 à 25"],
    ],
    missions: [
      {
        id: "protection-4-1",
        title: "Décaler une lettre",
        kind: "code",
        fn: "decaler",
        text: ["Écris `decaler(lettre, cle)` : elle renvoie la lettre située `cle` places plus loin. Après `z`, on revient à `a`.", "Si le signe n’est pas une lettre de l’alphabet (une espace, un point), renvoie-le sans le changer."],
        starter: `def decaler(lettre, cle):\n${ALPHABET}    `,
        hints: ["D’abord le cas simple : `if lettre not in alphabet:`, puis `return lettre`.", "`place = alphabet.find(lettre)` donne sa place.", "La nouvelle place est `(place + cle) % 26`. Il reste à prendre la lettre qui s’y trouve."],
        solution: DECALER,
        calls: ['decaler("a", 3)', 'decaler("z", 3)', 'decaler(" ", 5)'],
        extra: ['decaler("k", 13)', 'decaler("y", 27)', 'decaler("d", -3)', 'decaler("!", 1)'],
        win: "Le `% 26` fait tourner l’alphabet comme une roue. Tu le retrouveras partout : heures, jours de la semaine, tours de jeu.",
      },
      {
        id: "protection-4-2",
        title: "Chiffrer un message",
        kind: "code",
        fn: "chiffrer",
        text: ["Écris `chiffrer(message, cle)` : elle renvoie tout le message, avec chaque lettre décalée.", "Ta fonction `decaler(lettre, cle)` est déjà prête : appelle-la pour chaque lettre."],
        given: DECALER,
        starter: 'def chiffrer(message, cle):\n    secret = ""\n    \n    return secret',
        hints: ["Parcours le message : `for lettre in message:`.", "À chaque tour : `secret = secret + decaler(lettre, cle)`."],
        solution: 'def chiffrer(message, cle):\n    secret = ""\n    for lettre in message:\n        secret = secret + decaler(lettre, cle)\n    return secret',
        calls: ['chiffrer("mbote kya", 3)', 'chiffrer("rendez-vous au fleuve", 7)'],
        extra: ['chiffrer("", 4)', 'chiffrer("xyz", 1)'],
        win: "Envoie un message chiffré à un ami, et donne-lui la clé autrement : de vive voix, par exemple. Une clé envoyée avec le message ne sert à rien.",
      },
      {
        id: "protection-4-3",
        title: "Lire le secret",
        kind: "code",
        fn: "dechiffrer",
        text: ["Tu connais la clé : écris `dechiffrer(secret, cle)`, qui retrouve le message de départ.", "`decaler` est toujours prête."],
        given: DECALER,
        starter: 'def dechiffrer(secret, cle):\n    message = ""\n    \n    return message',
        hints: ["Pour revenir en arrière, il faut décaler dans l’autre sens.", "`decaler(lettre, -cle)` recule de `cle` places."],
        solution: 'def dechiffrer(secret, cle):\n    message = ""\n    for lettre in secret:\n        message = message + decaler(lettre, -cle)\n    return message',
        calls: ['dechiffrer("pervh nbd", 3)', 'dechiffrer("ylukle-cvbz", 7)'],
        extra: ['dechiffrer("abc", 1)', 'dechiffrer("mbote", 0)'],
        win: "La même clé ferme et ouvre : c’est un chiffrement symétrique. Les messageries modernes échangent leurs clés avec une autre famille de codes, à deux clés.",
      },
      {
        id: "protection-4-4",
        title: "Casser le code de César",
        kind: "code",
        fn: "casser",
        text: ["Et sans la clé ? Il n’y en a que 26 : essaie-les toutes.", "Écris `casser(secret, mot)` : elle renvoie la clé pour laquelle le message déchiffré contient `mot`. Si aucune ne marche, renvoie `-1`.", "Ta fonction `dechiffrer(secret, cle)` est prête."],
        given: DECHIFFRER,
        starter: "def casser(secret, mot):\n    for cle in range(26):\n        \n    return -1",
        hints: ["Dans la boucle, déchiffre avec la clé essayée : `dechiffrer(secret, cle)`.", "Si `mot` est dans le résultat, renvoie `cle` tout de suite."],
        solution: "def casser(secret, mot):\n    for cle in range(26):\n        if mot in dechiffrer(secret, cle):\n            return cle\n    return -1",
        calls: ['casser("erqmrxu nbd", "bonjour")', 'casser("ylukle-cvbz", "rendez")', 'casser("abc", "bonjour")'],
        extra: ['casser("mbote junior", "junior")', 'casser("lzmcza", "mandat")', 'casser("lzmfty", "mangue")'],
        win: "Vingt-six essais, et le secret tombe. Un vrai code, comme AES, a tellement de clés que tous les ordinateurs du monde réunis n’en viendraient pas à bout.",
      },
      {
        id: "protection-4-5",
        title: "Le site qui ne sait pas",
        kind: "code",
        fn: "connexion",
        text: ["Un bon site ne garde pas ton mot de passe. Il garde une empreinte : un nombre calculé à partir du mot, qui ne permet pas de revenir en arrière.", "Écris `connexion(essai, gardee)` : `gardee` est l’empreinte enregistrée. Renvoie `True` si l’essai a la même empreinte.", "La fonction `empreinte(texte)` est prête (une version simplifiée, pour apprendre)."],
        given: EMPREINTE,
        starter: "def connexion(essai, gardee):\n    return essai == gardee",
        hints: ["On ne compare pas le mot à l’empreinte, mais deux empreintes entre elles.", "Calcule `empreinte(essai)`."],
        solution: "def connexion(essai, gardee):\n    return empreinte(essai) == gardee",
        calls: ['connexion("piment tortue", empreinte("piment tortue"))', 'connexion("Piment tortue", empreinte("piment tortue"))'],
        extra: ['connexion("lune", empreinte("soleil"))', 'connexion("fleuve 7", empreinte("fleuve 7"))'],
        win: "Si un site peut te renvoyer ton mot de passe par mail, c’est qu’il le garde en clair : méfie-toi. KyaCode, lui, ne garde qu’une empreinte.",
      },
      {
        id: "protection-4-6",
        title: "Ce que dit le cadenas",
        kind: "sort",
        cats: ["Vrai", "Faux"],
        text: ["Quand une adresse commence par `https`, la liaison entre toi et le site est chiffrée. Le navigateur montre parfois un cadenas. Que faut-il en conclure ?"],
        items: [
          { t: "Le voisin sur le même wifi ne peut pas lire ce que j’écris sur la page.", cat: 0, why: "Le texte est chiffré avant de quitter ton appareil." },
          { t: "Le site est honnête.", cat: 1, why: "Un voleur aussi obtient un cadenas, gratuitement, en quelques minutes." },
          { t: "Je dois quand même lire l’adresse.", cat: 0, why: "Le cadenas dit que la liaison est privée, pas avec qui tu parles vraiment." },
          { t: "Sans https, je ne dois rien taper d’important.", cat: 0, why: "Tout pourrait être lu en chemin." },
          { t: "Mon appareil ne peut plus attraper de virus.", cat: 1, why: "Un fichier dangereux arrive très bien par une liaison chiffrée." },
        ],
        hints: ["Le cadenas protège le chemin, pas la destination.", "Trois phrases sont vraies."],
        win: "Une enveloppe bien fermée protège la lettre. Elle ne dit pas si la personne qui la reçoit est honnête.",
      },
    ],
  },
  {
    id: "protection-5",
    emoji: "🧍🏾",
    title: "Protéger ses données et soi-même",
    intro: [
      "Une donnée personnelle, c’est tout ce qui permet de te reconnaître : ton nom, ta photo, ton numéro, mais aussi ton école et l’heure où tu en sors. Seules, ces informations semblent petites. Réunies, elles racontent ta vie.",
      "La règle des programmeurs vaut pour tout le monde : ne donne, et ne garde, que ce qui est nécessaire. Ce qui n’existe pas ne peut pas être volé.",
      "Il arrive aussi qu’on se fasse avoir, ou que des gens soient méchants en ligne. Ce n’est jamais une honte, et on ne règle pas ça seul : on en parle à un adulte de confiance.",
    ],
    real: "Tu ne colles pas ton adresse, ton emploi du temps et la photo de ta clé sur la porte du marché. Un profil public, c’est cette porte.",
    commands: [
      ["numero[-2:]", "les deux derniers signes d’un texte"],
      ["len(numero) - 2", "combien il en reste avant"],
      ['fiche["note"]', "une valeur d’un dictionnaire"],
      ['{"note": 12}', "un nouveau dictionnaire, avec une seule information"],
      ["liste.append(x)", "ajoute x à la fin de la liste"],
    ],
    missions: [
      {
        id: "protection-5-1",
        title: "Le profil trop bavard",
        kind: "pick",
        view: "doc",
        docTitle: "Profil public de Merveille, 13 ans",
        text: ["Tout le monde peut lire ce profil. Coche les lignes qu’il vaut mieux retirer."],
        items: [
          { t: "Pseudo : Étoile_du_fleuve", why: "Un pseudo qui ne dit pas ton nom : c’est parfait." },
          { t: "Collège de Moungali, classe de 5e B", ok: true, why: "On sait où te trouver." },
          { t: "J’adore le dessin et les mangues.", why: "Un goût ne permet pas de te retrouver." },
          { t: "Je rentre seule à pied tous les soirs à 17 h.", ok: true, why: "Un inconnu saurait quand et où te croiser." },
          { t: "Mon numéro : 06 000 00 00", ok: true, why: "Ton numéro se donne en privé, à des gens que tu connais." },
          { t: "Toute la famille part deux semaines à Pointe-Noire !", ok: true, why: "Cela annonce une maison vide. Raconte le voyage au retour." },
          { t: "Ma chanson préférée du moment : la rumba de mon grand-père.", why: "Aucun risque ici." },
        ],
        hints: ["Demande-toi : est-ce que ça aide un inconnu à me trouver, me joindre ou entrer chez moi ?", "Il y a quatre lignes à retirer."],
        win: "Avant de publier, imagine que ta phrase est écrite sur un mur de la ville. Si ça te gêne, garde-la pour tes amis.",
      },
      {
        id: "protection-5-2",
        title: "L’appli curieuse",
        kind: "sort",
        cats: ["Normal", "À refuser"],
        text: ["Une application demande des autorisations. Pour chacune : en a-t-elle vraiment besoin ?"],
        items: [
          { t: "Une lampe de poche veut lire tes contacts.", cat: 1, why: "Allumer une lampe ne demande aucun contact : elle veut les revendre." },
          { t: "Une carte veut ta position pendant que tu l’utilises.", cat: 0, why: "Elle en a besoin pour te guider. « Pendant l’utilisation » suffit." },
          { t: "Un jeu de cartes veut ton micro en permanence.", cat: 1, why: "Rien dans le jeu ne l’explique." },
          { t: "Une appli d’appels vidéo veut la caméra.", cat: 0, why: "Sans caméra, pas d’appel vidéo." },
          { t: "Une calculatrice veut lire tes SMS.", cat: 1, why: "Tes codes secrets arrivent par SMS." },
        ],
        hints: ["Relie chaque demande au travail de l’application.", "Refuser ne casse rien : tu pourras toujours accepter plus tard."],
        win: "Va voir les autorisations de ton téléphone, dans les réglages. Tu auras sûrement une surprise.",
      },
      {
        id: "protection-5-3",
        title: "Masquer un numéro",
        kind: "code",
        fn: "masquer",
        text: ["Un reçu ne doit pas montrer un numéro entier. Écris `masquer(numero)` : chaque chiffre devient `*`, sauf les deux derniers.", "`066123478` devient `*******78`."],
        starter: 'def masquer(numero):\n    etoiles = ""\n    \n    return etoiles + numero[-2:]',
        hints: ["Il faut `len(numero) - 2` étoiles.", 'Une boucle `for i in range(len(numero) - 2):` ajoute une étoile à chaque tour : `etoiles = etoiles + "*"`.'],
        solution: 'def masquer(numero):\n    etoiles = ""\n    for i in range(len(numero) - 2):\n        etoiles = etoiles + "*"\n    return etoiles + numero[-2:]',
        calls: ['masquer("066123478")', 'masquer("12345")'],
        extra: ['masquer("42")', 'masquer("4970123412341234")'],
        win: "On peut encore reconnaître son numéro, sans que les autres puissent s’en servir. Regarde un vrai ticket de carte : c’est la même idée.",
      },
      {
        id: "protection-5-4",
        title: "Seulement le nécessaire",
        kind: "code",
        fn: "sans_identite",
        text: ["Le collège veut publier les notes pour calculer une moyenne. Le fichier contient aussi les noms et les téléphones !", "Écris `sans_identite(eleves)` : elle renvoie une nouvelle liste où chaque fiche ne garde que `classe` et `note`."],
        starter: 'def sans_identite(eleves):\n    propres = []\n    for e in eleves:\n        propres.append(e)\n    return propres',
        hints: ["Pour l’instant, la fiche entière est recopiée.", 'Fabrique une petite fiche : `{"classe": e["classe"], "note": e["note"]}`.', "Il vaut mieux choisir ce qu’on garde que lister ce qu’on enlève : on n’oublie rien."],
        solution: 'def sans_identite(eleves):\n    propres = []\n    for e in eleves:\n        propres.append({"classe": e["classe"], "note": e["note"]})\n    return propres',
        calls: ['sans_identite([{"nom": "Grâce", "tel": "0601", "classe": "5B", "note": 14}])'],
        extra: ['sans_identite([{"nom": "Destin", "tel": "0602", "classe": "4A", "note": 9, "adresse": "Bacongo"}, {"nom": "Bénie", "tel": "0603", "classe": "5B", "note": 17}])', "sans_identite([])"],
        win: "Choisir ce qu’on garde est plus sûr qu’enlever ce qui gêne. Attention tout de même : s’il n’y a qu’un élève en 4A, tout le monde sait encore de qui on parle.",
      },
      {
        id: "protection-5-5",
        title: "Compte piraté : les bons gestes",
        kind: "pick",
        view: "cards",
        text: ["Exaucé découvre que son compte envoie des messages bizarres à ses amis. Coche ce qu’il doit faire maintenant."],
        items: [
          { t: "Changer son mot de passe, depuis un appareil sûr.", ok: true, why: "Le voleur perd l’accès." },
          { t: "Déconnecter tous les autres appareils dans les réglages.", ok: true, why: "Sinon le voleur peut rester connecté, même avec un nouveau mot de passe." },
          { t: "Prévenir ses amis de ne pas cliquer.", ok: true, why: "Le piège s’arrête là." },
          { t: "Attendre quelques jours, ça va passer.", why: "Chaque heure compte : le voleur en profite." },
          { t: "Changer aussi le mot de passe des comptes qui avaient le même.", ok: true, why: "Le voleur va les essayer." },
          { t: "Payer quelqu’un sur internet qui promet de récupérer le compte.", why: "C’est très souvent un deuxième piège." },
          { t: "En parler à un adulte de confiance.", ok: true, why: "Surtout si de l’argent ou des photos sont en jeu." },
        ],
        hints: ["Il faut fermer la porte, prévenir, et vérifier les autres portes.", "Cinq gestes sont bons."],
        win: "Se faire pirater arrive même aux spécialistes. Ce qui compte, c’est d’agir vite et de ne pas rester seul.",
      },
      {
        id: "protection-5-6",
        title: "Quand quelqu’un fait mal",
        kind: "pick",
        view: "cards",
        text: ["Un inconnu menace Bénie : si elle ne paie pas, il publiera une photo d’elle. Que lui conseilles-tu ?"],
        items: [
          { t: "Ne pas payer.", ok: true, why: "Celui qui est payé une fois revient toujours." },
          { t: "Garder des captures d’écran.", ok: true, why: "Ce sont des preuves pour la police et pour le site." },
          { t: "Bloquer et signaler le compte.", ok: true, why: "Après les captures, on coupe le contact." },
          { t: "En parler tout de suite à un adulte de confiance.", ok: true, why: "Parent, prof, grande sœur : elle n’a rien fait de mal, et n’a pas à porter ça seule." },
          { t: "Tout effacer et n’en parler à personne.", why: "Les preuves disparaissent, et le silence aide celui qui menace." },
          { t: "Répondre par des menaces.", why: "Cela relance la dispute et peut se retourner contre elle." },
        ],
        hints: ["Des preuves, du silence face à lui, et de l’aide autour d’elle.", "Quatre conseils sont bons."],
        win: "Le coupable, c’est toujours celui qui menace. Si cela t’arrive, ou arrive à un ami, parles-en aujourd’hui à un adulte en qui tu as confiance.",
      },
    ],
  },
  {
    id: "protection-6",
    emoji: "🛡️",
    title: "Défendre son programme",
    intro: [
      "Maintenant, c’est toi qui écris les programmes que les autres utilisent. La première règle : ne fais jamais confiance à ce qui vient de dehors. Un nombre peut être négatif, un texte peut être vide ou énorme.",
      "Une intelligence artificielle écrit vite du code qui marche… quand tout le monde est gentil. Ton travail est de te demander : « et si quelqu’un le fait exprès ? »",
      "Les bonnes protections sont souvent courtes : refuser ce qui est impossible, limiter le nombre d’essais, regarder le journal, et ne jamais écrire un secret dans le code.",
    ],
    real: "Un bon gardien ne demande pas seulement « avez-vous un billet ? ». Il regarde aussi la date dessus.",
    commands: [
      ["quantite < 1 or quantite > 100", "vrai si la quantité est impossible"],
      ['return "refusé"', "sort tout de suite de la fonction"],
      ["essais[0]", "le premier essai de la liste"],
      ["d.get(nom, 0) + 1", "compter, même si le nom n’est pas encore dans le dictionnaire"],
      ["liste.count(nom)", "combien de fois le nom est dans la liste"],
    ],
    missions: [
      {
        id: "protection-6-1",
        title: "La commande négative",
        kind: "code",
        fn: "total",
        text: ["Cette boutique en ligne a un trou : un client malin commande -5 ananas, et la boutique lui doit de l’argent !", "Répare `total(prix, quantite)` : si la quantité est plus petite que 1 ou plus grande que 100, renvoie `\"refusé\"`. Sinon, renvoie le prix total."],
        starter: "def total(prix, quantite):\n    return prix * quantite",
        hints: ["Vérifie avant de calculer.", 'Écris `if quantite < 1 or quantite > 100:`, puis `return "refusé"`.'],
        solution: 'def total(prix, quantite):\n    if quantite < 1 or quantite > 100:\n        return "refusé"\n    return prix * quantite',
        calls: ["total(700, 3)", "total(700, -5)", "total(700, 5000)"],
        extra: ["total(200, 0)", "total(200, 1)", "total(200, 100)", "total(200, 101)"],
        win: "De vraies boutiques ont perdu de l’argent comme ça. Et le contrôle doit se faire sur le serveur : ce qui tourne dans le navigateur, le client peut le changer.",
      },
      {
        id: "protection-6-2",
        title: "Trois essais, pas plus",
        kind: "code",
        fn: "ouvrir",
        text: ["Un code à quatre chiffres n’a que 10 000 possibilités. Sans limite, un programme les essaie toutes en une seconde.", "Répare `ouvrir(essais, code)` : seuls les trois premiers essais comptent. Si l’un d’eux est bon, renvoie `\"ouvert\"`. Sinon, renvoie `\"bloqué\"` s’il y a eu trois essais ou plus, et `\"fermé\"` s’il y en a eu moins."],
        starter: 'def ouvrir(essais, code):\n    for essai in essais:\n        if essai == code:\n            return "ouvert"\n    return "fermé"',
        hints: ["`essais[:3]` garde les trois premiers essais.", "Après la boucle, regarde `len(essais)`."],
        solution: 'def ouvrir(essais, code):\n    for essai in essais[:3]:\n        if essai == code:\n            return "ouvert"\n    if len(essais) >= 3:\n        return "bloqué"\n    return "fermé"',
        calls: ['ouvrir(["1111", "4821"], "4821")', 'ouvrir(["0000"], "4821")', 'ouvrir(["0000", "0001", "0002", "4821"], "4821")'],
        extra: ['ouvrir(["1", "2", "3"], "3")', 'ouvrir(["1", "2", "3"], "9")', 'ouvrir([], "9")', 'ouvrir(["1", "2"], "9")'],
        win: "Un petit compteur, et des milliards d’essais deviennent trois. KyaCode se protège de la même façon sur sa page de connexion.",
      },
      {
        id: "protection-6-3",
        title: "Lire le journal",
        kind: "code",
        fn: "suspects",
        text: ["Le serveur note chaque connexion ratée dans un journal : une liste de noms de comptes.", "Écris `suspects(journal)` : elle renvoie les comptes avec cinq échecs ou plus, chacun une seule fois, dans l’ordre où ils apparaissent."],
        starter: "def suspects(journal):\n    liste = []\n    \n    return liste",
        hints: ["Parcours le journal, et compte avec `journal.count(nom)`.", "Avant d’ajouter un nom, vérifie qu’il n’est pas déjà là : `nom not in liste`."],
        solution: "def suspects(journal):\n    liste = []\n    for nom in journal:\n        if journal.count(nom) >= 5 and nom not in liste:\n            liste.append(nom)\n    return liste",
        calls: ['suspects(["awa", "junior", "awa", "awa", "awa", "awa"])', 'suspects(["awa", "junior", "destin"])'],
        extra: ['suspects(["b", "a", "a", "b", "a", "b", "a", "b", "a", "b", "c", "c", "c", "c"])', "suspects([])", 'suspects(["x", "x", "x", "x", "x", "x", "x"])'],
        win: "Quelqu’un a oublié son mot de passe, ou quelqu’un essaie d’entrer ? Le journal ne le dit pas, mais il te dit où regarder.",
      },
      {
        id: "protection-6-4",
        title: "Relire avant de livrer",
        kind: "pick",
        view: "doc",
        docTitle: "connexion.py, écrit par une intelligence artificielle",
        text: ["Ce programme fonctionne. Mais certaines lignes mettent les utilisateurs en danger : coche-les."],
        items: [
          { t: 'mot_de_passe_base = "fleuve2026"', ok: true, why: "Un secret écrit dans le code est lu par tous ceux qui ont le fichier. Il se range à part, hors du projet." },
          { t: 'nom = input("Ton nom : ")', why: "Demander un nom ne pose pas de problème. C’est ce qu’on en fait ensuite qui compte." },
          { t: "nom = nom.strip()", why: "Enlever les espaces en trop est une bonne habitude." },
          { t: "requete = \"SELECT * FROM comptes WHERE nom = '\" + nom + \"'\"", ok: true, why: "Coller un texte venu de dehors dans une requête permet de la détourner. On utilise des requêtes à paramètres." },
          { t: 'print("Essai de", nom, "avec", mot_tape)', ok: true, why: "Le mot de passe finit dans le journal, lisible par tous. On ne note jamais un secret." },
          { t: "if empreinte(mot_tape) == empreinte_gardee:", why: "Comparer deux empreintes : c’est la bonne méthode." },
          { t: 'message = "Nom ou mot de passe incorrect"', why: "Très bien : on ne dit pas lequel des deux est faux, pour ne pas aider un voleur." },
        ],
        hints: ["Cherche où un secret pourrait être lu par quelqu’un d’autre.", "Cherche aussi où un texte venu de dehors est utilisé sans précaution. Trois lignes en tout."],
        win: "Tu viens de faire une vraie relecture de sécurité. Garde ces trois questions pour tout code que tu livres : où sont les secrets, que fait-on des textes reçus, qu’écrit-on dans le journal ?",
      },
      {
        id: "protection-6-5",
        title: "Projet : ton garde du corps",
        kind: "code",
        fn: "verdict",
        text: ["Réunis tout. Écris `verdict(message, adresse)`, qui surveille deux choses : le message contient deux signes ou plus, et le lien ne mène pas à la Banque du Fleuve (`banque-fleuve.example` ou ce qui se termine par `.banque-fleuve.example`).", "Les deux à la fois : `\"piège\"`. Une seule : `\"à vérifier\"`. Aucune : `\"rien de suspect\"`.", "`compter_signes(message)` et `domaine(adresse)` sont prêtes."],
        given: `${COMPTER}\n\n${DOMAINE}`,
        starter: "def verdict(message, adresse):\n    points = 0\n    if compter_signes(message) >= 2:\n        points = points + 1\n    ",
        hints: ["Range le domaine dans une variable : `d = domaine(adresse)`.", 'Le lien est mauvais si `d != "banque-fleuve.example" and not d.endswith(".banque-fleuve.example")`. Dans ce cas, ajoute un point.', "À la fin, choisis le texte selon `points` : 2, 1 ou 0."],
        solution: 'def verdict(message, adresse):\n    points = 0\n    if compter_signes(message) >= 2:\n        points = points + 1\n    d = domaine(adresse)\n    if d != "banque-fleuve.example" and not d.endswith(".banque-fleuve.example"):\n        points = points + 1\n    if points == 2:\n        return "piège"\n    if points == 1:\n        return "à vérifier"\n    return "rien de suspect"',
        calls: ['verdict("Urgent : compte bloqué", "https://banque-fleuve.example.gagner.test/code")', 'verdict("Votre relevé est prêt", "https://aide.banque-fleuve.example/releve")', 'verdict("Votre relevé est prêt", "https://gagner.test")'],
        extra: ['verdict("URGENT, donnez le code", "https://banque-fleuve.example/")', 'verdict("Compte bloqué, urgent", "https://banque-fleuve.example@piege.test/")', 'verdict("Bonjour", "https://faux-banque-fleuve.example")'],
        win: "Tu sais repérer un piège, protéger tes comptes et relire un programme avec l’œil d’un gardien. Partage-le : apprends un de ces réflexes à quelqu’un de ta famille aujourd’hui.",
      },
    ],
  },
];

export const PROTECTION_MISSIONS: ProtectionMission[] = PROTECTION_CHAPTERS.flatMap((c) => c.missions);
export const findProtectionMission = (id: string) => PROTECTION_MISSIONS.find((m) => m.id === id);

// ---------- ce qui est gardé ----------
// Une réponse à cocher ou à ranger est gardée en phrases, pour qu'un·e prof puisse la lire dans le suivi.
export function toSaved(m: QuizMission, answer: string): string {
  if (m.kind === "pick") return picked(answer).flatMap((i) => (m.items[i] ? [m.items[i].t] : [])).join("\n");
  return sorted(answer, m.items.length).flatMap((c, i) => (c === null || !m.cats[c] ? [] : [`${m.cats[c]} : ${m.items[i].t}`])).join("\n");
}
export function fromSaved(m: QuizMission, saved: string): string {
  const lines = new Set(saved.split("\n"));
  if (m.kind === "pick") return m.items.flatMap((it, i) => (lines.has(it.t) ? [i] : [])).join(",");
  return m.items.map((it) => { const c = m.cats.findIndex((cat) => lines.has(`${cat} : ${it.t}`)); return c < 0 ? "-" : c; }).join(",");
}
/** Une bonne réponse, sous la forme gardée dans `code`. */
export const protectionSolution = (m: ProtectionMission): string => (m.kind === "code" ? m.solution : toSaved(m, quizSolution(m)));
/** Ce qu'on montre au bout des indices. */
export const protectionStarter = (m: ProtectionMission): string => (m.kind === "code" ? m.starter : "");

// ---------- correction ----------
export type Try = { call: string; got: string; want: string; ok: boolean };
export type ProtectionVerdict = { ok: boolean; message: string; marks: (boolean | null)[]; tries: Try[]; output: string[]; error: { message: string; line: number | null } | null };

const RESULT = "resultat_de_kya";
function runCall(m: CodeMission, code: string, call: string | null) {
  const offset = m.given ? m.given.split("\n").length : 0;
  const length = code.split("\n").length;
  const r = runPython(`${m.given ? `${m.given}\n` : ""}${code}${call ? `\n${RESULT} = ${call}` : ""}`, { maxSteps: 30000 });
  if (r.success) return { value: r.globals[RESULT] as Value | undefined, output: r.output, error: null };
  const line = (r.error?.line ?? 0) - offset;
  return { value: undefined, output: r.output ?? [], error: { message: r.error?.message ?? "Ton code s’est arrêté.", line: line > 0 && line <= length ? line : null } };
}

function judgeCode(m: CodeMission, code: string): ProtectionVerdict {
  const base = { ok: false, marks: [], tries: [] as Try[], output: [] as string[], error: null };
  if (!code.trim()) return { ...base, message: "Écris ta fonction, puis lance-la." };
  const alone = runCall(m, code, null);
  if (alone.error) return { ...base, output: alone.output, message: alone.error.message, error: alone.error };
  if (!new RegExp(`^def\\s+${m.fn}\\s*\\(`, "m").test(code)) return { ...base, output: alone.output, message: `Il manque la fonction ${m.fn}. Elle commence par « def ${m.fn}( ».` };
  const tries: Try[] = [];
  let silent = false;
  for (const call of m.calls) {
    const r = runCall(m, code, call);
    if (r.error) return { ...base, tries, output: alone.output, message: r.error.message, error: r.error };
    const want = runCall(m, m.solution, call).value;
    silent ||= r.value === null;
    tries.push({ call, got: fmt(r.value), want: fmt(want), ok: same(r.value, want) });
  }
  const done = { ...base, tries, output: alone.output };
  if (silent) return { ...done, message: "Ta fonction ne renvoie rien dans au moins un cas. Termine par return, et pas seulement print." };
  const wrong = tries.filter((t) => !t.ok).length;
  if (wrong) return { ...done, message: wrong === 1 ? "Un essai ne donne pas encore le bon résultat." : `${wrong} essais ne donnent pas encore le bon résultat.` };
  for (const call of m.extra) {
    const r = runCall(m, code, call);
    if (r.error || !same(r.value, runCall(m, m.solution, call).value)) return { ...done, message: `Les exemples passent, mais pas ${call}. Cherche ce que ta fonction oublie.` };
  }
  return { ...done, ok: true, message: m.win };
}

/** Corrige une réponse, telle qu'elle est gardée dans `code["protection-…"]`. */
export function judgeProtection(m: ProtectionMission, saved: string): ProtectionVerdict {
  if (m.kind === "code") return judgeCode(m, saved);
  return { ...judgeQuiz(m, fromSaved(m, saved), true), tries: [], output: [], error: null };
}
