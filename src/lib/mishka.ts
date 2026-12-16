// Mishka's wardrobe: Kya's creator, a young developer from Brazzaville, in 3D. Pure data + helpers,
// shared by the 3D component, the workshop and the store (synced as the `mishkaLook` preference).
// Outfits are whole models (one file each, see mishkaAssets.ts); accessories are added on top.
// What unlocks an item uses Kya's milestones (kyaUnlocks.ts).
import type { Unlock } from "./kyaLook";

export type MishkaOutfitId = "sweat" | "pull" | "motifs" | "bleu";
export type MishkaAccessoryId = "aucun" | "casquette" | "foulard" | "bonnet" | "casque" | "echarpe" | "dore";
export type MishkaLook = { outfit: MishkaOutfitId; accessory: MishkaAccessoryId };

type Item<Id> = { id: Id; name: string; emoji: string; unlock: Unlock; line: string };

export const DEFAULT_MISHKA_LOOK: MishkaLook = { outfit: "sweat", accessory: "aucun" };

/** Whole outfits, each a separate model. All are free. */
export const MISHKA_OUTFITS: Item<MishkaOutfitId>[] = [
  { id: "sweat", name: "Sweat à capuche", emoji: "🧥", unlock: null, line: "Mon sweat « DEV · BUILD · CREATE » : celui que je portais quand j'ai créé Kya." },
  { id: "pull", name: "Sweat noir", emoji: "🖤", unlock: null, line: "Le sweat noir, pour les longues soirées de code." },
  { id: "motifs", name: "Veste à motifs", emoji: "🧡", unlock: null, line: "Ma veste à motifs, et mes longues tresses : prête pour la fête du 15 août !" },
  { id: "bleu", name: "Sweat bleu kYa", emoji: "💙", unlock: null, line: "Le sweat bleu de Kya. Oui, j'ai mis son nom dessus : je suis fan !" },
];

/** Added on top of any outfit. Two free, the others at Kya's milestones. */
export const MISHKA_ACCESSORIES: Item<MishkaAccessoryId>[] = [
  { id: "aucun", name: "Rien", emoji: "👩🏾‍💻", unlock: null, line: "Simple. Les lunettes, les créoles, et c'est parti !" },
  { id: "casquette", name: "Casquette", emoji: "🧢", unlock: null, line: "Une casquette contre le soleil de Brazzaville." },
  { id: "foulard", name: "Foulard en wax", emoji: "🧣", unlock: { kind: "exercises", n: 5 }, line: "Un foulard en wax, comme celui de ma grand-mère." },
  { id: "bonnet", name: "Bonnet", emoji: "🧶", unlock: { kind: "chapters", n: 1 }, line: "Le bonnet de la saison sèche, quand le matin est frais." },
  { id: "casque", name: "Casque audio", emoji: "🎧", unlock: { kind: "exercises", n: 25 }, line: "Un peu de rumba dans les oreilles, et le code avance tout seul." },
  { id: "echarpe", name: "Écharpe", emoji: "🧣", unlock: { kind: "part" }, line: "Une écharpe aux couleurs du Congo, pour fêter ta partie terminée !" },
  { id: "dore", name: "Tenue dorée", emoji: "✨", unlock: { kind: "all" }, line: "Tout le parcours ? Alors on sort la tenue dorée !" },
];

const outfitIds = new Set<string>(MISHKA_OUTFITS.map((o) => o.id));
const accessoryIds = new Set<string>(MISHKA_ACCESSORIES.map((o) => o.id));

export const isMishkaLook = (v: unknown): v is MishkaLook =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.keys(v).length === 2 &&
  outfitIds.has((v as MishkaLook).outfit) &&
  accessoryIds.has((v as MishkaLook).accessory);

/** The outfit to show: the chosen one if its model exists, else the hoodie. */
export function resolveOutfit(look: MishkaLook, available: readonly MishkaOutfitId[]): MishkaOutfitId {
  return available.includes(look.outfit) ? look.outfit : "sweat";
}
