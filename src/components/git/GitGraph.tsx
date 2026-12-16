"use client";

import { useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { layoutGraph } from "@/lib/git/graph";
import { currentBranch, labelsOf, type GitState, type Label } from "@/lib/git/sim";

const ROW = 58, COL = 24, LEFT = 18, TOP = 26;
const COLORS = ["var(--accent)", "var(--part-python)", "var(--part-algo)", "var(--part-avance)", "var(--part-ia)"];
const color = (lane: number) => COLORS[lane % COLORS.length];

const LABEL_STYLE: Record<Label["kind"], React.CSSProperties> = {
  current: { background: "var(--accent)", color: "var(--accent-ink)", borderColor: "var(--accent)" },
  branch: { background: "var(--accent-soft)", color: "var(--ink)", borderColor: "transparent" },
  remote: { background: "transparent", color: "var(--ink-soft)", borderColor: "var(--line-strong)", borderStyle: "dashed" },
  head: { background: "var(--warn-soft)", color: "var(--warn-ink)", borderColor: "transparent" },
};

/** L'historique dessiné : les commits apparaissent et les étiquettes voyagent à chaque commande. */
export function GitGraph({ trail }: { trail: GitState[] }) {
  const reduced = !!useReducedMotion();
  const s = trail[trail.length - 1];
  const nodes = useMemo(() => layoutGraph(trail), [trail]);
  const at = new Map(nodes.map((n) => [n.id, n]));
  const x = (lane: number) => LEFT + lane * COL;
  const y = (row: number) => TOP + row * ROW;
  const lanes = Math.max(1, ...nodes.map((n) => n.lane + 1));
  const move = reduced ? { duration: 0 } : { type: "spring" as const, stiffness: 210, damping: 26 };

  if (!nodes.length)
    return (
      <p className="m-0 flex min-h-[120px] items-center justify-center px-4 text-center text-[14px]" style={{ color: "var(--ink-soft)" }}>
        {s.inited ? `La branche ${currentBranch(s)} attend son premier commit.` : "Aucun historique pour l’instant."}
      </p>
    );

  return (
    <div className="relative" style={{ height: TOP * 2 + (nodes.length - 1) * ROW }}>
      <svg className="absolute left-0 top-0 overflow-visible" width={x(lanes)} height="100%" aria-hidden="true">
        {nodes.flatMap((n) =>
          s.commits[n.id].parents.map((p, i) => {
            const b = at.get(p);
            if (!b) return null;
            const [x1, y1, x2, y2] = [x(n.lane), y(n.row), x(b.lane), y(b.row)];
            // Une fusion (2e parent) tourne en haut ; une nouvelle branche tourne en bas.
            const turn = i ? `C ${x1} ${y1 + 30} ${x2} ${y1 + 18} ${x2} ${y1 + ROW} L ${x2} ${y2}` : `L ${x1} ${y2 - ROW} C ${x1} ${y2 - 18} ${x2} ${y2 - 30} ${x2} ${y2}`;
            const d = `M ${x1} ${y1} ${turn}`;
            return (
              <motion.path
                key={`${n.id}-${p}`}
                d={d}
                initial={{ d, opacity: 0 }}
                animate={{ d, opacity: n.lost ? 0.25 : 1 }}
                transition={move}
                fill="none"
                strokeWidth={3}
                strokeLinecap="round"
                stroke={color(i ? b.lane : n.lane)}
                strokeDasharray={n.lost ? "4 6" : undefined}
              />
            );
          }),
        )}
        {nodes.map((n) => (
          <motion.circle
            key={n.id}
            initial={reduced ? false : { cx: x(n.lane), cy: y(n.row), r: 0 }}
            animate={{ cx: x(n.lane), cy: y(n.row), r: 7.5, opacity: n.lost ? 0.35 : 1 }}
            transition={move}
            fill={s.commits[n.id].parents.length > 1 ? "var(--paper)" : color(n.lane)}
            stroke={color(n.lane)}
            strokeWidth={3}
          />
        ))}
      </svg>
      <ol className="m-0 list-none p-0" aria-label="Historique, du plus récent au plus ancien">
        <AnimatePresence initial={false}>
          {nodes.map((n) => {
            const c = s.commits[n.id];
            return (
              <motion.li
                key={n.id}
                className="absolute right-0 flex min-w-0 flex-col justify-center"
                style={{ left: x(lanes - 1) + 20, height: ROW, top: -ROW / 2 }}
                initial={reduced ? false : { opacity: 0, y: y(n.row) - 14 }}
                animate={{ opacity: n.lost ? 0.45 : 1, y: y(n.row) }}
                exit={{ opacity: 0 }}
                transition={move}
              >
                <span className="truncate text-[14px] font-semibold leading-snug">{c.msg}</span>
                <span className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[12px] leading-snug" style={{ color: "var(--ink-soft)" }}>
                  {labelsOf(s, n.id).map((l) => (
                    <motion.span key={l.name} layoutId={reduced ? undefined : `git-${l.name}`} transition={move} className="rounded-full border px-2 py-px text-[11.5px] font-semibold" style={LABEL_STYLE[l.kind]}>
                      {l.name}
                      {l.kind === "current" && <span className="sr-only"> (tu es ici)</span>}
                    </motion.span>
                  ))}
                  <code className="bg-transparent p-0 text-[12px]">{n.id}</code>
                  <span className="truncate">{n.lost ? "plus dans aucune branche" : c.author}</span>
                </span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </div>
  );
}
