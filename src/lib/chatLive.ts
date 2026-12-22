import { TYPING_MS } from "./classNews";

// Ce qui voyage en direct dans une discussion (route `messages/flux` → `ClassChat`), et comment l'écran l'applique. Pur, testé.

export type ChatMsg = { id: string; authorId: string; authorName: string; role: "student" | "teacher" | "admin"; text: string; createdAt: number; replyTo: { id: string; authorName: string; text: string } | null };

export type ChatEvent =
  /** Le canal marche : c'est le moment de lire les messages (à l'ouverture et après chaque coupure). */
  | { type: "pret" }
  /** Rien de neuf, le canal est toujours vivant. */
  | { type: "ping" }
  | { type: "message"; message: ChatMsg }
  | { type: "supprime"; id: string }
  | { type: "ecrit"; id: string; name: string }
  /** Messages privés : l'autre a la conversation sous les yeux. */
  | { type: "vu"; id: string; at: number };

export const DELETED = "Message supprimé";

export function applyEvent(list: ChatMsg[], ev: ChatEvent): ChatMsg[] {
  if (ev.type === "message") {
    if (list.some((m) => m.id === ev.message.id)) return list;
    return [...list, ev.message].sort((a, b) => a.createdAt - b.createdAt);
  }
  if (ev.type === "supprime")
    return list.filter((m) => m.id !== ev.id).map((m) => (m.replyTo?.id === ev.id ? { ...m, replyTo: { id: ev.id, authorName: "", text: DELETED } } : m));
  return list;
}

export type Writer = { id: string; name: string; until: number };

/** Qui écrit : ajouté ou prolongé par un signal, retiré dès que son message arrive, ou après quelques secondes sans signal. */
export function applyTyping(list: Writer[], ev: ChatEvent | null, me: string, now: number): Writer[] {
  const gone = ev?.type === "ecrit" ? ev.id : ev?.type === "message" ? ev.message.authorId : null;
  const kept = list.filter((w) => w.until > now && w.id !== gone);
  if (ev?.type === "ecrit" && ev.id !== me) return [...kept, { id: ev.id, name: ev.name, until: now + TYPING_MS }];
  return kept.length === list.length ? list : kept;
}
