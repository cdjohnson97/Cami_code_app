"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { HTML_CHAPTERS, judgeHtml, MAX_HTML, type HtmlMission, type Verdict } from "@/lib/html/course";
import { registerPaste } from "@/lib/registerPaste";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { CodeEditor } from "../CodeEditor";
import { Confetti } from "../Confetti";
import { firstIn, Hints, MissionCard, nextIn, PartGate, PartHeader, soft, Won } from "../parts/PartKit";
import { Preview, type Screen } from "./Preview";

/*
 * Le parcours Sites web : on lit, on répare et on écrit des pages HTML et CSS, avec leur aperçu en direct.
 * Seul le texte de la page est gardé (`code["html-…"]`) ; lib/html/course.ts le corrige, ici comme sur le serveur.
 */
export function HtmlPage({ chapterId }: { chapterId?: string }) {
  return <PartGate name="Sites web" chapters={HTML_CHAPTERS} chapterId={chapterId}>{(id) => <HtmlCourse chapterId={id} />}</PartGate>;
}

type Mine = {
  id: string;
  /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */
  practice: string | null;
  ran: Verdict | null;
  /** Le texte qui a été vérifié. */
  ranCode: string;
  hints: number;
  /** L'écran choisi pour l'aperçu ; null : celui de la mission. */
  screen: Screen | null;
};
const blank = (id: string): Mine => ({ id, practice: null, ran: null, ranCode: "", hints: 0, screen: null });

function HtmlCourse({ chapterId }: { chapterId: string }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const code = useAppStore((s) => s.code);
  const soundOn = useAppStore((s) => s.soundOn);
  const { saveCode, completeExercise, recordUsedSolution, goTo } = useAppStore.getState();

  const chapter = HTML_CHAPTERS.find((c) => c.id === chapterId)!;
  const [picked, setId] = useState(() => firstIn(chapter, completed).id);
  // Chapitre changé par l'adresse (menu, bouton Retour) : on prend sa première mission à faire.
  if (!chapter.missions.some((m) => m.id === picked)) setId(firstIn(chapter, completed).id);
  const id = chapter.missions.some((m) => m.id === picked) ? picked : firstIn(chapter, completed).id;
  const [mine, setMine] = useState<Mine>(() => blank(id));
  const { practice, ran, ranCode, hints, screen } = mine.id === id ? mine : blank(id);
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
  const problem = ran?.problem;
  const view = screen ?? (mission.wide ? "desktop" : "phone");

  const write = (t: string) => {
    const next = t.slice(0, MAX_HTML);
    if (done) patch({ practice: next });
    else saveCode(id, next);
  };
  const pick = (m: HtmlMission) => {
    setId(m.id);
    sfx.tap();
    const to = HTML_CHAPTERS.find((c) => c.missions.includes(m))!;
    if (to !== chapter) return goTo(to.id);
    top.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };
  const verify = () => {
    if (!text.trim()) return;
    const verdict = judgeHtml(mission, text);
    patch({ ran: verdict, ranCode: text, ...(done ? { practice: text } : {}) });
    if (verdict.ok) {
      if (!done) {
        saveCode(id, text);
        completeExercise(id, chapter.id);
      }
      setParty((n) => n + 1);
      setMood("victory");
      sfx.success();
    } else if (verdict.problem) {
      setMood("curious");
      sfx.oops();
    } else {
      setMood("think");
      sfx.pop();
    }
  };

  const next = nextIn(HTML_CHAPTERS, chapter, mission, completed);
  const solution = useMemo(() => highlightCode(mission.solution, "html"), [mission]);

  return (
    <div ref={top} className="mx-auto flex max-w-3xl scroll-mt-4 flex-col gap-5">
      <Confetti token={party} />
      <PartHeader title="Sites web : vérifie ce que l’intelligence artificielle écrit" subtitle="Lis une page, trouve ce qui ne va pas, répare-la, puis fais la tienne. Ta page s’affiche pendant que tu écris." chapters={HTML_CHAPTERS} chapter={chapter} />
      <MissionCard chapter={chapter} mission={mission} mood={mood} onPick={pick} />

      <div className="@container">
        <div className={`grid grid-cols-1 gap-5 ${view === "phone" ? "@2xl:grid-cols-[minmax(0,1fr)_280px]" : ""}`}>
          <section
            aria-label="Ton code"
            className="min-w-0"
            onKeyDownCapture={(e) => {
              if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
              e.preventDefault();
              e.stopPropagation();
              verify();
            }}
          >
            <CodeEditor key={id} value={text} onChange={write} lang="html" markLine={problem && text === ranCode ? problem.line : null} onPasteCode={() => done || registerPaste(id).left !== undefined} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className="btn-primary" onClick={verify} disabled={!text.trim()}>Vérifier ma page</button>
              <span className="hidden text-[13px] md:inline" style={soft}>ou Ctrl + Entrée</span>
            </div>
            {ran && !ran.ok && (
              <div role="alert" className="mt-3 rounded-[12px] p-3.5 text-[15px] font-semibold leading-relaxed [overflow-wrap:anywhere]" style={problem ? { background: "var(--error-soft)", color: "var(--error-ink)" } : { background: "var(--warn-soft)", color: "var(--warn-ink)" }}>
                {problem ? `Ligne ${problem.line} : ` : ""}{ran.message}
              </div>
            )}
          </section>
          <Preview key={id} code={text} screen={view} onScreen={(s) => patch({ screen: s })} />
        </div>
      </div>

      {finished && (
        <Won
          key={id}
          ref={won}
          win={mission.win}
          end="Tu as vu tout le parcours Sites web. Bravo !"
          onNext={next && (() => pick(next))}
          onRestart={() => setMine({ ...blank(id), practice: mission.starter ?? "" })}
        />
      )}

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
