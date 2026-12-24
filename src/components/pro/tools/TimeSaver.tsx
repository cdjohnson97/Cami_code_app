"use client";

import { useMemo } from "react";
import { useAppStore } from "@/store/useAppStore";
import { duration, EXAMPLE, gain, MAX_TASKS, readTasks, TIME_KEY, totals, WEEKS, type TimeTask } from "@/lib/pro/time";
import { card, cardStyle, soft } from "../../parts/ui";
import { inputCls, inputStyle, newId, ToolHead } from "./kit";

const COLUMNS = [
  { id: "times", label: "Fois par semaine", max: 500 },
  { id: "now", label: "Minutes aujourd’hui", max: 2400 },
  { id: "then", label: "Minutes avec l’outil", max: 2400 },
] as const;

export function TimeSaver() {
  const raw = useAppStore((s) => s.code[TIME_KEY]);
  const saveCode = useAppStore((s) => s.saveCode);
  const tasks = useMemo(() => readTasks(raw), [raw]);
  const put = (list: TimeTask[]) => saveCode(TIME_KEY, JSON.stringify(list));
  const edit = (id: string, change: Partial<TimeTask>) => put(tasks.map((t) => (t.id === id ? { ...t, ...change } : t)));
  const add = (t: Omit<TimeTask, "id">) => ({ ...t, id: newId() });
  const t = totals(tasks);
  const most = Math.max(t.now, t.then, 1);

  return (
    <>
      <ToolHead title="Calculateur de temps">
        Notez les tâches de votre semaine et le temps qu’elles prennent, avec et sans intelligence artificielle. Comptez la relecture : elle fait partie du travail.
      </ToolHead>

      {tasks.length === 0 ? (
        <div className="mt-7 flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={() => put([add({ name: "", times: 1, now: 30, then: 20 })])}>Ajouter ma première tâche</button>
          <button type="button" className="btn-ghost" onClick={() => put(EXAMPLE.map(add))}>Partir d’un exemple</button>
        </div>
      ) : (
        <>
          <section className={`${card} mt-7 p-5 sm:p-7`} style={cardStyle} aria-live="polite">
            <p className="m-0 text-[17px]">{t.saved > 0 ? "Vous gagnez" : t.saved < 0 ? "Vous perdez" : "Pas de différence"}</p>
            {t.saved !== 0 && (
              <p className="m-0 font-display text-[clamp(36px,8vw,60px)] font-semibold leading-tight" style={{ color: t.saved > 0 ? "var(--success)" : "var(--error)" }}>
                {duration(t.saved)} <span className="text-[0.42em]">par semaine</span>
              </p>
            )}
            <dl className="m-0 mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 text-[15px]">
              {([["Aujourd’hui", t.now, "var(--ink-faint)"], ["Avec l’outil", t.then, "var(--accent)"]] as const).map(([label, value, color]) => (
                <div key={label} className="contents">
                  <dt>{label}</dt>
                  <dd className="m-0 h-3" aria-hidden="true"><span className="block h-full rounded-r-[4px] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(100 * value) / most}%`, background: color }} /></dd>
                  <dd className="m-0 text-right font-semibold tabular-nums">{duration(value)}</dd>
                </div>
              ))}
            </dl>
            {t.yearHours > 0 && <p className="m-0 mt-4 text-[15px]" style={soft}>Environ {t.yearHours.toLocaleString("fr-FR")} heures par an, sur {WEEKS} semaines de travail. C’est une estimation, faite avec vos chiffres.</p>}
          </section>

          {(t.best.length > 0 || t.worse.length > 0) && (
            <section className="mt-6 max-w-[68ch] text-[16px] leading-relaxed">
              {t.best.length > 0 && <p className="m-0">À confier en premier : <b>{t.best.map((x) => `${x.name || "tâche sans nom"} (${duration(gain(x))})`).join(", ")}</b>.</p>}
              {t.worse.length > 0 && <p className="m-0 mt-2">À garder vous-même, l’outil vous ralentit : <b>{t.worse.map((x) => x.name || "tâche sans nom").join(", ")}</b>.</p>}
            </section>
          )}

          <section className="mt-9">
            <h2 className="m-0 text-[22px]">Mes tâches</h2>
            <p className="m-0 mt-1 text-[15.5px]" style={soft}>Pour un vrai résultat, chronométrez chaque tâche une fois, des deux façons.</p>
            <ul className="m-0 mt-4 grid list-none grid-cols-1 gap-3 p-0">
              {tasks.map((x, i) => (
                <li key={x.id} className={`${card} p-4`} style={cardStyle}>
                  <div className="flex items-center gap-3">
                    <input aria-label={`Nom de la tâche ${i + 1}`} value={x.name} maxLength={80} placeholder="Ex. : Répondre aux mails" onChange={(e) => edit(x.id, { name: e.target.value })} className={`${inputCls} min-w-0 flex-1 font-semibold`} style={inputStyle} />
                    <button type="button" className="min-h-11 shrink-0 text-[14.5px] underline underline-offset-2" style={soft} aria-label={`Retirer ${x.name || `la tâche ${i + 1}`}`} onClick={() => put(tasks.filter((y) => y.id !== x.id))}>Retirer</button>
                  </div>
                  <div className="mt-3 grid grid-cols-3 items-end gap-3">
                    {COLUMNS.map((c) => (
                      <label key={c.id} className="text-[14px] leading-tight" style={soft}>
                        {c.label}
                        <input type="number" inputMode="numeric" min={0} max={c.max} value={x[c.id] || ""} placeholder="0" onChange={(e) => edit(x.id, { [c.id]: Math.min(c.max, Math.max(0, Number(e.target.value) || 0)) })} className={`${inputCls} mt-1 tabular-nums`} style={inputStyle} />
                      </label>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn-ghost" disabled={tasks.length >= MAX_TASKS} onClick={() => put([...tasks, add({ name: "", times: 1, now: 30, then: 20 })])}>Ajouter une tâche</button>
              {tasks.length >= MAX_TASKS && <span className="self-center text-[14.5px]" style={soft}>{MAX_TASKS} tâches au plus.</span>}
            </div>
          </section>
        </>
      )}
    </>
  );
}
