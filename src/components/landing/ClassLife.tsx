"use client";

import type { ReactNode } from "react";
import { highlightCode } from "@/lib/highlight";
import { big, MishkaLive, move, Replay, Two, usePlay } from "./kit";

/*
 * La vie d'une classe, en quatre scènes jouées une fois (usePlay) : un collage refusé, un devoir suivi en direct, un exercice écrit
 * par le professeur qui arrive chez ses élèves, une copie corrigée par le
 * professeur lui-même. Des exemples dessinés, sans vrai élève.
 */
export function ClassLife() {
  return (
    <section id="classe" aria-labelledby="titre-classe" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24">
      <h2 id="titre-classe" className={`${big} max-w-[19ch]`}>Apprendre pour de vrai, ensemble.</h2>
      <div className="mt-14 grid gap-20 sm:gap-28">
        <Scene title="Copier n’est pas apprendre." text="Cinq collages de code par jour, pas un de plus. Mishka les compte, le professeur les voit, et le code d’un assistant est repéré aussi."><Paste /></Scene>
        <Scene flip title="Le devoir se remplit sous vos yeux." text="Réussi, essayé, pas commencé : le professeur suit toute la classe en direct, sans ramasser une seule copie."><Homework /></Scene>
        <Scene title="Le professeur crée ses devoirs et les donne." text="Il écrit l’énoncé, choisit la date, l’envoie à la classe. Chaque élève le reçoit aussitôt."><Author /></Scene>
        <Scene flip title="Et il corrige lui-même." text="La machine vérifie le résultat. Le professeur, lui, relit le raisonnement, écrit un mot sur la bonne ligne et encourage."><Review /></Scene>
      </div>
    </section>
  );
}

function Scene({ title, text, flip, children }: { title: string; text: string; flip?: boolean; children: ReactNode }) {
  return (
    <div className={`grid grid-cols-1 items-center gap-8 lg:gap-16 ${flip ? "lg:grid-cols-[1.2fr_0.8fr]" : "lg:grid-cols-[0.8fr_1.2fr]"}`}>
      <div className={flip ? "lg:order-2" : ""}><h3 className="sr-only">{title}</h3><Two a={title} b={text} className="text-[clamp(23px,2.6vw,34px)]" /></div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const Code = ({ code }: { code: string }) => <code className="block whitespace-pre font-mono text-[14px] leading-[25px] [font-variant-ligatures:none] sm:text-[15.5px] sm:leading-[28px]" dangerouslySetInnerHTML={{ __html: highlightCode(code, "python") }} />;
const panel = "relative overflow-hidden rounded-[22px]";

function Paste() {
  // 1 à 5 : les collages du jour sont comptés ; 6 : un bloc arrive ; 7 : il est refusé
  const { box, step, done, replay } = usePlay([700, 260, 260, 260, 260, 900, 1100]);
  const used = Math.min(5, step);
  return (
    <div ref={box}>
      <div className={`${panel} h-[330px] p-5 sm:p-7`} style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }} role="img" aria-label="Après cinq collages dans la journée, un nouveau bloc de code collé est refusé.">
        <Code code={"def a_un_doublon(noms):\n    vus = {}"} />
        <div className={`${move} mt-1 w-fit rounded-[10px] px-3 py-2`} style={{ background: step >= 7 ? "rgba(242,145,127,0.22)" : "rgba(124,196,242,0.2)", opacity: step >= 6 ? (step >= 7 ? 0.5 : 1) : 0, transform: step >= 7 ? "translate(-34px, 46px) rotate(-5deg)" : step >= 6 ? "none" : "translateY(-46px)" }}>
          <Code code={"    for nom in noms:\n        if nom in vus:\n            return True"} />
        </div>
        <div className="absolute bottom-0 right-0 flex items-end sm:pr-5">
          <div className={`${move} mb-16 w-[176px] max-sm:-mr-8 max-sm:w-[158px] rounded-[16px] rounded-br-[4px] px-4 py-3 sm:w-[236px]`} style={{ background: "#fff", color: "#10233A" }}>
            <b className="text-[15px] leading-snug">{step >= 7 ? "Non ! Là, c’est à toi d’écrire." : `${5 - used} collage${5 - used > 1 ? "s" : ""} restant${5 - used > 1 ? "s" : ""} aujourd’hui`}</b>
            <span className="mt-2 flex gap-1">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="h-2 flex-1 rounded-full transition-colors duration-300" style={{ background: i < 5 - used ? "#1E8F72" : "#F2B8A8" }} />)}</span>
          </div>
          <div className="-mb-2 shrink-0"><MishkaLive mood={step >= 7 ? "talk" : step ? "look" : "idle"} size={240} /></div>
        </div>
      </div>
      <Replay show={done} onClick={replay} />
    </div>
  );
}

