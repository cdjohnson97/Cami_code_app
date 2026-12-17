// Le parcours Git (/git) : 6 chapitres, une courte leçon puis des missions à faire dans le terminal simulé (sim.ts).
// Une mission regarde où on arrive, pas les mots exacts tapés : plusieurs chemins sont bons. `solution` est une façon de
// la réussir (vérifiée par tests/unit/git.test.ts, comme le fait que rien n'est réussi au départ).
// Les `code` entre accents graves sont mis en forme par la page.
import { ancestors, colleague, currentBranch, emptyState, filesOf, hasMarkers, headCommit, isClean, replay, run, untracked, writeLine, type Files, type GitState } from "./sim";

export type Ctx = { s: GitState; lines: string[]; /** Tous les états traversés, départ compris. */ trail: GitState[] };
export type Goal = { label: string; done: (c: Ctx) => boolean };
export type Mission = { id: string; title: string; text: string[]; start: () => GitState; goals: Goal[]; hints: string[]; solution: string[]; win: string };
export type GitChapter = { id: string; emoji: string; title: string; intro: string[]; real: string; commands: [cmd: string, what: string][]; missions: Mission[] };

const typed = (re: RegExp) => (c: Ctx) => c.lines.some((l) => re.test(l.replace(/\s+/g, " ")));
const tip = (s: GitState, b = "main") => filesOf(s, s.branches[b]);
const count = (s: GitState, b = "main") => ancestors(s, s.branches[b]).size;
const same = (a: Files, b: Files) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const noMarkers = (f: Files) => !Object.values(f).some(hasMarkers);
const base = (files: Files, msg = "Premier commit", ...more: string[]) => replay(emptyState(files), ["git init", "git add .", `git commit -m "${msg}"`, ...more]);

const ACCUEIL = "Bienvenue à Brazzaville\nLa ville verte au bord du fleuve";
const HORAIRES = "Marché Total\nOuvert de 8 h à 17 h\nFermé le dimanche";
const URL = "https://github.com/merveille/guide";

/** Le guide de Merveille, déjà sur GitHub. */
const online = () => colleague(colleague(emptyState(), "main", "Crée le guide", { "accueil.txt": ACCUEIL }), "main", "Ajoute les horaires du marché", { "horaires.txt": HORAIRES });
const cloned = (...lines: string[]) => replay(online(), [`git clone ${URL}`, ...lines]);
const github = (s: GitState) => s.remote?.branches ?? {};

