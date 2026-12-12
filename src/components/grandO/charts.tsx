"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CLASSES, dureeLisible, type Classe, type Mesure } from "@/lib/complexityLab";

/*
 * Les graphiques du grand O : la forme des courbes (BigOCurves), ce que ça donne pour un vrai n
 * (SizeSlider : étapes et temps à 1 µs l'étape) et les mesures du code de l'élève (MeasuredCurve).
 * SVG + Framer Motion ; mouvement réduit : tout est affiché d'un coup.
 */

export const CLASS_COLOR: Record<Classe, string> = {
  "O(1)": "#1F9D6B",
  "O(log n)": "#2B8FD6",
  "O(n)": "#7A5AF8",
  "O(n log n)": "#D9822B",
  "O(n²)": "#E0533D",
  "O(2ⁿ)": "#B4236C",
};
const EASE = [0.22, 1, 0.36, 1] as const;
const fOf = (c: Classe) => CLASSES.find((k) => k.classe === c)!.f;

// ---- 1. La forme des courbes ---------------------------------------------------------------------

const CW = 560, CH = 300, P = { l: 40, r: 70, t: 14, b: 34 };
const IW = CW - P.l - P.r, IH = CH - P.t - P.b;
const XMAX = 20, YMAX = 60;

export function BigOCurves({ only, highlight }: { only?: Classe[]; highlight?: Classe }) {
  const reduced = !!useReducedMotion();
  const shown = CLASSES.filter((c) => !only || only.includes(c.classe));
  const paths = useMemo(
    () =>
      shown.map((c) => {
        const pts: string[] = [];
        let end = { x: IW, y: 0 };
        for (let i = 0; i <= 200; i++) {
          const n = 1 + (i / 200) * (XMAX - 1);
          const v = c.classe === "O(1)" ? 4 : c.f(n);
          const x = ((n - 1) / (XMAX - 1)) * IW;
          const y = IH - (Math.min(v, YMAX * 1.02) / YMAX) * IH;
          pts.push(`${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`);
          end = { x, y };
          if (v > YMAX) break;
        }
        return { ...c, d: pts.join(" "), end };
      }),
    [shown],
  );
  return (
    <svg viewBox={`0 0 ${CW} ${CH}`} className="block h-auto w-full" role="img" aria-label="Les courbes de complexité : nombre d’étapes selon la taille n">
      <g transform={`translate(${P.l} ${P.t})`}>
        <line x1={0} y1={IH} x2={IW} y2={IH} stroke="var(--line-strong)" />
        <line x1={0} y1={0} x2={0} y2={IH} stroke="var(--line-strong)" />
        <text x={IW} y={IH + 26} textAnchor="end" fontSize="12" fill="var(--ink-soft)">taille des données n →</text>
        <text x={6} y={10} fontSize="12" fill="var(--ink-soft)">↑ nombre d’étapes</text>
        {paths.map((c, k) => {
          const dim = highlight && highlight !== c.classe;
          return (
            <g key={c.classe} opacity={dim ? 0.25 : 1}>
              <motion.path
                d={c.d}
                fill="none"
                stroke={CLASS_COLOR[c.classe]}
                strokeWidth={highlight === c.classe ? 4.5 : 3}
                strokeLinecap="round"
                initial={{ pathLength: reduced ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: reduced ? 0 : 1.3, delay: reduced ? 0 : k * 0.35, ease: EASE }}
              />
              <motion.text
                x={Math.min(c.end.x + 6, IW + 4)}
                y={Math.max(12, c.end.y + 4)}
                fontSize="13"
                fontWeight={700}
                fill={CLASS_COLOR[c.classe]}
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: reduced ? 0 : k * 0.35 + 1.1 }}
              >
                {c.classe}
              </motion.text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

// ---- 2. Pour un vrai n : les étapes et le temps ------------------------------------------------

const fmt = (x: number) => {
  if (!Number.isFinite(x) || x >= 1e15) {
    const e = Number.isFinite(x) ? Math.floor(Math.log10(x)) : Infinity;
    return Number.isFinite(e) ? `≈ 10${String(e).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+d])}` : "astronomique";
  }
  return Math.round(x).toLocaleString("fr-FR");
};

export function SizeSlider({ only, start = 1000 }: { only?: Classe[]; start?: number }) {
  const reduced = !!useReducedMotion();
  const [k, setK] = useState(Math.log10(start)); // n = 10^k
  const n = Math.max(1, Math.round(10 ** k));
  const rows = CLASSES.filter((c) => !only || only.includes(c.classe)).map((c) => {
    const etapes = c.classe === "O(2ⁿ)" && n > 1023 ? Infinity : c.f(n);
    return { ...c, etapes };
  });
  const max = 30; // 10^30 étapes = barre pleine (échelle logarithmique)
  return (
    <div className="space-y-3">
      <label className="block text-[14px]">
        <span className="flex items-baseline justify-between gap-2">
          <b>n = {n.toLocaleString("fr-FR")}</b>
          <span style={{ color: "var(--ink-soft)" }}>1 étape = 1 microseconde</span>
        </span>
        <input
          type="range"
          min={0}
          max={6}
          step={0.01}
          value={k}
          onChange={(e) => setK(+e.target.value)}
          className="w-full accent-[var(--accent)]"
          aria-label="Taille des données n"
          aria-valuetext={`n = ${n}`}
        />
        <span className="flex justify-between text-[11.5px]" style={{ color: "var(--ink-faint)" }}>
          <span>1</span><span>1 000</span><span>1 000 000</span>
        </span>
      </label>
      <ul className="m-0 list-none space-y-2 p-0">
        {rows.map((r) => {
          const w = Number.isFinite(r.etapes) ? Math.min(1, Math.log10(Math.max(1, r.etapes)) / max) : 1;
          return (
            <li key={r.classe} className="grid grid-cols-[78px_1fr] items-center gap-2 text-[13px]">
              <b style={{ color: CLASS_COLOR[r.classe] }}>{r.classe}</b>
              <span className="relative block h-7 overflow-hidden rounded-lg" style={{ background: "var(--bg)" }}>
                <motion.span
                  className="absolute inset-y-0 left-0 rounded-lg"
                  style={{ background: CLASS_COLOR[r.classe], opacity: 0.85 }}
                  animate={{ width: `${Math.max(2, w * 100)}%` }}
                  transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 160, damping: 22 }}
                />
                <span className="relative flex h-full items-center justify-between gap-2 px-2 font-semibold" style={{ color: "var(--ink)", mixBlendMode: "normal" }}>
                  <span className="rounded px-1" style={{ background: "color-mix(in srgb, var(--paper) 75%, transparent)" }}>{fmt(r.etapes)} étape{r.etapes > 1 ? "s" : ""}</span>
                  <span className="rounded px-1" style={{ background: "color-mix(in srgb, var(--paper) 75%, transparent)" }}>
                    {Number.isFinite(r.etapes) ? dureeLisible(r.etapes) : "plus que l’âge de l’Univers"}
                  </span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-[12px]" style={{ color: "var(--ink-faint)" }}>Les barres sont en échelle logarithmique : chaque cran = 10 fois plus d’étapes.</p>
    </div>
  );
}

// ---- 3. Les mesures du code de l'élève ---------------------------------------------------------

const MW = 420, MH = 210, MP = { l: 46, r: 12, t: 12, b: 30 };
const MIW = MW - MP.l - MP.r, MIH = MH - MP.t - MP.b;

export function MeasuredCurve({ points, classe }: { points: Mesure[]; classe: Classe }) {
  const reduced = !!useReducedMotion();
  if (points.length < 2) return null;
  const nMax = Math.max(...points.map((p) => p.n));
  const eMax = Math.max(...points.map((p) => p.etapes)) * 1.1 || 1;
  const x = (n: number) => (n / nMax) * MIW;
  const y = (e: number) => MIH - (e / eMax) * MIH;
  // la courbe de la classe devinée, ajustée sur les mesures (a·f(n) + b)
  const f = fOf(classe);
  const xs = points.map((p) => f(p.n)), ys = points.map((p) => p.etapes);
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
  const vx = xs.reduce((s, v) => s + (v - mx) ** 2, 0);
  const a = vx ? xs.reduce((s, v, i) => s + (v - mx) * (ys[i] - my), 0) / vx : 0;
  const b = my - a * mx;
  const fit = Array.from({ length: 61 }, (_, i) => {
    const n = Math.max(1, (i / 60) * nMax);
    return `${i ? "L" : "M"}${x(n).toFixed(1)},${y(Math.max(0, a * f(n) + b)).toFixed(1)}`;
  }).join(" ");
  const color = CLASS_COLOR[classe];
  return (
    <svg viewBox={`0 0 ${MW} ${MH}`} className="block h-auto w-full" role="img" aria-label={`Étapes mesurées sur ton code : ${classe}`}>
      <g transform={`translate(${MP.l} ${MP.t})`}>
        <line x1={0} y1={MIH} x2={MIW} y2={MIH} stroke="var(--line-strong)" />
        <line x1={0} y1={0} x2={0} y2={MIH} stroke="var(--line-strong)" />
        <text x={MIW} y={MIH + 24} textAnchor="end" fontSize="11" fill="var(--ink-soft)">n</text>
        <text x={-6} y={8} textAnchor="end" fontSize="11" fill="var(--ink-soft)">{Math.round(eMax).toLocaleString("fr-FR")}</text>
        <text x={-6} y={MIH} textAnchor="end" fontSize="11" fill="var(--ink-soft)">0</text>
        <motion.path
          d={fit}
          fill="none"
          stroke={color}
          strokeWidth={2.5}
          strokeDasharray="6 5"
          initial={{ pathLength: reduced ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: reduced ? 0 : 1.2, delay: reduced ? 0 : 0.2 + points.length * 0.15, ease: EASE }}
        />
        {points.map((p, i) => (
          <g key={p.n}>
            <motion.circle
              cx={x(p.n)}
              cy={y(p.etapes)}
              r={6}
              fill={color}
              stroke="var(--paper)"
              strokeWidth={2}
              initial={reduced ? false : { scale: 0 }}
              animate={{ scale: 1 }}
              style={{ transformBox: "fill-box", transformOrigin: "center" }}
              transition={{ type: "spring", stiffness: 400, damping: 16, delay: reduced ? 0 : i * 0.15 }}
            />
            <text x={x(p.n)} y={MIH + 14} textAnchor="middle" fontSize="10.5" fill="var(--ink-faint)">{p.n}</text>
          </g>
        ))}
        <text x={MIW} y={10} textAnchor="end" fontSize="14" fontWeight={800} fill={color}>{classe}</text>
      </g>
    </svg>
  );
}
