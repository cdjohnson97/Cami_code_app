// Le moteur de jeu du parcours Jeux (/jeux) : l'élève écrit en Python `debut(jeu)` (une fois) et `boucle(jeu)` (30 fois par
// seconde), comme dans pygame. Le code passe par l'interpréteur du cours (algoEngine), qui n'est pas modifié : il donne son
// `this` à `onPrint`, donc on garde l'interpréteur vivant et on rappelle `boucle` à chaque image sans perdre les objets.
// Pur et sans hasard caché (la graine est donnée) : même résultat dans le navigateur et sur le serveur.
import { runPython } from "../algoEngine";

export const WIDTH = 400;
export const HEIGHT = 300;
export const FPS = 30;
export const KEYS = ["gauche", "droite", "haut", "bas", "espace"] as const;
export type Key = (typeof KEYS)[number];

/** Les images, dessinées par GameScreen (Kya : sa tête ; les autres : un emoji). */
export const IMAGES: Record<string, string> = {
  kya: "🤖", mangue: "🥭", ananas: "🍍", piment: "🌶️", poisson: "🐟", crocodile: "🐊", pirogue: "🛶", ballon: "⚽", taxi: "🚕", moto: "🛵",
  oiseau: "🐦", arbre: "🌴", maison: "🏠", etoile: "⭐", coeur: "❤️", nuage: "☁️", singe: "🐒", serpent: "🐍",
};
export const BACKGROUNDS: Record<string, [string, string]> = {
  jour: ["#BFE3F7", "#EAF6FC"], nuit: ["#0E1A2B", "#27406B"], soir: ["#F7B267", "#F9DCC4"], fleuve: ["#6FB7D6", "#2F7FA8"], herbe: ["#CDE8B5", "#8CC56B"],
};

/** Le code caché avant celui de l'élève. `lutin` : le mot français pour « sprite ». */
export const GAME_PRELUDE = [
  "class Lutin:",
  "    def __init__(self, image, x, y):",
  "        self.image = image",
  "        self.x = x",
  "        self.y = y",
  "        self.taille = 40",
  "        self.visible = True",
  "    def touche(self, autre):",
  "        ecart = (self.taille + autre.taille) * 0.4",
  "        return self.visible and autre.visible and abs(self.x - autre.x) < ecart and abs(self.y - autre.y) < ecart",
  "class Jeu:",
  "    def __init__(self):",
  "        self.largeur = 400",
  "        self.hauteur = 300",
  '        self.fond = "jour"',
  '        self.texte = ""',
  "        self.score = 0",
  "        self.temps = 0",
  "        self._lutins = []",
  "        self._touches = []",
  '        self._fini = ""',
  "        self._graine = 1",
  "    def ajouter(self, image, x, y):",
  "        lutin = Lutin(image, x, y)",
  "        self._lutins.append(lutin)",
  "        return lutin",
  "    def retirer(self, lutin):",
  "        lutin.visible = False",
  "    def appuie(self, touche):",
  "        return touche in self._touches",
  "    def hasard(self, a, b):",
  "        self._graine = (self._graine * 75 + 74) % 65537",
  "        return a + self._graine % (b - a + 1)",
  "    def gagner(self, texte):",
  '        self._fini = "gagne"',
  "        self.texte = texte",
  "    def perdre(self, texte):",
  '        self._fini = "perdu"',
  "        self.texte = texte",
  "jeu = Jeu()",
  'print("@pret")',
].join("\n");
const OFFSET = GAME_PRELUDE.split("\n").length;

type Instance = { attrs: Map<string, unknown> };
type Interp = { steps: number; output: string[]; funcs: Map<string, { params: string[] }>; callFunc: (name: string, args: unknown[], line: number | null) => unknown };

export class GameError extends Error {
  constructor(message: string, readonly line: number | null = null) {
    super(message);
  }
}

/** Un lutin vu de l'extérieur : le correcteur le lit, et peut le déplacer pour provoquer une situation. */
export class Sprite {
  constructor(readonly inst: Instance) {}
  private num = (k: string) => this.inst.attrs.get(k) as number;
  get image() { return this.inst.attrs.get("image") as string; }
  get x() { return this.num("x"); }
  get y() { return this.num("y"); }
  get size() { return this.num("taille"); }
  get visible() { return this.inst.attrs.get("visible") === true; }
  put(x: number, y: number) { this.inst.attrs.set("x", x).set("y", y); }
  /** Entièrement à l'écran. */
  get inside() { const h = this.size / 2; return this.x >= h && this.x <= WIDTH - h && this.y >= h && this.y <= HEIGHT - h; }
  hits(o: Sprite) { const d = (this.size + o.size) * 0.4; return Math.abs(this.x - o.x) < d && Math.abs(this.y - o.y) < d; }
}

