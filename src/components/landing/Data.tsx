"use client";

import { motion, useReducedMotion } from "framer-motion";
import { DAYS, perDay, perProduct, PRODUCTS, SALES } from "@/lib/landing/sales";
import { big, useSteps } from "./kit";

/*
 * « Des chiffres à la décision » : trente lignes de ventes, un point chacune. Les mêmes points se nettoient, se rangent, deviennent
 * des barres, puis la courbe de la semaine. Se joue une fois ; on peut aller à une étape.
 */
const STEPS = [
  { name: "Récolter", text: "Trente ventes, en vrac. On n’y voit rien." },
  { name: "Nettoyer", text: "Quatre lignes sont fausses. On les trouve, on les retire." },
  { name: "Regrouper", text: "Chaque vente rejoint son produit." },
  { name: "Dessiner", text: "Le graphique parle d’un coup d’œil : la mangue domine." },
  { name: "Décider", text: "Une vente sur trois se fait le samedi. C’est vendredi soir qu’il faut remplir l’étal." },
];
const W = 640, H = 400, BASE = 340;
const COLOR = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)"];
const px = (g: number) => 110 + g * 140;
const dx = (g: number) => 70 + g * 100;
const up = (rank: number) => BASE - 14 - rank * 24;
const line = perDay.map((n, g) => `${g ? "L" : "M"}${dx(g)},${up(n - 1)}`).join(" ");

export function Data() {
  const reduced = !!useReducedMotion();
  const { box, step, go } = useSteps(STEPS.length, 2300);
  const show = (on: boolean) => ({ initial: false as const, animate: { opacity: on ? 1 : 0 }, transition: { duration: reduced ? 0 : 0.5 } });
  return (
    <section id="data" aria-labelledby="titre-data" className="scroll-mt-16" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
      <div className="mx-auto max-w-[1200px] px-5 py-24 sm:py-28">
        <h2 id="titre-data" className={`${big} max-w-[18ch]`} style={{ color: "inherit" }}>Faites parler les chiffres. Décidez avant les autres.</h2>
        <p className="m-0 mt-4 max-w-[60ch] text-[18px] leading-relaxed" style={{ color: "#C3D2E2" }}>Toutes les entreprises ont des données. Peu de gens savent les lire. Ici, on apprend à les nettoyer, à les dessiner et à en tirer une décision, avec de vrais graphiques en Python.</p>
        <div ref={box} className="mt-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-12">
          <ol className="m-0 flex list-none flex-wrap gap-1 p-0 lg:flex-col">
            {STEPS.map((s, i) => (
              <li key={s.name}><button type="button" aria-current={i === step ? "step" : undefined} onClick={() => go(i)} className="min-h-11 rounded-full px-4 text-left font-display text-[17px] font-semibold transition-colors duration-300 lg:py-1.5 lg:text-[24px]" style={i === step ? { background: "#7CC4F2", color: "#0B2540" } : { color: i < step ? "#fff" : "var(--editor-ink-soft)" }}>{s.name}</button></li>
            ))}
          </ol>
          <div className="min-w-0 max-w-[760px]">
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${STEPS[step].name}. ${STEPS[step].text}`}>
              <motion.line x1={30} x2={W - 30} y1={BASE} y2={BASE} stroke="rgba(232,240,248,0.35)" strokeWidth={1.5} {...show(step >= 2)} />
              {perProduct.map((n, g) => (
                <g key={g}>
                  <motion.rect x={px(g) - 34} width={68} y={BASE - n * 24} height={n * 24} rx={5} fill={COLOR[g]} style={{ originY: 1 }} initial={false} animate={{ scaleY: step === 3 ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.7, delay: step === 3 && !reduced ? 0.25 + g * 0.1 : 0, ease: [0.22, 1, 0.36, 1] }} />
                  <motion.text x={px(g)} y={BASE - n * 24 - 12} textAnchor="middle" fill="#fff" className="text-[22px] font-semibold max-sm:text-[28px]" {...show(step === 3)}>{n}</motion.text>
                  <motion.text x={px(g)} y={BASE + 34} textAnchor="middle" fill="#fff" className="text-[20px] max-sm:text-[27px]" {...show(step === 2 || step === 3)}>{PRODUCTS[g]}</motion.text>
                </g>
              ))}
              {DAYS.map((d, g) => <motion.text key={d} x={dx(g)} y={BASE + 34} textAnchor="middle" fill={step === 4 && g === 5 ? "#FFC36B" : "#fff"} className="text-[20px] font-semibold max-sm:text-[27px]" {...show(step === 4)}>{d}</motion.text>)}
              {SALES.map((s, i) => {
                const [x, y] = step < 2 ? s.at : step < 4 ? [px(s.product), up(s.productRank)] : [dx(s.day), up(s.dayRank)];
                const thrown = !s.ok && step >= 2;
                const fill = !s.ok ? (step ? "#FF9D5C" : "#8FA6BF") : step < 2 ? "#8FA6BF" : step === 4 ? (s.day === 5 ? "#FFC36B" : "#5AA8E0") : COLOR[s.product];
                // la couleur est sur un cercle ordinaire : Framer Motion ne suit pas un `fill` qui change dans `style`
                return (
                  <motion.g key={i} initial={false} animate={{ x: thrown ? s.at[0] : x, y: thrown ? H + 40 : y, scale: !s.ok && step === 1 ? 1.6 : 1, opacity: step === 3 || thrown ? 0 : 1 }} transition={{ duration: reduced ? 0 : 0.95, delay: reduced || step < 2 ? 0 : (i % 13) * 0.025, ease: [0.5, 0, 0.2, 1] }}>
                    <circle r={10} style={{ fill, transition: "fill .5s" }} />
                  </motion.g>
                );
              })}
              <motion.path d={line} fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ pathLength: step === 4 ? 1 : 0, opacity: step === 4 ? 1 : 0 }} transition={{ duration: reduced ? 0 : 1.1, delay: step === 4 && !reduced ? 0.9 : 0 }} />
            </svg>
            <p role="status" className="m-0 mt-3 min-h-[60px] text-[clamp(18px,1.9vw,23px)] font-semibold leading-snug">{STEPS[step].text}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
