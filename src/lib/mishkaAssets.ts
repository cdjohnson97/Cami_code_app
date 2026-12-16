// Where Mishka's 3D files live (public/mishka/, made by scripts/mishka-assets.mjs from the files
// the user generated: see docs/mishka-modele-3d.md). Until an outfit has a file, Mishka shows up
// nowhere: no visits, no workshop tab, no settings switch, no licence line.
import type { MishkaOutfitId } from "./mishka";

/** One model per outfit (mesh + Mixamo skeleton). Empty until the user's files are converted. */
export const MISHKA_FILES: Partial<Record<MishkaOutfitId, string>> = {
  sweat: "/mishka/sweat.glb",
  pull: "/mishka/pull.glb",
  motifs: "/mishka/motifs.glb",
  bleu: "/mishka/bleu.glb",
};
/** The animation clips shared by every outfit (idle, wave, clap, talk, walk, cheer, look). */
export const MISHKA_ANIMS = "/mishka/anims.glb";
/** Still picture, for reduced motion or no WebGL. */
export const MISHKA_STILL = "/mishka/mishka.webp";
/** Le Professeur (same Mixamo skeleton): he shares Mishka's clips and adds his own (point, fax). */
export const PROF_FILE = "/mishka/prof.glb";
export const PROF_ANIMS = "/mishka/prof-anims.glb";
export const PROF_STILL = "/mishka/prof.webp";
/** The tool that made the model (licence CC BY 4.0), named in Réglages → Application. */
export const MISHKA_TOOL = "Meshy";

export const MISHKA_AVAILABLE = Object.keys(MISHKA_FILES) as MishkaOutfitId[];
export const MISHKA_READY = MISHKA_AVAILABLE.length > 0;
