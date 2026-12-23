"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { findExerciseEntry } from "@/lib/staffExercises";
import { dismissNote, markLine, useTeacherNotes } from "@/lib/teacherNotes";
import type { TeacherNote } from "@/lib/liveNotes";
import { NoteReplyForm } from "./class/NoteReply";
import { MishkaFigure } from "./mishka/MishkaFigure";
import type { MishkaMood } from "./mishka/Mishka3D";

// Le Professeur apporte à l'élève le commentaire de son enseignant·e sur une ligne de son code (classe
// en direct) : il entre en marchant, salue, puis parle. « Voir la ligne » ouvre l'exercice et surligne la
// ligne (il la montre du doigt) ; « Compris ! » prévient le prof, « Répondre » lui écrit.

const WALK_MS = 1500;

export function TeacherNoteBubble() {
  const notes = useTeacherNotes();
  return <AnimatePresence>{notes[0] && <Professeur key="professeur" note={notes[0]} count={notes.length} />}</AnimatePresence>;
}

function Professeur({ note, count }: { note: TeacherNote; count: number }) {
  const route = useAppStore((s) => s.route);
  const goTo = useAppStore((s) => s.goTo);
  const reduced = !!useReducedMotion();
  const [mood, setMood] = useState<MishkaMood>(reduced ? "idle" : "walk");
  const [ready, setReady] = useState(false); // il n'entre qu'une fois la 3D chargée ; la bulle n'attend pas
  const [replyTo, setReplyTo] = useState<string | null>(null); // le mot auquel on est en train de répondre
  const entry = findExerciseEntry(note.exerciseId);

  // Chaque geste laisse la place au suivant : il arrive, salue, parle, puis attend.
  useEffect(() => {
    const next: Partial<Record<MishkaMood, [MishkaMood, number]>> = { walk: ["wave", WALK_MS], wave: ["talk", 2600], talk: ["idle", 5000], point: ["idle", 2700] };
    const step = next[mood];
    if (!step || reduced || !ready) return;
    const t = window.setTimeout(() => setMood(step[0]), step[1]);
    return () => window.clearTimeout(t);
  }, [mood, reduced, ready]);

  function show() {
    if (!entry) return;
    setMood("point");
    if (!(route.view === "chapter" && route.chapterId === entry.chapterId)) goTo(entry.chapterId);
    // Laisse le chapitre s'afficher avant de surligner (l'éditeur fait défiler jusqu'à la ligne).
    if (note.line) window.setTimeout(() => markLine(note.exerciseId, note.line), 350);
  }

  function understood() {
    setMood("talk"); // un autre mot suit peut-être
    dismissNote(note.id);
  }

  function replied() {
    setReplyTo(null);
    setMood("talk");
    dismissNote(note.id, false);
  }

  return (
    <motion.div
      data-professeur
      exit={{ opacity: 0, y: 30 }}
      className="pointer-events-none fixed bottom-3 left-3 right-3 z-[60] flex items-end justify-end gap-1 md:left-auto md:right-5 md:max-w-[500px]"
    >
      <motion.div
        key={note.id}
        role="status"
        aria-live="polite"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 28, delay: mood === "walk" ? 0.6 : 0 }}
        className="pointer-events-auto relative mb-3 min-w-0 flex-1 rounded-2xl border p-3.5 shadow-lg"
        style={{ background: "var(--paper)", borderColor: "#E8902A" }}
      >
        <p className="m-0 text-[11.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>Professeur</p>
        <p className="m-0 text-[12.5px] font-semibold" style={{ color: "#C46F12" }}>
          💬 {note.teacher} t’a laissé un mot{count > 1 ? ` (1 sur ${count})` : ""}
        </p>
        <p className="m-0 mt-1 text-[13px]" style={{ color: "var(--ink-soft)" }}>
          {entry ? `« ${entry.exerciseTitle} »${note.line ? `, ligne ${note.line}` : ""}` : note.line ? `Ligne ${note.line}` : ""}
        </p>
        <p className="m-0 mt-1.5 text-[15px] leading-snug" style={{ color: "var(--ink)" }}>{note.text}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {entry && (
            <button onClick={show} className="rounded-full border px-3 py-1.5 text-[13.5px] font-semibold" style={{ borderColor: "var(--line-strong)", color: "var(--ink)" }}>
              {note.line ? "👀 Voir la ligne" : "👀 Voir l’exercice"}
            </button>
          )}
          <button onClick={understood} className="rounded-full px-3 py-1.5 text-[13.5px] font-semibold" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
            Compris !
          </button>
          {replyTo !== note.id && (
            <button onClick={() => setReplyTo(note.id)} className="rounded-full border px-3 py-1.5 text-[13.5px] font-semibold" style={{ borderColor: "var(--line-strong)", color: "var(--ink)" }}>
              Répondre
            </button>
          )}
        </div>
        {replyTo === note.id && <NoteReplyForm noteId={note.id} onSent={replied} onCancel={() => setReplyTo(null)} />}
      </motion.div>
      <motion.div
        initial={reduced ? false : { x: 220 }}
        animate={{ x: ready || reduced ? 0 : 220 }}
        transition={{ duration: WALK_MS / 1000, ease: "linear" }}
        className="-mr-2 shrink-0 max-md:-ml-3 max-md:origin-bottom-right"
      >
        <MishkaFigure prof mood={mood} size={190} reduced={reduced} facing={-1} onReady={() => setReady(true)} />
      </motion.div>
    </motion.div>
  );
}
