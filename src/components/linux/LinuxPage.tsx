"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { packLines, unpackLines } from "@/lib/git/course";
import { LINUX_CHAPTERS, linuxChips, linuxReadable, linuxShown, linuxWords, MAX_LINUX, playLinux, type LinuxMission } from "@/lib/linux/course";
import { here, listing, modeText, openedText, promptOf, run, seat, writeLine, type LinuxState } from "@/lib/linux/sim";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { Confetti } from "../Confetti";
import { FileEditor } from "../git/FileEditor";
import { Goals } from "../git/GitViews";
import { Terminal, type Entry } from "../git/Terminal";
import { card, cardStyle, firstIn, Hints, MissionCard, nextIn, PartGate, PartHeader, soft, Won } from "../parts/PartKit";
import { Text } from "../parts/ui";

/*
 * Le parcours Linux : de vraies commandes dans un ordinateur simulé (lib/linux/sim.ts), puis dans un serveur au loin.
 * Comme pour Git, seules les lignes tapées sont gardées (`code["linux-…"]`) : tout se recalcule en les rejouant.
 */
export function LinuxPage({ chapterId }: { chapterId?: string }) {
  return <PartGate name="Linux" chapters={LINUX_CHAPTERS} chapterId={chapterId}>{(id) => <LinuxCourse chapterId={id} />}</PartGate>;
}

type Mine = { id: string; /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */ practice: string[] | null; cleared: number; open: string | null; hints: number; full: boolean };
const blank = (id: string): Mine => ({ id, practice: null, cleared: 0, open: null, hints: 0, full: false });

function LinuxCourse({ chapterId }: { chapterId: string }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const code = useAppStore((s) => s.code);
  const soundOn = useAppStore((s) => s.soundOn);
  const store = useAppStore.getState();

  const chapter = LINUX_CHAPTERS.find((c) => c.id === chapterId)!;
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
    const to = LINUX_CHAPTERS.find((c) => c.missions.includes(m))!;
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

  const nextMission = nextIn(LINUX_CHAPTERS, chapter, mission, completed);
  const chips = useMemo(() => linuxChips(chapter), [chapter]);
  const options = useMemo(() => linuxWords(s), [s]);
  const file = open?.replace(/^sudo /, "");

  return (
    <div ref={top} className="mx-auto flex max-w-3xl scroll-mt-4 flex-col gap-5">
      <Confetti token={party} />
      <PartHeader title="Linux : pilote un vrai serveur" subtitle="Tape les commandes des gens du métier, d’abord sur l’ordinateur de Kya, puis sur un serveur au loin. Rien à installer, rien à casser." chapters={LINUX_CHAPTERS} chapter={chapter} />

      <MissionCard chapter={chapter} mission={mission} mood={open ? "coding" : mood} onPick={goTo}>
        <Goals labels={mission.goals.map((g) => g.label)} done={play.goals} />
      </MissionCard>

      {finished && <Won key={id} ref={won} win={mission.win} end="Tu as vu tout le parcours Linux. Bravo !" onNext={nextMission && (() => goTo(nextMission))} onRestart={restart} />}

      <Terminal key={id} entries={entries} chips={chips} options={options} onRun={send} prompt={promptOf(s)} placeholder="ls" shown={linuxShown} />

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

      <Place s={s} />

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

      <ForReal />
    </div>
  );
}

/** Là où l'on est : l'ordinateur, le chemin, et ce qu'il y a dans le dossier (droits compris). */
function Place({ s }: { s: LinuxState }) {
  const { cwd, machine, user } = seat(s);
  const m = here(s);
  const files = listing(s).filter((f) => f.name[0] !== ".");
  const away = machine !== "pc";
  return (
    <section aria-label="Où tu es" className={`${card} min-w-0 p-3.5 sm:p-4`} style={away ? { background: "var(--part-linux-soft)", borderColor: "var(--part-linux)" } : cardStyle}>
      <h3 className="m-0 text-[15px]">{away ? "Tu es sur le serveur, au loin" : "Tu es sur l’ordinateur de Kya"}{user !== "kya" && `, avec le compte ${user}`}</h3>
      <p className="m-0 mt-1 font-mono text-[14px] [overflow-wrap:anywhere]">
        /{cwd.split("/").filter(Boolean).map((p, i, all) => <span key={i} style={i === all.length - 1 ? { fontWeight: 700 } : soft}> {p} {i < all.length - 1 && "/"}</span>)}
      </p>
      {files.length ? (
        <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-x-6 gap-y-1.5 p-0 sm:grid-cols-2">
          {files.slice(0, 24).map(({ name, node }) => (
            <li key={name} className="flex min-w-0 items-baseline justify-between gap-3 text-[14px]">
              <span className="min-w-0 truncate"><span aria-hidden="true">{node.d ? "📁" : node.m & 0o100 ? "⚙️" : "📄"}</span> {name}</span>
              <span className="shrink-0 font-mono text-[12px] [font-variant-ligatures:none]" style={soft}>{modeText(node)} {node.u}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 mt-2 text-[14px]" style={soft}>Rien de visible dans ce dossier.</p>
      )}
      {away && (
        <p className="m-0 mt-3 text-[13.5px]">
          Site web : {m.services.nginx ? (m.services.nginx.active ? "en marche" : "arrêté") : "pas installé"}. Pare-feu : {m.fw.on ? `allumé, ports ouverts : ${m.fw.allow.join(", ") || "aucun"}` : "éteint"}.
        </p>
      )}
    </section>
  );
}

const REAL = [
  "Sur Windows : ouvre PowerShell en administrateur, tape `wsl --install`, puis redémarre. Ubuntu s’ouvre ensuite comme une application.",
  "Sur Mac : l’application Terminal connaît déjà presque toutes ces commandes. Il manque `apt`, `systemctl` et `ufw`.",
  "Sur un vieil ordinateur : Ubuntu s’installe gratuitement depuis une clé USB. Demande de l’aide la première fois, car l’installation peut effacer le disque.",
  "Un vrai serveur se loue pour quelques milliers de francs CFA par mois. Prépare-le dans l’ordre du chapitre 7 : clé ssh, pare-feu, mises à jour, puis ton site.",
];

/** Facultatif : refaire les mêmes gestes hors de KyaCode. */
function ForReal() {
  return (
    <details className={`${card} p-4 text-[15px] leading-relaxed`} style={cardStyle}>
      <summary className="cursor-pointer font-semibold">Refaire tout ça sur un vrai Linux</summary>
      <p className="m-0 mt-3">Ici, l’ordinateur est simulé : ses commandes et ses messages ressemblent aux vrais, mais il en connaît moins. Quand tu es à l’aise, essaie pour de vrai. Rien n’est obligatoire.</p>
      <ul className="m-0 mt-2 grid gap-2 pl-5">{REAL.map((t) => <li key={t}><Text>{t}</Text></li>)}</ul>
    </details>
  );
}
