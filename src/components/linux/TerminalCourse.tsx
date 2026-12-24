"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";
import { packLines, unpackLines } from "@/lib/git/course";
import { linuxChips, linuxReadable, linuxShown, MAX_LINUX, playLinux, type LinuxChapter, type LinuxMission } from "@/lib/linux/course";
import { openedText, promptOf, run, writeLine, type LinuxState } from "@/lib/linux/sim";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { Confetti } from "../Confetti";
import { FileEditor } from "../git/FileEditor";
import { Goals } from "../git/GitViews";
import { Terminal, type Entry } from "../git/Terminal";
import { firstIn, Hints, MissionCard, nextIn, PartHeader, Won } from "../parts/PartKit";

/*
 * Un parcours dans le terminal simulé (lib/linux/sim.ts), commun à Linux et à Docker. Comme pour Git, seules les lignes tapées
 * sont gardées (`code["linux-…"]`, `code["docker-…"]`) : tout se recalcule en les rejouant.
 */
type Mine = { id: string; /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */ practice: string[] | null; cleared: number; open: string | null; hints: number; full: boolean };
const blank = (id: string): Mine => ({ id, practice: null, cleared: 0, open: null, hints: 0, full: false });

type Props = {
  chapterId: string;
  chapters: LinuxChapter[];
  title: string;
  subtitle: string;
  /** Le mot de la fin, après la dernière mission. */
  end: string;
  /** Ce que Tab sait compléter. */
  words: (s: LinuxState) => string[];
  /** Une commande d'exemple, dans la ligne vide. */
  placeholder?: string;
  /** Ce qu'on voit sous le terminal. */
  view: (s: LinuxState) => ReactNode;
  children?: ReactNode;
};

export function TerminalCourse({ chapterId, chapters, title, subtitle, end, words, placeholder = "ls", view, children }: Props) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const code = useAppStore((s) => s.code);
  const soundOn = useAppStore((s) => s.soundOn);
  const store = useAppStore.getState();

  const chapter = chapters.find((c) => c.id === chapterId)!;
  const [picked, setId] = useState(() => firstIn(chapter, completed).id);
  // Chapitre changé par l'adresse (menu, bouton Retour) : on prend sa première mission à faire.
  if (!chapter.missions.some((m) => m.id === picked)) setId(firstIn(chapter, completed).id);
  const id = chapter.missions.some((m) => m.id === picked) ? picked : firstIn(chapter, completed).id;
  const [mine, setMine] = useState<Mine>(() => blank(id));
  const { practice, cleared, open, hints, full } = mine.id === id ? mine : blank(id);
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
  // Le message de réussite est au-dessus du terminal : on l'amène à l'écran.
  useEffect(() => {
    if (party) won.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }, [party, reduced]);

  const mission = chapter.missions.find((m) => m.id === id)!;
  const done = !!completed[id];
  const saved = code[id];
  const lines = useMemo(() => practice ?? unpackLines(saved), [practice, saved]);
  const play = useMemo(() => playLinux(mission, lines), [mission, lines]);
  const entries = useMemo<Entry[]>(() => play.trail.slice(0, -1).map((t, i) => ({ line: lines[i], branch: null, prompt: promptOf(t), out: run(t, lines[i]).out })).slice(cleared), [lines, play, cleared]);
  const s = play.s;
  const finished = play.done || (done && !practice);

  const keep = (next: string[]) => {
    if (done) patch({ practice: next });
    else store.saveCode(id, packLines(next));
  };
  const goTo = (m: LinuxMission) => {
    setId(m.id);
    sfx.tap();
    const to = chapters.find((c) => c.missions.includes(m))!;
    if (to !== chapter) return store.goTo(to.id);
    top.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };
  const restart = () => {
    keep([]);
    patch({ cleared: 0, open: null, full: false });
  };

  const send = (line: string) => {
    if (line === "clear") return patch({ cleared: lines.length });
    const r = run(s, line);
    const next = [...lines, line];
    if (next.length > 300 || packLines(next).length > MAX_LINUX) return patch({ full: true });
    const was = play.goals.filter(Boolean).length;
    const now = playLinux(mission, next);
    keep(next);
    if (r.open) patch({ open: r.open });
    if (now.done && !play.done) {
      if (!done) store.completeExercise(id, chapter.id);
      setParty((n) => n + 1);
      setMood("victory");
      sfx.success();
    } else if (r.error) {
      setMood("curious");
      sfx.oops();
    } else if (now.goals.filter(Boolean).length > was) {
      setMood("happy");
      sfx.ding();
    } else sfx.pop();
  };

  const nextMission = nextIn(chapters, chapter, mission, completed);
  const chips = useMemo(() => linuxChips(chapter), [chapter]);
  const options = useMemo(() => words(s), [s, words]);
  const file = open?.replace(/^sudo /, "");

  return (
    <div ref={top} className="mx-auto flex max-w-3xl scroll-mt-4 flex-col gap-5">
      <Confetti token={party} />
      <PartHeader title={title} subtitle={subtitle} chapters={chapters} chapter={chapter} />

      <MissionCard chapter={chapter} mission={mission} mood={open ? "coding" : mood} onPick={goTo}>
        <Goals labels={mission.goals.map((g) => g.label)} done={play.goals} />
      </MissionCard>

      {finished && <Won key={id} ref={won} win={mission.win} end={end} onNext={nextMission && (() => goTo(nextMission))} onRestart={restart} />}

      <Terminal key={id} entries={entries} chips={chips} options={options} onRun={send} prompt={promptOf(s)} placeholder={placeholder} shown={linuxShown} />

      {full && (
        <p role="alert" className="m-0 rounded-[12px] p-3 text-[14.5px]" style={{ background: "var(--warn-soft)", color: "var(--warn-ink)" }}>
          Tu as tapé beaucoup de commandes : recommence la mission pour continuer.
        </p>
      )}

      {open && file && (
        <FileEditor
          key={open}
          file={file === "crontab" ? "Tâches prévues (crontab)" : file}
          text={openedText(s, open)}
          max={3500}
          note={file === "crontab" ? "Une tâche par ligne : minute heure jour mois jour-de-semaine commande." : undefined}
          onClose={() => patch({ open: null })}
          onSave={(text) => {
            patch({ open: null });
            send(writeLine(open, text));
          }}
        />
      )}

      {view(s)}

      <Hints
        hints={mission.hints}
        shown={hints}
        solution={mission.solution.map(linuxReadable).join("\n")}
        onMore={() => {
          patch({ hints: hints + 1 });
          if (hints === mission.hints.length && !done) store.recordUsedSolution(id);
        }}
      >
        {lines.length > 0 && !finished && <button className="btn-ghost" onClick={restart}>Recommencer la mission</button>}
      </Hints>

      {children}
    </div>
  );
}
