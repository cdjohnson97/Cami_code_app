// Le parcours SQL (/sql) : 6 chapitres, une leçon puis des missions sur la base d'un marché de Brazzaville.
// On compare le résultat de l'élève à celui de `solution` : toute requête qui donne la bonne réponse est acceptée.
// Pour les SELECT, on refait la comparaison sur une base différente (`VARIANT`) : recopier la réponse à la main ne marche pas.
// tests/unit/sql.test.ts vérifie chaque solution, et la compare au vrai SQLite.
import { runSql, type Db, type Outcome, type Result, type Row, type Table, type Value } from "./engine";

export type SqlMission = {
  id: string;
  title: string;
  text: string[];
  hints: string[];
  solution: string;
  win: string;
  /** Requête déjà écrite au départ (sinon l'éditeur est vide). */
  starter?: string;
  /** Les noms des colonnes comptent aussi (missions sur AS). */
  names?: boolean;
};
export type SqlChapter = { id: string; emoji: string; title: string; intro: string[]; real: string; commands: [cmd: string, what: string][]; missions: SqlMission[] };

const SCHEMA = `CREATE TABLE vendeurs (id INTEGER PRIMARY KEY, nom TEXT, quartier TEXT);
CREATE TABLE produits (id INTEGER PRIMARY KEY, nom TEXT, categorie TEXT, prix INTEGER, stock INTEGER, vendeur_id INTEGER);
CREATE TABLE ventes (id INTEGER PRIMARY KEY, produit_id INTEGER, quantite INTEGER, jour TEXT, client TEXT);`;

export const MARKET_SQL = `${SCHEMA}
INSERT INTO vendeurs VALUES (1, 'Maman Albertine', 'Poto-Poto'), (2, 'Grâce', 'Moungali'), (3, 'Merveille', 'Bacongo'), (4, 'Bénie', 'Poto-Poto'), (5, 'Exaucé', 'Ouenzé');
INSERT INTO produits VALUES (1, 'Mangue', 'Fruits', 200, 40, 1), (2, 'Ananas', 'Fruits', 700, 12, 1), (3, 'Banane plantain', 'Légumes', 500, 25, 2), (4, 'Manioc', 'Légumes', 1000, 30, 2), (5, 'Poisson salé', 'Poissons', 2500, 8, 3), (6, 'Capitaine', 'Poissons', 4500, 5, 3), (7, 'Safou', 'Fruits', 300, 0, 4), (8, 'Piment', 'Condiments', 100, 60, 4), (9, 'Saka-saka', 'Légumes', 400, 18, 1), (10, 'Arachides', 'Condiments', 600, 22, 4);
INSERT INTO ventes VALUES (1, 1, 5, '2026-08-14', 'Junior'), (2, 4, 2, '2026-08-14', 'Destin'), (3, 5, 1, '2026-08-14', NULL), (4, 1, 10, '2026-08-15', 'Papa Mabiala'), (5, 2, 3, '2026-08-15', NULL), (6, 9, 4, '2026-08-15', 'Junior'), (7, 6, 1, '2026-08-15', 'Destin'), (8, 8, 12, '2026-08-16', NULL), (9, 1, 3, '2026-08-16', 'Junior'), (10, 4, 4, '2026-08-16', 'Papa Mabiala'), (11, 10, 2, '2026-08-16', 'Destin');`;

/** Les mêmes tables avec d'autres données. */
export const VARIANT_SQL = `${SCHEMA}
INSERT INTO vendeurs VALUES (1, 'Maman Albertine', 'Poto-Poto'), (2, 'Grâce', 'Talangaï'), (3, 'Merveille', 'Bacongo'), (4, 'Bénie', 'Poto-Poto'), (5, 'Exaucé', 'Ouenzé'), (6, 'Junior', 'Bacongo');
INSERT INTO produits VALUES (1, 'Mangue', 'Fruits', 250, 0, 1), (2, 'Ananas', 'Fruits', 450, 9, 1), (3, 'Banane plantain', 'Légumes', 550, 14, 2), (4, 'Manioc', 'Légumes', 1100, 0, 2), (5, 'Poisson salé', 'Poissons', 2600, 3, 3), (6, 'Capitaine', 'Poissons', 4400, 7, 3), (7, 'Safou', 'Fruits', 350, 16, 4), (8, 'Piment', 'Condiments', 150, 33, 4), (9, 'Saka-saka', 'Légumes', 480, 21, 1), (10, 'Arachides', 'Condiments', 650, 2, 6), (11, 'Malangwa', 'Poissons', 1900, 6, 3), (12, 'Gingembre', 'Condiments', 320, 11, 2);
INSERT INTO ventes VALUES (1, 7, 6, '2026-08-13', 'Merlin'), (2, 4, 3, '2026-08-14', NULL), (3, 11, 2, '2026-08-14', 'Destin'), (4, 1, 8, '2026-08-15', 'Merlin'), (5, 10, 4, '2026-08-15', 'Junior'), (6, 9, 7, '2026-08-15', NULL), (7, 6, 1, '2026-08-16', 'Merlin'), (8, 8, 9, '2026-08-17', 'Destin'), (9, 4, 1, '2026-08-17', 'Junior');`;

