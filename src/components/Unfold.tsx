"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

/** Un contenu qui se déroule et se replie (menu, leçons). Fermé, il n'est plus dans la page. */
export function Unfold({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  const reduced = !!useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden"
        >
          <div className={className}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Un anneau qui se remplit (`value` de 0 à 1) autour d'une icône ou d'un numéro. */
export function Ring({ value, size, color, children }: { value: number; size: number; color: string; children?: ReactNode }) {
  const reduced = !!useReducedMotion();
  const width = 2.5;
  const r = (size - width) / 2;
  return (
    <span aria-hidden="true" className="relative flex flex-none items-center justify-center rounded-full" style={{ width: size, height: size, background: "var(--paper)" }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-strong)" strokeWidth={width} />
        {value > 0 && (
          <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: value }} transition={{ duration: reduced ? 0 : 0.7, ease: "easeOut" }} />
        )}
      </svg>
      <span className="relative leading-none">{children}</span>
    </span>
  );
}
