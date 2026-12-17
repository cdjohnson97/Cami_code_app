// Le parcours Jeux (/jeux) : 6 chapitres, en Python, pour fabriquer un vrai jeu qui se joue. Placer, faire bouger, lire les
// touches, toucher, équilibrer, puis réparer un jeu complet et faire le sien.
// Correction : `check` joue à la place de l'élève (touches, lutins déplacés) et regarde ce qui se passe à l'écran, jamais le
// texte du code. tests/unit/jeux.test.ts : chaque départ échoue, chaque solution réussit.
import { FPS, Game, GameError, HEIGHT, KEYS, WIDTH, type Key, type Sprite } from "./engine";

type New = (seed?: number) => Game;
export type GameMission = {
  id: string;
  title: string;
  text: string[];
  hints: string[];
  starter: string;
  solution: string;
  win: string;
  /** Les touches utiles : les boutons montrés sur téléphone. */
  keys?: Key[];
  /** Ce qui ne va pas encore, ou null. */
  check: (start: New) => string | null;
};
export type GameChapter = { id: string; emoji: string; title: string; intro: string[]; real: string; commands: [cmd: string, what: string][]; missions: GameMission[] };
export const MAX_GAME = 8000;

// ---------- de quoi regarder une partie ----------
const NO_KYA = "Je ne vois pas Kya à l’écran. Ajoute-la dans debut : jeu.kya = jeu.ajouter(\"kya\", 200, 260).";
const only = (g: Game, image: string): Sprite => {
  const s = g.all(image)[0];
  if (!s) throw new GameError(image === "kya" ? NO_KYA : `Il manque l’image "${image}" à l’écran.`);
  return s;
};
const BOTH: Key[] = ["gauche", "droite"];
const ALL: Key[] = ["gauche", "droite", "haut", "bas"];

/** Fait jouer `frames` images et garde la position de `image` à chaque image. */
const path = (g: Game, image: string, frames: number, keys: Key[] = []) => {
  const out = [{ x: only(g, image).x, y: only(g, image).y }];
  g.run(frames, keys, () => { const s = only(g, image); out.push({ x: s.x, y: s.y }); });
  return out;
};
const jumps = (p: { x: number }[]) => Math.max(...p.slice(1).map((q, i) => Math.abs(q.x - p[i].x)));

/** Un aller-retour entre les deux bords, sans sortir. */
const bounces = (start: New, image: string): string | null => {
  const p = path(start(), image, 600);
  const xs = p.map((q) => q.x);
  if (Math.max(...xs) === Math.min(...xs)) return "Rien ne bouge encore : change x dans boucle.";
  if (Math.max(...xs) > WIDTH + 10 || Math.min(...xs) < -10) return "Ton lutin finit par sortir de l’écran et ne revient pas.";
  if (jumps(p) > 40) return "Ton lutin saute d’un bord à l’autre. Il doit faire demi-tour : change le signe de sa vitesse.";
  return Math.max(...xs) < 330 || Math.min(...xs) > 70 ? "Il doit aller jusqu’aux deux bords de l’écran." : null;
};

/** Chaque touche demandée bouge Kya du bon côté, et rien ne bouge sans touche. */
const moves = (start: New, keys: Key[]): string | null => {
  const way: Record<string, [number, number]> = { gauche: [-1, 0], droite: [1, 0], haut: [0, -1], bas: [0, 1] };
  const idle = path(start(), "kya", 10);
  if (idle[10].x !== idle[0].x || idle[10].y !== idle[0].y) return "Kya bouge toute seule : elle doit attendre qu’on appuie.";
  for (const k of keys) {
    const p = path(start(), "kya", 10, [k]);
    const [dx, dy] = [p[10].x - p[0].x, p[10].y - p[0].y];
    if (!dx && !dy) return `La touche "${k}" ne fait rien.`;
    if (Math.sign(dx) !== way[k][0] || Math.sign(dy) !== way[k][1]) return `La touche "${k}" n’emmène pas Kya du bon côté.${k === "haut" ? " Attention : y diminue quand on monte." : ""}`;
  }
  return null;
};
/** Pose `s` sur Kya, puis joue une image. */
const bump = (g: Game, s: Sprite) => {
  const k = only(g, "kya");
  s.put(k.x, k.y);
  g.step();
};
/** Kya ne sort pas, même si on garde la touche appuyée. */
const stays = (start: New, keys: Key[]): string | null => {
  for (const k of keys) {
    const p = path(start(), "kya", 200, [k]);
    if (p.some((q) => q.x < 0 || q.x > WIDTH || q.y < 0 || q.y > HEIGHT)) return `En gardant la touche "${k}" appuyée, Kya sort de l’écran.`;
  }
  return null;
};

const WALK = '    if jeu.appuie("droite") and jeu.kya.x < 380:\n        jeu.kya.x += 6\n    if jeu.appuie("gauche") and jeu.kya.x > 20:\n        jeu.kya.x -= 6\n';

