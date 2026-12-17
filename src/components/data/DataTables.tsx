"use client";

// Les données de la mission, montrées comme dans un tableur (une case vide est marquée None).
import { DATA, type Dataset } from "@/lib/data/run";
import { card, cardStyle, soft } from "../parts/ui";

const cell = (v: unknown) => (v === null ? <em style={{ color: "var(--error)" }}>None</em> : typeof v === "string" ? <span className="whitespace-pre">{v}</span> : String(v));
const isRows = (d: Dataset): d is Record<string, string | number | null>[] => Array.isArray(d) && typeof d[0] === "object";

export function DataTables({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <section aria-label="Les données" className={`${card} grid gap-5 p-4 sm:p-5`} style={cardStyle}>
      <h2 className="m-0 text-[17px]">Tes données</h2>
      {names.map((name) => {
        const d = DATA[name];
        return (
          <div key={name} className="min-w-0">
            <p className="m-0 mb-1.5 text-[14px]">
              <code className="font-semibold">{name}</code> <span style={soft}>: {isRows(d) ? `${d.length} lignes` : Array.isArray(d) ? `une liste de ${d.length} valeurs` : "un dictionnaire"}</span>
            </p>
            {isRows(d) ? (
              <div className="max-h-[320px] overflow-auto rounded-[10px] border" style={{ borderColor: "var(--line)" }} tabIndex={0} role="region" aria-label={`Tableau ${name}`}>
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead>
                    <tr>{["", ...Object.keys(d[0])].map((k) => <th key={k} scope="col" className="sticky top-0 px-3 py-2 font-semibold" style={{ background: "var(--accent-soft)" }}>{k}</th>)}</tr>
                  </thead>
                  <tbody>
                    {d.map((r, i) => (
                      <tr key={i} className="border-t" style={{ borderColor: "var(--line)" }}>
                        <td className="px-3 py-1.5 text-[12px]" style={soft}>{i}</td>
                        {Object.values(r).map((v, j) => <td key={j} className="px-3 py-1.5">{cell(v)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0 font-mono text-[13px]">
                {(Array.isArray(d) ? (d as (string | number)[]) : Object.entries(d).map(([k, v]) => `"${k}": ${v}`)).map((v, i) => (
                  <li key={i} className="whitespace-pre rounded-[8px] border px-2 py-1" style={{ borderColor: "var(--line)" }}>{Array.isArray(d) && typeof v === "string" ? `"${v}"` : v}</li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
