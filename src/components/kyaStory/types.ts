import type { ComponentType } from "react";
import type { Gender, MascotMood } from "@/lib/types";
import type { Step } from "@/lib/storyScripts";
import type { Beat } from "@/lib/storyChallenges";

/** One sentence Kya says (typed out letter by letter), with the mood she says it in. */
export type Line = { text: string; mood?: MascotMood; narrator?: boolean };

/** What a scene knows about the reader when it writes its lines. */
export type StoryCtx = {
  name: string | null;
  gender: Gender;
  reduced: boolean;
  /** Name the reader gave their future AI in the « secret » scene (empty until then). */
  aiName: string;
  /** Its colour (hue-rotate offset from Kya's blue). */
  aiHue: number;
};

/** A robot friend made in the « classes » scene: born in the widget, then walks to Kya's podium. */
export type Friend = { name: string; hue: number; state: "new" | "walking" | "here" };

/** What a scene's interactive part can make Kya do. */
export type StoryApi = {
  ctx: StoryCtx;
  /** Replaces what Kya is saying with these lines. */
  say: (lines: Line[]) => void;
  setMood: (mood: MascotMood) => void;
  /** Kya jumps once (resolves when she lands; instant with reduced motion). */
  hop: () => Promise<void>;
  confetti: () => void;
  setAi: (name: string, hue: number) => void;
  restart: () => void;
  /** Robot friends of the « classes » scene. */
  crew: Friend[];
  addFriend: (f: { name: string; hue: number }) => void;
  /** Kya and her friends walk together on the podium, then dance (resolves when it's over). */
  together: () => Promise<void>;
  /** A choreography is playing. */
  dancing: boolean;
  /** Plays the steps of a program the reader wrote: Kya acts it out. */
  perform: (steps: Step[], opts?: { onStep?: (k: number) => void }) => Promise<void>;
  /** The robots on the podium act out the reader's program, beat by beat. */
  performCrew: (beats: Beat[]) => Promise<void>;
  performing: boolean;
};

export type Backdrop = "night" | "hello" | "algo" | "python" | "avance" | "ia" | "secret" | "finale" | "grandO" | "grandOPython";

export type Scene = {
  id: string;
  /** Small label above Kya (« Partie 1 · Algo »…). */
  chip?: string;
  /** Colour of that label and of the scene's accents. */
  color?: string;
  backdrop: Backdrop;
  intro: (ctx: StoryCtx) => Line[];
  Widget?: ComponentType<{ api: StoryApi }>;
  /** Confetti as soon as the scene opens. */
  confettiOnEnter?: boolean;
};
