"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { big } from "./kit";

/*
 * Trois directions dans les mêmes douze parties : une base commune, puis une ligne par métier, avec un élève qui y voyage.
 * Le plan est couché sur ordinateur, debout sur téléphone.
 */
const TRACKS = [
  { id: "data", who: "Clara", name: "Data", goal: "Analyser et prévoir", stops: ["Bases de données", "Données", "Git"], color: "var(--viz-1)" },
  { id: "ia", who: "Rayane", name: "Ingénierie en intelligence artificielle", goal: "Faire apprendre une machine", stops: ["Python avancé", "Intelligence artificielle", "Données"], color: "var(--viz-2)" },
  { id: "logiciel", who: "Dieuson", name: "Ingénierie logicielle", goal: "Construire des applications", stops: ["Python avancé", "Git", "Sites web"], color: "var(--viz-3)" },
];
const BASE = ["Algorithmes", "Python"];

export function Tracks() {
  const reduced = !!useReducedMotion();
  const [phone] = useState(() => matchMedia("(max-width: 700px)").matches);
  const [w, h] = phone ? [390, 660] : [1100, 470];
  // l'avancée sur le trajet (0 à 1) et la ligne (0, 1, 2)
  const at = (along: number, lane: number): [number, number] => (phone ? [70 + lane * 125, 34 + along * 560] : [60 + along * 900, 70 + lane * 160]);
  const trunk = [at(0, 1), at(0.16, 1)];
  const stop = (lane: number, i: number) => at(0.42 + i * 0.2, lane);
  const path = (lane: number) => {
    const [ax, ay] = trunk[0], [bx, by] = trunk[1], [cx, cy] = stop(lane, 0), [ex, ey] = at(1, lane);
    const mx = (bx + cx) / 2, my = (by + cy) / 2;
    return `M${ax},${ay} L${bx},${by} C${phone ? `${bx},${my} ${cx},${my}` : `${mx},${by} ${mx},${cy}`} ${cx},${cy} L${ex},${ey}`;
  };
  const label = (x: number, y: number, text: string) => {
    const lines = phone ? text.replace("Intelligence ", "Intelligence|").replace("Bases de ", "Bases de|").split("|") : [text];
    return <text x={x} y={y + (phone ? 30 : 36)} textAnchor="middle" fill="var(--ink)" className={phone ? "text-[14px] font-semibold" : "text-[17px] font-semibold"} stroke="var(--bg)" strokeWidth={5} paintOrder="stroke">{lines.map((l, i) => <tspan key={i} x={x} dy={i ? 16 : 0}>{l}</tspan>)}</text>;
  };
  return (
    <section id="voies" aria-labelledby="titre-voies" className="mx-auto max-w-[1200px] scroll-mt-16 px-5 py-24 sm:py-28">
      <h2 id="titre-voies" className={`${big} max-w-[20ch]`}>Une base commune. Trois voies vers les métiers de demain.</h2>
      <svg viewBox={`0 0 ${w} ${h}`} className="mt-10 block h-auto w-full overflow-visible" aria-hidden="true">
        {TRACKS.map((t, lane) => {
          const d = path(lane);
          const [ex, ey] = at(1, lane);
          const ride = { duration: reduced ? 0 : 2.6, delay: reduced ? 0 : lane * 0.35, ease: "easeInOut" as const };
          return (
            <g key={t.id}>
              <path d={d} fill="none" stroke="var(--line-strong)" strokeWidth={5} />
              <motion.path d={d} fill="none" stroke={t.color} strokeWidth={7} strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true, amount: 0.4 }} transition={ride} />
              {t.stops.map((s, i) => { const [x, y] = stop(lane, i); return <g key={s}><circle cx={x} cy={y} r={9} fill="var(--bg)" stroke={t.color} strokeWidth={5} />{label(x, !phone && lane === 0 ? y - 58 : y, s)}</g>; })}
              {/* l'élève, qui arrive au bout de sa voie */}
              <motion.g style={{ offsetPath: `path("${d}")`, offsetRotate: "0deg" }} initial={{ offsetDistance: "0%" }} whileInView={{ offsetDistance: "100%" }} viewport={{ once: true }} transition={ride}>
                <circle r={phone ? 20 : 27} fill={t.color} stroke="var(--bg)" strokeWidth={4} />
                <text y={phone ? 7 : 9} textAnchor="middle" fill="#0B1B2B" className={phone ? "text-[19px] font-bold" : "text-[25px] font-bold"}>{t.who[0]}</text>
              </motion.g>
              <text x={phone ? ex : ex + 38} y={phone ? ey + 44 : ey + 8} textAnchor={phone ? "middle" : "start"} fill="var(--ink)" className={phone ? "text-[17px] font-bold" : "font-display text-[25px] font-semibold"}>{t.who}</text>
            </g>
          );
        })}
        {BASE.map((b, i) => <g key={b}><circle cx={trunk[i][0]} cy={trunk[i][1]} r={10} fill="var(--bg)" stroke="var(--ink)" strokeWidth={5} />{label(trunk[i][0] + (phone ? 68 : 0), trunk[i][1] - (phone ? 25 : 0), b)}</g>)}
      </svg>
      <ul className="m-0 mt-8 grid list-none grid-cols-1 gap-x-10 gap-y-6 p-0 md:grid-cols-3">
        {TRACKS.map((t) => (
          <li key={t.id}>
            <h3 className="m-0 flex items-baseline gap-2.5 text-[22px] leading-tight"><span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: t.color }} />{t.name}</h3>
            <p className="m-0 mt-1.5 text-[17px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>{t.goal}. Au programme&nbsp;: {t.stops.join(", ").toLowerCase().replace("python", "Python").replace("git", "Git")}.</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
