"use client";

import { apiFetch } from "@/lib/api";
import { useSyncExternalStore } from "react";
import type { TeacherNote } from "./liveNotes";

// Côté élève (site) : les commentaires du prof reçus avec le signe de vie (LiveBeat), la bulle du Professeur
// qui les montre (TeacherNoteBubble) et la ligne surlignée dans l'éditeur (ExerciseCard).

type State = { notes: TeacherNote[]; marked: { exerciseId: string; line: number } | null };
let state: State = { notes: [], marked: null };
const done = new Set<string>();
const listeners = new Set<() => void>();
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Les commentaires reçus du serveur : on ajoute les nouveaux, sans revenir sur ceux déjà lus ici. */
export function receiveNotes(incoming: TeacherNote[]) {
  const known = new Set(state.notes.map((n) => n.id));
  const fresh = incoming.filter((n) => !known.has(n.id) && !done.has(n.id));
  if (fresh.length) set({ notes: [...state.notes, ...fresh] });
}

/** Un mot rouvert depuis la cloche, même ancien : il passe en premier. */
export function openNote(note: TeacherNote) {
  if (!done.has(note.id)) set({ notes: [note, ...state.notes.filter((n) => n.id !== note.id)] });
}

export function markLine(exerciseId: string, line: number) {
  set({ marked: { exerciseId, line } });
}

/** « Compris ! » : le commentaire disparaît, la ligne n'est plus surlignée, le prof voit « lu ». `tell` false : déjà dit au serveur (une réponse vaut lecture). */
export function dismissNote(id: string, tell = true) {
  done.add(id);
  const note = state.notes.find((n) => n.id === id);
  const stillMarked = note && state.marked?.exerciseId === note.exerciseId && state.marked.line === note.line;
  set({ notes: state.notes.filter((n) => n.id !== id), marked: stillMarked ? null : state.marked });
  if (tell) void apiFetch(`/api/notes/${id}/lu`, { method: "POST" }).catch(() => undefined);
}

export function useTeacherNotes(): TeacherNote[] {
  return useSyncExternalStore(subscribe, () => state.notes, () => state.notes);
}

/** La ligne à surligner dans l'éditeur de cet exercice, ou null. */
export function useMarkedLine(exerciseId: string): number | null {
  return useSyncExternalStore(
    subscribe,
    () => (state.marked?.exerciseId === exerciseId ? state.marked.line : null),
    () => null,
  );
}
