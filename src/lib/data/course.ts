// Le parcours Données (/data) : 6 chapitres, en Python, sur le carnet de ventes d'un marché de Brazzaville. Lire des données, les
// nettoyer, les résumer, les dessiner, repérer un graphique qui trompe, puis raconter ce qu'on a trouvé.
// Correction : le code de l'élève et la solution tournent sur les mêmes données, puis sur d'autres (VARIANT), et on compare les
// variables demandées et le graphique. tests/unit/data.test.ts : chaque départ échoue, chaque solution réussit.
import { runData, same, VARIANT, type Chart, type ChartKind, type DataRun } from "./run";

export type DataMission = {
  id: string;
  title: string;
  text: string[];
  hints: string[];
  starter?: string;
  solution: string;
  win: string;
  /** Les données de la mission (noms dans DATA), montrées sous l'éditeur. */
  data: string[];
  /** Les variables à obtenir : comparées à celles de la solution. */
  want?: string[];
  /** Un graphique est demandé. `free` : n'importe quelles données. */
  chart?: { title?: boolean; xlabel?: boolean; ylabel?: boolean; free?: boolean };
  /** Une vérification de plus ; `ref` : ce que donne la solution. */
  check?: (r: DataRun, ref: DataRun) => string | null;
};
export type DataChapter = { id: string; emoji: string; title: string; intro: string[]; real: string; commands: [cmd: string, what: string][]; missions: DataMission[] };
export const MAX_DATA = 6000;

const GROUPE = 'recettes = {}\nfor v in ventes:\n    produit = v["produit"]\n    recettes[produit] = recettes.get(produit, 0) + v["quantite"] * v["prix"]\n';
const NAMES: Record<ChartKind, string> = { bar: "des barres (plt.bar)", plot: "une courbe (plt.plot)", scatter: "un nuage de points (plt.scatter)", pie: "un camembert (plt.pie)" };