export const MARKET: Db = runSql({}, MARKET_SQL).db;
const VARIANT: Db = runSql({}, VARIANT_SQL).db;

export const SQL_CHAPTERS: SqlChapter[] = [
  {
    id: "sql-1",
    emoji: "🔎",
    title: "Interroger une table",
    intro: [
      "Une `base de données` range des informations dans des tables. Une table ressemble à une feuille de calcul : des colonnes (nom, prix…) et des lignes (une par produit).",
      "SQL est la langue qu’on parle à une base. On ne lui dit pas comment chercher, on lui dit ce qu’on veut : `SELECT nom FROM produits` veut dire « donne-moi le nom de chaque produit ».",
    ],
    real: "Au marché Total, tu demandes à une vendeuse : « Donne-moi les trois moins chers. » Tu ne lui expliques pas comment fouiller son étal. SQL, c’est pareil : tu poses une question, la base se débrouille.",
    commands: [
      ["SELECT * FROM table", "voir toute la table"],
      ["SELECT colonne, colonne FROM table", "voir seulement certaines colonnes"],
      ["ORDER BY colonne", "trier du plus petit au plus grand"],
      ["ORDER BY colonne DESC", "trier du plus grand au plus petit"],
      ["LIMIT 3", "garder seulement les 3 premières lignes"],
    ],
    missions: [
      {
        id: "sql-1-1",
        title: "Tout voir",
        text: ["Kya tient les comptes d’un marché de Brazzaville. Elle te prête sa base : trois tables, `vendeurs`, `produits` et `ventes`.", "Commence par afficher toute la table `produits`."],
        hints: ["L’étoile `*` veut dire « toutes les colonnes ».", "La requête commence par `SELECT *` puis dit d’où viennent les lignes, avec `FROM`."],
        solution: "SELECT * FROM produits;",
        win: "Ta première requête ! Chaque ligne est un produit, chaque colonne une information.",
      },
      {
        id: "sql-1-2",
        title: "Choisir ses colonnes",
        text: ["Pour faire une affiche des prix, pas besoin de tout. Affiche seulement le `nom` et le `prix` de chaque produit, dans cet ordre."],
        hints: ["Remplace l’étoile par les noms des colonnes, séparés par une virgule."],
        solution: "SELECT nom, prix FROM produits;",
        win: "Demander seulement ce dont on a besoin rend aussi les requêtes plus rapides sur les grandes bases.",
      },
      {
        id: "sql-1-3",
        title: "Du plus cher au moins cher",
        text: ["Affiche le `nom` et le `prix` des produits, en commençant par le plus cher."],
        starter: "SELECT nom, prix FROM produits",
        hints: ["Pour trier, ajoute `ORDER BY` et une colonne à la fin.", "Par défaut, le tri va du plus petit au plus grand. `DESC` le renverse."],
        solution: "SELECT nom, prix FROM produits ORDER BY prix DESC;",
        win: "Sans ORDER BY, la base rend les lignes dans l’ordre qu’elle veut. Si l’ordre compte, demande-le.",
      },
      {
        id: "sql-1-4",
        title: "Les trois moins chers",
        text: ["Junior n’a pas beaucoup d’argent. Donne-lui le `nom` et le `prix` des trois produits les moins chers, le moins cher en premier."],
        hints: ["Trie d’abord par prix, puis coupe la liste.", "`LIMIT 3` se place tout à la fin, après `ORDER BY`."],
        solution: "SELECT nom, prix FROM produits ORDER BY prix LIMIT 3;",
        win: "Trier puis couper : c’est ainsi qu’on fait tous les « top 10 » que tu vois sur Internet.",
      },
    ],
  },
  {
    id: "sql-2",
    emoji: "🧺",
    title: "Filtrer les lignes",
    intro: [
      "`WHERE` garde seulement les lignes qui respectent une condition. La base regarde les lignes une par une et répond oui ou non, comme un `SI`.",
      "Attention à l’écriture : un texte se met entre apostrophes, `'Fruits'`, et un nombre s’écrit seul, `500`. Pour l’égalité, un seul signe suffit : `=`.",
    ],
    real: "Maman Albertine trie ses mangues : elle prend chaque fruit, se demande « est-il mûr ? », et garde seulement les bons. `WHERE` fait ce tri pour toi.",
    commands: [
      ["WHERE prix < 500", "garder les lignes où c’est vrai (=, <>, <, >, <=, >=)"],
      ["WHERE a AND b", "les deux conditions à la fois (OR : l’une ou l’autre)"],
      ["WHERE categorie IN ('Fruits', 'Légumes')", "une valeur parmi une liste"],
      ["WHERE prix BETWEEN 200 AND 500", "entre deux valeurs, comprises"],
      ["WHERE nom LIKE 'Ma%'", "commence par Ma (% remplace n’importe quoi)"],
      ["WHERE client IS NULL", "la case est vide"],
    ],
    missions: [
      {
        id: "sql-2-1",
        title: "Moins de 500 francs",
        text: ["Affiche le `nom` et le `prix` des produits qui coûtent moins de 500 francs."],
        hints: ["Ajoute `WHERE` après `FROM produits`, puis la condition sur le prix.", "« Moins de » s’écrit avec le signe `<`."],
        solution: "SELECT nom, prix FROM produits WHERE prix < 500;",
        win: "La banane plantain, à 500 francs tout juste, n’y est pas : « moins de » n’est pas « au plus ».",
      },
      {
        id: "sql-2-2",
        title: "Les fruits encore en stock",
        text: ["Un client veut des fruits, tout de suite. Affiche le `nom` et le `stock` des produits de la catégorie `Fruits` dont le stock est supérieur à zéro."],
        hints: ["Il y a deux conditions, et les deux doivent être vraies : relie-les avec `AND`.", "`categorie = 'Fruits'`, avec des apostrophes et la majuscule."],
        solution: "SELECT nom, stock FROM produits WHERE categorie = 'Fruits' AND stock > 0;",
        win: "Le safou est bien un fruit, mais il n’en reste plus : AND l’a écarté.",
      },
      {
        id: "sql-2-3",
        title: "L’un ou l’autre",
        text: ["Affiche le `nom` et la `categorie` des produits qui sont des `Fruits` ou des `Poissons`."],
        hints: ["Deux façons marchent : `OR` entre deux conditions, ou `IN` avec une liste.", "Avec `OR`, il faut répéter la colonne : `categorie = 'Fruits' OR categorie = 'Poissons'`."],
        solution: "SELECT nom, categorie FROM produits WHERE categorie IN ('Fruits', 'Poissons');",
        win: "IN est plus court que plusieurs OR, surtout quand la liste est longue.",
      },
      {
        id: "sql-2-4",
        title: "Chercher un début de mot",
        text: ["Kya se souvient seulement que le produit commence par « Ma ». Affiche le `nom` de tous les produits dont le nom commence ainsi."],
        hints: ["`LIKE` compare avec un modèle. Le signe `%` remplace n’importe quelle suite de lettres.", "Le modèle est `'Ma%'`."],
        solution: "SELECT nom FROM produits WHERE nom LIKE 'Ma%';",
        win: "Avec '%an%', tu trouverais les noms qui contiennent « an » n’importe où. C’est ainsi que marchent beaucoup de barres de recherche.",
      },
      {
        id: "sql-2-5",
        title: "Les clients inconnus",
        text: ["Dans la table `ventes`, la case `client` est parfois vide : on n’a pas noté le nom. En SQL, une case vide vaut `NULL`.", "Affiche toutes les colonnes des ventes sans client."],
        hints: ["`client = NULL` ne marche jamais : NULL veut dire « on ne sait pas », et on ne peut pas être égal à « on ne sait pas ».", "Il existe une écriture spéciale : `IS NULL`."],
        solution: "SELECT * FROM ventes WHERE client IS NULL;",
        win: "NULL n’est ni zéro ni un texte vide. Beaucoup d’erreurs en entreprise viennent de là.",
      },
    ],
  },
  {
    id: "sql-3",
    emoji: "🧮",
    title: "Compter et résumer",
    intro: [
      "Une base sait aussi calculer. `COUNT(*)` compte les lignes, `SUM(prix)` additionne, `AVG(prix)` fait la moyenne, `MIN` et `MAX` trouvent le plus petit et le plus grand.",
      "Avec `GROUP BY`, on fait ce calcul pour chaque groupe : un total par catégorie, une moyenne par quartier. Le résultat a une ligne par groupe.",
    ],
    real: "Le soir, une vendeuse fait des tas : les pièces de 100 d’un côté, celles de 500 de l’autre, puis elle compte chaque tas. `GROUP BY` fait les tas, `SUM` ou `COUNT` les compte.",
    commands: [
      ["SELECT COUNT(*) FROM table", "compter les lignes"],
      ["SUM(colonne), AVG(colonne)", "total, moyenne"],
      ["MIN(colonne), MAX(colonne)", "le plus petit, le plus grand"],
      ["GROUP BY colonne", "un résultat par groupe"],
      ["HAVING COUNT(*) >= 3", "garder seulement certains groupes"],
      ["SUM(prix) AS total", "donner un nom à une colonne calculée"],
    ],
    missions: [
      {
        id: "sql-3-1",
        title: "Combien de produits ?",
        text: ["Affiche un seul nombre : combien y a-t-il de produits dans la table `produits` ?"],
        hints: ["La fonction qui compte les lignes s’écrit `COUNT(*)`.", "Elle se place après `SELECT`, là où tu mettais les colonnes."],
        solution: "SELECT COUNT(*) FROM produits;",
        win: "Regarde les étapes : toutes les lignes entrent, une seule sort.",
      },
      {
        id: "sql-3-2",
        title: "Les prix en un coup d’œil",
        text: ["Affiche sur une seule ligne, dans cet ordre : le prix le plus bas, le prix le plus haut et le prix moyen des produits."],
        hints: ["Trois fonctions, séparées par des virgules : `MIN`, `MAX`, `AVG`.", "Chacune reçoit la colonne `prix` entre parenthèses."],
        solution: "SELECT MIN(prix), MAX(prix), AVG(prix) FROM produits;",
        win: "La moyenne est tirée vers le haut par le capitaine, très cher. Regarde toujours aussi le minimum et le maximum.",
      },
      {
        id: "sql-3-3",
        title: "Un compte par catégorie",
        text: ["Affiche chaque `categorie` avec le nombre de produits qu’elle contient."],
        hints: ["« Pour chaque catégorie » se dit `GROUP BY categorie`.", "Après `SELECT` : la catégorie, puis `COUNT(*)`."],
        solution: "SELECT categorie, COUNT(*) FROM produits GROUP BY categorie;",
        win: "Quand une question contient « par » ou « pour chaque », pense à GROUP BY.",
      },
      {
        id: "sql-3-4",
        title: "La valeur du stock",
        text: ["Pour chaque `categorie`, calcule la valeur du stock : la somme de prix × stock. Donne à cette colonne le nom `valeur`."],
        hints: ["On peut calculer dans une fonction : `SUM(prix * stock)`.", "Pour nommer une colonne : `AS valeur`."],
        solution: "SELECT categorie, SUM(prix * stock) AS valeur FROM produits GROUP BY categorie;",
        names: true,
        win: "La multiplication se fait ligne par ligne, puis la somme se fait par groupe.",
      },
      {
        id: "sql-3-5",
        title: "Les grandes catégories",
        text: ["Affiche les catégories qui ont au moins 3 produits, avec leur nombre de produits."],
        starter: "SELECT categorie, COUNT(*) FROM produits GROUP BY categorie",
        hints: ["`WHERE` regarde les lignes avant les groupes : il ne connaît pas encore le compte.", "Pour filtrer les groupes, utilise `HAVING`, après `GROUP BY`."],
        solution: "SELECT categorie, COUNT(*) FROM produits GROUP BY categorie HAVING COUNT(*) >= 3;",
        win: "WHERE filtre les lignes avant de grouper, HAVING filtre les groupes après. C’est une question classique en entretien.",
      },
    ],
  },
  {
    id: "sql-4",
    emoji: "🔗",
    title: "Relier les tables",
    intro: [
      "La table `produits` ne contient pas le nom du vendeur, seulement son numéro : `vendeur_id`. Ce numéro renvoie à la colonne `id` de la table `vendeurs`. On évite ainsi de recopier le même nom partout.",
      "`JOIN` réunit les deux tables le temps d’une requête. Après `ON`, tu dis quelles colonnes se correspondent. Quand deux tables ont une colonne du même nom, précise laquelle : `produits.nom`.",
    ],
    real: "Sur un colis pour Pointe-Noire, on écrit seulement le numéro du client. Au guichet, on ouvre le registre, on trouve ce numéro, et on lit le nom et le téléphone. `JOIN` ouvre le registre pour toi.",
    commands: [
      ["JOIN vendeurs ON produits.vendeur_id = vendeurs.id", "relier les deux tables"],
      ["LEFT JOIN", "garder aussi les lignes sans lien (cases NULL)"],
      ["FROM produits AS p", "donner un nom court à une table : p.nom"],
    ],
    missions: [
      {
        id: "sql-4-1",
        title: "Qui vend quoi ?",
        text: ["Affiche le nom de chaque produit et le nom de son vendeur."],
        hints: ["Le lien entre les tables : `produits.vendeur_id = vendeurs.id`.", "Les deux tables ont une colonne `nom` : écris `produits.nom` et `vendeurs.nom`."],
        solution: "SELECT produits.nom, vendeurs.nom FROM produits JOIN vendeurs ON produits.vendeur_id = vendeurs.id;",
        win: "Regarde l’étape JOIN : chaque produit a trouvé la ligne de son vendeur.",
      },
      {
        id: "sql-4-2",
        title: "Le ticket de caisse",
        text: ["Pour chaque vente, affiche le `jour`, le nom du produit, la `quantite` et le montant payé (prix × quantité)."],
        hints: ["Pars de `ventes`, puis relie `produits` avec `ventes.produit_id = produits.id`.", "Le montant se calcule dans le `SELECT` : `prix * quantite`."],
        solution: "SELECT jour, nom, quantite, prix * quantite FROM ventes JOIN produits ON ventes.produit_id = produits.id;",
        win: "Le montant n’est rangé nulle part : il se calcule. Une donnée qu’on peut calculer n’a pas besoin d’être stockée.",
      },
      {
        id: "sql-4-3",
        title: "Trois tables d’un coup",
        text: ["Combien chaque vendeur a-t-il gagné ? Affiche le nom du vendeur et le total de ses ventes (somme de prix × quantité).", "Les vendeurs qui n’ont rien vendu n’apparaissent pas."],
        hints: ["Il faut deux `JOIN` à la suite : `ventes` → `produits` → `vendeurs`.", "Puis un total par vendeur : `GROUP BY vendeurs.id`, et `SUM(prix * quantite)`."],
        solution: "SELECT vendeurs.nom, SUM(prix * quantite)\nFROM ventes\nJOIN produits ON ventes.produit_id = produits.id\nJOIN vendeurs ON produits.vendeur_id = vendeurs.id\nGROUP BY vendeurs.id;",
        win: "Relier, grouper, additionner : tu viens d’écrire un vrai rapport d’entreprise.",
      },
      {
        id: "sql-4-4",
        title: "Les étals vides",
        text: ["Un vendeur est inscrit mais n’a aucun produit. `JOIN` le fait disparaître, car il n’a pas de lien.", "Trouve le `nom` des vendeurs sans aucun produit."],
        hints: ["`LEFT JOIN` garde tous les vendeurs. Ceux qui n’ont pas de produit reçoivent des cases vides.", "Garde ensuite seulement les lignes où `produits.id IS NULL`."],
        solution: "SELECT vendeurs.nom FROM vendeurs LEFT JOIN produits ON produits.vendeur_id = vendeurs.id WHERE produits.id IS NULL;",
        win: "Chercher ce qui manque est aussi utile que chercher ce qui existe : clients sans commande, élèves sans devoir rendu…",
      },
    ],
  },
  {
    id: "sql-5",
    emoji: "✏️",
    title: "Modifier les données",
    intro: [
      "Jusqu’ici, tu as seulement lu. `INSERT` ajoute des lignes, `UPDATE` les modifie, `DELETE` les efface, et `CREATE TABLE` crée une table.",
      "Ici, tu peux te tromper sans risque : la base repart toujours de zéro. Dans la vraie vie, un `UPDATE` ou un `DELETE` sans `WHERE` touche toutes les lignes de la table. Écris toujours le `WHERE` en premier.",
    ],
    real: "Effacer un client dans un cahier, c’est barrer sa ligne. Oublier le `WHERE`, c’est brûler le cahier entier. Les professionnels testent d’abord leur condition avec un `SELECT`.",
    commands: [
      ["INSERT INTO table (colonnes) VALUES (valeurs)", "ajouter une ligne"],
      ["UPDATE table SET colonne = valeur WHERE condition", "modifier des lignes"],
      ["DELETE FROM table WHERE condition", "effacer des lignes"],
      ["CREATE TABLE table (id INTEGER PRIMARY KEY, nom TEXT)", "créer une table"],
      ["NOT NULL", "la case ne peut pas rester vide"],
    ],
    missions: [
      {
        id: "sql-5-1",
        title: "Un nouveau produit",
        text: ["Grâce (le vendeur numéro 2) vend maintenant du gingembre. Ajoute-le dans `produits` : nom `Gingembre`, catégorie `Condiments`, prix 350, stock 15.", "Ne donne pas d’`id` : la base choisit le numéro suivant toute seule."],
        hints: ["Après le nom de la table, écris la liste des colonnes entre parenthèses, puis `VALUES` et les valeurs dans le même ordre.", "Les colonnes : `(nom, categorie, prix, stock, vendeur_id)`."],
        solution: "INSERT INTO produits (nom, categorie, prix, stock, vendeur_id) VALUES ('Gingembre', 'Condiments', 350, 15, 2);",
        win: "La base lui a donné le numéro 11. Une colonne PRIMARY KEY donne un numéro unique à chaque ligne.",
      },
      {
        id: "sql-5-2",
        title: "Les safous sont arrivés",
        text: ["Bénie vient de recevoir 20 safous. Mets le stock du produit `Safou` à 20, sans toucher aux autres produits."],
        hints: ["`UPDATE produits SET stock = 20` changerait tout le marché : il manque la condition.", "La condition : `WHERE nom = 'Safou'`."],
        solution: "UPDATE produits SET stock = 20 WHERE nom = 'Safou';",
        win: "Une seule ligne modifiée, exactement comme prévu. Regarde toujours ce nombre après un UPDATE.",
      },
      {
        id: "sql-5-3",
        title: "Les fruits augmentent",
        text: ["Avec la saison des pluies, tous les `Fruits` coûtent 50 francs de plus. Mets leurs prix à jour en une seule requête."],
        hints: ["La nouvelle valeur peut partir de l’ancienne : `SET prix = prix + 50`.", "N’oublie pas de limiter aux fruits avec `WHERE`."],
        solution: "UPDATE produits SET prix = prix + 50 WHERE categorie = 'Fruits';",
        win: "Trois prix changés d’un coup. Avec dix mille produits, la requête serait la même.",
      },
      {
        id: "sql-5-4",
        title: "Une vente annulée",
        text: ["La vente numéro 3 a été annulée : le client a rendu le poisson. Efface-la de la table `ventes`."],
        hints: ["`DELETE FROM` efface des lignes entières, donc pas de nom de colonne.", "La condition porte sur `id`."],
        solution: "DELETE FROM ventes WHERE id = 3;",
        win: "On efface par numéro, jamais par nom : deux lignes peuvent avoir le même nom, jamais le même id.",
      },
      {
        id: "sql-5-5",
        title: "Ta première table",
        text: [
          "Kya veut un carnet de clients. Crée une table `clients` avec trois colonnes : `id` (INTEGER, clé primaire), `nom` (TEXT, jamais vide) et `telephone` (TEXT).",
          "Ajoute ensuite Junior, au `06 111 22 33`, et Destin, dont on ne connaît pas le numéro.",
        ],
        hints: ["« Jamais vide » s’écrit `NOT NULL`, après le type. Sépare les deux requêtes par un point-virgule.", "Le téléphone est un texte, donc entre apostrophes. Pour Destin, écris `NULL`, sans apostrophes."],
        solution: "CREATE TABLE clients (id INTEGER PRIMARY KEY, nom TEXT NOT NULL, telephone TEXT);\nINSERT INTO clients (nom, telephone) VALUES ('Junior', '06 111 22 33'), ('Destin', NULL);",
        win: "Le téléphone est un texte parce qu’on ne calcule jamais avec, et qu’un nombre perdrait le zéro du début.",
      },
    ],
  },
  {
    id: "sql-6",
    emoji: "📊",
    title: "Le bilan de la fête",
    intro: [
      "Le marché a travaillé pendant trois jours autour de la fête du 15 août. Kya doit préparer le bilan. À toi de trouver la bonne requête, sans modèle.",
      "Avance par petits pas : écris d’abord le `FROM` et les `JOIN`, lance, regarde le résultat, puis ajoute le filtre, le groupe et le tri. Les étapes sous l’éditeur te montrent ce que fait chaque partie.",
    ],
    real: "C’est le travail quotidien d’un analyste de données : une personne pose une question en français, il la traduit en SQL, vérifie le résultat, puis l’explique simplement.",
    commands: [
      ["SELECT … FROM … JOIN … ON …", "d’abord les tables"],
      ["WHERE … GROUP BY … HAVING …", "puis le tri des lignes et les groupes"],
      ["ORDER BY … LIMIT …", "enfin l’ordre et la coupe"],
      ["WHERE prix > (SELECT AVG(prix) FROM produits)", "une requête dans une autre"],
      ["COALESCE(valeur, 0)", "remplacer une case vide par 0"],
    ],
    missions: [
      {
        id: "sql-6-1",
        title: "La recette de chaque jour",
        text: ["Affiche chaque `jour` avec le total des ventes (somme de prix × quantité), du premier jour au dernier."],
        hints: ["Il faut le prix, qui est dans `produits` : commence par relier les deux tables.", "« Chaque jour » : `GROUP BY jour`. « Du premier au dernier » : `ORDER BY jour`."],
        solution: "SELECT jour, SUM(prix * quantite)\nFROM ventes JOIN produits ON ventes.produit_id = produits.id\nGROUP BY jour ORDER BY jour;",
        win: "Écrites année-mois-jour, les dates se trient toutes seules dans le bon ordre. C’est pour ça qu’on les range ainsi.",
      },
      {
        id: "sql-6-2",
        title: "Les oubliés de l’étal",
        text: ["Affiche le `nom` des produits qui n’ont jamais été vendus."],
        hints: ["Tu as déjà cherché « ce qui manque » avec `LEFT JOIN` et `IS NULL`.", "Autre chemin : `WHERE id NOT IN (SELECT produit_id FROM ventes)`."],
        solution: "SELECT nom FROM produits WHERE id NOT IN (SELECT produit_id FROM ventes);",
        win: "Deux chemins, même réponse. En SQL, il y a souvent plusieurs bonnes requêtes.",
      },
      {
        id: "sql-6-3",
        title: "Le meilleur client",
        text: ["Quel `client` a dépensé le plus ? Affiche une seule ligne : son nom et son total. Les ventes sans nom de client ne comptent pas."],
        hints: ["Écarte d’abord les cases vides avec `client IS NOT NULL`.", "Un total par client, trié du plus grand au plus petit, puis `LIMIT 1`."],
        solution: "SELECT client, SUM(prix * quantite) AS total\nFROM ventes JOIN produits ON ventes.produit_id = produits.id\nWHERE client IS NOT NULL\nGROUP BY client ORDER BY total DESC LIMIT 1;",
        win: "Sans le filtre, le « meilleur client » aurait pu être… personne. Toujours penser aux cases vides.",
      },
      {
        id: "sql-6-4",
        title: "Plus cher que la moyenne",
        text: ["Affiche le `nom` et le `prix` des produits plus chers que le prix moyen. Ne calcule pas la moyenne à la main : elle change dès qu’un prix change."],
        hints: ["`WHERE prix > AVG(prix)` est refusé : WHERE ne voit qu’une ligne à la fois.", "Mets une requête entre parenthèses : `(SELECT AVG(prix) FROM produits)`."],
        solution: "SELECT nom, prix FROM produits WHERE prix > (SELECT AVG(prix) FROM produits);",
        win: "La requête entre parenthèses se calcule d’abord, puis sa réponse sert dans l’autre.",
      },
      {
        id: "sql-6-5",
        title: "Mission finale : le grand bilan",
        text: [
          "Le rapport pour la mairie : pour chaque vendeur, même ceux qui n’ont rien vendu, affiche son `nom`, son nombre de ventes et son total gagné. Du plus grand total au plus petit.",
          "Un vendeur sans vente doit montrer 0 et 0, pas une case vide.",
        ],
        hints: ["Pars de `vendeurs` et utilise deux `LEFT JOIN` : `produits`, puis `ventes`.", "`COUNT(ventes.id)` compte seulement les vraies ventes, alors que `COUNT(*)` compterait aussi la ligne vide.", "`COALESCE(SUM(prix * quantite), 0)` remplace une case vide par 0."],
        solution: "SELECT vendeurs.nom, COUNT(ventes.id), COALESCE(SUM(prix * quantite), 0) AS total\nFROM vendeurs\nLEFT JOIN produits ON produits.vendeur_id = vendeurs.id\nLEFT JOIN ventes ON ventes.produit_id = produits.id\nGROUP BY vendeurs.id ORDER BY total DESC;",
        win: "Tu sais interroger, relier et résumer une vraie base. Les mêmes requêtes marchent dans SQLite, MySQL et PostgreSQL.",
      },
    ],
  },
];

