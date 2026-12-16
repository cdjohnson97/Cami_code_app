"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { GIT_CHAPTERS, MAX_SESSION, packLines, playMission, unpackLines, type Mission } from "@/lib/git/course";
import { ancestors, currentBranch, filesOf, hasMarkers, headCommit, run, staged, unstaged, untracked, writeLine, type GitState } from "@/lib/git/sim";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { Confetti } from "../Confetti";
import { card, cardStyle, firstIn, Hints, MissionCard, nextIn, PartGate, PartHeader, soft, Won } from "../parts/PartKit";
import { GitGraph } from "./GitGraph";
import { Terminal, type Entry } from "./Terminal";

/*
 * Le parcours Git : on tape de vraies commandes dans un terminal simulé (lib/git/sim.ts) et le dessin des versions bouge.
 * La seule donnée gardée est la liste des lignes tapées (`code["git-…"]`) : tout le reste se recalcule en les rejouant.
 */

/** « git add fichier » → « git add » : ce qu'un bouton pose dans le terminal. */
const chipOf = (cmd: string) => cmd.replace(/"message"/, '""').replace(/(fichier|nom|identifiant|adresse)$/, "");

export function GitPage({ chapterId }: { chapterId?: string }) {
  return <PartGate name="Git" chapters={GIT_CHAPTERS} chapterId={chapterId}>{(id) => <GitCourse chapterId={id} />}</PartGate>;
}

type Mine = { id: string; /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */ practice: string[] | null; cleared: number; open: string | null; hints: number; full: boolean };
const blank = (id: string): Mine => ({ id, practice: null, cleared: 0, open: null, hints: 0, full: false });

