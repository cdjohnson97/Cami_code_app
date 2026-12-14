"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { findExerciseEntry } from "@/lib/staffExercises";
import { dismissNote, markLine, useTeacherNotes } from "@/lib/teacherNotes";
import { Mascot } from "./Mascot";

// Kya apporte à l'élève le commentaire de son enseignant·e sur une ligne de son code (classe en
// direct). « Voir la ligne » ouvre l'exercice et surligne la ligne ; « Compris ! » prévient le prof.

export function TeacherNoteBubble() {
  const notes = useTeacherNotes();
  const route = useAppStore((s) => s.route);
  const goTo = useAppStore((s) => s.goTo);
  const note = notes[0];
  const entry = note ? findExerciseEntry(note.exerciseId) : undefined;

  function show() {
    if (!note || !entry) return;
    if (!(route.view === "chapter" && route.chapterId === entry.chapterId)) goTo(entry.chapterId);
    // Laisse le chapitre s'afficher avant de surligner (l'éditeur fait défiler jusqu'à la ligne).
    window.setTimeout(() => markLine(note.exerciseId, note.line), 350);
  }

  return (
    <AnimatePresence>
      {note && (
        <motion.div
          key={note.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 30 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className="fixed bottom-4 left-4 right-4 z-[60] flex items-end gap-2 md:left-auto md:right-6 md:max-w-[430px]"
        >
          <div className="shrink-0">
            <Mascot size={64} mood="wave" talking interactive={false} wander={false} />
          </div>
          <div className="relative mb-3 flex-1 rounded-2xl border p-3.5 shadow-lg" style={{ background: "var(--paper)", borderColor: "#E8902A" }}>
            <p className="m-0 text-[12.5px] font-semibold" style={{ color: "#C46F12" }}>
              💬 {note.teacher} t’a laissé un mot{notes.length > 1 ? ` (1 sur ${notes.length})` : ""}
            </p>
            <p className="m-0 mt-1 text-[13px]" style={{ color: "var(--ink-soft)" }}>
              {entry ? `« ${entry.exerciseTitle} », ligne ${note.line}` : `Ligne ${note.line}`}
            </p>
            <p className="m-0 mt-1.5 text-[15px] leading-snug" style={{ color: "var(--ink)" }}>{note.text}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {entry && (
                <button onClick={show} className="rounded-full border px-3 py-1.5 text-[13.5px] font-semibold" style={{ borderColor: "var(--line-strong)", color: "var(--ink)" }}>
                  👀 Voir la ligne
                </button>
              )}
              <button onClick={() => dismissNote(note.id)} className="rounded-full px-3 py-1.5 text-[13.5px] font-semibold" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
                Compris !
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
