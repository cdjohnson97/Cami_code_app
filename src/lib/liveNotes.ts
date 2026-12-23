// Les commentaires de l'enseignant·e sur une ligne du code d'un élève (partie 2 de la classe en
// direct). L'élève les reçoit dans la réponse à son signe de vie (site et VS Code), Kya les montre.

export const NOTE_MAX = 300;
export const NOTE_TTL_MS = 86_400_000;

/** `line` 0 = un mot sur tout l'exercice. `exerciseId` : du cours, ou `custom:<id>` (exercice de prof). */
export type NoteInput = { exerciseId: string; line: number; text: string };
/** Ce que reçoit l'élève. */
export type TeacherNote = NoteInput & { id: string; teacher: string; createdAt: number };

/** La réponse de l'élève à un commentaire : une seule par commentaire ; pour continuer, le ou la prof écrit un nouveau mot. */
export type NoteReply = { text: string; at: number };

export function cleanReply(body: unknown): string | null {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>).text : null;
  const text = typeof raw === "string" ? raw.trim() : "";
  return text && text.length <= NOTE_MAX ? text : null;
}

/** La réponse telle qu'on l'envoie au navigateur. */
export const replyView = (r: { text: string; at: Date } | undefined): NoteReply | null => (r ? { text: r.text, at: r.at.getTime() } : null);

export function cleanNote(body: unknown): NoteInput | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const text = typeof b.text === "string" ? b.text.trim() : "";
  const exerciseId = typeof b.exerciseId === "string" && /^([\w-]{1,64}|custom:[0-9a-f]{24})$/.test(b.exerciseId) ? b.exerciseId : null;
  const line = b.line;
  if (!exerciseId || !text || text.length > NOTE_MAX) return null;
  if (typeof line !== "number" || !Number.isInteger(line) || line < 0 || line > 10_000) return null;
  return { exerciseId, line, text };
}

export function pendingNotes<T extends { createdAt: number; readAt: number | null }>(notes: T[], now: number): T[] {
  return notes.filter((n) => !n.readAt && now - n.createdAt <= NOTE_TTL_MS).sort((a, b) => a.createdAt - b.createdAt);
}
