"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { big } from "./kit";

/*
 * L'extension VS Code, en vraies captures (faites par vscode-extension/captures.mjs, avec de faux élèves). Chaque étape montre
 * d'abord l'écran entier, puis la caméra s'approche de l'essentiel. La suite s'enchaîne seule tant qu'on n'a rien choisi.
 */
type Shot = { id: string; title: string; text: string; alt: string; /** le point visé (%) et le grossissement */ to: [x: number, y: number, s: number]; /** sur téléphone, la capture est d'abord recadrée : `left` dit où (%) */ phone: [x: number, y: number, s: number, left: number] };
const SHOTS: Shot[] = [
  { id: "exercice", title: "Coder comme un développeur", text: "L’énoncé et Kya à droite, votre code à gauche. L’erreur est soulignée pendant la frappe.", alt: "Un exercice Python ouvert dans VS Code : la ligne sans deux-points est soulignée en rouge, Kya affiche l’énoncé.", to: [43, 0, 1.75], phone: [0, 0, 1.45, 60] },
  { id: "collage", title: "Un assistant écrit à votre place ?", text: "Mishka le voit et le dit. Le code collé ou inséré d’un coup est compté.", alt: "Mishka prévient l’élève : un bloc de code a été inséré d’un coup, il reste quatre collages sur cinq.", to: [100, 92, 1.9], phone: [100, 88, 1.45, 100] },
  { id: "reussi", title: "Réussir, et passer à la suite", text: "La correction est la même que sur le site, et la progression suit le compte.", alt: "Mishka fête la réussite : chapitre terminé, avec un bouton vers l’exercice suivant.", to: [100, 16, 1.8], phone: [85, 12, 1.4, 100] },
  { id: "prof", title: "Le professeur aussi", text: "Il voit qui bloque, ouvre le code de l’élève et laisse un mot sur la bonne ligne.", alt: "L’espace du professeur dans VS Code : la liste des élèves en direct et un mot laissé sur la ligne 4 du code de Junior.", to: [10, 0, 1.65], phone: [12, 0, 1.2, 0] },
];

export function VsCode() {
  const reduced = !!useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { amount: 0.4 });
  const [at, setAt] = useState(0);
  const [close, setClose] = useState(false); // la caméra s'est approchée
  const [mine, setMine] = useState(false); // le visiteur a choisi : plus d'enchaînement
  const [phone] = useState(() => matchMedia("(max-width: 700px)").matches);

  useEffect(() => {
    if (!seen || reduced) return;
    const zoom = window.setTimeout(() => setClose(true), 1500);
    const next = mine ? 0 : window.setTimeout(() => { setClose(false); setAt((at + 1) % SHOTS.length); }, 6800);
    return () => { window.clearTimeout(zoom); window.clearTimeout(next); };
  }, [seen, reduced, at, mine]);

  return (
    <section id="vscode" aria-labelledby="titre-vscode" className="scroll-mt-16" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
      <div className="mx-auto max-w-[1200px] px-5 py-24 sm:py-28">
        <h2 id="titre-vscode" className={`${big} max-w-[18ch]`} style={{ color: "inherit" }}>Le même cours, dans l’outil des professionnels.</h2>
        <p className="m-0 mt-4 max-w-[60ch] text-[18px] leading-relaxed" style={{ color: "var(--editor-ink-soft)" }}>L’extension KyaCode s’installe dans VS Code, l’éditeur que l’on retrouve en entreprise. On apprend avec les gestes du métier dès le premier jour.</p>
        <div ref={box} className="mt-10 grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_330px] lg:gap-10">
          <div className="relative overflow-clip rounded-[14px]" style={{ aspectRatio: phone ? "4 / 4.2" : "1920 / 1106", background: "#1F1F1F", boxShadow: "0 0 0 1px rgba(232,240,248,0.16)" }}>
            {SHOTS.map((s, i) => {
              const [x, y, z] = phone ? s.phone : s.to;
              const on = i === at, near = on && close && !reduced;
              return (
                <motion.div key={s.id} className="absolute inset-0" aria-hidden={!on} initial={false} animate={{ opacity: on ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.45 }}>
                  <motion.img src={`/vitrine/vscode-${s.id}.webp`} alt={on ? s.alt : ""} width={1920} height={1106} loading="lazy" className="block h-full w-full object-cover" style={{ transformOrigin: `${x}% ${y}%`, objectPosition: `${s.phone[3]}% 0%` }} initial={false} animate={{ scale: near ? z : 1 }} transition={{ duration: near ? 1.5 : 0, ease: [0.65, 0, 0.35, 1] }} />
                </motion.div>
              );
            })}
          </div>
          <ol className="m-0 grid list-none gap-1.5 p-0">
            {SHOTS.map((s, i) => {
              const on = i === at;
              return (
                <li key={s.id}>
                  <button type="button" aria-current={on ? "step" : undefined} onClick={() => { setMine(true); setClose(false); setAt(i); }} className="block w-full rounded-[14px] px-4 py-3 text-left transition-colors duration-300" style={{ background: on ? "rgba(124,196,242,0.16)" : "transparent" }}>
                    <b className="block font-display text-[20px] leading-snug" style={{ color: on ? "#fff" : "var(--editor-ink-soft)" }}>{s.title}</b>
                    {on && <span className="mt-1 block text-[16px] leading-relaxed" style={{ color: "#C3D2E2" }}>{s.text}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
