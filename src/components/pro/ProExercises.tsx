"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { findProExercise, judgePro, MAX_PRO, picked, sorted, type ProExercise } from "@/lib/pro/course";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import { useAppStore } from "@/store/useAppStore";
import { card, cardStyle, soft, Text } from "../parts/ui";

const good = { background: "var(--success-soft)", color: "var(--success-ink)", borderColor: "var(--success)" };
const bad = { background: "var(--error-soft)", color: "var(--error-ink)", borderColor: "var(--error)" };
const chosen = { background: "var(--accent-soft)", color: "var(--ink)", borderColor: "var(--accent)" };
const plain = { background: "var(--paper)", color: "var(--ink)", borderColor: "var(--line-strong)" };

/** Un exercice de KyaCode Pro. Seule la réponse est gardée (`code["pro-…"]`) ; lib/pro/course.ts la corrige, ici et sur le serveur. */
export function ExerciseView({ id, onNext, nextLabel }: { id: string; onNext: () => void; nextLabel: string }) {
  const ex = findProExercise(id)!;
  const done = useAppStore((s) => !!s.completed[id]);
  const saved = useAppStore((s) => s.code[id]);
  const soundOn = useAppStore((s) => s.soundOn);
  const { saveCode, completePro } = useAppStore.getState();
  const start = ex.kind === "write" ? (ex.starter ?? "") : "";
  // Un exercice déjà réussi se refait ici, sans toucher à la réponse enregistrée.
  const [practice, setPractice] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [fails, setFails] = useState(0);
  const [help, setHelp] = useState(false);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => setSoundEnabled(soundOn), [soundOn]);

  const answer = practice ?? saved ?? start;
  const verdict = judgePro(ex, answer);
  const shown = checked || (done && practice === null);
  const won = shown && verdict.ok;

  const change = (v: string) => {
    setChecked(false);
    if (done) setPractice(v);
    else saveCode(id, v);
  };
  const check = () => {
    setChecked(true);
    if (verdict.ok) {
      if (!done) {
        saveCode(id, answer);
        completePro(id);
      }
      sfx.success();
    } else {
      setFails(fails + 1);
      sfx.oops();
    }
    window.setTimeout(() => result.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }), 60);
  };
  const reply = !shown ? null : ex.kind === "pick" ? (verdict.marks.some((m) => m !== null) ? ex.reply?.(picked(answer)) : null) : ex.kind === "write" && won ? ex.reply : null;

  return (
    <section className={`${card} p-5 sm:p-7`} style={cardStyle} aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="m-0 text-[22px] leading-snug">{ex.title}</h2>
      {ex.text.map((t) => <p key={t} className="m-0 mt-2 max-w-[68ch] text-[16px] leading-relaxed"><Text>{t}</Text></p>)}

      {ex.source && (
        <aside className="mt-4 border-l-[3px] py-1 pl-4 text-[15px] leading-relaxed" style={{ borderColor: "var(--warn)" }}>
          <b>{ex.source.title}</b>
          <ul className="m-0 mt-1 list-none p-0">{ex.source.lines.map((l) => <li key={l} className="mt-1"><Text>{l}</Text></li>)}</ul>
        </aside>
      )}

      <div className="mt-5">
        {ex.kind === "pick" && <Pick ex={ex} answer={answer} marks={shown ? verdict.marks : null} open={won || help} onChange={change} />}
        {ex.kind === "sort" && <Sort ex={ex} answer={answer} marks={shown ? verdict.marks : null} open={won || help} onChange={change} />}
        {ex.kind === "write" && (
          <>
            <textarea
              aria-label="Votre texte"
              value={answer}
              maxLength={MAX_PRO}
              rows={ex.starter ? 13 : 6}
              placeholder={ex.placeholder}
              onChange={(e) => change(e.target.value)}
              className="block w-full resize-y rounded-[12px] border p-3.5 text-[16px] leading-relaxed"
              style={{ background: "var(--bg)", borderColor: "var(--line-strong)", color: "var(--ink)", fontFamily: "inherit" }}
            />
            <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-x-5 gap-y-1.5 p-0 text-[14.5px] sm:grid-cols-2">
              {ex.checks.map((c, i) => {
                const ok = shown && verdict.marks[i];
                return (
                  <li key={c.label} className="flex gap-2" style={ok ? { color: "var(--success)", fontWeight: 600 } : shown ? { color: "var(--error)" } : soft}>
                    <span aria-hidden="true">{ok ? "✓" : shown ? "✗" : "•"}</span>
                    <span>{c.label}{shown && <span className="sr-only">{ok ? " : oui" : " : à revoir"}</span>}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      <div ref={result} role="status" className="scroll-mb-6">
        {shown && (
          <p className="m-0 mt-5 rounded-[12px] border p-3.5 text-[15.5px] leading-relaxed" style={won ? good : bad}>
            <b>{won ? "C’est réussi. " : ""}</b><Text>{verdict.message}</Text>
          </p>
        )}
        {reply && (
          <figure className="m-0 mt-4">
            <figcaption className="mb-1.5 text-[14px]" style={soft}>{ex.replyTitle ?? "Ce que répondrait l’intelligence artificielle (exemple préparé)"}</figcaption>
            <p className="m-0 whitespace-pre-line rounded-[12px] p-4 text-[15px] leading-relaxed" style={{ background: "var(--bg)" }}>{reply}</p>
          </figure>
        )}
      </div>

      {help && !won && ex.kind === "write" && (
        <div className="mt-4 text-[15px]">
          <b>Un exemple qui convient</b>
          <p className="m-0 mt-1 whitespace-pre-line rounded-[12px] p-4 leading-relaxed" style={{ background: "var(--bg)" }}>{ex.model}</p>
          <p className="m-0 mt-2" style={soft}>Lisez-le, puis écrivez le vôtre avec vos mots.</p>
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        {won ? (
          <>
            <button className="btn-primary" onClick={onNext}>{nextLabel}</button>
            <button className="btn-ghost" onClick={() => { setPractice(start); setChecked(false); setHelp(false); setFails(0); }}>Refaire</button>
          </>
        ) : (
          <>
            <button className="btn-primary" onClick={check}>Vérifier</button>
            {fails >= 2 && !help && <button className="btn-ghost" onClick={() => setHelp(true)}>{ex.kind === "write" ? "Voir un exemple" : "Voir la correction"}</button>}
          </>
        )}
      </div>
    </section>
  );
}

type Marks = (boolean | null)[] | null;

function Pick({ ex, answer, marks, open, onChange }: { ex: Extract<ProExercise, { kind: "pick" }>; answer: string; marks: Marks; open: boolean; onChange: (v: string) => void }) {
  const sel = picked(answer);
  const toggle = (i: number) => onChange((sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i]).sort((a, b) => a - b).join(","));
  const doc = ex.view === "doc";
  return (
    <div role="group" aria-label={doc ? ex.docTitle : "Réponses possibles"} className={doc ? "rounded-[12px] border p-3 sm:p-4" : "grid grid-cols-1 gap-2 sm:grid-cols-2"} style={doc ? { borderColor: "var(--line-strong)" } : undefined}>
      {doc && <p className="m-0 mb-2 px-2 font-semibold">{ex.docTitle}</p>}
      {ex.items.map((it, i) => {
        const on = sel.includes(i);
        const m = marks?.[i];
        const style = m === true ? good : m === false ? bad : on ? chosen : doc ? { ...plain, borderColor: "transparent" } : plain;
        return (
          <button key={it.t} type="button" aria-pressed={on} onClick={() => toggle(i)} className={`flex w-full items-start gap-3 rounded-[10px] border text-left text-[15.5px] leading-relaxed ${doc ? "mt-0.5 px-2 py-2" : "px-3.5 py-3"}`} style={style}>
            <span aria-hidden="true" className="mt-[3px] flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-[5px] border text-[13px] font-bold" style={{ borderColor: "currentColor", opacity: on ? 1 : 0.45 }}>{m === false ? "✗" : on ? "✓" : ""}</span>
            <span className="min-w-0">
              {it.t}
              {(open || m === false) && <span className="mt-0.5 block text-[14px]" style={m === null || m === undefined ? soft : undefined}>{open && it.ok && !on ? "À choisir. " : ""}{it.why}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Sort({ ex, answer, marks, open, onChange }: { ex: Extract<ProExercise, { kind: "sort" }>; answer: string; marks: Marks; open: boolean; onChange: (v: string) => void }) {
  const got = sorted(answer, ex.items.length);
  return (
    <ul className="m-0 list-none p-0">
      {ex.items.map((it, i) => (
        <li key={it.t} className="border-t py-3.5 first:border-t-0 first:pt-0" style={{ borderColor: "var(--line)" }}>
          <p id={`${ex.id}-${i}`} className="m-0 text-[16px] leading-snug">{it.t}</p>
          <div role="radiogroup" aria-labelledby={`${ex.id}-${i}`} className="mt-2 flex flex-wrap gap-1.5">
            {ex.cats.map((c, k) => {
              const on = got[i] === k;
              return (
                <button key={c} type="button" role="radio" aria-checked={on} onClick={() => onChange(got.map((g, j) => (j === i ? k : (g ?? "-"))).join(","))} className="min-h-[40px] rounded-[9px] border px-3 text-[14.5px]" style={on ? (marks?.[i] === true ? good : marks?.[i] === false ? bad : chosen) : plain}>
                  {on && <span aria-hidden="true">{marks?.[i] === false ? "✗ " : "✓ "}</span>}{c}
                </button>
              );
            })}
          </div>
          {open && <p className="m-0 mt-1.5 text-[14px]" style={soft}>{got[i] !== it.cat ? `${ex.cats[it.cat]}. ` : ""}{it.why}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Un texte à copier dans son propre outil. */
/** La demande à copier : les [crochets] à remplacer sont surlignés, et la copie se voit (un balayage, puis une coche qui se trace). */
export function CopyBox({ text }: { text: string }) {
  const reduced = !!useReducedMotion();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const [n, setN] = useState(0);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = (next: "copied" | "failed") => {
    setState(next);
    setN((k) => k + 1);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2400);
  };
  const copied = state === "copied";
  return (
    <div className="relative overflow-hidden rounded-[14px]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
      {copied && !reduced && (
        <motion.span key={n} aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1/2" style={{ background: "linear-gradient(90deg, transparent, rgba(124, 196, 242, 0.34), transparent)" }} initial={{ x: "-100%" }} animate={{ x: "220%" }} transition={{ duration: 0.75, ease: "easeOut" }} />
      )}
      <p className="m-0 whitespace-pre-line px-4 pb-3 pt-4 text-[15px] leading-relaxed sm:px-5">
        {text.split(/(\[[^\]]+\])/).map((t, i) => (i % 2 ? <mark key={i} className="rounded-[5px] px-1" style={{ background: "rgba(232, 179, 106, 0.24)", color: "var(--editor-num)" }}>{t}</mark> : t))}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 sm:px-5">
        <span role="status" className="text-[14px]" style={{ color: "var(--editor-ink-soft)" }}>
          {copied ? "Collez-la dans votre outil." : state === "failed" ? "La copie n’a pas marché : sélectionnez le texte." : "Remplacez les parties entre crochets."}
        </span>
        <motion.button
          type="button"
          onClick={() => void Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => show("copied"), () => show("failed"))}
          animate={copied && !reduced ? { scale: [1, 1.08, 1] } : { scale: 1 }}
          transition={{ duration: 0.35 }}
          className="inline-flex min-h-11 min-w-[178px] items-center justify-center gap-2 rounded-[10px] px-4 text-[15px] font-semibold transition-colors duration-200"
          style={copied ? { background: "#9FD9A8", color: "#0E1A2B" } : { background: "#E8F0F8", color: "#0E1A2B" }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {copied ? (
              <motion.path key={n} d="M4 12.5l5.2 5.2L20 7" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.08 }} />
            ) : (
              <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15H4.500A1.500 1.500 0 0 1 3 13.500v-9A1.500 1.500 0 0 1 4.500 3h9A1.500 1.500 0 0 1 15 4.500V5" /></>
            )}
          </svg>
          {copied ? "Copié" : "Copier la demande"}
        </motion.button>
      </div>
    </div>
  );
}
