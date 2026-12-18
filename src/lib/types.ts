// Shared types for the KyaCode app. The curriculum content itself (CURRICULUM, exercises, checkers)
// stays loosely typed (see curriculum.ts) since it's ported verbatim from tested JS — these types
// describe its *shape* for everything downstream (store, components) without constraining it.
import type { KyaLook } from "./kyaLook";
import type { MishkaLook } from "./mishka";

export type CheckResult = { pass: boolean; message: string };

export type EngineResult = {
  success: boolean;
  output: string[];
  globals: Record<string, unknown>;
  error: { message: string; line: number | null } | null;
  trace?: unknown[];
};

export type Exercise = {
  id: string;
  title: string;
  instr: string;
  starter: string;
  hints: string[];
  solution: string;
  checker: (result: EngineResult, studentCode: string) => CheckResult;
  alternatives?: { label: string; code: string; note: string }[];
};

export type Chapter = {
  id: string;
  title: string;
  story?: string;
  teaser?: string;
  intro: string[];
  /** A highlighted "why this matters" banner, also shown in the story window when the chapter starts. */
  important?: string;
  /** A full lesson, in order, shown after the intro (HTML: lists, tables, .formula and .real boxes). */
  lesson?: { title: string; html: string }[];
  callout?: string;
  example: { code: string };
  exercises: Exercise[];
};

export type Phase = {
  id: string;
  label: string;
  shortLabel: string;
  langTag: string;
  run: (src: string) => EngineResult;
  chapters: Chapter[];
};

export type Curriculum = Record<string, Phase>;

export type Badge = {
  id: string;
  icon: string;
  /** Inclusive title ("Persévérant·e"); see badgeTitle() for the gendered forms. */
  title: string;
  titles?: { m: string; f: string };
  desc: string;
  check: (ctx: BadgeCheckContext) => boolean;
};

export type BadgeCheckContext = {
  completed: Record<string, boolean>;
  passAttempts: Record<string, number>;
  streak: number;
  usedSolution?: Record<string, boolean>;
  usedPaste?: Record<string, boolean>;
};

export type GlossaryEntry = {
  id: string;
  term: string;
  tag: string;
  def: string;
  example?: Record<string, string>;
};

export type MascotMood =
  | "idle"
  | "happy"
  | "wink"
  | "celebrate"
  | "think"
  | "wave"
  | "coding"
  | "idea"
  | "curious"
  | "victory"
  /** Applaudit (réussite, ou geste spontané de la mascotte d'accueil). */
  | "clap"
  /** Bras croisés, petite moue : « j'attends ». */
  | "crossed"
  /** Bras levés, regard vers le haut : elle soulève une lettre au-dessus de sa tête. */
  | "lift"
  /** Endormie : yeux fermés, tête qui penche, antenne éteinte (début de « L'histoire de Kya »). */
  | "sleep"
  /** Pousse quelque chose devant elle : bras tendus, buste penché (la carte de connexion). */
  | "push";

/** How the app addresses the learner: "f" féminin, "m" masculin, null = inclusive forms (prêt·e). */
export type Gender = "f" | "m" | null;

export type AppState = {
  name: string | null;
  gender: Gender;
  nameAsked: boolean;
  completed: Record<string, boolean>;
  code: Record<string, string>;
  passAttempts: Record<string, number>;
  failedAttempts: Record<string, number>;
  /** When each exercise was first passed (ms). Recorded since 2026-12-13: older ones have none. */
  completedAt: Record<string, number>;
  usedSolution: Record<string, boolean>;
  usedPaste: Record<string, boolean>;
  /** When code was pasted into an exercise (lib/pasteQuota.ts: 5 per 24 h), synced with the account. */
  pasteTimes: number[];
  /** The last place of the parcours the learner was at (home « reprendre »), synced. lib/resume.ts. */
  lastPlace: { chapterId: string; exerciseId: string | null; at: number } | null;
  earnedBadges: Record<string, boolean>;
  streak: number;
  bestStreak: number;
  lastVisitDay: string | null;
  storySeen: Record<string, boolean>;
  theme: "auto" | "light" | "dark";
  sandboxCode: Record<string, string>;
  sandboxLang: "pseudo" | "python";
  soundOn: boolean;
  /** Kya's colour and outfit (the workshop, /atelier). */
  kyaLook: KyaLook;
  /** Her own colours, made with the workshop's colour picker (`#RRGGBB`, newest first). */
  kyaSwatches: string[];
  /** Mishka, Kya's creator, may pop up (Réglages → « Mishka passe me voir »). */
  mishkaOn: boolean;
  /** Heure du rappel « reviens coder » (lib/rappels.ts), null = coupé. */
  rappelHeure: number | null;
  /** Mishka's outfit and accessory (the workshop). */
  mishkaLook: MishkaLook;
  completionDate: string | null;
  classId: string | null;
  /** Profil rempli à la première connexion (ProfileOnboarding) : nom de famille et pays. Synchronisés. */
  lastName: string | null;
  country: string | null;
  profileDone: boolean;
  /** L'espace choisi à l'accueil commun (/bienvenue) : le parcours ou KyaCode Pro. null = pas encore. Synchronisé. */
  espace: "eleve" | "pro" | null;
};
