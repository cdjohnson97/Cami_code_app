"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { PART_META } from "@/lib/partMeta";
import type { Chapter, Phase } from "@/lib/types";

export const exerciseAnchor = (id: string) => `exercice-${id}`;

/** En haut du chapitre, toujours visible : une case par exercice (toucher = y aller), et un trait qui suit la lecture. */
export function ChapterProgress({ chapter, phase }: { chapter: Chapter; phase: Phase }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const { scrollYProgress } = useScroll();
  const reading = useSpring(scrollYProgress, { stiffness: 180, damping: 30 });
  const done = chapter.exercises.filter((e) => completed[e.id]).length;
  const all = chapter.exercises.length;
  const color = PART_META[phase.id].color;
  return (
    <div className="sticky top-[63px] z-30 -mx-2 mb-7 overflow-hidden rounded-[14px] border md:top-3" style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}>
      <div className="flex items-center gap-3 px-4 py-1.5">
        <span className="flex-none text-[13px] font-semibold" style={{ color: "var(--ink-soft)" }}>
          Chapitre {phase.chapters.indexOf(chapter) + 1} sur {phase.chapters.length}
        </span>
        <div role="group" aria-label="Exercices du chapitre" className="flex min-w-0 flex-1 gap-1.5">
          {chapter.exercises.map((e, i) => (
            <button
              key={e.id}
              type="button"
              title={e.title}
              aria-label={`Exercice ${i + 1}, ${completed[e.id] ? "réussi" : "à faire"} : ${e.title}`}
              onClick={() => document.getElementById(exerciseAnchor(e.id))?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })}
              className="group flex h-8 min-w-0 flex-1 items-center"
            >
              <span className="block h-2 w-full overflow-hidden rounded-full transition-[height] duration-200 group-hover:h-3" style={{ background: "var(--line-strong)" }}>
                <motion.span className="block h-full w-full origin-left rounded-full" style={{ background: color }} initial={false} animate={{ scaleX: completed[e.id] ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.6, ease: "easeOut" }} />
              </span>
            </button>
          ))}
        </div>
        <span className="flex-none text-[13px] font-semibold" style={{ color: done === all ? "var(--success)" : "var(--ink)" }}>
          {done === all ? "✓ Terminé" : `${done}/${all} réussi${done > 1 ? "s" : ""}`}
        </span>
      </div>
      <motion.div aria-hidden="true" className="h-[3px] origin-left" style={{ background: "var(--accent)", scaleX: reduced ? scrollYProgress : reading }} />
    </div>
  );
}

/** Un bloc du chapitre qui arrive doucement quand on descend jusqu'à lui (une seule fois). */
export function Reveal({ id, children }: { id?: string; children: ReactNode }) {
  const reduced = !!useReducedMotion();
  return (
    <motion.div id={id} className="scroll-mt-32 md:scroll-mt-20" initial={reduced ? false : { opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "0px 0px -60px 0px" }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}
