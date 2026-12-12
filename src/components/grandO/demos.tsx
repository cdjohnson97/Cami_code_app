"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { executer, type Lang } from "@/lib/complexityLab";
import { highlightCode } from "@/lib/highlight";
import { sfx } from "@/lib/sfx";

/*
 * Les démonstrations animées du grand O : le code qui s'exécute ligne par ligne avec son compteur
 * d'étapes (StepCounter), la course entre deux algorithmes (Race), les poignées de main (n²), la
 * recherche par moitiés (log n) et la ruse de Gauss (O(1)). Mouvement réduit : résultat direct.
 */

const box = "rounded-xl border px-3.5 py-3";
const boxStyle = { background: "var(--paper)", borderColor: "var(--line)" };

// ---- Le code ligne par ligne, et le compteur d'étapes -------------------------------------------

export function StepCounter({ code, lang, label = "▶ Lancer pas à pas" }: { code: string; lang: Lang; label?: string }) {
  const reduced = !!useReducedMotion();
  const trace = useMemo(() => {
    const r = executer(code, lang);
    return ((r.trace ?? []) as { line: number }[]).map((t) => t.line);
  }, [code, lang]);
  const [k, setK] = useState(-1);
  const timer = useRef<number | null>(null);
  useEffect(() => () => void (timer.current && window.clearInterval(timer.current)), []);
  const lines = code.split("\n");
  const html = useMemo(() => lines.map((l) => highlightCode(l, lang === "python" ? "python" : "pseudo")), [lines, lang]);

  function play() {
    if (timer.current) window.clearInterval(timer.current);
    if (reduced) return setK(trace.length - 1);
    setK(0);
    let i = 0;
    const speed = Math.max(60, Math.min(420, 6000 / Math.max(1, trace.length)));
    timer.current = window.setInterval(() => {
      i++;
      if (i >= trace.length) {
        window.clearInterval(timer.current!);
        timer.current = null;
        sfx.success();
        return;
      }
      setK(i);
      if (i % 3 === 0) sfx.tap();
    }, speed);
  }
  const current = k >= 0 ? trace[k] : null;
  return (
    <div className={`${box} space-y-2`} style={boxStyle}>
      <pre className="m-0 overflow-x-auto rounded-lg p-2 text-[13px] leading-[1.6]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
        {html.map((h, i) => (
          <motion.div
            key={i}
            className="rounded px-1"
            animate={{ backgroundColor: current === i + 1 ? "rgba(255,214,102,0.28)" : "rgba(0,0,0,0)" }}
            transition={{ duration: 0.15 }}
          >
            <span className="mr-2 inline-block w-4 select-none text-right opacity-40">{i + 1}</span>
            <span dangerouslySetInnerHTML={{ __html: h || " " }} />
          </motion.div>
        ))}
      </pre>
      <div className="flex items-center justify-between gap-3">
        <button className="btn-primary text-[13.5px]" onClick={play}>{k >= 0 ? "↺ Rejouer" : label}</button>
        <span className="text-[14px]">
          Étapes : <motion.b key={k} initial={reduced ? false : { scale: 1.4 }} animate={{ scale: 1 }} className="inline-block font-display text-[22px]" style={{ color: "var(--accent)" }}>{Math.max(0, k + 1)}</motion.b>
          {k === trace.length - 1 && <span style={{ color: "var(--ink-soft)" }}> (fini)</span>}
        </span>
      </div>
    </div>
  );
}

// ---- La course entre deux algorithmes -----------------------------------------------------------

export type Lane = { label: string; emoji: string; etapes: number; color: string };

