"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { Row, Value } from "@/lib/sql/engine";

const MAX_SHOWN = 40;
const show = (v: Value) => (typeof v === "number" ? (Math.round(v * 100) / 100).toLocaleString("fr-FR").replace(/ /g, " ") : v);

type Props = {
  label: string;
  columns: string[];
  types?: string[];
  rows: Row[];
  /** L'identité des lignes, pour les voir se déplacer d'une étape à l'autre. */
  keys?: string[];
  /** Lignes écartées à cette étape. */
  gone?: boolean[];
  /** Lignes ajoutées ou modifiées. */
  fresh?: boolean[];
  /** Numéro de groupe de chaque ligne : un fond sur deux. */
  groups?: number[];
};

export function DataTable({ label, columns, types, rows, keys, gone, fresh, groups }: Props) {
  const reduced = !!useReducedMotion();
  // Une colonne sans texte est une colonne de nombres : alignée à droite, titre compris.
  const right = columns.map((_, j) => rows.some((r) => typeof r[j] === "number") && rows.every((r) => typeof r[j] !== "string"));
  return (
    <div className="max-h-[360px] overflow-auto rounded-[10px] border" style={{ borderColor: "var(--line)" }} tabIndex={0} role="region" aria-label={label}>
      <table className="w-full border-collapse text-left text-[13.5px] tabular-nums">
        <thead>
          <tr>
            {columns.map((c, j) => (
              <th key={j} scope="col" className={`sticky top-0 z-[1] whitespace-nowrap px-3 py-2 font-mono text-[12.5px] font-bold ${right[j] ? "text-right" : ""}`} style={{ background: "var(--accent-soft)", color: "var(--ink)" }}>
                {c}
                {types && <span className="block font-sans text-[11px] font-normal" style={{ color: "var(--ink-soft)" }}>{types[j]}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, MAX_SHOWN).map((r, i) => (
            <motion.tr
              key={keys?.[i] ?? i}
              layout={reduced || !keys ? false : "position"}
              initial={false}
              transition={{ duration: 0.35 }}
              className="border-t"
              style={{
                borderColor: "var(--line)",
                background: fresh?.[i] ? "var(--success-soft)" : groups && groups[i] % 2 ? "var(--accent-soft)" : undefined,
                color: fresh?.[i] ? "var(--success-ink)" : undefined,
                opacity: gone?.[i] ? 0.45 : 1,
                textDecoration: gone?.[i] ? "line-through" : undefined,
              }}
            >
              {r.map((v, j) => (
                <td key={j} className={`whitespace-nowrap px-3 py-1.5 ${right[j] ? "text-right" : ""}`}>
                  {v === null ? <span className="font-mono text-[12px]" style={{ color: "var(--ink-soft)" }}>NULL</span> : show(v)}
                </td>
              ))}
            </motion.tr>
          ))}
          {!rows.length && (
            <tr><td colSpan={Math.max(1, columns.length)} className="px-3 py-3" style={{ color: "var(--ink-soft)" }}>Aucune ligne.</td></tr>
          )}
        </tbody>
      </table>
      {rows.length > MAX_SHOWN && <p className="m-0 px-3 py-2 text-[13px]" style={{ color: "var(--ink-soft)" }}>Et {rows.length - MAX_SHOWN} autres lignes.</p>}
    </div>
  );
}
