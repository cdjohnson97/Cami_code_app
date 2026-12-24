// Le parcours Linux (/linux) : 7 chapitres, du premier « pwd » à un serveur préparé, sauvegardé et réparé, dans l'ordinateur simulé
// de sim.ts. Comme pour Git, une mission regarde l'état atteint, pas les mots exacts : plusieurs chemins sont bons.
// `solution` est une façon de la réussir. tests/unit/linux.test.ts : rien n'est réussi au départ, chaque solution réussit.
import { addPackage, at, boot, COMMAND_NAMES, file, folder, here, listing, machine, NGINX, replay, run, seat, textAt, usedDisk, web, writeLine, type LinuxState, type Machine, type Node } from "./sim";

export type Ctx = { s: LinuxState; lines: string[]; /** Tous les états traversés, départ compris. */ trail: LinuxState[] };
export type Goal = { label: string; done: (c: Ctx) => boolean };
export type LinuxMission = { id: string; title: string; text: string[]; start: () => LinuxState; goals: Goal[]; hints: string[]; solution: string[]; win: string };
export type LinuxChapter = { id: string; emoji: string; title: string; intro: string[]; real: string; commands: [cmd: string, what: string][]; missions: LinuxMission[] };

const H = "/home/kya";
/** Une commande tapée, et réussie. */
const typed = (re: RegExp, where?: string) => (c: Ctx) => c.lines.some((l, i) => re.test(l.trim().replace(/\s+/g, " ")) && c.trail[i + 1].code === 0 && (!where || seat(c.trail[i]).machine === where));
const went = (dir: string) => ({ trail }: Ctx) => trail.some((t) => seat(t).cwd === dir);
const list = (t: string | null) => (t ?? "").split("\n").map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean);
const same = (t: string | null, want: string[]) => JSON.stringify(list(t)) === JSON.stringify(want);
const mode = (s: LinuxState, p: string, m = "pc") => at(s, p, m)?.m ?? -1;

const pc = (files: Record<string, Node> = {}, more: Partial<Machine> = {}) => boot({ pc: machine("portable", ["kya"], Object.fromEntries(Object.entries(files).map(([k, v]) => [k[0] === "/" ? k : `${H}/${k}`, v])), more) });
/** Le portable et un serveur loué, au bout du réseau. `on` : la mission commence déjà connectée au serveur. */
function pair(prepare: (m: Machine) => void = () => {}, on = false, files: Record<string, Node> = {}): LinuxState {
  const server = machine("serveur", ["kya"], {}, { listed: true });
  prepare(server);
  const s = boot({ pc: machine("portable", ["kya"], files), serveur: server });
  return on ? replay(s, ["ssh kya@serveur"]) : s;
}
const server = (s: LinuxState) => s.machines.serveur;
const JOURNAL = ["08:01 INFO ouverture de la boutique", "08:14 INFO commande 101 payée", "08:20 ERREUR paiement refusé pour la commande 102", "08:33 INFO commande 103 payée", "08:47 ERREUR stock vide : ananas", "09:02 INFO commande 104 payée", "09:05 ERREUR paiement refusé pour la commande 105", "09:30 INFO livraison partie"];
const VISITES = ["Bacongo", "Poto-Poto", "Moungali", "Poto-Poto", "Talangaï", "Poto-Poto", "Moungali", "Bacongo", "Poto-Poto", "Moungali", "Ouenzé"];
const PAGE = "<h1>Chez Maman Albertine</h1>";
const SAUVEGARDE = "tar -czf /home/kya/sauvegardes/site-$(date +%F).tar.gz /var/www/html";