export const GIT_CHAPTERS: GitChapter[] = [
  {
    id: "git-1",
    emoji: "📸",
    title: "Enregistrer son travail",
    intro: [
      "Tu as déjà gardé des fichiers comme `rapport-final.docx`, `rapport-final-2.docx`, puis `rapport-final-vraiment-final.docx` ? Git règle ce problème. Il garde toutes les versions de ton projet, avec la date, l’auteur et la raison de chaque changement.",
      "Une version enregistrée s’appelle un `commit`. C’est une photo du projet à un moment donné. On la prend en deux temps : `git add` choisit les fichiers qui seront sur la photo, puis `git commit` prend la photo.",
    ],
    real: "Imagine un photographe de mariage à Poto-Poto. Il place d’abord les invités devant l’appareil : c’est `git add`. Ensuite il appuie sur le bouton : c’est `git commit`. Ceux qui ne sont pas placés ne sont pas sur la photo.",
    commands: [
      ["git init", "Git commence à suivre ce dossier"],
      ["git status", "voir ce qui a changé"],
      ["git add fichier", "préparer un fichier (git add . pour tous)"],
      ['git commit -m "message"', "enregistrer ce qui est préparé"],
      ["git diff", "voir les lignes changées"],
    ],
    missions: [
      {
        id: "git-1-1",
        title: "Réveiller Git",
        text: ["Kya prépare un guide de Brazzaville. Le fichier `accueil.txt` est déjà là, mais Git ne surveille pas encore ce dossier.", "Demande à Git de suivre le dossier, puis regarde ce qu’il voit."],
        start: () => emptyState({ "accueil.txt": ACCUEIL }),
        goals: [
          { label: "Git suit le dossier", done: ({ s }) => s.inited },
          { label: "Tu as demandé à Git ce qu’il voit", done: ({ lines, trail }) => lines.some((l, i) => /^git status/.test(l) && trail[i + 1].inited) },
        ],
        hints: ["La commande pour démarrer Git se trouve en haut de la liste des commandes.", "Après `git init`, la commande qui montre l’état du projet est `git status`."],
        solution: ["git init", "git status"],
        win: "Git voit accueil.txt, mais le range dans les fichiers qu’il ne suit pas encore. Au prochain exercice, tu l’enregistres.",
      },
      {
        id: "git-1-2",
        title: "Ton premier commit",
        text: ["Prépare `accueil.txt`, puis enregistre-le avec un message qui dit ce que tu as fait.", "Regarde bien les zones sous le terminal : le fichier passe du dossier à la zone de préparation, puis dans l’historique."],
        start: () => replay(emptyState({ "accueil.txt": ACCUEIL }), ["git init"]),
        goals: [
          { label: "accueil.txt est passé par la zone de préparation", done: ({ trail }) => trail.some((t) => "accueil.txt" in t.index) },
          { label: "accueil.txt est enregistré dans un commit", done: ({ s }) => "accueil.txt" in tip(s) },
        ],
        hints: ["Il faut deux commandes : d’abord `git add`, ensuite `git commit`.", "Le message se met entre guillemets après `-m`."],
        solution: ["git add accueil.txt", 'git commit -m "Ajoute la page d’accueil"'],
        win: "Bravo, c’est ta première photo du projet. Même si tu casses tout, tu pourras y revenir.",
      },
      {
        id: "git-1-3",
        title: "Changer, regarder, enregistrer",
        text: ["Ajoute une ligne à `accueil.txt` pour parler d’un lieu que tu aimes. Clique sur le fichier pour l’ouvrir, ou tape `nano accueil.txt`.", "Avant d’enregistrer, regarde ce que tu as changé avec `git diff`. C’est un très bon réflexe."],
        start: () => base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil"),
        goals: [
          { label: "Tu as changé accueil.txt", done: ({ trail }) => trail.some((t) => t.work["accueil.txt"] !== ACCUEIL) },
          { label: "Tu as regardé tes changements avec git diff", done: ({ lines, trail }) => lines.some((l, i) => /^git diff/.test(l) && trail[i + 1].work["accueil.txt"] !== ACCUEIL) },
          { label: "Le changement est enregistré dans un 2e commit", done: ({ s }) => count(s) >= 2 && "accueil.txt" in tip(s) && tip(s)["accueil.txt"] !== ACCUEIL },
        ],
        hints: ["Tu peux aussi ajouter une ligne sans ouvrir le fichier : `echo \"ma ligne\" >> accueil.txt`.", "`git diff` montre les changements pas encore préparés : utilise-le avant `git add`."],
        solution: ['echo "À voir : les rapides du Djoué" >> accueil.txt', "git diff", "git add accueil.txt", 'git commit -m "Ajoute les rapides du Djoué"'],
        win: "Les lignes vertes avec un + sont ajoutées, les rouges avec un - sont retirées. Tu sais maintenant relire ton travail.",
      },
      {
        id: "git-1-4",
        title: "Choisir ce qu’on enregistre",
        text: ["Deux nouveaux fichiers attendent. `menu.txt` est prêt, mais `brouillon.txt` contient des notes personnelles.", "Enregistre seulement `menu.txt`. Le brouillon doit rester dans ton dossier, sans entrer dans l’historique."],
        start: () => replay(base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil"), ['echo "Saka-saka, maboké, poisson salé" > menu.txt', 'echo "Appeler Papa Mabiala demain" > brouillon.txt']),
        goals: [
          { label: "menu.txt est enregistré", done: ({ s }) => "menu.txt" in tip(s) },
          { label: "brouillon.txt n’est dans aucun commit", done: ({ s }) => "menu.txt" in tip(s) && !s.order.some((c) => "brouillon.txt" in s.commits[c].files) },
          { label: "brouillon.txt est toujours dans le dossier", done: ({ s }) => "menu.txt" in tip(s) && "brouillon.txt" in s.work },
        ],
        hints: ["`git add .` prend tout : ici, ce n’est pas ce que tu veux.", "Donne le nom du fichier à `git add`."],
        solution: ["git add menu.txt", 'git commit -m "Ajoute le menu"'],
        win: "C’est tout l’intérêt de la zone de préparation : tu décides de ce qui est sur la photo.",
      },
    ],
  },
  {
    id: "git-2",
    emoji: "⏪",
    title: "Revenir en arrière",
    intro: [
      "Tout le monde fait des erreurs. Avec Git, presque rien n’est perdu : ce qui est dans un commit peut toujours être retrouvé.",
      "La bonne commande dépend de l’endroit où se trouve l’erreur. Dans ton dossier ? `git restore`. Dans la zone de préparation ? `git restore --staged`. Déjà dans un commit ? `git revert`, qui crée un nouveau commit faisant l’inverse.",
    ],
    real: "Dans un cahier de comptes, on n’arrache pas une page fausse : on écrit une ligne qui corrige. `git revert` fait pareil. Tout le monde voit l’erreur et sa correction.",
    commands: [
      ["git log --oneline", "lire l’historique, une ligne par commit"],
      ["git checkout identifiant", "regarder une ancienne version"],
      ["git switch main", "revenir au présent"],
      ["git restore fichier", "oublier les changements pas enregistrés"],
      ["git restore --staged fichier", "sortir un fichier de la préparation"],
      ["git revert identifiant", "annuler un commit avec un autre commit"],
    ],
    missions: [
      {
        id: "git-2-1",
        title: "Voyager dans le temps",
        text: ["Le guide a déjà trois versions. Affiche l’historique, puis va regarder le projet comme il était au tout premier commit.", "Ensuite, reviens au présent, sur la branche `main`."],
        start: () => base({ "accueil.txt": "Bienvenue" }, "Crée le guide", `echo "Bienvenue à Brazzaville" > accueil.txt`, 'git commit -am "Précise la ville"', 'echo "Saka-saka, maboké" > menu.txt', "git add .", 'git commit -m "Ajoute le menu"'),
        goals: [
          { label: "Tu as affiché l’historique", done: typed(/^git log/) },
          { label: "Tu as regardé le premier commit", done: ({ trail }) => trail.some((t) => !currentBranch(t) && headCommit(t) === t.order[0]) },
          { label: "Tu es de retour sur main", done: ({ s, trail }) => currentBranch(s) === "main" && trail.some((t) => !currentBranch(t) && headCommit(t) === t.order[0]) },
        ],
        hints: ["`git log --oneline` affiche les identifiants. Le plus ancien est tout en bas.", "Tape `git checkout` suivi de l’identifiant du premier commit. `HEAD~2` marche aussi : deux commits en arrière."],
        solution: ["git log --oneline", "git checkout HEAD~2", "git switch main"],
        win: "Tu as vu le dossier changer sous tes yeux : le menu avait disparu, puis il est revenu.",
      },
      {
        id: "git-2-2",
        title: "Réparer un fichier cassé",
        text: ["Catastrophe : le chat a marché sur le clavier et `accueil.txt` est illisible. Heureusement, la bonne version est dans le dernier commit.", "Regarde les dégâts, puis remets le fichier comme avant."],
        start: () => replay(base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil"), [writeLine("accueil.txt", "Bienvjjjjjj à Brazzzzzz;;;;;\nqsdqsd")]),
        goals: [{ label: "accueil.txt est comme dans le dernier commit", done: ({ s }) => s.work["accueil.txt"] === ACCUEIL && isClean(s) && count(s) === 1 }],
        hints: ["`git diff` montre ce que le chat a changé.", "La commande `git restore` remet un fichier comme dans sa dernière version enregistrée."],
        solution: ["git restore accueil.txt"],
        win: "Réparé. Attention : `git restore` efface vraiment les changements pas encore enregistrés. Regarde toujours `git diff` avant.",
      },
      {
        id: "git-2-3",
        title: "Pas ce fichier-là !",
        text: ["Tu as tapé `git add .` un peu vite : `secrets.txt` contient un mot de passe, et il est prêt à partir dans le commit.", "Sors-le de la préparation sans l’effacer, puis enregistre seulement `menu.txt`."],
        start: () => replay(base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil"), ['echo "Saka-saka, maboké" > menu.txt', 'echo "mot de passe : mangue2026" > secrets.txt', "git add ."]),
        goals: [
          { label: "secrets.txt n’est plus préparé", done: ({ s }) => !("secrets.txt" in s.index) },
          { label: "secrets.txt est toujours dans le dossier", done: ({ s, lines }) => lines.length > 0 && "secrets.txt" in s.work && !("secrets.txt" in s.index) },
          { label: "menu.txt est enregistré, sans le secret", done: ({ s }) => "menu.txt" in tip(s) && !s.order.some((c) => "secrets.txt" in s.commits[c].files) },
        ],
        hints: ["`git status` montre ce qui est préparé.", "`git restore` a une option pour agir sur la zone de préparation : `--staged`."],
        solution: ["git restore --staged secrets.txt", 'git commit -m "Ajoute le menu"'],
        win: "Un mot de passe enregistré puis envoyé en ligne doit être changé : même supprimé, il reste dans l’historique. Tu l’as évité.",
      },
      {
        id: "git-2-4",
        title: "Annuler un commit",
        text: ["Quelqu’un a enregistré un mauvais prix : un poisson salé à 50 000 francs ! Un autre commit, correct, est venu après.", "Annule seulement le commit du prix, sans perdre celui du marché et sans effacer l’historique."],
        start: () => base({ "prix.txt": "Poisson salé : 2 500 FCFA" }, "Ajoute les prix", 'echo "Poisson salé : 50 000 FCFA" > prix.txt', 'git commit -am "Change le prix du poisson"', writeLine("marche.txt", "Marché Total, tous les jours"), "git add .", 'git commit -m "Ajoute le marché"'),
        goals: [
          { label: "Le bon prix est revenu dans le dernier commit", done: ({ s }) => tip(s)["prix.txt"] === "Poisson salé : 2 500 FCFA" },
          { label: "Le marché est toujours là", done: ({ s }) => tip(s)["prix.txt"] === "Poisson salé : 2 500 FCFA" && "marche.txt" in tip(s) },
          { label: "Tous les anciens commits sont encore dans l’historique", done: ({ s }) => count(s) >= 4 && s.order.slice(0, 3).every((c) => ancestors(s, s.branches.main).has(c)) },
        ],
        hints: ["Le commit à annuler n’est pas le dernier. `git log --oneline` te donne son identifiant.", "`git revert` suivi de l’identifiant, ou de `HEAD~1` (le commit juste avant le dernier)."],
        solution: ["git log --oneline", "git revert HEAD~1"],
        win: "L’erreur et sa correction sont toutes les deux dans l’historique. C’est la façon propre d’annuler un travail déjà partagé.",
      },
    ],
  },
  {
    id: "git-3",
    emoji: "🌿",
    title: "Les branches",
    intro: [
      "Tu veux essayer une idée sans risquer d’abîmer la version qui marche ? Crée une `branche`. C’est une ligne de travail à part, qui part d’un commit.",
      "La branche principale s’appelle `main`. Tant que tu travailles sur une autre branche, `main` ne bouge pas. Si l’idée est bonne, tu la ramènes dans `main`. Sinon, tu l’oublies.",
    ],
    real: "Une cuisinière garde sa recette de maboké qui plaît à tout le monde. Pour essayer un nouvel ingrédient, elle fait une petite marmite à côté. La grande marmite, c’est `main`.",
    commands: [
      ["git branch", "voir les branches (* : où tu es)"],
      ["git switch -c nom", "créer une branche et y aller"],
      ["git switch nom", "changer de branche"],
      ["git log --oneline --all", "voir les commits de toutes les branches"],
    ],
    missions: [
      {
        id: "git-3-1",
        title: "Une nouvelle ligne de travail",
        text: ["Kya veut ajouter un menu au guide, mais elle n’est pas sûre du résultat. Crée une branche nommée `menu` et place-toi dessus.", "Dans le dessin, regarde l’étiquette qui apparaît."],
        start: () => base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil"),
        goals: [
          { label: "La branche menu existe", done: ({ s }) => "menu" in s.branches },
          { label: "Tu es sur la branche menu", done: ({ s }) => currentBranch(s) === "menu" },
        ],
        hints: ["`git switch` change de branche. Avec `-c`, il la crée aussi."],
        solution: ["git switch -c menu"],
        win: "Les deux étiquettes sont sur le même commit : une branche n’est qu’une étiquette qui avance avec toi.",
      },
      {
        id: "git-3-2",
        title: "Deux mondes séparés",
        text: ["Tu es sur la branche `menu`. Crée un fichier `menu.txt` avec un plat que tu aimes et enregistre-le.", "Reviens ensuite sur `main` et regarde ton dossier : où est passé le fichier ?"],
        start: () => base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil", "git switch -c menu"),
        goals: [
          { label: "menu.txt est enregistré sur la branche menu", done: ({ s }) => "menu" in s.branches && "menu.txt" in tip(s, "menu") },
          { label: "main n’a pas changé", done: ({ s }) => "menu.txt" in tip(s, "menu") && count(s) === 1 },
          { label: "Tu es revenu·e sur main", done: ({ s }) => currentBranch(s) === "main" && "menu.txt" in tip(s, "menu") },
        ],
        hints: ["Pour créer le fichier : `echo \"Saka-saka\" > menu.txt`, ou `nano menu.txt`.", "Il faut `git add` et `git commit` avant de changer de branche, puis `git switch main`."],
        solution: ['echo "Saka-saka" > menu.txt', "git add menu.txt", 'git commit -m "Ajoute le menu"', "git switch main"],
        win: "menu.txt a disparu du dossier, mais il n’est pas perdu : il t’attend sur la branche menu.",
      },
      {
        id: "git-3-3",
        title: "Les chemins se séparent",
        text: ["La branche `menu` a déjà un commit. Pendant ce temps, il faut ajouter les horaires du marché sur `main`.", "Enregistre un fichier `horaires.txt` sur `main`. Les deux branches auront alors chacune leur propre commit."],
        start: () => base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil", "git switch -c menu", 'echo "Saka-saka, maboké" > menu.txt', "git add .", 'git commit -m "Ajoute le menu"'),
        goals: [
          { label: "horaires.txt est enregistré sur main", done: ({ s }) => "horaires.txt" in tip(s) },
          { label: "La branche menu n’a pas les horaires", done: ({ s }) => "horaires.txt" in tip(s) && "menu" in s.branches && !("horaires.txt" in tip(s, "menu")) && "menu.txt" in tip(s, "menu") },
        ],
        hints: ["Regarde d’abord sur quelle branche tu es : `git branch`.", "Va sur `main` avant de créer le fichier."],
        solution: ["git switch main", 'echo "Ouvert de 8 h à 17 h" > horaires.txt', "git add .", 'git commit -m "Ajoute les horaires"'],
        win: "Regarde le dessin : le chemin se sépare en deux. Au prochain chapitre, tu les réunis.",
      },
    ],
  },
  {
    id: "git-4",
    emoji: "🤝",
    title: "Fusionner et régler un conflit",
    intro: [
      "`git merge` ramène le travail d’une branche dans celle où tu es. Place-toi d’abord sur la branche qui doit recevoir, souvent `main`.",
      "Si deux branches ont changé la même ligne, Git ne devine pas laquelle garder : il y a un `conflit`. Ce n’est pas une panne. Git écrit les deux versions dans le fichier, et c’est toi qui choisis.",
    ],
    real: "Grâce et Junior corrigent la même affiche, chacun sur sa copie. S’ils ont changé des lignes différentes, on garde tout. S’ils ont changé la même heure d’ouverture, il faut se parler et décider.",
    commands: [
      ["git merge nom", "ramener la branche « nom » ici"],
      ["git merge --abort", "abandonner une fusion en conflit"],
      ["git branch -d nom", "supprimer une branche déjà fusionnée"],
      ["git commit", "terminer une fusion après un conflit"],
    ],
    missions: [
      {
        id: "git-4-1",
        title: "Ramener le menu",
        text: ["Le menu est prêt sur la branche `menu`, et `main` n’a pas bougé depuis. Tu es sur `main` : ramène le menu.", "La branche n’est alors plus utile : supprime-la."],
        start: () => base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil", "git switch -c menu", 'echo "Saka-saka, maboké" > menu.txt', "git add .", 'git commit -m "Ajoute le menu"', "git switch main"),
        goals: [
          { label: "main contient le menu", done: ({ s }) => "menu.txt" in tip(s) },
          { label: "La branche menu est supprimée", done: ({ s }) => !("menu" in s.branches) },
        ],
        hints: ["`git merge` suivi du nom de la branche à ramener.", "Pour supprimer une branche : `git branch -d`."],
        solution: ["git merge menu", "git branch -d menu"],
        win: "Comme main n’avait rien de nouveau, Git a juste avancé son étiquette. On appelle ça une avance rapide.",
      },
      {
        id: "git-4-2",
        title: "Réunir deux chemins",
        text: ["Cette fois, `main` et `menu` ont chacune avancé de leur côté, mais dans des fichiers différents.", "Ramène `menu` dans `main` et regarde le commit spécial que Git crée."],
        start: () => base({ "accueil.txt": ACCUEIL }, "Ajoute la page d’accueil", "git switch -c menu", 'echo "Saka-saka, maboké" > menu.txt', "git add .", 'git commit -m "Ajoute le menu"', "git switch main", 'echo "Ouvert de 8 h à 17 h" > horaires.txt', "git add .", 'git commit -m "Ajoute les horaires"', "git switch menu"),
        goals: [
          { label: "main contient le menu et les horaires", done: ({ s }) => "menu.txt" in tip(s) && "horaires.txt" in tip(s) },
          { label: "Les deux chemins se rejoignent dans un commit de fusion", done: ({ s }) => [...ancestors(s, s.branches.main)].some((c) => s.commits[c].parents.length === 2) && "menu.txt" in tip(s) },
        ],
        hints: ["Attention : tu es sur `menu`. C’est `main` qui doit recevoir.", "`git switch main`, puis `git merge menu`."],
        solution: ["git switch main", "git merge menu"],
        win: "Ce commit a deux parents : il raconte que deux lignes de travail se sont réunies.",
      },
      {
        id: "git-4-3",
        title: "Ton premier conflit",
        text: ["Sur `main`, le marché ferme à 18 h. Sur la branche `samedi`, il ferme à 20 h. Fusionne `samedi` dans `main` : Git va te demander de choisir.", "Ouvre `horaires.txt`, garde la bonne ligne (à toi de décider) et enlève les trois lignes de marques `<<<<<<<`, `=======` et `>>>>>>>`. Prépare ensuite le fichier et termine avec `git commit`."],
        start: () => base({ "horaires.txt": HORAIRES }, "Ajoute les horaires", "git switch -c samedi", writeLine("horaires.txt", HORAIRES.replace("17 h", "20 h")), 'git commit -am "Ferme à 20 h"', "git switch main", writeLine("horaires.txt", HORAIRES.replace("17 h", "18 h")), 'git commit -am "Ferme à 18 h"'),
        goals: [
          { label: "Tu as lancé la fusion et vu le conflit", done: ({ trail }) => trail.some((t) => t.merging) },
          { label: "horaires.txt n’a plus de marques de conflit", done: ({ s, trail }) => trail.some((t) => t.merging) && noMarkers(s.work) },
          { label: "La fusion est enregistrée", done: ({ s }) => !s.merging && noMarkers(tip(s)) && "samedi" in s.branches && ancestors(s, s.branches.main).has(s.branches.samedi!) },
        ],
        hints: ["Entre `<<<<<<< HEAD` et `=======`, c’est la version de ta branche. Entre `=======` et `>>>>>>> samedi`, c’est celle de l’autre.", "Le fichier final doit avoir trois lignes, sans aucun des signes < = >.", "Après avoir enregistré le fichier : `git add horaires.txt`, puis `git commit`."],
        solution: ["git merge samedi", writeLine("horaires.txt", HORAIRES.replace("17 h", "20 h")), "git add horaires.txt", "git commit"],
        win: "Tu viens de faire ce qui fait peur à beaucoup de débutants. Lire, choisir, nettoyer, enregistrer : c’est tout.",
      },
      {
        id: "git-4-4",
        title: "Finalement, non",
        text: ["Tu lances la même fusion, mais tu ne sais pas quelle heure est la bonne. Tu préfères demander à Merveille avant de choisir.", "Lance la fusion de `samedi`, puis abandonne-la. Tout doit redevenir comme avant."],
        start: () => base({ "horaires.txt": HORAIRES }, "Ajoute les horaires", "git switch -c samedi", writeLine("horaires.txt", HORAIRES.replace("17 h", "20 h")), 'git commit -am "Ferme à 20 h"', "git switch main", writeLine("horaires.txt", HORAIRES.replace("17 h", "18 h")), 'git commit -am "Ferme à 18 h"'),
        goals: [
          { label: "Tu as lancé la fusion", done: ({ trail }) => trail.some((t) => t.merging) },
          { label: "La fusion est abandonnée, main est comme avant", done: ({ s, trail }) => trail.some((t) => t.merging) && !s.merging && same(s.work, trail[0].work) && count(s) === 2 },
        ],
        hints: ["`git merge` a une option pour tout arrêter. Elle est dans la liste des commandes."],
        solution: ["git merge samedi", "git merge --abort"],
        win: "Abandonner n’est pas échouer : rien n’est perdu, et tu pourras fusionner quand tu sauras.",
      },
    ],
  },
  {
    id: "git-5",
    emoji: "☁️",
    title: "Travailler avec GitHub",
    intro: [
      "Jusqu’ici, tout restait sur ton ordinateur. GitHub garde une copie de ton projet en ligne. Tu peux la retrouver partout, et d’autres personnes peuvent y travailler.",
      "Cette copie en ligne s’appelle `origin`. `git push` envoie tes commits vers elle, `git pull` ramène ceux des autres. Rien ne part tout seul : c’est toi qui envoies.",
    ],
    real: "Le taxi-bus entre Brazzaville et Pointe-Noire : `git push` charge tes colis, `git pull` décharge ceux que les autres t’ont envoyés. Si un colis t’attend, prends-le avant d’envoyer le tien.",
    commands: [
      ["git clone adresse", "copier un projet en ligne sur ton ordinateur"],
      ["git remote add origin adresse", "relier ton dossier à un dépôt en ligne"],
      ["git push -u origin main", "envoyer une branche la première fois"],
      ["git push", "envoyer tes nouveaux commits"],
      ["git pull", "recevoir les commits des autres"],
    ],
    missions: [
      {
        id: "git-5-1",
        title: "Copier un projet",
        text: [`Merveille a mis son guide en ligne, à l’adresse \`${URL}\`. Copie-le sur ton ordinateur.`, "Regarde ensuite l’historique : tu reçois aussi tous ses commits."],
        start: online,
        goals: [
          { label: "Le projet est sur ton ordinateur", done: ({ s }) => s.inited && s.origin && "accueil.txt" in s.work },
          { label: "Tu as lu son historique", done: ({ lines, trail }) => lines.some((l, i) => /^git log/.test(l) && trail[i + 1].inited) },
        ],
        hints: ["`git clone` suivi de l’adresse donnée plus haut."],
        solution: [`git clone ${URL}`, "git log"],
        win: "Les étiquettes origin/… montrent où en est GitHub. Les tiennes montrent où tu en es.",
      },
      {
        id: "git-5-2",
        title: "Envoyer ton travail",
        text: ["Tu as déjà copié le guide de Merveille. Ajoute un fichier `plages.txt` qui parle de Pointe-Noire, enregistre-le, puis envoie-le sur GitHub."],
        start: () => cloned(),
        goals: [
          { label: "plages.txt est enregistré chez toi", done: ({ s }) => "plages.txt" in tip(s) },
          { label: "plages.txt est arrivé sur GitHub", done: ({ s }) => "plages.txt" in filesOf(s, github(s).main) },
        ],
        hints: ["Un commit reste chez toi tant que tu ne l’envoies pas.", "Après `git add` et `git commit`, il reste une commande : `git push`."],
        solution: ['echo "La Côte Sauvage, à Pointe-Noire" > plages.txt', "git add plages.txt", 'git commit -m "Ajoute les plages"', "git push"],
        win: "Ton commit est en ligne. Merveille le verra à son prochain git pull.",
      },
      {
        id: "git-5-3",
        title: "Mettre ton projet en ligne",
        text: ["Ce projet est à toi et n’existe que sur ton ordinateur. Tu viens de créer un dépôt vide sur GitHub, à l’adresse `https://github.com/toi/recettes`.", "Relie ton dossier à cette adresse, puis envoie ta branche `main`."],
        start: () => base({ "recette.txt": "Maboké\nPoisson, tomate, oignon, piment, feuilles" }, "Ajoute la recette du maboké"),
        goals: [
          { label: "Le dossier est relié à GitHub", done: ({ s }) => s.origin },
          { label: "main est en ligne", done: ({ s }) => !!github(s).main && github(s).main === s.branches.main },
        ],
        hints: ["Pour relier : `git remote add origin` suivi de l’adresse.", "La première fois, il faut dire où envoyer : `git push -u origin main`."],
        solution: ["git remote add origin https://github.com/toi/recettes", "git push -u origin main"],
        win: "Ton projet est en ligne. Les prochaines fois, un simple git push suffira.",
      },
      {
        id: "git-5-4",
        title: "Envoi refusé",
        text: ["Ton commit est prêt. Essaie de l’envoyer : GitHub refuse, car Merveille a envoyé un commit pendant que tu travaillais.", "Récupère d’abord son travail, puis envoie le tien."],
        start: () => colleague(cloned('echo "La Côte Sauvage" > plages.txt', "git add .", 'git commit -m "Ajoute les plages"'), "main", "Ajoute les musées", { "musees.txt": "Musée Mâ-Loango" }),
        goals: [
          { label: "Tu as reçu les musées de Merveille", done: ({ s }) => "musees.txt" in tip(s) },
          { label: "GitHub a les plages et les musées", done: ({ s }) => "musees.txt" in filesOf(s, github(s).main) && "plages.txt" in filesOf(s, github(s).main) },
        ],
        hints: ["Quand GitHub refuse, lis le message : il te dit quoi faire.", "`git pull`, puis `git push`."],
        solution: ["git push", "git pull", "git push"],
        win: "C’est la situation la plus fréquente en équipe. Le réflexe : git pull avant de commencer, et avant d’envoyer.",
      },
    ],
  },
  {
    id: "git-6",
    emoji: "🚀",
    title: "Un projet en équipe",
    intro: [
      "Dans une vraie équipe, personne n’écrit directement sur `main`. Chacun travaille sur sa branche, l’envoie, puis ouvre une `pull request` sur GitHub.",
      "Une pull request est une demande : « j’ai fini, voulez-vous relire et ajouter mon travail ? » Les autres relisent, posent des questions, puis la branche est fusionnée dans `main`. C’est comme ça que KyaCode est construit.",
    ],
    real: "Avant d’imprimer l’affiche de la fête du 15 août, on montre le projet aux autres. Ils relisent, corrigent une faute, puis disent oui. La pull request est ce moment de relecture.",
    commands: [
      ["git switch -c nom", "commencer une tâche sur sa branche"],
      ["git push -u origin nom", "envoyer cette branche"],
      ["git switch main", "revenir sur main après la fusion"],
      ["git pull", "récupérer le résultat"],
      ["git branch -d nom", "ranger la branche terminée"],
    ],
    missions: [
      {
        id: "git-6-1",
        title: "Demander une relecture",
        text: ["Merveille te confie les transports. Crée une branche `transports`, enregistres-y un fichier `transports.txt`, puis envoie la branche sur GitHub.", "Dans le panneau GitHub, sous le terminal, ouvre ensuite une pull request."],
        start: () => cloned(),
        goals: [
          { label: "Ton travail est sur la branche transports, pas sur main", done: ({ s }) => "transports" in s.branches && "transports.txt" in tip(s, "transports") && !("transports.txt" in tip(s)) },
          { label: "La branche est sur GitHub", done: ({ s }) => "transports.txt" in filesOf(s, github(s).transports) },
          { label: "La pull request est ouverte", done: ({ s }) => !!s.remote?.prs.some((p) => p.branch === "transports") },
        ],
        hints: ["Commence par `git switch -c transports`.", "La première fois qu’une branche part sur GitHub : `git push -u origin transports`.", "Le bouton « Ouvrir une pull request » apparaît quand la branche est en ligne."],
        solution: ["git switch -c transports", 'echo "Taxis verts et bus de Mpila" > transports.txt', "git add .", 'git commit -m "Ajoute les transports"', "git push -u origin transports", ":pr ouvrir transports"],
        win: "Merveille peut maintenant relire ton travail avant qu’il n’entre dans main.",
      },
      {
        id: "git-6-2",
        title: "Fusionner et ranger",
        text: ["Merveille a relu ta pull request : « Très bien, tu peux fusionner ! » Fusionne-la depuis le panneau GitHub.", "La fusion s’est faite en ligne : ramène le résultat sur ton `main`, puis supprime ta branche `transports`."],
        start: () => cloned("git switch -c transports", 'echo "Taxis verts et bus de Mpila" > transports.txt', "git add .", 'git commit -m "Ajoute les transports"', "git push -u origin transports", ":pr ouvrir transports"),
        goals: [
          { label: "La pull request est fusionnée", done: ({ s }) => !!s.remote?.prs.some((p) => p.branch === "transports" && p.merged) },
          { label: "Ton main a reçu les transports", done: ({ s }) => "transports.txt" in tip(s) && s.branches.main === github(s).main },
          { label: "Ta branche transports est rangée", done: ({ s }) => !("transports" in s.branches) },
        ],
        hints: ["Après la fusion en ligne, ton ordinateur ne sait encore rien.", "`git switch main`, `git pull`, puis `git branch -d transports`."],
        solution: [":pr fusionner transports", "git switch main", "git pull", "git branch -d transports"],
        win: "Branche, commits, pull request, fusion, rangement : tu connais maintenant le cycle complet d’une équipe.",
      },
      {
        id: "git-6-3",
        title: "Deux personnes, une même ligne",
        text: ["Toi et Merveille avez changé la même ligne de `horaires.txt`. Ton commit est prêt, le sien est déjà en ligne.", "Récupère son travail, règle le conflit, puis envoie le résultat."],
        start: () => colleague(cloned(writeLine("horaires.txt", HORAIRES.replace("17 h", "19 h")), 'git commit -am "Ferme à 19 h"'), "main", "Ferme à 18 h en semaine", { "horaires.txt": HORAIRES.replace("17 h", "18 h en semaine") }),
        goals: [
          { label: "Tu as vu le conflit en récupérant son travail", done: ({ trail }) => trail.some((t) => t.merging) },
          { label: "Le conflit est réglé et enregistré", done: ({ s }) => !s.merging && noMarkers(tip(s)) && ancestors(s, s.branches.main).size >= 5 },
          { label: "GitHub a le résultat", done: ({ s }) => github(s).main === s.branches.main && ancestors(s, github(s).main).size >= 5 },
        ],
        hints: ["Commence par `git pull` : c’est lui qui fait apparaître le conflit.", "Corrige `horaires.txt`, puis `git add`, `git commit` et `git push`."],
        solution: ["git pull", writeLine("horaires.txt", HORAIRES.replace("17 h", "18 h en semaine, 19 h le samedi")), "git add .", "git commit", "git push"],
        win: "Souvent, la meilleure réponse n’est ni ta version ni l’autre, mais une phrase qui réunit les deux.",
      },
      {
        id: "git-6-4",
        title: "Mission finale : la fête du 15 août",
        text: ["À toi de tout faire, sans guide. Le projet de Merveille t’attend à l’adresse `" + URL + "`.", "Sur une branche `fete`, prépare le programme du 15 août en au moins deux commits. Fais-la passer dans `main` par une pull request, puis termine avec un `main` à jour sur ton ordinateur et la branche rangée."],
        start: online,
        goals: [
          { label: "La branche fete a apporté au moins deux commits par une pull request", done: ({ s }) => !!s.remote?.prs.some((p) => p.branch === "fete" && p.merged) && ancestors(s, github(s).fete).size >= 4 },
          { label: "Ton main est à jour avec GitHub", done: ({ s }) => !!s.remote?.prs.some((p) => p.merged) && s.branches.main === github(s).main },
          { label: "La branche fete est rangée et tout est enregistré", done: ({ s }) => !!s.remote?.prs.some((p) => p.merged) && !("fete" in s.branches) && isClean(s) && !untracked(s).length },
        ],
        hints: ["L’ordre : copier le projet, créer la branche, deux commits, envoyer, pull request, fusionner, revenir sur main, recevoir, ranger.", "Si tu te perds, `git status` te dit toujours où tu en es."],
        solution: [`git clone ${URL}`, "git switch -c fete", 'echo "10 h : défilé" > fete.txt', "git add .", 'git commit -m "Ajoute le défilé"', 'echo "18 h : concert" >> fete.txt', 'git commit -am "Ajoute le concert"', "git push -u origin fete", ":pr ouvrir fete", ":pr fusionner fete", "git switch main", "git pull", "git branch -d fete"],
        win: "Tu sais travailler en équipe avec Git. Essaie maintenant pour de vrai : installe Git et ouvre ton projet dans VS Code.",
      },
    ],
  },
];

export const GIT_MISSIONS: Mission[] = GIT_CHAPTERS.flatMap((c) => c.missions);
export const findMission = (id: string) => GIT_MISSIONS.find((m) => m.id === id);

/** Les lignes tapées, gardées dans `code` (une par ligne) pour reprendre la mission et la revérifier sur le serveur. */
export const MAX_SESSION = 18_000;
export const packLines = (lines: string[]) => lines.join("\n");
export const unpackLines = (code: string | undefined) => (code ? code.split("\n") : []);

/** Rejoue une mission : l'état final et, pour chaque but, s'il est atteint. */
export function playMission(m: Mission, lines: string[]): Ctx & { goals: boolean[]; done: boolean } {
  let s = m.start();
  const trail = [s];
  for (const l of lines) {
    s = run(s, l).state;
    trail.push(s);
  }
  const goals = m.goals.map((g) => g.done({ s, lines, trail }));
  return { s, lines, trail, goals, done: goals.every(Boolean) };
}

// ---------- aides du terminal (site et extension VS Code) ----------

/** « git add fichier » → « git add » : ce qu'un bouton pose dans le terminal. */
const chipOf = (cmd: string) => cmd.replace(/"message"/, '""').replace(/(fichier|nom|identifiant|adresse)$/, "");
/** Les commandes proposées en boutons dans un chapitre. */
export const chipsFor = (c: GitChapter) => [...new Set(["git status", ...c.commands.map(([cmd]) => chipOf(cmd)), "git add .", 'git commit -m ""', "ls"])];

const GIT_WORDS = ["git", "status", "add", "commit", "init", "log", "diff", "restore", "reset", "revert", "branch", "switch", "checkout", "merge", "clone", "remote", "push", "pull", "fetch", "origin"];
/** Les mots que la touche Tab sait compléter. */
export const wordsFor = (s: GitState) => [...new Set([...GIT_WORDS, ...Object.keys(s.work), ...Object.keys(s.branches)])];

/** Une étape de la solution, comme on la ferait à l'écran. */
export function readable(line: string): string {
  const edit = /^:ecrire (\S+) (.*)$/.exec(line);
  if (edit) return `(ouvre ${edit[1]} et écris)\n${(JSON.parse(edit[2]) as string).replace(/^/gm, "    ")}`;
  const pr = /^:pr (\S+) (\S+)/.exec(line);
  return pr ? `(sur GitHub : ${pr[1]} la pull request de ${pr[2]})` : line;
}

/** Ce qu'on a fait avec la souris (éditeur, boutons GitHub) se lit aussi dans le terminal. */
export function shown(line: string): string | null {
  const edit = /^:ecrire (\S+) /.exec(line);
  if (edit) return `✎ ${edit[1]} enregistré dans le dossier`;
  const pr = /^:pr (\S+) (\S+)/.exec(line);
  if (pr) return `GitHub : ${pr[1]} la pull request de ${pr[2]}`;
  return null;
}

/** Complète le dernier mot avec la touche Tab : la seule possibilité, ou le début commun. */
export function complete(text: string, options: string[]): string {
  const word = /\S*$/.exec(text)![0];
  if (!word) return text;
  const found = options.filter((o) => o.startsWith(word));
  if (!found.length) return text;
  let end = found[0].length;
  for (const f of found) while (!f.startsWith(found[0].slice(0, end))) end--;
  return text.slice(0, text.length - word.length) + found[0].slice(0, end) + (found.length === 1 ? " " : "");
}