const MAX_SPRITES = 60;
/** Par image, puis pour toute une correction : une boucle infinie ou trop gourmande s'arrête vite. */
const STEPS = 5000;
export type Budget = { left: number };

export class Game {
  private interp: Interp;
  private jeu: Instance;
  frame = 0;
  /** Les derniers `print` de l'élève. */
  printed: string[] = [];

  constructor(code: string, seed = 1, private budget: Budget = { left: Infinity }) {
    const live: { interp?: Interp } = {};
    const res = runPython(`${GAME_PRELUDE}\n${code}`, {
      maxSteps: STEPS,
      onPrint(this: Interp) { live.interp ??= this; },
    });
    if (!res.success) throw fail(res.error ?? { message: "Ton code s’est arrêté." });
    this.jeu = res.globals.jeu as Instance;
    if (!(this.jeu?.attrs instanceof Map) || !this.jeu.attrs.has("_lutins")) throw new GameError("Le nom jeu est réservé : choisis un autre nom pour ta variable.");
    this.interp = live.interp!;
    this.interp.output.shift();
    this.jeu.attrs.set("_graine", (seed * 7919) % 65537);
    if (!this.interp.funcs.has("debut")) throw new GameError("Il manque la fonction debut(jeu) : c’est elle qui prépare le jeu.");
    this.call("debut");
  }

  private call(name: string) {
    const fn = this.interp.funcs.get(name)!;
    if (fn.params.length !== 1) throw new GameError(`La fonction ${name} reçoit une seule chose : le jeu. Écris def ${name}(jeu):`);
    this.interp.steps = 0;
    try {
      this.interp.callFunc(name, [this.jeu], null);
    } catch (e) {
      throw fail(e as { message?: string; line?: number | null });
    } finally {
      this.budget.left -= this.interp.steps;
      this.printed = [...this.printed, ...this.interp.output.splice(0)].slice(-6);
    }
    if (this.budget.left < 0) throw new GameError("Ton jeu calcule trop de choses à chaque image. Simplifie la boucle.");
    this.tidy();
  }

  /** Oublie les lutins retirés et refuse ce qui ne peut pas être dessiné. */
  private tidy() {
    const list = (this.get("_lutins") as Instance[]).filter((l) => l.attrs.get("visible") === true);
    this.set("_lutins", list);
    if (list.length > MAX_SPRITES) throw new GameError(`Plus de ${MAX_SPRITES} lutins en même temps : retire ceux qui ne servent plus, ou n’en ajoute pas à chaque image.`);
    for (const l of list) {
      const image = l.attrs.get("image");
      if (typeof image !== "string" || !(image in IMAGES)) throw new GameError(`L’image "${String(image)}" n’existe pas. Choisis parmi : ${Object.keys(IMAGES).join(", ")}.`);
      for (const k of ["x", "y", "taille"]) if (!Number.isFinite(l.attrs.get(k))) throw new GameError(`${k} doit être un nombre (lutin "${image}").`);
    }
    if (!((this.get("fond") as string) in BACKGROUNDS)) throw new GameError(`Le fond "${String(this.get("fond"))}" n’existe pas. Choisis parmi : ${Object.keys(BACKGROUNDS).join(", ")}.`);
    if (typeof this.get("score") !== "number") throw new GameError("jeu.score doit être un nombre.");
  }

  get(name: string): unknown { return this.jeu.attrs.get(name); }
  set(name: string, v: unknown) { this.jeu.attrs.set(name, v); }
  get score() { return this.get("score") as number; }
  get lives() { return this.get("vies"); }
  get text() { const t = this.get("texte"); return typeof t === "string" ? t : t === null ? "" : String(t); }
  get over() { return this.get("_fini") as "" | "gagne" | "perdu"; }

  all(image?: string): Sprite[] {
    return (this.get("_lutins") as Instance[]).map((i) => new Sprite(i)).filter((s) => s.visible && (!image || s.image === image));
  }

  /** Une image de plus. Après gagner() ou perdre(), plus rien ne bouge. */
  step(keys: readonly Key[] = []) {
    if (this.over || !this.interp.funcs.has("boucle")) return;
    this.frame++;
    this.set("temps", Math.round((this.frame / FPS) * 10) / 10);
    this.set("_touches", [...keys]);
    this.call("boucle");
  }
  run(frames: number, keys: readonly Key[] = [], each?: (g: Game) => void) {
    for (let i = 0; i < frames && !this.over; i++) {
      this.step(keys);
      each?.(this);
    }
    return this;
  }
}

function fail(e: { message?: string; line?: number | null }): GameError {
  if (e instanceof GameError) return e;
  const line = e.line ?? null;
  return new GameError(e.message ?? "Ton jeu s’est arrêté.", line !== null && line > OFFSET ? line - OFFSET : null);
}
