// Calculateur de temps (/pro/temps) : ce que la personne mesure elle-même, jamais une promesse. Gardé dans
// `code["pro-outil-temps"]`.

export const TIME_KEY = "pro-outil-temps";
export const MAX_TASKS = 20;
/** Semaines travaillées dans une année, congés déduits. */
export const WEEKS = 46;

/** `times` par semaine ; `now` et `then` en minutes, chaque fois. `then` : relecture comprise. */
export type TimeTask = { id: string; name: string; times: number; now: number; then: number };

export const EXAMPLE: Omit<TimeTask, "id">[] = [
  { name: "Répondre aux mails", times: 25, now: 10, then: 6 },
  { name: "Écrire un compte rendu", times: 2, now: 60, then: 25 },
  { name: "Préparer un devis", times: 4, now: 40, then: 30 },
  { name: "Recevoir un client", times: 6, now: 45, then: 45 },
];

const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0);

export function readTasks(raw: string | undefined): TimeTask[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(list)) return [];
    return list.slice(0, MAX_TASKS).flatMap((x) =>
      x && typeof x === "object" && typeof x.id === "string" ? [{ id: x.id, name: String(x.name ?? "").slice(0, 80), times: num(x.times, 500), now: num(x.now, 2400), then: num(x.then, 2400) }] : [],
    );
  } catch {
    return [];
  }
}

/** Minutes gagnées par semaine ; négatif si l'outil fait perdre du temps. */
export const gain = (t: TimeTask) => t.times * (t.now - t.then);

export function totals(tasks: TimeTask[]) {
  const sum = (f: (t: TimeTask) => number) => tasks.reduce((n, t) => n + f(t), 0);
  const now = sum((t) => t.times * t.now);
  const then = sum((t) => t.times * t.then);
  return {
    now,
    then,
    saved: now - then,
    yearHours: Math.round(((now - then) * WEEKS) / 60),
    best: tasks.filter((t) => gain(t) > 0).sort((a, b) => gain(b) - gain(a)).slice(0, 3),
    worse: tasks.filter((t) => gain(t) < 0),
  };
}

/** 95 → « 1 h 35 », 40 → « 40 min ». */
export function duration(minutes: number): string {
  const m = Math.round(Math.abs(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return h ? `${h} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}` : `${rest} min`;
}
