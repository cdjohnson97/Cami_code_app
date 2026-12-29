// Le glossaire complet : les premiers mots (GLOSSARY, curriculum.ts) et ceux des parties à missions, écrits ici. Chaque mot dit dans quel
// chapitre on l'apprend, son nom en anglais et ses voisins. tests/unit/glossary.test.ts vérifie les liens et exécute les exemples.
// Dans une définition ou un exemple de la vie courante, `code` entre accents graves.
import { GLOSSARY } from "./curriculum";

export type GlossaryLang = "pseudo" | "python" | "sql" | "html" | "sh";
export type GlossaryWord = {
  id: string;
  term: string;
  /** Le mot anglais, celui qu'on lit partout dans le métier. */
  en: string;
  part: string;
  chapter: string;
  /** HTML sûr (écrit ici ou dans curriculum.ts, jamais par quelqu'un d'autre). */
  def: string;
  example?: Partial<Record<GlossaryLang, string>>;
  see: string[];
};

/** Sans accents ni majuscules (« éléments » se trouve en tapant « elements »), même longueur. */
export const fold = (s: string) => [...s].map((ch) => ch.normalize("NFD").replace(/\p{Diacritic}/gu, "") || ch).join("").toLowerCase();

const html = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/`([^`]+)`/g, "<code>$1</code>");

/** Les premiers mots : [anglais, partie, chapitre, voisins]. */
const FIRST: Record<string, [en: string, part: string, chapter: string, see: string[]]> = {
  algorithme: ["algorithm", "algo", "a-variables", ["boucle", "condition", "complexite"]],
  variable: ["variable", "algo", "a-variables", ["chaine", "liste"]],
  condition: ["condition", "algo", "a-conditions", ["operateur-comparaison", "operateur-logique"]],
  boucle: ["loop", "algo", "a-boucles", ["iteration", "break-continue"]],
  fonction: ["function", "algo", "a-fonctions", ["parametre", "retour"]],
  parametre: ["parameter / argument", "algo", "a-fonctions", ["fonction", "args"]],
  retour: ["return", "algo", "a-fonctions", ["fonction"]],
  "operateur-comparaison": ["comparison operator", "algo", "a-conditions", ["condition", "operateur-logique"]],
  "operateur-logique": ["logical operator", "algo", "a-conditions", ["condition", "operateur-comparaison"]],
  iteration: ["iteration", "algo", "a-boucles", ["boucle"]],
  interpreteur: ["interpreter", "algo", "a-variables", ["erreur"]],
  complexite: ["complexity (big O)", "algo", "a-complexite", ["logarithme", "recherche-binaire", "tri"]],
  logarithme: ["logarithm", "algo", "a-complexite", ["complexite", "recherche-binaire"]],
  liste: ["list", "python", "p-listes", ["indice", "dictionnaire", "comprehension"]],
  indice: ["index", "python", "p-listes", ["liste", "chaine"]],
  chaine: ["string", "python", "p-chaines", ["indice", "variable"]],
  dictionnaire: ["dictionary", "python", "p-dictionnaires", ["liste"]],
  erreur: ["error / exception", "python", "p-erreurs", ["verifier-entree"]],
  "break-continue": ["break / continue", "avance", "pa-boucles", ["boucle"]],
  comprehension: ["list comprehension", "avance", "pa-comprehensions", ["liste", "boucle"]],
  recursivite: ["recursion", "avance", "pa-recursivite", ["fonction", "tri"]],
  "classe-objet": ["class / object", "avance", "pa-poo", ["fonction", "variable"]],
  args: ["*args", "avance", "pa-fonctions", ["parametre"]],
  "recherche-binaire": ["binary search", "avance", "pa-algos", ["logarithme", "tri"]],
  tri: ["sorting algorithm", "avance", "pa-algos", ["complexite", "recursivite"]],
  "intelligence-artificielle": ["artificial intelligence (AI)", "ia", "ia-intro", ["apprentissage-supervise", "neurone-artificiel"]],
  "apprentissage-supervise": ["supervised learning", "ia", "ia-classification", ["intelligence-artificielle", "regression", "donnee"]],
  "neurone-artificiel": ["artificial neuron (perceptron)", "ia", "ia-neurone", ["apprentissage-supervise"]],
  regression: ["linear regression", "ia", "ia-regression", ["nuage-de-points", "apprentissage-supervise"]],
};

type New = [id: string, term: string, en: string, chapter: string, def: string, see: string[], example?: Partial<Record<GlossaryLang, string>>];

const NEW: Record<string, New[]> = {
  jeux: [
    ["lutin", "Lutin", "sprite", "jeux-1", "Une image qui vit dans un jeu : le héros, une pièce, un ennemi. Chaque lutin a une position, une taille, et peut bouger. C’est comme une figurine posée sur un plateau.", ["coordonnees", "collision"], { python: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 150)\n\ndef boucle(jeu):\n    jeu.kya.x += 1` }],
    ["coordonnees", "Coordonnées (x, y)", "coordinates", "jeux-1", "Deux nombres qui disent où se trouve une image à l’écran. `x` part de la gauche. `y` part du haut : plus il est grand, plus on est bas. C’est comme donner la rangée et la place dans un stade.", ["lutin", "vitesse"]],
    ["images-par-seconde", "Images par seconde", "frames per second (FPS)", "jeux-2", "Le nombre de fois où l’écran est redessiné chaque seconde. Comme dans un dessin animé, l’œil voit un mouvement quand les images se suivent assez vite. Nos jeux en montrent 30.", ["boucle-de-jeu"]],
    ["boucle-de-jeu", "Boucle de jeu", "game loop", "jeux-2", "La fonction que l’ordinateur relance à chaque image, tant que le jeu dure. Elle lit les touches, déplace les lutins et vérifie les contacts.", ["boucle", "images-par-seconde"], { python: `def debut(jeu):\n    jeu.ballon = jeu.ajouter("ballon", 20, 150)\n\ndef boucle(jeu):\n    jeu.ballon.x += 3` }],
    ["vitesse", "Vitesse (vx, vy)", "velocity", "jeux-2", "De combien un lutin avance à chaque image. `vx` est la vitesse de côté, `vy` la vitesse de haut en bas. Changer son signe fait repartir le lutin dans l’autre sens : c’est un rebond.", ["coordonnees", "boucle-de-jeu"], { python: `def debut(jeu):\n    jeu.ballon = jeu.ajouter("ballon", 200, 150)\n    jeu.ballon.vx = 5\n\ndef boucle(jeu):\n    jeu.ballon.x += jeu.ballon.vx\n    if jeu.ballon.x > 380 or jeu.ballon.x < 20:\n        jeu.ballon.vx = -jeu.ballon.vx` }],
    ["touche-clavier", "Touche appuyée", "key press", "jeux-3", "Ce que le jeu regarde à chaque image pour obéir au joueur : la touche est-elle enfoncée, oui ou non ? La réponse est `True` ou `False`.", ["boucle-de-jeu", "condition"], { python: `def debut(jeu):\n    jeu.kya = jeu.ajouter("kya", 200, 260)\n\ndef boucle(jeu):\n    if jeu.appuie("droite"):\n        jeu.kya.x += 5` }],
    ["collision", "Collision", "collision", "jeux-4", "Le moment où deux lutins se touchent. Attraper une pièce, marquer un but ou perdre une vie : presque tout, dans un jeu, est une collision.", ["lutin", "score"]],
    ["score", "Score", "score", "jeux-4", "Un nombre qui compte les réussites du joueur. C’est une simple variable qu’on augmente au bon moment, et une seule fois par réussite.", ["variable", "collision"]],
    ["hasard", "Hasard", "random", "jeux-4", "Un nombre que l’ordinateur choisit sans qu’on puisse le deviner, comme un dé qu’on lance. Il évite que la partie soit toujours la même.", ["score"]],
    ["equilibrage", "Équilibrage", "game balancing", "jeux-5", "Le réglage d’un jeu pour qu’il ne soit ni trop facile, ni injuste. On change un nombre, on joue, on règle encore. Personne ne peut le faire sans jouer.", ["score", "hasard"]],
  ],
  sql: [
    ["base-de-donnees", "Base de données", "database", "sql-1", "Un endroit où des informations sont rangées dans des tables, pour être retrouvées très vite. Une boutique y garde ses produits, une école ses élèves.", ["table", "requete"]],
    ["table", "Table", "table", "sql-1", "Des informations du même genre, rangées en lignes et en colonnes, comme dans un cahier de comptes. Une base contient souvent plusieurs tables.", ["base-de-donnees", "ligne-colonne"]],
    ["ligne-colonne", "Ligne / colonne", "row / column", "sql-1", "Dans une table, une ligne décrit une chose (un produit), et une colonne donne une information sur chacune (son prix).", ["table"]],
    ["requete", "Requête (SELECT)", "query", "sql-1", "Une question posée à une base de données. On dit ce qu’on veut, pas comment le chercher : la base s’en occupe.", ["base-de-donnees", "filtre"], { sql: `SELECT nom, prix FROM produits;` }],
    ["filtre", "Filtre (WHERE)", "filter", "sql-2", "Une condition qui garde seulement certaines lignes. La base regarde les lignes une par une et répond oui ou non, comme un `SI`.", ["requete", "condition"], { sql: `SELECT nom FROM produits WHERE prix < 500;` }],
    ["fonction-de-calcul", "Fonction de calcul (COUNT, SUM, AVG)", "aggregate function", "sql-3", "Une fonction qui résume beaucoup de lignes en un seul nombre : combien il y en a, leur total, leur moyenne.", ["regrouper", "moyenne"], { sql: `SELECT COUNT(*), AVG(prix) FROM produits;` }],
    ["regrouper", "Regrouper (GROUP BY)", "group by", "sql-3", "Faire un calcul pour chaque groupe au lieu d’un seul pour tout. Par exemple, compter les produits de chaque catégorie, comme trier des fruits en tas avant de compter chaque tas.", ["fonction-de-calcul"], { sql: `SELECT categorie, COUNT(*) FROM produits GROUP BY categorie;` }],
    ["cle", "Clé (id)", "primary key / foreign key", "sql-4", "Un numéro unique qui désigne une ligne, comme un numéro de carte d’élève. Une autre table peut noter ce numéro pour parler de cette ligne sans tout recopier.", ["jointure", "table"]],
    ["jointure", "Jointure (JOIN)", "join", "sql-4", "Réunir deux tables le temps d’une requête, en suivant les clés. On obtient par exemple le nom du vendeur à côté de chaque produit.", ["cle", "requete"], { sql: `SELECT produits.nom, vendeurs.nom\nFROM produits\nJOIN vendeurs ON produits.vendeur_id = vendeurs.id;` }],
    ["modifier-donnees", "Ajouter, modifier, effacer (INSERT, UPDATE, DELETE)", "insert / update / delete", "sql-5", "Les trois commandes qui changent une base. Attention : sans `WHERE`, `UPDATE` et `DELETE` touchent toutes les lignes de la table.", ["filtre", "table"], { sql: `UPDATE produits SET prix = 300 WHERE nom = 'Mangue';` }],
  ],
  data: [
    ["donnee", "Donnée", "data", "data-1", "Une information notée pour s’en servir plus tard : un prix, une date, une quantité vendue. Seule, elle dit peu. Mille données bien rangées racontent une histoire.", ["base-de-donnees", "nettoyage"]],
    ["nettoyage", "Nettoyage des données", "data cleaning", "data-2", "Corriger ou retirer ce qui est faux avant de calculer : cases vides, lignes en double, nombres écrits comme du texte. C’est laver les légumes avant de cuisiner.", ["valeur-manquante", "doublon"]],
    ["valeur-manquante", "Valeur manquante", "missing value", "data-2", "Une case restée vide. En Python, elle vaut `None`. Ce n’est pas zéro : `None` veut dire « on ne sait pas ».", ["nettoyage"], { python: `prix = [200, None, 300]\nconnus = [p for p in prix if p != None]\nprint(len(connus))` }],
    ["doublon", "Doublon", "duplicate", "data-2", "La même information notée deux fois. Si on ne l’enlève pas, elle est comptée deux fois et le total est faux.", ["nettoyage", "liste"], { python: `commandes = [12, 15, 12]\nuniques = []\nfor c in commandes:\n    if c not in uniques:\n        uniques.append(c)\nprint(uniques)` }],
    ["moyenne", "Moyenne", "mean / average", "data-3", "Le total divisé par le nombre de valeurs : ce que chacun aurait si on partageait également. Une seule valeur énorme suffit à la tirer vers le haut.", ["mediane"], { python: `notes = [10, 12, 14]\nprint(sum(notes) / len(notes))` }],
    ["mediane", "Médiane", "median", "data-3", "La valeur du milieu quand on range tout du plus petit au plus grand. Une valeur énorme ne la change presque pas, contrairement à la moyenne.", ["moyenne", "tri"], { python: `ventes = sorted([300, 200, 9000])\nprint(ventes[len(ventes) // 2])` }],
    ["graphique", "Graphique", "chart / plot", "data-4", "Un dessin qui montre des nombres. Des barres pour comparer, une courbe pour suivre dans le temps. L’œil compare des longueurs bien plus vite qu’il ne lit des nombres.", ["axe", "nuage-de-points"]],
    ["nuage-de-points", "Nuage de points", "scatter plot", "data-4", "Un graphique où chaque point donne deux nombres à la fois, par exemple la pluie et les ventes d’un jour. Il aide à voir si les deux vont ensemble.", ["graphique", "regression"]],
    ["axe", "Axe", "axis", "data-5", "La ligne graduée au bord d’un graphique. Regarde toujours où il commence : s’il ne part pas de zéro, une petite différence peut paraître énorme.", ["graphique"]],
    ["proportion", "Proportion (pourcentage)", "proportion / percentage", "data-5", "Une part comparée à un tout. 30 acheteurs, est-ce beaucoup ? Sur 40 visiteurs, oui. Sur 3 000, non. Un pourcentage dit combien cela ferait sur 100.", ["moyenne", "graphique"], { python: `acheteurs = 30\nvisiteurs = 40\nprint(acheteurs / visiteurs * 100)` }],
  ],
  html: [
    ["html", "HTML", "HTML", "html-1", "Le langage qui dit ce que contient une page web : un titre, un paragraphe, une image. Ce n’est pas un langage de programmation : il décrit, il ne calcule pas.", ["balise", "css"], { html: `<h1>Chez Albertine</h1>\n<p>Fruits frais tous les jours.</p>` }],
    ["navigateur", "Navigateur", "browser", "html-1", "Le programme qui lit le HTML et affiche la page : Chrome, Firefox, Safari. Un même site peut s’afficher un peu différemment dans chacun.", ["html"]],
    ["balise", "Balise", "tag", "html-1", "Une étiquette autour d’un morceau de page, qui dit ce que c’est. On l’ouvre avec `<p>`, on la ferme avec `</p>`.", ["html", "attribut"], { html: `<p>Mangues : <strong>200 FCFA</strong></p>` }],
    ["attribut", "Attribut", "attribute", "html-2", "Une information ajoutée dans une balise ouvrante, entre guillemets : l’adresse d’un lien, le fichier d’une image.", ["balise", "lien"], { html: `<img src="mangue.png" alt="Des mangues">` }],
    ["lien", "Lien", "link", "html-2", "Un endroit de la page qu’on touche pour aller ailleurs : une autre page, un autre endroit de la même page, ou un numéro à appeler.", ["attribut", "adresse-web"], { html: `<h2 id="prix">Prix</h2>\n<a href="#prix">Voir les prix</a>` }],
    ["texte-alternatif", "Texte alternatif (alt)", "alt text", "html-2", "Une courte description d’une image. Elle s’affiche si l’image ne charge pas, et elle est lue à voix haute aux personnes aveugles.", ["attribut"]],
    ["css", "CSS", "CSS", "html-4", "Le langage qui donne son apparence à une page : couleurs, tailles, espaces. Le HTML, c’est la maison ; le CSS, c’est la peinture et les meubles.", ["html", "classe-css"], { html: `<style>\n  h1 { color: green; }\n</style>\n<h1>Chez Albertine</h1>` }],
    ["classe-css", "Classe CSS", "CSS class", "html-4", "Un nom qu’on donne à certains éléments pour les habiller ensemble. Rien à voir avec une classe en Python : ici, c’est comme donner le même maillot à toute une équipe.", ["css", "classe-objet"], { html: `<style>\n  .prix { font-weight: bold; }\n</style>\n<p class="prix">200 FCFA</p>` }],
    ["contraste", "Contraste", "contrast", "html-4", "La différence entre la couleur d’un texte et celle de son fond. Du gris clair sur du blanc est joli, mais illisible en plein soleil.", ["css"]],
    ["page-adaptable", "Page adaptable", "responsive design", "html-5", "Une page qui se range autrement selon la taille de l’écran, pour rester lisible sur un téléphone comme sur un ordinateur.", ["css", "navigateur"]],
  ],
  protection: [
    ["hameconnage", "Hameçonnage", "phishing", "protection-1", "Un message qui se fait passer pour quelqu’un d’autre (banque, opérateur, ami) pour que tu donnes toi-même ton code ou ton argent. Le bon réflexe : s’arrêter, et vérifier par un autre chemin.", ["domaine", "mot-de-passe"]],
    ["adresse-web", "Adresse web (URL)", "URL", "protection-2", "Ce qui s’écrit en haut du navigateur pour aller sur une page. Un faux site peut copier toute la page, mais pas l’adresse du vrai.", ["domaine", "lien"]],
    ["domaine", "Domaine", "domain name", "protection-2", "La partie de l’adresse qui dit chez qui tu es, entre `//` et le premier `/`. Elle se lit de droite à gauche.", ["adresse-web", "hameconnage"], { python: `adresse = "https://compte.banque.example/aide"\nprint(adresse.split("/")[2])` }],
    ["mot-de-passe", "Mot de passe", "password", "protection-3", "Un secret qui prouve que c’est bien toi. Le plus important est sa longueur : quatre ou cinq mots au hasard valent mieux qu’un mot court et compliqué. Un mot de passe différent pour chaque compte.", ["force-brute", "double-verification"]],
    ["force-brute", "Force brute", "brute force", "protection-3", "Essayer toutes les combinaisons, l’une après l’autre, jusqu’à trouver. Chaque lettre de plus dans un mot de passe multiplie le nombre d’essais.", ["mot-de-passe"], { python: `print(26 ** 4)\nprint(26 ** 8)` }],
    ["double-verification", "Double vérification", "two-factor authentication (2FA)", "protection-3", "Demander deux preuves au lieu d’une : ton mot de passe, puis un code reçu sur ton téléphone. Un voleur qui a le premier n’a pas le second. Ne donne jamais ce code à personne.", ["mot-de-passe", "hameconnage"]],
    ["chiffrement", "Chiffrement", "encryption", "protection-4", "Transformer un message pour que seule la personne qui a la clé puisse le lire. Tes messages et tes paiements sont chiffrés.", ["cle-de-chiffrement", "ssh"]],
    ["cle-de-chiffrement", "Clé de chiffrement", "encryption key", "protection-4", "Le secret qui permet de chiffrer ou de déchiffrer un message. Tout le monde peut connaître la méthode ; seule la clé doit rester cachée.", ["chiffrement"], { python: `alphabet = "abcdefghijklmnopqrstuvwxyz"\ncle = 3\nplace = alphabet.find("k")\nprint(alphabet[(place + cle) % 26])` }],
    ["donnee-personnelle", "Donnée personnelle", "personal data", "protection-5", "Tout ce qui permet de te reconnaître : ton nom, ta photo, ton numéro, ton école. La règle : ne donne, et ne garde, que ce qui est nécessaire.", ["donnee"]],
    ["verifier-entree", "Vérifier une entrée", "input validation", "protection-6", "Contrôler ce que quelqu’un tape avant de s’en servir : pas vide, pas trop long, pas négatif. On ne fait jamais confiance à ce qui vient de dehors.", ["condition", "erreur"], { python: `def commander(quantite):\n    if quantite < 1 or quantite > 100:\n        return "refusé"\n    return "accepté"\n\nprint(commander(-5))` }],
  ],
  linux: [
    ["linux", "Linux", "Linux", "linux-1", "Un système qui fait marcher un ordinateur, comme Windows, mais libre et gratuit. Presque tous les serveurs du monde l’utilisent.", ["terminal", "serveur"]],
    ["terminal", "Terminal", "terminal", "linux-1", "Une fenêtre où l’on parle à l’ordinateur en écrivant : une ligne, une réponse. Pas de souris, mais des gestes très rapides et faciles à répéter.", ["commande", "linux"]],
    ["commande", "Commande", "command", "linux-1", "Un ordre tapé dans le terminal. Le premier mot dit quoi faire, la suite dit sur quoi.", ["terminal", "tube"], { sh: `pwd            # où suis-je ?\nls             # qu'y a-t-il ici ?\ncat notes.txt  # lire un fichier` }],
    ["chemin", "Chemin", "path", "linux-1", "L’adresse d’un fichier dans l’ordinateur, de dossier en dossier, séparés par `/`. Tout part de la racine, `/`, comme les branches d’un arbre.", ["terminal", "commande"], { sh: `cd /home/kya/photos\ncd ..          # remonter d'un dossier` }],
    ["tube", "Tube ( | )", "pipe", "linux-3", "Le signe qui envoie le résultat d’une commande dans la suivante. Chaque commande fait une petite chose, et ensemble elles en font une grande, comme une chaîne d’équipiers.", ["commande"], { sh: `cat visites.txt | grep Brazzaville | wc -l` }],
    ["droits", "Droits d’un fichier", "file permissions", "linux-4", "Ce que chacun peut faire avec un fichier : le lire (`r`), l’écrire (`w`), l’exécuter (`x`). On les règle pour le propriétaire, son groupe et les autres.", ["administrateur"], { sh: `ls -l secret.txt\nchmod 600 secret.txt  # moi seul·e` }],
    ["administrateur", "Administrateur (sudo)", "root / superuser", "linux-4", "Le compte qui a tous les droits sur l’ordinateur. `sudo` prête ce pouvoir le temps d’une commande : on s’en sert seulement quand c’est nécessaire.", ["droits"], { sh: `sudo apt update` }],
    ["processus", "Processus", "process", "linux-5", "Un programme en train de tourner. Chacun a un numéro, le PID, qui sert à le retrouver ou à l’arrêter.", ["service"], { sh: `ps aux\nkill 1234` }],
    ["service", "Service", "service / daemon", "linux-5", "Un programme qui tourne tout le temps, sans personne devant l’écran : un site web, une base de données.", ["processus", "serveur"], { sh: `systemctl status nginx\nsudo systemctl restart nginx` }],
    ["ssh", "SSH", "SSH", "linux-6", "Une liaison chiffrée pour entrer dans un ordinateur éloigné. Tu tapes ici, ça s’exécute là-bas.", ["chiffrement", "serveur"], { sh: `ssh kya@serveur\nexit` }],
  ],
  docker: [
    ["serveur", "Serveur", "server", "docker-1", "Un ordinateur toujours allumé, qui répond à ceux qui l’appellent. Quand tu ouvres un site, un serveur t’envoie la page, comme un serveur de restaurant apporte ton plat.", ["port", "service"]],
    ["port", "Port", "port", "docker-1", "Un numéro qui dit à quel programme on parle sur un serveur. Le serveur est un immeuble, le port est le numéro de l’appartement.", ["serveur", "conteneur"], { sh: `curl http://serveur:8080` }],
    ["conteneur", "Conteneur", "container", "docker-2", "Une boîte fermée où un programme tourne avec tout ce qu’il lui faut. Elle marche pareil partout, comme un conteneur du port de Pointe-Noire passe du bateau au camion sans être ouvert.", ["image-docker", "port"], { sh: `docker run -d --name web -p 8080:80 nginx\ndocker ps` }],
    ["image-docker", "Image Docker", "Docker image", "docker-2", "Le modèle qui sert à créer des conteneurs. L’image est le moule, le conteneur est le gâteau : un seul moule donne autant de gâteaux qu’on veut.", ["conteneur", "dockerfile"]],
    ["volume", "Volume", "volume", "docker-2", "Un endroit rangé en dehors du conteneur, où il garde ce qui doit durer. Sans volume, jeter la boîte jette aussi ce qu’elle contient.", ["conteneur"], { sh: `docker run -d -v donnees:/data redis` }],
    ["dockerfile", "Dockerfile", "Dockerfile", "docker-3", "La recette d’une image, lue de haut en bas : de quoi on part, ce qu’on ajoute, ce qu’on lance à la fin.", ["image-docker"], { sh: `FROM python:3.13-slim\nWORKDIR /app\nCOPY . .\nRUN pip install flask\nCMD ["python", "app.py"]` }],
    ["docker-compose", "Docker Compose", "Docker Compose", "docker-4", "Un outil qui lance plusieurs conteneurs ensemble, décrits dans un seul fichier : le site, sa base de données, leur réseau.", ["conteneur", "reseau"], { sh: `docker compose up -d` }],
    ["reseau", "Réseau", "network", "docker-4", "Ce qui relie des ordinateurs, ou des conteneurs, pour qu’ils se parlent. Dans un même réseau Docker, les conteneurs s’appellent par leur nom.", ["port", "docker-compose"]],
    ["kubernetes", "Kubernetes", "Kubernetes", "docker-5", "Un chef d’orchestre pour des conteneurs répartis sur plusieurs serveurs. On lui dit « je veux trois copies, tout le temps », et il remplace celles qui tombent.", ["conteneur", "serveur"]],
    ["registre", "Registre d’images", "registry", "docker-6", "Un entrepôt en ligne où l’on dépose ses images, pour les reprendre depuis un autre ordinateur.", ["image-docker", "push-pull"]],
  ],
  git: [
    ["git", "Git", "Git", "git-1", "Un outil qui garde toutes les versions d’un projet, avec la date, l’auteur et la raison de chaque changement. Fini les fichiers « final-2-vraiment-final ».", ["commit", "depot"]],
    ["depot", "Dépôt", "repository (repo)", "git-1", "Un dossier suivi par Git : tes fichiers, et tout leur passé.", ["git", "commit"], { sh: `git init\ngit status` }],
    ["commit", "Commit", "commit", "git-1", "Une version enregistrée : une photo du projet à un moment, avec un message qui dit ce qui a changé.", ["zone-de-preparation", "historique"], { sh: `git add menu.txt\ngit commit -m "Ajoute les prix"` }],
    ["zone-de-preparation", "Zone de préparation", "staging area", "git-1", "L’endroit où l’on pose les changements à mettre dans le prochain commit, comme les affaires sur le lit avant de fermer la valise.", ["commit"], { sh: `git add menu.txt\ngit restore --staged menu.txt  # le retirer` }],
    ["historique", "Historique", "history / log", "git-2", "La liste des commits, du plus récent au plus ancien. On peut y revenir, et retrouver presque tout ce qui a été enregistré.", ["commit"], { sh: `git log --oneline` }],
    ["branche", "Branche", "branch", "git-3", "Une ligne de travail à part, pour essayer une idée sans toucher à la version qui marche. La branche principale s’appelle `main`.", ["fusion"], { sh: `git switch -c nouvelle-page` }],
    ["fusion", "Fusion", "merge", "git-4", "Ramener le travail d’une branche dans une autre. On se place d’abord sur la branche qui doit recevoir.", ["branche", "conflit"], { sh: `git switch main\ngit merge nouvelle-page` }],
    ["conflit", "Conflit", "merge conflict", "git-4", "Ce qui arrive quand deux branches ont changé la même ligne : Git ne devine pas laquelle garder. Ce n’est pas une panne, il te demande de choisir.", ["fusion"]],
    ["push-pull", "Envoyer / ramener (push / pull)", "push / pull", "git-5", "`git push` envoie tes commits vers la copie en ligne. `git pull` ramène ceux des autres. Rien ne part tout seul.", ["depot", "pull-request"], { sh: `git push\ngit pull` }],
    ["pull-request", "Pull request", "pull request (PR)", "git-6", "Une demande faite à l’équipe : « j’ai fini, voulez-vous relire et ajouter mon travail ? » On en discute, puis la branche est fusionnée.", ["branche", "fusion"]],
  ],
};