export const SQL_MISSIONS: SqlMission[] = SQL_CHAPTERS.flatMap((c) => c.missions);
export const findSqlMission = (id: string) => SQL_MISSIONS.find((m) => m.id === id);
export const MAX_SQL = 4000;

// ---------- correction ----------

const same = (a: Value, b: Value) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-6 : a === b);
const cell = (v: Value) => (typeof v === "number" ? String(Math.round(v * 1e6) / 1e6) : JSON.stringify(v));
const bag = (rows: Row[]) => rows.map((r) => r.map(cell).join("|")).sort();
const sameBag = (a: Row[], b: Row[]) => a.length === b.length && bag(a).join("\n") === bag(b).join("\n");
const some = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

function compareResults(mine: Result, good: Result, names: boolean): string | null {
  const [a, b] = [mine.columns.length, good.columns.length];
  if (a !== b) return a > b ? `Il y a trop de colonnes : ${some(b, "attendue")}, et tu en affiches ${a}.` : `Il manque des colonnes : ${some(b, "attendue")}, et tu en affiches ${a}.`;
  if (!sameBag(mine.rows, good.rows)) {
    const sorted = (rows: Row[]) => rows.map((r) => [...r].sort((x, y) => cell(x).localeCompare(cell(y))));
    if (a > 1 && sameBag(sorted(mine.rows), sorted(good.rows))) return "Les bonnes informations sont là, mais les colonnes ne sont pas dans l’ordre demandé.";
    const d = mine.rows.length - good.rows.length;
    if (d) return d > 0 ? `Il y a ${some(d, "ligne")} en trop.` : `Il manque ${some(-d, "ligne")}.`;
    return "Le nombre de lignes est bon, mais certaines valeurs ne sont pas celles attendues.";
  }
  if (good.ordered && !mine.rows.every((r, i) => r.every((v, j) => same(v, good.rows[i][j])))) return "Les bonnes lignes sont là, mais pas dans l’ordre demandé.";
  if (names) {
    const i = good.columns.findIndex((c, k) => good.columns[k].toLowerCase() !== mine.columns[k].toLowerCase());
    if (i >= 0) return `Le calcul est bon. Il reste à nommer la colonne ${i + 1} « ${good.columns[i]} », avec AS.`;
  }
  return null;
}

