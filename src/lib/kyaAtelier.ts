// The code workshop (/atelier): the learner styles Kya with a Python program. A hidden prelude
// defines the class Kya (methods peindre, porter, dire and the gestures) and the object `kya`;
// each method prints a marker (« @peindre|corail ») that is read back here. Run by the course's
// own interpreter (algoEngine), like the story's challenges. Pure functions, tested.
import { runPython } from "./algoEngine";
import { HEX, KYA_COLORS, OUTFITS, type KyaLook, type OutfitId } from "./kyaLook";
import type { MascotMood } from "./types";

export const GESTURES = ["sauter", "saluer", "danser", "applaudir", "reflechir", "dormir", "bouder"] as const;
export type Gesture = (typeof GESTURES)[number];

/** What each gesture looks like on Kya. */
export const GESTURE_MOOD: Record<Gesture, MascotMood> = {
  sauter: "celebrate",
  saluer: "wave",
  danser: "victory",
  applaudir: "clap",
  reflechir: "think",
  dormir: "sleep",
  bouder: "crossed",
};

export type AtelierEvent =
  | { kind: "peindre"; color: string }
  | { kind: "porter"; outfit: OutfitId }
  | { kind: "dire"; text: string }
  | { kind: "geste"; gesture: Gesture };

export type AtelierResult =
  | { ok: true; events: AtelierEvent[]; look: KyaLook; note?: string }
  | { ok: false; events: AtelierEvent[]; text: string; line?: number };

const NL = "\n";
const MAX_EVENTS = 40;

const method = (name: string, arg: string | null, marker: string) =>
  [`    def ${name}(self${arg ? ", " + arg : ""}):`, `        print("@${marker}" + ${arg ? `str(${arg})` : '""'})`];

export const ATELIER_PRELUDE = [
  "class Kya:",
  "    def __init__(self):",
  '        self.nom = "Kya"',
  ...method("peindre", "couleur", "peindre|"),
  ...method("porter", "tenue", "porter|"),
  ...method("dire", "texte", "dire|"),
  ...GESTURES.flatMap((g) => method(g, null, `geste|${g}`)),
  "kya = Kya()",
].join(NL);

/** The methods of the class Kya, as shown on the cheat sheet. */
export const KYA_METHODS: { sig: string; what: string }[] = [
  { sig: 'peindre("corail")', what: "change sa couleur (un nom, ou un code comme \"#2A9D8F\")" },
  { sig: 'porter("lunettes")', what: "change sa tenue" },
  { sig: 'dire("Mbote !")', what: "elle parle" },
  { sig: "sauter()  saluer()  danser()", what: "des gestes…" },
  { sig: "applaudir()  reflechir()  dormir()  bouder()", what: "…et encore des gestes" },
];

export const ATELIER_STARTER = [
  "# Ta propre classe, pour habiller Kya",
  "class MonStyle:",
  "    def __init__(self, couleur, tenue):",
  "        self.couleur = couleur",
  "        self.tenue = tenue",
  "",
  "    def appliquer(self, robot):",
  "        robot.peindre(self.couleur)",
  "        robot.porter(self.tenue)",
  "",
  "    def spectacle(self, robot):",
  '        robot.dire("Mbote ! Regarde mon nouveau style !")',
  "        robot.danser()",
  "        robot.sauter()",
  "",
  'style = MonStyle("emeraude", "lunettes")',
  "style.appliquer(kya)",
  "style.spectacle(kya)",
].join(NL);

/** Ready-made programs to start from. */
export const ATELIER_RECIPES: { id: string; label: string; code: string }[] = [
  { id: "classe", label: "🧩 Ma classe", code: ATELIER_STARTER },
  {
    id: "arc",
    label: "🌈 Arc-en-ciel",
    code: [
      'couleurs = ["corail", "soleil", "emeraude", "bleu", "violet"]',
      "for c in couleurs:",
      "    kya.peindre(c)",
      "    kya.sauter()",
      'kya.dire("Toutes les couleurs du fleuve Congo au coucher du soleil !")',
    ].join(NL),
  },
  {
    id: "secret",
    label: "🎨 Couleur secrète",
    code: [
      "# Un code couleur : # puis 6 chiffres hexadécimaux (0-9, A-F)",
      'kya.peindre("#2A9D8F")',
      'kya.porter("casquette")',
      'kya.dire("Une couleur rien qu\'à moi !")',
      "kya.applaudir()",
    ].join(NL),
  },
  {
    id: "defile",
    label: "👗 Défilé",
    code: [
      'tenues = ["casquette", "lunettes", "noeud", "aucune"]',
      "for t in tenues:",
      "    kya.porter(t)",
      "    kya.saluer()",
      'kya.dire("Merci, merci ! Le défilé est fini.")',
    ].join(NL),
  },
];

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Colours people may try, and the closest one Kya has. */
const COLOR_ALIASES: Record<string, string> = {
  rouge: "corail",
  vert: "emeraude",
  verte: "emeraude",
  jaune: "soleil",
  orange: "soleil",
  or: "soleil",
  bleue: "bleu",
  noir: "nuit",
  noire: "nuit",
  mauve: "violet",
  violette: "violet",
  rose: "rose",
};

