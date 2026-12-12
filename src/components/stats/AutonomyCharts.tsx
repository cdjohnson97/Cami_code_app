"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { ChapterWork, Verdict } from "@/lib/autonomy";

/*
 * L'évolution de la façon de travailler, chapitre par chapitre (ordre du parcours) :
 * 1. une aire empilée (du premier coup / après des essais / avec la solution), qui se dessine de
 *    gauche à droite ; 2. la courbe d'autonomie (0–100) et sa droite de tendance ; 3. le verdict.
 * Survol ou toucher d'un chapitre : son détail. Mouvement réduit : tout est affiché d'un coup.
 */

type Row = ChapterWork & { num: number };

const W = 640, H = 220, PAD = { l: 34, r: 14, t: 14, b: 26 };
const IW = W - PAD.l - PAD.r, IH = H - PAD.t - PAD.b;
const EASE = [0.22, 1, 0.36, 1] as const;

const xs = (n: number) => (n === 1 ? [0, IW] : Array.from({ length: n }, (_, i) => (i / (n - 1)) * IW));
const y = (pct: number) => IH - (pct / 100) * IH;
const smooth = (pts: [number, number][]) =>
  pts.reduce((d, [px, py], i) => {
    if (!i) return `M${px},${py}`;
    const [qx, qy] = pts[i - 1];
    const cx = (qx + px) / 2;
    return `${d} C${cx},${qy} ${cx},${py} ${px},${py}`;
  }, "");

function Grid() {
  return (
    <g>
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line x1={0} x2={IW} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeDasharray={v ? "3 4" : undefined} />
          <text x={-8} y={y(v) + 4} textAnchor="end" fontSize="10" fill="var(--ink-faint)">{v}</text>
        </g>
      ))}
    </g>
  );
}

/** La zone de survol : une bande verticale par chapitre. */
function HoverZones({ n, onPick }: { n: number; onPick: (i: number | null) => void }) {
  const x = xs(n);
  const step = n > 1 ? IW / (n - 1) : IW;
  return (
    <g onMouseLeave={() => onPick(null)}>
      {Array.from({ length: n }, (_, i) => (
        <rect
          key={i}
          x={n === 1 ? 0 : Math.max(0, x[i] - step / 2)}
          width={n === 1 ? IW : step}
          y={0}
          height={IH}
          fill="transparent"
          onMouseEnter={() => onPick(i)}
          onClick={() => onPick(i)}
        />
      ))}
    </g>
  );
}

function Labels({ rows }: { rows: Row[] }) {
  const x = xs(rows.length);
  const every = Math.ceil(rows.length / 12);
  return (
    <g>
      {rows.map((r, i) =>
        i % every === 0 || i === rows.length - 1 ? (
          <text key={r.id} x={rows.length === 1 ? IW / 2 : x[i]} y={IH + 17} textAnchor="middle" fontSize="10" fill="var(--ink-faint)">
            {r.num}
          </text>
        ) : null,
      )}
    </g>
  );
}

