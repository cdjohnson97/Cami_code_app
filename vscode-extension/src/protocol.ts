// Messages entre l'extension et le panneau de Kya (webview/main.tsx).

export type PanelExercise = {
  id: string;
  title: string;
  chapter: string;
  lang: "pseudo" | "python";
  /** HTML du cours (curriculum.ts), jamais du texte de l'élève. */
  instr: string;
  hints: string[];
  done: boolean;
};

export type ToPanel =
  | { type: "exercise"; exercise: PanelExercise; signedIn: boolean; kyaLook?: unknown; mishkaLook?: unknown; sound: boolean }
  | { type: "result"; kind: "run" | "error" | "fail"; output: string[] | null; error: string | null; message?: string }
  | { type: "pass"; message: string; output: string[] | null; next: { id: string; title: string } | null; chapterDone: string | null }
  | { type: "mishka"; text: string; stern: boolean; quota?: { left: number; limit: number } }
  | { type: "typing" };

export type FromPanel =
  | { type: "ready" | "run" | "check" | "reset" | "signIn" }
  | { type: "next"; id: string };
