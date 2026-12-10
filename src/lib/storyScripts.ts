/**
 * The little programs the reader writes in the first scenes of « L'histoire de Kya ». Each one is
 * read here (pure functions, no engine) into a list of steps Kya acts out, or into one precise
 * reaction from Kya when something is wrong — a different explanation for each mistake, which the
 * real interpreter's generic messages couldn't give. Deliberately small languages: only what the
 * scenes need, with the course's spelling (POUR i DE 1 A 3 … FINPOUR, AFFICHER(…)). The bigger
 * challenges (functions, lists, classes) run in the real interpreter: see storyChallenges.ts.
 */

import type { MascotMood } from "./types";

export type Act = "sauter" | "saluer" | "applaudir" | "danser" | "tourner" | "marcher";
export type Step = { kind: "act"; act: Act; i?: number } | { kind: "say"; text: string; i?: number };
/** Kya's answer to a mistake: what to say, how she looks, and which line it is about (1-based). */
export type Oops = { text: string; mood: MascotMood; line?: number };
export type Result = { ok: true; steps: Step[] } | { ok: false; oops: Oops };

const fail = (text: string, mood: MascotMood = "think", line?: number): Result => ({ ok: false, oops: { text, mood, line } });

/** Closest known word, for « tu voulais dire… ? » (small edit distance only). */
function closest(word: string, known: readonly string[]): string | null {
  const d = (a: string, b: string) => {
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  };
  let best: string | null = null;
  let bestD = 3;
  for (const k of known) {
    const v = d(word.toLowerCase(), k);
    if (v < bestD) {
      best = k;
      bestD = v;
    }
  }
  return best;
}

/** A string literal "…" or '…' → its text; null if it isn't one. */
function literal(s: string): string | null {
  const m = /^"([^"]*)"$/.exec(s) ?? /^'([^']*)'$/.exec(s);
  return m ? m[1] : null;
}

// ---- 1. La boucle de Kya (pseudocode) ----------------------------------------------------------

export const LOOP_ACTS: readonly Act[] = ["sauter", "saluer", "applaudir", "danser", "tourner"];
export const LOOP_MAX = 10;