export const LINUX_CHAPTERS: LinuxChapter[] = [
  {
    id: "linux-1",
    emoji: "🧭",
    title: "Se déplacer",
    intro: [
      "Presque tous les serveurs du monde tournent avec Linux : ceux des banques, des jeux en ligne, et celui de KyaCode. Ils n’ont ni souris ni bureau. On leur parle avec un terminal : une ligne, une réponse.",
      "Les fichiers sont rangés dans des dossiers, eux-mêmes rangés dans d’autres dossiers. Tout part d’un seul endroit, la racine, qui s’écrit `/`. Ton dossier personnel est `/home/kya`, et son raccourci est `~`.",
      "Le début de la ligne te dit toujours où tu es : `kya@portable:~$` veut dire « Kya, sur l’ordinateur portable, dans son dossier personnel ».",
    ],
    real: "Pense à une adresse : pays, ville, quartier, maison. `/home/kya/cours` se lit pareil : la racine, puis home, puis kya, puis cours.",
    commands: [
      ["pwd", "où suis-je ?"],
      ["ls", "qu’y a-t-il ici ? (ls -a : même ce qui est caché)"],
      ["cd dossier", "entrer dans un dossier"],
      ["cd ..", "remonter d’un étage (cd tout seul : rentrer chez soi)"],
      ["cat fichier", "lire un fichier"],
    ],
    missions: [
      {
        id: "linux-1-1",
        title: "Où suis-je ?",
        text: ["Voici l’ordinateur de Kya. Pas de bureau, pas d’icônes : juste une ligne qui attend.", "Demande d’abord où tu es, puis ce qu’il y a ici."],
        start: () => pc({ cours: folder(), "cours/python.txt": file("print, variables, boucles"), musique: folder(), "bienvenue.txt": file("Mbote ! Bienvenue dans mon ordinateur.") }),
        goals: [
          { label: "Tu as demandé dans quel dossier tu es", done: typed(/^pwd$/) },
          { label: "Tu as regardé ce qu’il contient", done: typed(/^ls\b/) },
        ],
        hints: ["`pwd` vient de « print working directory » : affiche le dossier où l’on travaille.", "Pour la liste, deux lettres suffisent : `ls`."],
        solution: ["pwd", "ls"],
        win: "Ce sont les deux premiers réflexes de tout le monde, même des experts : où suis-je, et qu’y a-t-il ici ?",
      },
      {
        id: "linux-1-2",
        title: "Entrer et sortir",
        text: ["Entre dans le dossier `cours`, puis dans `marche`, et lis le fichier `prix.txt`.", "Ensuite, reviens dans ton dossier personnel."],
        start: () => pc({ "cours/marche/prix.txt": file("Mangues : 200 FCFA\nAnanas : 700 FCFA"), "cours/python.txt": file("print, variables, boucles") }),
        goals: [
          { label: "Tu es entré·e dans cours/marche", done: went(`${H}/cours/marche`) },
          { label: "Tu as lu prix.txt", done: typed(/^(cat|less|head|tail|nano)\b.*prix\.txt/) },
          { label: "Tu es de retour chez toi", done: (c) => went(`${H}/cours/marche`)(c) && seat(c.s).cwd === H },
        ],
        hints: ["`cd cours` entre dans le dossier. Tu peux aussi tout écrire d’un coup : `cd cours/marche`.", "`cat prix.txt` affiche le fichier.", "`cd` tout seul te ramène chez toi, où que tu sois."],
        solution: ["cd cours/marche", "cat prix.txt", "cd"],
        win: "Commence un nom puis appuie sur Tab : le terminal le termine pour toi. Tout le monde s’en sert, sans arrêt.",
      },
      {
        id: "linux-1-3",
        title: "Le chemin complet",
        text: ["Un chemin qui commence par `/` part de la racine : il marche de n’importe où.", "Va directement dans `/var/log`, là où les programmes écrivent leur journal. Puis, sans bouger de là, lis `/etc/hostname`, qui contient le nom de l’ordinateur."],
        start: () => pc({ "/var/log/demarrage.log": file("Démarrage réussi", "root") }),
        goals: [
          { label: "Tu es dans /var/log", done: ({ s }) => seat(s).cwd === "/var/log" },
          { label: "Tu as lu /etc/hostname depuis /var/log", done: ({ lines, trail }) => lines.some((l, i) => /^(cat|less|head|tail)\s+\/etc\/hostname/.test(l) && seat(trail[i]).cwd === "/var/log") },
        ],
        hints: ["`cd /var/log`, avec le `/` au début.", "Pas besoin de bouger pour lire : `cat /etc/hostname`."],
        solution: ["cd /var/log", "cat /etc/hostname"],
        win: "`/etc` pour les réglages, `/var/log` pour les journaux, `/home` pour les personnes : tu retrouveras ces trois endroits sur tous les serveurs.",
      },
      {
        id: "linux-1-4",
        title: "Ce qui est caché",
        text: ["Un fichier dont le nom commence par un point est caché. Kya en a laissé un chez elle, avec un message.", "Trouve-le, lis-le, et va là où il te dit d’aller."],
        start: () => pc({ "notes.txt": file("Rien d’intéressant ici."), ".message": file("Bien vu ! Le trésor est dans /srv/tresor"), "/srv/tresor/mangue.txt": file("Une mangue bien mûre. Elle est pour toi.") }),
        goals: [
          { label: "Tu as vu les fichiers cachés", done: typed(/^ls -\w*[aA]/) },
          { label: "Tu as lu le message", done: typed(/^(cat|less|head|tail|nano)\b.*\.message/) },
          { label: "Tu es dans le dossier du trésor", done: ({ s }) => seat(s).cwd === "/srv/tresor" },
        ],
        hints: ["`ls -a` montre tout, même ce qui est caché.", "Le point fait partie du nom : `cat .message`."],
        solution: ["ls -a", "cat .message", "cd /srv/tresor", "cat mangue.txt"],
        win: "Caché ne veut pas dire secret : c’est seulement rangé pour ne pas gêner. Beaucoup de réglages vivent dans ces fichiers.",
      },
    ],
  },
  {
    id: "linux-2",
    emoji: "🗂️",
    title: "Ranger ses fichiers",
    intro: [
      "Créer, copier, renommer, supprimer : chaque geste a sa commande, en deux ou trois lettres. `cp` copie, `mv` déplace (et renomme, car renommer c’est déplacer sous un autre nom), `rm` supprime.",
      "Attention : dans un terminal, il n’y a pas de corbeille. Ce que `rm` supprime est perdu. On regarde toujours avec `ls` avant de supprimer.",
      "Pour écrire dans un fichier, `echo` suffit pour une ligne : `>` remplace tout le contenu, `>>` ajoute à la fin. Pour un vrai texte, on ouvre l’éditeur avec `nano`.",
    ],
    real: "`>` c’est effacer le tableau avant d’écrire. `>>` c’est écrire sous ce qui est déjà là. Une seule flèche de différence, et toute la leçon peut disparaître.",
    commands: [
      ["mkdir dossier", "créer un dossier (mkdir -p a/b : les deux d’un coup)"],
      ["cp source copie", "copier (cp -r pour un dossier)"],
      ["mv ancien nouveau", "déplacer ou renommer"],
      ["rm fichier", "supprimer, sans retour possible"],
      ['echo "texte" >> fichier', "ajouter une ligne à la fin"],
      ["nano fichier", "ouvrir l’éditeur"],
    ],
    missions: [
      {
        id: "linux-2-1",
        title: "Un nouveau projet",
        text: ["Prépare la place pour un site web. Il faut un dossier `site`, avec dedans un dossier `images` et un fichier vide `index.html`."],
        start: () => pc({ "bienvenue.txt": file("Mbote !") }),
        goals: [
          { label: "Le dossier site/images existe", done: ({ s }) => !!at(s, `${H}/site/images`)?.d },
          { label: "Le fichier site/index.html existe", done: ({ s }) => textAt(s, `${H}/site/index.html`) !== null },
        ],
        hints: ["`mkdir -p site/images` crée les deux dossiers d’un coup.", "`touch` crée un fichier vide : `touch site/index.html`."],
        solution: ["mkdir -p site/images", "touch site/index.html"],
        win: "Deux lignes, et ton projet a une forme. À la souris, tu serais encore dans le menu « Nouveau dossier ».",
      },
      {
        id: "linux-2-2",
        title: "Copier, puis renommer",
        text: ["Avant de modifier un fichier important, on en garde une copie. Copie `menu.txt` sous le nom `menu-ancien.txt`.", "Ensuite, renomme `brouilon.txt`, qui a une faute, en `brouillon.txt`."],
        start: () => pc({ "menu.txt": file("Poisson braisé\nSaka-saka"), "brouilon.txt": file("À corriger") }),
        goals: [
          { label: "menu-ancien.txt est une copie de menu.txt", done: ({ s }) => textAt(s, `${H}/menu.txt`) !== null && textAt(s, `${H}/menu-ancien.txt`) === textAt(s, `${H}/menu.txt`) },
          { label: "brouilon.txt s’appelle maintenant brouillon.txt", done: ({ s }) => textAt(s, `${H}/brouillon.txt`) === "À corriger" && !at(s, `${H}/brouilon.txt`) },
        ],
        hints: ["D’abord la source, ensuite la destination : `cp menu.txt menu-ancien.txt`.", "Renommer, c’est déplacer : `mv brouilon.txt brouillon.txt`."],
        solution: ["cp menu.txt menu-ancien.txt", "mv brouilon.txt brouillon.txt"],
        win: "Copier avant de toucher : sur un vrai serveur, ce réflexe sauve des nuits de sommeil.",
      },
      {
        id: "linux-2-3",
        title: "Écrire sans tout effacer",
        text: ["`courses.txt` contient déjà deux lignes. Ajoute `safou` à la fin, sans perdre le reste.", "Puis crée `prenom.txt` avec ton prénom dedans."],
        start: () => pc({ "courses.txt": file("manioc\npoisson") }),
        goals: [
          { label: "courses.txt contient manioc, poisson, puis safou", done: ({ s }) => same(textAt(s, `${H}/courses.txt`), ["manioc", "poisson", "safou"]) },
          { label: "prenom.txt n’est pas vide", done: ({ s }) => !!textAt(s, `${H}/prenom.txt`)?.trim() },
        ],
        hints: ["Avec deux flèches, on ajoute : `echo \"safou\" >> courses.txt`.", "Si tu as tout effacé avec une seule flèche, recommence la mission : c’est la meilleure façon de s’en souvenir.", "Un fichier neuf : `echo \"Kya\" > prenom.txt`."],
        solution: ['echo "safou" >> courses.txt', 'echo "Kya" > prenom.txt', "cat courses.txt"],
        win: "Une flèche remplace, deux flèches ajoutent. Des administrateurs ont déjà effacé des réglages entiers pour une flèche oubliée.",
      },
      {
        id: "linux-2-4",
        title: "Supprimer sans regret",
        text: ["Le dossier `telechargements` est plein. Supprime les fichiers qui finissent par `.tmp` et le dossier `vieux`.", "Garde absolument `diplome.pdf` ! Regarde avant de supprimer."],
        start: () => pc({ "telechargements/a1.tmp": file("x"), "telechargements/b2.tmp": file("x"), "telechargements/c3.tmp": file("x"), "telechargements/diplome.pdf": file("Diplôme de Kya"), "telechargements/vieux/jeu.txt": file("x") }),
        goals: [
          { label: "Plus aucun fichier .tmp", done: ({ s }) => !Object.keys(s.machines.pc.fs).some((p) => p.startsWith(`${H}/telechargements/`) && p.endsWith(".tmp")) },
          { label: "Le dossier vieux a disparu", done: ({ s }) => !at(s, `${H}/telechargements/vieux`) },
          { label: "diplome.pdf est toujours là", done: ({ s, lines }) => lines.length > 0 && !!at(s, `${H}/telechargements/diplome.pdf`) },
        ],
        hints: ["L’étoile veut dire « n’importe quoi » : essaie d’abord `ls telechargements/*.tmp`.", "Si la liste est la bonne, remplace `ls` par `rm`.", "Pour un dossier entier : `rm -r telechargements/vieux`."],
        solution: ["ls telechargements/*.tmp", "rm telechargements/*.tmp", "rm -r telechargements/vieux", "ls telechargements"],
        win: "D’abord `ls` avec l’étoile, ensuite `rm` avec la même étoile. Et si une intelligence artificielle te propose `rm -rf` quelque chose, lis deux fois le chemin avant d’appuyer sur Entrée.",
      },
      {
        id: "linux-2-5",
        title: "Le grand rangement",
        text: ["Tout est mélangé. Range les photos (`.jpg`) dans un dossier `photos`, et les textes (`.txt`) dans un dossier `textes`."],
        start: () => pc({ "fleuve.jpg": file("image"), "marche.jpg": file("image"), "famille.jpg": file("image"), "poeme.txt": file("Le fleuve"), "liste.txt": file("riz") }),
        goals: [
          { label: "Les trois photos sont dans photos", done: ({ s }) => ["fleuve", "marche", "famille"].every((x) => at(s, `${H}/photos/${x}.jpg`) && !at(s, `${H}/${x}.jpg`)) },
          { label: "Les deux textes sont dans textes", done: ({ s }) => ["poeme", "liste"].every((x) => at(s, `${H}/textes/${x}.txt`) && !at(s, `${H}/${x}.txt`)) },
        ],
        hints: ["Crée d’abord les deux dossiers : `mkdir photos textes`.", "Une seule commande déplace tout : `mv *.jpg photos`."],
        solution: ["mkdir photos textes", "mv *.jpg photos", "mv *.txt textes", "ls photos textes"],
        win: "Trois photos ou trois mille : la commande est la même. C’est là que le terminal devient plus rapide que la souris.",
      },
    ],
  },
  {
    id: "linux-3",
    emoji: "🔎",
    title: "Chercher et relier",
    intro: [
      "Un serveur écrit des milliers de lignes par jour. Personne ne les lit toutes : on cherche. `grep` trouve des lignes dans un fichier, `find` trouve des fichiers dans des dossiers.",
      "La grande idée de Linux est le tube, `|` : il envoie le résultat d’une commande dans la suivante. Chacune fait une seule petite chose, et ensemble elles répondent à de vraies questions.",
      "Par exemple, `sort | uniq -c | sort -nr` veut dire : trie, compte les lignes identiques, puis mets les plus nombreuses en haut.",
    ],
    real: "Au marché, l’un pêche, l’autre écaille, le troisième grille. Le poisson passe de main en main. Le tube fait passer du texte de la même façon.",
    commands: [
      ["grep mot fichier", "les lignes qui contiennent ce mot (-i : majuscules ignorées)"],
      ["find ~ -name \"*.txt\"", "chercher des fichiers par leur nom"],
      ["tail -n 3 fichier", "les trois dernières lignes (head : les premières)"],
      ["wc -l", "compter les lignes"],
      ["sort | uniq -c", "compter les lignes identiques"],
      ["commande > fichier", "garder le résultat dans un fichier"],
    ],
    missions: [
      {
        id: "linux-3-1",
        title: "La fin du journal",
        text: ["Dans un journal, le plus récent est en bas. Range les deux dernières lignes de `journal.log` dans un fichier `recent.txt`."],
        start: () => pc({ "journal.log": file(JOURNAL.join("\n")) }),
        goals: [{ label: "recent.txt contient les deux dernières lignes", done: ({ s }) => same(textAt(s, `${H}/recent.txt`), JOURNAL.slice(-2)) }],
        hints: ["`tail -n 2 journal.log` affiche les deux dernières lignes.", "Ajoute `> recent.txt` à la fin pour garder le résultat."],
        solution: ["tail -n 2 journal.log", "tail -n 2 journal.log > recent.txt"],
        win: "Quand un site tombe en panne, c’est la toute première chose à faire : regarder la fin du journal.",
      },
      {
        id: "linux-3-2",
        title: "Trouver les erreurs",
        text: ["Garde seulement les lignes de `journal.log` qui contiennent `ERREUR`, dans un fichier `erreurs.txt`.", "Range ensuite leur nombre, tout seul, dans `nombre.txt`."],
        start: () => pc({ "journal.log": file(JOURNAL.join("\n")) }),
        goals: [
          { label: "erreurs.txt contient les trois erreurs", done: ({ s }) => same(textAt(s, `${H}/erreurs.txt`), JOURNAL.filter((l) => l.includes("ERREUR"))) },
          { label: "nombre.txt contient leur nombre", done: ({ s }) => same(textAt(s, `${H}/nombre.txt`), ["3"]) },
        ],
        hints: ["`grep ERREUR journal.log` montre les lignes. Garde-les avec `>`.", "Pour compter : `grep -c ERREUR journal.log`, ou `grep ERREUR journal.log | wc -l`."],
        solution: ["grep ERREUR journal.log > erreurs.txt", "grep ERREUR journal.log | wc -l > nombre.txt"],
        win: "Deux problèmes de paiement et un stock vide : en une ligne, tu sais déjà où chercher.",
      },
      {
        id: "linux-3-3",
        title: "Le fichier perdu",
        text: ["Kya a rangé une facture quelque part dans son dossier personnel, mais où ? Son nom commence par `facture`.", "Retrouve-la, puis déplace-la dans `important`."],
        start: () => pc({ "cours/2025/notes.txt": file("x"), "musique/rumba/vieux/facture-aout.txt": file("Électricité : 12 500 FCFA"), "cours/exercices/a.txt": file("x"), important: folder() }),
        goals: [
          { label: "Tu l’as cherchée avec find", done: typed(/^find\b/) },
          { label: "La facture est dans important", done: ({ s }) => !!at(s, `${H}/important/facture-aout.txt`) && !at(s, `${H}/musique/rumba/vieux/facture-aout.txt`) },
        ],
        hints: ["`find ~ -name \"facture*\"` cherche partout chez toi. Les guillemets protègent l’étoile.", "Recopie ensuite le chemin trouvé après `mv`."],
        solution: ['find ~ -name "facture*"', "mv musique/rumba/vieux/facture-aout.txt important"],
        win: "Rangée avec la rumba, bien sûr. `find` regarde dans chaque dossier à ta place.",
      },
      {
        id: "linux-3-4",
        title: "Le quartier le plus actif",
        text: ["`visites.txt` contient un quartier par visite. Lequel vient le plus souvent ?", "Avec des tubes, crée `top.txt` : les **deux** quartiers les plus fréquents, avec leur nombre, le plus fréquent en premier.".replaceAll("**", "")],
        start: () => pc({ "visites.txt": file(VISITES.join("\n")) }),
        goals: [{ label: "top.txt donne les deux premiers quartiers, avec leur nombre", done: ({ s }) => same(textAt(s, `${H}/top.txt`), ["4 Poto-Poto", "3 Moungali"]) }],
        hints: ["Avance un tube à la fois, en regardant le résultat. D’abord `sort visites.txt`.", "Ensuite `sort visites.txt | uniq -c` : le nombre apparaît devant.", "Puis `| sort -nr` pour trier par nombre, `| head -n 2` pour garder deux lignes, et `> top.txt`."],
        solution: ["sort visites.txt | uniq -c", "sort visites.txt | uniq -c | sort -nr | head -n 2 > top.txt", "cat top.txt"],
        win: "Quatre petites commandes, et une vraie réponse. Cette ligne marche aussi sur un journal d’un million de visites.",
      },
      {
        id: "linux-3-5",
        title: "L’ancien numéro",
        text: ["La boutique a changé de numéro. L’ancien, `06 000 00 00`, traîne encore dans certains fichiers du dossier `site`.", "Écris dans `a-corriger.txt` la liste des fichiers qui le contiennent."],
        start: () => pc({ "site/index.html": file("<p>Appelez le 06 000 00 00</p>"), "site/prix.html": file("<p>Mangues : 200 FCFA</p>"), "site/pages/contact.html": file("<a>06 000 00 00</a>"), "site/pages/histoire.html": file("<p>Depuis vingt ans</p>") }),
        goals: [{ label: "a-corriger.txt donne les deux bons fichiers", done: ({ s }) => { const l = list(textAt(s, `${H}/a-corriger.txt`)); return l.length === 2 && l.some((x) => x.endsWith("site/index.html")) && l.some((x) => x.endsWith("site/pages/contact.html")); } }],
        hints: ["`grep -r \"06 000\" site` cherche dans tous les fichiers d’un dossier.", "Avec `-l`, grep ne donne que les noms des fichiers : `grep -rl`."],
        solution: ['grep -r "06 000 00 00" site', 'grep -rl "06 000 00 00" site > a-corriger.txt'],
        win: "Chercher un texte dans tout un projet : les développeurs font ça plusieurs fois par heure.",
      },
    ],
  },
  {
    id: "linux-4",
    emoji: "🔐",
    title: "Utilisateurs et droits",
    intro: [
      "Sur un serveur, plusieurs personnes et plusieurs programmes vivent ensemble. Chaque fichier a un propriétaire, un groupe, et des droits : lire (`r`), écrire (`w`), exécuter (`x`).",
      "`ls -l` les montre : `-rw-r-----` se lit par groupes de trois. Le propriétaire peut lire et écrire, le groupe peut lire, les autres n’ont rien. En chiffres, `r` vaut 4, `w` vaut 2, `x` vaut 1 : cela fait `640`.",
      "Une personne peut tout faire : `root`. On ne travaille pas avec ce compte. On met `sudo` devant une commande, seulement quand il le faut, après l’avoir relue.",
    ],
    real: "Dans un immeuble, chacun a la clé de chez soi. Le gardien a le passe de toutes les portes : `sudo`, c’est emprunter ce passe pour un seul geste, puis le rendre.",
    commands: [
      ["ls -l", "voir les droits et le propriétaire"],
      ["chmod 600 fichier", "moi seul peux lire et écrire"],
      ["chmod +x script.sh", "permettre de lancer ce fichier"],
      ["sudo commande", "le faire en tant qu’administrateur"],
      ["sudo chown kya fichier", "changer le propriétaire"],
      ["sudo adduser nom", "créer un compte"],
    ],
    missions: [
      {
        id: "linux-4-1",
        title: "Le journal intime",
        text: ["Tout le monde peut lire `journal-intime.txt` ! Regarde ses droits, puis fais en sorte que toi seul·e puisses le lire et l’écrire."],
        start: () => pc({ "journal-intime.txt": file("Cher journal…") }),
        goals: [
          { label: "Tu as regardé les droits", done: typed(/^ls -\w*l/) },
          { label: "Seul le propriétaire peut lire et écrire", done: ({ s }) => mode(s, `${H}/journal-intime.txt`) === 0o600 },
        ],
        hints: ["Lire et écrire : 4 + 2 = 6 pour toi. Rien pour le groupe, rien pour les autres.", "Cela donne `chmod 600 journal-intime.txt`."],
        solution: ["ls -l", "chmod 600 journal-intime.txt", "ls -l"],
        win: "`600` pour un secret, `644` pour un fichier public, `755` pour un programme : retiens ces trois-là, ils couvrent presque tout.",
      },
      {
        id: "linux-4-2",
        title: "Lancer un script",
        text: ["`bonjour.sh` contient des commandes à lancer d’un coup : c’est un script. Essaie `./bonjour.sh`… refusé.", "Donne-toi le droit de l’exécuter, puis lance-le."],
        start: () => pc({ "bonjour.sh": file('#!/bin/bash\necho "Mbote $USER !"\ndate\nls') }),
        goals: [
          { label: "bonjour.sh est exécutable", done: ({ s }) => (mode(s, `${H}/bonjour.sh`) & 0o100) !== 0 && mode(s, `${H}/bonjour.sh`) > 0 },
          { label: "Tu l’as lancé", done: typed(/^(\.\/|~\/|\/home\/kya\/)bonjour\.sh/) },
        ],
        hints: ["`x` veut dire exécuter : `chmod +x bonjour.sh`.", "Le `./` veut dire « ici » : `./bonjour.sh`."],
        solution: ["cat bonjour.sh", "chmod +x bonjour.sh", "./bonjour.sh"],
        win: "Tu as d’abord lu le script, j’espère ! Lancer un fichier qu’on n’a pas lu, c’est obéir les yeux fermés.",
      },
      {
        id: "linux-4-3",
        title: "Emprunter le passe",
        text: ["Tu veux créer le dossier `/srv/boutique`, mais `/srv` appartient à `root`.", "Crée-le avec les pouvoirs de l’administrateur, puis donne-le à `kya`, pour pouvoir y travailler ensuite sans `sudo`. Vérifie en y créant `index.html`."],
        start: () => pc(),
        goals: [
          { label: "/srv/boutique existe et appartient à kya", done: ({ s }) => at(s, "/srv/boutique")?.u === "kya" },
          { label: "index.html y a été créé sans sudo", done: ({ s }) => at(s, "/srv/boutique/index.html")?.u === "kya" },
        ],
        hints: ["`sudo mkdir /srv/boutique`. Le dossier appartient alors à root.", "`sudo chown kya:kya /srv/boutique` te le donne.", "Puis, sans sudo : `touch /srv/boutique/index.html`."],
        solution: ["sudo mkdir /srv/boutique", "sudo chown kya:kya /srv/boutique", "touch /srv/boutique/index.html", "ls -l /srv"],
        win: "Deux `sudo`, puis plus aucun. Moins on se sert du passe, moins on risque de casser quelque chose d’important.",
      },
      {
        id: "linux-4-4",
        title: "Une nouvelle collègue",
        text: ["Merveille rejoint l’équipe. Crée-lui un compte `merveille`, puis donne-lui le droit d’utiliser `sudo` en l’ajoutant au groupe `sudo`."],
        start: () => pc(),
        goals: [
          { label: "Le compte merveille existe", done: ({ s }) => "merveille" in s.machines.pc.users },
          { label: "Merveille est dans le groupe sudo", done: ({ s }) => !!s.machines.pc.users.merveille?.groups.includes("sudo") },
        ],
        hints: ["`sudo adduser merveille` crée le compte et son dossier personnel.", "`sudo usermod -aG sudo merveille` : le `a` veut dire ajouter. Sans lui, elle perdrait ses autres groupes !"],
        solution: ["sudo adduser merveille", "sudo usermod -aG sudo merveille", "groups merveille"],
        win: "Un compte par personne : on sait qui a fait quoi, et on peut en fermer un sans déranger les autres.",
      },
      {
        id: "linux-4-5",
        title: "Le conseil dangereux",
        text: ["Une page ne s’ouvrait pas. Une intelligence artificielle a conseillé `chmod -R 777 /srv/site`. Ça marche… et maintenant n’importe qui peut modifier le site et lire le mot de passe de la base.", "Répare : personne d’autre que `kya` ne doit pouvoir écrire dans `/srv/site`, et `secret.env` ne doit être lisible que par `kya`. La page `index.html` doit rester lisible par tous."],
        start: () => pc({ "/srv/site": folder("kya", 0o777), "/srv/site/index.html": file(PAGE, "kya", 0o777), "/srv/site/secret.env": file("MOT_DE_PASSE=fleuve", "kya", 0o777) }),
        goals: [
          { label: "Les autres ne peuvent plus écrire", done: ({ s }) => ["", "/index.html", "/secret.env"].every((f) => at(s, `/srv/site${f}`) && (mode(s, `/srv/site${f}`) & 0o022) === 0) },
          { label: "secret.env est lisible par kya seulement", done: ({ s }) => (mode(s, "/srv/site/secret.env") & 0o477) === 0o400 },
          { label: "index.html reste lisible par tous", done: ({ s, lines }) => lines.length > 0 && (mode(s, "/srv/site/index.html") & 0o444) === 0o444 && (mode(s, "/srv/site") & 0o555) === 0o555 },
        ],
        hints: ["Regarde d’abord : `ls -la /srv/site`.", "Pour un dossier : `chmod 755 /srv/site`. Pour une page : `chmod 644`.", "Pour le secret : `chmod 600 /srv/site/secret.env`."],
        solution: ["ls -la /srv/site", "chmod 755 /srv/site", "chmod 644 /srv/site/index.html", "chmod 600 /srv/site/secret.env", "ls -la /srv/site"],
        win: "`777`, c’est enlever la porte parce que la clé coince. Quand un droit manque, cherche lequel, et ne donne que celui-là.",
      },
    ],
  },
  {
    id: "linux-5",
    emoji: "⚙️",
    title: "Programmes et services",
    intro: [
      "Un programme qui tourne s’appelle un processus. Chacun a un numéro, le PID. `ps aux` les liste, `top` montre les plus gourmands, `kill` leur demande de s’arrêter.",
      "Un service est un programme qui tourne en permanence, sans personne devant l’écran : un site web, une base de données. On le pilote avec `systemctl`, et on lit ce qu’il raconte avec `journalctl`.",
      "Pour installer un programme, pas de site à visiter : `apt` le prend dans la réserve officielle d’Ubuntu, vérifié. On rafraîchit d’abord la liste avec `sudo apt update`.",
    ],
    real: "Un service, c’est le groupe électrogène du quartier : on ne le regarde jamais, mais quand il s’arrête, tout le monde te demande pourquoi.",
    commands: [
      ["ps aux", "tous les programmes (top : les plus gourmands)"],
      ["kill 1234", "demander l’arrêt (kill -9 : le forcer)"],
      ["sudo apt update", "rafraîchir la liste des paquets"],
      ["sudo apt install nom", "installer un programme"],
      ["systemctl status nginx", "un service va-t-il bien ?"],
      ["journalctl -u nginx", "lire le journal d’un service"],
    ],
    missions: [
      {
        id: "linux-5-1",
        title: "L’ordinateur rame",
        text: ["Tout est lent. Trouve le programme qui prend presque tout le processeur, et arrête-le. Attention à ne pas arrêter les autres !"],
        start: () => pc({}, { procs: [{ pid: 1, user: "root", cpu: 0, cmd: "/sbin/init" }, { pid: 1204, user: "kya", cpu: 1.2, cmd: "musique rumba.mp3" }, { pid: 1377, user: "kya", cpu: 97.4, cmd: "python3 boucle_infinie.py" }, { pid: 1410, user: "kya", cpu: 0.4, cmd: "nano lettre.txt" }] }),
        goals: [
          { label: "Tu as regardé les programmes", done: typed(/^(ps\b|top$|htop$)/) },
          { label: "Le programme gourmand est arrêté", done: ({ s }) => !s.machines.pc.procs.some((p) => p.pid === 1377) },
          { label: "Les autres tournent toujours", done: ({ s, lines }) => lines.length > 0 && [1204, 1410].every((n) => s.machines.pc.procs.some((p) => p.pid === n)) },
        ],
        hints: ["`top` met les plus gourmands en haut.", "Relève son numéro dans la colonne PID, puis tape `kill` et ce numéro."],
        solution: ["top", "kill 1377", "ps aux"],
        win: "Une boucle infinie, évidemment. Tu en as peut-être déjà écrit une dans ce parcours !",
      },
      {
        id: "linux-5-2",
        title: "Celui qui n’écoute pas",
        text: ["Le programme `export.py` est bloqué. Demande-lui de s’arrêter poliment avec `kill`, vérifie, puis force l’arrêt s’il n’écoute pas."],
        start: () => pc({}, { procs: [{ pid: 1, user: "root", cpu: 0, cmd: "/sbin/init" }, { pid: 2051, user: "kya", cpu: 45, cmd: "python3 export.py", stuck: true }] }),
        goals: [
          { label: "Tu as d’abord demandé poliment", done: ({ lines }) => lines.some((l) => /^kill 2051$/.test(l.trim())) },
          { label: "Le programme est arrêté", done: ({ s }) => !s.machines.pc.procs.some((p) => p.pid === 2051) },
        ],
        hints: ["`kill 2051` laisse au programme le temps de ranger ses affaires.", "`ps aux` montre qu’il est toujours là. Alors : `kill -9 2051`."],
        solution: ["ps aux", "kill 2051", "ps aux", "kill -9 2051"],
        win: "`kill -9` ne laisse rien ranger : un fichier en cours d’écriture peut être abîmé. Toujours en dernier.",
      },
      {
        id: "linux-5-3",
        title: "Installer un programme",
        text: ["La commande `tree` dessine l’arbre des dossiers, mais elle n’est pas installée.", "Rafraîchis la liste des paquets, installe `tree`, puis sers-t’en."],
        start: () => pc({ "cours/python/boucles.txt": file("x"), "cours/algo/tri.txt": file("x"), "musique/rumba.txt": file("x") }),
        goals: [
          { label: "La liste des paquets est à jour", done: ({ s }) => s.machines.pc.listed },
          { label: "tree est installé", done: ({ s }) => s.machines.pc.installed.includes("tree") },
          { label: "Tu as dessiné l’arbre", done: typed(/^tree\b/) },
        ],
        hints: ["Installer touche tout l’ordinateur : il faut `sudo`.", "`sudo apt update`, puis `sudo apt install tree`."],
        solution: ["sudo apt update", "sudo apt install tree", "tree"],
        win: "Toujours la réserve officielle d’abord. Une commande trouvée sur un site inconnu, qui télécharge et lance un script, peut faire n’importe quoi chez toi.",
      },
      {
        id: "linux-5-4",
        title: "Un site qui tourne",
        text: ["`nginx` est un serveur web, celui de millions de sites. Installe-le, vérifie que le service est en marche, puis demande ta page avec `curl http://localhost`."],
        start: () => pc({}, { listed: true }),
        goals: [
          { label: "nginx est installé", done: ({ s }) => s.machines.pc.installed.includes("nginx") },
          { label: "Tu as vérifié l’état du service", done: typed(/^(sudo )?systemctl status nginx/) },
          { label: "La page répond", done: typed(/^curl\b.*(localhost|127\.0\.0\.1)/) },
        ],
        hints: ["La liste est déjà à jour : `sudo apt install nginx`.", "`systemctl status nginx` doit montrer « active (running) ».", "`localhost` veut dire « cet ordinateur-ci »."],
        solution: ["sudo apt install nginx", "systemctl status nginx", "curl http://localhost"],
        win: "Ton ordinateur est devenu un serveur web. C’est exactement ce qui se passe derrière chaque adresse que tu tapes.",
      },
      {
        id: "linux-5-5",
        title: "Le service en panne",
        text: ["Quelqu’un a modifié la configuration de `nginx`, et le site ne démarre plus. Lis le journal : il donne le fichier **et** la ligne.".replaceAll("**", ""), "Répare la configuration, puis redémarre le service."],
        start: () => {
          const s = pc({}, { listed: true });
          addPackage(s.machines.pc, "nginx");
          s.machines.pc.fs["/etc/nginx/nginx.conf"].t = NGINX.replace("listen 80;", "listen 80");
          return { ...replay(s, ["sudo systemctl restart nginx"]), code: 0 };
        },
        goals: [
          { label: "Tu as lu le journal ou l’état du service", done: ({ lines }) => lines.some((l) => /journalctl.*nginx|systemctl status nginx|nginx -t/.test(l)) },
          { label: "nginx tourne de nouveau", done: ({ s }) => !!s.machines.pc.services.nginx?.active },
          { label: "La page répond", done: ({ s }) => web(s.machines.pc, false)?.status === 200 },
        ],
        hints: ["`journalctl -u nginx` parle d’une instruction qui n’est pas terminée par « ; », ligne 4.", "Le fichier appartient à root : `sudo nano /etc/nginx/nginx.conf`.", "Ajoute le point-virgule après `listen 80`, enregistre, vérifie avec `sudo nginx -t`, puis `sudo systemctl restart nginx`."],
        solution: ["systemctl status nginx", "journalctl -u nginx", writeLine("sudo /etc/nginx/nginx.conf", NGINX), "sudo nginx -t", "sudo systemctl restart nginx"],
        win: "Un point-virgule, et tout un site s’arrête. Le bon ordre est toujours le même : lire le journal, corriger, vérifier, redémarrer.",
      },
    ],
  },
  {
    id: "linux-6",
    emoji: "🌍",
    title: "Un serveur au loin",
    intro: [
      "Un vrai serveur est dans un centre de données, à Johannesburg ou à Paris. On y entre avec `ssh`, une liaison chiffrée : tu tapes ici, ça s’exécute là-bas. Regarde bien le début de la ligne : il change de nom !",
      "Des robots essaient de deviner les mots de passe de tous les serveurs, jour et nuit. On ferme donc la porte aux mots de passe, et on entre avec une **clé** : la partie privée reste chez toi, la partie publique est déposée sur le serveur.".replaceAll("**", ""),
      "Dernière protection, le pare-feu : `ufw` ferme toutes les portes, sauf celles que tu choisis. Le port 22 est celui de ssh, le port 80 celui du web.",
    ],
    real: "La clé publique est un cadenas ouvert : tu peux en donner à tout le monde. La clé privée est la seule à l’ouvrir : elle ne quitte jamais ta poche.",
    commands: [
      ["ssh kya@serveur", "ouvrir un terminal sur le serveur"],
      ["exit", "revenir sur son ordinateur"],
      ["ssh-keygen", "créer sa paire de clés"],
      ["ssh-copy-id kya@serveur", "déposer sa clé publique"],
      ["sudo ufw allow 22", "ouvrir une porte du pare-feu"],
      ["sudo ufw enable", "allumer le pare-feu"],
    ],
    missions: [
      {
        id: "linux-6-1",
        title: "Première connexion",
        text: ["Tu as loué un serveur. Connecte-toi avec le compte `kya` sur `serveur`, et crée là-bas un fichier `bonjour.txt`.", "Reviens ensuite sur ton ordinateur."],
        start: () => pair(),
        goals: [
          { label: "bonjour.txt existe sur le serveur", done: ({ s }) => !!at(s, `${H}/bonjour.txt`, "serveur") },
          { label: "Tu es de retour sur ton ordinateur", done: ({ s, trail }) => trail.some((t) => seat(t).machine === "serveur") && seat(s).machine === "pc" },
        ],
        hints: ["`ssh kya@serveur`. L’invite devient `kya@serveur`.", "Une fois là-bas : `touch bonjour.txt`, puis `exit`."],
        solution: ["ssh kya@serveur", "touch bonjour.txt", "exit"],
        win: "Avant une commande importante, regarde toujours le nom au début de la ligne. Plus d’un a éteint le serveur en croyant éteindre son portable.",
      },
      {
        id: "linux-6-2",
        title: "La clé plutôt que le mot de passe",
        text: ["Crée ta paire de clés sur ton ordinateur, dépose la clé publique sur le serveur, puis reconnecte-toi : plus de mot de passe !"],
        start: () => pair(),
        goals: [
          { label: "Ta paire de clés existe sur ton ordinateur", done: ({ s }) => !!at(s, `${H}/.ssh/id_ed25519`) },
          { label: "Ta clé publique est sur le serveur", done: ({ s }) => !!textAt(s, `${H}/.ssh/id_ed25519.pub`) && list(textAt(s, `${H}/.ssh/authorized_keys`, "serveur")).includes(textAt(s, `${H}/.ssh/id_ed25519.pub`)!) },
          { label: "Tu es entré·e avec ta clé", done: ({ lines, trail }) => lines.some((l, i) => /^ssh \S/.test(l) && seat(trail[i + 1]).machine === "serveur" && !!textAt(trail[i], `${H}/.ssh/authorized_keys`, "serveur")) },
        ],
        hints: ["Sur ton ordinateur : `ssh-keygen`.", "`ssh-copy-id kya@serveur` dépose la partie publique, celle qui finit par `.pub`.", "Puis `ssh kya@serveur`."],
        solution: ["ssh-keygen", "ssh-copy-id kya@serveur", "ssh kya@serveur"],
        win: "Seul le fichier `.pub` se partage. Si quelqu’un, ou une intelligence artificielle, te demande l’autre, la réponse est non.",
      },
      {
        id: "linux-6-3",
        title: "Fermer les portes à mot de passe",
        text: ["Ta clé marche : tu es déjà sur le serveur. Interdis maintenant les mots de passe, et la connexion directe du compte `root`.", "Dans `/etc/ssh/sshd_config`, mets `no` à `PermitRootLogin` et à `PasswordAuthentication`, puis redémarre le service `ssh`."],
        start: () => replay(pair(), ["ssh-keygen", "ssh-copy-id kya@serveur", "ssh kya@serveur"]),
        goals: [
          { label: "La connexion directe de root est interdite", done: ({ s }) => /^\s*PermitRootLogin\s+no\s*$/m.test(server(s).services.ssh.conf) },
          { label: "Les mots de passe sont refusés", done: ({ s }) => /^\s*PasswordAuthentication\s+no\s*$/m.test(server(s).services.ssh.conf) },
          { label: "Le service ssh tourne", done: ({ s, lines }) => lines.length > 0 && server(s).services.ssh.active },
        ],
        hints: ["Ce fichier appartient à root : `sudo nano /etc/ssh/sshd_config`.", "Remplace les deux `yes` par `no`, puis enregistre.", "Un service ne relit ses réglages qu’au démarrage : `sudo systemctl restart ssh`."],
        solution: ["cat /etc/ssh/sshd_config", writeLine("sudo /etc/ssh/sshd_config", "# Réglages du service ssh\nPort 22\nPermitRootLogin no\nPasswordAuthentication no\n"), "sudo systemctl restart ssh"],
        win: "Les robots peuvent essayer tous les mots de passe du monde : cette porte n’existe plus. Sur un vrai serveur, garde ta connexion ouverte et teste ta clé dans une autre fenêtre avant de partir.",
      },
      {
        id: "linux-6-4",
        title: "Allumer le pare-feu",
        text: ["Ferme toutes les portes, sauf celle de ssh (22) et celle du web (80). Puis allume le pare-feu.", "Attention à l’ordre ! Si tu l’allumes avant d’ouvrir le port 22, tu t’enfermes dehors."],
        start: () => pair((m) => addPackage(m, "nginx"), true),
        goals: [
          { label: "Le port 22 était ouvert avant d’allumer le pare-feu", done: ({ trail }) => { const i = trail.findIndex((t) => server(t).fw.on); return i > 0 && server(trail[i - 1]).fw.allow.includes("22"); } },
          { label: "Seuls les ports 22 et 80 sont ouverts", done: ({ s }) => [...server(s).fw.allow].sort().join() === "22,80" },
          { label: "Le pare-feu est allumé", done: ({ s }) => server(s).fw.on },
        ],
        hints: ["`sudo ufw allow 22`, puis `sudo ufw allow 80`.", "Seulement après : `sudo ufw enable`, et vérifie avec `sudo ufw status`.", "Si tu as allumé trop tôt, recommence la mission."],
        solution: ["sudo ufw allow 22", "sudo ufw allow 80", "sudo ufw enable", "sudo ufw status"],
        win: "S’enfermer dehors arrive à presque tous les administrateurs, une fois. Toi, c’est fait dans un simulateur.",
      },
      {
        id: "linux-6-5",
        title: "Mettre à jour",
        text: ["La plupart des attaques passent par des trous déjà réparés… mais jamais mis à jour. Regarde ce qui est en retard sur le serveur, puis mets tout à jour."],
        start: () => pair((m) => { addPackage(m, "nginx"); addPackage(m, "git"); m.old = ["curl", "nginx", "git"]; m.listed = false; }, true),
        goals: [
          { label: "La liste des paquets est à jour", done: ({ s }) => server(s).listed },
          { label: "Plus aucun paquet en retard", done: ({ s }) => !server(s).old.length },
        ],
        hints: ["Deux temps : la liste, puis les paquets.", "`sudo apt update`, puis `sudo apt upgrade`."],
        solution: ["sudo apt update", "apt list --upgradable", "sudo apt upgrade"],
        win: "Une fois par semaine, comme arroser les plantes. C’est la protection la plus simple, et la plus oubliée.",
      },
    ],
  },
  {
    id: "linux-7",
    emoji: "🚀",
    title: "Projet : ton serveur",
    intro: [
      "Tout ce que tu sais va servir. La boutique de Maman Albertine a besoin d’un vrai serveur : le préparer, y mettre la page, la sauvegarder toutes les nuits, et le réparer quand il tombe.",
      "Pour qu’une tâche se lance toute seule, on l’écrit dans la `crontab`. Une ligne contient cinq cases, puis la commande : `minute heure jour mois jour-de-semaine`. `0 2 * * *` veut dire « tous les jours à 2 h 00 ». L’étoile veut dire « tous ».",
      "Quand quelque chose ne va pas, ne tape pas des commandes au hasard. Regarde l’état du service, lis son journal, vérifie la place sur le disque. La cause est presque toujours écrite quelque part.",
    ],
    real: "Un bon mécanicien n’ouvre pas le moteur tout de suite. Il écoute d’abord le bruit.",
    commands: [
      ["scp fichier kya@serveur:", "envoyer un fichier sur le serveur"],
      ["tar -czf copie.tar.gz dossier", "tout ranger dans une archive"],
      ["tar -tzf copie.tar.gz", "voir ce qu’elle contient"],
      ["crontab -e", "prévoir une tâche (crontab -l : les voir)"],
      ["df -h", "la place sur le disque"],
      ["du -sh dossier", "la taille d’un dossier"],
    ],
    missions: [
      {
        id: "linux-7-1",
        title: "Préparer le serveur",
        text: ["Tu pars de ton ordinateur, et le serveur est tout neuf. Connecte-toi, crée un compte `albertine` (sans pouvoirs), installe `nginx`, et règle le pare-feu : 22 et 80 ouverts, puis allumé."],
        start: () => pair((m) => { m.listed = false; }),
        goals: [
          { label: "Le compte albertine existe, sans sudo", done: ({ s }) => !!server(s).users.albertine && !server(s).users.albertine.groups.includes("sudo") },
          { label: "nginx tourne sur le serveur", done: ({ s }) => !!server(s).services.nginx?.active },
          { label: "Le pare-feu laisse passer ssh et le web, et rien d’autre", done: ({ s }) => server(s).fw.on && [...server(s).fw.allow].sort().join() === "22,80" },
        ],
        hints: ["Tout se passe sur le serveur : `ssh kya@serveur` d’abord.", "`sudo adduser albertine`. Puis `sudo apt update` et `sudo apt install nginx`.", "Pare-feu : `allow 22`, `allow 80`, et `enable` en dernier."],
        solution: ["ssh kya@serveur", "sudo adduser albertine", "sudo apt update", "sudo apt install nginx", "sudo ufw allow 22", "sudo ufw allow 80", "sudo ufw enable"],
        win: "Ces quelques lignes, des gens les tapent chaque jour pour leur métier. Tu viens de faire pareil.",
      },
      {
        id: "linux-7-2",
        title: "Mettre la page en ligne",
        text: ["La page est prête sur ton ordinateur : `index.html`. Envoie-la sur le serveur, puis place-la dans `/var/www/html`, le dossier que montre nginx.", "Reviens sur ton ordinateur et vérifie avec `curl http://serveur` : c’est ce que verront les clients."],
        start: () => pair((m) => { addPackage(m, "nginx"); m.fw = { on: true, allow: ["22", "80"] }; }, false, { [`${H}/index.html`]: file(PAGE) }),
        goals: [
          { label: "Le site montre la page de Maman Albertine", done: ({ s }) => !!web(server(s), true)?.body.includes("Maman Albertine") },
          { label: "Tu l’as vérifié depuis ton ordinateur", done: ({ lines, trail }) => lines.some((l, i) => /^curl\b.*(serveur|203\.0\.113\.10)/.test(l) && seat(trail[i]).machine === "pc" && !!web(server(trail[i]), true)?.body.includes("Maman Albertine")) },
        ],
        hints: ["`scp index.html kya@serveur:` l’envoie dans ton dossier personnel, là-bas. N’oublie pas les deux-points.", "Sur le serveur, `/var/www/html` appartient à root : `sudo cp index.html /var/www/html/`.", "`exit`, puis `curl http://serveur`."],
        solution: ["scp index.html kya@serveur:", "ssh kya@serveur", "sudo cp index.html /var/www/html/", "exit", "curl http://serveur"],
        win: "La page est en ligne, et tu connais chaque étape du chemin.",
      },
      {
        id: "linux-7-3",
        title: "Une copie de secours",
        text: ["Tu es sur le serveur. Écris un script `sauvegarde.sh` dans ton dossier personnel : il range `/var/www/html` dans une archive du dossier `sauvegardes`, avec la date dans son nom.", "`$(date +%F)` est remplacé par la date du jour. Rends le script exécutable, lance-le, et vérifie l’archive."],
        start: () => pair((m) => { addPackage(m, "nginx"); m.fs["/var/www/html/index.html"].t = PAGE; }, true),
        goals: [
          { label: "sauvegarde.sh est exécutable", done: ({ s }) => (mode(s, `${H}/sauvegarde.sh`, "serveur") & 0o100) !== 0 && !!at(s, `${H}/sauvegarde.sh`, "serveur") },
          { label: "Il utilise la date du jour", done: ({ s }) => /tar .*\$\(date/.test(textAt(s, `${H}/sauvegarde.sh`, "serveur") ?? "") },
          { label: "Une archive datée contient la page", done: ({ s }) => Object.entries(server(s).fs).some(([p, n]) => p.startsWith(`${H}/sauvegardes/`) && /2026-?12-?24/.test(p) && !!n.t?.includes("Maman Albertine")) },
        ],
        hints: ["Crée d’abord le dossier : `mkdir sauvegardes`.", "Ouvre `nano sauvegarde.sh` et écris une seule ligne : `tar -czf /home/kya/sauvegardes/site-$(date +%F).tar.gz /var/www/html`.", "Puis `chmod +x sauvegarde.sh`, `./sauvegarde.sh`, et `ls sauvegardes`."],
        solution: ["mkdir sauvegardes", writeLine(`${H}/sauvegarde.sh`, `#!/bin/bash\n${SAUVEGARDE}\n`), "chmod +x sauvegarde.sh", "./sauvegarde.sh", "ls sauvegardes", "tar -tzf sauvegardes/site-2026-12-24.tar.gz"],
        win: "Une sauvegarde qu’on n’a jamais ouverte n’est pas une sauvegarde : tu as bien fait de regarder dedans. Et une copie sur un autre ordinateur, c’est encore mieux.",
      },
      {
        id: "linux-7-4",
        title: "Toutes les nuits, à 2 heures",
        text: ["Le script marche, mais personne ne va se lever la nuit. Demande au serveur de lancer `/home/kya/sauvegarde.sh` tous les jours à 2 h 00."],
        start: () => pair((m) => { addPackage(m, "nginx"); m.fs[`${H}/sauvegardes`] = folder(); m.fs[`${H}/sauvegarde.sh`] = file(`#!/bin/bash\n${SAUVEGARDE}\n`, "kya", 0o755); }, true),
        goals: [{ label: "La crontab lance le script tous les jours à 2 h 00", done: ({ s }) => list(server(s).cron.kya ?? "").some((l) => /^0?0 0?2 \* \* \* (bash )?(\/home\/kya|~|\$HOME)\/sauvegarde\.sh$/.test(l)) }],
        hints: ["`crontab -e` ouvre la liste de tes tâches.", "Minute 0, heure 2, puis trois étoiles : tous les jours, tous les mois, tous les jours de la semaine.", "La ligne complète : `0 2 * * * /home/kya/sauvegarde.sh`."],
        solution: ["crontab -l", writeLine("crontab", "0 2 * * * /home/kya/sauvegarde.sh"), "crontab -l"],
        win: "Le serveur travaille pendant que tu dors. Écris toujours le chemin complet du script : cron ne sait pas dans quel dossier tu étais.",
      },
      {
        id: "linux-7-5",
        title: "La boutique ne répond plus",
        text: ["Maman Albertine t’appelle : le site est tombé ! Tu es sur le serveur. À toi de mener l’enquête : l’état du service, son journal, le disque.", "Remets le site en marche, sans supprimer la page ni les sauvegardes."],
        start: () => {
          const s = pair((m) => {
            addPackage(m, "nginx");
            m.fw = { on: true, allow: ["22", "80"] };
            m.fs["/var/www/html/index.html"].t = PAGE;
            m.fs[`${H}/sauvegardes`] = folder();
            m.fs[`${H}/sauvegardes/site-2026-12-23.tar.gz`] = file("archive");
            m.fs["/var/log/boutique"] = folder("root");
            m.fs["/var/log/boutique/debug.log"] = file("DEBUG panier vide\nDEBUG panier vide\nDEBUG panier vide", "root", 0o644, 14_800);
            m.fs["/var/log/boutique/ventes.log"] = file("commande 101 payée", "root", 0o644, 3);
          }, true);
          return { ...replay(s, ["sudo systemctl restart nginx"]), code: 0 };
        },
        goals: [
          { label: "Tu as cherché la cause (journal ou disque)", done: ({ lines }) => lines.some((l) => /journalctl|systemctl status|^df\b|^(sudo )?du\b/.test(l)) },
          { label: "Le disque a de nouveau de la place", done: ({ s }) => usedDisk(server(s)) < server(s).disk * 0.9 },
          { label: "Le site répond aux clients", done: ({ s }) => !!web(server(s), true)?.body.includes("Maman Albertine") },
          { label: "La page, les ventes et les sauvegardes sont toujours là", done: ({ s, lines }) => lines.length > 0 && !!at(s, "/var/log/boutique/ventes.log", "serveur") && !!at(s, `${H}/sauvegardes/site-2026-12-23.tar.gz`, "serveur") },
        ],
        hints: ["`journalctl -u nginx` dit : « No space left on device ». Le disque est plein ! `df -h` le confirme.", "Qui prend la place ? `du -sh /var/log/*`, puis `ls -lh /var/log/boutique`.", "Le coupable est `debug.log`. Supprime seulement celui-là avec `sudo rm`, puis `sudo systemctl restart nginx`."],
        solution: ["systemctl status nginx", "journalctl -u nginx", "df -h", "du -sh /var/log/*", "ls -lh /var/log/boutique", "sudo rm /var/log/boutique/debug.log", "sudo systemctl restart nginx", "curl http://localhost"],
        win: "Un disque plein : l’une des pannes les plus courantes au monde. Tu as suivi les indices, supprimé un seul fichier et sauvé la boutique. Tu sais t’occuper d’un serveur.",
      },
    ],
  },
];

export const LINUX_MISSIONS: LinuxMission[] = LINUX_CHAPTERS.flatMap((c) => c.missions);
export const findLinuxMission = (id: string) => LINUX_MISSIONS.find((m) => m.id === id);
/** Les lignes tapées, une par ligne, gardées dans `code["linux-…"]`. */
export const MAX_LINUX = 18_000;
const MAX_LINES = 400;

/** Rejoue une mission : l'état final et, pour chaque but, s'il est atteint. */
export function playLinux(m: LinuxMission, lines: string[]): Ctx & { goals: boolean[]; done: boolean } {
  let s = m.start();
  const trail = [s];
  for (const l of lines.slice(0, MAX_LINES)) trail.push((s = run(s, l).state));
  const goals = m.goals.map((g) => g.done({ s, lines: lines.slice(0, MAX_LINES), trail }));
  return { s, lines, trail, goals, done: goals.every(Boolean) };
}

// ---------- aides du terminal ----------
const chipOf = (cmd: string) => cmd.replace(/ nom -.*$/, " ").replace(/ nom commande$/, " ").replace(/"texte" >> fichier/, '""').replace(/ (dossier|fichier|source copie|ancien nouveau|mot fichier|nom|commande|1234)$/, " ");
export const linuxChips = (c: LinuxChapter) => [...new Set([...c.commands.map(([cmd]) => chipOf(cmd)).filter((x) => !/^commande|\| uniq/.test(x)), "ls", "cd ", "cat "])];
/** Les mots que la touche Tab sait compléter : les commandes, et ce qui est dans le dossier (ou dans celui qu'on commence à écrire). */
export function linuxWords(s: LinuxState): string[] {
  const { cwd } = seat(s), base = cwd === "/" ? "/" : `${cwd}/`;
  const paths = Object.entries(here(s).fs).filter(([p]) => p !== "/");
  return [...new Set([...COMMAND_NAMES, "sudo", "nginx", ...listing(s).map((x) => x.name), ...paths.filter(([p]) => p.startsWith(base)).map(([p]) => p.slice(base.length)), ...paths.map(([p]) => p)])];
}
/** Une ligne écrite par l'éditeur se lit autrement. */
export function linuxShown(line: string): string | null {
  const x = /^:ecrire (sudo )?(\S+) /.exec(line);
  return x ? (x[2] === "crontab" ? "✎ tâches prévues enregistrées" : `✎ ${x[2]} enregistré`) : null;
}
export function linuxReadable(line: string): string {
  const x = /^:ecrire (sudo )?(\S+) (.*)$/.exec(line);
  if (!x) return line;
  return `${x[2] === "crontab" ? "crontab -e" : `${x[1] ?? ""}nano ${x[2]}`}   (écris ceci, puis enregistre)\n${(JSON.parse(x[3]) as string).trimEnd().replace(/^/gm, "    ")}`;
}