const shape = (t: Table) => t.cols.map((c) => [c.name.toLowerCase(), c.type, !!c.pk, !!(c.notNull || c.pk)].join()).join("|");

function compareTables(mine: Db, good: Db): string | null {
  for (const [name, g] of Object.entries(good)) {
    const at = Object.keys(mine).find((t) => t.toLowerCase() === name.toLowerCase());
    if (!at) return `La table ${name} n’existe pas${name in MARKET ? " ou plus" : " encore"}.`;
    const m = mine[at];
    if (shape(m) !== shape(g)) return m.cols.length !== g.cols.length ? `La table ${name} doit avoir ${g.cols.length} colonnes.` : `Vérifie les colonnes de ${name} : leur nom, leur ordre, leur type, PRIMARY KEY et NOT NULL.`;
    if (sameBag(m.rows, g.rows)) continue;
    if (sameBag(m.rows, MARKET[name]?.rows ?? [])) return `La table ${name} n’a pas encore changé.`;
    const d = m.rows.length - g.rows.length;
    if (d) return d > 0 ? `Il y a ${some(d, "ligne")} en trop dans ${name}.` : `Il manque ${some(-d, "ligne")} dans ${name}.`;
    return `Dans ${name}, certaines valeurs ne sont pas celles attendues. As-tu changé seulement les bonnes lignes ?`;
  }
  return Object.keys(mine).length > Object.keys(good).length ? "Il y a une table en trop." : null;
}