export const DATA_CHAPTERS: DataChapter[] = [
  {
    id: "data-1",
    emoji: "📒",
    title: "Regarder ses données",
    intro: [
      "Maman Albertine note ses ventes dans un carnet. Pour l’ordinateur, ce carnet est une `liste`, et chaque ligne est un `dictionnaire` : `{\"jour\": \"lundi\", \"produit\": \"Mangues\", \"quantite\": 12, \"prix\": 200}`.",
      "Les données sont déjà prêtes : tu les vois sous l’éditeur, et tu t’en sers par leur nom. Avant tout calcul, on regarde : combien de lignes ? quelles colonnes ? Beaucoup d’erreurs se voient juste en lisant.",
    ],
    real: "Un médecin ne donne pas un médicament avant de t’avoir regardé. Avec les données, c’est pareil : d’abord regarder, ensuite calculer.",
    commands: [
      ["len(ventes)", "combien de lignes"],
      ["ventes[0]", "la première ligne (on compte à partir de 0)"],
      ["ventes[-1]", "la dernière ligne"],
      ["ventes[0][\"produit\"]", "une case : la ligne, puis la colonne"],
      ["[v[\"prix\"] for v in ventes]", "toute une colonne, dans une liste"],
    ],
    missions: [
      {
        id: "data-1-1",
        title: "Combien de ventes ?",
        text: ["Regarde le tableau `ventes` sous l’éditeur : une ligne par vente.", "Range le nombre de ventes dans une variable `nombre`, puis affiche-la."],
        data: ["ventes"],
        hints: ["`len(...)` compte les éléments d’une liste.", "Commence par `nombre = len(ventes)`."],
        solution: "nombre = len(ventes)\nprint(nombre)",
        want: ["nombre"],
        win: "Toujours la première question : combien de lignes ? Si tu en attends mille et qu’il y en a douze, il manque quelque chose.",
      },
      {
        id: "data-1-2",
        title: "Lire une case",
        text: ["Range le produit de la première vente dans `premier`, et la quantité de la dernière vente dans `derniere_quantite`."],
        data: ["ventes"],
        starter: "premier = ventes[0]\nderniere_quantite = ",
        hints: ["`ventes[0]` donne toute la ligne. Ajoute le nom de la colonne : `ventes[0][\"produit\"]`.", "La dernière ligne est `ventes[-1]`."],
        solution: 'premier = ventes[0]["produit"]\nderniere_quantite = ventes[-1]["quantite"]\nprint(premier, derniere_quantite)',
        want: ["premier", "derniere_quantite"],
        win: "La ligne, puis la colonne. C’est la même idée que dans un tableur.",
      },
      {
        id: "data-1-3",
        title: "Prendre une colonne",
        text: ["Pour calculer, on a souvent besoin d’une seule colonne. Mets toutes les quantités dans une liste `quantites`, dans l’ordre du tableau.", "Range aussi la plus grande dans `record`."],
        data: ["ventes"],
        hints: ["Avec une boucle : pars de `quantites = []` et ajoute avec `quantites.append(v[\"quantite\"])`.", "Ou en une ligne : `[v[\"quantite\"] for v in ventes]`.", "`max(quantites)` donne la plus grande."],
        solution: 'quantites = [v["quantite"] for v in ventes]\nrecord = max(quantites)\nprint(record)',
        want: ["quantites", "record"],
        win: "Une colonne dans une liste : tu peux maintenant en faire la somme, la moyenne ou un graphique.",
      },
      {
        id: "data-1-4",
        title: "La recette de la semaine",
        text: ["Combien d’argent est entré ? Pour chaque vente, c’est la quantité fois le prix. Calcule le total dans `recette`."],
        data: ["ventes"],
        starter: "recette = 0\nfor v in ventes:\n    \nprint(recette)",
        hints: ["Dans la boucle, `v` est une ligne : `v[\"quantite\"] * v[\"prix\"]`.", "Ajoute-le au total avec `recette += ...`."],
        solution: 'recette = 0\nfor v in ventes:\n    recette += v["quantite"] * v["prix"]\nprint(recette)',
        want: ["recette"],
        win: "Douze lignes ou douze mille, c’est le même code. Voilà pourquoi on programme.",
      },
    ],
  },
  {
    id: "data-2",
    emoji: "🧹",
    title: "Nettoyer avant de calculer",
    intro: [
      "Les vraies données sont sales : une case oubliée, un nombre écrit comme un texte, une ligne copiée deux fois, un zéro de trop. Si tu calcules dessus, le résultat a l’air juste, et il est faux.",
      "En Python, une case vide vaut `None`. Ce n’est pas zéro : `None` veut dire « on ne sait pas », et zéro veut dire « on a compté, et il n’y en avait pas ».",
    ],
    real: "On trie le riz avant de le cuire : un seul petit caillou gâche l’assiette. Une intelligence artificielle calcule très vite, mais elle ne te dit pas toujours qu’il y avait des cailloux.",
    commands: [
      ["if x != None:", "seulement si la case n’est pas vide"],
      ["texte.replace(\" \", \"\")", "enlever tous les espaces"],
      ["int(\"1500\")", "changer un texte en nombre"],
      ["if x not in liste:", "seulement si on ne l’a pas déjà"],
    ],
    missions: [
      {
        id: "data-2-1",
        title: "Les cases vides",
        text: ["Dans `carnet`, certaines quantités n’ont pas été notées : elles valent `None`.", "Mets dans `quantites` seulement les quantités connues, puis compte dans `oublis` combien il en manque."],
        data: ["carnet"],
        starter: "quantites = []\noublis = 0\nfor c in carnet:\n    quantites.append(c[\"quantite\"])",
        hints: ["Dans la boucle, teste `if c[\"quantite\"] != None:` avant d’ajouter.", "Sinon (`else:`), ajoute 1 à `oublis`."],
        solution: 'quantites = []\noublis = 0\nfor c in carnet:\n    if c["quantite"] != None:\n        quantites.append(c["quantite"])\n    else:\n        oublis += 1\nprint(quantites, oublis)',
        want: ["quantites", "oublis"],
        win: "Compter les oublis est aussi important que les enlever : on doit pouvoir dire « il manquait deux réponses ».",
      },
      {
        id: "data-2-2",
        title: "Des nombres qui sont des textes",
        text: ["Ces prix viennent d’un tableur : ce sont des textes, avec des espaces. `\"1 500\" + \"200\"` ferait `\"1 500200\"` !", "Fabrique la liste `prix`, avec de vrais nombres entiers."],
        data: ["prix_textes"],
        starter: "prix = []\nfor t in prix_textes:\n    prix.append(int(t))",
        hints: ["`int(\"1 500\")` échoue à cause de l’espace.", "Enlève d’abord les espaces : `t.replace(\" \", \"\")`."],
        solution: 'prix = []\nfor t in prix_textes:\n    prix.append(int(t.replace(" ", "")))\nprint(prix)',
        want: ["prix"],
        win: "Un nombre écrit joliment pour nos yeux est souvent un texte pour l’ordinateur.",
      },
      {
        id: "data-2-3",
        title: "Les commandes en double",
        text: ["Le réseau a coupé, et des clients ont appuyé deux fois. Dans `commandes`, certains numéros reviennent.", "Fabrique `uniques` : chaque numéro une seule fois, dans l’ordre où il est apparu."],
        data: ["commandes"],
        hints: ["Pars d’une liste vide, et parcours `commandes`.", "Ajoute le numéro seulement si `c not in uniques`."],
        solution: "uniques = []\nfor c in commandes:\n    if c not in uniques:\n        uniques.append(c)\nprint(uniques)",
        want: ["uniques"],
        win: "Sans ce tri, on aurait livré deux fois, et annoncé trop de ventes.",
      },
      {
        id: "data-2-4",
        title: "Le sac de cinq tonnes",
        text: ["Un sac de manioc pèse environ 50 kilos. Pourtant, `poids` contient des valeurs impossibles : quelqu’un a oublié la virgule.", "Sépare la liste : les poids de 100 kilos ou moins dans `normaux`, les autres dans `suspects`."],
        data: ["poids"],
        starter: "normaux = []\nsuspects = []\nfor p in poids:\n    ",
        hints: ["Une condition suffit : `if p <= 100:`, puis `else:`."],
        solution: "normaux = []\nsuspects = []\nfor p in poids:\n    if p <= 100:\n        normaux.append(p)\n    else:\n        suspects.append(p)\nprint(normaux, suspects)",
        want: ["normaux", "suspects"],
        win: "On ne jette pas une valeur bizarre en silence. On la met de côté, et on demande à la personne qui l’a notée.",
      },
      {
        id: "data-2-5",
        title: "Elle a remplacé par zéro",
        text: ["Maman Albertine a demandé la commande moyenne à une intelligence artificielle. Voici son code. Il marche, mais il remplace les cases vides par zéro, et la moyenne devient trop petite.", "Corrige-le : `moyenne` ne doit compter que les quantités connues."],
        data: ["carnet"],
        starter: '# Code écrit par une intelligence artificielle\nquantites = []\nfor c in carnet:\n    if c["quantite"] == None:\n        quantites.append(0)\n    else:\n        quantites.append(c["quantite"])\nmoyenne = sum(quantites) / len(quantites)\nprint(moyenne)',
        hints: ["Un client dont on ne connaît pas la quantité n’a pas commandé zéro.", "Garde seulement les quantités différentes de `None`."],
        solution: 'quantites = []\nfor c in carnet:\n    if c["quantite"] != None:\n        quantites.append(c["quantite"])\nmoyenne = sum(quantites) / len(quantites)\nprint(moyenne)',
        want: ["moyenne"],
        win: "Aucun message d’erreur, et pourtant c’était faux. « Que fais-tu des cases vides ? » : pose toujours cette question.",
      },
    ],
  },
  {
    id: "data-3",
    emoji: "🧮",
    title: "Résumer en quelques nombres",
    intro: [
      "Personne ne lit mille lignes. On les résume : un total, une moyenne, un nombre par groupe.",
      "Attention à la `moyenne` : une seule valeur énorme la tire vers le haut. La `médiane` résiste mieux : on range toutes les valeurs du plus petit au plus grand, et on prend celle du milieu.",
    ],
    real: "Cinq amis ont 1 000 francs chacun. Un millionnaire entre. En moyenne, tout le monde est riche. En vrai, rien n’a changé dans les poches.",
    commands: [
      ["sum(liste) / len(liste)", "la moyenne"],
      ["sorted(liste)", "la liste rangée du plus petit au plus grand"],
      ["len(liste) // 2", "la place du milieu, quand le nombre de valeurs est impair"],
      ["d.get(\"Mangues\", 0)", "la valeur dans le dictionnaire, ou 0 si elle n’y est pas encore"],
    ],
    missions: [
      {
        id: "data-3-1",
        title: "Une vente moyenne",
        text: ["En moyenne, combien de fruits ou de bâtons part-il par vente ? Range la moyenne des quantités dans `moyenne`."],
        data: ["ventes"],
        hints: ["Prends d’abord la colonne : `quantites = [v[\"quantite\"] for v in ventes]`.", "La moyenne, c’est la somme divisée par le nombre de valeurs."],
        solution: 'quantites = [v["quantite"] for v in ventes]\nmoyenne = sum(quantites) / len(quantites)\nprint(round(moyenne, 1))',
        want: ["moyenne"],
        win: "Un seul nombre pour toute la semaine. Pratique, mais il cache les grands et les petits jours.",
      },
      {
        id: "data-3-2",
        title: "Le salaire du patron",
        text: ["Dans cette entreprise, une annonce promet : « salaire moyen : 285 000 francs ! » Regarde `salaires` : qui gagne vraiment ça ?", "Calcule la `mediane`, c’est-à-dire le salaire du milieu une fois la liste rangée."],
        data: ["salaires"],
        starter: "moyenne = sum(salaires) / len(salaires)\nprint(moyenne)\nmediane = ",
        hints: ["Range d’abord : `ranges = sorted(salaires)`.", "La place du milieu est `len(ranges) // 2`."],
        solution: "ranges = sorted(salaires)\nmediane = ranges[len(ranges) // 2]\nprint(mediane)",
        want: ["mediane"],
        win: "La moyenne disait vrai, et elle trompait quand même. Quand on te donne une moyenne, demande la médiane.",
      },
      {
        id: "data-3-3",
        title: "Compter par produit",
        text: ["Combien de fois chaque produit a-t-il été vendu ? Fabrique un dictionnaire `compte`, comme `{\"Mangues\": 4, …}`."],
        data: ["ventes"],
        starter: "compte = {}\nfor v in ventes:\n    produit = v[\"produit\"]\n    \nprint(compte)",
        hints: ["Au premier passage, le produit n’est pas encore dans le dictionnaire : `compte.get(produit, 0)` donne alors 0.", "`compte[produit] = compte.get(produit, 0) + 1`"],
        solution: 'compte = {}\nfor v in ventes:\n    produit = v["produit"]\n    compte[produit] = compte.get(produit, 0) + 1\nprint(compte)',
        want: ["compte"],
        win: "Compter par groupe : c’est le GROUP BY du SQL, écrit à la main.",
      },
      {
        id: "data-3-4",
        title: "La recette par produit",
        text: ["Même idée, mais avec l’argent : `recettes` donne, pour chaque produit, la somme de ses quantités fois ses prix."],
        data: ["ventes"],
        hints: ["Reprends le code de la mission d’avant.", "Au lieu d’ajouter 1, ajoute `v[\"quantite\"] * v[\"prix\"]`."],
        solution: GROUPE + "print(recettes)",
        want: ["recettes"],
        win: "Les mangues partent le plus, mais regarde qui rapporte le plus. Le nombre de ventes et l’argent racontent deux histoires.",
      },
      {
        id: "data-3-5",
        title: "Le champion",
        text: ["Trouve le produit qui rapporte le plus. Range son nom dans `meilleur` et sa recette dans `maximum`. Les recettes par produit sont déjà calculées."],
        data: ["ventes"],
        starter: GROUPE + "\nmeilleur = \"\"\nmaximum = 0\nfor produit in recettes:\n    ",
        hints: ["Dans la boucle, `recettes[produit]` est la recette de ce produit.", "Si elle dépasse `maximum`, change `maximum` et `meilleur`."],
        solution: GROUPE + 'meilleur = ""\nmaximum = 0\nfor produit in recettes:\n    if recettes[produit] > maximum:\n        maximum = recettes[produit]\n        meilleur = produit\nprint(meilleur, maximum)',
        want: ["meilleur", "maximum"],
        win: "Voilà une réponse utile : Maman Albertine sait maintenant quoi ne jamais oublier d’acheter.",
      },
    ],
  },
  {
    id: "data-4",
    emoji: "📊",
    title: "Dessiner un graphique",
    intro: [
      "L’œil compare des longueurs bien plus vite qu’il ne lit des nombres. En Python, on dessine avec `matplotlib`, que tout le monde appelle `plt`. Ailleurs, tu commenceras par `import matplotlib.pyplot as plt` ; ici, c’est déjà fait.",
      "Chaque forme a son travail : des `barres` pour comparer des produits ou des villes, une `courbe` pour suivre quelque chose dans le temps, un `nuage de points` pour voir si deux choses vont ensemble.",
    ],
    real: "Au marché, on voit tout de suite quel tas de manioc est le plus haut, sans compter les bâtons. Un bon graphique fait la même chose.",
    commands: [
      ["plt.bar(noms, valeurs)", "des barres, pour comparer"],
      ["plt.plot(mois, valeurs)", "une courbe, dans le temps"],
      ["plt.scatter(x, y)", "des points, pour voir un lien"],
      ["plt.title(\"…\")", "le titre"],
      ["plt.xlabel(\"…\")  plt.ylabel(\"…\")", "le nom de chaque axe, avec l’unité"],
      ["list(d.keys())  list(d.values())", "les noms et les valeurs d’un dictionnaire"],
    ],
    missions: [
      {
        id: "data-4-1",
        title: "Tes premières barres",
        text: ["Dessine le nombre de `clients` de chaque boutique, avec des barres. Les noms sont dans `boutiques`."],
        data: ["boutiques", "clients"],
        hints: ["`plt.bar(...)` prend deux listes : d’abord les noms, ensuite les valeurs."],
        solution: "plt.bar(boutiques, clients)\nplt.show()",
        chart: {},
        win: "Les trois barres se ressemblent, et c’est vrai : ces boutiques ont presque autant de clients. Garde cette image en tête pour le chapitre 5.",
      },
      {
        id: "data-4-2",
        title: "La pluie à Brazzaville",
        text: ["`pluie` donne les millimètres de pluie de chaque mois (chiffres d’exemple). Le temps passe : il faut une courbe.", "Ajoute un titre, et le nom de l’axe vertical avec `plt.ylabel`."],
        data: ["mois", "pluie"],
        starter: "plt.bar(mois, pluie)",
        hints: ["Pour une courbe, c’est `plt.plot(mois, pluie)`.", "`plt.title(\"…\")` et `plt.ylabel(\"Pluie en millimètres\")`."],
        solution: 'plt.plot(mois, pluie)\nplt.title("La pluie à Brazzaville")\nplt.ylabel("Pluie en millimètres")\nplt.show()',
        chart: { title: true, ylabel: true },
        win: "La saison sèche saute aux yeux, de juin à septembre. Sans l’unité sur l’axe, on n’aurait pas su de quoi on parle.",
      },
      {
        id: "data-4-3",
        title: "Réviser, ça marche ?",
        text: ["Pour huit élèves, on a noté les `heures` de révision et les `notes` sur 20. Les deux vont-elles ensemble ?", "Dessine un nuage de points, les heures en bas, avec le nom des deux axes."],
        data: ["heures", "notes"],
        hints: ["`plt.scatter(x, y)` : d’abord ce qui va en bas.", "`plt.xlabel(\"Heures de révision\")` et `plt.ylabel(\"Note sur 20\")`."],
        solution: 'plt.scatter(heures, notes)\nplt.xlabel("Heures de révision")\nplt.ylabel("Note sur 20")\nplt.show()',
        chart: { xlabel: true, ylabel: true },
        win: "Les points montent ensemble : plus d’heures, de meilleures notes. Avec huit élèves, c’est un indice, pas encore une preuve.",
      },
      {
        id: "data-4-4",
        title: "Du carnet au graphique",
        text: ["Cette fois, tu fais tout : pars de `ventes`, calcule la recette de chaque produit, puis dessine-la avec des barres.", "Mets un titre et le nom de l’axe vertical, avec l’unité."],
        data: ["ventes"],
        hints: ["Commence par le dictionnaire `recettes` du chapitre 3.", "`plt.bar(list(recettes.keys()), list(recettes.values()))`", "L’unité est le franc CFA : `plt.ylabel(\"Recette en FCFA\")`."],
        solution: GROUPE + 'plt.bar(list(recettes.keys()), list(recettes.values()))\nplt.title("Recette par produit")\nplt.ylabel("Recette en FCFA")\nplt.show()',
        chart: { title: true, ylabel: true },
        win: "Des lignes d’un carnet à une image que tout le monde comprend : c’est tout le métier d’analyste de données.",
      },
    ],
  },
  {
    id: "data-5",
    emoji: "🕵️",
    title: "Les graphiques qui trompent",
    intro: [
      "Un graphique peut être juste et tromper quand même. Parfois exprès, pour vendre. Parfois sans le vouloir : une intelligence artificielle te rend un beau dessin, et personne ne regarde l’axe.",
      "Prends l’habitude de vérifier quatre choses : l’axe commence-t-il à `zéro` ? La `forme` convient-elle ? L’`ordre` est-il logique ? Et compare-t-on des choses `comparables` ?",
    ],
    real: "Une photo prise de tout près fait paraître une fourmi énorme. Un axe coupé fait la même chose avec un petit écart.",
    commands: [
      ["plt.ylim(0, 1200)", "l’axe vertical va de 0 à 1200"],
      ["plt.pie(valeurs, labels=noms)", "un camembert : seulement des parts d’un tout (100 %)"],
      ["acheteurs[\"Bacongo\"] / visiteurs[\"Bacongo\"]", "un taux : il permet de comparer un petit et un grand"],
    ],
    missions: [
      {
        id: "data-5-1",
        title: "L’axe coupé",
        text: ["« Bacongo écrase tout le monde ! » dit le rapport d’une intelligence artificielle. Lance son code et regarde l’axe de gauche.", "Corrige le graphique pour que les barres disent la vérité."],
        data: ["boutiques", "clients"],
        starter: '# Code écrit par une intelligence artificielle\nplt.bar(boutiques, clients)\nplt.title("Clients par boutique")\nplt.ylim(985, 1030)\nplt.show()',
        hints: ["À quel nombre commence l’axe ?", "Enlève la ligne `plt.ylim`, ou fais-la commencer à 0."],
        solution: 'plt.bar(boutiques, clients)\nplt.title("Clients par boutique")\nplt.show()',
        chart: { title: true },
        win: "L’écart « énorme » n’était que de quelques clients sur mille. Des barres commencent toujours à zéro.",
      },
      {
        id: "data-5-2",
        title: "Le camembert à 145 %",
        text: ["On a demandé à des clients quels fruits ils aiment ; chacun pouvait en choisir plusieurs. L’intelligence artificielle en a fait un camembert.", "Additionne les pourcentages : plus de 100. Choisis une forme qui convient, avec un titre."],
        data: ["fruits", "pourcentages"],
        starter: '# Code écrit par une intelligence artificielle\nprint(sum(pourcentages))\nplt.pie(pourcentages, labels=fruits)\nplt.title("Les fruits préférés")\nplt.show()',
        hints: ["Un camembert montre les parts d’un seul tout. Ici, les réponses se mélangent.", "Pour comparer trois fruits, des barres : `plt.bar(fruits, pourcentages)`."],
        solution: 'plt.bar(fruits, pourcentages)\nplt.title("Les fruits aimés par nos clients (en %)")\nplt.show()',
        chart: { title: true },
        win: "Dans le camembert, la mangue semblait aimée par la moitié des clients. C’est bien plus !",
      },
      {
        id: "data-5-3",
        title: "Les mois dans le désordre",
        text: ["L’intelligence artificielle a rangé les mois… par ordre alphabétique. La courbe fait des zigzags qui n’existent pas.", "Remets les mois dans l’ordre de l’année. Chaque valeur doit rester avec son mois."],
        data: ["mois", "pluie"],
        starter: '# Code écrit par une intelligence artificielle\nnoms = sorted(mois)\nvaleurs = [pluie[mois.index(m)] for m in noms]\nplt.plot(noms, valeurs)\nplt.title("La pluie dans l’année")\nplt.show()',
        hints: ["Regarde le tableau : `mois` est déjà dans le bon ordre.", "Pas besoin de `sorted` : `plt.plot(mois, pluie)`."],
        solution: 'plt.plot(mois, pluie)\nplt.title("La pluie dans l’année")\nplt.show()',
        chart: { title: true },
        win: "Dans le temps, l’ordre fait partie de l’information. Trier « proprement » peut tout casser.",
      },
      {
        id: "data-5-4",
        title: "Grande boutique, petite boutique",
        text: ["« Poto-Poto vend mieux : 120 acheteurs contre 90 ! » Mais Poto-Poto reçoit beaucoup plus de monde.", "Calcule dans `taux` le pourcentage de visiteurs qui achètent, pour chaque boutique : `{\"Poto-Poto\": …, \"Bacongo\": …}`. Range le nom de la plus efficace dans `gagnante`."],
        data: ["visiteurs", "acheteurs"],
        starter: "taux = {}\nfor b in visiteurs:\n    ",
        hints: ["Le pourcentage : `acheteurs[b] / visiteurs[b] * 100`.", "Compare ensuite les deux taux avec un `if`, sans écrire le nom d’avance."],
        solution: 'taux = {}\ngagnante = ""\nplus_haut = 0\nfor b in visiteurs:\n    taux[b] = acheteurs[b] / visiteurs[b] * 100\n    if taux[b] > plus_haut:\n        plus_haut = taux[b]\n        gagnante = b\nprint(taux, gagnante)',
        want: ["taux", "gagnante"],
        win: "À Bacongo, presque tous ceux qui entrent achètent. Comparer des totaux entre un grand et un petit, c’est comparer deux choses différentes.",
      },
      {
        id: "data-5-5",
        title: "Ensemble ne veut pas dire « à cause de »",
        text: ["Les mois où l’on vend beaucoup de parapluies, il y a aussi plus d’embouteillages. Une intelligence artificielle conclut : « Les parapluies causent les embouteillages. »", "Quelle est la meilleure explication ? A : elle a raison. B : les embouteillages font acheter des parapluies. C : la pluie cause les deux. Range ta lettre dans `reponse`."],
        data: [],
        starter: 'reponse = ""',
        hints: ["Cherche une troisième chose qui pourrait provoquer les deux.", "Que se passe-t-il les mois où tout le monde sort son parapluie ?"],
        solution: 'reponse = "C"',
        want: ["reponse"],
        win: "Deux choses qui montent ensemble ont parfois une cause cachée. Avant de dire « à cause de », cherche la troisième.",
      },
    ],
  },
  {
    id: "data-6",
    emoji: "🎤",
    title: "Raconter ce qu’on a trouvé",
    intro: [
      "Un bon résultat que personne ne comprend ne sert à rien. Pour finir, on écrit une phrase simple, avec le nombre important, et un graphique qui la montre.",
      "Si une intelligence artificielle t’aide à écrire un rapport, c’est ton nom qui est dessus. Relis chaque calcul, chaque axe, chaque mot du titre : tu sais maintenant quoi chercher.",
    ],
    real: "À Maman Albertine, on ne dit pas « la distribution des recettes est asymétrique ». On dit : « Le manioc rapporte le plus. Prends-en davantage samedi. »",
    commands: [
      ["str(15000)", "changer un nombre en texte"],
      ["\"Total : \" + str(total) + \" FCFA\"", "coller des morceaux de texte"],
    ],
    missions: [
      {
        id: "data-6-1",
        title: "Une phrase claire",
        text: ["Écris dans `phrase` une phrase pour Maman Albertine, avec le nom du produit qui rapporte le plus et sa recette. Par exemple : « Le champion est … avec … FCFA. »", "La phrase doit se fabriquer toute seule : si les ventes changent, elle change aussi."],
        data: ["ventes"],
        starter: GROUPE + 'meilleur = ""\nmaximum = 0\nfor produit in recettes:\n    if recettes[produit] > maximum:\n        maximum = recettes[produit]\n        meilleur = produit\n\nphrase = ""\nprint(phrase)',
        hints: ["Colle les morceaux avec `+`. Un nombre doit d’abord devenir un texte : `str(maximum)`.", "`phrase = \"Le champion est \" + meilleur + \" avec \" + str(maximum) + \" FCFA.\"`"],
        solution: GROUPE + 'meilleur = ""\nmaximum = 0\nfor produit in recettes:\n    if recettes[produit] > maximum:\n        maximum = recettes[produit]\n        meilleur = produit\n\nphrase = "Le champion est " + meilleur + " avec " + str(maximum) + " FCFA."\nprint(phrase)',
        check: (r, ref) => {
          const p = r.vars.phrase;
          if (typeof p !== "string" || !p.trim()) return "La variable phrase est encore vide : écris ta phrase dedans.";
          if (!p.includes(String(ref.vars.meilleur))) return "La phrase doit donner le nom du produit qui rapporte le plus.";
          if (!p.replace(/\s/g, "").includes(String(ref.vars.maximum))) return "La phrase doit donner la recette de ce produit.";
          return p.trim().split(/\s+/).length < 4 ? "Écris une vraie phrase, que Maman Albertine comprendra." : null;
        },
        win: "Demain, avec de nouvelles ventes, la phrase s’écrira toute seule. C’est comme ça que naissent les rapports automatiques.",
      },
      {
        id: "data-6-2",
        title: "Le rapport à vérifier",
        text: ["Une intelligence artificielle a écrit ce rapport. Il tourne sans erreur, mais quatre choses ne vont pas : des cases vides comptées comme zéro, un titre qui parle de recette alors qu’on dessine des quantités, un axe coupé, et un axe vertical sans nom.", "Corrige-le : `moyenne` ne compte que les quantités connues, et le graphique montre vraiment la recette par produit."],
        data: ["carnet", "ventes"],
        starter:
          '# Rapport écrit par une intelligence artificielle\nquantites = []\nfor c in carnet:\n    if c["quantite"] == None:\n        quantites.append(0)\n    else:\n        quantites.append(c["quantite"])\nmoyenne = sum(quantites) / len(quantites)\nprint("Commande moyenne :", moyenne)\n\ntotaux = {}\nfor v in ventes:\n    produit = v["produit"]\n    totaux[produit] = totaux.get(produit, 0) + v["quantite"]\nplt.bar(list(totaux.keys()), list(totaux.values()))\nplt.title("Recette par produit")\nplt.ylim(10, 70)\nplt.show()',
        hints: ["Commence par la moyenne : c’est la même erreur qu’au chapitre 2.", "Une recette, c’est la quantité fois le prix.", "Enlève `plt.ylim`, et ajoute `plt.ylabel(\"Recette en FCFA\")`."],
        solution:
          'quantites = [c["quantite"] for c in carnet if c["quantite"] != None]\nmoyenne = sum(quantites) / len(quantites)\nprint("Commande moyenne :", moyenne)\n\ntotaux = {}\nfor v in ventes:\n    produit = v["produit"]\n    totaux[produit] = totaux.get(produit, 0) + v["quantite"] * v["prix"]\nplt.bar(list(totaux.keys()), list(totaux.values()))\nplt.title("Recette par produit")\nplt.ylabel("Recette en FCFA")\nplt.show()',
        want: ["moyenne"],
        chart: { title: true, ylabel: true },
        win: "Le code tournait, le dessin était beau, et presque tout était faux. Tu viens de faire ce qu’une machine ne fait pas toute seule : douter.",
      },
      {
        id: "data-6-3",
        title: "Ton graphique à toi",
        text: ["Choisis une question qui t’intéresse dans ces données, et réponds-y avec un graphique. Par exemple : quel jour rapporte le plus ? quelle saison est la plus sèche ?", "Il faut au moins trois valeurs, un titre qui dit ce qu’on voit, et le nom de l’axe vertical. Le graphique doit venir des données, pas de nombres recopiés."],
        data: ["ventes", "mois", "pluie", "heures", "notes"],
        hints: ["Commence par la question. Ensuite, choisis la forme : comparer, suivre dans le temps, ou chercher un lien.", "Pour la recette par jour, reprends le code par produit et remplace `\"produit\"` par `\"jour\"`."],
        solution: 'recettes = {}\nfor v in ventes:\n    jour = v["jour"]\n    recettes[jour] = recettes.get(jour, 0) + v["quantite"] * v["prix"]\nplt.bar(list(recettes.keys()), list(recettes.values()))\nplt.title("Le samedi, on vend le plus")\nplt.ylabel("Recette en FCFA")\nplt.show()',
        chart: { title: true, ylabel: true, free: true },
        win: "Une question, des données propres, un calcul vérifié, un dessin honnête : tu sais faire parler des chiffres, et repérer ceux qui mentent.",
      },
    ],
  },
];

