import type { LiveCard, LiveState } from "./classLive";

// Le tableau de bord de l'accueil enseignant (`/enseignant`) : ce que renvoie GET /api/enseignant/tableau
// et les calculs faits dans le navigateur (filtre par classe, jours en heure locale, fil d'activité).
// Voir docs/superpowers/specs/2026-12-14-tableau-enseignant-design.md.

export type DashClass = { id: string; name: string; code: string };
export type DashStudent = { id: string; name: string; classIds: string[]; pct: number; done: number; card: LiveCard };
/** Aide utilisée pour réussir : solution affichée, code collé, ou les deux (null = seul·e). */
export type Help = "solution" | "paste" | "both" | null;
export type DashSuccess = { at: number; studentId: string; exerciseId: string; title: string; help?: Help };

/** L'aide notée dans la progression d'un·e élève pour un exercice. */
export function helpOf(p: { usedSolution?: Record<string, boolean>; usedPaste?: Record<string, boolean> }, exerciseId: string): Help {
  const sol = !!p.usedSolution?.[exerciseId];
  const paste = !!p.usedPaste?.[exerciseId];
  return sol && paste ? "both" : sol ? "solution" : paste ? "paste" : null;
}
export type DashRead = { at: number; studentId: string; text: string };
export type DashHard = { id: string; title: string; chapterTitle: string; stuck: number; started: number; studentIds: string[] };
export type DashDevoir = { id: string; classId: string; title: string; exerciseTitle: string; dueDate: number | null; done: number; total: number };

export type Dashboard = {
  now: number;
  classes: DashClass[];
  students: DashStudent[];
  /** Réussites des 14 derniers jours (au plus 500). */
  recent: DashSuccess[];
  /** Commentaires de l'enseignant·e lus par un·e élève, 14 derniers jours. */
  reads: DashRead[];
  /** Exercices où ça bloque, par classe et pour « all ». */
  hardest: Record<string, DashHard[]>;
  devoirs: DashDevoir[];
};

/** Le tableau réduit à une classe (null = toutes). */
export function pickClass(d: Dashboard, classId: string | null) {
  if (!classId) return { students: d.students, recent: d.recent, reads: d.reads, hardest: d.hardest.all ?? [], devoirs: d.devoirs };
  const students = d.students.filter((s) => s.classIds.includes(classId));
  const ids = new Set(students.map((s) => s.id));
  return {
    students,
    recent: d.recent.filter((r) => ids.has(r.studentId)),
    reads: d.reads.filter((r) => ids.has(r.studentId)),
    hardest: d.hardest[classId] ?? [],
    devoirs: d.devoirs.filter((x) => x.classId === classId),
  };
}

export type Day = { start: number; end: number; count: number };

/** Réussites par jour, en heure locale, les `days` derniers jours (aujourd'hui compris), du plus ancien au plus récent. */
export function dailyCounts(recent: { at: number }[], now: number, days = 14): Day[] {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const out: Day[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const s = new Date(today);
    s.setDate(today.getDate() - i);
    const e = new Date(s);
    e.setDate(s.getDate() + 1);
    out.push({ start: s.getTime(), end: e.getTime(), count: 0 });
  }
  for (const r of recent) {
    const d = out.find((x) => r.at >= x.start && r.at < x.end);
    if (d) d.count++;
  }
  return out;
}

export function liveSplit(students: DashStudent[]): Record<LiveState, number> {
  const split: Record<LiveState, number> = { stuck: 0, active: 0, idle: 0, never: 0 };
  for (const s of students) split[s.card.state]++;
  return split;
}

export type FeedItem = { kind: "pass" | "read"; at: number; studentId: string; studentName: string; className: string; text: string; exerciseId?: string; help?: Help };

/** Réussites et commentaires lus, le plus récent d'abord ; seulement ceux du jour `day` s'il est donné. */
export function activityFeed(d: Dashboard, recent: DashSuccess[], reads: DashRead[], limit = 12, day?: Day): FeedItem[] {
  const byId = new Map(d.students.map((s) => [s.id, s]));
  const className = (id: string) => d.classes.find((c) => byId.get(id)?.classIds[0] === c.id)?.name ?? "";
  const inDay = (at: number) => !day || (at >= day.start && at < day.end);
  const items: FeedItem[] = [
    ...recent.filter((r) => inDay(r.at)).map((r) => ({ kind: "pass" as const, at: r.at, studentId: r.studentId, studentName: byId.get(r.studentId)?.name ?? "Élève", className: className(r.studentId), text: r.title, exerciseId: r.exerciseId, help: r.help ?? null })),
    ...reads.filter((r) => inDay(r.at)).map((r) => ({ kind: "read" as const, at: r.at, studentId: r.studentId, studentName: byId.get(r.studentId)?.name ?? "Élève", className: className(r.studentId), text: r.text })),
  ];
  return items.sort((a, b) => b.at - a.at).slice(0, limit);
}

export type FeedFilter = "all" | "passes" | "helped" | "reads";
const fold = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Le fil filtré : type d'activité et nom d'élève (recherche sans accents). */
export function filterFeed(feed: FeedItem[], kind: FeedFilter, query: string): FeedItem[] {
  const q = fold(query.trim());
  return feed.filter((f) => {
    if (kind === "passes" && f.kind !== "pass") return false;
    if (kind === "helped" && !(f.kind === "pass" && f.help)) return false;
    if (kind === "reads" && f.kind !== "read") return false;
    return !q || fold(f.studentName).includes(q);
  });
}