function GitCourse({ chapterId }: { chapterId: string }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const code = useAppStore((s) => s.code);
  const soundOn = useAppStore((s) => s.soundOn);
  const store = useAppStore.getState();
  const { saveCode, completeExercise, recordUsedSolution } = store;

  const chapter = GIT_CHAPTERS.find((c) => c.id === chapterId)!;
  const [picked, setId] = useState(() => firstIn(chapter, completed).id);
  // Chapitre changé par l'adresse (menu, bouton Retour) : on prend sa première mission à faire.
  if (!chapter.missions.some((m) => m.id === picked)) setId(firstIn(chapter, completed).id);
  const id = chapter.missions.some((m) => m.id === picked) ? picked : firstIn(chapter, completed).id;
  // Ce qui ne vaut que pour la mission affichée : repart de zéro dès qu'on en change.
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
  const play = useMemo(() => playMission(mission, lines), [mission, lines]);
  const entries = useMemo<Entry[]>(() => lines.map((line, i) => ({ line, branch: play.trail[i].inited ? (currentBranch(play.trail[i]) ?? "HEAD") : null, out: run(play.trail[i], line).out })).slice(cleared), [lines, play, cleared]);
  const s = play.s;
  const finished = play.done || (done && !practice);

  const keep = (next: string[]) => {
    if (done) patch({ practice: next });
    else saveCode(id, packLines(next));
  };

  const goTo = (m: Mission) => {
    setId(m.id);
    sfx.tap();
    const to = GIT_CHAPTERS.find((c) => c.missions.includes(m))!;
    if (to !== chapter) return store.goTo(to.id);
    top.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };

  const restart = () => {
    keep([]);
    patch({ cleared: 0, open: null, full: false });
  };

  const send = (line: string) => {
    if (line === "clear" || line === "cls") return patch({ cleared: lines.length });
    const r = run(s, line);
    if (r.open) return patch({ open: r.open });
    const next = [...lines, line];
    if (packLines(next).length > MAX_SESSION) return patch({ full: true });
    const was = play.goals.filter(Boolean).length;
    const now = playMission(mission, next);
    keep(next);
    if (now.done && !play.done) {
      if (!done) completeExercise(id, chapter.id);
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

  const nextMission = nextIn(GIT_CHAPTERS, chapter, mission, completed);
  const chips = useMemo(() => [...new Set(["git status", ...chapter.commands.map(([c]) => chipOf(c)), "git add .", 'git commit -m ""', "ls"])], [chapter]);
  const options = [...new Set(["git", ...["status", "add", "commit", "init", "log", "diff", "restore", "reset", "revert", "branch", "switch", "checkout", "merge", "clone", "remote", "push", "pull", "fetch", "origin"], ...Object.keys(s.work), ...Object.keys(s.branches)])];

  return (
    <div ref={top} className="mx-auto flex max-w-3xl scroll-mt-4 flex-col gap-5">
      <Confetti token={party} />
      <PartHeader title="Git : garde toutes tes versions" subtitle="Tape de vraies commandes et regarde tes versions bouger. Rien à installer, et tu peux te tromper autant que tu veux." chapters={GIT_CHAPTERS} chapter={chapter} />

      <MissionCard chapter={chapter} mission={mission} mood={open ? "coding" : mood} onPick={goTo}>
        <ul className="m-0 mt-4 grid list-none gap-2 p-0" aria-label="Objectifs">
          {mission.goals.map((g, i) => {
            const ok = play.goals[i];
            return (
              <li key={g.label} className="flex items-start gap-2.5 text-[14.5px] leading-snug" style={ok ? { color: "var(--success)", fontWeight: 600 } : undefined}>
                <motion.span
                  className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold"
                  style={ok ? { background: "var(--success)", borderColor: "var(--success)", color: "var(--paper)" } : { borderColor: "var(--line-strong)" }}
                  animate={{ scale: ok && !reduced ? [1, 1.35, 1] : 1 }}
                  transition={{ duration: 0.35 }}
                >
                  {ok && "✓"}
                </motion.span>
                <span>
                  <span className="sr-only">{ok ? "Fait : " : "À faire : "}</span>
                  {g.label}
                </span>
              </li>
            );
          })}
        </ul>
      </MissionCard>

      {finished && <Won key={id} ref={won} win={mission.win} end="Tu as vu tout le parcours Git. Bravo !" onNext={nextMission && (() => goTo(nextMission))} onRestart={restart} />}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.25fr_1fr]">
        <Terminal key={id} entries={entries} chips={chips} options={options} onRun={send} />
        <section className={`${card} min-w-0 p-3.5`} style={cardStyle}>
          <h3 className="m-0 mb-1 text-[15px]">Historique</h3>
          <div className="max-h-[330px] overflow-y-auto">
            <GitGraph key={id} trail={play.trail} />
          </div>
        </section>
      </div>

      {full && (
        <p role="alert" className="m-0 rounded-[12px] p-3 text-[14.5px]" style={{ background: "var(--warn-soft)", color: "var(--warn-ink)" }}>
          Tu as tapé beaucoup de commandes : recommence la mission pour continuer.
        </p>
      )}

      {open !== null && (
        <FileEditor
          key={open}
          file={open}
          text={s.work[open] ?? ""}
          onClose={() => patch({ open: null })}
          onSave={(text) => {
            patch({ open: null });
            if (text !== s.work[open]) send(writeLine(open, text));
          }}
        />
      )}

      <Zones s={s} onOpen={(f) => patch({ open: f })} />
      {s.remote && <GitHub s={s} onRun={send} />}

      <Hints
        hints={mission.hints}
        shown={hints}
        solution={mission.solution.map(readable).join("\n")}
        onMore={() => {
          patch({ hints: hints + 1 });
          if (hints === mission.hints.length && !done) recordUsedSolution(id);
        }}
      >
        {lines.length > 0 && !finished && <button className="btn-ghost" onClick={restart}>Recommencer la mission</button>}
      </Hints>
    </div>
  );
}

/** Une étape de la solution, comme on la ferait à l'écran. */
function readable(line: string): string {
  const edit = /^:ecrire (\S+) (.*)$/.exec(line);
  if (edit) return `(ouvre ${edit[1]} et écris)\n${(JSON.parse(edit[2]) as string).replace(/^/gm, "    ")}`;
  const pr = /^:pr (\S+) (\S+)/.exec(line);
  return pr ? `(sur GitHub : ${pr[1]} la pull request de ${pr[2]})` : line;
}

function FileEditor({ file, text, onSave, onClose }: { file: string; text: string; onSave: (text: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(text);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <section data-code-editor="" className="overflow-hidden rounded-[12px] border" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)", borderColor: "var(--accent)" }}>
      <h3 className="m-0 border-b px-3.5 py-2 font-mono text-[13.5px]" style={{ borderColor: "var(--editor-line)", color: "var(--editor-ink)" }}>{file}</h3>
      {hasMarkers(value) && (
        <p className="m-0 px-3.5 pt-2.5 text-[13.5px] leading-relaxed" style={{ color: "var(--editor-num)" }}>
          Au-dessus de ======= : ta version. En dessous : celle de l’autre branche. Garde le bon texte et efface les trois lignes de marques.
        </p>
      )}
      <textarea
        ref={box}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label={`Contenu de ${file}`}
        rows={Math.max(5, value.split("\n").length + 1)}
        maxLength={2000}
        spellCheck={false}
        autoCapitalize="none"
        autoCorrect="off"
        className="block w-full resize-none border-0 bg-transparent px-3.5 py-3 font-mono text-[16px] leading-relaxed outline-none [font-variant-ligatures:none]"
        style={{ color: "var(--editor-ink)" }}
      />
      <div className="flex flex-wrap gap-2 border-t p-2.5" style={{ borderColor: "var(--editor-line)" }}>
        <button className="rounded-[8px] px-3.5 py-2 text-[14px] font-semibold" style={{ background: "var(--editor-kw)", color: "var(--editor-bg)" }} onClick={() => onSave(value.replace(/\s+$/, ""))}>Enregistrer le fichier</button>
        <button className="px-3 py-2 text-[14px]" style={{ color: "var(--editor-ink-soft)" }} onClick={onClose}>Fermer sans enregistrer</button>
      </div>
    </section>
  );
}

/** Les trois endroits où vit un fichier : dossier → préparation → dernier commit. */
function Zones({ s, onOpen }: { s: GitState; onOpen: (file: string) => void }) {
  const state: Record<string, string> = {};
  if (s.inited) for (const f of untracked(s)) state[f] = "pas suivi";
  for (const c of unstaged(s)) state[c.file] = c.type;
  for (const f of s.merging?.files ?? []) state[f] = "conflit";
  const files = [...new Set([...Object.keys(s.work), ...Object.keys(state)])].sort();
  const ready = s.inited ? staged(s) : [];
  const last = Object.keys(filesOf(s, headCommit(s))).sort();
  return (
    <section aria-label="Où sont tes fichiers" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Zone title="Ton dossier" hint="touche un fichier pour l’ouvrir" empty="Le dossier est vide.">
        {files.map((f) => (
          <Chip key={f} name={f} tag={state[f]} tone={state[f] === "conflit" ? "error" : state[f] ? "warn" : undefined} onClick={f in s.work ? () => onOpen(f) : undefined} />
        ))}
      </Zone>
      <Zone title="Zone de préparation" hint="rempli par git add" empty="Rien de préparé.">
        {ready.map((c) => <Chip key={c.file} name={c.file} tag={c.type} tone="success" />)}
      </Zone>
      <Zone title="Dernier commit" hint="rempli par git commit" empty="Aucun commit.">
        {last.map((f) => <Chip key={f} name={f} />)}
      </Zone>
    </section>
  );
}

function Zone({ title, hint, empty, children }: { title: string; hint: string; empty: string; children: React.ReactNode[] }) {
  return (
    <div className={`${card} min-w-0 p-3.5`} style={cardStyle}>
      <h3 className="m-0 text-[15px]">{title}</h3>
      <p className="m-0 mb-2.5 text-[12.5px]" style={soft}>{hint}</p>
      <div className="flex flex-wrap gap-1.5">
        {children.length ? <AnimatePresence initial={false}>{children}</AnimatePresence> : <span className="text-[13.5px]" style={soft}>{empty}</span>}
      </div>
    </div>
  );
}

function Chip({ name, tag, tone, onClick }: { name: string; tag?: string; tone?: "warn" | "success" | "error"; onClick?: () => void }) {
  const reduced = !!useReducedMotion();
  const style = tone ? { background: `var(--${tone}-soft)`, color: `var(--${tone}-ink)` } : { background: "var(--accent-soft)", color: "var(--ink)" };
  const Tag = onClick ? motion.button : motion.span;
  return (
    <Tag
      onClick={onClick}
      initial={reduced ? false : { opacity: 0, scale: 0.7 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      className={`flex items-center gap-1.5 rounded-[8px] px-2.5 font-mono text-[13px] ${onClick ? "min-h-[36px]" : "min-h-[30px]"}`}
      style={style}
    >
      {name}
      {tag && <span className="font-sans text-[12px] opacity-80">{tag}</span>}
    </Tag>
  );
}

function GitHub({ s, onRun }: { s: GitState; onRun: (line: string) => void }) {
  const r = s.remote!;
  const onMain = ancestors(s, r.branches.main);
  return (
    <section className={`${card} p-4`} style={cardStyle}>
      <h3 className="m-0 text-[16px]">☁️ GitHub</h3>
      <p className="m-0 font-mono text-[12.5px] [overflow-wrap:anywhere]" style={soft}>{r.url}</p>
      {!Object.keys(r.branches).length && <p className="m-0 mt-2 text-[14px]" style={soft}>Le dépôt en ligne est vide.</p>}
      <ul className="m-0 mt-3 grid list-none gap-3 p-0">
        {Object.entries(r.branches).map(([b, c]) => {
          const pr = r.prs.findLast((p) => p.branch === b);
          const n = ancestors(s, c).size;
          return (
            <li key={b} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14.5px]">
              <span className="min-w-0 flex-1 basis-[200px]">
                <b>{b}</b>
                <span className="block text-[13px]" style={soft}>
                  {s.commits[c].msg}, par {s.commits[c].author} ({n} commit{n > 1 ? "s" : ""})
                </span>
              </span>
              {pr?.merged && onMain.has(c) && <span className="text-[13.5px] font-semibold" style={{ color: "var(--success)" }}>✓ Pull request fusionnée</span>}
              {pr && !pr.merged && <button className="btn-primary btn-sm" onClick={() => onRun(`:pr fusionner ${b}`)}>Fusionner la pull request</button>}
              {b !== "main" && (!pr || pr.merged) && !onMain.has(c) && <button className="btn-primary btn-sm" onClick={() => onRun(`:pr ouvrir ${b}`)}>Ouvrir une pull request</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
