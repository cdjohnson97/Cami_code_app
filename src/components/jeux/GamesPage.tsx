"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { GAME_CHAPTERS, judgeGame, MAX_GAME, type GameMission, type Verdict } from "@/lib/jeux/course";
import { GAME_PRELUDE, type GameError } from "@/lib/jeux/engine";
import { chapterDone, findChapterEntry } from "@/lib/progress";
import { registerPaste } from "@/lib/registerPaste";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { CodeEditor } from "../CodeEditor";
import { Confetti } from "../Confetti";
import { firstIn, Hints, MissionCard, nextIn, PartGate, PartHeader, soft, Won } from "../parts/PartKit";
import { AppLink } from "../AppLink";
import { GameScreen } from "./GameScreen";

/*
 * Le parcours Jeux : l'élève écrit un jeu en Python et y joue aussitôt (lib/jeux/engine.ts, GameScreen).
 * Seul le code est gardé (`code["jeux-…"]`) ; lib/jeux/course.ts y joue à sa place pour corriger, ici comme sur le serveur.
 */
export function GamesPage({ chapterId }: { chapterId?: string }) {
  return <PartGate name="Jeux" chapters={GAME_CHAPTERS} chapterId={chapterId}>{(id) => <GamesCourse chapterId={id} />}</PartGate>;
}

type Mine = {
  id: string;
  /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */
  practice: string | null;
  ran: Verdict | null;
  /** Le texte qui a été vérifié. */
  ranCode: string;
  hints: number;
  /** Une partie lancée, et ce qu'elle a donné : erreur en cours de jeu, dernières lignes affichées. */
  launch: number;
  crash: GameError | null;
  printed: string[];
};
const blank = (id: string): Mine => ({ id, practice: null, ran: null, ranCode: "", hints: 0, launch: 0, crash: null, printed: [] });

