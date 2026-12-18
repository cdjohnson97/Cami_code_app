"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { freed, JOBS, kept, REVIEW, STAGES, type Job } from "@/lib/landing/delegation";
import { big, MishkaLive, useSteps } from "./kit";

const CW = 420, CH = 230, TOP = 20; // la courbe : 20 heures au plus
const x = (i: number) => 34 + (i / (STAGES.length - 1)) * (CW - 60);
const y = (hours: number) => CH - 34 - (hours / TOP) * (CH - 64);
const hour = (n: number) => `${Math.round(n)} h`;

/** La part du tracé déjà parcourue, à une étape (les segments n'ont pas tous la même longueur). */
function share(job: Job, stage: number): number {
  const seg = STAGES.slice(1).map((_, i) => Math.hypot(x(i + 1) - x(i), y(freed(job, i + 1)) - y(freed(job, i))));
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
  return sum(seg.slice(0, stage)) / sum(seg);
}

const PROMISES: [string, string][] = [
  ["Plus d’autonomie.", "Vos agents préparent, vous validez. Vous avancez sans attendre qu’on vous aide."],
  ["De nouvelles responsabilités.", "Le temps repris aux tâches répétées va aux clients, aux idées et aux décisions."],
  ["Une longueur d’avance.", "Savoir diriger des agents devient un vrai avantage, dans tous les métiers."],
];

