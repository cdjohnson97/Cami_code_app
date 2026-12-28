// Les douze démos de la page d'accueil (components/landing/Tour.tsx) : de vrais programmes, lancés par les moteurs du cours.
// Le visiteur peut les modifier. tests/unit/landing.test.ts vérifie que chacun marche tel quel.
import { compterEtapes, devinerComplexite, mesurer, type Classe, type Mesure } from "@/lib/complexityLab";
import { run, emptyState, type GitState } from "@/lib/git/sim";
import { PART_ORDER } from "@/lib/progress";

export type Demo = { id: string; title: string; text: string; lang: string; code: string; try?: string };

export const DEMOS: Demo[] = [
  {
    id: "algo",
    title: "Les algorithmes",
    text: "Deux programmes justes ne se valent pas : l’un finit en une seconde, l’autre en onze jours. Apprenez à le voir avant de lancer.",
    lang: "python",
    code: "def travail(n):\n    total = 0\n    for i in range(n):\n        for j in range(n):\n            total = total + 1\n    return total",
    try: "Enlevez une boucle et regardez la courbe.",
  },
  {
    id: "python",
    title: "Python",
    text: "Un vrai langage de métier, depuis la première ligne.",
    lang: "python",
    code: 'prix = {"mangue": 200, "ananas": 700, "safou": 300}\npanier = ["mangue", "ananas", "mangue"]\ntotal = 0\nfor fruit in panier:\n    total = total + prix[fruit]\nprint("Total :", total, "FCFA")',
    try: "Ajoutez \"safou\" au panier.",
  },
  {
    id: "avance",
    title: "Python avancé",
    text: "Des classes, pour créer ses propres objets.",
    lang: "python",
    code: 'class Robot:\n    def __init__(self, nom):\n        self.nom = nom\n    def saluer(self):\n        print("Mbote ! Je suis", self.nom)\n\nfor nom in ["Bip", "Zip", "Kya"]:\n    Robot(nom).saluer()',
    try: "Ajoutez votre prénom à la liste.",
  },
  {
    id: "ia",
    title: "L’intelligence artificielle",
    text: "D’une simple règle à un neurone qui apprend, jusqu’à votre propre assistant.",
    lang: "python",
    code: 'exemples = [[1, 2], [2, 4], [3, 6]]\npoids = 0\nfor tour in range(6):\n    for e in exemples:\n        erreur = e[1] - poids * e[0]\n        poids = poids + 0.05 * erreur * e[0]\n    print("Tour", tour + 1, ": 10 donne", round(poids * 10, 1))',
    try: "Il cherche le double. Donnez-lui 10 tours.",
  },
  { id: "git", title: "Git", text: "Garder chaque version, et travailler à plusieurs.", lang: "git", code: "" },
  {
    id: "sql",
    title: "Les bases de données",
    text: "Interroger les ventes d’un marché comme un professionnel.",
    lang: "sql",
    code: "SELECT nom, prix\nFROM produits\nWHERE prix >= 500\nORDER BY prix DESC\nLIMIT 5;",
    try: "Remplacez 500 par 1000.",
  },
  {
    id: "html",
    title: "Les sites web",
    text: "Lire, réparer et construire une page.",
    lang: "html",
    code: '<style>\n  body { background: #FFF3D6; text-align: center; }\n  h1 { color: #A8386F; }\n</style>\n<h1>Chez Maman Albertine</h1>\n<img src="mangue.png" alt="Une mangue" width="120">\n<p>Mangues fraîches, 200 FCFA</p>',
    try: "Changez le titre, la page suit.",
  },
  {
    id: "data",
    title: "Les données",
    text: "Faire parler des chiffres, et repérer les graphiques qui trompent.",
    lang: "python",
    code: 'fruits = ["Mangue", "Ananas", "Safou", "Manioc"]\nventes = [64, 16, 17, 15]\nplt.bar(fruits, ventes)\nplt.title("Ventes de la semaine")\nplt.show()',
    try: "Doublez les ventes d’ananas.",
  },
  {
    id: "jeux",
    title: "Les jeux",
    text: "Écrire un jeu, et y jouer dans la minute.",
    lang: "python",
    code: 'def debut(jeu):\n    jeu.fond = "fleuve"\n    jeu.kya = jeu.ajouter("pirogue", 200, 255)\n    jeu.mangue = jeu.ajouter("mangue", 120, 0)\n\ndef boucle(jeu):\n    if jeu.appuie("gauche") and jeu.kya.x > 30:\n        jeu.kya.x = jeu.kya.x - 8\n    if jeu.appuie("droite") and jeu.kya.x < 370:\n        jeu.kya.x = jeu.kya.x + 8\n    jeu.mangue.y = jeu.mangue.y + 4 + jeu.score / 2\n    if jeu.mangue.touche(jeu.kya):\n        jeu.score = jeu.score + 1\n        jeu.mangue.y = 0\n        jeu.mangue.x = jeu.hasard(40, 360)\n    if jeu.mangue.y > 300:\n        jeu.perdre("La mangue est tombée à l’eau !")',
  },
  {
    id: "protection",
    title: "La protection",
    text: "Reconnaître un faux lien, un faux message, un mot de passe trop faible.",
    lang: "python",
    code: 'def verdict(domaine):\n    if domaine == "banque-fleuve.example":\n        return "la vraie banque"\n    if "banque-fleuve" in domaine:\n        return "un déguisement !"\n    return "un autre site"\n\nfor d in ["banque-fleuve.example", "banque-fleuve.example.gagner.test", "marche.test"]:\n    print(d, ":", verdict(d))',
    try: "Ajoutez une adresse à la liste.",
  },
  { id: "linux", title: "Linux", text: "Piloter un serveur au clavier, comme les gens du métier. Celui-ci est un vrai entraînement : rien ne peut casser.", lang: "linux", code: "ls\ncat bienvenue.txt" },
  { id: "docker", title: "Docker", text: "Ranger un programme dans une boîte qui marche partout, puis le mettre en ligne. Lancez un vrai serveur web en une ligne.", lang: "docker", code: "docker run -d --name web -p 8080:80 nginx\ncurl http://localhost:8080" },
].sort((a, b) => PART_ORDER.indexOf(a.id) - PART_ORDER.indexOf(b.id));

