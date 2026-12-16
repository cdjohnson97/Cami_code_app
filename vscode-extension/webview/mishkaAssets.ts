// Remplace `@/lib/mishkaAssets` dans le panneau de l'extension : les fichiers de Mishka sont dans
// media/mishka/ de l'extension, à une adresse que VS Code donne au chargement (window.KYA_MEDIA).
import type { MishkaOutfitId } from "@/lib/mishka";

const base = (globalThis as unknown as { KYA_MEDIA?: string }).KYA_MEDIA ?? "";

export const MISHKA_FILES: Partial<Record<MishkaOutfitId, string>> = {
  sweat: `${base}/mishka/sweat.glb`,
  pull: `${base}/mishka/pull.glb`,
};
export const MISHKA_ANIMS = `${base}/mishka/anims.glb`;
export const MISHKA_STILL = `${base}/mishka/mishka.webp`;
// Le Professeur et les tenues « motifs » et « bleu » ne sont pas dans l'extension (poids) : le sweat les remplace.
export const PROF_FILE = `${base}/mishka/sweat.glb`;
export const PROF_ANIMS = MISHKA_ANIMS;
export const PROF_STILL = MISHKA_STILL;
export const MISHKA_TOOL = "Meshy";
export const MISHKA_AVAILABLE = Object.keys(MISHKA_FILES) as MishkaOutfitId[];
export const MISHKA_READY = MISHKA_AVAILABLE.length > 0;