export const GAME_CHAPTERS: GameChapter[] = [
  {
    id: "jeux-1",
    emoji: "🖼️",
    title: "Remplir l’écran",
    intro: [
      "Un jeu, c’est d’abord des images posées sur un écran. Chaque image qui vit dans un jeu s’appelle un `lutin` (en anglais : sprite).",
      "L’écran fait 400 pixels de large et 300 de haut. `x` part de la gauche. Et voici le piège : `y` part du haut, donc plus `y` est grand, plus on est bas.",
      "Tu écris une fonction `debut(jeu)`. Elle est lancée une seule fois, au début de la partie.",
    ],
    real: "Comme sur une page de cahier : on commence en haut à gauche, et on descend ligne après ligne.",
    commands: [
      ["jeu.ajouter(\"kya\", 200, 150)", "pose une image : son nom, x, y (son centre)"],
      ["jeu.kya = jeu.ajouter(…)", "et lui donne un nom pour la retrouver"],
      ["jeu.kya.taille = 80", "sa taille (40 au départ)"],
      ["jeu.fond = \"soir\"", "jour, nuit, soir, fleuve ou herbe"],
      ["jeu.texte = \"Mbote !\"", "un texte en haut de l’écran"],
    ],
    missions: [
      {
        id: "jeux-1-1",
        title: "Kya entre en scène",
        text: ["Pose Kya en bas à gauche de l’écran : `x` plus petit que 120, et `y` plus grand que 200. Elle doit rester entièrement visible.", "Garde-la dans `jeu.kya`, pour pouvoir t’en servir plus tard."],
        starter: 'def debut(jeu):\n    jeu.fond = "jour"\n    jeu.kya = jeu.ajouter("kya", 200, 150)',
        hints: ["Change les deux nombres : le premier est `x`, le deuxième est `y`.", "Essaie `jeu.ajouter(\"kya\", 60, 250)`."],
        solution: 'def debut(jeu):\n    jeu.fond = "jour"\n    jeu.kya = jeu.ajouter("kya", 60, 250)',
        check: (start) => {
          const k = only(start(), "kya");
          if (k.x >= 120) return "Kya n’est pas assez à gauche : diminue x.";
          if (k.y <= 200) return "Kya n’est pas assez bas : y grandit quand on descend.";
          return k.inside ? null : "Une partie de Kya sort de l’écran.";
        },
        win: "Tu viens de placer ton premier lutin. Tous les jeux du monde commencent comme ça.",
      },
      {
        id: "jeux-1-2",
        title: "Cinq mangues bien rangées",
        text: ["Pose cinq mangues sur une même ligne, avec le même espace entre elles. Elles ne doivent pas se chevaucher.", "Une boucle `for` évite d’écrire cinq fois la même chose."],
        starter: 'def debut(jeu):\n    jeu.fond = "herbe"\n    jeu.ajouter("mangue", 60, 150)',
        hints: ["`for i in range(5):` donne 0, 1, 2, 3, 4.", "La première est à 60, la suivante à 60 + 70, puis 60 + 140 : c’est `60 + i * 70`."],
        solution: 'def debut(jeu):\n    jeu.fond = "herbe"\n    for i in range(5):\n        jeu.ajouter("mangue", 60 + i * 70, 150)',
        check: (start) => {
          const m = start().all("mangue").sort((a, b) => a.x - b.x);
          if (m.length !== 5) return `Il faut cinq mangues à l’écran, tu en as ${m.length}.`;
          if (m.some((s) => s.y !== m[0].y)) return "Les mangues ne sont pas toutes à la même hauteur.";
          if (m.some((s) => !s.inside)) return "Une mangue dépasse de l’écran.";
          const gaps = m.slice(1).map((s, i) => s.x - m[i].x);
          if (gaps.some((d) => Math.abs(d - gaps[0]) > 0.5)) return "L’espace entre les mangues n’est pas toujours le même.";
          return gaps[0] < m[0].size ? "Les mangues se chevauchent : écarte-les." : null;
        },
        win: "Cinq mangues ou cinquante, la boucle fait le travail.",
      },
      {
        id: "jeux-1-3",
        title: "Un décor",
        text: ["Plante un grand arbre, d’une taille d’au moins 100, entièrement visible. Puis accueille le joueur avec un texte dans `jeu.texte`."],
        starter: 'def debut(jeu):\n    jeu.fond = "soir"\n    arbre = jeu.ajouter("arbre", 320, 200)',
        hints: ["`arbre.taille = 140`", "`jeu.texte = \"Bienvenue à Brazzaville !\"`", "La position est celle du centre : un arbre de 140 dépasse s’il est à moins de 70 du bord."],
        solution: 'def debut(jeu):\n    jeu.fond = "soir"\n    arbre = jeu.ajouter("arbre", 320, 200)\n    arbre.taille = 140\n    jeu.texte = "Bienvenue à Brazzaville !"',
        check: (start) => {
          const g = start();
          const a = only(g, "arbre");
          if (a.size < 100) return "L’arbre est encore petit : change sa taille.";
          if (!a.inside) return "L’arbre dépasse de l’écran. Compte la moitié de sa taille de chaque côté.";
          return g.text.trim().length < 3 ? "Il manque le texte d’accueil, dans jeu.texte." : null;
        },
        win: "Un fond, un arbre, un mot d’accueil : le joueur sait déjà où il est.",
      },
      {
        id: "jeux-1-4",
        title: "Le champ d’ananas raté",
        text: ["Une intelligence artificielle devait planter 3 rangées de 4 ananas. Son code marche, sans aucune erreur… mais lance-le et regarde.", "Corrige-le : on doit voir les 12 ananas en entier, sans qu’ils se chevauchent."],
        starter: '# Code écrit par une intelligence artificielle\ndef debut(jeu):\n    jeu.fond = "herbe"\n    for ligne in range(3):\n        for colonne in range(4):\n            jeu.ajouter("ananas", 60 + colonne * 25, 80 + ligne * 120)',
        hints: ["Un ananas mesure 40. Que se passe-t-il s’il y en a un tous les 25 pixels ?", "La troisième rangée est à 80 + 2 × 120 = 320. L’écran s’arrête à 300."],
        solution: 'def debut(jeu):\n    jeu.fond = "herbe"\n    for ligne in range(3):\n        for colonne in range(4):\n            jeu.ajouter("ananas", 80 + colonne * 80, 70 + ligne * 80)',
        check: (start) => {
          const a = start().all("ananas");
          if (a.length !== 12) return `Il faut 12 ananas, tu en as ${a.length}.`;
          if (a.some((s) => !s.inside)) return "Des ananas sortent de l’écran.";
          const over = a.some((s, i) => a.slice(i + 1).some((o) => Math.abs(s.x - o.x) < s.size && Math.abs(s.y - o.y) < s.size));
          return over ? "Des ananas se chevauchent encore." : null;
        },
        win: "Le code était juste, le résultat non. L’ordinateur ne voit pas l’écran : c’est à toi de regarder.",
      },
    ],
  },
  {
    id: "jeux-2",
    emoji: "🏃",
    title: "Faire bouger",
    intro: [
      "Un dessin animé, c’est une suite d’images presque pareilles. Un jeu aussi : l’ordinateur lance ta fonction `boucle(jeu)` 30 fois par seconde. C’est la `boucle de jeu`.",
      "À chaque passage, tu changes un tout petit peu les positions. Ajouter 3 à `x`, trente fois par seconde, donne un mouvement fluide.",
      "Pour un mouvement plus riche, garde la vitesse dans le lutin : `jeu.ballon.vx = 5`. Tu pourras alors la changer en route.",
    ],
    real: "Dessine un bonhomme au coin de chaque page d’un cahier, un peu plus loin à chaque fois, puis fais défiler les pages : il marche.",
    commands: [
      ["def boucle(jeu):", "lancée 30 fois par seconde"],
      ["jeu.poisson.x += 3", "un pas vers la droite"],
      ["jeu.ballon.vx = 5", "dans debut : ranger une vitesse dans le lutin"],
      ["jeu.ballon.vx = -jeu.ballon.vx", "repartir dans l’autre sens"],
    ],
    missions: [
      {
        id: "jeux-2-1",
        title: "Le poisson nage",
        text: ["Écris dans `boucle` une ligne pour que le poisson avance vers la droite, doucement : entre 1 et 12 pixels à chaque image."],
        starter: 'def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.poisson = jeu.ajouter("poisson", 20, 150)\n\ndef boucle(jeu):\n    jeu.poisson.x += 0',
        hints: ["Le nombre après `+=` est la taille du pas.", "Essaie 3."],
        solution: 'def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.poisson = jeu.ajouter("poisson", 20, 150)\n\ndef boucle(jeu):\n    jeu.poisson.x += 3',
        check: (start) => {
          const p = path(start(), "poisson", 20);
          const step = (p[20].x - p[0].x) / 20;
          if (step === 0) return "Le poisson ne bouge pas encore.";
          if (step < 0) return "Le poisson recule : pour aller à droite, x doit grandir.";
          return step < 1 ? "C’est trop lent, on ne le voit pas bouger." : step > 12 ? "C’est beaucoup trop rapide !" : null;
        },
        win: "Une seule ligne, lancée 30 fois par seconde, et l’image devient vivante.",
      },
      {
        id: "jeux-2-2",
        title: "Le poisson revient",
        text: ["Le poisson sort à droite et disparaît pour toujours. Quand il a dépassé 420, remets-le à gauche, à -20 : il réapparaît, encore et encore."],
        starter: 'def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.poisson = jeu.ajouter("poisson", 20, 150)\n\ndef boucle(jeu):\n    jeu.poisson.x += 4',
        hints: ["Après le déplacement, teste `if jeu.poisson.x > 420:`.", "Et dans le `if` : `jeu.poisson.x = -20`."],
        solution: 'def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.poisson = jeu.ajouter("poisson", 20, 150)\n\ndef boucle(jeu):\n    jeu.poisson.x += 4\n    if jeu.poisson.x > 420:\n        jeu.poisson.x = -20',
        check: (start) => {
          const xs = path(start(), "poisson", 600).map((q) => q.x);
          if (xs[1] <= xs[0]) return "Le poisson doit avancer vers la droite.";
          if (Math.max(...xs) > 480) return "Le poisson est sorti et ne revient pas.";
          if (Math.max(...xs) < 380) return "Le poisson doit traverser tout l’écran avant de revenir.";
          return xs.slice(1).some((x, i) => x < xs[i] - 200) ? null : "Le poisson doit réapparaître à gauche.";
        },
        win: "C’est l’astuce des nuages, des routes et des rivières sans fin : le même lutin, qui repasse.",
      },
      {
        id: "jeux-2-3",
        title: "Le ballon rebondit",
        text: ["Le ballon a une vitesse, `vx`. Fais-le rebondir sur les deux bords : quand il touche un bord, sa vitesse change de signe."],
        starter: 'def debut(jeu):\n    jeu.fond = "herbe"\n    jeu.ballon = jeu.ajouter("ballon", 200, 200)\n    jeu.ballon.vx = 5\n\ndef boucle(jeu):\n    jeu.ballon.x += jeu.ballon.vx',
        hints: ["Le bord droit est atteint quand `x` dépasse 380, le gauche quand `x` passe sous 20.", "`if jeu.ballon.x > 380 or jeu.ballon.x < 20:`", "`jeu.ballon.vx = -jeu.ballon.vx`"],
        solution: 'def debut(jeu):\n    jeu.fond = "herbe"\n    jeu.ballon = jeu.ajouter("ballon", 200, 200)\n    jeu.ballon.vx = 5\n\ndef boucle(jeu):\n    jeu.ballon.x += jeu.ballon.vx\n    if jeu.ballon.x > 380 or jeu.ballon.x < 20:\n        jeu.ballon.vx = -jeu.ballon.vx',
        check: (start) => bounces(start, "ballon"),
        win: "Changer le signe d’une vitesse : le premier jeu vidéo célèbre, Pong, reposait sur cette idée.",
      },
      {
        id: "jeux-2-4",
        title: "La mangue tombe",
        text: ["Une chose qui tombe va de plus en plus vite. À chaque image, ajoute 1 à la vitesse `vy`, puis ajoute `vy` à `y`.", "Le sol est à `y` = 260 : la mangue doit s’y arrêter, sans s’enfoncer."],
        starter: 'def debut(jeu):\n    jeu.fond = "jour"\n    jeu.mangue = jeu.ajouter("mangue", 200, 30)\n    jeu.mangue.vy = 0\n\ndef boucle(jeu):\n    jeu.mangue.y += 4',
        hints: ["Deux lignes : `jeu.mangue.vy += 1`, puis `jeu.mangue.y += jeu.mangue.vy`.", "Ensuite : `if jeu.mangue.y > 260:`, remets `y` à 260 et `vy` à 0."],
        solution: 'def debut(jeu):\n    jeu.fond = "jour"\n    jeu.mangue = jeu.ajouter("mangue", 200, 30)\n    jeu.mangue.vy = 0\n\ndef boucle(jeu):\n    jeu.mangue.vy += 1\n    jeu.mangue.y += jeu.mangue.vy\n    if jeu.mangue.y > 260:\n        jeu.mangue.y = 260\n        jeu.mangue.vy = 0',
        check: (start) => {
          const ys = path(start(), "mangue", 120).map((q) => q.y);
          if (ys[10] <= ys[0]) return "La mangue ne tombe pas encore.";
          if (ys[8] - ys[7] <= ys[2] - ys[1]) return "La mangue tombe toujours à la même vitesse : elle doit accélérer.";
          if (Math.max(...ys) > 262) return "La mangue s’enfonce dans le sol, ou le traverse.";
          return ys.slice(-20).every((y) => y >= 255) ? null : "La mangue doit finir posée sur le sol, à y = 260.";
        },
        win: "C’est la gravité, la même que dans les jeux de plateforme. Et elle tient en deux lignes.",
      },
      {
        id: "jeux-2-5",
        title: "La pirogue qui s’échappe",
        text: ["Une intelligence artificielle a écrit l’aller-retour de la pirogue entre 20 et 380. Elle a même testé… avec une vitesse de 6. Avec 7, la pirogue s’en va pour toujours.", "Trouve pourquoi, et répare sans changer la vitesse."],
        starter: '# Code écrit par une intelligence artificielle\ndef debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.pirogue = jeu.ajouter("pirogue", 20, 150)\n    jeu.pirogue.vx = 7\n\ndef boucle(jeu):\n    jeu.pirogue.x += jeu.pirogue.vx\n    if jeu.pirogue.x == 380:\n        jeu.pirogue.vx = -7\n    if jeu.pirogue.x == 20:\n        jeu.pirogue.vx = 7',
        hints: ["Écris les positions : 20, 27, 34… tombe-t-on un jour exactement sur 380 ?", "`==` demande une égalité parfaite. Utilise `>=` d’un côté et `<=` de l’autre."],
        solution: 'def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.pirogue = jeu.ajouter("pirogue", 20, 150)\n    jeu.pirogue.vx = 7\n\ndef boucle(jeu):\n    jeu.pirogue.x += jeu.pirogue.vx\n    if jeu.pirogue.x >= 380:\n        jeu.pirogue.vx = -7\n    if jeu.pirogue.x <= 20:\n        jeu.pirogue.vx = 7',
        check: (start) => {
          const p = path(start(), "pirogue", 5);
          return Math.abs(Math.abs(p[2].x - p[1].x) - 7) > 0.01 ? "La vitesse doit rester 7 : répare la condition, pas la vitesse." : bounces(start, "pirogue");
        },
        win: "Un bug qui dort : il marche avec 6, il casse avec 7. Quand on te dit « j’ai testé », demande avec quelles valeurs.",
      },
    ],
  },
  {
    id: "jeux-3",
    emoji: "🎮",
    title: "Obéir aux touches",
    intro: [
      "Un jeu, c’est toi qui décides. À chaque image, on demande : cette touche est-elle appuyée, oui ou non ?",
      "`jeu.appuie(\"droite\")` répond `True` ou `False`. Les touches sont `gauche`, `droite`, `haut`, `bas` et `espace`. Sur téléphone, des boutons apparaissent sous l’écran.",
    ],
    real: "Le chauffeur de taxi ne fixe pas son trajet le matin : à chaque instant, il regarde la route et tourne un peu le volant.",
    commands: [
      ["if jeu.appuie(\"droite\"):", "si la flèche droite est appuyée"],
      ["jeu.kya.y -= 5", "monter (y diminue)"],
      ["if jeu.appuie(\"droite\") and jeu.kya.x < 380:", "deux conditions à la fois"],
    ],
    missions: [
      {
        id: "jeux-3-1",
        title: "À droite, si on veut",
        text: ["Kya file toute seule vers la droite. Fais-la avancer seulement quand la flèche droite est appuyée."],
        keys: ["droite"],
        starter: 'def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 60, 260)\n\ndef boucle(jeu):\n    jeu.kya.x += 6',
        hints: ["Mets la ligne dans un `if`.", "`if jeu.appuie(\"droite\"):`"],
        solution: 'def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 60, 260)\n\ndef boucle(jeu):\n    if jeu.appuie("droite"):\n        jeu.kya.x += 6',
        check: (start) => moves(start, ["droite"]),
        win: "Elle t’obéit ! À partir de maintenant, ce n’est plus un dessin animé, c’est un jeu.",
      },
      {
        id: "jeux-3-2",
        title: "Les quatre directions",
        text: ["Ajoute les trois autres flèches. N’oublie pas : pour monter, `y` diminue."],
        keys: ALL,
        starter: 'def debut(jeu):\n    jeu.fond = "herbe"\n    jeu.kya = jeu.ajouter("kya", 200, 150)\n\ndef boucle(jeu):\n    if jeu.appuie("droite"):\n        jeu.kya.x += 5',
        hints: ["Quatre `if` l’un après l’autre, sans `else` : on peut appuyer sur deux touches à la fois.", "`if jeu.appuie(\"haut\"):` puis `jeu.kya.y -= 5`."],
        solution: 'def debut(jeu):\n    jeu.fond = "herbe"\n    jeu.kya = jeu.ajouter("kya", 200, 150)\n\ndef boucle(jeu):\n    if jeu.appuie("droite"):\n        jeu.kya.x += 5\n    if jeu.appuie("gauche"):\n        jeu.kya.x -= 5\n    if jeu.appuie("haut"):\n        jeu.kya.y -= 5\n    if jeu.appuie("bas"):\n        jeu.kya.y += 5',
        check: (start) => moves(start, ALL),
        win: "Haut et droite en même temps donnent une diagonale, sans rien écrire de plus.",
      },
      {
        id: "jeux-3-3",
        title: "Pas plus loin",
        text: ["Garde une flèche appuyée : Kya quitte l’écran, et on la perd. Empêche-la de sortir, à gauche comme à droite."],
        keys: BOTH,
        starter: 'def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n\ndef boucle(jeu):\n    if jeu.appuie("droite"):\n        jeu.kya.x += 6\n    if jeu.appuie("gauche"):\n        jeu.kya.x -= 6',
        hints: ["Elle peut aller à droite seulement si elle n’est pas déjà au bord.", "`if jeu.appuie(\"droite\") and jeu.kya.x < 380:`"],
        solution: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n\ndef boucle(jeu):\n${WALK}`.trimEnd(),
        check: (start) => {
          const bad = moves(start, BOTH) ?? stays(start, BOTH);
          if (bad) return bad;
          const far = (k: Key) => path(start(), "kya", 200, [k])[200].x;
          return far("droite") < 330 || far("gauche") > 70 ? "Kya s’arrête trop tôt : elle doit pouvoir aller presque jusqu’au bord." : null;
        },
        win: "Les murs d’un jeu ne sont pas des murs : ce sont des conditions.",
      },
      {
        id: "jeux-3-4",
        title: "Le saut sans fin",
        text: ["Une intelligence artificielle a écrit le saut. Essaie de garder la touche espace appuyée : Kya s’envole et disparaît !", "Corrige : on ne peut sauter que si l’on a les pieds au sol (`y` = 260)."],
        keys: ["espace"],
        starter: '# Code écrit par une intelligence artificielle\ndef debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.kya.vy = 0\n\ndef boucle(jeu):\n    if jeu.appuie("espace"):\n        jeu.kya.vy = -14\n    jeu.kya.vy += 1\n    jeu.kya.y += jeu.kya.vy\n    if jeu.kya.y > 260:\n        jeu.kya.y = 260\n        jeu.kya.vy = 0',
        hints: ["Le saut recommence à chaque image où la touche est appuyée, même en l’air.", "Ajoute une condition : `and jeu.kya.y >= 260`."],
        solution: 'def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.kya.vy = 0\n\ndef boucle(jeu):\n    if jeu.appuie("espace") and jeu.kya.y >= 260:\n        jeu.kya.vy = -14\n    jeu.kya.vy += 1\n    jeu.kya.y += jeu.kya.vy\n    if jeu.kya.y > 260:\n        jeu.kya.y = 260\n        jeu.kya.vy = 0',
        check: (start) => {
          const once = start();
          const a = [...path(once, "kya", 1, ["espace"]), ...path(once, "kya", 80)].map((q) => q.y);
          const top = Math.min(...a);
          if (top > 230) return "Kya ne saute pas assez haut quand on appuie sur espace.";
          if (top < 0) return "Kya saute si haut qu’elle sort de l’écran.";
          if (a[a.length - 1] < 255) return "Après un saut, Kya doit retomber sur le sol.";
          const twice = start();
          twice.run(1, ["espace"]).run(6);
          const b = path(twice, "kya", 3, ["espace"]).concat(path(twice, "kya", 60)).map((q) => q.y);
          const held = path(start(), "kya", 150, ["espace"]).map((q) => q.y);
          return Math.min(...b) < top - 2 || Math.min(...held) < top - 2 ? "Kya peut encore sauter en l’air." : null;
        },
        win: "Certains jeux autorisent exprès un deuxième saut en l’air. Ici, personne ne l’avait décidé : c’était un bug.",
      },
    ],
  },
  {
    id: "jeux-4",
    emoji: "💥",
    title: "Se toucher",
    intro: [
      "Attraper une pièce, éviter un ennemi, marquer un but : presque tout, dans un jeu, est une `collision`. Deux lutins se touchent, et il se passe quelque chose.",
      "`jeu.kya.touche(jeu.mangue)` répond `True` ou `False`. Attention : la boucle tourne 30 fois par seconde. Si rien ne change après le contact, il recommence à l’image suivante !",
    ],
    real: "À la caisse du marché, on ne te compte la mangue qu’une seule fois, parce qu’une fois payée, elle passe dans ton sac.",
    commands: [
      ["if jeu.kya.touche(jeu.mangue):", "si les deux se touchent"],
      ["jeu.score += 1", "un point de plus (affiché tout seul)"],
      ["jeu.hasard(20, 380)", "un nombre au hasard entre 20 et 380"],
      ["jeu.retirer(etoile)", "enlever un lutin du jeu"],
      ["jeu.gagner(\"Bravo !\")  jeu.perdre(\"Aïe !\")", "finir la partie"],
    ],
    missions: [
      {
        id: "jeux-4-1",
        title: "Attrape la mangue",
        text: ["Quand Kya touche la mangue, ajoute 1 au score et déplace la mangue ailleurs, au hasard, sur la même ligne."],
        keys: BOTH,
        starter: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 60, 260)\n    jeu.mangue = jeu.ajouter("mangue", 300, 260)\n\ndef boucle(jeu):\n${WALK}`,
        hints: ["`if jeu.kya.touche(jeu.mangue):`", "Dans le `if`, deux lignes : `jeu.score += 1`, puis `jeu.mangue.x = jeu.hasard(20, 380)`."],
        solution: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 60, 260)\n    jeu.mangue = jeu.ajouter("mangue", 300, 260)\n\ndef boucle(jeu):\n${WALK}    if jeu.kya.touche(jeu.mangue):\n        jeu.score += 1\n        jeu.mangue.x = jeu.hasard(20, 380)`,
        check: (start) => {
          const far = start().run(20);
          if (far.score) return "Le score monte alors que Kya ne touche rien.";
          const spots = new Set<number>();
          for (let seed = 1; seed <= 8; seed++) {
            const g = start(seed);
            const m = only(g, "mangue");
            const before = only(g, "kya").x;
            m.put(before, only(g, "kya").y);
            g.step();
            if (g.score !== 1) return g.score ? "Une mangue attrapée doit rapporter un seul point." : "Kya touche la mangue, et le score ne change pas.";
            const now = only(g, "mangue");
            if (!now.inside) return "La nouvelle mangue est en dehors de l’écran.";
            if (now.x !== before) spots.add(now.x);
          }
          return spots.size < 3 ? "Après la prise, la mangue doit partir à un endroit choisi au hasard." : moves(start, BOTH);
        },
        win: "Se déplacer, attraper, recommencer : tu as un jeu. Petit, mais on veut déjà battre son score.",
      },
      {
        id: "jeux-4-2",
        title: "Le score qui s’emballe",
        text: ["Une intelligence artificielle a codé une chasse aux étoiles. Il y en a cinq, et pourtant le score monte à 100 !", "Répare : chaque étoile compte une seule fois et disparaît. Quand les cinq sont prises, la partie est gagnée."],
        keys: BOTH,
        starter: `# Code écrit par une intelligence artificielle\ndef debut(jeu):\n    jeu.fond = "nuit"\n    jeu.kya = jeu.ajouter("kya", 30, 260)\n    jeu.etoiles = []\n    for i in range(5):\n        jeu.etoiles.append(jeu.ajouter("etoile", 100 + i * 60, 260))\n\ndef boucle(jeu):\n${WALK}    for e in jeu.etoiles:\n        if jeu.kya.touche(e):\n            jeu.score += 1`,
        hints: ["Combien d’images dure le contact ? À chacune, le score augmente.", "`jeu.retirer(e)` enlève l’étoile : elle ne peut plus être touchée.", "Après la boucle : `if jeu.score == 5:`, puis `jeu.gagner(\"Toutes les étoiles !\")`."],
        solution: `def debut(jeu):\n    jeu.fond = "nuit"\n    jeu.kya = jeu.ajouter("kya", 30, 260)\n    jeu.etoiles = []\n    for i in range(5):\n        jeu.etoiles.append(jeu.ajouter("etoile", 100 + i * 60, 260))\n\ndef boucle(jeu):\n${WALK}    for e in jeu.etoiles:\n        if jeu.kya.touche(e):\n            jeu.score += 1\n            jeu.retirer(e)\n    if jeu.score == 5:\n        jeu.gagner("Toutes les étoiles !")`,
        check: (start) => {
          const g = start();
          if (g.all("etoile").length !== 5) return "Il faut cinq étoiles au départ.";
          let seen = 5;
          let bad: string | null = null;
          g.run(150, ["droite"], () => {
            const left = g.all("etoile").length;
            if (!bad && g.score !== 5 - left) bad = left === seen ? "Le score monte encore alors que l’étoile est toujours là." : "Chaque étoile doit compter pour un point, pas plus.";
            if (!bad && g.over && left) bad = "La partie se termine avant la dernière étoile.";
            seen = left;
          });
          if (bad) return bad;
          return g.all("etoile").length ? "Il reste des étoiles que Kya a pourtant touchées." : g.over === "gagne" ? null : "Toutes les étoiles sont prises : il faut appeler jeu.gagner.";
        },
        win: "Trente fois par seconde, c’est beaucoup. Ce bug est l’un des plus fréquents chez les débutants… et chez les machines.",
      },
      {
        id: "jeux-4-3",
        title: "La pluie de mangues",
        text: ["Quatre mangues tombent du ciel. Quand l’une dépasse `y` = 320, elle repart d’en haut (`y` = 0), à un endroit au hasard. Quand Kya en attrape une, elle marque un point et la mangue repart aussi d’en haut."],
        keys: BOTH,
        starter: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.mangues = []\n    for i in range(4):\n        jeu.mangues.append(jeu.ajouter("mangue", 50 + i * 100, i * -70))\n\ndef boucle(jeu):\n${WALK}    for m in jeu.mangues:\n        m.y += 4`,
        hints: ["Dans la boucle `for`, `m` est une mangue : `if m.y > 320:`.", "Pour la faire repartir : `m.y = 0` et `m.x = jeu.hasard(20, 380)`.", "Même chose pour `if jeu.kya.touche(m):`, avec un point en plus."],
        solution: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.mangues = []\n    for i in range(4):\n        jeu.mangues.append(jeu.ajouter("mangue", 50 + i * 100, i * -70))\n\ndef boucle(jeu):\n${WALK}    for m in jeu.mangues:\n        m.y += 4\n        if jeu.kya.touche(m):\n            jeu.score += 1\n            m.y = 0\n            m.x = jeu.hasard(20, 380)\n        if m.y > 320:\n            m.y = 0\n            m.x = jeu.hasard(20, 380)`,
        check: (start) => {
          const g = start();
          const low = { y: -Infinity };
          const xs = new Set<number>();
          g.run(400, [], () => g.all("mangue").forEach((m) => { low.y = Math.max(low.y, m.y); if (m.y >= 0 && m.y < 12) xs.add(m.x); }));
          if (low.y > 340) return "Des mangues tombent sous l’écran et ne remontent jamais.";
          if (low.y < 280) return "Les mangues doivent tomber jusqu’en bas de l’écran.";
          if (g.all("mangue").length !== 4) return "Il doit toujours y avoir quatre mangues.";
          if (xs.size < 5) return "Les mangues retombent toujours au même endroit : utilise jeu.hasard.";
          const h = start();
          const m = h.all("mangue");
          m.forEach((s, i) => s.put(20, -100 - i * 100));
          bump(h, m[0]);
          if (h.score !== 1) return h.score ? "Une mangue attrapée doit rapporter un seul point." : "Kya attrape une mangue, et le score ne change pas.";
          h.run(5);
          return h.score === 1 ? null : "Une mangue attrapée compte plusieurs fois : fais-la repartir d’en haut.";
        },
        win: "Une liste et une boucle pilotent toute la pluie. Change 4 en 10, et c’est l’orage.",
      },
      {
        id: "jeux-4-4",
        title: "Attention, crocodile",
        text: ["Un crocodile fait des allers-retours sur le chemin. Si Kya le touche, la partie est perdue : appelle `jeu.perdre` avec un petit message."],
        keys: ["gauche", "droite", "espace"],
        starter: `def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.kya = jeu.ajouter("kya", 40, 260)\n    jeu.kya.vy = 0\n    jeu.croco = jeu.ajouter("crocodile", 320, 260)\n    jeu.croco.vx = -4\n\ndef boucle(jeu):\n${WALK}    if jeu.appuie("espace") and jeu.kya.y >= 260:\n        jeu.kya.vy = -15\n    jeu.kya.vy += 1\n    jeu.kya.y += jeu.kya.vy\n    if jeu.kya.y > 260:\n        jeu.kya.y = 260\n        jeu.kya.vy = 0\n    jeu.croco.x += jeu.croco.vx\n    if jeu.croco.x < 20 or jeu.croco.x > 380:\n        jeu.croco.vx = -jeu.croco.vx\n`,
        hints: ["C’est le même `touche` que pour la mangue.", "`if jeu.kya.touche(jeu.croco):`, puis `jeu.perdre(\"Croqué !\")`."],
        solution: `def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.kya = jeu.ajouter("kya", 40, 260)\n    jeu.kya.vy = 0\n    jeu.croco = jeu.ajouter("crocodile", 320, 260)\n    jeu.croco.vx = -4\n\ndef boucle(jeu):\n${WALK}    if jeu.appuie("espace") and jeu.kya.y >= 260:\n        jeu.kya.vy = -15\n    jeu.kya.vy += 1\n    jeu.kya.y += jeu.kya.vy\n    if jeu.kya.y > 260:\n        jeu.kya.y = 260\n        jeu.kya.vy = 0\n    jeu.croco.x += jeu.croco.vx\n    if jeu.croco.x < 20 or jeu.croco.x > 380:\n        jeu.croco.vx = -jeu.croco.vx\n    if jeu.kya.touche(jeu.croco):\n        jeu.perdre("Croqué !")`,
        check: (start) => {
          if (start().run(5).over) return "La partie se termine alors que personne n’a touché Kya.";
          const p = path(start(), "crocodile", 30);
          if (p[30].x === p[0].x) return "Le crocodile doit continuer à se promener.";
          const g = start();
          bump(g, only(g, "crocodile"));
          return g.over === "perdu" ? null : "Le crocodile touche Kya, et la partie continue.";
        },
        win: "Un danger, et chaque saut compte. Essaie donc de passer par-dessus !",
      },
    ],
  },
  {
    id: "jeux-5",
    emoji: "⚖️",
    title: "Un jeu juste",
    intro: [
      "Un jeu trop facile ennuie. Un jeu injuste énerve. Entre les deux, il y a le travail du créateur : régler, essayer, régler encore.",
      "Une intelligence artificielle peut écrire un jeu en dix secondes, mais elle n’y joue pas. Elle ne sent pas que c’est trop dur, ou qu’on meurt avant d’avoir bougé. C’est toi, le testeur.",
    ],
    real: "La cuisinière goûte sa sauce avant de servir. Lire la recette ne suffit pas.",
    commands: [
      ["jeu.vies = 3", "des vies (affichées toutes seules)"],
      ["jeu.temps", "les secondes depuis le début"],
      ["jeu.texte = \"Temps : \" + str(jeu.temps)", "afficher une valeur"],
      ["while abs(x - jeu.kya.x) < 100:", "recommencer tant que c’est trop près"],
    ],
    missions: [
      {
        id: "jeux-5-1",
        title: "Trois vies en un clin d’œil",
        text: ["Une intelligence artificielle a donné trois vies à Kya. Mais un seul contact avec le crocodile les prend toutes.", "Corrige : un contact coûte une vie, et Kya revient à son point de départ (`x` = 40). À zéro vie, la partie est perdue."],
        keys: BOTH,
        starter: `# Code écrit par une intelligence artificielle\ndef debut(jeu):\n    jeu.vies = 3\n    jeu.kya = jeu.ajouter("kya", 40, 260)\n    jeu.croco = jeu.ajouter("crocodile", 240, 260)\n\ndef boucle(jeu):\n${WALK}    if jeu.kya.touche(jeu.croco):\n        jeu.vies -= 1\n    if jeu.vies == 0:\n        jeu.perdre("Plus de vies !")`,
        hints: ["Kya reste sur le crocodile : à chaque image, une vie part.", "Ajoute `jeu.kya.x = 40` juste après avoir retiré la vie."],
        solution: `def debut(jeu):\n    jeu.vies = 3\n    jeu.kya = jeu.ajouter("kya", 40, 260)\n    jeu.croco = jeu.ajouter("crocodile", 240, 260)\n\ndef boucle(jeu):\n${WALK}    if jeu.kya.touche(jeu.croco):\n        jeu.vies -= 1\n        jeu.kya.x = 40\n    if jeu.vies == 0:\n        jeu.perdre("Plus de vies !")`,
        check: (start) => {
          const g = start();
          if (g.lives !== 3) return "Kya doit commencer avec trois vies, dans jeu.vies.";
          for (const left of [2, 1, 0]) {
            const [k, c] = [only(g, "kya"), only(g, "crocodile")];
            k.put(c.x, c.y);
            g.step();
            if (g.lives !== left) return "Un contact doit coûter une vie, ni plus ni moins.";
            if (left && Math.abs(only(g, "kya").x - 40) > 10) return "Après un contact, Kya doit revenir à son point de départ.";
            g.run(10);
            if (g.lives !== left) return "Un seul contact coûte encore plusieurs vies.";
            if (left && g.over) return "La partie s’arrête alors qu’il reste des vies.";
          }
          return g.over === "perdu" ? null : "À zéro vie, la partie doit être perdue.";
        },
        win: "Une erreur, une leçon, et on recommence. Sans ce retour au départ, le joueur ne comprenait même pas ce qui s’était passé.",
      },
      {
        id: "jeux-5-2",
        title: "Tenir vingt secondes",
        text: ["Le piment tombe, il faut l’éviter. Donne un but au joueur : s’il tient 20 secondes, il a gagné.", "Affiche aussi le temps dans `jeu.texte`, pour qu’il sache où il en est."],
        keys: BOTH,
        starter: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.piment = jeu.ajouter("piment", 100, 0)\n\ndef boucle(jeu):\n${WALK}    jeu.piment.y += 6\n    if jeu.piment.y > 320:\n        jeu.piment.y = 0\n        jeu.piment.x = jeu.hasard(20, 380)\n    if jeu.kya.touche(jeu.piment):\n        jeu.perdre("Ça pique !")\n`,
        hints: ["`jeu.temps` compte les secondes tout seul.", "`jeu.texte = \"Temps : \" + str(jeu.temps)`", "`if jeu.temps >= 20:`, puis `jeu.gagner(\"Tu as tenu !\")`."],
        solution: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.piment = jeu.ajouter("piment", 100, 0)\n\ndef boucle(jeu):\n${WALK}    jeu.texte = "Temps : " + str(jeu.temps)\n    jeu.piment.y += 6\n    if jeu.piment.y > 320:\n        jeu.piment.y = 0\n        jeu.piment.x = jeu.hasard(20, 380)\n    if jeu.kya.touche(jeu.piment):\n        jeu.perdre("Ça pique !")\n    if jeu.temps >= 20:\n        jeu.gagner("Tu as tenu !")`,
        check: (start) => {
          const g = start();
          const away = () => only(g, "piment").put(200, -60);
          away();
          const texts = new Set<string>();
          g.run(19 * FPS, [], () => { away(); texts.add(g.text); });
          if (g.over) return "La partie se termine avant les 20 secondes.";
          if (texts.size < 10) return "Le temps n’est pas affiché : change jeu.texte dans boucle.";
          g.run(2 * FPS, [], away);
          if ((g.over as string) !== "gagne") return "Après 20 secondes, le joueur doit gagner.";
          const h = start();
          bump(h, only(h, "piment"));
          return h.over === "perdu" ? null : "Le piment doit toujours faire perdre.";
        },
        win: "Vingt secondes, ça paraît court. Joue, et tu verras. Un but clair change tout.",
      },
      {
        id: "jeux-5-3",
        title: "De plus en plus impossible",
        text: ["« Plus on marque, plus le piment va vite » : bonne idée ! Mais l’intelligence artificielle n’a pas mis de limite. Au score de 30, le piment tombe en une image, et personne ne peut l’éviter.", "Garde l’accélération, mais la vitesse ne doit jamais dépasser 12."],
        keys: BOTH,
        starter: `# Code écrit par une intelligence artificielle\ndef debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.piment = jeu.ajouter("piment", 100, 0)\n\ndef boucle(jeu):\n${WALK}    vitesse = 4 + jeu.score * 10\n    jeu.piment.y += vitesse\n    if jeu.piment.y > 320:\n        jeu.score += 1\n        jeu.piment.y = 0\n        jeu.piment.x = jeu.hasard(20, 380)\n    if jeu.kya.touche(jeu.piment):\n        jeu.perdre("Ça pique !")`,
        hints: ["`min(a, b)` garde le plus petit des deux.", "`vitesse = min(12, 4 + jeu.score)` : 4, 5, 6… puis toujours 12."],
        solution: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.piment = jeu.ajouter("piment", 100, 0)\n\ndef boucle(jeu):\n${WALK}    vitesse = min(12, 4 + jeu.score)\n    jeu.piment.y += vitesse\n    if jeu.piment.y > 320:\n        jeu.score += 1\n        jeu.piment.y = 0\n        jeu.piment.x = jeu.hasard(20, 380)\n    if jeu.kya.touche(jeu.piment):\n        jeu.perdre("Ça pique !")`,
        check: (start) => {
          const speed = (score: number) => {
            const g = start();
            g.set("score", score);
            const p = only(g, "piment");
            p.put(40, 100);
            g.step();
            return only(g, "piment").y - 100;
          };
          const [a, b, c] = [speed(0), speed(3), speed(100)];
          if (a <= 0) return "Le piment doit tomber dès le début.";
          if (a > 8) return "Dès le départ, c’est trop rapide pour un débutant.";
          if (b > 12 || c > 12) return "Le piment dépasse encore la vitesse de 12.";
          if (b <= a) return "Le piment doit accélérer quand le score monte.";
          return c < b ? "À un score très élevé, le piment ne doit pas ralentir." : null;
        },
        win: "Difficile, mais possible : c’est là qu’on s’amuse. Une formule sans limite finit toujours par exploser.",
      },
      {
        id: "jeux-5-4",
        title: "Perdu avant d’avoir joué",
        text: ["Au début de la partie, le crocodile apparaît au hasard… parfois sur Kya. Le joueur perd sans avoir touché une touche. Relance plusieurs fois : tu verras.", "Le crocodile doit toujours apparaître au hasard, mais à 100 pixels au moins de Kya."],
        keys: BOTH,
        starter: `# Code écrit par une intelligence artificielle\ndef debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    x = jeu.hasard(20, 380)\n    jeu.croco = jeu.ajouter("crocodile", x, 260)\n\ndef boucle(jeu):\n${WALK}    if jeu.kya.touche(jeu.croco):\n        jeu.perdre("Croqué !")`,
        hints: ["Tire un nombre au hasard. S’il est trop près, tire encore.", "`while abs(x - jeu.kya.x) < 100:`, puis dans la boucle `x = jeu.hasard(20, 380)`."],
        solution: `def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    x = jeu.hasard(20, 380)\n    while abs(x - jeu.kya.x) < 100:\n        x = jeu.hasard(20, 380)\n    jeu.croco = jeu.ajouter("crocodile", x, 260)\n\ndef boucle(jeu):\n${WALK}    if jeu.kya.touche(jeu.croco):\n        jeu.perdre("Croqué !")`,
        check: (start) => {
          const xs = new Set<number>();
          for (let seed = 1; seed <= 40; seed++) {
            const g = start(seed);
            const [k, c] = [only(g, "kya"), only(g, "crocodile")];
            if (Math.hypot(c.x - k.x, c.y - k.y) < 100) return "Dans certaines parties, le crocodile apparaît encore trop près de Kya.";
            if (c.x < 0 || c.x > WIDTH) return "Le crocodile apparaît parfois hors de l’écran.";
            xs.add(c.x);
          }
          if (xs.size < 8) return "Le crocodile doit encore apparaître au hasard.";
          const g = start();
          bump(g, only(g, "crocodile"));
          return g.over === "perdu" ? null : "Toucher le crocodile doit toujours faire perdre.";
        },
        win: "Ce bug n’arrive pas à chaque partie : c’est le plus sournois. Voilà pourquoi on teste un jeu dix fois, pas une.",
      },
    ],
  },
  {
    id: "jeux-6",
    emoji: "🏆",
    title: "Ton jeu à toi",
    intro: [
      "Tu sais placer, bouger, lire les touches, détecter un contact et régler la difficulté. Les grands jeux sont faits des mêmes briques, en plus grand nombre.",
      "Tu as écrit `debut` et `boucle`. Avec `pygame`, l’outil Python le plus connu pour les jeux, tu retrouveras la même idée : préparer une fois, puis répéter 30 ou 60 fois par seconde.",
    ],
    real: "Le meilleur test : donne ton téléphone à un ami, ne dis rien, et regarde. S’il sourit, c’est gagné. S’il demande « je fais quoi ? », ajoute un texte.",
    commands: [
      ["print(jeu.kya.x)", "voir une valeur sous l’écran, pour chercher un bug"],
      ["if jeu.score == 10:", "donner un but"],
    ],
    missions: [
      {
        id: "jeux-6-1",
        title: "Le jeu livré trop vite",
        text: ["Une intelligence artificielle a livré ce jeu en dix secondes. Il se lance, et il est plein de bugs. Joue, et trouve les trois :", "Kya peut sortir de l’écran ; une mangue attrapée rapporte des points sans fin ; et le piment ne tombe qu’une seule fois, puis il n’y a plus aucun danger."],
        keys: BOTH,
        starter: '# Jeu écrit par une intelligence artificielle\ndef debut(jeu):\n    jeu.fond = "soir"\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.mangue = jeu.ajouter("mangue", 100, 260)\n    jeu.piment = jeu.ajouter("piment", 300, 0)\n\ndef boucle(jeu):\n    if jeu.appuie("droite"):\n        jeu.kya.x += 6\n    if jeu.appuie("gauche"):\n        jeu.kya.x -= 6\n    if jeu.kya.touche(jeu.mangue):\n        jeu.score += 1\n    jeu.piment.y += 5\n    if jeu.kya.touche(jeu.piment):\n        jeu.perdre("Ça pique !")',
        hints: ["Les bords : reprends les conditions du chapitre 3.", "La mangue doit partir ailleurs : `jeu.mangue.x = jeu.hasard(20, 380)`.", "Le piment : quand `y` dépasse 320, il repart de 0, à un endroit au hasard."],
        solution: `def debut(jeu):\n    jeu.fond = "soir"\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n    jeu.mangue = jeu.ajouter("mangue", 100, 260)\n    jeu.piment = jeu.ajouter("piment", 300, 0)\n\ndef boucle(jeu):\n${WALK}    if jeu.kya.touche(jeu.mangue):\n        jeu.score += 1\n        jeu.mangue.x = jeu.hasard(20, 380)\n    jeu.piment.y += 5\n    if jeu.piment.y > 320:\n        jeu.piment.y = 0\n        jeu.piment.x = jeu.hasard(20, 380)\n    if jeu.kya.touche(jeu.piment):\n        jeu.perdre("Ça pique !")`,
        check: (start) => {
          const away = (g: Game) => only(g, "piment").put(200, -100);
          for (const k of BOTH) {
            const g = start();
            let out = false;
            g.run(150, [k], () => { away(g); const x = only(g, "kya").x; out ||= x < 0 || x > WIDTH; });
            if (out) return "Premier bug : Kya peut encore sortir de l’écran.";
            if (only(g, "kya").x === 200) return `La touche "${k}" ne fait plus rien.`;
          }
          const g = start();
          away(g);
          bump(g, only(g, "mangue"));
          if (g.score !== 1) return "Une mangue attrapée doit rapporter un point.";
          let moved = 0;
          for (let seed = 1; seed <= 6; seed++) {
            const h = start(seed);
            away(h);
            bump(h, only(h, "mangue"));
            const m = h.all("mangue")[0];
            if (!m || !m.hits(only(h, "kya"))) moved++;
          }
          if (moved < 3) return "Deuxième bug : la mangue attrapée reste là et rapporte des points sans fin.";
          const h = start();
          only(h, "kya").put(200, -400);
          let drops = 0;
          let last = only(h, "piment").y;
          h.run(400, [], () => { const y = only(h, "piment").y; if (y < last - 100) drops++; last = y; });
          if (drops < 2) return "Troisième bug : le piment ne tombe qu’une fois.";
          const z = start();
          bump(z, only(z, "piment"));
          return z.over === "perdu" ? null : "Le piment doit toujours faire perdre.";
        },
        win: "Trois bugs, et pas un seul message d’erreur. Écrire vite, une machine sait faire. Jouer, sentir et réparer, c’est ton métier.",
      },
      {
        id: "jeux-6-2",
        title: "Invente ton jeu",
        text: ["À toi ! Choisis une idée : attraper, éviter, traverser, tenir le plus longtemps… et fabrique-la.", "Il faut au moins trois lutins, un personnage qui obéit aux touches sans quitter l’écran, et un contact qui change quelque chose : le score, les vies, ou la fin de la partie."],
        keys: [...KEYS],
        starter: 'def debut(jeu):\n    jeu.fond = "jour"\n    jeu.texte = "Le titre de mon jeu"\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n\ndef boucle(jeu):\n    if jeu.appuie("droite") and jeu.kya.x < 380:\n        jeu.kya.x += 6',
        hints: ["Commence petit : reprends un jeu du chapitre 4, et change une chose.", "Change les images et le fond : une pirogue qui évite des crocodiles, un taxi qui évite des motos, un singe qui attrape des ananas.", "Fais essayer quelqu’un, puis règle la vitesse."],
        solution: `def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.texte = "Les poissons du fleuve Congo"\n    jeu.vies = 3\n    jeu.kya = jeu.ajouter("pirogue", 200, 260)\n    jeu.kya.taille = 56\n    jeu.poisson = jeu.ajouter("poisson", 100, 0)\n    jeu.croco = jeu.ajouter("crocodile", 300, -150)\n\ndef remonter(jeu, lutin):\n    lutin.y = 0\n    lutin.x = jeu.hasard(20, 380)\n\ndef boucle(jeu):\n${WALK}    jeu.poisson.y += 4\n    jeu.croco.y += min(10, 4 + jeu.score / 2)\n    if jeu.kya.touche(jeu.poisson):\n        jeu.score += 1\n        remonter(jeu, jeu.poisson)\n    if jeu.kya.touche(jeu.croco):\n        jeu.vies -= 1\n        remonter(jeu, jeu.croco)\n    if jeu.poisson.y > 320:\n        remonter(jeu, jeu.poisson)\n    if jeu.croco.y > 320:\n        remonter(jeu, jeu.croco)\n    if jeu.vies == 0:\n        jeu.perdre("Le fleuve a gagné !")\n    if jeu.score == 10:\n        jeu.gagner("Quelle pêche !")`,
        check: (start) => {
          const first = start().run(1);
          if (first.over) return "La partie se termine dès la première image.";
          if (first.all().length < 3) return `Il faut au moins trois lutins à l’écran, tu en as ${first.all().length}.`;
          // Le personnage : le lutin qui ne finit pas au même endroit selon la touche appuyée.
          const after = (keys: Key[]) => start().run(8, keys).all();
          const idle = after([]);
          let hero = -1;
          for (const k of KEYS) {
            const now = after([k]);
            hero = hero >= 0 ? hero : now.findIndex((s, i) => idle[i] && (s.x !== idle[i].x || s.y !== idle[i].y));
          }
          if (hero < 0) return "Aucun lutin n’obéit aux touches.";
          const state = (g: Game) => `${g.score}|${String(g.lives)}|${g.over}`;
          for (const k of KEYS) {
            const g = start();
            const me = g.all()[hero];
            let out = false;
            g.run(150, [k], () => { out ||= me.visible && (me.x < -30 || me.x > WIDTH + 30 || me.y < -30 || me.y > HEIGHT + 30); });
            if (out) return `En gardant la touche "${k}" appuyée, ton personnage sort de l’écran.`;
          }
          const others = first.all().length;
          for (let i = 0; i < others; i++) {
            if (i === hero) continue;
            const [g, calm] = [start(), start()];
            const [me, it] = [g.all()[hero], g.all()[i]];
            if (!it) continue;
            it.put(me.x, me.y);
            if (state(g.run(2)) !== state(calm.run(2))) return null;
          }
          return "Quand ton personnage touche les autres lutins, rien ne change : ajoute un point, une vie perdue ou une fin.";
        },
        win: "Tu as créé un jeu. Pas joué : créé. Montre-le, regarde les gens jouer, et améliore-le. C’est exactement comme ça que font les studios.",
      },
    ],
  },
];

export const GAME_MISSIONS: GameMission[] = GAME_CHAPTERS.flatMap((c) => c.missions);
export const findGameMission = (id: string) => GAME_MISSIONS.find((m) => m.id === id);

export type Verdict = { ok: boolean; message: string; error: GameError | null };

/** Joue la mission à la place de l'élève. Le serveur appelle la même fonction. */
export function judgeGame(m: GameMission, code: string): Verdict {
  const budget = { left: 1_500_000 };
  try {
    const bad = m.check((seed) => new Game(code, seed, budget));
    return { ok: !bad, message: bad ?? m.win, error: null };
  } catch (e) {
    if (!(e instanceof GameError)) throw e;
    return { ok: false, message: e.message, error: e };
  }
}
