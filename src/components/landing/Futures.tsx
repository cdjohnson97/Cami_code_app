"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { Mascot } from "../Mascot";
import { big, Two } from "./kit";

/** Ce qui voyage entre l'étudiant et l'entreprise, dans les deux sens. */
const TRIPS = [{ text: "Mon code", w: 130, delay: 0.5, back: false }, { text: "Très bien, on continue", w: 260, delay: 5.5, back: true }];
const ARC = "M 90 300 C 260 40, 640 30, 910 120";
/** Le stage en télétravail : le travail part, le retour revient, et Kya reste chez elle. */
export function Internship() {
  const box = useRef<HTMLDivElement>(null);
  const reduced = !!useReducedMotion();
  const { scrollYProgress } = useScroll({ target: box, offset: ["start 0.8", "center 0.42"] });
  const p = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  return (
    <section id="stage" aria-labelledby="titre-stage" className="scroll-mt-16 overflow-hidden" style={{ background: "var(--paper)" }}>
      <div className="mx-auto max-w-[1200px] px-5 py-24 sm:py-28">
        <h2 id="titre-stage" className={`${big} max-w-[17ch]`}>Un stage en Europe, depuis chez vous.</h2>
        <p className="m-0 mt-4 max-w-[58ch] text-[18px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>Nos entreprises partenaires, en France, accueillent les étudiants en ligne, en télétravail. On rejoint une équipe, on livre du vrai travail, on apprend le métier.</p>
        <div ref={box} className="relative mt-6" aria-hidden="true">
          <svg viewBox="0 0 1000 380" className="block h-auto w-full overflow-visible">
            <path d={ARC} fill="none" stroke="var(--line-strong)" strokeWidth="3" strokeDasharray="3 12" strokeLinecap="round" />
            <motion.path d={ARC} fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" style={{ pathLength: reduced ? 1 : p }} />
            <circle cx="90" cy="300" r="11" fill="var(--accent)" /><circle cx="910" cy="120" r="11" fill="var(--accent)" />
            <text x="120" y="356" textAnchor="middle" className="font-display text-[32px] max-sm:text-[50px]" fontWeight="600" fill="var(--ink)">Chez vous</text>
            <text x="870" y="180" textAnchor="middle" className="font-display text-[32px] max-sm:text-[50px]" fontWeight="600" fill="var(--ink)">L’entreprise</text>
            {!reduced && TRIPS.map((t) => (
              <motion.g key={t.text} style={{ offsetPath: `path("${ARC}")`, offsetRotate: "0deg" }} initial={{ offsetDistance: t.back ? "92%" : "14%", opacity: 0 }} animate={{ offsetDistance: t.back ? "14%" : "92%", opacity: [0, 1, 1, 0] }} transition={{ duration: 5, delay: t.delay, repeat: Infinity, repeatDelay: 5, ease: "easeInOut" }}>
                <g className="max-sm:[transform:scale(1.5)]"><rect x={-t.w / 2} y={-24} width={t.w} height={48} rx={24} fill={t.back ? "var(--success-soft)" : "var(--accent-soft)"} /><text y={7} textAnchor="middle" fill={t.back ? "var(--success-ink)" : "var(--accent)"} className="text-[21px] font-semibold">{t.text}</text></g>
              </motion.g>
            ))}
            <foreignObject x="36" y="176" width="110" height="112" style={{ overflow: "visible" }}><Mascot variant="2d" size={104} mood="coding" interactive={false} /></foreignObject>
          </svg>
        </div>
        <div className="mt-10 grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-3">
          <Two a="Le numérique efface les frontières." b="Un ordinateur et une connexion suffisent pour travailler avec une équipe à Paris, depuis Brazzaville." className="text-[clamp(20px,2vw,26px)]" />
          <Two a="Les jeunes talents ont leur chance." b="Ce qui compte, c’est ce que l’on sait faire, pas l’endroit où l’on vit." className="text-[clamp(20px,2vw,26px)]" />
          <Two a="Les entreprises recrutent." b="Développeurs, analystes de données, spécialistes de l’intelligence artificielle : le marché de l’emploi numérique est en forte demande." className="text-[clamp(20px,2vw,26px)]" />
        </div>
      </div>
    </section>
  );
}

const SCHOOL: [string, string][] = [
  ["Préparez vos élèves à leur époque.", "Du raisonnement à l’intelligence artificielle, un programme complet et progressif, en français."],
  ["Commencez sans matériel particulier.", "Un téléphone suffit, et les leçons s’ouvrent même sans réseau."],
  ["Rendez du temps aux enseignants.", "La correction est automatique. Ils gardent l’essentiel : expliquer, encourager, débloquer."],
  ["Gardez la main.", "Devoirs, examens à heure fixe, exercices maison, aide utilisée par chaque élève : tout se suit."],
];
export function School() {
  return (
    <section id="ecoles" aria-labelledby="titre-ecoles" className="mx-auto max-w-[1200px] scroll-mt-16 px-5 py-24 sm:py-32">
      <h2 id="titre-ecoles" className={`${big} max-w-[20ch]`}>L’éducation se réinvente. Votre école peut mener le mouvement.</h2>
      <ul className="m-0 mt-12 grid list-none grid-cols-1 gap-x-14 gap-y-10 p-0 md:grid-cols-2">
        {SCHOOL.map(([a, b]) => <li key={a}><Two a={a} b={b} className="text-[clamp(21px,2.1vw,28px)]" /></li>)}
      </ul>
    </section>
  );
}