const ROWS: [name: string, cells: (0 | 1 | 2)[]][] = [["Clara", [2, 2, 2, 2]], ["Dieuson", [2, 2, 1, 2]], ["Junior", [2, 1, 1, 0]], ["Rayane", [2, 2, 2, 1]], ["Merveille", [2, 2, 0, 0]]];
/** L'ordre d'arrivée des réponses : plusieurs élèves travaillent en même temps. */
const ORDER = ROWS.flatMap(([, cells], r) => cells.map((v, c) => ({ key: `${r}-${c}`, v, at: c * 5 + ((r * 3) % 5) }))).filter((x) => x.v).sort((a, b) => a.at - b.at);
const DELAYS = ORDER.map((_, i) => (i ? 270 : 800));
function Homework() {
  const { box, step, done, replay } = usePlay(DELAYS);
  const shown = new Set(ORDER.slice(0, step).map((o) => o.key));
  const ok = ORDER.slice(0, step).filter((o) => o.v === 2).length;
  return (
    <div ref={box}>
      <div className={`${panel} border p-5 sm:p-7`} style={{ background: "var(--paper)", borderColor: "var(--line-strong)" }} role="img" aria-label="Un tableau de cinq élèves et quatre exercices se remplit : réussi, essayé ou pas commencé.">
        <div className="flex items-baseline justify-between gap-3"><b className="font-display text-[21px]">Les boucles, pour vendredi</b><span className="whitespace-nowrap text-[15.5px] tabular-nums" style={{ color: "var(--ink-soft)" }}>{ok} sur 20 réussis</span></div>
        <div className="mt-2 h-2 overflow-hidden rounded-full" style={{ background: "var(--line)" }}><span className="block h-full origin-left rounded-full transition-transform duration-300" style={{ background: "var(--success)", transform: `scaleX(${ok / 20})` }} /></div>
        <div className="mt-5 grid gap-2">
          {ROWS.map(([name, cells], r) => (
            <div key={name} className="grid grid-cols-[86px_repeat(4,1fr)] items-center gap-2 text-[15.5px] sm:grid-cols-[120px_repeat(4,1fr)]">
              <span className="font-semibold">{name}</span>
              {cells.map((v, c) => {
                const on = shown.has(`${r}-${c}`);
                return <span key={c} className="grid h-10 place-items-center rounded-[10px] text-[17px] font-semibold transition-colors duration-300" style={!on ? { background: "var(--bg)", color: "var(--ink-faint)" } : v === 2 ? { background: "var(--success-soft)", color: "var(--success-ink)" } : { background: "var(--warn-soft)", color: "var(--warn-ink)" }}><span className={move} style={{ transform: on ? "none" : "scale(.6)" }}>{!on ? "–" : v === 2 ? "✓" : "✗"}</span></span>;
              })}
            </div>
          ))}
        </div>
      </div>
      <Replay show={done} onClick={replay} />
    </div>
  );
}

const TASK = "Calcule le prix de 4 trajets en taxi à 700 FCFA.";
const PIECES = 12;
function Author() {
  // l'énoncé s'écrit, le test apparaît, « Donner », puis la carte arrive chez l'élève
  const { box, step, done, replay } = usePlay([700, ...Array<number>(PIECES - 1).fill(95), 600, 900, 700]);
  const typed = TASK.slice(0, Math.ceil((Math.min(step, PIECES) / PIECES) * TASK.length));
  const tested = step > PIECES, given = step > PIECES + 1, arrived = step > PIECES + 2 || (given && done);
  return (
    <div ref={box}>
      <div className="grid gap-4 sm:grid-cols-[1.35fr_1fr]" role="img" aria-label="Un professeur écrit un exercice, ajoute un test et le donne à sa classe. L’exercice arrive chez l’élève.">
        <div className={`${panel} border p-5 sm:p-6`} style={{ background: "var(--paper)", borderColor: "var(--line-strong)" }}>
          <span className="text-[14.5px]" style={{ color: "var(--ink-soft)" }}>Chez le professeur</span>
          <b className="mt-1 block font-display text-[21px]">Le prix du taxi</b>
          <p className="m-0 mt-3 min-h-[78px] rounded-[12px] p-3 text-[16px] leading-snug" style={{ background: "var(--bg)" }}>{typed}<span aria-hidden="true" className="ml-px inline-block h-[1.1em] w-[2px] align-text-bottom" style={{ background: "var(--accent)", opacity: step < PIECES ? 1 : 0 }} /></p>
          <p className={`${move} m-0 mt-3 flex justify-between rounded-[12px] px-3 py-2.5 font-mono text-[14.5px]`} style={{ background: "var(--editor-bg)", color: "var(--editor-ink)", opacity: tested ? 1 : 0, transform: tested ? "none" : "translateY(10px)" }}><span>doit afficher</span><b style={{ color: "var(--editor-num)" }}>2800</b></p>
          <span className={`${move} mt-4 inline-block rounded-full px-5 py-2.5 text-[15px] font-semibold`} style={given ? { background: "var(--success-soft)", color: "var(--success-ink)" } : { background: "var(--accent)", color: "var(--accent-ink)" }}>{given ? "✓ Donné à la Terminale D" : "Donner à ma classe"}</span>
        </div>
        <div className={`${panel} min-h-[190px] p-5 sm:mt-14 sm:p-6`} style={{ background: "var(--accent-soft)" }}>
          <span className="text-[14.5px]" style={{ color: "var(--ink-soft)" }}>Chez Dieuson</span>
          <div className={`${move} mt-3 rounded-[16px] p-4`} style={{ background: "var(--paper)", opacity: arrived ? 1 : 0, transform: arrived ? "none" : "translateX(-70px) scale(.9)" }}>
            <span className="text-[14.5px] font-semibold" style={{ color: "var(--accent)" }}>🔔 Nouveau devoir</span>
            <b className="mt-1 block text-[17px]">Le prix du taxi</b>
            <span className="text-[15px]" style={{ color: "var(--ink-soft)" }}>Pour vendredi</span>
          </div>
        </div>
      </div>
      <Replay show={done} onClick={replay} />
    </div>
  );
}

