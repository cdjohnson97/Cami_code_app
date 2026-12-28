// Le parcours Docker (/docker) : 6 chapitres, de « qu'est-ce qu'un serveur ? » à une boutique en ligne qu'on met à jour et qu'on répare.
// Il se joue dans le Linux simulé (lib/linux/sim.ts), où Docker est installé (engine.ts, compose.ts, kube.ts). Une mission regarde
// l'état atteint, pas les mots exacts. tests/unit/docker.test.ts : rien n'est réussi au départ, chaque solution réussit.
import { linuxWords, type Ctx, type LinuxChapter, type LinuxMission } from "../linux/course";
import { addPackage, boot, clone, file, folder, here, hostOf, machine, page, replay, run, seat, textAt, writeLine, type LinuxState, type Machine } from "../linux/sim";
import { emptyDocker, REGISTRY, type Box, type Docker, type Img } from "./engine";

import { startCluster } from "./kube";

const H = "/home/kya";
const SITE = "/usr/share/nginx/html";
export const SHOP = `${REGISTRY}/albertine/boutique`;

// ---------- les petits programmes de la boutique ----------
const PY = ["from flask import Flask", "", "app = Flask(__name__)", ""];
const appWith = (body: string, host = "0.0.0.0") => [...PY, '@app.route("/")', "def accueil():", `    return "${body}"`, "", `app.run(host="${host}", port=5000)`, ""].join("\n");
const APP = appWith("<h1>Chez Maman Albertine</h1> Mangues : 200 FCFA");
const COUNTER = `import os
import redis
from flask import Flask

app = Flask(__name__)
db = redis.Redis(host=os.environ.get("BASE", "localhost"), decode_responses=True)

@app.route("/")
def accueil():
    visites = db.incr("visites")
    return f"<h1>Chez Maman Albertine</h1> Visite n° {visites}"

app.run(host="0.0.0.0", port=5000)
`;
const LOCKED = COUNTER.replace('db = redis', 'mot_de_passe = os.environ["MOT_DE_PASSE"]\ndb = redis');
const orders = (price: string, more = "") => `import os
import redis
from flask import Flask

app = Flask(__name__)
db = redis.Redis(host=os.environ.get("BASE", "base"), decode_responses=True)
${more}
@app.route("/")
def accueil():
    commandes = db.get("commandes") or 0
    return f"<h1>Chez Maman Albertine</h1> Mangues : ${price}. Commandes : {commandes}"

@app.route("/commander")
def commander():
    commandes = db.incr("commandes")
    return f"Merci ! Commande n° {commandes}"

app.run(host="0.0.0.0", port=5000)
`;
const V10 = orders("200 FCFA"), V11 = orders("250 FCFA"), V12 = orders("250 {monnaie}", 'monnaie = os.environ["MONNAIE"]\n');
const pod = (v: string, more = "") => `import os\nfrom flask import Flask\n\napp = Flask(__name__)\nqui = os.environ["HOSTNAME"]\n${more}\n@app.route("/")\ndef accueil():\n    return f"Boutique ${v}, servie par {qui}"\n\napp.run(host="0.0.0.0", port=5000)\n`;

const RECIPE = `FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["python", "app.py"]
`;
const COMPOSE = `services:
  site:
    build: .
    ports:
      - "8080:5000"
    environment:
      BASE: base
    depends_on:
      - base
  base:
    image: redis:7
`;
const KEPT = `${COMPOSE}    volumes:
      - donnees:/data

volumes:
  donnees:
`;
const online = (v: string, restart = true, more = "") => `services:
  site:
    image: ${SHOP}:${v}
    ports:
      - "80:5000"
    environment:
      BASE: base
${more}${restart ? "    restart: unless-stopped\n" : ""}  base:
    image: redis:7
    volumes:
      - donnees:/data
${restart ? "    restart: unless-stopped\n" : ""}
volumes:
  donnees:
`;
const manifest = (n: number) => `apiVersion: apps/v1
kind: Deployment
metadata:
  name: boutique
spec:
  replicas: ${n}
  selector:
    matchLabels:
      app: boutique
  template:
    metadata:
      labels:
        app: boutique
    spec:
      containers:
        - name: boutique
          image: ${SHOP}:1.0
          ports:
            - containerPort: 5000
`;
const SERVICE = `apiVersion: v1
kind: Service
metadata:
  name: boutique
spec:
  type: NodePort
  selector:
    app: boutique
  ports:
    - port: 80
      targetPort: 5000
      nodePort: 30080
`;

// ---------- les ordinateurs de départ ----------
type Texts = Record<string, string>;
const fill = (m: Machine, files: Texts) => {
  for (const [p, t] of Object.entries(files)) {
    const full = p[0] === "/" ? p : `${H}/${p}`;
    for (let i = full.indexOf("/", H.length + 1); i > 0; i = full.indexOf("/", i + 1)) m.fs[full.slice(0, i)] ??= folder();
    m.fs[full] = file(t);
  }
};
type Setup = { files?: Texts; pip?: string[]; server?: Texts; hub?: Record<string, Img>; docker?: Partial<Docker> };
/** Le portable de Kya et le serveur loué, avec Docker sur les deux ; puis des commandes déjà faites. */
function start(o: Setup, ...did: string[]): LinuxState {
  const pc = machine("portable", ["kya"], {}, { docker: emptyDocker({ pip: o.pip ?? [], ...o.docker }) });
  const serveur = machine("serveur", ["kya"], {}, { listed: true, docker: emptyDocker() });
  fill(pc, o.files ?? {});
  fill(serveur, o.server ?? {});
  const s: LinuxState = { ...boot({ pc, serveur }), hub: { ...o.hub } };
  return { ...replay(s, did), code: 0 };
}
/** Une image déjà rangée dans le registre, faite avec un programme de la boutique. Construite une seule fois. */
const made: Record<string, Img> = {};
function shop(app: string): Img {
  if (made[app]) return made[app];
  const s = start({ files: { "b/app.py": app, "b/requirements.txt": "flask\nredis", "b/Dockerfile": RECIPE } }, "docker build -t x b");
  return (made[app] = s.machines.pc.docker!.images.find((x) => x.ref === "x:latest")!.img);
}
const project = (app: string, more: Texts = {}): Texts => ({ "boutique/app.py": app, "boutique/requirements.txt": "flask\nredis\n", "boutique/Dockerfile": RECIPE, ...more });
function grappe(version: string | null, replicas = 2): LinuxState {
  const s = start({ files: { "boutique.yaml": manifest(1), "service.yaml": SERVICE }, hub: { [`${SHOP}:1.0`]: shop(pod("1.0")), [`${SHOP}:1.1`]: shop(pod("1.1")), [`${SHOP}:1.2`]: shop(pod("1.2", 'cle = os.environ["CLE_PAIEMENT"]\n')) } });
  startCluster(hostOf(s, s.machines.pc, () => {})!, version ? [{ name: "boutique", app: "boutique", box: "boutique", ref: `${SHOP}:${version}`, env: {}, replicas }] : [], version ? [{ name: "boutique", app: "boutique", port: 80, to: 5000, node: 30080 }] : []);
  return s;
}

// ---------- ce que les buts regardent ----------
type Key = "pc" | "serveur";
const typed = (re: RegExp, where?: Key, failed = false) => (c: Ctx) => c.lines.some((l, i) => re.test(l.trim().replace(/\s+/g, " ")) && (c.trail[i + 1].code === 0) !== failed && (!where || seat(c.trail[i]).machine === where));
const dockerOf = (s: LinuxState, m: Key = "pc") => s.machines[m].docker!;
export const box = (s: LinuxState, name: string, m: Key = "pc"): Box | undefined => dockerOf(s, m).boxes.find((b) => b.name === name);
const up = (s: LinuxState, name: string, m: Key = "pc") => box(s, name, m)?.status === "running";
/** Ce qu'un client recevrait, sans rien changer à l'état. */
export function visit(s: LinuxState, port: number, path = "/", m: Key = "pc"): string {
  const t = clone(s), r = page(t, t.machines[m], port, path, true);
  return r && r !== "coupé" && r.status === 200 ? r.body : "";
}
const image = (s: LinuxState, name: string) => dockerOf(s).images.find((x) => x.ref === (name.includes(":") ? name : `${name}:latest`))?.img;
const saved = (s: LinuxState, volume: string, key: string, m: Key = "pc") => Number(new RegExp(`^${key}=(\\d+)$`, "m").exec(dockerOf(s, m).volumes[volume]?.["/dump.rdb"] ?? "")?.[1] ?? 0);
const pods = (s: LinuxState) => dockerOf(s).kube!.pods;
const healthy = (s: LinuxState, v?: string) => pods(s).filter((p) => p.status === "Running" && (!v || p.ref.endsWith(`:${v}`))).length;
const enter = "cd boutique";