export type Verdict = { ok: boolean; message: string; outcome: Outcome };

/** Exécute la requête de l'élève et dit si la mission est réussie. */
export function judgeSql(m: SqlMission, code: string): Verdict {
  const outcome = runSql(MARKET, code);
  if (outcome.error) return { ok: false, message: outcome.error.message, outcome };
  const no = (message: string) => ({ ok: false, message, outcome });
  if (!outcome.results.length && !outcome.notes.length) return no("Écris une requête, puis lance-la.");
  const good = runSql(MARKET, m.solution);
  if (good.notes.length) {
    const diff = compareTables(outcome.db, good.db);
    return diff ? no(diff) : { ok: true, message: m.win, outcome };
  }
  if (outcome.notes.length) return no("Cette mission demande seulement de lire : une requête SELECT suffit.");
  const diff = compareResults(outcome.results.at(-1)!, good.results[0], !!m.names);
  if (diff) return no(diff);
  const other = runSql(VARIANT, code);
  if (other.error || compareResults(other.results.at(-1)!, runSql(VARIANT, m.solution).results[0], !!m.names))
    return no("Ça marche avec ces données, mais pas si elles changent. Décris ce que tu cherches au lieu d’écrire la réponse toi-même.");
  return { ok: true, message: m.win, outcome };
}
