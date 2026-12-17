"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { DATA_CHAPTERS, judgeData, MAX_DATA, type DataMission, type Verdict } from "@/lib/data/course";
import { dataPrelude } from "@/lib/data/run";
import { chapterDone, findChapterEntry } from "@/lib/progress";
import { registerPaste } from "@/lib/registerPaste";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { CodeEditor } from "../CodeEditor";
import { Confetti } from "../Confetti";
import { card, cardStyle, firstIn, Hints, MissionCard, nextIn, PartGate, PartHeader, soft, Won } from "../parts/PartKit";
import { AppLink } from "../AppLink";
import { ChartView } from "./ChartView";
import { DataTables } from "./DataTables";

/*
 * Le parcours Données : du Python sur les ventes d'un marché, avec de vrais graphiques (lib/data/run.ts, ChartView).
 * Seul le code est gardé (`code["data-…"]`) ; lib/data/course.ts le corrige, ici comme sur le serveur.
 */
export function DataPage({ chapterId }: { chapterId?: string }) {
  return <PartGate name="Données" chapters={DATA_CHAPTERS} chapterId={chapterId}>{(id) => <DataCourse chapterId={id} />}</PartGate>;
}

type Mine = {
  id: string;
  /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */
  practice: string | null;
  ran: Verdict | null;
  /** Le texte qui a été vérifié. */
  ranCode: string;
  hints: number;
};
const blank = (id: string): Mine => ({ id, practice: null, ran: null, ranCode: "", hints: 0 });

function DataCourse({ chapterId }: { chapterId: string }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const code = useAppStore((s) => s.code);
  const soundOn = useAppStore((s) => s.soundOn);
  const { saveCode, completeExercise, recordUsedSolution, goTo } = useAppStore.getState();

  const chapter = DATA_CHAPTERS.find((c) => c.id === chapterId)!;
  const [picked, setId] = useState(() => firstIn(chapter, completed).id);
  // Chapitre changé par l'adresse (menu, bouton Retour) : on prend sa première mission à faire.
  if (!chapter.missions.some((m) => m.id === picked)) setId(firstIn(chapter, completed).id);
  const id = chapter.missions.some((m) => m.id === picked) ? picked : firstIn(chapter, completed).id;
  const [mine, setMine] = useState<Mine>(() => blank(id));
  const { practice, ran, ranCode, hints } = mine.id === id ? mine : blank(id);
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
  const error = ran?.run.error;
  const ready = chapterDone(findChapterEntry("p-dictionnaires")!.chapter, completed) || DATA_CHAPTERS.some((c) => c.missions.some((m) => completed[m.id]));

  const write = (t: string) => {
    const next = t.slice(0, MAX_DATA);
    if (done) patch({ practice: next });
    else saveCode(id, next);
  };
  const pick = (m: DataMission) => {
    setId(m.id);
    sfx.tap();
    const to = DATA_CHAPTERS.find((c) => c.missions.includes(m))!;
    if (to !== chapter) return goTo(to.id);
    top.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };
  const launch = () => {
    if (!text.trim()) return;
    const verdict = judgeData(mission, text);
    patch({ ran: verdict, ranCode: text, ...(done ? { practice: text } : {}) });
    if (verdict.ok) {
      if (!done) {
        saveCode(id, text);
        completeExercise(id, chapter.id);
      }
      setParty((n) => n + 1);
      setMood("victory");
      sfx.success();
    } else if (verdict.run.error) {
      setMood("curious");
      sfx.oops();
    } else {
      setMood("think");
      sfx.pop();
    }
  };

  const next = nextIn(DATA_CHAPTERS, chapter, mission, completed);
  const prelude = useMemo(() => dataPrelude(mission.data), [mission]);
  const solution = useMemo(() => highlightCode(mission.solution, "python"), [mission]);

  return (
    <div ref={top} className="mx-auto flex max-w-3xl scroll-mt-4 flex-col gap-5">
      <Confetti token={party} />
      <PartHeader title="Données : fais parler les chiffres" subtitle="Nettoie, calcule et dessine les ventes d’un marché en Python, et apprends à repérer un graphique qui trompe." chapters={DATA_CHAPTERS} chapter={chapter} />
      {!ready && (
        <p className="m-0 rounded-[12px] p-3.5 text-[15px] leading-relaxed" style={{ background: "var(--accent-soft)" }}>
          Ici, on écrit du Python avec des listes, des boucles et des dictionnaires. Si tu ne les connais pas encore, commence par la <AppLink to="p-variables" className="font-semibold" style={{ color: "var(--accent)" }}>Partie 2</AppLink> : cette page t’attendra.
        </p>
      )}
      <MissionCard chapter={chapter} mission={mission} mood={mood} onPick={pick} />

      <section
        aria-label="Ton code"
        onKeyDownCapture={(e) => {
          if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
          e.preventDefault();
          e.stopPropagation();
          launch();
        }}
      >
        <CodeEditor key={id} value={text} onChange={write} lang="python" prelude={prelude} markLine={error && text === ranCode ? error.line : null} onPasteCode={() => done || registerPaste(id).left !== undefined} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={launch} disabled={!text.trim()}>Lancer mon code</button>
          <span className="hidden text-[13px] md:inline" style={soft}>ou Ctrl + Entrée</span>
        </div>
      </section>

      {ran && !ran.ok && (
        <div role="alert" className="rounded-[12px] p-3.5 text-[15px] font-semibold leading-relaxed [overflow-wrap:anywhere]" style={error ? { background: "var(--error-soft)", color: "var(--error-ink)" } : { background: "var(--warn-soft)", color: "var(--warn-ink)" }}>
          {error?.line ? `Ligne ${error.line} : ` : ""}{ran.message}
        </div>
      )}
      {finished && (
        <Won
          key={id}
          ref={won}
          win={mission.win}
          end="Tu as vu tout le parcours Données. Bravo !"
          onNext={next && (() => pick(next))}
          onRestart={() => setMine({ ...blank(id), practice: mission.starter ?? "" })}
        />
      )}

      {ran && (ran.run.charts.length > 0 || ran.run.output.length > 0) && (
        <section key={ranCode} aria-label="Résultat" className={`${card} grid gap-5 p-4 sm:p-5`} style={cardStyle}>
          {ran.run.charts.map((c, i) => <ChartView key={i} chart={c} />)}
          {ran.run.output.length > 0 && (
            <div className="min-w-0">
              <h2 className="m-0 mb-1.5 text-[15px]">Ce que ton code affiche</h2>
              <pre className="m-0 max-h-[260px] overflow-auto whitespace-pre-wrap rounded-[10px] p-3 font-mono text-[13.5px] leading-relaxed [overflow-wrap:anywhere]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>{ran.run.output.join("\n")}</pre>
            </div>
          )}
        </section>
      )}

      <DataTables names={mission.data} />

      <Hints
        hints={mission.hints}
        shown={hints}
        solution={<span dangerouslySetInnerHTML={{ __html: solution }} />}
        onMore={() => {
          patch({ hints: hints + 1 });
          if (hints === mission.hints.length && !done) recordUsedSolution(id);
        }}
      />
    </div>
  );
}
