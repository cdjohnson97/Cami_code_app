"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";

const TEXT =
  "L’école change. L’entreprise change. L’intelligence artificielle redessine les deux, en même temps. KyaCode réunit tout dans une seule plateforme : apprendre à raisonner, à coder, à faire parler les données, puis à diriger ses propres agents. On part de zéro, à tout âge. L’avenir a commencé. Prenez-y votre place.";

/** Notre raison d'être : les mots s'allument au rythme du défilement. */
export function Why() {
  const box = useRef<HTMLParagraphElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: box, offset: ["start 0.85", "end 0.5"] });
  const words = TEXT.split(" ");
  return (
    <section aria-label="Pourquoi KyaCode" className="mx-auto max-w-[1020px] px-5 py-24 sm:py-36">
      <p ref={box} className="m-0 font-display text-[clamp(27px,4.3vw,52px)] font-semibold leading-[1.2] tracking-[-0.02em]">
        <span className="sr-only">{TEXT}</span>
        <span aria-hidden="true">{words.map((w, i) => (reduced ? `${w} ` : <Word key={i} p={scrollYProgress} at={i / words.length}>{w}</Word>))}</span>
      </p>
    </section>
  );
}
function Word({ p, at, children }: { p: MotionValue<number>; at: number; children: string }) {
  const opacity = useTransform(p, [at, at + 0.06], [0.18, 1]);
  return <><motion.span style={{ opacity }}>{children}</motion.span> </>;
}
