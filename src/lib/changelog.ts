// Les notes de version de KyaCode, de la plus récente à la plus ancienne. À CHAQUE MISE EN
// PRODUCTION qui change quelque chose pour l'élève : ajoute une entrée EN HAUT (numéro plus grand).
// Mishka l'annonce (UpdatePrompt, via /api/version) et la carte « Quoi de neuf » (WhatsNew) la
// montre après la mise à jour. Écrit pour l'élève : simple, concret, tutoiement.

export type ReleaseItem = { emoji: string; text: string };
/** `major` : seule une version majeure est annoncée au lancement (carte « Quoi de neuf »). Les autres restent
 *  dans Réglages → Application → « Voir les nouveautés ». La demande de mise à jour, elle, apparaît toujours. */
export type Release = { version: string; date: string; title: string; items: ReleaseItem[]; major?: boolean };

export const RELEASES: Release[] = [
  {
    version: "1.34.3",
    date: "2026-12-30",
    title: "KyaCode à installer plus facilement",
    items: [
      { emoji: "📱", text: "Sur un téléphone Android, le site te guide étape par étape pour installer l’appli." },
      { emoji: "💻", text: "Le logiciel Windows se télécharge maintenant dans Réglages, rubrique Application." },
      { emoji: "🤖", text: "Tu arrives directement sur le parcours. L’histoire de Kya t’attend toujours dans le menu." },
    ],
  },
  {
    version: "1.34.2",
    date: "2026-12-30",
    title: "Ta classe s’ouvre dans l’appli",
    items: [
      { emoji: "🏫", text: "Sur l’appli Android 0.2.2, ton espace classe s’ouvre dans l’appli, sans passer par le navigateur. Pour l’avoir, télécharge la nouvelle version dans Réglages, rubrique Application." },
    ],
  },
  {
    version: "1.34.1",
    date: "2026-12-29",
    title: "L’appli reste connectée",
    items: [
      { emoji: "🔌", text: "L’appli du téléphone et celle de l’ordinateur ne perdent plus ta connexion en silence. Si tu avais le message « Sauvegarde impossible », reconnecte-toi une fois." },
      { emoji: "✨", text: "Le menu devient une grille d’icônes, et il s’anime : Kya avance sur ta barre de progression, et sur téléphone tu le fermes en glissant le doigt vers la gauche." },
    ],
  },
  {
    version: "1.34.0",
    date: "2026-12-28",
    title: "Un glossaire bien plus riche",
    items: [
      { emoji: "📖", text: "80 nouveaux mots : jeux, SQL, données, sites web, protection, Linux, Docker et Git. Chacun a son nom en anglais, ses mots voisins et un lien vers le chapitre où tu l’apprends." },
      { emoji: "🌐", text: "Un mot manque ? Touche « Chercher en ligne » : Kya regarde dans Vikidia, puis dans Wikipédia." },
      { emoji: "📱", text: "L’appli Android se télécharge maintenant dans Réglages, rubrique Application." },
    ],
  },
  {
    version: "1.33.3",
    date: "2026-12-28",
    title: "KyaCode pour VS Code, version 0.12.0",
    items: [
      { emoji: "⌨️", text: "Dans VS Code, le parcours suit le même ordre que le site. Télécharge la nouvelle version depuis le Guide, puis installe-la par-dessus l’ancienne." },
    ],
  },
  {
    version: "1.33.2",
    date: "2026-12-28",
    title: "Un parcours mieux rangé, un menu plus vivant",
    items: [
      { emoji: "🧭", text: "Les 12 parties se suivent maintenant dans l’ordre où on apprend le mieux : Python, des jeux pour s’entraîner, puis les bases, les données et l’intelligence artificielle." },
      { emoji: "⭕", text: "Dans le menu, un anneau se remplit pour chaque partie et chaque chapitre. En haut d’un chapitre, une barre montre les exercices réussis : touche une case pour y aller." },
      { emoji: "✅", text: "Seuls les numéros changent. Tout ce que tu as réussi est gardé." },
    ],
  },
  {
    version: "1.33.1",
    date: "2026-12-24",
    title: "Un menu plus court",
    items: [
      { emoji: "📂", text: "Dans le menu, chaque partie s’ouvre et se referme d’un clic. Celle où tu travailles s’ouvre toute seule. Les outils se replient aussi." },
      { emoji: "🐧", text: "« Un vrai Linux » est maintenant dans le menu." },
    ],
  },
  {
    version: "1.33.0",
    date: "2026-12-24",
    title: "Nouveau parcours : Docker",
    major: true,
    items: [
      { emoji: "📦", text: "Partie 12 : 29 missions pour ranger ton programme dans une boîte qui marche partout. Rien à installer." },
      { emoji: "⛵", text: "Découvre Kubernetes : supprime une copie de la boutique, et regarde-la revenir toute seule." },
      { emoji: "🥭", text: "Mets la boutique de Maman Albertine en ligne, passe à la version suivante, puis sauve-la d’une panne." },
      { emoji: "🐧", text: "Sur ordinateur, allume un vrai petit Linux dans ton navigateur, pour essayer tout ce que tu veux." },
    ],
  },
  {
    version: "1.32.0",
    date: "2026-12-24",
    title: "Nouveau parcours : Linux",
    major: true,
    items: [
      { emoji: "🐧", text: "Partie 11 : 34 missions dans un vrai terminal simulé. Tu peux te tromper, rien ne casse." },
      { emoji: "🌍", text: "Connecte-toi à un serveur au loin, protège-le avec une clé et un pare-feu, et mets une page en ligne." },
      { emoji: "🚨", text: "La boutique de Maman Albertine ne répond plus : à toi de mener l’enquête et de réparer." },
    ],
  },
  {
    version: "1.31.0",
    date: "2026-12-24",
    title: "Nouveau parcours : Protection en ligne",
    major: true,
    items: [
      { emoji: "🛡️", text: "Partie 10 : 32 missions pour repérer les faux messages, les faux sites et les mauvais mots de passe." },
      { emoji: "🕵️", text: "Écris en secret comme Jules César, puis casse son code avec Python." },
      { emoji: "🔧", text: "Répare des programmes trop confiants, écrits par une intelligence artificielle, avant qu’un voleur ne les trouve." },
    ],
  },
  {
    version: "1.30.0",
    date: "2026-12-24",
    title: "Un KyaCode plus sûr",
    items: [
      { emoji: "🔐", text: "Ton compte est mieux protégé contre les personnes qui essaient des mots de passe au hasard." },
      { emoji: "🏫", text: "Toute une école peut se connecter en même temps, même avec une seule connexion internet." },
    ],
  },
  {
    version: "1.29.0",
    date: "2026-12-23",
    title: "Réponds aux commentaires de ton prof",
    items: [
      { emoji: "↩️", text: "Ton prof a commenté une ligne de ton code ? Le bouton « Répondre » lui envoie ta réponse ou ta question." },
      { emoji: "🔔", text: "Un commentaire ouvert depuis la cloche s’affiche maintenant dans le chapitre, à côté de ton code." },
      { emoji: "💬", text: "La discussion de classe s’actualise de nouveau toute seule, même quand vous n’utilisez pas KyaCode au même endroit." },
    ],
  },
  {
    version: "1.28.2",
    date: "2026-12-22",
    title: "La discussion de classe en direct",
    items: [
      { emoji: "💬", text: "Les messages de ta classe et de ton ou ta prof arrivent tout de suite, sans attendre." },
      { emoji: "✍️", text: "Tu vois aussitôt qui est en train d’écrire, et si ton message privé a été lu." },
    ],
  },
  {
    version: "1.28.1",
    date: "2026-12-21",
    title: "Les leçons reviennent sans internet",
    items: [
      { emoji: "📴", text: "Sans réseau, ou avec un réseau très faible, tes chapitres et tes exercices s’ouvrent de nouveau au lieu de charger sans fin." },
      { emoji: "🔄", text: "Dès que la connexion revient, ta progression est envoyée sur ton compte toute seule." },
    ],
  },
  {
    version: "1.28.0",
    date: "2026-12-17",
    title: "Une porte pour les élèves, une porte pour les pros",
    major: true,
    items: [
      { emoji: "🚪", text: "Une nouvelle page d’accueil, où Kya obéit à ton code : tu y essaies les neuf parties et tu découvres KyaCode dans VS Code. Chacun y choisit son espace, et y revient directement ensuite." },
      { emoji: "💼", text: "KyaCode Pro apprend aux adultes à travailler avec l’intelligence artificielle, des agents et des automatisations. Parles-en autour de toi !" },
      { emoji: "🎓", text: "Ton certificat s’imprime enfin, ou se garde en PDF, quand tu as terminé les neuf parties." },
    ],
  },
  {
    version: "1.27.1",
    date: "2026-12-17",
    title: "VS Code rattrape le site",
    items: [
      { emoji: "💻", text: "Dans VS Code, tu as maintenant les sites web, les données et les jeux : le résultat s’affiche à côté de ton code." },
      { emoji: "📚", text: "Tes devoirs y sont aussi, avec les exercices écrits par ton prof. Télécharge la nouvelle version dans le guide." },
    ],
  },
  {
    version: "1.27.0",
    date: "2026-12-17",
    title: "Nouveau parcours : Jeux en Python",
    major: true,
    items: [
      { emoji: "🎮", text: "Partie 9 : 23 missions pour fabriquer de vrais jeux en Python, et y jouer tout de suite, au clavier ou au doigt." },
      { emoji: "🐛", text: "Sauts sans fin, score qui s’emballe, crocodile injuste : répare les jeux livrés trop vite par une intelligence artificielle." },
      { emoji: "🏆", text: "À la fin, tu inventes ton propre jeu." },
    ],
  },
  {
    version: "1.26.0",
    date: "2026-12-17",
    title: "Nouveau parcours : Données et graphiques",
    major: true,
    items: [
      { emoji: "📊", text: "Partie 8 : 26 missions en Python pour nettoyer des ventes, calculer et dessiner de vrais graphiques." },
      { emoji: "🕵️", text: "Axe coupé, camembert à 145 %, moyenne trompeuse : apprends à repérer les graphiques qui mentent." },
      { emoji: "🐍", text: "Les commandes sont celles de matplotlib, l’outil des professionnels : ce que tu apprends sert partout." },
    ],
  },
  {
    version: "1.25.0",
    date: "2026-12-17",
    title: "Nouveau parcours : Sites web",
    major: true,
    items: [
      { emoji: "🌐", text: "Partie 7 : 27 missions pour lire, réparer et créer de vraies pages, avec un aperçu qui change pendant que tu écris." },
      { emoji: "🔍", text: "Une intelligence artificielle a livré des pages avec des erreurs : mauvais total, liens faux, mot de passe oublié… À toi de les trouver." },
      { emoji: "📱", text: "Regarde ta page comme sur un téléphone ou sur un ordinateur, d’un seul geste." },
    ],
  },
  {
    version: "1.24.0",
    date: "2026-12-17",
    title: "Kya te rappelle de coder",
    items: [
      { emoji: "⏰", text: "Si tu ne viens pas de la journée, Kya t’envoie une notification et te dit à quel exercice tu t’étais arrêté·e." },
      { emoji: "⚙️", text: "Choisis l’heure, ou coupe les rappels, dans Réglages → Notifications." },
    ],
  },
  {
    version: "1.23.2",
    date: "2026-12-17",
    title: "Ta classe dans le logiciel PC",
    items: [
      { emoji: "🖥️", text: "Dans le logiciel Windows, l’espace élève et l’espace prof s’ouvrent maintenant dans la même fenêtre." },
      { emoji: "🔔", text: "Devoirs, messages et commentaires y arrivent en notification, même quand la fenêtre est fermée." },
    ],
  },
  {
    version: "1.23.1",
    date: "2026-12-17",
    title: "Git et SQL dans VS Code",
    items: [
      { emoji: "💻", text: "L’extension VS Code contient maintenant les parties Git et SQL. Télécharge la nouvelle version dans le Guide." },
      { emoji: "🌿", text: "Git s’y fait dans un terminal de VS Code, et SQL dans un fichier, avec le tableau à côté." },
    ],
  },
  {
    version: "1.23.0",
    date: "2026-12-16",
    title: "Fais parler les données avec SQL",
    major: true,
    items: [
      { emoji: "🗄️", text: "La partie 6 arrive : 6 chapitres et 28 missions pour poser des questions à la base d’un marché de Brazzaville." },
      { emoji: "👀", text: "Après chaque requête, regarde le calcul étape par étape : les lignes gardées, les groupes, puis le résultat." },
      { emoji: "🎓", text: "Git et SQL comptent maintenant dans ta progression et dans ton certificat : 144 exercices en tout." },
    ],
  },
  {
    version: "1.22.0",
    date: "2026-12-16",
    title: "Apprends Git",
    major: true,
    items: [
      { emoji: "🌿", text: "La partie 5 arrive dans ton parcours : 6 chapitres et 23 missions pour garder toutes les versions de ton travail." },
      { emoji: "💻", text: "Tu tapes de vraies commandes dans un terminal, et le dessin de tes versions bouge à chaque fois. Ta progression suit ton compte." },
      { emoji: "🤝", text: "Branches, conflits, GitHub, pull request : tu apprends à travailler à plusieurs, comme dans une vraie équipe." },
    ],
  },
  {
    version: "1.21.1",
    date: "2026-12-16",
    title: "Messages et notifications plus clairs",
    items: [
      { emoji: "👀", text: "Dans les messages privés, « Vu » t’indique que ton prof a lu ton message." },
      { emoji: "🔔", text: "La cloche ne montre plus que les nouvelles notifications." },
      { emoji: "🤖", text: "Sur Android, la tête de Kya apparaît en haut du téléphone quand tu reçois une notification." },
    ],
  },
  {
    version: "1.21.0",
    date: "2026-12-16",
    title: "Ton espace classe tout neuf",
    major: true,
    items: [
      { emoji: "🧭", text: "Devoirs, examens, discussion, badges… chaque rubrique a sa page, avec une barre en bas du téléphone et un bouton pour revenir aux cours." },
      { emoji: "🔔", text: "Une cloche te montre les nouveautés. Dans Réglages, active aussi les notifications sur ton téléphone ou ton ordinateur." },
      { emoji: "✉️", text: "Écris à ton prof en privé, vois qui est en train d’écrire, et ajoute ta photo de profil dans Réglages." },
    ],
  },
  {
    version: "1.20.0",
    date: "2026-12-16",
    title: "Ta classe, plus simple",
    items: [
      { emoji: "✏️", text: "Les exercices écrits par ton prof arrivent dans tes devoirs, et s’ouvrent aussi quand ils sont le défi de la semaine." },
      { emoji: "📱", text: "Sur téléphone, tous les onglets de ta classe sont visibles d’un coup : devoirs, discussion, annonces, badges." },
      { emoji: "💬", text: "Si la connexion coupe, la discussion te le dit et réessaie toute seule." },
    ],
  },
  {
    version: "1.19.0",
    date: "2026-12-16",
    title: "Le Professeur arrive",
    items: [
      { emoji: "👨🏾‍🏫", text: "Quand ton prof te laisse un mot sur ton code, le Professeur vient te l’apporter et te montre la ligne." },
      { emoji: "🧡", text: "Deux nouvelles tenues pour Mishka dans l’atelier : la veste à motifs et le sweat bleu kYa." },
    ],
  },
  {
    version: "1.18.0",
    date: "2026-12-15",
    title: "Le défi de la semaine",
    items: [
      { emoji: "🏆", text: "Ton prof lance un défi : un exercice pour toute la classe, avec un classement." },
      { emoji: "🥇", text: "Les premières places vont à ceux qui réussissent sans aide et avec le moins d’essais ratés." },
      { emoji: "🏫", text: "Le défi en cours s’affiche sur ton accueil, dans la carte « Ma classe »." },
    ],
  },
  {
    version: "1.17.0",
    date: "2026-12-15",
    title: "Ton espace classe",
    items: [
      { emoji: "🏫", text: "Sur l’accueil, ta classe et ses nouveautés : devoirs, annonces, messages, badges reçus." },
      { emoji: "💬", text: "Une discussion de classe : écris à tes camarades et à ton prof, ou réponds à un message précis." },
      { emoji: "📝", text: "Devoirs et examens sont maintenant séparés, et les badges sont décernés par ton prof." },
    ],
  },
  {
    version: "1.16.0",
    date: "2026-12-14",
    title: "Les exercices de ton prof",
    items: [
      { emoji: "✏️", text: "Ton prof peut écrire ses propres exercices et les mettre dans un devoir. KyaCode les corrige avec ses tests." },
      { emoji: "🧪", text: "« Exécuter » essaie ton code, « Vérifier » le corrige, y compris avec des tests cachés." },
      { emoji: "🧩", text: "Dans VS Code, le code ajouté d’un coup par un assistant ou un agent est retiré une fois tes 5 collages utilisés." },
    ],
  },
  {
    version: "1.15.0",
    date: "2026-12-14",
    title: "Des devoirs à plusieurs exercices",
    items: [
      { emoji: "📚", text: "Un devoir peut maintenant contenir plusieurs exercices du parcours." },
      { emoji: "✅", text: "Plus besoin de « rendre » : chaque exercice réussi compte tout seul, et tu vois ce qui reste à faire." },
    ],
  },
  {
    version: "1.14.0",
    date: "2026-12-14",
    title: "Le tableau de bord des enseignant·e·s",
    items: [
      { emoji: "📊", text: "Pour les enseignant·e·s : un tableau de bord en direct de leurs classes, avec des graphiques à explorer d’un clic." },
    ],
  },
  {
    version: "1.13.0",
    date: "2026-12-14",
    title: "Un mot de ton enseignant·e",
    items: [
      { emoji: "💬", text: "Ton enseignant·e peut regarder ton code pendant que tu travailles et te laisser un mot sur une ligne : Kya te l’apporte." },
      { emoji: "👀", text: "« Voir la ligne » t’emmène à l’endroit exact, surligné en orange. Ça marche aussi dans VS Code." },
    ],
  },
  {
    version: "1.12.0",
    date: "2026-12-14",
    title: "La classe en direct",
    items: [
      { emoji: "🟢", text: "Si tu es dans une classe, ton enseignant·e voit sur quel exercice tu travailles, pour venir t’aider plus vite si tu bloques." },
      { emoji: "💻", text: "Ça marche aussi quand tu travailles dans VS Code." },
    ],
  },
  {
    version: "1.11.0",
    date: "2026-12-14",
    title: "Le guide du codeur",
    items: [
      { emoji: "⌨️", text: "Nouvelle page « Guide » dans le menu : tous les raccourcis de l’éditeur, et comment travailler dans VS Code." },
      { emoji: "💻", text: "Quand tu travailles dans VS Code, ton accueil l’affiche, et tes réussites y arrivent toutes seules." },
      { emoji: "🎉", text: "Dans VS Code, c’est Mishka qui te félicite, et une barre montre les collages qu’il te reste." },
    ],
  },
  {
    version: "1.10.0",
    date: "2026-12-14",
    title: "KyaCode dans VS Code",
    items: [
      { emoji: "🧩", text: "Nouvelle extension KyaCode pour VS Code : les mêmes exercices, corrigés de la même façon, avec Kya à côté de ton code." },
      { emoji: "🔄", text: "Connecte-toi depuis VS Code : tes réussites apparaissent aussi sur le site et sur ton téléphone." },
    ],
  },
  {
    version: "1.9.0",
    date: "2026-12-14",
    title: "Un vrai éditeur de code",
    items: [
      { emoji: "⌨️", text: "Nouvel éditeur : Ctrl+F pour chercher et remplacer, Ctrl+D pour modifier plusieurs mots d’un coup, et Ctrl+Z qui marche à tous les coups." },
      { emoji: "▾", text: "Replie une boucle ou une fonction d’un clic dans la marge, pour y voir plus clair." },
      { emoji: "📱", text: "Sur téléphone, la sélection et le défilement du code sont plus agréables au doigt." },
    ],
  },
  {
    version: "1.8.0",
    date: "2026-12-13",
    title: "Bienvenue, et à bientôt !",
    items: [
      { emoji: "🪪", text: "À ta première connexion, Kya t’aide à remplir ton profil pas à pas : prénom, nom, pays et code de classe." },
      { emoji: "👋", text: "En te déconnectant, Kya et Mishka te disent au revoir depuis leur labo, avec une astuce pour réviser." },
      { emoji: "⚡", text: "L’appli démarre plus vite, et plus de fenêtre qui s’ouvre au début de chaque chapitre." },
    ],
  },
  {
    version: "1.7.0",
    date: "2026-12-13",
    title: "Ta classe fait peau neuve",
    items: [
      { emoji: "🏫", text: "Ton espace élève est tout neuf : tes devoirs avec le temps qu’il reste, un bouton pour ouvrir l’exercice et dire « J’ai terminé »." },
      { emoji: "🌙", text: "Les espaces de classe ont aussi leur thème clair ou sombre, comme le reste de KyaCode." },
      { emoji: "🧑🏾‍🏫", text: "Tes enseignant·es ont un nouveau tableau de bord pour suivre la classe, avec leurs propres paramètres." },
    ],
  },
  {
    version: "1.6.0",
    date: "2026-12-13",
    title: "Ton accueil rien qu’à toi",
    items: [
      { emoji: "▶", text: "Kya te dit où tu t’es arrêté·e et te ramène à ton exercice, avec ton brouillon." },
      { emoji: "🌅", text: "Le ciel de l’accueil suit l’heure : soleil le matin, coucher de soleil le soir, étoiles la nuit." },
      { emoji: "📅", text: "Ta semaine, tes chiffres, ton parcours et la prochaine tenue de Kya à gagner, d’un coup d’œil." },
    ],
  },
  {
    version: "1.5.0",
    date: "2026-12-13",
    title: "Plus simple, plus clair",
    items: [
      { emoji: "←", text: "Une flèche « Retour » en haut de chaque page pour revenir là où tu étais." },
      { emoji: "🧹", text: "Plus de barres de défilement sur les côtés : les pages sont plus épurées (ça défile toujours pareil)." },
      { emoji: "📈", text: "Tes statistiques vont à l’essentiel : la courbe de ton autonomie." },
    ],
  },
  {
    version: "1.4.0",
    date: "2026-12-13",
    title: "Mishka t’annonce les nouveautés",
    items: [
      { emoji: "👩🏾‍💻", text: "Quand une nouvelle version sort, c’est Mishka qui vient te prévenir : tu mets à jour tout de suite, ou plus tard." },
      { emoji: "🗞️", text: "Après chaque mise à jour, cette carte te montre ce qui a changé et le numéro de la version." },
    ],
  },
  {
    version: "1.3.0",
    date: "2026-12-13",
    title: "Le voyage du grand O",
    items: [
      { emoji: "🚀", text: "La complexité racontée par Kya, comme une histoire : courbes animées, formules et étapes comptées en direct." },
      { emoji: "🧪", text: "10 défis de code : Kya mesure la vitesse de TON code et te montre sa courbe." },
      { emoji: "🐍", text: "Un voyage en Python : dictionnaire, technique du « déjà vu », recherche binaire." },
    ],
  },
  {
    version: "1.2.0",
    date: "2026-12-12",
    title: "Est-ce que tu progresses par toi-même ?",
    items: [
      { emoji: "📈", text: "De nouveaux graphiques animés dans tes statistiques : réussi du premier coup, essais ratés, solutions consultées." },
      { emoji: "💬", text: "Mishka vient te donner son avis sur tes efforts." },
    ],
  },
];

export const APP_RELEASE = RELEASES[0].version;

export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

/** Les versions sorties après `seen` (la plus récente d'abord), 3 au plus. */
export function newReleasesSince(seen: string, list: Release[] = RELEASES): Release[] {
  return list.filter((r) => compareVersions(r.version, seen) > 0).slice(0, 3);
}

/** « 13 décembre 2026 ». */
export function formatReleaseDate(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/**
 * Ce que la carte « Quoi de neuf » montre au lancement. `seen` = dernière version vue sur cet
 * appareil (null : jamais). Un appareil sans trace mais déjà utilisé (`knownUser`) voit la dernière
 * version ; un tout nouveau visiteur ne voit rien (tout est nouveau pour lui). Depuis le 2026-12-14
 * (décision de l'utilisateur), seules les versions `major` sont annoncées.
 */
export function releasesToShow(seen: string | null, knownUser: boolean, list: Release[] = RELEASES): Release[] {
  const shown = seen === null ? (knownUser ? list.slice(0, 1) : []) : newReleasesSince(seen, list);
  return shown.filter((r) => r.major);
}
