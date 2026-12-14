"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { Day } from "@/lib/teacherDashboard";

// Graphiques du tableau de bord enseignant : SVG maison + Framer Motion (comme les statistiques de
// l'élève). Tous cliquables au clavier comme à la souris ; le survol affiche la valeur.

const LONG_FMT = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

/** Réussites par jour : une barre par jour, clic = sélectionne le jour (re-clic = désélectionne). */
export function DailyBars({ days, selected, onSelect }: { days: Day[]; selected: number | null; onSelect: (start: number | null) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.count));
  const H = 150;
  const shown = hover ?? selected;
  const info = days.find((d) => d.start === shown);
  return (
    <div>
      <div className="mb-2 h-5 text-[13px]" style={{ color: "var(--ink-soft)" }} aria-live="polite">
        {info ? (
          <>
            <b style={{ color: "var(--ink)" }}>{info.count} réussite{info.count > 1 ? "s" : ""}</b> le {LONG_FMT.format(info.start)}
          </>
        ) : (
          "Survole ou clique sur un jour"
        )}
      </div>
      <div className="flex items-end gap-1.5" style={{ height: H + 22 }} role="group" aria-label="Réussites par jour">
        {days.map((d, i) => {
          const on = selected === d.start;
          const h = d.count ? Math.max(6, (d.count / max) * H) : 3;
          return (
            <button
              key={d.start}
              type="button"
              onClick={() => onSelect(on ? null : d.start)}
              onMouseEnter={() => setHover(d.start)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(d.start)}
              onBlur={() => setHover(null)}
              aria-pressed={on}
              aria-label={`${LONG_FMT.format(d.start)} : ${d.count} réussite${d.count > 1 ? "s" : ""}`}
              className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            >
              <motion.span
                className="w-full rounded-t-md"
                initial={{ height: 0 }}
                animate={{ height: h }}
                transition={{ duration: 0.6, delay: i * 0.025, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  background: on ? "var(--accent)" : d.count ? "color-mix(in srgb, var(--accent) 55%, transparent)" : "var(--line)",
                  outline: hover === d.start && !on ? "2px solid var(--accent)" : undefined,
                }}
              />
              <span className="w-full truncate text-center text-[10.5px]" style={{ color: on ? "var(--accent)" : "var(--ink-faint)" }}>
                {new Date(d.start).getDate()}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export type Slice = { key: string; label: string; value: number; color: string };

/** Anneau : une part par état ; clic sur une part (ou sa légende) = sélection. */
export function Donut({ slices, selected, onSelect, center }: { slices: Slice[]; selected: string | null; onSelect: (k: string | null) => void; center: { value: number; label: string } }) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const R = 62;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg viewBox="0 0 160 160" width={160} height={160} role="img" aria-label="Répartition des élèves" className="shrink-0">
        <circle cx={80} cy={80} r={R} fill="none" stroke="var(--line)" strokeWidth={18} />
        {total > 0 &&
          slices.map((s) => {
            const len = (s.value / total) * C;
            const dash = `${Math.max(0, len - (s.value && slices.filter((x) => x.value).length > 1 ? 2 : 0))} ${C}`;
            const el = (
              <motion.circle
                key={s.key}
                cx={80}
                cy={80}
                r={R}
                fill="none"
                stroke={s.color}
                strokeWidth={selected === s.key ? 24 : 18}
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                transform="rotate(-90 80 80)"
                initial={{ opacity: 0 }}
                animate={{ opacity: selected && selected !== s.key ? 0.35 : 1 }}
                transition={{ duration: 0.4 }}
                style={{ cursor: s.value ? "pointer" : "default" }}
                onClick={() => s.value && onSelect(selected === s.key ? null : s.key)}
              />
            );
            offset += len;
            return el;
          })}
        <text x={80} y={78} textAnchor="middle" fontSize={30} fontWeight={700} fill="var(--ink)">{center.value}</text>
        <text x={80} y={98} textAnchor="middle" fontSize={11} fill="var(--ink-soft)">{center.label}</text>
      </svg>
      <ul className="m-0 flex w-full list-none flex-col gap-1 p-0">
        {slices.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              disabled={!s.value}
              onClick={() => onSelect(selected === s.key ? null : s.key)}
              aria-pressed={selected === s.key}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[14px] disabled:opacity-50"
              style={{ background: selected === s.key ? "var(--accent-soft)" : undefined }}
            >
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="flex-1">{s.label}</span>
              <b>{s.value}</b>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type Bar = { key: string; label: string; sub?: string; value: number; max: number; color?: string; text?: string };

/** Barres horizontales cliquables (progression par classe ou par élève, exercices où ça bloque). */
export function HBars({ bars, onPick, active, empty }: { bars: Bar[]; onPick?: (k: string) => void; active?: string | null; empty: string }) {
  if (!bars.length) return <p className="m-0 text-[14px]" style={{ color: "var(--ink-soft)" }}>{empty}</p>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {bars.map((b, i) => (
        <li key={b.key}>
          <button
            type="button"
            onClick={() => onPick?.(b.key)}
            disabled={!onPick}
            aria-pressed={active === b.key}
            className="w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]"
            style={{ background: active === b.key ? "var(--accent-soft)" : undefined, cursor: onPick ? "pointer" : "default" }}
          >
            <div className="flex items-baseline gap-2 text-[14px]">
              <span className="min-w-0 flex-1 truncate font-medium" style={{ color: "var(--ink)" }}>{b.label}</span>
              {b.sub && <span className="hidden truncate text-[12px] sm:inline" style={{ color: "var(--ink-faint)" }}>{b.sub}</span>}
              <b className="shrink-0 tabular-nums">{b.text ?? b.value}</b>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
              <motion.div
                className="h-full origin-left rounded-full"
                style={{ background: b.color ?? "var(--accent)", width: "100%" }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: b.max ? b.value / b.max : 0 }}
                transition={{ duration: 0.7, delay: i * 0.04, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
