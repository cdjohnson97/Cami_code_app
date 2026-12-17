"use client";

// Le résultat d'une requête (étape par étape) et les tables de la base : page /sql et panneau de l'extension VS Code.
import { useEffect, useState } from "react";
import { MARKET, type SqlMission, type Verdict } from "@/lib/sql/course";
import type { Db, Result } from "@/lib/sql/engine";
import { card, cardStyle, soft } from "../parts/ui";
import { DataTable } from "./DataTable";

/** Ce que la requête a donné : les lignes touchées, puis le tableau et les étapes du calcul. */
export function Output({ verdict }: { verdict: Verdict }) {
  const { notes, results } = verdict.outcome;
  const last = results.at(-1);
  return (
    <section aria-label="Résultat" className={`${card} min-w-0 p-4`} style={cardStyle}>
      {notes.map((n, i) => <p key={i} className="m-0 mb-2 text-[15px] font-semibold">✓ {n}</p>)}
      {last ? <Steps result={last} /> : <p className="m-0 text-[14px]" style={soft}>Les lignes ajoutées ou modifiées sont en vert dans la table, plus bas.</p>}
    </section>
  );
}

const plural = (n: number) => `${n} ligne${n > 1 ? "s" : ""}`;

function Steps({ result }: { result: Result }) {
  const { steps } = result;
  const [at, setAt] = useState(steps.length - 1);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => {
      if (at >= steps.length - 1) setPlaying(false);
      else setAt(at + 1);
    }, 1900);
    return () => window.clearTimeout(t);
  }, [playing, at, steps.length]);

  const step = steps[at];
  // Une étape qui trie les lignes les montre toutes, les écartées barrées. La dernière étape montre le résultat seul.
  const before = at > 0 && at < steps.length - 1 && ["WHERE", "DISTINCT"].includes(step.clause) ? steps[at - 1] : null;
  const kept = new Set(step.keys);
  const view = before ?? step;
  return (
    <>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="m-0 text-[16px]">{at === steps.length - 1 ? "Résultat" : `Étape ${at + 1} sur ${steps.length}`}</h3>
        <span className="text-[13.5px]" style={soft}>{before ? `${plural(step.rows.length)} sur ${before.rows.length}` : plural(step.rows.length)}</span>
      </div>
      <p aria-live="polite" className="m-0 mb-3 min-h-[2.9em] text-[14.5px] leading-snug sm:min-h-0" style={soft}>
        <b className="font-mono text-[13.5px]" style={{ color: "var(--ink)" }}>{step.clause}</b> {step.label}
      </p>
      <DataTable label="Résultat de la requête" columns={view.columns} rows={view.rows} keys={view.keys} gone={before?.keys.map((k) => !kept.has(k))} groups={step.groups} />
      {steps.length > 1 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Étapes de la requête">
          <button
            className="btn-ghost btn-sm mr-1"
            onClick={() => {
              setPlaying(!playing);
              if (!playing) setAt(0);
            }}
          >
            {playing ? "Pause" : "▶ Voir étape par étape"}
          </button>
          {steps.map((s, i) => (
            <button
              key={i}
              aria-pressed={i === at}
              onClick={() => {
                setPlaying(false);
                setAt(i);
              }}
              className="min-h-[34px] rounded-[8px] border px-2.5 font-mono text-[12.5px] font-semibold"
              style={i === at ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-ink)" } : { borderColor: "var(--line-strong)" }}
            >
              {s.clause}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Les tables de la base, à garder sous les yeux. Après une modification, la table changée s'ouvre toute seule. */
export function Tables({ db, mission, picked, onPick }: { db: Db; mission: SqlMission; picked: string | null; onPick: (t: string) => void }) {
  const names = Object.keys(db);
  const changed = names.find((n) => db[n] !== MARKET[n]);
  const first = names.find((n) => new RegExp(`(FROM|INTO|UPDATE) ${n}\\b`).test(mission.solution));
  const open = [picked, changed, first, names[0]].find((n) => n && n in db);
  const t = open ? db[open] : null;
  const old = new Set((open && MARKET[open]?.rows.map((r) => JSON.stringify(r))) || []);
  return (
    <section aria-label="Les tables de la base" className={`${card} min-w-0 p-4`} style={cardStyle}>
      <h3 className="m-0 text-[16px]">Les tables de la base</h3>
      <div className="my-3 flex flex-wrap gap-1.5">
        {names.map((n) => (
          <button
            key={n}
            aria-pressed={n === open}
            onClick={() => onPick(n)}
            className="min-h-[36px] rounded-[8px] border px-3 font-mono text-[13.5px] font-semibold"
            style={n === open ? { background: "var(--accent-soft)", borderColor: "var(--accent)" } : { borderColor: "var(--line-strong)" }}
          >
            {n} <span className="font-sans text-[12px] font-normal" style={soft}>{db[n].rows.length}</span>
          </button>
        ))}
      </div>
      {t && (
        <DataTable
          key={open}
          label={`Table ${open}`}
          columns={t.cols.map((c) => c.name)}
          types={t.cols.map((c) => (c.pk ? `${c.type}, clé` : c.type))}
          rows={t.rows}
          fresh={t === MARKET[open!] ? undefined : t.rows.map((r) => !old.has(JSON.stringify(r)))}
        />
      )}
    </section>
  );
}
