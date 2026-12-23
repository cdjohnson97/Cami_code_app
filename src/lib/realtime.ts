import type { ChatEvent } from "./chatLive";

// Qui a quelle discussion ouverte, en mémoire de CE serveur (2026-12-22). Les routes n'appellent pas `publish` ni `disconnect`
// d'ici, mais ceux de `lib/cloud/relay.ts`, qui préviennent aussi les autres serveurs.

export type Listener = { room: string; userId: string; name: string; send: (e: ChatEvent) => void; close: () => void };

/** Fenêtres ouvertes en même temps par une personne (onglets, téléphone, logiciel). Au-delà : relecture lente. */
export const MAX_PER_USER = 6;

const rooms: Map<string, Set<Listener>> = ((globalThis as { __camiRealtime?: Map<string, Set<Listener>> }).__camiRealtime ??= new Map());

const all = () => [...rooms.values()].flatMap((s) => [...s]);

/** Ajoute un lecteur ; renvoie de quoi le retirer, ou null s'il a déjà trop de fenêtres ouvertes. */
export function subscribe(l: Listener): (() => void) | null {
  if (all().filter((x) => x.userId === l.userId).length >= MAX_PER_USER) return null;
  const set = rooms.get(l.room) ?? new Set<Listener>();
  rooms.set(l.room, set.add(l));
  return () => {
    set.delete(l);
    if (!set.size && rooms.get(l.room) === set) rooms.delete(l.room);
  };
}

/** Envoie à tous ceux qui ont cette discussion ouverte, sauf `except`. */
export function publish(room: string, event: ChatEvent, except?: string) {
  for (const l of [...(rooms.get(room) ?? [])]) if (l.userId !== except) l.send(event);
}

/** Envoie à toutes les discussions ouvertes sur ce serveur. */
export function broadcast(event: ChatEvent) {
  for (const l of all()) l.send(event);
}

export const anyone = () => rooms.size > 0;

/** Cette personne a cette discussion ouverte : son accès a donc déjà été vérifié, inutile de relire la base. */
export function listening(room: string, userId: string): Listener | undefined {
  return [...(rooms.get(room) ?? [])].find((l) => l.userId === userId);
}

/** Élève retiré·e d'une classe : ses discussions de cette classe se ferment tout de suite. */
export function disconnect(userId: string, classId: string) {
  for (const l of all()) if (l.userId === userId && l.room.includes(classId)) l.close();
}
