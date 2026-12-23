import type { TeacherNote } from "./liveNotes";
// Ce qui est nouveau pour un·e élève dans sa classe (devoirs, annonces, badges reçus, messages), et les
// règles d'un message de la discussion de classe. Pur : partagé par les routes et testé.

export const MESSAGE_MAX = 1000;

/** Les éléments arrivés après la dernière visite (`seen` absent = tout est nouveau). */
export function unseen<T extends { createdAt: Date }>(items: T[], seen: Date | undefined): T[] {
  return seen ? items.filter((x) => x.createdAt.getTime() > seen.getTime()) : items;
}

export type NewsCounts = { devoirs: number; annonces: number; badges: number; messages: number; prive?: number; commentaires?: number };
export const newsCount = (c: NewsCounts) => c.devoirs + c.annonces + c.badges + c.messages + (c.prive ?? 0) + (c.commentaires ?? 0);

export function cleanMessage(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t && t.length <= MESSAGE_MAX ? t : null;
}

/** Clés de `users.seen` (dernière visite de chaque rubrique). */
export const SEEN_KEYS = ["devoirs", "annonces", "badges"] as const;
export const chatKey = (classId: string) => `chat:${classId}`;
/** Messages privés entre un·e élève et le ou la prof de sa classe. */
export const privateKey = (classId: string, studentId: string) => `prive:${classId}:${studentId}`;
/** « est en train d'écrire » s'efface après ce délai sans nouvelle frappe. */
export const TYPING_MS = 7_000;

/** « Junior est en train d'écrire… », « Junior et Grâce… », « Junior, Grâce et 3 autres… ». */
export function typingLabel(names: string[]): string {
  if (!names.length) return "";
  if (names.length === 1) return `${names[0]} est en train d’écrire…`;
  if (names.length === 2) return `${names[0]} et ${names[1]} sont en train d’écrire…`;
  const more = names.length - 2;
  return `${names[0]}, ${names[1]} et ${more} autre${more > 1 ? "s" : ""} sont en train d’écrire…`;
}

/**
 * Messages privés : sous lequel de MES messages écrire « Vu » (le dernier que l'autre a lu) et « Envoyé » (le dernier,
 * s'il n'est pas encore lu). `seenAt` : dernière fois que l'autre avait la conversation sous les yeux.
 */
export function receipts(msgs: { id: string; authorId: string; createdAt: number }[], me: string, seenAt: number): { seen?: string; sent?: string } {
  const mine = msgs.filter((m) => m.authorId === me);
  const seen = mine.findLast((m) => m.createdAt <= seenAt)?.id;
  const last = mine.at(-1)?.id;
  return { seen, sent: last === seen ? undefined : last };
}

// ---------- la liste des messages privés du ou de la prof ----------

const fold = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Jusqu'à ce nombre d'élèves, la liste les montre tous ; au-delà, seulement les conversations, et une recherche. */
export const SMALL_CLASS = 12;

/** Ce qui s'affiche : les élèves trouvés, sinon les conversations (dans l'ordre reçu). `hidden` : combien restent cachés. */
export function pickThreads<T extends { name: string; last: unknown }>(list: T[], query: string, limit: number): { shown: T[]; hidden: number } {
  const q = fold(query.trim());
  const all = q ? list.filter((s) => fold(s.name).includes(q)) : list.length <= SMALL_CLASS ? list : list.filter((s) => s.last);
  return { shown: all.slice(0, limit), hidden: Math.max(0, all.length - limit) };
}

// ---------- la cloche de l'élève ----------

export type StudentNotifKind = "retard" | "bientot" | "commentaire" | "prive" | "devoir" | "examen" | "badge" | "annonce" | "chat" | "defi";
/** `key` : la même notification d'une lecture à l'autre. `href` : la page où elle mène. */
export type StudentNotif = { key: string; kind: StudentNotifKind; at: number; text: string; href: string; /** le mot du prof à montrer dans le chapitre */ note?: TeacherNote };

export type StudentNewsInput = {
  now: number;
  devoirs: { id: string; title: string; exam: boolean; createdAt: number; isNew: boolean; done: boolean; upcoming: boolean; deadline: number | null }[];
  annonces: { id: string; title: string; at: number }[];
  badges: { id: string; name: string; at: number }[];
  comments: { id: string; teacher: string; exercise: string; text: string; at: number; href: string; note?: TeacherNote }[];
  chat: { unread: number; last: { author: string; text: string; at: number } | null };
  prive: { unread: number; last: { author: string; text: string; at: number } | null };
  defi: { id: string; title: string; startAt: number } | null;
};

const HALF_MONTH = 14 * 86_400_000;
const short = (t: string, n = 80) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

/** Retards et devoirs à rendre dans la journée d'abord, puis le reste du plus récent au plus ancien. */
export function studentNotifs(d: StudentNewsInput): StudentNotif[] {
  const out: StudentNotif[] = [];
  for (const x of d.devoirs) {
    const href = x.exam ? "/eleve/examens" : "/eleve/devoirs";
    const left = x.deadline === null ? null : x.deadline - d.now;
    if (!x.done && left !== null && left < 0 && left > -HALF_MONTH) out.push({ key: `retard:${x.id}`, kind: "retard", at: x.deadline!, text: `En retard : « ${x.title} » n’est pas fini.`, href });
    else if (!x.done && !x.upcoming && left !== null && left >= 0 && left < 86_400_000) out.push({ key: `bientot:${x.id}`, kind: "bientot", at: d.now, text: `« ${x.title} » est à rendre dans moins d’un jour.`, href });
    else if (x.isNew && !x.done) out.push({ key: `devoir:${x.id}`, kind: x.exam ? "examen" : "devoir", at: x.createdAt, text: `${x.exam ? "Nouvel examen" : "Nouveau devoir"} : « ${x.title} ».`, href });
  }
  for (const c of d.comments) out.push({ key: `commentaire:${c.id}`, kind: "commentaire", at: c.at, text: `${c.teacher} a commenté « ${c.exercise} » : ${short(c.text, 140)}`, href: c.href, ...(c.note ? { note: c.note } : {}) });
  const unread = (n: number) => `${n} message${n > 1 ? "s" : ""} non lu${n > 1 ? "s" : ""}`;
  if (d.prive.unread && d.prive.last) out.push({ key: `prive:${d.prive.last.at}`, kind: "prive", at: d.prive.last.at, text: `${d.prive.last.author} t’a écrit : « ${short(d.prive.last.text)} »`, href: "/eleve/prof" });
  if (d.chat.unread && d.chat.last) out.push({ key: `chat:${d.chat.last.at}`, kind: "chat", at: d.chat.last.at, text: `${unread(d.chat.unread)} dans la discussion. Dernier, de ${d.chat.last.author} : « ${short(d.chat.last.text)} »`, href: "/eleve/discussion" });
  for (const a of d.annonces) out.push({ key: `annonce:${a.id}`, kind: "annonce", at: a.at, text: `Annonce : ${a.title}`, href: "/eleve/annonces" });
  for (const b of d.badges) out.push({ key: `badge:${b.id}`, kind: "badge", at: b.at, text: `Tu as reçu le badge « ${b.name} » !`, href: "/eleve/badges" });
  if (d.defi) out.push({ key: `defi:${d.defi.id}`, kind: "defi", at: d.defi.startAt, text: `Défi de la semaine : « ${d.defi.title} ».`, href: "/eleve/defi" });
  const rank = (n: StudentNotif) => (n.kind === "retard" || n.kind === "bientot" ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b) || b.at - a.at);
}