function GamesCourse({ chapterId }: { chapterId: string }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const code = useAppStore((s) => s.code);
  const soundOn = useAppStore((s) => s.soundOn);
  const { saveCode, completeExercise, recordUsedSolution, goTo } = useAppStore.getState();

  const chapter = GAME_CHAPTERS.find((c) => c.id === chapterId)!;
  const [picked, setId] = useState(() => firstIn(chapter, completed).id);
  // Chapitre changé par l'adresse (menu, bouton Retour) : on prend sa première mission à faire.
  if (!chapter.missions.some((m) => m.id === picked)) setId(firstIn(chapter, completed).id);
  const id = chapter.missions.some((m) => m.id === picked) ? picked : firstIn(chapter, completed).id;
  const [mine, setMine] = useState<Mine>(() => blank(id));
  const { practice, ran, ranCode, hints, launch: launched, crash, printed } = mine.id === id ? mine : blank(id);
  const patch = (p: Partial<Mine>) => setMine((m) => ({ ...(m.id === id ? m : blank(id)), ...p }));
  const [mood, setMood] = useState<MascotMood>("idle");
  const [party, setParty] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const won = useRef<HTMLElement>(null);
  const screen = useRef<HTMLElement>(null);

  useEffect(() => setSoundEnabled(soundOn), [soundOn]);
  useEffect(() => {
    if (mood === "idle") return;
    const t = window.setTimeout(() => setMood("idle"), 2600);
    return () => window.clearTimeout(t);
  }, [mood]);
  useEffect(() => {
    if (launched) screen.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }, [launched, reduced]);

  const mission = chapter.missions.find((m) => m.id === id)!;
  const done = !!completed[id];
  const text = practice ?? code[id] ?? mission.starter ?? "";
  const finished = ran ? ran.ok : done && practice === null;
  const error = ran ? (ran.error ?? crash) : null;
  const ready = chapterDone(findChapterEntry("p-fonctions")!.chapter, completed) || GAME_CHAPTERS.some((c) => c.missions.some((m) => completed[m.id]));

  const write = (t: string) => {
    const next = t.slice(0, MAX_GAME);
    if (done) patch({ practice: next });
    else saveCode(id, next);
  };
  const pick = (m: GameMission) => {
    setId(m.id);
    sfx.tap();
    const to = GAME_CHAPTERS.find((c) => c.missions.includes(m))!;
    if (to !== chapter) return goTo(to.id);
    top.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };
  const launch = () => {
    if (!text.trim()) return;
    const verdict = judgeGame(mission, text);
    patch({ ran: verdict, ranCode: text, launch: launched + 1, crash: null, printed: [], ...(done ? { practice: text } : {}) });
    if (verdict.ok) {
      if (!done) {
        saveCode(id, text);
        completeExercise(id, chapter.id);
      }
      setParty((n) => n + 1);
      setMood("victory");
      sfx.success();
    } else if (verdict.error) {
      setMood("curious");
      sfx.oops();
    } else {
      setMood("think");
      sfx.pop();
    }
  };

  const next = nextIn(GAME_CHAPTERS, chapter, mission, completed);
  const solution = useMemo(() => highlightCode(mission.solution, "python"), [mission]);

  return (
    <div ref={top} className="mx-auto flex max-w-3xl scroll-mt-4 flex-col gap-5">
      <Confetti token={party} />
      <PartHeader title="Jeux : crée, joue, répare" subtitle="Fabrique tes propres jeux en Python, joue-y tout de suite, et répare ceux qu’une intelligence artificielle a livrés trop vite." chapters={GAME_CHAPTERS} chapter={chapter} />
      {!ready && (
        <p className="m-0 rounded-[12px] p-3.5 text-[15px] leading-relaxed" style={{ background: "var(--accent-soft)" }}>
          Ici, on écrit du Python avec des conditions, des boucles et des fonctions. Si tu ne les connais pas encore, commence par la <AppLink to="p-variables" className="font-semibold" style={{ color: "var(--accent)" }}>Partie 2</AppLink> : cette page t’attendra.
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
        <CodeEditor key={id} value={text} onChange={write} lang="python" prelude={GAME_PRELUDE} markLine={error && text === ranCode ? error.line : null} onPasteCode={() => done || registerPaste(id).left !== undefined} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={launch} disabled={!text.trim()}>Lancer mon jeu</button>
          <span className="hidden text-[13px] md:inline" style={soft}>ou Ctrl + Entrée</span>
        </div>
      </section>

      {launched > 0 && (
        <section ref={screen} aria-label="Ton jeu">
          {/* Le jeu tourne même si la mission n'est pas réussie : c'est en jouant qu'on voit ce qui cloche. */}
          <GameScreen key={launched} code={ranCode} keys={mission.keys ?? []} onError={(e) => patch({ crash: e })} onPrint={(lines) => patch({ printed: lines })} />
        </section>
      )}
      {ran && (!ran.ok || crash) && (
        <div role="alert" className="rounded-[12px] p-3.5 text-[15px] font-semibold leading-relaxed [overflow-wrap:anywhere]" style={error ? { background: "var(--error-soft)", color: "var(--error-ink)" } : { background: "var(--warn-soft)", color: "var(--warn-ink)" }}>
          {error?.line ? `Ligne ${error.line} : ` : ""}{error ? error.message : ran.message}
        </div>
      )}
      {finished && (
        <Won
          key={id}
          ref={won}
          win={mission.win}
          end="Tu as fini tout le parcours Jeux. Bravo !"
          onNext={next && (() => pick(next))}
          onRestart={() => setMine({ ...blank(id), practice: mission.starter ?? "" })}
        />
      )}

      {printed.length > 0 && (
        <section aria-label="Ce que ton code affiche">
          <h2 className="m-0 mb-1.5 text-[15px]">Ce que ton code affiche</h2>
          <pre className="m-0 whitespace-pre-wrap rounded-[10px] p-3 font-mono text-[13.5px] leading-relaxed [overflow-wrap:anywhere]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>{printed.join("\n")}</pre>
        </section>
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