function readColor(raw: string): { color: string } | { error: string } {
  if (HEX.test(raw.trim())) return { color: raw.trim().toUpperCase() };
  const p = plain(raw);
  const own = KYA_COLORS.find((c) => c.id === p || plain(c.name) === p);
  if (own) return { color: own.id };
  if (COLOR_ALIASES[p]) return { color: COLOR_ALIASES[p] };
  if (/^#/.test(raw.trim()))
    return { error: `« ${raw} » n'est pas un code couleur : il faut # suivi de 6 chiffres hexadécimaux (0 à 9 et A à F), comme "#2A9D8F".` };
  return { error: `Je ne connais pas la couleur « ${raw} ». Essaie ${KYA_COLORS.map((c) => c.id).join(", ")}… ou un code comme "#2A9D8F" !` };
}

function readOutfit(raw: string): { outfit: OutfitId } | { error: string } {
  const p = plain(raw).replace(/\s+/g, " ");
  const found = OUTFITS.find((o) => o.id === p || plain(o.name) === p || (p === "rien" && o.id === "aucune") || (p === "classique" && o.id === "aucune"));
  if (found) return { outfit: found.id };
  return { error: `« ${raw} » ? Je n'ai pas cette tenue. Mes tenues : ${OUTFITS.map((o) => o.id).join(", ")}.` };
}

/** The interpreter's message, in Kya's words. */
function engineText(message: string): string {
  const noMethod = /La classe "Kya" n'a pas de méthode "\.(\w+)\(\)"/.exec(message);
  if (noMethod) return `Je ne sais pas faire ${noMethod[1]}()… Mes méthodes : peindre, porter, dire, ${GESTURES.join(", ")}.`;
  const args = /"\.(\w+)\(\)" attend (\d+) argument/.exec(message);
  if (args) return args[2] === "1" ? `${args[1]}() a besoin d'une valeur entre les parenthèses, par exemple kya.${args[1]}("…").` : `${args[1]}() s'écrit avec des parenthèses vides : kya.${args[1]}().`;
  if (/La variable "Kya" n'existe pas/.test(message)) return "Kya avec une majuscule, c'est le nom de ma classe. Moi, l'objet, je m'appelle kya, en minuscules : kya.sauter().";
  const v = /La variable "([^"]+)" n'existe pas/.exec(message);
  if (v) return `« ${v[1]} » n'existe pas (encore). Une faute de frappe ? Des guillemets oubliés autour d'un texte ?`;
  if (message.startsWith("Le programme met trop de temps")) return "Ta boucle ne s'arrête jamais : je tourne en rond ! 😵";
  return message;
}

/**
 * Runs the learner's program. `unlocked` says which outfits may be worn: a locked one stops the
 * show with a hint (the workshop page explains how to earn it).
 */
export function runAtelier(code: string, start: KyaLook, unlocked: (id: OutfitId) => boolean): AtelierResult {
  if (!code.trim()) return { ok: false, events: [], text: "Ton programme est vide ! Commence par kya.peindre(\"corail\") par exemple." };
  const offset = ATELIER_PRELUDE.split(NL).length;
  const res = runPython(ATELIER_PRELUDE + NL + code, { maxSteps: 30_000 });
  const events: AtelierEvent[] = [];
  const look: KyaLook = { ...start };
  for (const l of res.output ?? []) {
    if (events.length >= MAX_EVENTS) break;
    const m = /^@(\w+)\|([\s\S]*)$/.exec(l);
    if (!m) {
      events.push({ kind: "dire", text: l });
      continue;
    }
    const [, kind, value] = m;
    if (kind === "peindre") {
      const c = readColor(value);
      if ("error" in c) return { ok: false, events, text: c.error };
      look.color = c.color;
      events.push({ kind: "peindre", color: c.color });
    } else if (kind === "porter") {
      const o = readOutfit(value);
      if ("error" in o) return { ok: false, events, text: o.error };
      if (!unlocked(o.outfit)) {
        const name = OUTFITS.find((x) => x.id === o.outfit)!.name;
        return { ok: false, events, text: `${name} ? Pas encore débloquée ! Continue le parcours pour la gagner. 🔒` };
      }
      look.outfit = o.outfit;
      events.push({ kind: "porter", outfit: o.outfit });
    } else if (kind === "dire") events.push({ kind: "dire", text: value.slice(0, 120) || "…" });
    else if (kind === "geste" && (GESTURES as readonly string[]).includes(value)) events.push({ kind: "geste", gesture: value as Gesture });
  }
  if (!res.success) {
    const raw = res.error?.line;
    const line = raw != null && raw > offset ? raw - offset : undefined;
    return { ok: false, events, text: (line ? `Ligne ${line} : ` : "") + engineText(res.error?.message ?? ""), line };
  }
  if (!events.length) return { ok: false, events, text: "Ton programme tourne… mais ne me demande rien ! Appelle mes méthodes : kya.peindre(\"corail\"), kya.danser()…" };
  const note = (res.output ?? []).length > MAX_EVENTS ? `Je me suis arrêtée après ${MAX_EVENTS} actions : je suis épuisée ! 😅` : undefined;
  return { ok: true, events, look, note };
}