/** KyaCode Pro : la semaine se vide de ses tâches répétées, la courbe monte, le poste évolue. */
export function Work() {
  const reduced = !!useReducedMotion();
  const [id, setId] = useState(JOBS[0].id);
  const { box, step, go } = useSteps(STAGES.length, 1900);
  const job = JOBS.find((j) => j.id === id)!;
  const hours = freed(job, step), max = Math.max(...job.tasks.map((t) => t.hours));
  const t = { duration: reduced ? 0 : 0.8, ease: [0.22, 1, 0.36, 1] as const };
  const curve = STAGES.map((_, i) => `${i ? "L" : "M"}${x(i)},${y(freed(job, i))}`).join(" ");
  return (
    <section id="pros" aria-labelledby="titre-pros" className="scroll-mt-16" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
      <div className="mx-auto max-w-[1200px] px-5 py-24 sm:py-32">
        <div className="flex items-end gap-6">
          <div className="min-w-0 flex-1">
            <h2 id="titre-pros" className={`${big} max-w-[20ch]`} style={{ color: "inherit" }}>Déléguez le répétitif. Prenez de la hauteur.</h2>
            <p className="m-0 mt-5 max-w-[62ch] text-[18px] leading-relaxed">L’intelligence artificielle transforme tous les métiers. KyaCode Pro aide les professionnels à passer au niveau supérieur et à créer des agents adaptés à leur métier, pour automatiser leurs tâches. Découvrez notre formation pratique pour les pros, avec un accompagnement personnalisé.</p>
          </div>
          {/* Mishka, en sweat bleu, présente la formation */}
          <div className="-mb-10 hidden shrink-0 sm:block"><MishkaLive mood="talk" size={300} facing={-1} look={{ outfit: "bleu", accessory: "aucun" }} /></div>
        </div>

        <div ref={box} className="mt-10 rounded-[24px] p-4 sm:p-8" style={{ background: "var(--paper)", color: "var(--ink)" }}>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Choisir un métier">
            {JOBS.map((j) => <button key={j.id} type="button" aria-pressed={j.id === id} onClick={() => setId(j.id)} className="min-h-11 rounded-full px-4 text-[15.5px] font-semibold transition-colors" style={j.id === id ? { background: "var(--accent-soft)", color: "var(--accent)" } : { color: "var(--ink-soft)" }}>{j.name}</button>)}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-2">
            <div>
              <h3 className="m-0 text-[21px]">Une semaine de 35 heures</h3>
              <ul className="m-0 mt-4 grid list-none gap-3 p-0">
                {job.tasks.map((task) => {
                  const mine = kept(task, step), given = mine < task.hours;
                  return (
                    <li key={task.name}>
                      <span className="flex flex-wrap justify-between gap-x-3 text-[16px]"><span className="font-semibold">{task.name}</span><span className="whitespace-nowrap tabular-nums" style={{ color: given ? "var(--success-ink)" : "var(--ink-soft)" }}>{given ? `confié, ${hour(mine)} pour relire` : hour(task.hours)}</span></span>
                      <span className="relative mt-1 block h-3.5 overflow-hidden rounded-full" style={{ width: `${(task.hours / max) * 100}%`, background: "var(--success-soft)" }}>
                        <motion.span className="absolute inset-0 origin-left rounded-full" style={{ background: task.from ? "var(--viz-2)" : "var(--accent)" }} initial={false} animate={{ scaleX: mine / task.hours }} transition={t} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <h3 className="m-0 text-[21px]">Le temps que vous récupérez</h3>
              <p role="status" className="m-0 mt-1 font-display text-[clamp(38px,5vw,60px)] font-semibold leading-tight tabular-nums" style={{ color: "var(--success-ink)" }}>{hour(hours)} <span className="text-[0.42em]">par semaine</span></p>
              <svg viewBox={`0 0 ${CW} ${CH}`} className="block h-auto w-full overflow-visible" role="img" aria-label={`Heures libérées à chaque étape. ${STAGES.map((s, i) => `${s.name}, ${hour(freed(job, i))}`).join(" ; ")}.`}>
                {[0, 10, 20].map((v) => <g key={v}><line x1={34} x2={CW - 26} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={26} y={y(v) + 5} textAnchor="end" fill="var(--ink-soft)" className="text-[14px]">{v}</text></g>)}
                <path d={curve} fill="none" stroke="var(--line-strong)" strokeWidth={2.5} strokeDasharray="3 7" strokeLinecap="round" />
                <motion.path key={id} d={curve} fill="none" stroke="var(--success)" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: share(job, step) }} animate={{ pathLength: share(job, step), opacity: step ? 1 : 0 }} transition={t} />
                <motion.circle r={9} fill="var(--success)" stroke="var(--paper)" strokeWidth={4} initial={false} animate={{ cx: x(step), cy: y(hours) }} transition={t} />
              </svg>
            </div>
          </div>

          <label className="mt-6 block">
            <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-[16px]"><span style={{ color: "var(--ink-soft)" }}>Votre formation</span><b>{STAGES[step].name}</b></span>
            <input type="range" min={0} max={STAGES.length - 1} step={1} value={step} aria-valuetext={STAGES[step].name} onChange={(e) => go(+e.target.value)} className="mt-2 block h-8 w-full" style={{ accentColor: "var(--accent)" }} />
          </label>

          <div className="mt-5 grid grid-cols-1 items-center gap-3 rounded-[18px] p-5 sm:grid-cols-[1fr_auto_1fr]" style={{ background: "var(--bg)" }}>
            <div><span className="text-[15px]" style={{ color: "var(--ink-soft)" }}>Le poste au départ</span><b className="block font-display text-[21px] leading-tight">{job.before}</b></div>
            <motion.b key={step} initial={reduced ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="justify-self-start whitespace-nowrap rounded-full px-5 py-2.5 text-[17px] sm:justify-self-center" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>{STAGES[step].role}</motion.b>
            <div className="sm:text-right"><span className="text-[15px]" style={{ color: "var(--ink-soft)" }}>La perspective</span><b className="block font-display text-[21px] leading-tight transition-colors duration-500" style={{ color: step === STAGES.length - 1 ? "var(--success-ink)" : "var(--ink-soft)" }}>{job.after}</b></div>
          </div>
          <p className="m-0 mt-4 text-[14.5px]" style={{ color: "var(--ink-soft)" }}>Exemple calculé&nbsp;: une tâche confiée garde {REVIEW * 100}&nbsp;% de son temps, pour la relire. Le résultat dépend de votre métier.</p>
        </div>

        <ul className="m-0 mt-14 grid list-none grid-cols-1 gap-x-12 gap-y-8 p-0 md:grid-cols-3">
          {PROMISES.map(([a, b]) => <li key={a}><h3 className="m-0 text-[clamp(21px,2vw,26px)] leading-tight" style={{ color: "inherit" }}>{a}</h3><p className="m-0 mt-2 text-[17px] leading-relaxed">{b}</p></li>)}
        </ul>
      </div>
    </section>
  );
}
