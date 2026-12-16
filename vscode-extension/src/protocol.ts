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

export type Person = { name: string; photo: string | null };

export type ToPanel =
  | { type: "exercise"; exercise: PanelExercise; signedIn: boolean; /** le compte connecté, avec sa photo de profil (data:) */ me: Person | null; kyaLook?: unknown; mishkaLook?: unknown; sound: boolean }
  | { type: "result"; kind: "run" | "error" | "fail"; output: string[] | null; error: string | null; message?: string }
  | { type: "pass"; message: string; output: string[] | null; next: { id: string; title: string } | null; chapterDone: string | null }
  | { type: "mishka"; text: string; stern: boolean; quota?: { left: number; limit: number } }
  | { type: "typing" }
  /** Commentaire de l'enseignant·e sur une ligne (classe en direct) ; `done` le retire. */
  | { type: "note"; note: { id: string; teacher: string; photo: string | null; text: string; line: number; exercise: string } }
  | { type: "noteDone"; id: string };

export type FromPanel =
  | { type: "ready" | "run" | "check" | "reset" | "signIn" }
  | { type: "next"; id: string }
  | { type: "noteShow" | "noteSeen"; id: string };