const NOTE = "Ton calcul est juste. Mais si le panier est vide, que vaut len(prix) ?";
const BEATS = 14;
function Review() {
  // le professeur désigne la ligne, écrit son mot, l'envoie ; Rayane le lit, corrige, et le professeur applaudit
  const { box, step, done, replay } = usePlay([900, ...Array<number>(BEATS - 1).fill(110), 700, 1500, 1500]);
  const typed = NOTE.slice(0, Math.ceil((Math.min(step, BEATS) / BEATS) * NOTE.length));
  const sent = step > BEATS, fixed = step > BEATS + 1;
  return (
    <div ref={box}>
      <div className={`${panel} border`} style={{ background: "var(--paper)", borderColor: "var(--line-strong)" }} role="img" aria-label="Le professeur relit le code de Rayane et laisse un mot sur une ligne. Rayane corrige, et le professeur applaudit.">
        <div className="flex items-baseline justify-between gap-3 px-5 pt-5 sm:px-7"><b className="font-display text-[21px]">La moyenne des prix</b><span className="whitespace-nowrap text-[15.5px]" style={{ color: "var(--ink-soft)" }}>Copie de Rayane</span></div>
        <div className="mt-4 overflow-x-auto px-5 py-4 sm:px-7" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
          <Code code="def moyenne(prix):" />
          <div className={`${move} overflow-hidden`} style={{ maxHeight: fixed ? 60 : 0, opacity: fixed ? 1 : 0 }}><Code code={"    if len(prix) == 0:\n        return 0"} /></div>
          <div className="-mx-5 px-5 transition-colors duration-500 sm:-mx-7 sm:px-7" style={step && !fixed ? { background: "rgba(232,179,106,0.22)", boxShadow: "inset 4px 0 0 #E8B36A" } : undefined}><Code code="    return sum(prix) / len(prix)" /></div>
        </div>
        <div className="flex items-end gap-2 px-3 pt-4 sm:gap-5 sm:px-7">
          <div className="shrink-0 max-sm:-ml-5"><MishkaLive prof mood={done ? "clap" : step ? "point" : "idle"} size={230} /></div>
          <div className="grid min-h-[225px] min-w-0 flex-1 content-start gap-2.5 pb-5">
            <p className="m-0 min-h-[96px] rounded-[16px] rounded-bl-[4px] px-4 py-3 text-[16px] leading-snug" style={{ background: "var(--accent-soft)" }}>{typed}</p>
            <span className={`${move} text-[15px]`} style={{ color: "var(--ink-soft)", opacity: sent ? 1 : 0 }}>{fixed ? "Lu par Rayane, code corrigé" : "Envoyé à Rayane"}</span>
            <b className={`${move} w-fit rounded-[16px] px-4 py-2.5 text-[16px]`} style={{ background: "var(--success-soft)", color: "var(--success-ink)", opacity: done ? 1 : 0, transform: done ? "none" : "translateY(14px)" }}>Excellent réflexe, bravo !</b>
          </div>
        </div>
      </div>
      <Replay show={done} onClick={replay} />
    </div>
  );
}
