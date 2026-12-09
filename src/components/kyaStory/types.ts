import type { ComponentType } from "react";
import type { Gender, MascotMood } from "@/lib/types";

/** One sentence Kya says (typed out letter by letter), with the mood she says it in. */
export type Line = { text: string; mood?: MascotMood; narrator?: boolean };

/** What a scene knows about the reader when it writes its lines. */
export type StoryCtx = {
  name: string | null;
  gender: Gender;
  reduced: boolean;
  /** Name the reader gave their future AI in the « secret » scene (empty until then). */
  aiName: string;
};

/** What a scene's interactive part can make Kya do. */
export type StoryApi = {
  ctx: StoryCtx;
  /** Replaces what Kya is saying with these lines. */
  say: (lines: Line[]) => void;
  setMood: (mood: MascotMood) => void;
  /** Kya jumps once (resolves when she lands; instant with reduced motion). */
  hop: () => Promise<void>;
  confetti: () => void;
  setAiName: (name: string) => void;
  restart: () => void;
};

export type Backdrop = "night" | "hello" | "algo" | "python" | "avance" | "ia" | "secret" | "finale";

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
