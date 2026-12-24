"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { fromSaved, judgeProtection, MAX_PROTECTION, PROTECTION_CHAPTERS, protectionSolution, protectionStarter, toSaved, type ProtectionMission, type ProtectionVerdict, type Try } from "@/lib/protection/course";
import { chapterDone, findChapterEntry } from "@/lib/progress";
import { registerPaste } from "@/lib/registerPaste";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { CodeEditor } from "../CodeEditor";
import { Confetti } from "../Confetti";
import { card, cardStyle, firstIn, Hints, MissionCard, nextIn, PartGate, PartHeader, soft, Won } from "../parts/PartKit";
import { AppLink } from "../AppLink";
import { Pick, Sort } from "../parts/Quiz";

/*
 * Le parcours Protection : des pièges à repérer (cocher, ranger) et des protections à programmer en Python.
 * Seule la réponse est gardée (`code["protection-…"]`) ; lib/protection/course.ts la corrige, ici comme sur le serveur.
 */
export function ProtectionPage({ chapterId }: { chapterId?: string }) {
  return <PartGate name="Protection" chapters={PROTECTION_CHAPTERS} chapterId={chapterId}>{(id) => <ProtectionCourse chapterId={id} />}</PartGate>;
}

type Mine = {
  id: string;
  /** Une mission déjà réussie se refait ici, sans toucher à ce qui est enregistré. */
  practice: string | null;
  ran: ProtectionVerdict | null;
  /** Le texte qui a été vérifié. */
  ranCode: string;
  hints: number;
};
const blank = (id: string): Mine => ({ id, practice: null, ran: null, ranCode: "", hints: 0 });

