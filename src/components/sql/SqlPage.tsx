"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { registerPaste } from "@/lib/registerPaste";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import { judgeSql, MARKET, MAX_SQL, SQL_CHAPTERS, type SqlMission, type Verdict } from "@/lib/sql/course";
import type { Db, Result } from "@/lib/sql/engine";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { CodeEditor } from "../CodeEditor";
import { Confetti } from "../Confetti";
import { card, cardStyle, firstIn, Hints, MissionCard, nextIn, PartGate, PartHeader, soft, Won } from "../parts/PartKit";
import { DataTable } from "./DataTable";

/*
 * Le parcours SQL : on écrit de vraies requêtes sur la base d'un marché, exécutées par lib/sql/engine.ts dans le navigateur.
 * La base repart de zéro à chaque lancement ; seule la requête est gardée (`code["sql-…"]`).
 */
export function SqlPage({ chapterId }: { chapterId?: string }) {
  return <PartGate name="SQL" chapters={SQL_CHAPTERS} chapterId={chapterId}>{(id) => <SqlCourse chapterId={id} />}</PartGate>;
}

type Mine = {
  id: string;
  /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */
  practice: string | null;
  ran: Verdict | null;
  /** Le texte qui a été lancé. */
  ranCode: string;
  hints: number;
  table: string | null;
};
const blank = (id: string): Mine => ({ id, practice: null, ran: null, ranCode: "", hints: 0, table: null });

function SqlCourse({ chapterId }: { chapterId: string }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const code = useAppStore((s) => s.code);
  const soundOn = useAppStore((s) => s.soundOn);
  const { saveCode, completeExercise, recordUsedSolution, goTo } = useAppStore.getState();

  const chapter = SQL_CHAPTERS.find((c) => c.id === chapterId)!;
  const [picked, setId] = useState(() => firstIn(chapter, completed).id);
  // Chapitre changé par l'adresse (menu, bouton Retour) : on prend sa première mission à faire.
  if (!chapter.missions.some((m) => m.id === picked)) setId(firstIn(chapter, completed).id);
  const id = chapter.missions.some((m) => m.id === picked) ? picked : firstIn(chapter, completed).id;
  const [mine, setMine] = useState<Mine>(() => blank(id));
  const { practice, ran, ranCode, hints, table } = mine.id === id ? mine : blank(id);
  const patch = (p: Partial<Mine>) => setMine((m) => ({ ...(m.id === id ? m : blank(id)), ...p }));
  const [mood, setMood] = useState<MascotMood>("idle");
  const [party, setParty] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const won = useRef<HTMLElement>(null);

  useEffect(() => setSoundEnabled(soundOn), [soundOn]);
  useEffect(() => {
    if (mood === "idle") return;
    const t = window.setTimeout(() => setMood("idle"), 2600);
    return () => window.clearTimeout(t);
  }, [mood]);
  useEffect(() => {
    if (party) won.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
  }, [party, reduced]);

  const mission = chapter.missions.find((m) => m.id === id)!;
  const done = !!completed[id];
  const text = practice ?? code[id] ?? mission.starter ?? "";
  const finished = ran ? ran.ok : done && practice === null;
  const errorLine = ran?.outcome.error && text === ranCode ? ran.outcome.error.line || null : null;

  const write = (t: string) => {
    const next = t.slice(0, MAX_SQL);
    if (done) patch({ practice: next });
    else saveCode(id, next);
  };
  const pick = (m: SqlMission) => {
    setId(m.id);
    sfx.tap();
    const to = SQL_CHAPTERS.find((c) => c.missions.includes(m))!;
    if (to !== chapter) return goTo(to.id);
    top.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };
  const launch = () => {
    if (!text.trim()) return;
    const verdict = judgeSql(mission, text);
    patch({ ran: verdict, ranCode: text, table: null, ...(done ? { practice: text } : {}) });
    if (verdict.ok) {
      if (!done) {
        saveCode(id, text);
        completeExercise(id, chapter.id);
      }
      setParty((n) => n + 1);
      setMood("victory");
      sfx.success();
    } else if (verdict.outcome.error) {
      setMood("curious");
      sfx.oops();
    } else {
      setMood("think");
      sfx.pop();
    }
  };

  const next = nextIn(SQL_CHAPTERS, chapter, mission, completed);
  const solution = useMemo(() => highlightCode(mission.solution, "sql"), [mission]);
  const error = ran?.outcome.error;

  return (
    <div ref={top} className="mx-auto flex max-w-3xl scroll-mt-4 flex-col gap-5">
      <Confetti token={party} />
      <PartHeader title="SQL : fais parler les données" subtitle="Écris de vraies requêtes sur la base d’un marché de Brazzaville, et regarde chaque étape du calcul. Rien à installer." chapters={SQL_CHAPTERS} chapter={chapter} />
      <MissionCard chapter={chapter} mission={mission} mood={mood} onPick={pick} />

      <section
        aria-label="Ta requête"
        onKeyDownCapture={(e) => {
          if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
          e.preventDefault();
          e.stopPropagation();
          launch();
        }}
      >
        <CodeEditor key={id} value={text} onChange={write} lang="sql" markLine={errorLine} onPasteCode={() => done || registerPaste(id).left !== undefined} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={launch} disabled={!text.trim()}>Lancer la requête</button>
          <span className="hidden text-[13px] md:inline" style={soft}>ou Ctrl + Entrée</span>
        </div>
      </section>

      {ran && !ran.ok && (
        <div role="alert" className="rounded-[12px] p-3.5 text-[15px] leading-relaxed" style={error ? { background: "var(--error-soft)", color: "var(--error-ink)" } : { background: "var(--warn-soft)", color: "var(--warn-ink)" }}>
          <p className="m-0 font-semibold">{error && error.line > 0 && ranCode.includes("\n") ? `Ligne ${error.line} : ` : ""}{ran.message}</p>
          {error?.hint && <p className="m-0 mt-1">{error.hint}</p>}
        </div>
      )}
      {finished && (
        <Won
          key={id}
          ref={won}
          win={mission.win}
          end="Tu as vu tout le parcours SQL. Bravo !"
          onNext={next && (() => pick(next))}
          onRestart={() => setMine({ ...blank(id), practice: mission.starter ?? "" })}
        />
      )}

      {ran && !error && <Output key={ranCode} verdict={ran} />}

      <Hints
        hints={mission.hints}
        shown={hints}
        solution={<span dangerouslySetInnerHTML={{ __html: solution }} />}
        onMore={() => {
          patch({ hints: hints + 1 });
          if (hints === mission.hints.length && !done) recordUsedSolution(id);
        }}
      />

      <Tables db={ran && !error ? ran.outcome.db : MARKET} mission={mission} picked={table} onPick={(t) => patch({ table: t })} />
    </div>
  );
}

/** Ce que la requête a donné : les lignes touchées, puis le tableau et les étapes du calcul. */
function Output({ verdict }: { verdict: Verdict }) {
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
function Tables({ db, mission, picked, onPick }: { db: Db; mission: SqlMission; picked: string | null; onPick: (t: string) => void }) {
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
