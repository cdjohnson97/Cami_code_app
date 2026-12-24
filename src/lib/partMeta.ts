// Presentation metadata for the parts of the course — kept separate from CURRICULUM (which only
// carries label/shortLabel/langTag) so the home page can show a correct, distinct tagline per part.
// This is also where the "Partie 4 talked about Python" mislabeling gets fixed for good: its
// tagline is explicitly about AI, never about Python syntax.
export const PART_META: Record<string, { icon: string; tagline: string; color: string; soft: string }> = {
  algo: {
    icon: "🧭",
    tagline: "Les tout premiers pas : la logique d'un programme, en pseudocode.",
    color: "var(--part-algo)",
    soft: "var(--part-algo-soft)",
  },
  python: {
    icon: "🐍",
    tagline: "La syntaxe d'un vrai langage : variables, boucles, listes, fichiers en Python.",
    color: "var(--part-python)",
    soft: "var(--part-python-soft)",
  },
  avance: {
    icon: "🧩",
    tagline: "Python en profondeur : classes, récursivité, compréhensions, fichiers.",
    color: "var(--part-avance)",
    soft: "var(--part-avance-soft)",
  },
  ia: {
    icon: "🤖",
    tagline: "Coder tes premières intelligences artificielles, pas à pas — pas de théorie, juste des mini-IA que tu construis toi-même.",
    color: "var(--part-ia)",
    soft: "var(--part-ia-soft)",
  },
  git: {
    icon: "🌿",
    tagline: "Garder toutes les versions de ton travail et coder à plusieurs, dans un vrai terminal.",
    color: "var(--accent)",
    soft: "var(--accent-soft)",
  },
  sql: {
    icon: "🗄️",
    tagline: "Poser des questions à une base de données : chercher, compter, relier et modifier des tables.",
    color: "var(--part-sql)",
    soft: "var(--part-sql-soft)",
  },
  html: {
    icon: "🌐",
    tagline: "Une intelligence artificielle écrit une page en une minute. À toi de la lire, de la vérifier, de la réparer, puis de faire la tienne.",
    color: "var(--part-html)",
    soft: "var(--part-html-soft)",
  },
  data: {
    icon: "📊",
    tagline: "Nettoyer, calculer et dessiner de vraies listes de ventes en Python, et repérer les graphiques qui trompent.",
    color: "var(--part-data)",
    soft: "var(--part-data-soft)",
  },
  jeux: {
    icon: "🎮",
    tagline: "Créer de petits jeux en Python, y jouer tout de suite, et réparer ceux qui sont injustes ou pleins de bugs.",
    color: "var(--part-jeux)",
    soft: "var(--part-jeux-soft)",
  },
  protection: {
    icon: "🛡️",
    tagline: "Repérer les messages pièges, choisir de bons mots de passe, écrire en secret, et programmer tes propres protections.",
    color: "var(--part-protection)",
    soft: "var(--part-protection-soft)",
  },
  linux: {
    icon: "🐧",
    tagline: "Parler à un ordinateur sans souris : fichiers, droits, services, et un serveur au loin à préparer, protéger et réparer.",
    color: "var(--part-linux)",
    soft: "var(--part-linux-soft)",
  },
  docker: {
    icon: "📦",
    tagline: "Mettre son app en ligne : la ranger dans un conteneur, l'envoyer sur un serveur, la mettre à jour, et découvrir Kubernetes.",
    color: "var(--part-docker)",
    soft: "var(--part-docker-soft)",
  },
};
