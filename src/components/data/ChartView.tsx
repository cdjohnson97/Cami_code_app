"use client";

// Le dessin d'un graphique demandé avec `plt` (lib/data/run.ts). Il respecte plt.ylim, même quand l'axe trompe : c'est le sujet
// du chapitre 5. La largeur est mesurée, pour que les textes gardent leur taille sur téléphone.
import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { Chart } from "@/lib/data/run";

const H = 300;
const COLORS = ["var(--viz-1)", "var(--viz-2)", "var(--viz-3)", "var(--viz-4)", "var(--viz-5)", "var(--viz-6)"];
const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString("fr-FR");

/** Des graduations rondes qui couvrent [lo, hi] ; `exact` : sans dépasser (plt.ylim). */
function ticks(lo: number, hi: number, exact: boolean): number[] {
  const raw = (hi - lo || 1) / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((s) => s >= raw)!;
  const from = exact ? Math.ceil(lo / step) : Math.floor(lo / step);
  const to = exact ? Math.floor(hi / step) : Math.ceil(hi / step);
  return Array.from({ length: to - from + 1 }, (_, i) => +((from + i) * step).toPrecision(10));
}

type Mark = { key: string; label: string; x: number; y: number };

export function ChartView({ chart }: { chart: Chart }) {
  const zone = useId();
  const reduced = !!useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [on, setOn] = useState<string | null>(null);
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pie = chart.series.find((s) => s.kind === "pie");
  const name = (i: number, s = chart.series[0]) => `${s.x[i]} : ${num(s.y[i])}`;
  const about = chart.title || "Graphique";
  return (
    <figure className="m-0">
      {chart.title && <figcaption className="mb-2 text-[15.5px] font-semibold">{chart.title}</figcaption>}
      <div ref={box} className="min-w-0" style={{ minHeight: H }} onPointerLeave={(e) => e.pointerType === "mouse" && setOn(null)}>
        {w > 0 && (pie ? drawPie() : drawAxes())}
      </div>
      <p className="m-0 min-h-[20px] text-[13px]" style={{ color: "var(--ink-soft)" }} aria-hidden="true">{on ?? "Touche le graphique pour lire une valeur."}</p>
      <details className="mt-1 text-[13px]" style={{ color: "var(--ink-soft)" }}>
        <summary className="cursor-pointer">Voir les valeurs</summary>
        <p className="m-0 mt-1 leading-relaxed">{chart.series.map((s) => s.x.map((_, i) => name(i, s)).join(" · ")).join(" — ")}</p>
      </details>
    </figure>
  );

  function drawPie() {
    const s = pie!;
    const total = s.y.reduce((a, b) => a + b, 0) || 1;
    const R = Math.min(H, w) / 2 - 8;
    const at = (a: number) => `${w / 2 + R * Math.sin(a)} ${H / 2 - R * Math.cos(a)}`;
    const starts = s.y.map((_, i) => (s.y.slice(0, i).reduce((a, b) => a + b, 0) / total) * 2 * Math.PI);
    return (
      <>
        <svg width={w} height={H} role="img" aria-label={about}>
          {s.y.map((v, i) => {
            const a = (v / total) * 2 * Math.PI;
            const common = { fill: COLORS[i % COLORS.length], stroke: "var(--paper)", strokeWidth: 2, onPointerEnter: () => setOn(name(i, s)) };
            return a > 6.283 ? <circle key={i} cx={w / 2} cy={H / 2} r={R} {...common} /> : <path key={i} d={`M ${w / 2} ${H / 2} L ${at(starts[i])} A ${R} ${R} 0 ${a > Math.PI ? 1 : 0} 1 ${at(starts[i] + a)} Z`} {...common} />;
          })}
        </svg>
        <ul className="m-0 mt-2 flex list-none flex-wrap justify-center gap-x-4 gap-y-1 p-0 text-[13px]">
          {s.y.map((v, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
              {s.x[i]} : {num(v)}
            </li>
          ))}
        </ul>
      </>
    );
  }

  function drawAxes() {
    const ys = chart.series.flatMap((s) => s.y);
    const bars = chart.series.some((s) => s.kind === "bar");
    const [min, max] = [Math.min(...ys), Math.max(...ys)];
    const lo = chart.ylim?.[0] ?? (bars || (min >= 0 && min < max * 0.5) ? Math.min(0, min) : min);
    const hi = chart.ylim?.[1] ?? (bars ? Math.max(0, max) : max);
    const ty = ticks(lo, hi, !!chart.ylim);
    const [y0, y1] = chart.ylim ?? [ty[0], ty[ty.length - 1]];
    // Le début d'un axe réglé à la main est toujours écrit : c'est lui qui trompe.
    if (chart.ylim && !(ty[0] - y0 < (y1 - y0) / 12)) ty.unshift(y0);
    const left = Math.max(...ty.map((t) => num(t).length)) * 7.2 + 12;
    const [top, bottom, right] = [chart.ylabel ? 42 : 18, chart.xlabel ? 46 : 28, 10];
    const [iw, ih] = [w - left - right, H - top - bottom];
    const Y = (v: number) => top + ih - ((v - y0) / (y1 - y0 || 1)) * ih;

    // Axe horizontal : des nombres pour un nuage de points (ou une courbe de nombres), sinon une place par nom.
    const numeric = !bars && chart.series.every((s) => s.x.every((x) => typeof x === "number"));
    const names = [...new Set(chart.series.flatMap((s) => s.x))];
    const xs = names as number[];
    const tx = numeric ? ticks(Math.min(...xs), Math.max(...xs), false) : [];
    const X = (x: string | number) => (numeric ? left + (((x as number) - tx[0]) / (tx[tx.length - 1] - tx[0] || 1)) * iw : left + ((names.indexOf(x) + 0.5) / names.length) * iw);
    const slot = iw / names.length;
    const short = (s: string | number) => (String(s).length > 11 ? `${String(s).slice(0, 10)}…` : String(s));
    const every = Math.ceil((Math.max(...names.map((n) => short(n).length)) * 7 + 6) / slot);
    const barW = Math.min(48, slot * 0.66);
    const marks: Mark[] = chart.series.flatMap((s, k) => s.x.map((x, i) => ({ key: `${k}-${i}`, label: name(i, s), x: X(x), y: Y(s.y[i]) })));
    const nearest = (e: React.PointerEvent<SVGSVGElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      const [px, py] = [e.clientX - r.left, e.clientY - r.top];
      const d = (m: Mark) => (numeric ? Math.hypot(m.x - px, m.y - py) : Math.abs(m.x - px));
      setOn(marks.reduce((a, b) => (d(b) < d(a) ? b : a)).label);
    };
    const grow = { duration: reduced ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] as const };
    return (
      <svg width={w} height={H} role="img" aria-label={about} onPointerMove={nearest} onPointerDown={nearest} className="block touch-pan-y">
        <defs><clipPath id={zone}><rect x={left} y={top - 8} width={iw + right} height={ih + 8} /></clipPath></defs>
        {ty.map((t) => (
          <g key={t}>
            <line x1={left} x2={w - right} y1={Y(t)} y2={Y(t)} stroke={t === 0 || t === ty[0] ? "var(--line-strong)" : "var(--line)"} />
            <text x={left - 6} y={Y(t) + 4} textAnchor="end" fontSize="12" fill="var(--ink-soft)">{num(t)}</text>
          </g>
        ))}
        {numeric
          ? tx.map((t) => <text key={t} x={X(t)} y={top + ih + 18} textAnchor="middle" fontSize="12" fill="var(--ink-soft)">{num(t)}</text>)
          : names.map((n, i) => i % every === 0 && <text key={n} x={X(n)} y={top + ih + 18} textAnchor="middle" fontSize="12" fill="var(--ink-soft)">{short(n)}</text>)}
        {chart.ylabel && <text x={2} y={14} fontSize="12" fill="var(--ink-soft)">{chart.ylabel}</text>}
        {chart.xlabel && <text x={left + iw / 2} y={H - 6} textAnchor="middle" fontSize="12" fill="var(--ink-soft)">{chart.xlabel}</text>}
        <g clipPath={`url(#${zone})`}>
          {chart.series.map((s, k) => {
            const color = COLORS[k];
            if (s.kind === "bar")
              return s.x.map((x, i) => {
                const base = Y(Math.max(y0, Math.min(0, y1)));
                const tip = Y(s.y[i]);
                const h = Math.abs(base - tip);
                const r = Math.min(4, h / 2);
                const up = tip < base;
                const [a, b] = [X(x) - barW / 2, X(x) + barW / 2];
                const d = up ? `M${a} ${base}V${tip + r}Q${a} ${tip} ${a + r} ${tip}H${b - r}Q${b} ${tip} ${b} ${tip + r}V${base}Z` : `M${a} ${base}V${tip - r}Q${a} ${tip} ${a + r} ${tip}H${b - r}Q${b} ${tip} ${b} ${tip - r}V${base}Z`;
                return h > 0 && <motion.path key={`${k}-${i}`} d={d} fill={color} style={{ originY: up ? 1 : 0 }} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={grow} />;
              });
            const path = s.x.map((x, i) => `${i ? "L" : "M"}${X(x)} ${Y(s.y[i])}`).join("");
            return (
              <g key={k}>
                {s.kind === "plot" && <motion.path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={grow} />}
                {s.x.map((x, i) => <circle key={i} cx={X(x)} cy={Y(s.y[i])} r={s.kind === "plot" ? 4 : 5.5} fill={color} stroke="var(--paper)" strokeWidth="2" />)}
              </g>
            );
          })}
        </g>
        {bars && names.length <= 6 && chart.series.length === 1 && chart.series[0].x.map((x, i) => <text key={i} x={X(x)} y={Math.max(12, Y(chart.series[0].y[i]) - 6)} textAnchor="middle" fontSize="12.5" fontWeight="600" fill="var(--ink)">{num(chart.series[0].y[i])}</text>)}
      </svg>
    );
  }
}