export function Race({ lanes, title }: { lanes: Lane[]; title?: string }) {
  const reduced = !!useReducedMotion();
  const [run, setRun] = useState(0);
  const max = Math.max(...lanes.map((l) => l.etapes));
  // durée : 4 s pour le plus lent ; les autres finissent au prorata (au moins 0,35 s)
  const dur = (e: number) => Math.max(0.35, (e / max) * 4);
  const fastest = Math.min(...lanes.map((l) => l.etapes));
  return (
    <div className={`${box} space-y-2.5`} style={boxStyle}>
      {title && <b className="block text-[14px]">{title}</b>}
      {lanes.map((l) => (
        <div key={l.label} className="space-y-1">
          <div className="flex justify-between text-[13px]">
            <span>{l.emoji} {l.label}</span>
            <b>{l.etapes.toLocaleString("fr-FR")} étapes</b>
          </div>
          <div className="relative h-6 overflow-hidden rounded-full" style={{ background: "var(--bg)" }}>
            <motion.div
              key={run}
              className="absolute inset-y-0 left-0 rounded-full"
              style={{ background: l.color }}
              initial={{ width: run && !reduced ? "0%" : "100%" }}
              animate={{ width: "100%" }}
              transition={{ duration: run && !reduced ? dur(l.etapes) : 0, ease: "linear" }}
            />
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2">
        <button
          className="btn-primary text-[13.5px]"
          onClick={() => {
            sfx.tap();
            setRun((r) => r + 1);
          }}
        >
          🏁 {run ? "Relancer la course" : "Lancer la course"}
        </button>
        {max > fastest && <span className="text-[13px]" style={{ color: "var(--ink-soft)" }}>× {Math.round(max / fastest).toLocaleString("fr-FR")} plus rapide</span>}
      </div>
    </div>
  );
}

// ---- Les poignées de main : n(n-1)/2 -------------------------------------------------------------

export function HandshakeGrid({ start = 6 }: { start?: number }) {
  const reduced = !!useReducedMotion();
  const [n, setN] = useState(start);
  const cells: [number, number][] = [];
  for (let i = 1; i <= n; i++) for (let j = i + 1; j <= n; j++) cells.push([i, j]);
  const size = Math.min(34, 300 / n);
  return (
    <div className={`${box} space-y-2.5`} style={boxStyle}>
      <div className="flex items-center justify-between gap-2 text-[14px]">
        <span>👥 <b>{n}</b> personnes</span>
        <span className="flex gap-1">
          <button className="btn-ghost px-2.5 py-1 text-[13px]" onClick={() => setN((v) => Math.max(2, v - 1))} aria-label="Une personne de moins">−</button>
          <button className="btn-ghost px-2.5 py-1 text-[13px]" onClick={() => setN((v) => Math.min(12, v + 1))} aria-label="Une personne de plus">+</button>
        </span>
      </div>
      <div className="mx-auto grid w-fit gap-[3px]" style={{ gridTemplateColumns: `repeat(${n}, ${size}px)` }} aria-hidden="true">
        {Array.from({ length: n * n }, (_, idx) => {
          const i = Math.floor(idx / n) + 1, j = (idx % n) + 1;
          const on = j > i;
          const order = cells.findIndex(([a, b]) => a === i && b === j);
          return (
            <motion.span
              key={`${n}-${idx}`}
              className="flex items-center justify-center rounded-[5px] text-[11px]"
              style={{ width: size, height: size, background: on ? "var(--part-algo)" : i === j ? "var(--line)" : "var(--bg)", color: "#fff" }}
              initial={reduced || !on ? false : { scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: reduced ? 0 : order * Math.min(0.08, 2.4 / cells.length), type: "spring", stiffness: 420, damping: 20 }}
            >
              {on && size > 22 ? "🤝" : ""}
            </motion.span>
          );
        })}
      </div>
      <p className="m-0 text-center text-[14px]">
        {n} × ({n} − 1) / 2 = <b style={{ color: "var(--part-algo)" }}>{(n * (n - 1)) / 2}</b> poignées de main
        <span className="block text-[12.5px]" style={{ color: "var(--ink-soft)" }}>La moitié du carré n × n, sans la diagonale : ça grandit comme n².</span>
      </p>
    </div>
  );
}

// ---- Devine le nombre : on coupe en deux ----------------------------------------------------------

export function Halving({ n = 100 }: { n?: number }) {
  const reduced = !!useReducedMotion();
  const [secret, setSecret] = useState(() => 1 + Math.floor((n * 37) / 100));
  const [lo, setLo] = useState(1);
  const [hi, setHi] = useState(n);
  const [tries, setTries] = useState<number[]>([]);
  const found = tries.includes(secret);
  function guess() {
    if (found) return;
    const m = Math.floor((lo + hi) / 2);
    setTries((t) => [...t, m]);
    if (m === secret) sfx.success();
    else {
      sfx.tap();
      if (m < secret) setLo(m + 1);
      else setHi(m - 1);
    }
  }
  function reset() {
    setSecret(1 + Math.floor(Math.random() * n));
    setLo(1);
    setHi(n);
    setTries([]);
  }
  const pct = (v: number) => ((v - 1) / (n - 1)) * 100;
  return (
    <div className={`${box} space-y-3`} style={boxStyle}>
      <p className="m-0 text-[14px]">Kya pense à un nombre entre 1 et {n}. À chaque essai, on prend <b>le milieu</b> de ce qui reste.</p>
      <div className="relative h-9 rounded-lg" style={{ background: "var(--bg)" }}>
        <motion.div
          className="absolute inset-y-0 rounded-lg"
          style={{ background: "color-mix(in srgb, var(--part-algo) 35%, transparent)", border: "2px solid var(--part-algo)" }}
          animate={{ left: `${pct(lo)}%`, width: `${Math.max(1.5, pct(hi) - pct(lo))}%` }}
          transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 180, damping: 22 }}
        />
        <AnimatePresence>
          {tries.map((t, i) => (
            <motion.span
              key={i}
              className="absolute -top-1 h-11 w-[3px] rounded"
              style={{ left: `${pct(t)}%`, background: t === secret ? "#1F9D6B" : "var(--ink-soft)" }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
            />
          ))}
        </AnimatePresence>
        <span className="absolute left-1 top-2 text-[12px]" style={{ color: "var(--ink-faint)" }}>1</span>
        <span className="absolute right-1 top-2 text-[12px]" style={{ color: "var(--ink-faint)" }}>{n}</span>
      </div>
      <p className="m-0 min-h-[1.5em] text-[14px]">
        {tries.length === 0 ? (
          <>Il reste <b>{n}</b> possibilités.</>
        ) : found ? (
          <>🎉 Trouvé : <b>{secret}</b> en <b>{tries.length}</b> essais. log₂({n}) ≈ <b>{Math.log2(n).toFixed(1)}</b> : jamais plus de {Math.ceil(Math.log2(n + 1))} essais !</>
        ) : (
          <>Essai {tries.length} : <b>{tries[tries.length - 1]}</b> → c’est {tries[tries.length - 1] < secret ? "plus" : "moins"}. Il reste <b>{Math.max(0, hi - lo + 1)}</b> possibilités.</>
        )}
      </p>
      <div className="flex gap-2">
        <button className="btn-primary text-[13.5px]" onClick={guess} disabled={found}>✂️ Couper en deux</button>
        <button className="btn-ghost text-[13.5px]" onClick={reset}>↺ Un autre nombre</button>
      </div>
    </div>
  );
}

// ---- La ruse de Gauss : 1 + 2 + … + n = n(n+1)/2 --------------------------------------------------

export function GaussPairs({ n = 10 }: { n?: number }) {
  const reduced = !!useReducedMotion();
  const [shown, setShown] = useState(reduced);
  const up = Array.from({ length: n }, (_, i) => i + 1);
  const down = [...up].reverse();
  const cell = "flex h-8 w-8 items-center justify-center rounded-md text-[13px] font-semibold";
  return (
    <div className={`${box} space-y-3`} style={boxStyle}>
      <div className="mx-auto w-fit space-y-1.5 overflow-x-auto">
        {[up, down].map((row, r) => (
          <div key={r} className="flex gap-1">
            {row.map((v, i) => (
              <motion.span
                key={v}
                className={cell}
                style={{ background: r ? "var(--part-python-soft)" : "var(--part-algo-soft)" }}
                initial={reduced ? false : { y: r ? 30 : -30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: reduced ? 0 : (r ? 0.6 : 0) + i * 0.05 }}
              >
                {v}
              </motion.span>
            ))}
          </div>
        ))}
        <div className="flex gap-1">
          {up.map((_, i) => (
            <motion.span
              key={i}
              className={cell}
              style={{ background: "var(--accent)", color: "#fff" }}
              initial={false}
              animate={{ opacity: shown ? 1 : 0, scale: shown ? 1 : 0.4 }}
              transition={{ delay: reduced || !shown ? 0 : i * 0.08, type: "spring", stiffness: 380, damping: 18 }}
            >
              {n + 1}
            </motion.span>
          ))}
        </div>
      </div>
      <AnimatePresence>
        {shown && (
          <motion.p initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduced ? 0 : n * 0.08 }} className="formula m-0 text-center text-[15px]">
            {n} colonnes de {n + 1} = {n * (n + 1)}, mais on a compté deux fois : <b>{n} × {n + 1} / 2 = {(n * (n + 1)) / 2}</b>
          </motion.p>
        )}
      </AnimatePresence>
      {!shown && (
        <button
          className="btn-primary mx-auto block text-[13.5px]"
          onClick={() => {
            sfx.tap();
            setShown(true);
          }}
        >
          ➕ Additionner chaque colonne
        </button>
      )}
    </div>
  );
}
