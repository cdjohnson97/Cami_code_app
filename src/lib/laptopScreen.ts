// What Mishka's laptop shows: a real little Python program about Kya, typed live, in a loop.
// Pure (tested): Laptop3D draws `screenAt(elapsed)` on its screen.

export const LAPTOP_CODE = [
  "# Kya, version 2 — par Mishka",
  "class Kya:",
  "    def __init__(self):",
  "        self.savoirs = []",
  "",
  "    def apprendre(self, sujet):",
  "        self.savoirs.append(sujet)",
  '        print("Appris :", sujet)',
  "",
  "kya = Kya()",
  'kya.apprendre("les boucles")',
];

const TEXT = LAPTOP_CODE.join("\n");
const CHARS_PER_SECOND = 14;
const TYPING_MS = (TEXT.length / CHARS_PER_SECOND) * 1000;
const HOLD_MS = 2000; // the whole program stays on screen
const BLANK_MS = 600; // then a blank screen, and it starts again

export const LOOP_MS = TYPING_MS + HOLD_MS + BLANK_MS;

export function screenAt(ms: number): { lines: string[]; cursor: { line: number; col: number } } {
  const t = ((ms % LOOP_MS) + LOOP_MS) % LOOP_MS;
  const shown = t < TYPING_MS ? Math.floor((t / 1000) * CHARS_PER_SECOND) : t < TYPING_MS + HOLD_MS ? TEXT.length : 0;
  const lines = TEXT.slice(0, shown).split("\n");
  return { lines, cursor: { line: lines.length - 1, col: lines[lines.length - 1].length } };
}