export function AutonomyCharts({ rows, verdict }: { rows: Row[]; verdict: Verdict }) {
  const reduced = !!useReducedMotion();
  const [pick, setPick] = useState<number | null>(null);
  const n = rows.length;

  const line = useMemo(() => {
    const x = xs(n);
    const pts = (n === 1 ? [rows[0], rows[0]] : rows).map((r, i) => [x[i], y(r.score)] as [number, number]);
    const mean = rows.reduce((a, r) => a + r.score, 0) / n;
    const t0 = mean - (verdict.slope * (n - 1)) / 2;
    const t1 = mean + (verdict.slope * (n - 1)) / 2;
    const clamp = (v: number) => Math.max(0, Math.min(100, v));
    return { d: smooth(pts), trend: [y(clamp(t0)), y(clamp(t1))] as const };
  }, [rows, n, verdict.slope]);

  if (!n) return null;
  const x = xs(n);
  const sel = pick !== null ? rows[pick] : null;
  const selX = pick !== null ? (n === 1 ? IW / 2 : x[pick]) : 0;
  const draw = { duration: reduced ? 0 : 1.6, ease: EASE };

  const tooltip = sel && (
    <div
      className="pointer-events-none absolute top-1 z-10 w-[200px] rounded-xl px-3 py-2 text-[12.5px] leading-snug"
      style={{
        left: `clamp(0px, calc(${((PAD.l + selX) / W) * 100}% - 100px), calc(100% - 200px))`,
        background: "var(--paper)",
        border: "1px solid var(--line-strong)",
        boxShadow: "var(--shadow)",
      }}
    >
      <b className="block truncate">{sel.num}. {sel.title}</b>
      <span style={{ color: "var(--success-ink)" }}>🎯 {sel.firstTry} du premier coup</span><br />
      <span style={{ color: "var(--warn-ink)" }}>💪 {sel.withMisses} après des essais ({sel.misses} ratés)</span><br />
      <span style={{ color: "var(--error-ink)" }}>🔑 {sel.withHelp} avec de l’aide</span><br />
      <b>Autonomie : {sel.score}/100</b>
    </div>
  );

  const guide = sel && (
    <motion.line x1={selX} x2={selX} y1={0} y2={IH} stroke="var(--ink-soft)" strokeDasharray="2 3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
  );

  return (
    <div className="flex flex-col gap-6">
      {/* la courbe d'autonomie (le graphique empilé par chapitre a été retiré à la demande de l'utilisateur) */}
      <div>
        <h3 className="mb-1 text-[15px] font-semibold">Ton autonomie (sur 100)</h3>
        <p className="mb-2 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
          100 = réussi du premier coup · chaque essai raté enlève 15 points (jamais moins de 40) · solution ou collage = 0.
          La ligne pointillée montre la tendance.
        </p>
        <div className="relative">
          {tooltip}
          <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`Autonomie par chapitre, de ${verdict.first} à ${verdict.last} sur 100`}>
            <defs>
              <clipPath id="autonomy-reveal-2">
                <motion.rect x={0} y={-10} height={IH + 20} initial={{ width: reduced ? IW : 0 }} animate={{ width: IW }} transition={{ ...draw, delay: reduced ? 0 : 0.3 }} />
              </clipPath>
              <linearGradient id="autonomy-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <g transform={`translate(${PAD.l} ${PAD.t})`}>
              <Grid />
              <g clipPath="url(#autonomy-reveal-2)">
                <path d={`${line.d} L${n === 1 ? IW : x[n - 1]},${IH} L0,${IH} Z`} fill="url(#autonomy-fill)" />
              </g>
              <motion.path
                d={line.d}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={3}
                strokeLinecap="round"
                initial={{ pathLength: reduced ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={{ ...draw, delay: reduced ? 0 : 0.3 }}
              />
              {n >= 2 && (
                <motion.line
                  x1={0}
                  x2={x[n - 1]}
                  y1={line.trend[0]}
                  y2={line.trend[1]}
                  stroke="var(--ink-soft)"
                  strokeWidth={1.6}
                  strokeDasharray="6 5"
                  initial={reduced ? false : { opacity: 0 }}
                  animate={{ opacity: 0.9 }}
                  transition={{ delay: reduced ? 0 : 1.9, duration: 0.6 }}
                />
              )}
              {rows.map((r, i) => (
                <motion.circle
                  key={r.id}
                  cx={n === 1 ? IW / 2 : x[i]}
                  cy={y(r.score)}
                  r={pick === i ? 6.5 : 4.5}
                  fill="var(--paper)"
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                  initial={reduced ? false : { scale: 0 }}
                  animate={{ scale: 1 }}
                  style={{ transformBox: "fill-box", transformOrigin: "center" }}
                  transition={{ type: "spring", stiffness: 380, damping: 18, delay: reduced ? 0 : 0.3 + (1.6 * i) / Math.max(1, n - 1) }}
                />
              ))}
              {guide}
              <Labels rows={rows} />
              <HoverZones n={n} onPick={setPick} />
            </g>
          </svg>
        </div>
      </div>
    </div>
  );
}

const VERDICTS: Record<Verdict["kind"], { icon: string; title: string; text: (v: Verdict) => string; tone: string }> = {
  tooEarly: { icon: "🌱", title: "Encore un peu tôt", text: () => "Il faut au moins trois chapitres commencés pour voir une tendance. Continue !", tone: "accent" },
  progress: { icon: "🚀", title: "Tu progresses par toi-même", text: (v) => `Ton autonomie est passée de ${v.first} à ${v.last} sur 100 : tu as besoin de moins en moins d’aide.`, tone: "success" },
  steady: { icon: "⚖️", title: "Tu restes régulier", text: (v) => `Ton autonomie reste autour de ${v.last} sur 100. Pour monter, cherche un peu plus longtemps avant l’indice.`, tone: "accent" },
  effort: { icon: "💪", title: "Il faut plus d’efforts", text: (v) => `Ton autonomie est passée de ${v.first} à ${v.last} sur 100. Essaie au moins trois fois avant d’ouvrir la solution.`, tone: "warn" },
};

export function VerdictCard({ verdict, title }: { verdict: Verdict; title?: string }) {
  const reduced = !!useReducedMotion();
  const v = VERDICTS[verdict.kind];
  return (
    <motion.div
      className="flex items-start gap-3 rounded-xl px-4 py-3.5"
      style={{ background: `var(--${v.tone}-soft)`, border: `1px solid var(--${v.tone})` }}
      initial={reduced ? false : { opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: reduced ? 0 : 2.2, type: "spring", stiffness: 260, damping: 22 }}
    >
      <motion.span
        className="text-[28px] leading-none"
        aria-hidden="true"
        animate={reduced ? undefined : { rotate: [0, -12, 10, 0] }}
        transition={{ delay: 2.5, duration: 0.8, ease: "easeInOut" }}
      >
        {v.icon}
      </motion.span>
      <span>
        <b className="block text-[15.5px]">{title ?? v.title}</b>
        <span className="text-[13.5px]" style={{ color: "var(--ink-soft)" }}>{v.text(verdict)}</span>
      </span>
    </motion.div>
  );
}