export const DOCKER_CHAPTERS: LinuxChapter[] = [
  {
    id: "docker-1",
    emoji: "🌍",
    title: "Un serveur qui répond",
    intro: [
      "Mettre une application en ligne, c’est la faire tourner sur un serveur : un ordinateur toujours allumé, que tout le monde peut appeler. Un visiteur demande une page, le serveur répond. C’est tout.",
      "Un même serveur peut répondre pour plusieurs programmes. Chacun attend derrière un numéro, le port. `http://serveur:8080` veut dire : l’ordinateur « serveur », porte 8080. Sans numéro, c’est la porte 80.",
      "Le plus dur commence après : ton programme a besoin de Python, de la bonne version, des bons paquets… Sur ton ordinateur, tout est là. Sur le serveur, non. Docker règle ce problème : il range le programme et tout ce qu’il lui faut dans une même boîte, le conteneur.",
    ],
    real: "Pense aux grands conteneurs du port de Pointe-Noire. Le bateau, la grue et le camion n’ont pas besoin de savoir ce qu’il y a dedans : la boîte a toujours la même forme. Docker fait pareil avec les programmes.",
    commands: [
      ["curl http://serveur", "demander une page, sans navigateur"],
      ["curl -I http://serveur", "seulement l’en-tête de la réponse : 200, tout va bien"],
      ["python3 app.py", "lancer un programme directement, sans Docker"],
      ["ssh kya@serveur", "aller sur le serveur (exit pour revenir)"],
      ["docker run hello-world", "lancer ton premier conteneur"],
      ["docker images", "les images déjà téléchargées"],
    ],
    missions: [
      {
        id: "docker-1-1",
        title: "Allô, le serveur ?",
        text: ["Un serveur s’appelle tout simplement `serveur`. Demande-lui sa page d’accueil avec `curl`.", "Puis demande seulement l’en-tête de sa réponse, avec l’option `-I`."],
        start: () => { const s = start({}); const m = s.machines.serveur; addPackage(m, "nginx"); m.fs["/var/www/html/index.html"].t = "<h1>Chez Maman Albertine</h1>"; return s; },
        goals: [
          { label: "Tu as reçu la page d’accueil", done: typed(/^curl (http:\/\/)?serveur\/?$/) },
          { label: "Tu as vu le code de la réponse", done: typed(/^curl (-I (http:\/\/)?serveur|(http:\/\/)?serveur\/? -I)/) },
        ],
        hints: ["`curl http://serveur` fait la même chose que ton navigateur, mais montre le texte de la page.", "`curl -I http://serveur` montre l’en-tête."],
        solution: ["curl http://serveur", "curl -I http://serveur"],
        win: "200 veut dire « tout va bien ». Tu connais déjà 404 : la page n’existe pas. Et 500 : le programme du serveur a planté.",
      },
      {
        id: "docker-1-2",
        title: "Une machine, plusieurs portes",
        text: ["Ce serveur héberge deux sites : la boutique derrière la porte 8080, et le journal de l’école derrière la porte 8081. Lis les deux.", "Frappe aussi à la porte 9000, où personne n’attend, pour voir ce que ça donne."],
        start: () => start({ server: { "a/index.html": "<h1>Chez Maman Albertine</h1>", "b/index.html": "<h1>Le journal de l’école de Moungali</h1>" } }, "ssh kya@serveur", `docker run -d --name boutique -p 8080:80 -v ~/a:${SITE} nginx`, `docker run -d --name journal -p 8081:80 -v ~/b:${SITE} nginx`, "exit"),
        goals: [
          { label: "Tu as lu la page de la boutique", done: typed(/^curl (http:\/\/)?serveur:8080/) },
          { label: "Tu as lu le journal de l’école", done: typed(/^curl (http:\/\/)?serveur:8081/) },
          { label: "Tu as vu ce que dit une porte fermée", done: ({ lines }) => lines.some((l) => /^curl .*serveur:9000/.test(l.trim())) },
        ],
        hints: ["Le numéro de la porte s’écrit après le nom, avec deux-points : `curl http://serveur:8080`.", "Pour la porte 9000, l’erreur est normale : c’est le but."],
        solution: ["curl http://serveur:8080", "curl http://serveur:8081", "curl http://serveur:9000"],
        win: "« Connexion refusée » : l’ordinateur existe, mais personne n’écoute à cette porte. C’est le premier message à savoir lire quand un site ne répond pas.",
      },
      {
        id: "docker-1-3",
        title: "Pourtant, chez moi, ça marche",
        text: ["La boutique est un programme Python : `boutique/app.py`. Lance-le sur ton ordinateur : tout va bien.", "Le même fichier est déjà copié sur le serveur, au même endroit. Va là-bas avec `ssh kya@serveur` et lance-le aussi."],
        start: () => start({ files: { "boutique/app.py": APP }, server: { "boutique/app.py": APP }, pip: ["flask"] }),
        goals: [
          { label: "Le programme démarre sur ton ordinateur", done: typed(/^python3 \S*app\.py$/, "pc") },
          { label: "Tu as vu ce qui se passe sur le serveur", done: typed(/^python3 \S*app\.py$/, "serveur", true) },
        ],
        hints: ["`python3 boutique/app.py` lance le programme.", "`ssh kya@serveur`, puis la même commande. Lis bien la dernière ligne de l’erreur."],
        solution: ["python3 boutique/app.py", "ssh kya@serveur", "python3 boutique/app.py"],
        win: "`No module named 'flask'` : le paquet Flask est sur ton ordinateur, pas sur le serveur. « Chez moi, ça marche » est la phrase la plus célèbre du métier. Docker a été inventé pour ne plus jamais la dire.",
      },
      {
        id: "docker-1-4",
        title: "Ton premier conteneur",
        text: ["Docker est installé sur ton ordinateur. Lance le conteneur d’essai `hello-world`, puis regarde les images que tu possèdes."],
        start: () => start({}),
        goals: [
          { label: "Tu as lancé hello-world", done: ({ s }) => dockerOf(s).boxes.some((b) => b.ref === "hello-world:latest") || !!image(s, "hello-world") },
          { label: "Tu as regardé tes images", done: (c) => typed(/^docker (images|image ls)/)(c) && !!image(c.s, "hello-world") },
        ],
        hints: ["`docker run hello-world`", "Puis `docker images`."],
        solution: ["docker run hello-world", "docker images"],
        win: "Deux mots à ne pas confondre : l’image est le modèle, rangé et immobile. Le conteneur est la boîte qui tourne, fabriquée à partir de ce modèle. Comme une classe et ses objets en Python.",
      },
    ],
  },
  {
    id: "docker-2",
    emoji: "📦",
    title: "Les conteneurs",
    intro: [
      "Un conteneur est fermé. Son programme peut écouter une porte à l’intérieur, personne ne l’entend dehors. `-p 8080:80` perce un passage : la porte 8080 de ton ordinateur mène à la porte 80 de la boîte. À gauche dehors, à droite dedans.",
      "On crée, on arrête et on jette des conteneurs toute la journée. C’est normal : l’image reste, et refaire une boîte prend une seconde.",
      "Mais ce qu’un programme écrit dans sa boîte disparaît avec elle. Ce qui doit rester se range dehors : dans un dossier de ton ordinateur, ou dans un volume, un tiroir gardé par Docker.",
    ],
    real: "Un conteneur ressemble à un étal loué pour la journée au marché Total. Le soir, on démonte tout. La caisse et le carnet de comptes, eux, rentrent à la maison : c’est le volume.",
    commands: [
      ["docker run -d --name nom -p 8080:80 image", "créer et lancer (-d : en arrière-plan)"],
      ["docker ps", "ce qui tourne (docker ps -a : tout, même arrêté)"],
      ["docker logs nom", "ce que le programme raconte"],
      ["docker exec nom commande", "lancer une commande dans la boîte"],
      ["docker stop nom", "arrêter (docker start nom : relancer)"],
      ["docker rm nom", "supprimer (docker rm -f nom : même en marche)"],
    ],
    missions: [
      {
        id: "docker-2-1",
        title: "Un site en une ligne",
        text: ["`nginx` est un serveur web connu dans le monde entier, et son image est toute prête. Lance-la en arrière-plan, avec le nom `web`, et relie la porte 8080 de ton ordinateur à la porte 80 de la boîte.", "Puis demande la page avec `curl`."],
        start: () => start({}),
        goals: [
          { label: "Le conteneur web tourne", done: ({ s }) => up(s, "web") },
          { label: "La page arrive par la porte 8080", done: (c) => !!visit(c.s, 8080) && typed(/^curl (-I )?(http:\/\/)?(localhost|127\.0\.0\.1):8080/)(c) },
        ],
        hints: ["Quatre morceaux : `-d` pour l’arrière-plan, `--name web`, `-p 8080:80`, puis le nom de l’image.", "`docker run -d --name web -p 8080:80 nginx`", "Si le nom est déjà pris par un essai raté : `docker rm -f web`, puis recommence."],
        solution: ["docker run -d --name web -p 8080:80 nginx", "curl http://localhost:8080"],
        win: "Sans rien installer d’autre, tu as un vrai serveur web. Pour l’enlever, pas de désinstallation : on supprime la boîte, et ton ordinateur est comme avant.",
      },
      {
        id: "docker-2-2",
        title: "Le grand ménage",
        text: ["Des conteneurs traînent. Regarde-les tous, même ceux qui sont arrêtés.", "Supprime `vieux` et `essai`. Garde `web` : il sert encore !"],
        start: () => start({}, "docker run -d --name web -p 8080:80 nginx", "docker run --name essai hello-world", "docker run -d --name vieux -p 8090:80 nginx:1.25"),
        goals: [
          { label: "Tu as vu tous les conteneurs", done: typed(/^docker (container ls|ps) (-a|--all)/) },
          { label: "vieux et essai ont disparu", done: ({ s }) => !box(s, "vieux") && !box(s, "essai") },
          { label: "web tourne toujours", done: (c) => c.lines.length > 0 && up(c.s, "web") },
        ],
        hints: ["`docker ps` ne montre que ce qui tourne. Ajoute `-a` pour tout voir.", "`essai` est arrêté : `docker rm essai`.", "`vieux` tourne : `docker stop vieux`, puis `docker rm vieux`."],
        solution: ["docker ps -a", "docker rm essai", "docker stop vieux", "docker rm vieux", "docker ps"],
        win: "`docker stop` laisse au programme le temps de finir son travail. `docker rm -f` coupe tout d’un coup : pratique pour un essai, risqué pour une base de données.",
      },
      {
        id: "docker-2-3",
        title: "Regarder dans la boîte",
        text: ["Le conteneur `boutique` tourne, mais que fait-il ? Lis son journal.", `Puis lance deux commandes à l’intérieur, sans entrer : la liste du dossier \`${SITE}\`, et le contenu du fichier que tu y trouves.`],
        start: () => start({ files: { "x/index.html": "<h1>Chez Maman Albertine</h1>", "x/promo.txt": "Trois ananas achetés, un offert" } }, `docker run -d --name boutique -p 8080:80 -v ~/x:${SITE} nginx`, "curl localhost:8080", "curl localhost:8080/panier"),
        goals: [
          { label: "Tu as lu le journal de boutique", done: typed(/^docker (container )?logs .*boutique/) },
          { label: "Tu as listé le dossier, dans la boîte", done: typed(/^docker exec (-\w+ )*boutique ls\b.*html/) },
          { label: "Tu as lu un fichier, dans la boîte", done: typed(/^docker exec (-\w+ )*boutique cat .*\.(txt|html)/) },
        ],
        hints: ["`docker logs boutique`", `\`docker exec boutique ls ${SITE}\``, `\`docker exec boutique cat ${SITE}/promo.txt\``],
        solution: ["docker logs boutique", `docker exec boutique ls ${SITE}`, `docker exec boutique cat ${SITE}/promo.txt`],
        win: "Le journal montrait même un 404 : quelqu’un a cherché `/panier`, qui n’existe pas. `docker logs` et `docker exec` sont tes deux yeux : l’un écoute, l’autre regarde.",
      },
      {
        id: "docker-2-4",
        title: "Une seule porte, deux boîtes",
        text: ["`web` occupe déjà la porte 8080. Lance un deuxième conteneur nginx, nommé `journal`, en essayant la même porte. Lis l’erreur.", "Puis fais-le marcher derrière la porte 8081."],
        start: () => start({}, "docker run -d --name web -p 8080:80 nginx"),
        goals: [
          { label: "Tu as lu l’erreur de la porte déjà prise", done: ({ s, trail }) => up(s, "journal") || trail.some((t) => box(t, "journal")?.ports.some((p) => p.out === 8080)) },
          { label: "journal répond derrière la porte 8081", done: ({ s }) => up(s, "journal") && !!visit(s, 8081) },
          { label: "web répond toujours derrière la porte 8080", done: ({ s, lines }) => lines.length > 0 && up(s, "web") && !!visit(s, 8080) },
        ],
        hints: ["`docker run -d --name journal -p 8080:80 nginx` échoue : « port is already allocated ».", "La boîte `journal` a quand même été créée. Supprime-la avant de recommencer : `docker rm journal`.", "Seul le numéro de gauche change : `-p 8081:80`."],
        solution: ["docker run -d --name journal -p 8080:80 nginx", "docker rm journal", "docker run -d --name journal -p 8081:80 nginx"],
        win: "À l’intérieur, les deux nginx écoutent la même porte 80 sans se gêner : chacun est dans sa boîte. Dehors, il faut une porte différente pour chacun.",
      },
      {
        id: "docker-2-5",
        title: "Ta page, dans leur boîte",
        text: [`Ta page est dans le dossier \`site\`. Lance \`nginx\` avec le nom \`web\` sur la porte 8080, en branchant ce dossier à la place de \`${SITE}\`.`, "Ensuite, le prix change : ouvre `site/index.html` avec `nano` et passe les mangues à 250 FCFA. Demande la page : rien à relancer."],
        start: () => start({ files: { "site/index.html": "<h1>Chez Maman Albertine</h1>\n<p>Mangues : 200 FCFA</p>" } }),
        goals: [
          { label: "Le site montre ta page", done: ({ trail }) => trail.some((t) => /Albertine/.test(visit(t, 8080))) },
          { label: "Le nouveau prix est en ligne", done: ({ s }) => up(s, "web") && /250/.test(visit(s, 8080)) },
        ],
        hints: [`L’option \`-v\` relie un dossier d’ici à un dossier de là-bas : \`-v ./site:${SITE}\`.`, `\`docker run -d --name web -p 8080:80 -v ./site:${SITE} nginx\``, "`nano site/index.html`, change 200 en 250, enregistre, puis `curl http://localhost:8080`."],
        solution: [`docker run -d --name web -p 8080:80 -v ./site:${SITE} nginx`, "curl http://localhost:8080", writeLine(`${H}/site/index.html`, "<h1>Chez Maman Albertine</h1>\n<p>Mangues : 250 FCFA</p>"), "curl http://localhost:8080"],
        win: "La boîte lit directement ton dossier. C’est parfait pour travailler : tu modifies, tu recharges. Pour mettre en ligne, on fera mieux : la page sera dans l’image.",
      },
      {
        id: "docker-2-6",
        title: "Une boîte n’a pas de mémoire",
        text: ["`redis` est une petite base de données très rapide. Lance-la avec le nom `carnet` et un volume `notes` branché sur `/data`. Note qu’il reste 12 mangues : `docker exec carnet redis-cli set mangues 12`.", "Arrête la boîte, supprime-la, refais-la avec le même volume, et demande le nombre de mangues."],
        start: () => start({}),
        goals: [
          { label: "12 mangues sont notées dans le volume notes", done: ({ s }) => saved(s, "notes", "mangues") === 12 },
          { label: "Tu as supprimé puis recréé carnet", done: ({ s, trail }) => { const a = trail.findIndex((t) => saved(t, "notes", "mangues") === 12), b = a < 0 ? -1 : trail.findIndex((t, i) => i > a && !box(t, "carnet")); return b > 0 && up(s, "carnet"); } },
          { label: "La nouvelle boîte se souvient", done: (c) => { const gone = c.trail.findIndex((t, i) => i > 0 && !!box(c.trail[i - 1], "carnet") && !box(t, "carnet")); return gone > 0 && c.lines.slice(gone).some((l, i) => /redis-cli get mangues/i.test(l) && c.trail[gone + i + 1].code === 0) && saved(c.s, "notes", "mangues") === 12; } },
        ],
        hints: ["`docker run -d --name carnet -v notes:/data redis`. Un nom sans barre oblique, comme `notes`, désigne un volume.", "`docker stop carnet` laisse à redis le temps de tout écrire. Puis `docker rm carnet`, et exactement la même commande `docker run`.", "`docker exec carnet redis-cli get mangues`"],
        solution: ["docker run -d --name carnet -v notes:/data redis", "docker exec carnet redis-cli set mangues 12", "docker stop carnet", "docker rm carnet", "docker run -d --name carnet -v notes:/data redis", "docker exec carnet redis-cli get mangues"],
        win: "Refais l’essai sans `-v` un jour : les mangues disparaissent. La règle d’or : la boîte se jette, le volume se garde.",
      },
    ],
  },
  {
    id: "docker-3",
    emoji: "📜",
    title: "La recette : le Dockerfile",
    intro: [
      "Jusqu’ici, tu as utilisé les images des autres. Pour ta propre application, tu écris la recette : un fichier nommé `Dockerfile`, sans extension, lu de haut en bas.",
      "`FROM` choisit la base, `WORKDIR` le dossier de travail, `COPY` apporte tes fichiers, `RUN` lance une commande pendant la fabrication, et `CMD` dit quoi lancer quand la boîte démarre.",
      "`docker build -t boutique .` suit la recette et range l’image sous le nom `boutique`. Le point final compte : il veut dire « avec les fichiers du dossier où je suis ». Change un fichier, et il faut reconstruire : l’image est une photo, pas un miroir.",
    ],
    real: "C’est une recette de saka-saka : la marmite, les ingrédients, les étapes, puis « servir chaud ». Avec la même recette, on obtient le même plat à Brazzaville, à Dolisie et sur un serveur en Europe.",
    commands: [
      ["nano Dockerfile", "écrire la recette"],
      ["docker build -t boutique .", "fabriquer l’image (n’oublie pas le point)"],
      ["docker run -d --name nom -p 8080:5000 image", "lancer ton image"],
      ["docker logs nom", "pourquoi elle ne démarre pas ?"],
      ["docker rm -f nom", "enlever l’ancienne boîte avant de relancer"],
      ["docker history boutique", "les couches de l’image, et leur poids"],
    ],
    missions: [
      {
        id: "docker-3-1",
        title: "Deux lignes suffisent",
        text: ["Tu es dans le dossier `boutique`, avec une page `index.html`. Écris un `Dockerfile` : la base est `nginx`, et la page doit être copiée dans `/usr/share/nginx/html/`.", "Construis l’image `boutique`, puis lance-la sur la porte 8080."],
        start: () => start({ files: { "boutique/index.html": "<h1>Chez Maman Albertine</h1>" } }, enter),
        goals: [
          { label: "L’image boutique contient ta page", done: ({ s }) => /Albertine/.test(image(s, "boutique")?.files[`${SITE}/index.html`] ?? "") },
          { label: "Un conteneur la montre sur la porte 8080", done: ({ s }) => /Albertine/.test(visit(s, 8080)) && dockerOf(s).boxes.some((b) => b.status === "running" && b.ref.startsWith("boutique")) },
        ],
        hints: ["Ouvre l’éditeur avec `nano Dockerfile`.", `Deux lignes : \`FROM nginx\`, puis \`COPY index.html ${SITE}/\`.`, "`docker build -t boutique .`, puis `docker run -d --name site -p 8080:80 boutique`."],
        solution: [writeLine(`${H}/boutique/Dockerfile`, `FROM nginx\nCOPY index.html ${SITE}/\n`), "docker build -t boutique .", "docker run -d --name site -p 8080:80 boutique", "curl http://localhost:8080"],
        win: "Ta page voyage maintenant avec son serveur web, dans une seule image. Pas besoin de `CMD` ici : l’image nginx sait déjà quoi lancer.",
      },
      {
        id: "docker-3-2",
        title: "La boutique en Python",
        text: ["Voici le vrai programme : `app.py`, et `requirements.txt`, la liste de ses paquets. Écris la recette complète : base `python:3.12-slim`, dossier de travail `/app`, copie des fichiers, installation des paquets, puis le lancement de `app.py`.", "Le programme écoute la porte 5000. Fais-le répondre sur la porte 8080 de ton ordinateur."],
        start: () => start({ files: { "boutique/app.py": APP, "boutique/requirements.txt": "flask\n" } }, enter),
        goals: [
          { label: "L’image boutique a Python et Flask", done: ({ s }) => !!image(s, "boutique")?.pkgs.includes("flask") },
          { label: "La boutique répond sur la porte 8080", done: ({ s }) => /Albertine/.test(visit(s, 8080)) },
        ],
        hints: ["Dans l’ordre : `FROM python:3.12-slim`, `WORKDIR /app`, `COPY . .`, `RUN pip install -r requirements.txt`, `CMD [\"python\", \"app.py\"]`.", "`COPY . .` veut dire : tout ce qui est ici, vers le dossier de travail de l’image.", "À droite, la porte de la boîte : `docker run -d --name site -p 8080:5000 boutique`."],
        solution: [writeLine(`${H}/boutique/Dockerfile`, RECIPE), "docker build -t boutique .", "docker run -d --name site -p 8080:5000 boutique", "curl http://localhost:8080"],
        win: "Te souviens-tu de `No module named 'flask'` ? C’est fini. Flask est dans l’image, avec la bonne version de Python. Elle marchera pareil partout.",
      },
      {
        id: "docker-3-3",
        title: "Démarrée, puis morte",
        text: ["Junior a écrit cette recette et lancé le conteneur `site`. Mais `docker ps` ne montre rien ! Trouve la boîte, lis son journal, corrige la cause, reconstruis et relance.", "La boutique doit répondre sur la porte 8080."],
        start: () => start({ files: { "boutique/app.py": APP, "boutique/requirements.txt": "requests\n", "boutique/Dockerfile": RECIPE } }, enter, "docker build -t boutique .", "docker run -d --name site -p 8080:5000 boutique"),
        goals: [
          { label: "Tu as lu le journal de la boîte arrêtée", done: typed(/^docker logs/) },
          { label: "La boutique répond sur la porte 8080", done: ({ s }) => /Albertine/.test(visit(s, 8080)) },
        ],
        hints: ["`docker ps -a` montre `Exited (1)` : le programme a planté. `docker logs site` dit pourquoi.", "Il manque un paquet dans la liste : ouvre `requirements.txt` et ajoute une ligne `flask`.", "`docker build -t boutique .`, `docker rm site`, puis `docker run -d --name site -p 8080:5000 boutique`."],
        solution: ["docker ps -a", "docker logs site", writeLine(`${H}/boutique/requirements.txt`, "requests\nflask\n"), "docker build -t boutique .", "docker rm site", "docker run -d --name site -p 8080:5000 boutique", "curl http://localhost:8080"],
        win: "Une boîte vit aussi longtemps que son programme. S’il plante, elle s’arrête : ce n’est pas Docker qui est cassé. Le réflexe : `ps -a`, puis `logs`.",
      },
      {
        id: "docker-3-4",
        title: "Elle tourne, mais personne n’entre",
        text: ["Cette fois, le conteneur `site` tourne vraiment. Pourtant `curl http://localhost:8080` échoue.", "Lis son journal : sur quelle adresse le programme écoute-t-il ? Corrige `app.py`, puis reconstruis et relance."],
        start: () => start({ files: { "boutique/app.py": appWith("<h1>Chez Maman Albertine</h1>", "127.0.0.1"), "boutique/requirements.txt": "flask\n", "boutique/Dockerfile": RECIPE } }, enter, "docker build -t boutique .", "docker run -d --name site -p 8080:5000 boutique"),
        goals: [{ label: "La boutique répond sur la porte 8080", done: ({ s }) => /Albertine/.test(visit(s, 8080)) }],
        hints: ["Le journal dit `Running on http://127.0.0.1:5000`. Dans une boîte, 127.0.0.1 veut dire « la boîte elle-même » : le programme n’écoute que lui.", "`0.0.0.0` veut dire « tout le monde ». Dans `app.py`, change `host=\"127.0.0.1\"` en `host=\"0.0.0.0\"`.", "Puis `docker build -t boutique .`, `docker rm -f site`, et la même commande `docker run` qu’avant."],
        solution: ["docker logs site", writeLine(`${H}/boutique/app.py`, appWith("<h1>Chez Maman Albertine</h1>")), "docker build -t boutique .", "docker rm -f site", "docker run -d --name site -p 8080:5000 boutique", "curl http://localhost:8080"],
        win: "C’est l’un des pièges les plus fréquents avec Docker, et beaucoup de gens y perdent une journée. Tu le reconnaîtras en une minute.",
      },
      {
        id: "docker-3-5",
        title: "Ne pas tout recommencer",
        text: ["Docker garde chaque étape en mémoire. Si rien n’a changé jusque-là, il écrit `CACHED` et passe. Mais ici, changer une lettre dans `app.py` réinstalle tous les paquets : 24 secondes à chaque fois !", "Change l’ordre de la recette : copie d’abord `requirements.txt` seul, installe, puis copie le reste. Construis, change le prix dans `app.py`, et construis encore : l’installation doit être `CACHED`."],
        start: () => start({ files: { "boutique/app.py": APP, "boutique/requirements.txt": "flask\n", "boutique/Dockerfile": 'FROM python:3.12-slim\nWORKDIR /app\nCOPY . .\nRUN pip install -r requirements.txt\nCMD ["python", "app.py"]\n' } }, enter, "docker build -t boutique ."),
        goals: [
          { label: "app.py a changé", done: ({ s }) => (textAt(s, `${H}/boutique/app.py`) ?? "") !== APP },
          { label: "La nouvelle image contient le nouveau app.py", done: ({ s }) => (textAt(s, `${H}/boutique/app.py`) ?? "") !== APP && image(s, "boutique")?.files["/app/app.py"] === textAt(s, `${H}/boutique/app.py`) },
          { label: "Les paquets n’ont pas été réinstallés", done: ({ s }) => { const l = image(s, "boutique")?.layers ?? [], pip = l.findIndex((x) => /^RUN .*pip/.test(x.text)); return pip > 0 && l[pip].cached && l.slice(pip + 1).some((x) => x.text.startsWith("COPY") && !x.cached); } },
        ],
        hints: ["Une étape modifiée oblige à refaire toutes celles qui suivent. Il faut donc mettre en haut ce qui change rarement.", "`COPY requirements.txt .`, puis `RUN pip install -r requirements.txt`, puis `COPY . .`.", "Construis une première fois, change le prix avec `nano app.py`, puis construis une deuxième fois."],
        solution: [writeLine(`${H}/boutique/Dockerfile`, RECIPE), "docker build -t boutique .", writeLine(`${H}/boutique/app.py`, APP.replace("200", "250")), "docker build -t boutique ."],
        win: "Une ligne déplacée, et chaque construction passe de 24 secondes à une. Sur une journée de travail, tu viens de gagner une pause entière.",
      },
      {
        id: "docker-3-6",
        title: "Légère et discrète",
        text: ["Une intelligence artificielle a écrit cette recette. Elle marche, mais elle a trois défauts : l’image pèse plus d’un gigaoctet, le fichier secret `.env` est copié dedans, et le programme tourne avec tous les pouvoirs (`root`).", "Corrige les trois, et reconstruis `boutique`."],
        start: () => start({ files: { "boutique/app.py": APP, "boutique/requirements.txt": "flask\n", "boutique/.env": "MOT_DE_PASSE=mangue-bien-mure\n", "boutique/Dockerfile": RECIPE.replace("-slim", "") } }, enter, "docker build -t boutique ."),
        goals: [
          { label: "L’image pèse moins de 300 Mo", done: ({ s }) => (image(s, "boutique")?.mb ?? 9999) < 300 },
          { label: "Le fichier .env n’est pas dans l’image", done: ({ s }) => !!image(s, "boutique") && !Object.keys(image(s, "boutique")!.files).some((p) => p.endsWith("/.env")) },
          { label: "Le programme ne tourne pas en root", done: ({ s }) => !!image(s, "boutique") && image(s, "boutique")!.user !== "root" && image(s, "boutique")!.users.includes(image(s, "boutique")!.user) },
          { label: "La boutique démarre toujours", done: ({ s, lines }) => lines.length > 0 && /Albertine/.test(visit(run(s, "docker run -d --name verif-kya -p 9999:5000 boutique").state, 9999)) },
        ],
        hints: ["La base `python:3.12-slim` contient seulement le nécessaire.", "Crée un fichier `.dockerignore` avec une ligne : `.env`. Docker ignore alors ce fichier pendant `COPY`.", "Avant `CMD`, ajoute `RUN useradd kya`, puis `USER kya`."],
        solution: [writeLine(`${H}/boutique/.dockerignore`, ".env\n"), writeLine(`${H}/boutique/Dockerfile`, RECIPE.replace("CMD", "RUN useradd kya\nUSER kya\nCMD")), "docker build -t boutique .", "docker images", "docker run --rm boutique ls -a"],
        win: "Une image se partage : tout ce qui est dedans peut être lu par celui qui la reçoit. Vérifie toujours ce que tu y mets, surtout quand la recette ne vient pas de toi.",
      },
    ],
  },
  {
    id: "docker-4",
    emoji: "🧩",
    title: "Plusieurs boîtes ensemble",
    intro: [
      "Une vraie application a plusieurs programmes : le site, la base de données… La règle est simple : un programme par boîte. On peut alors changer l’un sans toucher à l’autre.",
      "Pour se parler, les boîtes doivent être sur un même réseau. Elles s’appellent alors par leur nom : le site joint la base à l’adresse `base`. Jamais `localhost`, qui veut dire « moi-même ».",
      "Taper cinq commandes à chaque fois, c’est long, et on se trompe. Compose décrit tout dans un fichier, `compose.yaml`, et une seule commande met tout en marche : `docker compose up -d`.",
    ],
    real: "Une boutique du marché a une vendeuse et un magasinier. Chacun son métier, chacun sa place, mais ils travaillent dans la même allée et s’appellent par leur nom.",
    commands: [
      ["docker network create marche", "créer un réseau"],
      ["docker compose up -d", "mettre en marche ce que décrit compose.yaml"],
      ["docker compose up -d --build", "pareil, en reconstruisant tes images"],
      ["docker compose ps", "l’état des services"],
      ["docker compose logs nom", "le journal d’un service"],
      ["docker compose down", "tout enlever, sauf les volumes"],
    ],
    missions: [
      {
        id: "docker-4-1",
        title: "Se parler par son nom",
        text: ["L’image `boutique` est prête. Elle compte ses visites dans une base `redis`, dont elle lit l’adresse dans la variable `BASE`.", "Crée un réseau `marche`. Lance dessus un conteneur `redis` nommé `base`, puis la boutique sur la porte 8080, avec `-e BASE=base`. Demande la page deux fois."],
        start: () => start({ files: project(COUNTER) }, enter, "docker build -t boutique ."),
        goals: [
          { label: "base tourne sur le réseau marche", done: ({ s }) => up(s, "base") && box(s, "base")!.nets.includes("marche") },
          { label: "La boutique compte ses visites", done: ({ s }) => /Visite n° \d/.test(visit(s, 8080)) },
          { label: "Deux visites au moins", done: ({ s }) => Number(/Visite n° (\d+)/.exec(visit(s, 8080))?.[1] ?? 0) > 2 },
        ],
        hints: ["`docker network create marche`", "`docker run -d --name base --network marche redis`", "`docker run -d --name site --network marche -p 8080:5000 -e BASE=base boutique`", "Une erreur 500 ? `docker logs site` te dira quelle adresse la boutique a essayée."],
        solution: ["docker network create marche", "docker run -d --name base --network marche redis", "docker run -d --name site --network marche -p 8080:5000 -e BASE=base boutique", "curl http://localhost:8080", "curl http://localhost:8080"],
        win: "La base n’a pas de `-p` : personne ne peut l’appeler du dehors, seulement la boutique. C’est exactement ce qu’on veut pour une base de données.",
      },
      {
        id: "docker-4-2",
        title: "Tout dans un fichier",
        text: ["Écris maintenant `compose.yaml` avec deux services. `site` : construit avec le dossier courant (`build: .`), porte `8080:5000`, et `BASE: base` dans `environment`. `base` : l’image `redis:7`.", "Mets tout en marche d’une seule commande."],
        start: () => start({ files: project(COUNTER) }, enter),
        goals: [
          { label: "Compose fait tourner site et base", done: ({ s }) => ["site", "base"].every((n) => dockerOf(s).boxes.some((b) => b.of?.service === n && b.status === "running")) },
          { label: "La boutique compte ses visites sur la porte 8080", done: ({ s }) => /Visite n° \d/.test(visit(s, 8080)) },
        ],
        hints: ["Le décalage compte, toujours avec des espaces : `services:`, puis `site:` décalé de deux espaces, puis `build: .` décalé de quatre.", "Les portes sont une liste, avec un tiret : `- \"8080:5000\"`. L’environnement s’écrit `BASE: base`.", "`docker compose up -d`. Pas besoin de réseau : Compose en crée un tout seul."],
        solution: [writeLine(`${H}/boutique/compose.yaml`, COMPOSE), "docker compose up -d", "docker compose ps", "curl http://localhost:8080"],
        win: "Quatre commandes à retenir sont devenues un fichier à relire. Il se garde avec le code (dans Git, la partie suivante) : n’importe qui peut lancer ton projet en une ligne.",
      },
      {
        id: "docker-4-3",
        title: "Garder le compte",
        text: ["La boutique tourne, mais `docker compose down` efface les visites avec la boîte `base`. Ajoute un volume `donnees` branché sur `/data` du service `base`, et déclare-le en bas du fichier.", "Remets en marche, visite la page, puis fais `docker compose down` et `docker compose up -d` : le compte doit continuer."],
        start: () => start({ files: project(COUNTER, { "boutique/compose.yaml": COMPOSE }) }, enter, "docker compose up -d", "curl localhost:8080"),
        goals: [
          { label: "Les visites sont gardées dans le volume", done: ({ s }) => saved(s, "boutique_donnees", "visites") > 0 },
          { label: "Le compte a survécu à docker compose down", done: ({ s, lines, trail }) => lines.some((l, i) => /^docker compose down$/.test(l.trim()) && saved(trail[i], "boutique_donnees", "visites") > 0 && saved(s, "boutique_donnees", "visites") >= saved(trail[i], "boutique_donnees", "visites")) && /Visite n°/.test(visit(s, 8080)) },
        ],
        hints: ["Sous `base:`, ajoute `volumes:` puis `- donnees:/data`, avec le tiret.", "Tout en bas, sans décalage : `volumes:`, puis `donnees:` décalé de deux espaces.", "`docker compose up -d`, `curl http://localhost:8080`, `docker compose down`, `docker compose up -d`, et encore `curl`."],
        solution: [writeLine(`${H}/boutique/compose.yaml`, KEPT), "docker compose up -d", "curl http://localhost:8080", "docker compose down", "docker compose up -d", "curl http://localhost:8080"],
        win: "Attention à une seule lettre : `docker compose down -v` efface aussi les volumes. Sur un vrai serveur, cette petite option a déjà fait pleurer beaucoup de monde.",
      },
      {
        id: "docker-4-4",
        title: "Le mot de passe n’a rien à faire là",
        text: ["Le mot de passe est écrit en clair dans `compose.yaml`, un fichier que toute l’équipe partage dans Git, l’outil de la partie suivante.", "Range-le dans un fichier `.env`, sous la forme `MOT_DE_PASSE=…`, et écris `${MOT_DE_PASSE}` à sa place dans `compose.yaml`. Ajoute `.env` au fichier `.gitignore`, la liste de ce que Git ne doit pas partager, puis mets tout en marche."],
        start: () => start({ files: project(LOCKED, { "boutique/compose.yaml": COMPOSE.replace("      BASE: base\n", "      BASE: base\n      MOT_DE_PASSE: mangue-bien-mure\n") }) }, enter),
        goals: [
          { label: "compose.yaml ne montre plus le secret", done: ({ s }) => { const t = textAt(s, `${H}/boutique/compose.yaml`) ?? ""; return !t.includes("mangue-bien-mure") && /\$\{MOT_DE_PASSE/.test(t); } },
          { label: "Le site reçoit quand même son mot de passe", done: ({ s }) => dockerOf(s).boxes.some((b) => b.of?.service === "site" && b.status === "running" && b.env.MOT_DE_PASSE === "mangue-bien-mure") },
          { label: "Git ignore le fichier .env", done: ({ s }) => (textAt(s, `${H}/boutique/.gitignore`) ?? "").split("\n").some((l) => /^\/?\.env\s*$/.test(l)) },
        ],
        hints: ["`nano .env`, puis une seule ligne : `MOT_DE_PASSE=mangue-bien-mure`.", "Dans `compose.yaml` : `MOT_DE_PASSE: ${MOT_DE_PASSE}`. Compose lit `.env` tout seul.", "`echo .env > .gitignore`, puis `docker compose up -d`."],
        solution: [writeLine(`${H}/boutique/.env`, "MOT_DE_PASSE=mangue-bien-mure\n"), writeLine(`${H}/boutique/compose.yaml`, COMPOSE.replace("      BASE: base\n", "      BASE: base\n      MOT_DE_PASSE: ${MOT_DE_PASSE}\n")), "echo .env > .gitignore", "docker compose up -d", "docker compose ps"],
        win: "Le code se partage, le secret reste. Et si un mot de passe a déjà été envoyé dans Git un jour, l’effacer ne suffit pas : il faut en changer, car l’historique s’en souvient.",
      },
      {
        id: "docker-4-5",
        title: "Trois erreurs dans un fichier",
        text: ["Junior a écrit ce `compose.yaml` et rien ne marche. Il y a trois erreurs. Corrige-les une par une, en lisant à chaque fois ce que Docker te dit.", "La boutique doit compter ses visites sur la porte 8080."],
        start: () => start({ files: project(COUNTER, { "boutique/compose.yaml": 'services:\n  site:\n    build: .\n      ports:\n      - "5000:8080"\n    environment:\n      BASE: localhost\n  base:\n    image: redis:7\n' }) }, enter),
        goals: [
          { label: "Le fichier se lit sans erreur", done: ({ s }) => run(s, `docker compose -f ${H}/boutique/compose.yaml config`).state.code === 0 },
          { label: "La boutique compte ses visites sur la porte 8080", done: ({ s }) => /Visite n° \d/.test(visit(s, 8080)) },
        ],
        hints: ["`docker compose config` vérifie le fichier. La ligne 4, `ports:`, est trop à droite : aligne-la avec `build`.", "Les portes sont à l’envers. À gauche, celle de ton ordinateur ; à droite, celle du programme : `8080:5000`.", "Erreur 500 ? `docker compose logs site`. Pour le site, `localhost` est sa propre boîte : la base s’appelle `base`."],
        solution: ["docker compose config", writeLine(`${H}/boutique/compose.yaml`, COMPOSE), "docker compose up -d", "curl http://localhost:8080"],
        win: "Un décalage, des portes inversées, un `localhost` de trop : les trois erreurs les plus courantes de Compose. Les messages t’ont guidé à chaque fois.",
      },
    ],
  },
  {
    id: "docker-5",
    emoji: "⛵",
    title: "Kubernetes, à la découverte",
    intro: [
      "Compose s’occupe d’un seul ordinateur. Et s’il tombe en panne ? Et si dix mille personnes arrivent d’un coup ? Les grandes entreprises utilisent plusieurs serveurs, et un chef d’orchestre pour les diriger : Kubernetes.",
      "On ne lui dit pas quoi faire, on lui décrit ce qu’on veut : « je veux trois copies de la boutique, tout le temps ». Il s’en occupe, jour et nuit. Une copie qui tourne s’appelle un pod, la demande s’appelle un déploiement, et le service est l’adresse unique devant toutes les copies.",
      "Ce chapitre est une découverte. Pour ton premier site, Compose suffit largement. Mais tu sauras de quoi parlent les offres d’emploi.",
    ],
    real: "Le chef d’un restaurant demande « trois serveurs en salle ». Si l’un rentre chez lui malade, un autre le remplace. Les clients, eux, n’ont rien remarqué.",
    commands: [
      ["kubectl get pods", "les copies qui tournent"],
      ["kubectl get deployments", "ce qui a été demandé"],
      ["kubectl delete pod nom", "supprimer une copie"],
      ["kubectl scale deployment boutique --replicas=3", "changer le nombre de copies"],
      ["kubectl apply -f fichier", "appliquer ce qu’un fichier décrit"],
      ["kubectl rollout undo deployment/boutique", "revenir à la version d’avant"],
    ],
    missions: [
      {
        id: "docker-5-1",
        title: "La copie qui revient toujours",
        text: ["Une grappe de trois serveurs fait tourner la boutique. Regarde ses pods.", "Puis joue la panne : supprime l’un des pods, et regarde à nouveau."],
        start: () => grappe("1.0"),
        goals: [
          { label: "Tu as regardé les pods", done: typed(/^kubectl get (pods?|po|all)\b/) },
          { label: "Tu as supprimé un pod", done: typed(/^kubectl delete pods?[ /]/) },
          { label: "Kubernetes en a remis un : il y en a toujours deux", done: ({ s, lines }) => lines.some((l) => /^kubectl delete/.test(l.trim())) && healthy(s) === 2 },
        ],
        hints: ["`kubectl get pods` montre leurs noms. Ils finissent par des lettres au hasard.", "Copie un nom entier : `kubectl delete pod boutique-…`. La touche Tab peut le compléter pour toi.", "Encore `kubectl get pods` : l’un des noms est nouveau."],
        solution: ["kubectl get nodes", "kubectl get pods", `kubectl delete pod ${pods(grappe("1.0"))[0].name}`, "kubectl get pods"],
        win: "Tu as demandé deux copies : Kubernetes en garde deux, quoi qu’il arrive. Pas de réveil en pleine nuit pour relancer un programme.",
      },
      {
        id: "docker-5-2",
        title: "C’est la fête du 15 août",
        text: ["Tout le monde commande en même temps ! Passe la boutique à 5 copies.", "Puis demande plusieurs fois la page `http://localhost:30080` : regarde bien qui te répond."],
        start: () => grappe("1.0"),
        goals: [
          { label: "5 copies tournent", done: ({ s }) => healthy(s) === 5 },
          { label: "Tu as vu plusieurs copies répondre", done: ({ lines, trail }) => lines.filter((l, i) => /^curl .*:30080/.test(l.trim()) && healthy(trail[i]) > 1).length >= 2 },
        ],
        hints: ["`kubectl scale deployment boutique --replicas=5`", "`curl http://localhost:30080`, au moins deux fois. La flèche ↑ rappelle ta dernière commande."],
        solution: ["kubectl scale deployment boutique --replicas=5", "kubectl get pods", "curl http://localhost:30080", "curl http://localhost:30080", "curl http://localhost:30080"],
        win: "Une seule adresse, et le travail se partage entre les copies. Ça marche parce que la boutique ne garde rien dans sa boîte : les commandes sont dans la base.",
      },
      {
        id: "docker-5-3",
        title: "Décrire, puis appliquer",
        text: ["La grappe est vide. Deux fichiers t’attendent : `boutique.yaml` décrit le déploiement, `service.yaml` l’adresse. Lis-les : tu en reconnais déjà une bonne partie.", "Dans `boutique.yaml`, demande 3 copies au lieu d’une. Applique les deux fichiers, puis visite `http://localhost:30080`."],
        start: () => grappe(null),
        goals: [
          { label: "3 copies de la boutique tournent", done: ({ s }) => healthy(s) === 3 },
          { label: "La boutique répond sur la porte 30080", done: ({ s }) => /Boutique/.test(visit(s, 30080)) },
        ],
        hints: ["`nano boutique.yaml`, et change `replicas: 1` en `replicas: 3`.", "`kubectl apply -f boutique.yaml`, puis `kubectl apply -f service.yaml`.", "`kubectl get pods`, puis `curl http://localhost:30080`."],
        solution: ["cat boutique.yaml", writeLine(`${H}/boutique.yaml`, manifest(3)), "kubectl apply -f boutique.yaml", "kubectl apply -f service.yaml", "kubectl get pods", "curl http://localhost:30080"],
        win: "Applique le même fichier une deuxième fois : « unchanged ». Il décrit un résultat, pas des étapes. On peut donc l’appliquer cent fois sans danger.",
      },
      {
        id: "docker-5-4",
        title: "Une mauvaise version, sans panne",
        text: [`La boutique tourne en version 1.1. Passe à la 1.2 : \`kubectl set image deployment/boutique boutique=${SHOP}:1.2\`.`, "Regarde les pods : quelque chose cloche. Visite quand même la page `http://localhost:30080`. Puis reviens à la version d’avant."],
        start: () => grappe("1.1", 3),
        goals: [
          { label: "Tu as essayé la version 1.2", done: ({ trail }) => trail.some((t) => dockerOf(t).kube!.deps[0]?.ref.endsWith(":1.2")) },
          { label: "Tu as vu ce qui n’allait pas", done: ({ lines, trail }) => lines.some((l, i) => /^kubectl (get (pods?|po|all)|describe|logs|rollout status)/.test(l.trim()) && pods(trail[i]).some((p) => p.status !== "Running")) },
          { label: "La version 1.1 est de retour, en 3 copies", done: ({ s, trail }) => trail.length > 1 && trail.some((t) => dockerOf(t).kube!.deps[0]?.ref.endsWith(":1.2")) && healthy(s, "1.1") === 3 && pods(s).length === 3 },
        ],
        hints: ["Après la mise à jour, `kubectl get pods` montre un pod en `CrashLoopBackOff` : il plante, on le relance, il replante.", "`kubectl logs` suivi du nom de ce pod dit pourquoi. Les trois anciens, eux, répondent toujours.", "`kubectl rollout undo deployment/boutique`"],
        solution: [`kubectl set image deployment/boutique boutique=${SHOP}:1.2`, "kubectl get pods", "curl http://localhost:30080", "kubectl rollout undo deployment/boutique", "kubectl get pods"],
        win: "La nouvelle version plantait, et aucun client ne l’a su : Kubernetes n’enlève les anciennes copies que lorsque les nouvelles sont en bonne santé. Et revenir en arrière prend une ligne.",
      },
    ],
  },
  {
    id: "docker-6",
    emoji: "🥭",
    title: "Projet : la boutique en ligne",
    intro: [
      "Cette fois, tu fais tout. Le chemin est toujours le même : construire l’image sur ton ordinateur, l’envoyer dans un registre, la récupérer sur le serveur, la lancer.",
      `Un registre est un entrepôt d’images. Le nôtre s’appelle \`${REGISTRY}\`. Le nom complet d’une image dit où elle habite : \`${SHOP}:1.0\`, c’est le registre, puis l’équipe, puis le nom, puis la version.`,
      "Donne toujours un numéro de version. Avec `latest`, personne ne sait ce qui tourne vraiment, et revenir en arrière devient impossible.",
    ],
    real: "Maman Albertine prépare ses confitures à la maison, colle une étiquette avec la date, les dépose au dépôt, et le magasin vient les chercher. Si un lot est mauvais, l’étiquette permet de revenir au précédent.",
    commands: [
      [`docker build -t ${SHOP}:1.0 .`, "construire, avec son nom complet et sa version"],
      [`docker push ${SHOP}:1.0`, "envoyer dans le registre"],
      ["ssh kya@serveur", "aller sur le serveur"],
      ["docker compose up -d", "mettre en marche, ou à jour"],
      ["docker compose ps", "tout va bien ?"],
      ["docker compose logs nom", "sinon, pourquoi ?"],
    ],
    missions: [
      {
        id: "docker-6-1",
        title: "À l’entrepôt",
        text: [`Le code de la boutique est prêt, avec sa recette. Construis l’image \`${SHOP}:1.0\` et envoie-la dans le registre.`],
        start: () => start({ files: project(V10) }, enter),
        goals: [{ label: "La version 1.0 est dans le registre", done: ({ s }) => !!s.hub?.[`${SHOP}:1.0`]?.files["/app/app.py"]?.includes("Albertine") }],
        hints: [`\`docker build -t ${SHOP}:1.0 .\``, `\`docker push ${SHOP}:1.0\``, "Tu as déjà construit une image avec un autre nom ? `docker tag ancien nouveau` lui en donne un deuxième."],
        solution: [`docker build -t ${SHOP}:1.0 .`, `docker push ${SHOP}:1.0`],
        win: "Ton image est dans l’entrepôt. N’importe quel serveur autorisé peut la prendre, sans le code, sans Python, sans rien installer.",
      },
      {
        id: "docker-6-2",
        title: "Le grand jour",
        text: ["`compose.yaml` est prêt sur ton ordinateur, mais il manque une chose : si le serveur redémarre, la boutique reste éteinte. Ajoute `restart: unless-stopped` aux deux services.", "Copie le fichier dans le dossier `boutique` du serveur, connecte-toi, et mets tout en marche. Enfin, vérifie depuis ton ordinateur : `curl http://serveur`."],
        start: () => { const s = start({ files: { "boutique/compose.yaml": online("1.0", false) }, hub: { [`${SHOP}:1.0`]: shop(V10) } }); s.machines.serveur.fs[`${H}/boutique`] = folder(); return replay(s, [enter]); },
        goals: [
          { label: "Site et base tournent sur le serveur", done: ({ s }) => ["site", "base"].every((n) => dockerOf(s, "serveur").boxes.some((b) => b.of?.service === n && b.status === "running")) },
          { label: "Ils redémarrent tout seuls", done: ({ s }) => { const b = dockerOf(s, "serveur").boxes; return b.length > 1 && b.every((x) => /^(unless-stopped|always)$/.test(x.restart)); } },
          { label: "Tu as vu le site depuis ton ordinateur", done: (c) => typed(/^curl (-I )?(http:\/\/)?serveur\/?(:80\/?)?$/, "pc")(c) && /Albertine/.test(visit(c.s, 80, "/", "serveur")) },
        ],
        hints: ["Dans `compose.yaml`, `restart: unless-stopped` se place au même niveau que `image`, une fois sous `site`, une fois sous `base`.", "`scp compose.yaml kya@serveur:boutique` copie le fichier.", "`ssh kya@serveur`, `cd boutique`, `docker compose up -d`, `exit`, puis `curl http://serveur`."],
        solution: [writeLine(`${H}/boutique/compose.yaml`, online("1.0")), "scp compose.yaml kya@serveur:boutique", "ssh kya@serveur", "cd boutique", "docker compose up -d", "docker compose ps", "exit", "curl http://serveur"],
        win: "La boutique est en ligne ! À savoir pour plus tard : Docker ouvre lui-même les portes de `-p`, sans passer par le pare-feu `ufw`. Ne publie donc jamais la porte d’une base de données.",
      },
      {
        id: "docker-6-3",
        title: "Une nouvelle version, zéro commande perdue",
        text: ["Le prix des mangues passe à 250 FCFA. Le nouveau code est déjà dans `app.py`. Construis et envoie la version 1.1.", "Sur le serveur, change le numéro dans `boutique/compose.yaml` et relance `docker compose up -d`. Les 42 commandes déjà reçues doivent rester."],
        start: () => { const s = start({ files: project(V11), server: { "boutique/compose.yaml": online("1.0") }, hub: { [`${SHOP}:1.0`]: shop(V10) } }, "ssh kya@serveur", enter, "docker compose up -d", "docker compose exec base redis-cli set commandes 42", "exit", enter); return s; },
        goals: [
          { label: "La version 1.1 est dans le registre", done: ({ s }) => !!s.hub?.[`${SHOP}:1.1`]?.files["/app/app.py"]?.includes("250") },
          { label: "Le serveur montre le nouveau prix", done: ({ s }) => /250 FCFA/.test(visit(s, 80, "/", "serveur")) },
          { label: "Les 42 commandes sont toujours là", done: ({ s, lines }) => lines.length > 0 && saved(s, "boutique_donnees", "commandes", "serveur") >= 42 },
        ],
        hints: [`Sur ton ordinateur : \`docker build -t ${SHOP}:1.1 .\`, puis \`docker push ${SHOP}:1.1\`.`, "Sur le serveur : `ssh kya@serveur`, `cd boutique`, `nano compose.yaml`, et change `:1.0` en `:1.1`.", "`docker compose up -d` ne refait que ce qui a changé : regarde, `base` reste en marche."],
        solution: [`docker build -t ${SHOP}:1.1 .`, `docker push ${SHOP}:1.1`, "ssh kya@serveur", "cd boutique", writeLine(`${H}/boutique/compose.yaml`, online("1.1")), "docker compose up -d", "curl http://localhost"],
        win: "C’est ça, un déploiement : construire, envoyer, changer un numéro, relancer. Les grandes équipes font pareil, plusieurs fois par jour, avec un robot qui tape les commandes.",
      },
      {
        id: "docker-6-4",
        title: "La boutique est tombée",
        text: ["Junior a mis la version 1.2 en ligne juste avant la fête, et le site ne répond plus. Maman Albertine compte sur toi. Tu es sur le serveur, dans le dossier `boutique`.", "Trouve la cause, et remets la boutique en marche. À toi de choisir comment. Une seule règle : ne perds pas les commandes."],
        start: () => start({ server: { "boutique/compose.yaml": online("1.1") }, hub: { [`${SHOP}:1.0`]: shop(V10), [`${SHOP}:1.1`]: shop(V11), [`${SHOP}:1.2`]: shop(V12) } }, "ssh kya@serveur", enter, "docker compose up -d", "docker compose exec base redis-cli set commandes 87", writeLine(`${H}/boutique/compose.yaml`, online("1.2")), "docker compose up -d"),
        goals: [
          { label: "Tu as cherché la cause", done: ({ lines }) => lines.some((l) => /^docker (compose )?logs\b/.test(l.trim())) },
          { label: "Le site répond de nouveau", done: ({ s }) => /Albertine/.test(visit(s, 80, "/", "serveur")) },
          { label: "Les 87 commandes sont toujours là", done: ({ s, lines }) => lines.length > 0 && saved(s, "boutique_donnees", "commandes", "serveur") >= 87 },
        ],
        hints: ["`docker compose ps` montre `Restarting` : le programme plante en boucle. `docker compose logs site` dit pourquoi.", "`KeyError: 'MONNAIE'` : la version 1.2 attend une variable qui n’existe pas. Deux solutions : la donner, ou revenir à la 1.1.", "Ajoute `MONNAIE: FCFA` sous `BASE: base` dans `compose.yaml`, ou remets `:1.1`. Puis `docker compose up -d`."],
        solution: ["docker compose ps", "docker compose logs site", writeLine(`${H}/boutique/compose.yaml`, online("1.2", true, "      MONNAIE: FCFA\n")), "docker compose up -d", "curl http://localhost"],
        win: "Quand un site est en panne, le bon réflexe est souvent de revenir d’abord à la version qui marche, puis de chercher tranquillement. Tu sais construire une application, la mettre en ligne, la mettre à jour et la sauver. Bravo.",
      },
    ],
  },
];

export const DOCKER_MISSIONS: LinuxMission[] = DOCKER_CHAPTERS.flatMap((c) => c.missions);
export const findDockerMission = (id: string) => DOCKER_MISSIONS.find((m) => m.id === id);

const VERBS = ["docker", "docker compose", "kubectl", "docker compose up -d", "docker compose down", "docker compose logs", "docker compose ps", "docker images", "docker logs", "docker exec", "docker build -t", "python3", "Dockerfile", "compose.yaml", "deployment", "nginx", "hello-world", "redis"];
/** Ce que Tab complète en plus : les conteneurs, les images, les volumes, les pods. */
export function dockerWords(s: LinuxState): string[] {
  const d = here(s).docker;
  return [...new Set([...(d ? [...d.boxes.map((b) => b.name), ...d.images.map((x) => x.ref.replace(/:latest$/, "")), ...Object.keys(d.volumes), ...d.nets, ...(d.kube?.pods.map((p) => p.name) ?? [])] : []), ...VERBS, ...linuxWords(s)])];
}
