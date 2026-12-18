// Les types de KyaCode Pro et les petits outils qui servent à écrire ses exercices (course.ts, jobs.ts).
/** Une ligne ou une carte à cocher. `ok` : elle fait partie de la bonne réponse. */
export type PickItem = { t: string; ok?: boolean; why: string };
export type Check = { label: string; tip: string; test: (folded: string) => boolean };
type Base = {
  id: string;
  title: string;
  text: string[];
  /** Un document à lire pour répondre. */
  source?: { title: string; lines: string[] };
  win: string;
  /** Ce que montre `reply`, si ce n'est pas une réponse écrite (le journal d'un agent). */
  replyTitle?: string;
};
export type ProExercise = Base &
  (
    | { kind: "pick"; view: "cards" | "doc"; docTitle?: string; items: PickItem[]; reply?: (picked: number[]) => string }
    | { kind: "sort"; cats: string[]; items: { t: string; cat: number; why: string }[] }
    | { kind: "write"; starter?: string; placeholder: string; checks: Check[]; model: string; reply?: string }
  );
export type ProModule = {
  id: string;
  title: string;
  goal: string;
  minutes: number;
  lesson: string[];
  points: [what: string, how: string][];
  exercises: ProExercise[];
  /** À essayer ensuite dans son propre outil. Pas corrigé. */
  real: { text: string; prompt: string };
};

/** Sans accents, en minuscules, apostrophes droites : pour reconnaître une réponse écrite librement. */
export const fold = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").toLowerCase().trim();
export const has = (label: string, re: RegExp, tip: string): Check => ({ label, tip, test: (t) => re.test(t) });
export const without = (label: string, re: RegExp, tip: string): Check => ({ label, tip, test: (t) => !re.test(t) });