export const DATA_MISSIONS: DataMission[] = DATA_CHAPTERS.flatMap((c) => c.missions);
export const findDataMission = (id: string) => DATA_MISSIONS.find((m) => m.id === id);

// ---------- correction ----------
const last = (r: DataRun): Chart | undefined => r.charts[r.charts.length - 1];
const points = (c: Chart, ordered: boolean) => {
  const p = c.series[0].x.map((x, i) => [x, c.series[0].y[i]] as [string | number, number]);
  return ordered ? p : p.sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : a[1] - b[1]));
};

function wrong(m: DataMission, r: DataRun, ref: DataRun): string | null {
  for (const name of m.want ?? []) {
    const got = r.vars[name];
    if (got === undefined) return `Il manque la variable ${name}.`;
    if (!same(got, ref.vars[name])) return `La variable ${name} n’a pas encore la bonne valeur.`;
  }
  const extra = m.check?.(r, ref);
  if (extra) return extra;
  if (!m.chart) return null;
  const c = last(r);
  const want = last(ref)!;
  if (!c) return "Il manque le graphique. Les commandes sont dans la leçon.";
  if (c.series.length > 1) return "Une seule série suffit ici : ton graphique en contient plusieurs. Termine le premier par plt.show().";
  const kind = c.series[0].kind;
  if (!m.chart.free) {
    if (kind !== want.series[0].kind) return `Cette forme ne convient pas ici. Essaie plutôt ${NAMES[want.series[0].kind]}.`;
    const ordered = kind === "plot";
    const [a, b] = [points(c, ordered), points(want, ordered)];
    if (a.length !== b.length || !a.every((p, i) => p[0] === b[i][0] && same(p[1], b[i][1]))) return same(points(c, false).flat(), points(want, false).flat()) ? "Les bonnes valeurs y sont, mais pas dans le bon ordre." : "Le graphique ne montre pas encore les bonnes valeurs.";
  } else if (c.series[0].x.length < 3) return "Montre au moins trois valeurs.";
  if (kind === "bar" && c.ylim && c.ylim[0] > 0) return `L’axe commence à ${c.ylim[0]} : avec des barres, il doit commencer à zéro.`;
  if (kind !== "pie" && c.ylim && c.series[0].y.some((v) => v > c.ylim![1] || v < c.ylim![0])) return "Des valeurs sortent de l’axe : vérifie plt.ylim.";
  if (kind === "pie" && c.series[0].y.length > 6) return "Plus de six parts, un camembert devient illisible : prends des barres.";
  if (m.chart.title && c.title.trim().length < 5) return "Ajoute un titre qui dit ce qu’on regarde : plt.title(\"…\").";
  if (m.chart.xlabel && !c.xlabel.trim()) return "Donne un nom à l’axe horizontal : plt.xlabel(\"…\").";
  if (m.chart.ylabel && kind !== "pie" && !c.ylabel.trim()) return "Donne un nom à l’axe vertical, avec l’unité : plt.ylabel(\"…\").";
  return null;
}

export type Verdict = { ok: boolean; message: string; run: DataRun };

/** Lance le code, puis le compare à la solution, sur les données montrées et sur d'autres. */
export function judgeData(m: DataMission, code: string): Verdict {
  const run = runData(code, m.data);
  if (run.error) return { ok: false, message: run.error.message, run };
  const message = wrong(m, run, runData(m.solution, m.data));
  if (message) return { ok: false, message, run };
  if (m.data.length) {
    const other = runData(code, m.data, VARIANT);
    const frozen = m.chart?.free && JSON.stringify(last(other)?.series) === JSON.stringify(last(run)?.series);
    if (other.error || frozen || wrong(m, other, runData(m.solution, m.data, VARIANT)))
      return { ok: false, message: "Ça marche avec ces données, mais pas avec d’autres. Calcule à partir des variables, sans recopier les nombres.", run };
  }
  return { ok: true, message: m.win, run };
}
