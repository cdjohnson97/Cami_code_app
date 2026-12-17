import { runPseudo, runPython } from "./algoEngine";
import { plainPython } from "./data/run";

// Live error checking while the learner types. There's no separate static analyser: the code is
// simply run through the real interpreter (pure, synchronous, no I/O — prints only go to an
// array), so the message is exactly the one "Exécuter" would show, syntax and runtime alike.

export type Diagnostic = { line: number | null; message: string };

// Far below the interpreter's default 200 000 so a keystroke never costs more than a few ms.
const LIVE_MAX_STEPS = 20_000;

/** `prelude`: hidden code run first (the workshop's class Kya); lines are given in `code`. */
export function diagnose(code: string, lang: string, prelude = ""): Diagnostic | null {
  // En SQL et en HTML, un texte à moitié tapé est toujours faux : l'erreur s'affiche au lancement.
  if (!code.trim() || lang === "sql" || lang === "html") return null;
  const run = lang === "python" ? runPython : runPseudo;
  const offset = prelude ? prelude.split("\n").length : 0;
  const source = prelude.includes("plt = ") ? plainPython(code) : code;
  const res = run(prelude ? prelude + "\n" + source : source, { maxSteps: LIVE_MAX_STEPS });
  if (res.success || !res.error) return null;

  const { message } = res.error;
  const raw = res.error.line;
  const line = raw != null && offset ? (raw > offset ? raw - offset : null) : raw;
  // Hitting the reduced live budget doesn't mean the program is wrong — "Exécuter" will tell.
  if (message.startsWith("Le programme met trop de temps")) return null;
  // Non-RTError exceptions from the engine on half-typed code: not a message for a learner.
  if (message.startsWith("Erreur interne") || message.startsWith("Erreur :")) return null;
  return { line, message };
}