export function runLoop(src: string): Result {
  const lines = src.split("\n").map((raw, k) => ({ text: raw.trim(), n: k + 1 })).filter((l) => l.text !== "");
  if (!lines.length) return fail("Ton programme est vide… Écris une boucle, par exemple : POUR i DE 1 A 3", "curious");

  const steps: Step[] = [];
  let loop: { v: string; from: number; to: number; body: { text: string; n: number }[]; n: number } | null = null;
  let loops = 0;

  // one statement → steps (i = value of the loop variable, if inside the loop)
  const statement = (text: string, n: number, v: string | null, i?: number): Result | Step => {
    const act = /^([a-zA-Zàâéèêîôûç_]+)\s*\(\s*\)$/.exec(text);
    if (act) {
      const w = act[1].toLowerCase();
      if ((LOOP_ACTS as readonly string[]).includes(w)) return { kind: "act", act: w as Act, i };
      if (w === "afficher") return fail("AFFICHER a besoin de quelque chose à afficher entre les parenthèses : AFFICHER(i) ou AFFICHER(\"Youpi\").", "curious", n);
      const near = closest(w, LOOP_ACTS);
      return fail(
        near ? `« ${act[1]}() » ? Je ne connais pas… Tu voulais dire ${near}() ?` : `« ${act[1]}() » ? Je ne sais pas faire ça ! Je sais : sauter(), saluer(), applaudir(), danser() et tourner().`,
        "curious",
        n,
      );
    }
    const show = /^AFFICHER\s*\((.*)\)$/i.exec(text);
    if (show) {
      const arg = show[1].trim();
      const lit = literal(arg);
      if (lit !== null) return { kind: "say", text: lit, i };
      if (v && arg === v) return { kind: "say", text: String(i), i };
      if (/^[a-zA-Z_]\w*$/.test(arg))
        return fail(v ? `La variable « ${arg} » n'existe pas ici. Dans ta boucle, la variable s'appelle ${v}.` : `« ${arg} » ? Cette variable n'existe pas. Pour afficher un texte, mets-le entre guillemets : AFFICHER("${arg}")`, "think", n);
      return fail(`Je n'arrive pas à afficher ça. Essaie AFFICHER("un texte") ou AFFICHER(${v ?? "i"}).`, "think", n);
    }
    const bare = /^([a-zA-Z]+)$/.exec(text);
    if (bare && LOOP_ACTS.includes(bare[1].toLowerCase() as Act))
      return fail(`Il manque les parenthèses : écris ${bare[1].toLowerCase()}(). Sans elles, je ne sais pas qu'il faut agir !`, "curious", n);
    if (/^POUR\b/i.test(text)) return fail("Une boucle dans une boucle ? C'est pour plus tard dans le parcours ! Une seule boucle pour l'instant. 😉", "wink", n);
    return fail(`Ligne ${n} : je n'ai pas compris « ${text} ». Une action par ligne, comme sauter().`, "think", n);
  };

  for (const l of lines) {
    const head = /^POUR\s+([a-zA-Z_]\w*)\s+DE\s+(\S+)\s+[AÀ]\s+(\S+?)(\s+FAIRE)?$/i.exec(l.text);
    if (loop) {
      if (/^FIN\s?POUR$/i.test(l.text)) {
        for (let i = loop.from; i <= loop.to; i++)
          for (const b of loop.body) {
            const r = statement(b.text, b.n, loop.v, i);
            if ("ok" in r) return r;
            steps.push(r);
          }
        loop = null;
        continue;
      }
      if (head) return fail("Une boucle dans une boucle ? C'est pour plus tard dans le parcours ! Une seule boucle pour l'instant. 😉", "wink", l.n);
      loop.body.push(l);
      continue;
    }
    if (head) {
      loops++;
      const [, v, a, b] = head;
      const from = Number(a);
      const to = Number(b);
      if (!Number.isInteger(from) || !Number.isInteger(to)) {
        const bad = Number.isInteger(from) ? b : a;
        return fail(`« ${bad} » ? Je ne connais pas sa valeur. Écris un nombre, par exemple POUR ${v} DE 1 A 3.`, "curious", l.n);
      }
      if (to < from) return fail(`De ${from} à ${to} ? La boucle ne tourne pas une seule fois… je reste assise. 😴`, "sleep", l.n);
      if (to - from + 1 > LOOP_MAX) return fail(`${to - from + 1} fois ?! Pitié, je suis un petit robot : ${LOOP_MAX} fois maximum. 🥵`, "crossed", l.n);
      loop = { v, from, to, body: [], n: l.n };
      continue;
    }
    if (/^POUR\b/i.test(l.text)) return fail("La ligne POUR s'écrit comme ça : POUR i DE 1 A 3. Vérifie DE et A !", "think", l.n);
    if (/^FIN\s?POUR$/i.test(l.text)) return fail("Un FINPOUR tout seul ? Il ferme une boucle… qui n'a jamais commencé !", "curious", l.n);
    const r = statement(l.text, l.n, null);
    if ("ok" in r) return r;
    steps.push(r);
  }
  if (loop) return fail("Il manque FINPOUR à la fin : sans lui, je ne sais pas où la boucle s'arrête !", "think", loop.n);
  if (!steps.length) return fail("Ta boucle est vide : je tourne en rond sans rien faire ! Ajoute une action, comme sauter().", "curious");
  void loops;
  return { ok: true, steps };
}

// ---- 2. La météo (Python) ----------------------------------------------------------------------

export type Weather = "soleil" | "pluie" | "orage" | "autre";
export type WeatherResult = { ok: true; value: string; branch: Weather } | { ok: false; oops: Oops };