export const WORDS: GlossaryWord[] = [
  ...GLOSSARY.map((g) => {
    const [en, part, chapter, see] = FIRST[g.id];
    return { id: g.id, term: g.term, en, part, chapter, see, def: g.def, example: g.example as GlossaryWord["example"] };
  }),
  ...Object.entries(NEW).flatMap(([part, list]) => list.map(([id, term, en, chapter, def, see, example]) => ({ id, term, en, part, chapter, def: html(def), see, example }))),
];

const plain = (h: string) => h.replace(/<[^>]+>/g, "");
/** Ce mot répond-il à la recherche ? 0 non, 1 dans la définition, 2 dans son nom (français ou anglais), 3 son nom commence ainsi. */
export function rank(g: GlossaryWord, q: string): 0 | 1 | 2 | 3 {
  const names = [fold(g.term), fold(g.en)];
  if (names.some((n) => n.startsWith(q))) return 3;
  if (names.some((n) => n.includes(q))) return 2;
  return fold(plain(g.def)).includes(q) ? 1 : 0;
}
/** Le glossaire a-t-il déjà ce mot (et pas seulement un mot qui le contient) ? */
export const hasWord = (q: string) => WORDS.some((g) => [g.term, g.en].some((n) => fold(n).split(/[^\p{L}\d*+#-]+/u).includes(fold(q)) || fold(n) === fold(q)));