function ProtectionCourse({ chapterId }: { chapterId: string }) {
  const reduced = !!useReducedMotion();
  const completed = useAppStore((s) => s.completed);
  const code = useAppStore((s) => s.code);
  const soundOn = useAppStore((s) => s.soundOn);
  const { saveCode, completeExercise, recordUsedSolution, goTo } = useAppStore.getState();

  const chapter = PROTECTION_CHAPTERS.find((c) => c.id === chapterId)!;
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
  const text = practice ?? code[id] ?? protectionStarter(mission);
  const finished = ran ? ran.ok : done && practice === null;
  const error = ran?.error;
  const ready = chapterDone(findChapterEntry("p-fonctions")!.chapter, completed) || PROTECTION_CHAPTERS.some((c) => c.missions.some((m) => completed[m.id]));

  const write = (t: string) => {
    const next = t.slice(0, MAX_PROTECTION);
    if (done) patch({ practice: next });
    else saveCode(id, next);
  };
  const pick = (m: ProtectionMission) => {
    setId(m.id);
    sfx.tap();
    const to = PROTECTION_CHAPTERS.find((c) => c.missions.includes(m))!;
    if (to !== chapter) return goTo(to.id);
    top.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };
  const launch = () => {
    const verdict = judgeProtection(mission, text);
    patch({ ran: verdict, ranCode: text, ...(done ? { practice: text } : {}) });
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

  /** Une réponse à cocher ou à ranger ; la changer efface la correction. */
  const answer = (v: string) => {
    if (mission.kind === "code") return;
    const saved = toSaved(mission, v);
    patch({ ran: null, ...(done ? { practice: saved } : {}) });
    if (!done) saveCode(id, saved);
  };
  const marks = ran ? ran.marks : finished && mission.kind !== "code" ? judgeProtection(mission, text).marks : null;
  const next = nextIn(PROTECTION_CHAPTERS, chapter, mission, completed);
  const solution = useMemo(() => highlightCode(protectionSolution(mission), "python"), [mission]);

  return (
    <div ref={top} className="mx-auto flex max-w-3xl scroll-mt-4 flex-col gap-5">
      <Confetti token={party} />
      <PartHeader title="Protection : repère les pièges, défends-toi" subtitle="Lis un message comme un enquêteur, protège tes comptes, puis programme tes propres protections en Python." chapters={PROTECTION_CHAPTERS} chapter={chapter} />
      {!ready && (
        <p className="m-0 rounded-[12px] p-3.5 text-[15px] leading-relaxed" style={{ background: "var(--accent-soft)" }}>
          Une mission sur deux se programme en Python, avec des fonctions, des boucles et des listes. Si tu ne les connais pas encore, commence par la <AppLink to="p-variables" className="font-semibold" style={{ color: "var(--accent)" }}>Partie 2</AppLink> : cette page t’attendra.
        </p>
      )}
      <MissionCard chapter={chapter} mission={mission} mood={mood} onPick={pick} />

      {mission.kind === "code" ? (
        <>
          {mission.given && (
            <details className={`${card} p-4`} style={cardStyle}>
              <summary className="font-semibold">Voir le code déjà prêt</summary>
              <pre className="m-0 mt-3 overflow-x-auto rounded-[10px] p-3 font-mono text-[13.5px] leading-relaxed [font-variant-ligatures:none]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }} dangerouslySetInnerHTML={{ __html: highlightCode(mission.given, "python") }} />
            </details>
          )}
          <section
            aria-label="Ton code"
            onKeyDownCapture={(e) => {
              if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
              e.preventDefault();
              e.stopPropagation();
              launch();
            }}
          >
            <CodeEditor key={id} value={text} onChange={write} lang="python" prelude={mission.given} markLine={error && text === ranCode ? error.line : null} onPasteCode={() => done || registerPaste(id).left !== undefined} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button className="btn-primary" onClick={launch} disabled={!text.trim()}>Lancer mon code</button>
              <span className="hidden text-[13px] md:inline" style={soft}>ou Ctrl + Entrée</span>
            </div>
          </section>
        </>
      ) : (
        <section aria-label="Ta réponse" className={`${card} p-4 sm:p-5`} style={cardStyle}>
          {mission.kind === "pick" && <Pick id={id} ex={mission} answer={fromSaved(mission, text)} marks={marks} open={finished} onChange={answer} />}
          {mission.kind === "sort" && <Sort id={id} ex={mission} answer={fromSaved(mission, text)} marks={marks} open={finished} onChange={answer} />}
          {!finished && <button className="btn-primary mt-4" onClick={launch}>Vérifier</button>}
        </section>
      )}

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
          end="Tu as vu tout le parcours Protection. Bravo !"
          onNext={next && (() => pick(next))}
          onRestart={() => setMine({ ...blank(id), practice: protectionStarter(mission) })}
        />
      )}

      {ran && (ran.tries.length > 0 || ran.output.length > 0) && (
        <section key={ranCode} aria-label="Résultat" className={`${card} grid gap-5 p-4 sm:p-5`} style={cardStyle}>
          {ran.tries.length > 0 && <Tries tries={ran.tries} />}
          {ran.output.length > 0 && (
            <div className="min-w-0">
              <h2 className="m-0 mb-1.5 text-[15px]">Ce que ton code affiche</h2>
              <pre className="m-0 max-h-[260px] overflow-auto whitespace-pre-wrap rounded-[10px] p-3 font-mono text-[13.5px] leading-relaxed [overflow-wrap:anywhere]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>{ran.output.join("\n")}</pre>
            </div>
          )}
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

/** Chaque essai : l'appel, ce que la fonction renvoie, et ce qu'on attend. */
function Tries({ tries }: { tries: Try[] }) {
  return (
    <div className="min-w-0">
      <h2 className="m-0 mb-1 text-[15px]">Les essais</h2>
      <ul className="m-0 list-none p-0">
        {tries.map((t) => (
          <li key={t.call} className="border-t py-2.5 text-[14.5px] first:border-t-0" style={{ borderColor: "var(--line)" }}>
            <code className="block font-mono [font-variant-ligatures:none] [overflow-wrap:anywhere]">{t.call}</code>
            <span className="mt-1 block [overflow-wrap:anywhere]" style={{ color: t.ok ? "var(--success)" : "var(--error)" }}>
              <b>{t.ok ? "✓" : "✗"} {t.got}</b>{!t.ok && <span style={soft}> au lieu de {t.want}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
