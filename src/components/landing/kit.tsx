"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import type { MishkaMood } from "../mishka/Mishka3D";
import { MishkaFigure } from "../mishka/MishkaFigure";
import type { MishkaLook } from "@/lib/mishka";

export const big = "m-0 text-balance text-[clamp(30px,4.6vw,54px)] leading-[1.06] tracking-[-0.02em]";

export const move = "transition-all duration-500 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none";

/**
 * Une petite scène qui se joue une fois, quand on arrive dessus : rend l'étape en cours, de 0 à `delays.length`.
 * `replay` la rejoue. Mouvement réduit : la dernière étape, tout de suite.
 */
export function usePlay(delays: number[]): { box: RefObject<HTMLDivElement | null>; step: number; done: boolean; replay: () => void } {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, amount: 0.45 });
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const end = delays.length;
  useEffect(() => {
    if (!seen || reduced || step >= end) return;
    const t = window.setTimeout(() => setStep(step + 1), delays[step]);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `delays` est une constante de la scène
  }, [seen, reduced, step, end]);
  const at = reduced ? end : step;
  return { box, step: at, done: at >= end, replay: () => setStep(0) };
}

export function Replay({ show, onClick }: { show: boolean; onClick: () => void }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return <button type="button" onClick={onClick} disabled={!show} className="mt-3 min-h-10 rounded-full px-3 text-[14.5px] font-semibold transition-opacity hover:bg-[var(--accent-soft)]" style={{ color: "var(--accent)", opacity: show ? 1 : 0 }}>Revoir</button>;
}

/** Le fait, puis ce qu'il change. */
export const Two = ({ a, b, className = "" }: { a: ReactNode; b: ReactNode; className?: string }) => <p className={`m-0 text-balance font-display font-semibold leading-[1.18] tracking-[-0.01em] ${className}`}>{a} <span style={{ color: "var(--ink-faint)" }}>{b}</span></p>;

/** Des étapes qui s'enchaînent seules une fois à l'écran, jusqu'à la dernière ; choisir une étape arrête l'enchaînement. */
export function useSteps(count: number, every: number): { box: RefObject<HTMLDivElement | null>; step: number; go: (i: number) => void } {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { amount: 0.35 });
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [mine, setMine] = useState(false);
  useEffect(() => {
    if (!seen || mine || reduced || step >= count - 1) return;
    const t = window.setTimeout(() => setStep(step + 1), every);
    return () => window.clearTimeout(t);
  }, [seen, mine, reduced, step, count, every]);
  return { box, step: reduced && !mine ? count - 1 : step, go: (i) => { setMine(true); setStep(i); } };
}

/** Mishka (ou le Professeur) en 3D, seulement à l'écran : les navigateurs limitent le nombre de scènes 3D ouvertes. */
export function MishkaLive({ mood, size, prof, facing, look }: { mood: MishkaMood; size: number; prof?: boolean; facing?: -1 | 1; look?: MishkaLook }) {
  const box = useRef<HTMLDivElement>(null);
  // chargée une fois, juste avant d'arriver à l'écran, puis gardée : la recharger à chaque passage faisait saccader le défilement
  const seen = useInView(box, { margin: "400px", once: true });
  const reduced = !!useReducedMotion();
  return <div ref={box} style={{ width: Math.round(size * 0.7), height: size }}>{seen && <MishkaFigure mood={mood} size={size} prof={prof} facing={facing} look={look} reduced={reduced} />}</div>;
}

/** Une section qui monte doucement en arrivant à l'écran, une seule fois. */
export function Reveal({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  if (reduced) return <>{children}</>;
  return (
    <motion.div initial={{ opacity: 0, y: 56 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.08 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  );
}
