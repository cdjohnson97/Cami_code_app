// Kya's look: her colour and what she wears (« avatars » in the workshop). Pure data + helpers,
// shared by the 2D and 3D mascots, the workshop page and the store (synced as a preference).
// (No curriculum import here: the mascot is drawn on pages that don't load the course. What
// unlocks an outfit is in kyaUnlocks.ts.)

export type OutfitId = "aucune" | "casquette" | "lunettes" | "noeud" | "casque" | "foulard" | "cape" | "couronne" | "toque";
/** A colour id of KYA_COLORS, or any "#rrggbb" (only the code workshop can set one). */
export type KyaLook = { color: string; outfit: OutfitId };

export const DEFAULT_LOOK: KyaLook = { color: "bleu", outfit: "aucune" };

/** Colours of the 3D model (the 2D one uses body, face, pupil and accent). */
export type KyaPalette = {
  body: string;
  bodyShade: string;
  face: string;
  eye: string;
  pupil: string;
  accent: string;
  cheek: string;
};

type ColorDef = { id: string; name: string; light: string; dark: string };

/** The colours anyone can pick. The first one is Kya's own. */
export const KYA_COLORS: ColorDef[] = [
  { id: "bleu", name: "Bleu fleuve", light: "#014F86", dark: "#5AA8E0" },
  { id: "corail", name: "Corail", light: "#D1495B", dark: "#F07A8A" },
  { id: "emeraude", name: "Émeraude", light: "#0F7B5F", dark: "#3DBE95" },
  { id: "violet", name: "Violet", light: "#6A3FB5", dark: "#A585E8" },
  { id: "soleil", name: "Soleil", light: "#C77700", dark: "#F2B23E" },
  { id: "rose", name: "Rose bonbon", light: "#C2417F", dark: "#F08CBF" },
  { id: "nuit", name: "Nuit", light: "#263248", dark: "#8A9BB8" },
  { id: "safou", name: "Safou", light: "#4B2E6F", dark: "#9C7BC9" },
];

export const HEX = /^#[0-9a-f]{6}$/i;

/** The learner's own palette (colour picker of the workshop): a few `#RRGGBB`, newest first. */
export const MAX_SWATCHES = 10;
export const isSwatches = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length <= MAX_SWATCHES && v.every((c) => typeof c === "string" && HEX.test(c));
/** `hex` added in front of `list` (once, upper case), the oldest dropped past MAX_SWATCHES. */
export const withSwatch = (list: string[], hex: string) => [hex.toUpperCase(), ...list.filter((c) => c.toUpperCase() !== hex.toUpperCase())].slice(0, MAX_SWATCHES);

const clamp255 = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => "#" + rgb.map((c) => clamp255(c).toString(16).padStart(2, "0")).join("").toUpperCase();
/** Mix `hex` with `towards` (0 → hex, 1 → towards). */
export const mix = (hex: string, towards: string, t: number) => {
  const a = toRgb(hex);
  const b = toRgb(towards);
  return toHex(a.map((c, i) => c + (b[i] - c) * t));
};

// Kya's own blue, exactly as designed (the derived shades would be close, but not identical).
const OWN: Record<"light" | "dark", KyaPalette> = {
  light: { body: "#014F86", bodyShade: "#013A63", face: "#FFFFFF", eye: "#FFFFFF", pupil: "#0B2540", accent: "#7CC4F2", cheek: "#BFE0F7" },
  dark: { body: "#5AA8E0", bodyShade: "#2D7DB8", face: "#FFFFFF", eye: "#FFFFFF", pupil: "#0B2540", accent: "#BFE0F7", cheek: "#DCEAF6" },
};

/** The body colour of a look, for the theme on screen (a custom colour is the same in both). */
export function bodyColor(color: string, dark: boolean): string {
  if (HEX.test(color)) return color.toUpperCase();
  const def = KYA_COLORS.find((c) => c.id === color) ?? KYA_COLORS[0];
  return dark ? def.dark : def.light;
}

export function lookPalette(color: string, dark: boolean): KyaPalette {
  if (color === "bleu" || (!HEX.test(color) && !KYA_COLORS.some((c) => c.id === color))) return OWN[dark ? "dark" : "light"];
  const body = bodyColor(color, dark);
  return {
    body,
    bodyShade: mix(body, "#000000", 0.26),
    face: "#FFFFFF",
    eye: "#FFFFFF",
    pupil: "#0B2540",
    accent: mix(body, "#FFFFFF", 0.55),
    cheek: mix(body, "#FFFFFF", 0.72),
  };
}

export function colorName(color: string): string {
  return KYA_COLORS.find((c) => c.id === color)?.name ?? (HEX.test(color) ? `Ta couleur ${color.toUpperCase()}` : KYA_COLORS[0].name);
}

// ---- What she wears ------------------------------------------------------------------------------

export type Unlock =
  | null
  | { kind: "exercises"; n: number }
  | { kind: "chapters"; n: number }
  | { kind: "part" }
  | { kind: "all" };

export type Outfit = { id: OutfitId; name: string; emoji: string; unlock: Unlock; line: string };

/** The first four are free; the others come with progress. */
export const OUTFITS: Outfit[] = [
  { id: "aucune", name: "Classique", emoji: "🤖", unlock: null, line: "Simple et efficace. C'est moi, quoi !" },
  { id: "casquette", name: "Casquette", emoji: "🧢", unlock: null, line: "Casquette vissée : prête à coder sous le soleil de Brazzaville !" },
  { id: "lunettes", name: "Lunettes", emoji: "👓", unlock: null, line: "Avec des lunettes, je lis le code encore plus vite." },
  { id: "noeud", name: "Nœud papillon", emoji: "🎀", unlock: null, line: "Très chic. Je pourrais présenter le journal du soir !" },
  { id: "casque", name: "Casque audio", emoji: "🎧", unlock: { kind: "exercises", n: 5 }, line: "Un peu de rumba congolaise pendant que je code… 🎶" },
  { id: "foulard", name: "Foulard en wax", emoji: "🧣", unlock: { kind: "chapters", n: 1 }, line: "Un foulard en wax, noué comme au marché Total !" },
  { id: "cape", name: "Cape de super-héroïne", emoji: "🦸", unlock: { kind: "exercises", n: 25 }, line: "Super-Kya, au secours des bugs !" },
  { id: "couronne", name: "Couronne", emoji: "👑", unlock: { kind: "part" }, line: "Reine de l'algorithmique. Rien que ça." },
  { id: "toque", name: "Toque de diplômée", emoji: "🎓", unlock: { kind: "all" }, line: "Diplômée ! On a fini tout le parcours ensemble. 🎉" },
];

export const OUTFIT_IDS = OUTFITS.map((o) => o.id);
export const FREE_OUTFITS = OUTFITS.filter((o) => !o.unlock).length;

export const isOutfit = (v: unknown): v is OutfitId => typeof v === "string" && (OUTFIT_IDS as string[]).includes(v);
export const isLookColor = (v: unknown): v is string => typeof v === "string" && (HEX.test(v) || KYA_COLORS.some((c) => c.id === v));
export const isLook = (v: unknown): v is KyaLook =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).length === 2 && isLookColor((v as KyaLook).color) && isOutfit((v as KyaLook).outfit);
