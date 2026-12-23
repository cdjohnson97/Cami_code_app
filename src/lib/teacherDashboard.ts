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
  /** Prénom affiché de l'enseignant·e (accueil « Bonjour … »). */
  name?: string;
  /** Devoirs terminés par un·e élève (tous les exercices réussis), 14 derniers jours. */
  finished?: { devoirId: string; title: string; classId: string; studentId: string; at: number }[];
  /** Messages non lus dans la discussion de chaque classe. */
  /** Messages privés non lus, un par élève. */
  prive?: { classId: string; studentId: string; unread: number; text: string; at: number }[];
  /** Réponses des élèves aux commentaires de l'enseignant·e, 14 derniers jours. */
  replies?: { id: string; classId: string; studentId: string; exerciseId: string; title: string; line: number; text: string; at: number }[];
  /** Devoirs dont l'heure limite est passée, avec les élèves qui n'ont pas fini. */
  late?: { devoirId: string; title: string; classId: string; at: number; studentIds: string[] }[];
  chat?: { classId: string; unread: number; last: { author: string; text: string; at: number } | null }[];
};

/** `key` : la même notification d'une lecture à l'autre (pour savoir ce qui a déjà été vu). */
export type TeacherNotif = { key: string; kind: "stuck" | "finished" | "chat" | "prive" | "late" | "reponse"; at: number; classId: string; studentId?: string; exerciseId?: string; text: string };

/** Les notifications de l'accueil enseignant : élèves bloqué·e·s en tête, puis devoirs finis et messages, du plus récent au plus ancien. */
export function teacherNotifications(d: Dashboard, classId: string | null): TeacherNotif[] {
  const inClass = (c: string) => !classId || c === classId;
  const nameOf = new Map(d.students.map((s) => [s.id, s.name]));
  const out: TeacherNotif[] = [];
  for (const s of d.students)
    if (s.card.state === "stuck" && s.classIds.some(inClass))
      out.push({ key: `stuck:${s.id}:${s.card.exerciseId ?? ""}`, kind: "stuck", at: s.card.seenAt ?? d.now, classId: s.classIds.find(inClass)!, studentId: s.id, text: `${s.name} semble bloqué·e sur « ${s.card.exerciseTitle ?? "un exercice"} »${s.card.fails ? ` (${s.card.fails} essais ratés)` : ""}.` });
  for (const f of d.finished ?? [])
    if (inClass(f.classId)) out.push({ key: `finished:${f.devoirId}:${f.studentId}`, kind: "finished", at: f.at, classId: f.classId, studentId: f.studentId, text: `${nameOf.get(f.studentId) ?? "Un·e élève"} a terminé le devoir « ${f.title} ».` });
  for (const l of d.late ?? []) {
    if (!inClass(l.classId)) continue;
    const names = l.studentIds.map((id) => nameOf.get(id) ?? "Élève");
    out.push({ key: `late:${l.devoirId}:${l.studentIds.length}`, kind: "late", at: l.at, classId: l.classId, text: `En retard sur « ${l.title} » : ${names.slice(0, 3).join(", ")}${names.length > 3 ? ` et ${names.length - 3} autre${names.length > 4 ? "s" : ""}` : ""}.` });
  }
  for (const r of d.replies ?? [])
    if (inClass(r.classId)) out.push({ key: `reponse:${r.id}`, kind: "reponse", at: r.at, classId: r.classId, studentId: r.studentId, exerciseId: r.exerciseId, text: `${nameOf.get(r.studentId) ?? "Un·e élève"} t’a répondu sur « ${r.title} »${r.line ? `, ligne ${r.line}` : ""} : « ${r.text.slice(0, 80)} »` });
  for (const m of d.prive ?? [])
    if (m.unread && inClass(m.classId)) out.push({ key: `prive:${m.studentId}:${m.at}`, kind: "prive", at: m.at, classId: m.classId, studentId: m.studentId, text: `${nameOf.get(m.studentId) ?? "Un·e élève"} t’a écrit en privé : « ${m.text.slice(0, 80)} »` });
  for (const c of d.chat ?? [])
    if (c.unread && inClass(c.classId) && c.last)
      out.push({ key: `chat:${c.classId}:${c.last.at}`, kind: "chat", at: c.last.at, classId: c.classId, text: `${c.unread} nouveau${c.unread > 1 ? "x" : ""} message${c.unread > 1 ? "s" : ""} dans la discussion. Dernier, de ${c.last.author} : « ${c.last.text.slice(0, 80)} »` });
  // Les élèves bloqué·e·s d'abord (c'est urgent), puis le reste du plus récent au plus ancien.
  return out.sort((a, b) => Number(b.kind === "stuck") - Number(a.kind === "stuck") || b.at - a.at);
}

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
