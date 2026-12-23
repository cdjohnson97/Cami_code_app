"use client";

import { NotifBell } from "@/components/NotifBell";
import { apiFetch } from "@/lib/api";
import { openNote } from "@/lib/teacherNotes";
import type { StudentNotifKind } from "@/lib/classNews";
import { refreshClassNews, useClassNews } from "./useClassNews";

// La cloche de l'élève (2026-12-16) : sur le parcours et dans son espace classe. Rien pour qui n'a pas de classe.

const LOOK: Record<StudentNotifKind, { icon: string; bg: string }> = {
  retard: { icon: "⏰", bg: "var(--error-soft)" },
  bientot: { icon: "⏳", bg: "var(--warn-soft)" },
  commentaire: { icon: "📝", bg: "var(--accent-soft)" },
  prive: { icon: "✉️", bg: "var(--accent-soft)" },
  devoir: { icon: "📚", bg: "var(--accent-soft)" },
  examen: { icon: "🎓", bg: "var(--warn-soft)" },
  badge: { icon: "🏅", bg: "var(--success-soft)" },
  annonce: { icon: "📣", bg: "var(--part-ia-soft)" },
  chat: { icon: "💬", bg: "var(--accent-soft)" },
  defi: { icon: "🏆", bg: "var(--warn-soft)" },
};

/** `always` : dans l'espace classe, où le compte du parcours n'est pas chargé. */
export function StudentBell({ always = false, className }: { always?: boolean; className?: string }) {
  const news = useClassNews(always);
  if (!news?.classId) return null;
  return (
    <NotifBell
      className={className}
      storageKey="cami_student_notifs_seen"
      empty="Rien de nouveau depuis la dernière fois."
      now={news.now ?? 0}
      items={(news.notifs ?? []).map((n) => ({
        key: n.key,
        ...LOOK[n.kind],
        text: n.text,
        at: n.at,
        href: n.href,
        // Exercice du cours : la bulle du Professeur montre le mot dans le chapitre (« Compris ! » ou « Répondre » le
        // marque lu). Exercice de prof : sa page montre les mots, l'ouvrir suffit.
        onPick:
          n.note
            ? () => openNote(n.note!)
            : n.kind === "commentaire"
            ? () => void apiFetch(`/api/notes/${n.key.slice("commentaire:".length)}/lu`, { method: "POST" }).then(refreshClassNews).catch(() => {})
            : undefined,
      }))}
    />
  );
}