/** La démo Git : une commande à la fois, l'historique se dessine. */
export const GIT_STEPS: { cmd: string; what: string }[] = [
  { cmd: 'git commit -m "Première version"', what: "Votre travail est gardé. Vous pourrez toujours y revenir." },
  { cmd: "git switch -c couleurs", what: "Une branche, pour essayer une idée sans rien casser." },
  { cmd: 'git commit -am "Titre en bleu"', what: "L’essai avance de son côté." },
  { cmd: "git switch main", what: "Retour à la version sûre." },
  { cmd: 'git commit -am "Nouveau prix"', what: "Pendant ce temps, un autre changement." },
  { cmd: "git merge couleurs", what: "Les deux se rejoignent." },
];

/** L'état après chaque commande ; les fichiers changent en coulisses pour que chaque commit ait un contenu. */
export function gitTrail(steps: number): GitState[] {
  const silent: Record<number, string[]> = {
    0: ['git init', ':ecrire prix.txt "Mangue : 200"', 'git add .'],
    2: [':ecrire page.txt "Titre bleu"', "git add ."],
    4: [':ecrire prix.txt "Mangue : 250"'],
  };
  let s = emptyState({ "page.txt": "Titre" });
  const trail: GitState[] = [s];
  for (let i = 0; i < steps; i++) {
    for (const line of [...(silent[i] ?? []), GIT_STEPS[i].cmd]) {
      const r = run(s, line);
      if (r.error) throw new Error(`${line} : ${r.out.map((l) => l.text).join(" ")}`);
      s = r.state;
    }
    trail.push(s);
  }
  return trail;
}

/** La démo des algorithmes : les étapes de `travail(n)`, comptées par le moteur pour plusieurs n, et la famille devinée. */
export function mesureTravail(code: string): { points: Mesure[]; classe: Classe } | { erreur: string; ligne: number | null } {
  const appel = (n: number) => `${code}\nr = travail(${n})`;
  const essai = compterEtapes(appel(4), "python");
  if ("erreur" in essai) return essai;
  const points = mesurer(appel, "python", [4, 8, 16, 24, 32, 48]);
  return points.length < 4 ? { erreur: "Ce programme fait trop d’étapes pour être mesuré ici.", ligne: null } : { points, classe: devinerComplexite(points) };
}
