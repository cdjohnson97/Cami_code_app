"use client";

import { useId, useState } from "react";
import { apiFetch } from "@/lib/api";
import { NOTE_MAX, type NoteReply as Reply } from "@/lib/liveNotes";

// La réponse de l'élève à un commentaire de son ou sa prof (2026-12-23) : bulle du Professeur, devoirs et
// exercices de prof. Une seule réponse par commentaire ; le texte tapé reste là si l'envoi échoue.

export function NoteReplyForm({ noteId, onSent, onCancel }: { noteId: string; onSent: (r: Reply) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  async function send() {
    if (busy || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await apiFetch(`/api/notes/${noteId}/reponse`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: text.trim() }) });
      const d = (await r.json().catch(() => null)) as { reply?: Reply; error?: string } | null;
      if (r.ok && d?.reply) return onSent(d.reply);
      setError(d?.error ?? "Ta réponse n’est pas partie. Réessaie.");
    } catch {
      setError("Pas de connexion : ta réponse n’est pas partie. Réessaie.");
    }
    setBusy(false);
  }

  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <label htmlFor={id} className="mb-1 block text-[13px] font-semibold">Ta réponse</label>
      <textarea
        id={id}
        autoFocus
        value={text}
        maxLength={NOTE_MAX}
        rows={2}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void send();
          }
        }}
        placeholder="Explique ce que tu as compris, ou pose ta question"
        className="block w-full resize-none rounded-lg border px-3 py-2 text-[16px] sm:text-[14px]"
        style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
      />
      {error && <p role="alert" className="m-0 mt-1 text-[13px]" style={{ color: "var(--error)" }}>{error}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || !text.trim()} className="rounded-full px-3 py-1.5 text-[13.5px] font-semibold disabled:opacity-50" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
          {busy ? "Envoi…" : "Envoyer"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-full border px-3 py-1.5 text-[13.5px] font-semibold" style={{ borderColor: "var(--line-strong)", color: "var(--ink)" }}>
          Annuler
        </button>
        <span className="ml-auto text-[12px] tabular-nums" style={{ color: "var(--ink-soft)" }}>{text.length} / {NOTE_MAX}</span>
      </div>
    </form>
  );
}

/** Sous un commentaire déjà affiché : la réponse envoyée, ou un bouton pour répondre. */
export function NoteReply({ noteId, reply }: { noteId: string; reply?: Reply | null }) {
  const [sent, setSent] = useState<Reply | null>(null);
  const [open, setOpen] = useState(false);
  const shown = reply ?? sent;
  if (shown) return <p className="m-0 mt-1 whitespace-pre-wrap break-words text-[13.5px]" style={{ color: "var(--ink-soft)" }}><b>Ta réponse :</b> {shown.text}</p>;
  if (open) return <NoteReplyForm noteId={noteId} onSent={setSent} onCancel={() => setOpen(false)} />;
  return (
    <button type="button" onClick={() => setOpen(true)} className="mt-1 block min-h-8 text-[13.5px] font-semibold underline" style={{ color: "var(--accent)" }}>
      Répondre
    </button>
  );
}
