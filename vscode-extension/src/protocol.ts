// Messages entre l'extension et le panneau de Kya (webview/main.tsx).

export type PanelExercise = {
  id: string;
  title: string;
  chapter: string;
  lang: "pseudo" | "python" | "sql" | "html" | "git";
  /** La partie à missions ("git", "sql", "html", "data", "jeux"), ou null pour le cours et les exercices de prof. */
  part: string | null;
  /** HTML du cours (curriculum.ts), jamais du texte de l'élève. */
  instr: string;
  hints: string[];
  done: boolean;
};

export type Person = { name: string; photo: string | null };

export type ToPanel =
  | { type: "exercise"; exercise: PanelExercise; signedIn: boolean; /** le compte connecté, avec sa photo de profil (data:) */ me: Person | null; kyaLook?: unknown; mishkaLook?: unknown; sound: boolean; /** mission Git : les lignes déjà tapées */ lines?: string[]; /** mission : le code déjà écrit (aperçu de la page) */ code?: string }
  /** Sites web : la page pendant la frappe. */
  | { type: "live"; code: string }
  /** Mission Git : une commande vient d'être jouée. */
  | { type: "git"; lines: string[]; error: boolean }
  | { type: "result"; kind: "run" | "error" | "fail"; output: string[] | null; error: string | null; message?: string; /** mission : le code lancé, que le panneau rejoue pour montrer le tableau, le graphique ou le jeu */ code?: string }
  | { type: "pass"; message: string; output: string[] | null; next: { id: string; title: string } | null; chapterDone: string | null; /** ne pas ouvrir la suite tout seul */ wait?: boolean; code?: string }
  | { type: "mishka"; text: string; stern: boolean; quota?: { left: number; limit: number } }
  | { type: "typing" }
  /** Commentaire de l'enseignant·e sur une ligne (classe en direct) ; `done` le retire. */
  | { type: "note"; note: { id: string; teacher: string; photo: string | null; text: string; line: number; exercise: string } }
  | { type: "noteDone"; id: string }
  /** La réponse n'est pas partie : le panneau garde le texte et dit pourquoi. */
  | { type: "noteError"; id: string; error: string };

export type FromPanel =
  | { type: "ready" | "run" | "check" | "reset" | "signIn" | "solution" }
  | { type: "gitPick"; text: string }
  | { type: "gitFile"; name: string }
  | { type: "gitPr"; action: "ouvrir" | "fusionner"; branch: string }
  | { type: "next"; id: string }
  | { type: "noteShow" | "noteSeen"; id: string }
  | { type: "noteReply"; id: string; text: string };