/** Reads the line `meteo = "…"` and says which branch of the if/elif/else runs. */
export function runWeather(line: string): WeatherResult {
  const t = line.trim();
  if (!t) return { ok: false, oops: { text: 'Écris une valeur pour la météo, par exemple : meteo = "soleil"', mood: "curious" } };
  if (/^meteo\s*==/.test(t)) return { ok: false, oops: { text: "Deux == servent à comparer. Pour ranger une valeur dans une variable, un seul = suffit !", mood: "idea" } };
  const m = /^meteo\s*=\s*(.+)$/.exec(t);
  if (!m) {
    if (/^m[ée]t[ée]o\s*=/i.test(t)) return { ok: false, oops: { text: "Attention à l'orthographe : la variable s'appelle meteo, sans accent ni majuscule. Python est très pointilleux !", mood: "think" } };
    return { ok: false, oops: { text: 'La ligne doit commencer par meteo = … , par exemple meteo = "pluie"', mood: "think" } };
  }
  const v = m[1].trim();
  const lit = literal(v);
  if (lit === null) {
    if (/^"[^"]*$|^'[^']*$/.test(v)) return { ok: false, oops: { text: "Il manque un guillemet à la fin du texte !", mood: "curious" } };
    if (/^[a-zA-Z_]\w*$/.test(v)) return { ok: false, oops: { text: `Sans guillemets, Python cherche une variable nommée ${v}… qui n'existe pas ! Écris "${v}".`, mood: "idea" } };
    return { ok: false, oops: { text: "La météo, c'est un texte : mets-la entre guillemets.", mood: "think" } };
  }
  const branch: Weather = lit === "soleil" || lit === "pluie" || lit === "orage" ? lit : "autre";
  return { ok: true, value: lit, branch };
}

// ---- 3. La valise ------------------------------------------------------------------------------

/** An amount in francs CFA, written the French way: 150 000 (non-breaking space, never cut). */
export const fcfa = (n: number) => n.toLocaleString("fr-FR").replace(/[\u202f\s]/g, "\u00a0");

export type Item = { id: string; icon: string; value: number; essential?: string; joke?: string };

/** Kya's trip: from Brazzaville to Pointe-Noire, by the ocean. Amounts in francs CFA. */
export const TRIP_BUDGET = 150000;
export const TRIP_ITEMS: Item[] = [
  { id: "vol", icon: "✈️", value: 65000, essential: "Sans billet d'avion, pas de Pointe-Noire ! ✈️ Le vol depuis Brazzaville est indispensable." },
  { id: "hotel", icon: "🏨", value: 50000, essential: "Sans hôtel, où vais-je dormir ? Sur la plage, sous la pluie ? 🥶 Il me faut un lit !" },
  { id: "activites", icon: "🏖️", value: 30000, essential: "Sans activités, je vais m'ennuyer tout le voyage… La Côte Sauvage, les gorges de Diosso : voyager, c'est découvrir ! 🏖️" },
  { id: "souvenirs", icon: "🎁", value: 15000 },
  { id: "yacht", icon: "🛥️", value: 900000, joke: "Un yacht ?! 😂 On n'est pas millionnaires… Le yacht n'est pas indispensable." },
];

export type TripCheck = { ok: true } | { ok: false; reason: "missing" | "budget"; text: string; item?: string };

/** Can Kya leave? The essentials first, one at a time, then the budget. */
export function checkTrip(packed: string[]): TripCheck {
  for (const it of TRIP_ITEMS) if (it.essential && !packed.includes(it.id)) return { ok: false, reason: "missing", text: it.essential, item: it.id };
  const total = TRIP_ITEMS.filter((t) => packed.includes(t.id)).reduce((a, t) => a + t.value, 0);
  if (total > TRIP_BUDGET) {
    const joke = TRIP_ITEMS.find((t) => t.joke && packed.includes(t.id));
    return {
      ok: false,
      reason: "budget",
      text: joke ? joke.joke! : `${fcfa(total)} FCFA ? C'est plus que mes ${fcfa(TRIP_BUDGET)} FCFA ! Retire ce qui n'est pas indispensable.`,
      item: joke?.id,
    };
  }
  return { ok: true };
}
