"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { registerPaste } from "@/lib/registerPaste";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import { judgeSql, MARKET, MAX_SQL, SQL_CHAPTERS, type SqlMission, type Verdict } from "@/lib/sql/course";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { CodeEditor } from "../CodeEditor";
import { Confetti } from "../Confetti";
import { firstIn, Hints, MissionCard, nextIn, PartGate, PartHeader, soft, Won } from "../parts/PartKit";
import { Output, Tables } from "./SqlViews";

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
