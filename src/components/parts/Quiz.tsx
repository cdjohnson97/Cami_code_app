"use client";

// Les exercices à cocher et à ranger (lib/quiz.ts), communs à KyaCode Pro et à la partie Protection.
import { picked, sorted, type PickQuiz, type SortQuiz } from "@/lib/quiz";
import { soft } from "./ui";

export const good = { background: "var(--success-soft)", color: "var(--success-ink)", borderColor: "var(--success)" };
export const bad = { background: "var(--error-soft)", color: "var(--error-ink)", borderColor: "var(--error)" };
const chosen = { background: "var(--accent-soft)", color: "var(--ink)", borderColor: "var(--accent)" };
const plain = { background: "var(--paper)", color: "var(--ink)", borderColor: "var(--line-strong)" };

type Marks = (boolean | null)[] | null;

export function Pick({ ex, answer, marks, open, onChange }: { id: string; ex: PickQuiz; answer: string; marks: Marks; open: boolean; onChange: (v: string) => void }) {
  const sel = picked(answer);
  const toggle = (i: number) => onChange((sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i]).sort((a, b) => a - b).join(","));
  const doc = ex.view === "doc";
  return (
    <div role="group" aria-label={doc ? ex.docTitle : "Réponses possibles"} className={doc ? "rounded-[12px] border p-3 sm:p-4" : "grid grid-cols-1 gap-2 sm:grid-cols-2"} style={doc ? { borderColor: "var(--line-strong)" } : undefined}>
      {doc && <p className="m-0 mb-2 px-2 font-semibold">{ex.docTitle}</p>}
      {ex.items.map((it, i) => {
        const on = sel.includes(i);
        const m = marks?.[i];
        const style = m === true ? good : m === false ? bad : on ? chosen : doc ? { ...plain, borderColor: "transparent" } : plain;
        return (
          <button key={it.t} type="button" aria-pressed={on} onClick={() => toggle(i)} className={`flex w-full items-start gap-3 rounded-[10px] border text-left text-[15.5px] leading-relaxed ${doc ? "mt-0.5 px-2 py-2" : "px-3.5 py-3"}`} style={style}>
            <span aria-hidden="true" className="mt-[3px] flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-[5px] border text-[13px] font-bold" style={{ borderColor: "currentColor", opacity: on ? 1 : 0.45 }}>{m === false ? "✗" : on ? "✓" : ""}</span>
            <span className="min-w-0">
              {it.t}
              {(open || m === false) && <span className="mt-0.5 block text-[14px]" style={m === null || m === undefined ? soft : undefined}>{open && it.ok && !on ? "À choisir. " : ""}{it.why}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Sort({ id, ex, answer, marks, open, onChange }: { id: string; ex: SortQuiz; answer: string; marks: Marks; open: boolean; onChange: (v: string) => void }) {
  const got = sorted(answer, ex.items.length);
  return (
    <ul className="m-0 list-none p-0">
      {ex.items.map((it, i) => (
        <li key={it.t} className="border-t py-3.5 first:border-t-0 first:pt-0" style={{ borderColor: "var(--line)" }}>
          <p id={`${id}-${i}`} className="m-0 text-[16px] leading-snug">{it.t}</p>
          <div role="radiogroup" aria-labelledby={`${id}-${i}`} className="mt-2 flex flex-wrap gap-1.5">
            {ex.cats.map((c, k) => {
              const on = got[i] === k;
              return (
                <button key={c} type="button" role="radio" aria-checked={on} onClick={() => onChange(got.map((g, j) => (j === i ? k : (g ?? "-"))).join(","))} className="min-h-[40px] rounded-[9px] border px-3 text-[14.5px]" style={on ? (marks?.[i] === true ? good : marks?.[i] === false ? bad : chosen) : plain}>
                  {on && <span aria-hidden="true">{marks?.[i] === false ? "✗ " : "✓ "}</span>}{c}
                </button>
              );
            })}
          </div>
          {open && <p className="m-0 mt-1.5 text-[14px]" style={soft}>{got[i] !== it.cat ? `${ex.cats[it.cat]}. ` : ""}{it.why}</p>}
        </li>
      ))}
    </ul>
  );
}
