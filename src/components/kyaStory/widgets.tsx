"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { firstUnfinishedChapterId } from "@/lib/progress";
import { PART_META } from "@/lib/partMeta";
import { PHASE_ORDER, CURRICULUM } from "@/lib/curriculum";
import { checkTrip, fcfa, runLoop, runWeather, TRIP_BUDGET, TRIP_ITEMS, type Oops, type Weather } from "@/lib/storyScripts";
import {
  CHATBOT,
  CREW_CHALLENGES,
  ESCALIER,
  FUSEE,
  GRAND8,
  GUICHET,
  PIQUENIQUE,
  ROBOTS,
  STAIRS,
  itemEmoji,
  methodsOf,
  type Challenge,
  type ChatMsg,
  type Verdict,
} from "@/lib/storyChallenges";
import { learn, predict, TEST_FOODS, TRAINING_FOODS, UNTRAINED, type Example, type Food } from "@/lib/sweetNeuron";
import { MiniBot } from "./MiniBot";
import { GenderChoice } from "../GenderChoice";
import { sfx } from "@/lib/sfx";
import { cloudEnabled } from "@/lib/cloud/config";
import { ouvrirPageConnexion } from "@/lib/authClient";
import { useAuthStore } from "@/store/useAuthStore";
import type { StoryApi } from "./types";
import { MeasuredCurve } from "../grandO/charts";
import type { Classe } from "@/lib/complexityLab";

// ---- Shared bits ------------------------------------------------------------------------------

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-(--radius) border p-5 ${className}`}
      style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow-lg)" }}
    >
      {children}
    </div>
  );
}

/** Dark code card, like the course's editor. */
function Code({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-xl overflow-hidden text-left" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
      <div className="flex items-center gap-1.5 px-3.5 py-2 border-b" style={{ borderColor: "var(--editor-line)" }}>
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: "#F2917F" }} />
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: "#E8B36A" }} />
        <span className="w-2.5 h-2.5 rounded-full" style={{ background: "#9FD9A8" }} />
        <span className="ml-2 font-mono text-[11.5px]" style={{ color: "var(--editor-ink-soft)" }}>{title}</span>
      </div>
      <div className="px-4 py-3 font-mono text-[13.5px] leading-[1.75] overflow-x-auto" style={{ fontVariantLigatures: "none" }}>
        {children}
      </div>
    </div>
  );
}

/**
 * Small code editor for the story's programs: line numbers, the faulty line in red, Tab inserts
 * 4 spaces. `prefix`/`suffix` are fixed code shown around what the reader writes.
 */
function StoryEditor({
  title,
  value,
  onChange,
  errorLine,
  activeLine,
  prefix,
  suffix,
  indent = 0,
  label,
  disabled,
}: {
  title: string;
  value: string;
  onChange: (v: string) => void;
  errorLine?: number;
  activeLine?: number;
  prefix?: ReactNode;
  suffix?: ReactNode;
  /** Extra left padding (in characters) of the editable part, to sit inside a method. */
  indent?: number;
  label: string;
  disabled?: boolean;
}) {
  const lines = Math.max(value.split(String.fromCharCode(10)).length, 3);
  const LH = 23;
  return (
    <Code title={title}>
      {prefix}
      <div className="flex" style={{ paddingLeft: `${indent}ch` }}>
        <div aria-hidden="true" className="select-none text-right pr-2.5 shrink-0" style={{ lineHeight: `${LH}px`, color: "var(--editor-ink-soft)", opacity: 0.6 }}>
          {Array.from({ length: lines }, (_, k) => (
            <div key={k} style={{ color: k + 1 === errorLine ? "var(--editor-err)" : k + 1 === activeLine ? "var(--editor-str)" : undefined, fontWeight: k + 1 === errorLine || k + 1 === activeLine ? 700 : undefined }}>
              {k + 1}
            </div>
          ))}
        </div>
        <div className="relative flex-1 min-w-0">
          {/* the faulty / running line, behind the text */}
          {(errorLine || activeLine) && (
            <motion.div
              key={`${errorLine}-${activeLine}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              aria-hidden="true"
              className="absolute inset-x-0 rounded pointer-events-none"
              style={{ top: ((errorLine ?? activeLine)! - 1) * LH, height: LH, background: errorLine ? "rgba(242,120,110,0.18)" : "rgba(159,217,168,0.16)" }}
            />
          )}
          <textarea
            aria-label={label}
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Tab") return;
              e.preventDefault();
              const el = e.currentTarget;
              const { selectionStart: a, selectionEnd: b } = el;
              onChange(value.slice(0, a) + "    " + value.slice(b));
              requestAnimationFrame(() => el.setSelectionRange(a + 4, a + 4));
            }}
            rows={lines}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            className="relative w-full resize-none bg-transparent outline-none font-mono text-[13.5px] whitespace-pre overflow-x-auto disabled:opacity-70"
            style={{ lineHeight: `${LH}px`, color: "var(--editor-ink)", caretColor: "var(--editor-str)", fontVariantLigatures: "none", tabSize: 4 }}
          />
        </div>
      </div>
      {suffix}
    </Code>
  );
}

/** Ready-made programs to try, as small buttons. */
function Scenarios({ items, onPick, disabled }: { items: { label: string; code: string }[]; onPick: (code: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5 justify-center">
      {items.map((it) => (
        <motion.button
          key={it.label}
          whileTap={{ scale: 0.94 }}
          disabled={disabled}
          onClick={() => onPick(it.code)}
          className="text-[12.5px] font-semibold rounded-full border px-2.5 py-1 disabled:opacity-40"
          style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
        >
          {it.label}
        </motion.button>
      ))}
    </div>
  );
}

const kw = (s: string) => <span style={{ color: "var(--editor-kw)" }}>{s}</span>;
const str = (s: string) => <span style={{ color: "var(--editor-str)" }}>{s}</span>;
const num = (s: string | number) => <span style={{ color: "var(--editor-num)" }}>{s}</span>;
const fn = (s: string) => <span style={{ color: "var(--editor-fn)" }}>{s}</span>;

/** Keeps async widget sequences from touching state after the scene is left. */
function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

// ---- Défis : du vrai code, exécuté par l'interpréteur du cours ---------------------------------

/** Countdown, stairs, bag or chat: what the reader's program did, drawn as it is played. */
function ChallengeVisual({ ch, v, step, played, chat, reduced }: { ch: Challenge; v: Verdict | null; step: number; played: boolean; chat: ChatMsg[]; reduced: boolean }) {
  const steps = v?.steps ?? [];
  const upTo = played ? steps.length : step + 1;
  if (v?.measures && v.classe && v.measures.length >= 2)
    return (
      <div className="rounded-xl border px-3 py-2" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
        <p className="m-0 mb-1 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
          📈 Étapes mesurées sur ton code pour plusieurs tailles n, et la courbe qui leur correspond :
        </p>
        <MeasuredCurve points={v.measures} classe={v.classe as Classe} />
      </div>
    );
  if (ch.visual === "rows" && v?.checks)
    return (
      <ul className="grid gap-1.5" aria-label="Résultats des tests">
        {v.checks.map((c, k) => (
          <motion.li
            key={`${c.label}-${c.detail}`}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduced ? 0 : k * 0.12 }}
            className="flex items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-[13.5px]"
            style={{ background: c.ok ? "var(--success-soft, rgba(80,170,110,0.12))" : "rgba(230,90,80,0.1)", border: `1px solid ${c.ok ? "rgba(80,170,110,0.35)" : "rgba(230,90,80,0.35)"}` }}
          >
            <span className="font-semibold">{c.label}</span>
            <span className="font-mono">
              {c.detail} {c.ok ? "✓" : "✗"}
            </span>
          </motion.li>
        ))}
      </ul>
    );
  if (ch.visual === "rocket") {
    const shown = steps.slice(0, upTo);
    const last = [...shown].reverse().find((s) => s.kind === "say");
    const launched = played && v?.ok;
    return (
      <div className="relative h-24 rounded-xl overflow-hidden flex items-center justify-between px-5" style={{ background: "linear-gradient(#0E2A47, #1D4A73)" }} aria-live="polite">
        <motion.span key={upTo} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-mono font-bold text-[38px]" style={{ color: "#FFD27A" }}>
          {last?.kind === "say" ? last.text : "–"}
        </motion.span>
        <motion.span
          className="text-[46px]"
          animate={launched && !reduced ? { y: [0, -6, -140], rotate: [0, -3, 0] } : { y: 0 }}
          transition={{ duration: launched ? 1.6 : 0.3, ease: "easeIn" }}
        >
          🚀
        </motion.span>
      </div>
    );
  }
  if (ch.visual === "stairs") {
    const climbed = steps.slice(0, upTo).filter((s) => s.kind === "act").length;
    const top = climbed >= STAIRS;
    return (
      <div className="relative h-28 rounded-xl px-4 flex items-end gap-1" style={{ background: "var(--part-algo-soft)" }} aria-label={`Kya est sur la marche ${climbed} sur ${STAIRS}`}>
        {Array.from({ length: STAIRS }, (_, k) => (
          <div key={k} className="relative flex-1 rounded-t-md" style={{ height: 12 + k * 13, background: k < climbed ? "var(--part-algo)" : "color-mix(in srgb, var(--part-algo) 30%, var(--paper))" }}>
            {k === Math.min(climbed, STAIRS) - 1 && (
              <motion.span layoutId="stairs-kya" className="absolute -top-7 left-1/2 -translate-x-1/2 text-[22px]">
                {climbed > STAIRS ? "😱" : "🤖"}
              </motion.span>
            )}
            {k === STAIRS - 1 && <span className="absolute -top-6 right-0 text-[18px]">{top && played && v?.ok ? "🎉" : "🏁"}</span>}
          </div>
        ))}
        <span className="absolute top-1.5 left-3 text-[12px] font-mono font-bold">marche = {Math.min(climbed, 99)}</span>
      </div>
    );
  }
  if (ch.visual === "bag") {
    const bag = (v?.bag ?? []).slice(0, played ? undefined : Math.max(upTo, 0));
    return (
      <div className="flex items-center gap-3 rounded-xl px-3 py-2 min-h-[64px]" style={{ background: "var(--part-python-soft)" }} aria-live="polite">
        <span className="text-[34px]" aria-hidden="true">🎒</span>
        <div className="flex flex-wrap gap-1.5">
          {bag.length === 0 && <span className="text-[13px]" style={{ color: "var(--ink-soft)" }}>Le sac est vide.</span>}
          {bag.map((x, k) => (
            <motion.span key={`${k}-${x}`} initial={{ y: -24, opacity: 0, scale: 0.6 }} animate={{ y: 0, opacity: 1, scale: 1 }} className="rounded-full px-2 py-0.5 text-[13px] font-semibold" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
              {itemEmoji(x)} {x}
            </motion.span>
          ))}
        </div>
      </div>
    );
  }
  if (ch.visual === "chat") {
    const all = [...(v?.chat ?? []), ...chat];
    if (!all.length) return null;
    return (
      <div className="max-h-[240px] overflow-y-auto rounded-xl p-2.5 space-y-1.5" style={{ background: "var(--part-ia-soft)" }} aria-live="polite">
        {all.map((m, k) => (
          <motion.div
            key={k}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduced || k >= (v?.chat?.length ?? 0) ? 0 : k * 0.15 }}
            className={`flex ${m.from === "you" ? "justify-end" : "justify-start"}`}
          >
            <span
              className="max-w-[80%] rounded-2xl px-3 py-1.5 text-[13.5px] leading-snug"
              style={m.from === "you" ? { background: "var(--part-ia)", color: "#fff" } : { background: "var(--paper)", border: "1px solid var(--line)" }}
            >
              {m.from === "bot" && <b className="mr-1">Kya :</b>}
              {m.text}
            </span>
          </motion.div>
        ))}
      </div>
    );
  }
  return null;
}

/** One coding challenge: the task, the editor, what the program did, and Kya's reaction. */
function ChallengeCard({ ch, api, color, onSolved }: { ch: Challenge; api: StoryApi; color: string; onSolved: () => void }) {
  const [code, setCode] = useState(ch.starter);
  const [v, setV] = useState<Verdict | null>(null);
  const [fails, setFails] = useState(0);
  const [hint, setHint] = useState(false);
  const [step, setStep] = useState(-1);
  const [played, setPlayed] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [msg, setMsg] = useState("");
  const alive = useAlive();
  const busy = api.performing || api.dancing;

  async function run() {
    if (busy) return;
    const res = ch.judge(code);
    setV(res);
    setStep(-1);
    setPlayed(false);
    setChat([]);
    if (res.steps?.length) await api.perform(res.steps, { onStep: (k) => alive.current && setStep(k) });
    if (res.beats?.length) await api.performCrew(res.beats);
    if (!alive.current) return;
    setPlayed(true);
    api.say(res.say);
    if (res.ok) {
      if (ch.visual === "rocket") sfx.rocket();
      api.confetti();
      void api.hop();
      onSolved();
    } else {
      sfx.oops();
      setFails((n) => n + 1);
    }
  }

  function send() {
    if (!ch.ask || !msg.trim()) return;
    const a = ch.ask(code, msg);
    setChat((c) => [...c, { from: "you", text: msg.trim() }, { from: "bot", text: "text" in a ? a.text : `⚠️ ${a.error}` }]);
    setMsg("");
    sfx.say();
    api.setMood("text" in a ? "happy" : "think");
  }

  return (
    <div className="space-y-3">
      <div
        className="flex gap-2 rounded-xl px-3.5 py-2.5 text-[14px] leading-snug"
        style={{ background: `color-mix(in srgb, ${color} 10%, var(--paper))`, border: `1px solid color-mix(in srgb, ${color} 40%, transparent)` }}
      >
        <span aria-hidden="true">🎯</span>
        <span>
          <b>Objectif :</b> {ch.goal}
        </span>
      </div>
      <StoryEditor
        title={ch.file}
        label={`Ton code pour le défi « ${ch.title} »`}
        value={code}
        onChange={(c) => {
          setCode(c);
          setV((p) => (p ? { ...p, line: undefined } : p));
        }}
        errorLine={v?.line}
        disabled={busy}
      />
      <ChallengeVisual ch={ch} v={v} step={step} played={played} chat={chat} reduced={api.ctx.reduced} />
      {ch.ask && v?.chat && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            maxLength={120}
            placeholder="Écris-moi un message…"
            aria-label="Ton message pour le chatbot"
            className="flex-1 min-w-0 rounded-full border px-3.5 py-2 text-[14px] outline-none"
            style={{ borderColor: "var(--line-strong)", background: "var(--paper)" }}
          />
          <button className="btn-primary" style={{ background: color }} disabled={!msg.trim()}>
            Envoyer
          </button>
        </form>
      )}
      <AnimatePresence>
        {hint && (
          <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="text-[13.5px] rounded-lg px-3 py-2" style={{ background: "var(--bg)" }}>
            💡 {ch.hint}
          </motion.p>
        )}
      </AnimatePresence>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            className="btn-ghost text-[13px]"
            onClick={() => {
              sfx.tap();
              setHint((h) => !h);
            }}
            aria-expanded={hint}
          >
            💡 Indice
          </button>
          {fails >= 2 && (
            <button
              className="btn-ghost text-[13px]"
              disabled={busy}
              onClick={() => {
                setCode(ch.solution);
                setV(null);
                api.say([{ text: "Voilà une solution. Lis-la bien, puis lance-la !", mood: "wink" }]);
              }}
            >
              👀 Une solution
            </button>
          )}
          <button
            className="btn-ghost text-[13px]"
            disabled={busy || code === ch.starter}
            onClick={() => {
              setCode(ch.starter);
              setV(null);
            }}
            title="Revenir au code de départ"
          >
            ↺
          </button>
        </div>
        <button className="btn-primary" style={{ background: color }} onClick={() => void run()} disabled={busy}>
          {busy ? "Ça tourne…" : "▶ Exécuter"}
        </button>
      </div>
    </div>
  );
}

/** A scene's own activity plus its coding challenges, as tabs. Hidden tabs keep their code. */
export function WithChallenges({ api, main, challenges, color }: { api: StoryApi; main: { id: string; label: string; node: ReactNode }; challenges: Challenge[]; color: string }) {
  const [tab, setTab] = useState(main.id);
  const [solved, setSolved] = useState<string[]>([]);
  const busy = api.performing || api.dancing;
  const tabs = [{ id: main.id, label: main.label }, ...challenges.map((c) => ({ id: c.id, label: `${c.emoji} ${c.title}` }))];

  function open(id: string) {
    if (busy || id === tab) return;
    sfx.tap();
    setTab(id);
    const ch = challenges.find((c) => c.id === id);
    if (ch) api.say(ch.intro);
    else api.setMood("happy");
  }

  return (
    <div className="space-y-2.5">
      {challenges.length > 0 && (
      <div role="tablist" aria-label="Activités de la scène" className="flex flex-wrap gap-1.5 justify-center">
        {tabs.map((t) => {
          const on = t.id === tab;
          return (
            <motion.button
              key={t.id}
              role="tab"
              aria-selected={on}
              whileTap={{ scale: 0.94 }}
              disabled={busy && !on}
              onClick={() => open(t.id)}
              className="text-[13px] font-semibold rounded-full px-3 py-1.5 border disabled:opacity-50"
              style={{ background: on ? color : "var(--paper)", color: on ? "#fff" : "var(--ink)", borderColor: on ? color : "var(--line-strong)", boxShadow: "var(--shadow)" }}
            >
              {t.label}
              {solved.includes(t.id) && " ✓"}
            </motion.button>
          );
        })}
      </div>
      )}
      <div hidden={tab !== main.id}>{main.node}</div>
      {challenges.map((c) => (
        <div key={c.id} hidden={tab !== c.id}>
          <Panel>
            <ChallengeCard ch={c} api={api} color={color} onSolved={() => setSolved((s) => (s.includes(c.id) ? s : [...s, c.id]))} />
          </Panel>
        </div>
      ))}
    </div>
  );
}

export const SuitcaseScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges api={api} color="var(--part-algo)" main={{ id: "valise", label: "🧳 La valise", node: <SuitcaseWidget api={api} /> }} challenges={[GRAND8]} />
);
export const LoopScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges api={api} color="var(--part-algo)" main={{ id: "sauts", label: "🔁 Les sauts", node: <LoopWidget api={api} /> }} challenges={[FUSEE, ESCALIER, GUICHET]} />
);
export const PythonScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges api={api} color="var(--part-python)" main={{ id: "carnet", label: "🐍 Le carnet", node: <PythonWidget api={api} /> }} challenges={[PIQUENIQUE]} />
);
export const NeuronScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges api={api} color="var(--part-ia)" main={{ id: "neurone", label: "🧠 Le neurone", node: <NeuronWidget api={api} /> }} challenges={[CHATBOT]} />
);

// ---- 2. Bonjour : le prénom ---------------------------------------------------------------------

export function NameWidget({ api }: { api: StoryApi }) {
  const storeName = useAppStore((s) => s.name);
  const setName = useAppStore((s) => s.setName);
  const gender = useAppStore((s) => s.gender);
  const setGender = useAppStore((s) => s.setGender);
  const [editing, setEditing] = useState(!storeName);
  const [draft, setDraft] = useState(storeName ?? "");

  if (!editing && storeName) {
    return (
      <Panel className="text-center">
        <motion.div
          initial={{ rotate: -8, scale: 0.6, opacity: 0 }}
          animate={{ rotate: -3, scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 14 }}
          className="mx-auto max-w-[280px] rounded-2xl overflow-hidden border-2"
          style={{ borderColor: "var(--accent)" }}
        >
          <div className="py-2 text-[13px] font-bold uppercase tracking-wide" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
            Bonjour, je m&apos;appelle
          </div>
          <div className="py-5 text-[34px] font-display font-bold" style={{ color: "var(--ink)" }}>{storeName}</div>
        </motion.div>
        <button className="btn-ghost btn-sm mt-4" onClick={() => setEditing(true)}>Ce n&apos;est pas moi</button>
        {/* the welcome dialog is not shown on the story: ask « prêt » or « prête » here too */}
        <div className="mt-5 border-t pt-4" style={{ borderColor: "var(--line)" }}>
          <p className="text-[13.5px] mb-2" style={{ color: "var(--ink-soft)" }}>Et quand je te parle, je dis plutôt…</p>
          <div className="flex justify-center">
            <GenderChoice
              value={gender}
              onChange={(g) => {
                setGender(g);
                sfx.tap();
              }}
            />
          </div>
        </div>
      </Panel>
    );
  }

  return (
    <Panel>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = draft.trim().slice(0, 30);
          if (!value) {
            api.say([{ text: "Tu préfères garder le mystère ? D'accord, agent·e secret·e. 🕶️", mood: "wink" }]);
            return;
          }
          setName(value);
          setEditing(false);
          sfx.success();
          void api.hop();
          api.say([
            { text: `Enchantée, ${value} ! 🤝`, mood: "clap" },
            { text: "Viens, je vais te raconter mon histoire.", mood: "happy" },
          ]);
        }}
      >
        <label className="block text-[14px] font-semibold mb-2" htmlFor="story-name">Ton prénom</label>
        <div className="flex gap-2">
          <input
            id="story-name"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={30}
            autoComplete="off"
            placeholder="Ex. : Awa"
            className="flex-1 min-w-0 rounded-[9px] border px-3 py-2.5 text-[16px] outline-none"
            style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
          />
          <button type="submit" className="btn-primary btn-sm">C&apos;est moi !</button>
        </div>
      </form>
    </Panel>
  );
}

// ---- 3. Partie 1 : la valise (variables + condition) --------------------------------------------

const TAGS = TRIP_ITEMS;

export function SuitcaseWidget({ api }: { api: StoryApi }) {
  const [packed, setPacked] = useState<string[]>([]);
  const [gone, setGone] = useState(false);
  const [blame, setBlame] = useState<string | null>(null);
  const total = TAGS.filter((t) => packed.includes(t.id)).reduce((a, t) => a + t.value, 0);
  const ok = total <= TRIP_BUDGET;
  const has = (id: string) => packed.includes(id);
  const essentials = has("vol") && has("hotel") && has("activites");

  function toggle(id: string) {
    if (gone) return;
    sfx.tap();
    const next = packed.includes(id) ? packed.filter((p) => p !== id) : [...packed, id];
    setPacked(next);
    setBlame(null);
    const tag = TAGS.find((t) => t.id === id)!;
    if (next.length === 1 && packed.length === 0) {
      api.say([{ text: `${tag.id} = ${tag.value} : une boîte nommée « ${tag.id} » qui garde ${tag.value}. Voilà une variable !`, mood: "idea" }]);
    } else if (!packed.includes(id) && tag.joke) {
      api.say([{ text: tag.joke, mood: "crossed" }]);
    } else api.setMood(packed.includes(id) ? "think" : "happy");
  }

  /** « Partir ! »: Kya checks the essentials one by one, then the budget, and explains. */
  function leave() {
    const r = checkTrip(packed);
    if (!r.ok) {
      sfx.oops();
      setBlame(r.item ?? null);
      api.say(
        r.reason === "missing"
          ? [
              { text: r.text, mood: "crossed" },
              { text: "Fais le bon choix : il me faut le vol, l'hôtel et les activités.", mood: "curious" },
            ]
          : [{ text: r.text, mood: "crossed" }, { text: "Retire ce qui n'est pas indispensable, puis réessaie.", mood: "curious" }],
      );
      return;
    }
    setGone(true);
    setBlame(null);
    api.confetti();
    void api.hop();
    api.say([
      { text: `Vol, hôtel, activités, et ${fcfa(total)} FCFA sur ${fcfa(TRIP_BUDGET)} : ma valise est prête ! Pointe-Noire, me voilà ! 🧳`, mood: "celebrate" },
      { text: "SI… ET… ALORS : avec des conditions, mon programme décide tout seul.", mood: "happy" },
    ]);
  }

  const loose = TAGS.filter((t) => !packed.includes(t.id));
  const inBag = packed.map((id) => TAGS.find((t) => t.id === id)!);

  const tagButton = (t: (typeof TAGS)[number]) => (
    <motion.button
      key={t.id}
      layoutId={`tag-${t.id}`}
      onClick={() => toggle(t.id)}
      whileHover={{ y: -3, rotate: -2 }}
      whileTap={{ scale: 0.94 }}
      animate={blame === t.id ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 26, x: { type: "tween", duration: 0.45 } }}
      className="font-mono text-[13px] font-semibold rounded-lg border-2 border-dashed px-2.5 py-1.5"
      style={{ borderColor: blame === t.id ? "var(--error)" : "var(--part-algo)", background: "var(--part-algo-soft)", color: "var(--ink)" }}
      aria-label={packed.includes(t.id) ? `Sortir ${t.id} de la valise` : `Mettre ${t.id} dans la valise`}
    >
      {t.icon} {t.id} = {t.value}
    </motion.button>
  );

  return (
    <Panel className="space-y-4">
      <LayoutGroup>
        <div className="min-h-[44px] flex flex-wrap gap-2 justify-center">{loose.map(tagButton)}</div>
        {/* the suitcase */}
        <div className="relative mx-auto max-w-[360px] pt-4">
          <div className="absolute left-1/2 -translate-x-1/2 top-0 w-20 h-6 rounded-t-xl border-4 border-b-0" style={{ borderColor: "var(--part-algo)" }} />
          <motion.div
            animate={gone ? { y: [0, -16, 0, -8, 0] } : packed.length ? { rotate: [0, -1.5, 1.5, 0] } : {}}
            transition={{ duration: gone ? 0.9 : 0.4, ease: "easeOut" }}
            key={gone ? "gone" : packed.length}
            className="rounded-2xl border-4 min-h-[96px] p-3 flex flex-wrap gap-2 justify-center items-center"
            style={{ borderColor: "var(--part-algo)", background: "color-mix(in srgb, var(--part-algo-soft) 55%, var(--paper))" }}
          >
            {inBag.length ? inBag.map(tagButton) : (
              <span className="text-[13px] text-center" style={{ color: "var(--ink-faint)" }}>Choisis ce qui est indispensable pour le voyage</span>
            )}
          </motion.div>
          {/* packed and ready: the suitcase stays here, with a stamp */}
          {gone && (
            <motion.span
              initial={{ scale: 2.4, rotate: -24, opacity: 0 }}
              animate={{ scale: 1, rotate: -10, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.3 }}
              className="absolute -right-2 -top-1 rounded-lg border-2 px-2 py-0.5 text-[12.5px] font-bold uppercase"
              style={{ borderColor: "var(--success)", color: "var(--success)", background: "var(--paper)" }}
            >
              ✓ Valise prête
            </motion.span>
          )}
        </div>
      </LayoutGroup>
      <Code title="valise.algo">
        <div>total = {inBag.length ? inBag.map((t, i) => <span key={t.id}>{i > 0 && " + "}{num(t.value)}</span>) : num(0)}</div>
        <div className="flex items-center gap-2 flex-wrap">
          <span>
            {kw("SI")} vol {kw("ET")} hotel {kw("ET")} activites {kw("ET")} total {"<="} {num(TRIP_BUDGET)} {kw("ALORS")}
          </span>
          {packed.length > 0 && (
            <motion.span key={String(essentials && ok)} initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-[11px] rounded px-1.5" style={{ background: essentials && ok ? "var(--success)" : "var(--error)", color: "#fff" }}>
              {essentials && ok ? "VRAI" : "FAUX"}
            </motion.span>
          )}
        </div>
        <div>&nbsp;&nbsp;&nbsp;&nbsp;{fn("partir")}()</div>
        <div>{kw("SINON")}</div>
        <div>&nbsp;&nbsp;&nbsp;&nbsp;{fn("AFFICHER")}({str('"on reste à la maison"')})</div>
        <div>{kw("FINSI")}</div>
        <div className="mt-2 pt-2 border-t text-[12.5px] flex flex-wrap gap-x-3" style={{ borderColor: "var(--editor-line)", color: "var(--editor-ink-soft)" }}>
          {(["vol", "hotel", "activites"] as const).map((id) => (
            <span key={id} style={{ color: has(id) ? "var(--editor-str)" : "var(--editor-err)" }}>
              {id} {has(id) ? "✓" : "✗"}
            </span>
          ))}
          <span style={{ color: ok ? "var(--editor-str)" : "var(--editor-err)" }}>total {total} {ok ? "≤" : ">"} {TRIP_BUDGET}</span>
        </div>
      </Code>
      <div className="flex justify-center">
        <motion.button whileTap={{ scale: 0.95 }} className="btn-primary" onClick={leave} disabled={gone || api.performing} style={{ background: "var(--part-algo)" }}>
          {gone ? "Valise prête ! 🌍" : "✈️ Partir en voyage"}
        </motion.button>
      </div>
    </Panel>
  );
}

// ---- 4. Partie 1 : la boucle, écrite par l'élève -----------------------------------------------

const LOOP_START = "POUR i DE 1 A 3\n    sauter()\nFINPOUR";
const LOOP_SCENARIOS = [
  { label: "🦘 5 sauts", code: "POUR i DE 1 A 5\n    sauter()\nFINPOUR" },
  { label: "🔢 Compter", code: "POUR i DE 1 A 4\n    AFFICHER(i)\n    applaudir()\nFINPOUR" },
  { label: "💃 Petite danse", code: "POUR i DE 1 A 2\n    danser()\n    tourner()\nFINPOUR\nsaluer()" },
  { label: "😈 Piège : 100 sauts", code: "POUR i DE 1 A 100\n    sauter()\nFINPOUR" },
  { label: "🐞 Trouve l'erreur", code: "POUR i DE 1 A 3\n    sauter\nFINPOUR" },
];

export function LoopWidget({ api }: { api: StoryApi }) {
  const [code, setCode] = useState(LOOP_START);
  const [oops, setOops] = useState<Oops | null>(null);
  const [i, setI] = useState<number | null>(null);
  const [runs, setRuns] = useState(0);
  const alive = useAlive();

  async function run() {
    const r = runLoop(code);
    if (!r.ok) {
      sfx.oops();
      setOops(r.oops);
      api.say([{ text: r.oops.text, mood: r.oops.mood }]);
      return;
    }
    setOops(null);
    api.setMood("happy");
    await api.perform(r.steps, { onStep: (k) => setI(k < 0 ? null : (r.steps[k].i ?? null)) });
    if (!alive.current) return;
    setRuns((n) => n + 1);
    const n = r.steps.length;
    const loops = /POUR/i.test(code);
    api.say(
      !loops
        ? [{ text: "Ça marche ! Mais sans boucle, chaque action s'écrit à la main. Avec POUR, on répète sans recopier.", mood: "wink" }]
        : n >= 8
          ? [{ text: `${n} actions… pfiou ! 🥵 Et pourtant ton code tient en quelques lignes.`, mood: "crossed" }, { text: "Une boucle ne se fatigue jamais. Moi, un peu !", mood: "wink" }]
          : runs === 0
            ? [{ text: `${n} actions, et une seule boucle. Les boucles, c'est magique ! 🔁`, mood: "clap" }, { text: "Change le code ou essaie un scénario ci-dessous !", mood: "happy" }]
            : [{ text: "Bien joué ! Encore une ? 🔁", mood: "clap" }],
    );
  }

  return (
    <Panel className="space-y-3">
      <StoryEditor
        title="sauts.algo"
        label="Ta boucle en pseudocode"
        value={code}
        onChange={(v) => {
          setCode(v);
          setOops(null);
        }}
        errorLine={oops?.line}
        disabled={api.performing}
      />
      <p className="text-[12.5px] text-center leading-relaxed" style={{ color: "var(--ink-soft)" }}>
        Kya sait : <code>sauter()</code> <code>saluer()</code> <code>applaudir()</code> <code>danser()</code> <code>tourner()</code> <code>AFFICHER(i)</code>
      </p>
      <Scenarios items={LOOP_SCENARIOS} disabled={api.performing} onPick={(c) => { setCode(c); setOops(null); }} />
      <div className="flex items-center justify-between gap-3">
        <div className="font-mono text-[15px]" aria-live="polite">
          i ={" "}
          <AnimatePresence mode="popLayout">
            <motion.span key={i ?? "none"} initial={{ y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 14, opacity: 0 }} className="inline-block font-bold text-[22px]" style={{ color: "var(--part-algo)" }}>
              {i ?? "–"}
            </motion.span>
          </AnimatePresence>
        </div>
        <button className="btn-primary" onClick={() => void run()} disabled={api.performing}>
          {api.performing ? "Kya exécute…" : "▶ Exécuter"}
        </button>
      </div>
    </Panel>
  );
}

// ---- 5. Partie 2 : du pseudocode à Python -------------------------------------------------------

const TRANSLATION: [ReactNode, ReactNode | null][] = [
  [<>nom = {str('"Kya"')}</>, <>nom = {str('"Kya"')}</>],
  [<>{kw("SI")} budget {"<="} {num(150000)} {kw("ALORS")}</>, <>{kw("if")} budget {"<="} {num(150000)}:</>],
  [<>&nbsp;&nbsp;&nbsp;&nbsp;{fn("AFFICHER")}({str('"budget ok"')})</>, <>&nbsp;&nbsp;&nbsp;&nbsp;{fn("print")}({str('"budget ok"')})</>],
  [<>{kw("FINSI")}</>, null],
  [<>{kw("POUR")} i {kw("DE")} {num(1)} {kw("A")} {num(5)} {kw("FAIRE")}</>, <>{kw("for")} i {kw("in")} {fn("range")}({num(1)}, {num(6)}):</>],
  [<>&nbsp;&nbsp;&nbsp;&nbsp;{fn("sauter")}()</>, <>&nbsp;&nbsp;&nbsp;&nbsp;{fn("sauter")}()</>],
  [<>{kw("FINPOUR")}</>, null],
];

export function PythonWidget({ api }: { api: StoryApi }) {
  const [python, setPython] = useState(false);
  const [flips, setFlips] = useState(0);

  function toggle() {
    const next = !python;
    setPython(next);
    setFlips((f) => f + 1);
    if (next && flips === 0) {
      api.say([
        { text: "Même logique, autre syntaxe : AFFICHER devient print, SI devient if…", mood: "coding" },
        { text: "Et plus besoin de FINSI : en Python, c'est le décalage des lignes qui compte !", mood: "idea" },
      ]);
    } else if (next) {
      api.setMood("coding");
    } else {
      api.setMood("happy");
    }
  }

  return (
    <Panel className="space-y-4">
      <Code title={python ? "carnet.py" : "carnet.algo"}>
        {TRANSLATION.map(([algo, py], i) => {
          const shown = python ? py : algo;
          return (
            <AnimatePresence key={i} mode="wait" initial={false}>
              {shown !== null && (
                <motion.div
                  key={`${i}-${python}`}
                  initial={{ opacity: 0, rotateX: -80, height: 0 }}
                  animate={{ opacity: 1, rotateX: 0, height: "auto" }}
                  exit={{ opacity: 0, rotateX: 80, height: 0, transition: { duration: 0.12 } }}
                  transition={{ duration: 0.26, delay: i * 0.06 }}
                  style={{ transformOrigin: "50% 50%", whiteSpace: "pre" }}
                >
                  {shown}
                </motion.div>
              )}
            </AnimatePresence>
          );
        })}
      </Code>
      <div className="flex justify-center">
        <motion.button whileTap={{ scale: 0.95 }} className="btn-primary" onClick={toggle} style={{ background: "var(--part-python)" }}>
          {python ? "↩ Revenir au pseudocode" : "Traduire en Python 🐍"}
        </motion.button>
      </div>
      {flips > 0 && <WeatherLab api={api} />}
    </Panel>
  );
}

// Arrived in Python: what's the weather? The reader writes the value, Python picks the branch.
const WEATHER_OUT: Record<Weather, { text: string; icon: string; mood: "celebrate" | "think" | "clap" | "curious" }> = {
  soleil: { text: "Lunettes de soleil, et à la plage de la Côte Sauvage ! 😎", icon: "☀️", mood: "celebrate" },
  pluie: { text: "Vite, un parapluie ! On visite le musée Mâ-Loango, à Diosso. ☂️", icon: "🌧️", mood: "think" },
  orage: { text: "Un gros orage tropical ! On reste à l'abri et on écoute la pluie tomber. ⛈️", icon: "⛈️", mood: "clap" },
  autre: { text: "Je ne connais pas cette météo… je reste à l'hôtel.", icon: "🤔", mood: "curious" },
};

function WeatherLab({ api }: { api: StoryApi }) {
  const [line, setLine] = useState('meteo = "pluie"');
  const [res, setRes] = useState<ReturnType<typeof runWeather> | null>(null);
  const [tries, setTries] = useState(0);
  const branch = res?.ok ? res.branch : null;

  function run() {
    const r = runWeather(line);
    setRes(r);
    setTries((n) => n + 1);
    if (!r.ok) {
      sfx.oops();
      api.say([{ text: r.oops.text, mood: r.oops.mood }]);
      return;
    }
    if (r.branch === "autre") sfx.say();
    else sfx.success();
    const out = WEATHER_OUT[r.branch];
    if (r.branch === "soleil" || r.branch === "orage") void api.hop();
    const caseHint =
      r.branch === "autre" && ["soleil", "pluie", "orage"].includes(r.value.toLowerCase())
        ? [{ text: `Attention : "${r.value}" avec une majuscule n'est pas pareil que "${r.value.toLowerCase()}" pour Python !`, mood: "idea" as const }]
        : [];
    api.say([{ text: out.text, mood: out.mood }, ...caseHint, ...(tries === 0 ? [{ text: "Essaie une autre météo : soleil, orage… ou même autre chose !", mood: "wink" as const }] : [])]);
  }

  const hl = (b: Weather) => ({ background: branch === b ? "rgba(159,217,168,0.18)" : undefined, borderRadius: 4 });
  return (
    <div className="space-y-2.5 pt-1">
      <div className="text-[13.5px] font-semibold text-center">À toi d&apos;écrire : quel temps fait-il à l&apos;arrivée ?</div>
      <Code title="meteo.py">
        <input
          aria-label="Première ligne du programme : la valeur de meteo"
          value={line}
          onChange={(e) => setLine(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && run()}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          className="w-full bg-transparent outline-none font-mono rounded px-1 -mx-1"
          style={{ color: "var(--editor-ink)", caretColor: "var(--editor-str)", border: "1px dashed rgba(255,255,255,0.25)" }}
        />
        <div style={hl("soleil")}>{kw("if")} meteo == {str('"soleil"')}:</div>
        <div style={hl("soleil")}>&nbsp;&nbsp;&nbsp;&nbsp;{fn("print")}({str('"Lunettes de soleil !"')})</div>
        <div style={hl("pluie")}>{kw("elif")} meteo == {str('"pluie"')}:</div>
        <div style={hl("pluie")}>&nbsp;&nbsp;&nbsp;&nbsp;{fn("print")}({str('"Vite, un parapluie !"')})</div>
        <div style={hl("orage")}>{kw("elif")} meteo == {str('"orage"')}:</div>
        <div style={hl("orage")}>&nbsp;&nbsp;&nbsp;&nbsp;{fn("print")}({str('"Tous à l\'abri !"')})</div>
        <div style={hl("autre")}>{kw("else")}:</div>
        <div style={hl("autre")}>&nbsp;&nbsp;&nbsp;&nbsp;{fn("print")}({str('"Je reste à l\'hôtel"')})</div>
      </Code>
      <div className="flex items-center justify-between gap-3">
        {/* a little sky that matches the branch Python took */}
        <div className="relative h-14 flex-1 rounded-xl overflow-hidden" style={{ background: branch === "soleil" ? "linear-gradient(#9ED8FF,#E6F6FF)" : branch === "pluie" ? "linear-gradient(#8FA3B5,#C9D4DE)" : branch === "orage" ? "linear-gradient(#5D6B82,#A7B3C4)" : "var(--bg)" }} aria-live="polite">
          <AnimatePresence mode="wait">
            {res && (
              <motion.div key={`${tries}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-0 flex items-center gap-2 px-3 text-[13px] font-semibold" style={{ color: res.ok ? "#14324A" : "var(--error)" }}>
                <motion.span className="text-[26px]" animate={api.ctx.reduced ? {} : branch === "soleil" ? { rotate: 360 } : branch ? { y: [0, 3, 0] } : {}} transition={{ duration: branch === "soleil" ? 6 : 1, repeat: Infinity, ease: "linear" }}>
                  {res.ok ? WEATHER_OUT[res.branch].icon : "⚠️"}
                </motion.span>
                {res.ok ? `>>> ${WEATHER_OUT[res.branch].text.replace(/ [^ ]*$/, "")}` : "Erreur dans le code"}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button className="btn-primary" onClick={run} style={{ background: "var(--part-python)" }}>▶ Exécuter</button>
      </div>
    </div>
  );
}

// ---- 6. Partie 3 : les classes — chaque robot a sa classe, donc ses propres méthodes -------------

// The lesson that comes first: what a class is, line by line, then how to make objects from it.
const LESSON_CODE: ReactNode[] = [
  <>{kw("class")} {fn("Sauteur")}:</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;{kw("def")} {fn("__init__")}(self, nom):</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;self.nom = nom</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;{kw("def")} {fn("saluer")}(self):</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{fn("print")}({str('"Bonjour !"')})</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;{kw("def")} {fn("sauter")}(self):</>,
  <>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;{fn("print")}({str('"Hop !"')})</>,
  <>&nbsp;</>,
  <>bip = {fn("Sauteur")}({str('"Bip"')})</>,
  <>zip = {fn("Sauteur")}({str('"Zip"')})</>,
  <>bip.{fn("sauter")}()</>,
];

const LESSON: { title: string; lines: number[]; text: string; mood: "idea" | "think" | "happy" | "curious" | "clap" | "celebrate" }[] = [
  {
    title: "À quoi sert une classe ?",
    lines: [1, 2, 3, 4, 5, 6, 7],
    text: "Une classe, c'est un moule : le plan de fabrication d'un robot. Elle décrit ce qu'il aura et ce qu'il saura faire. On l'écrit une fois, et on fabrique autant de robots qu'on veut !",
    mood: "idea",
  },
  { title: "Ligne 1 : class Sauteur:", lines: [1], text: "class crée un nouveau moule, appelé Sauteur. Son nom commence par une majuscule : c'est la coutume pour les classes.", mood: "think" },
  {
    title: "Ligne 2 : def __init__(self, nom):",
    lines: [2],
    text: "__init__ est une méthode spéciale : Python la lance tout seul à la naissance de chaque robot. Elle reçoit le nom qu'on veut lui donner.",
    mood: "curious",
  },
  {
    title: "Ligne 3 : self.nom = nom",
    lines: [3],
    text: "self, c'est le robot lui-même. self.nom = nom range le nom DANS le robot : c'est un attribut. Chaque robot gardera le sien.",
    mood: "idea",
  },
  {
    title: "Lignes 4 et 5 : la méthode saluer()",
    lines: [4, 5],
    text: "Une méthode, c'est une fonction rangée dans la classe : quelque chose que TOUS les Sauteurs savent faire. Ici : dire bonjour.",
    mood: "happy",
  },
  {
    title: "Lignes 6 et 7 : la méthode sauter()",
    lines: [6, 7],
    text: "Une deuxième méthode : sauter(). Les Danseuses et les Musiciens n'auront pas les mêmes : chaque classe a ses propres talents !",
    mood: "happy",
  },
  {
    title: "Ligne 9 : créer un objet",
    lines: [9],
    text: "Maintenant, on fabrique ! On appelle la classe comme une fonction : Python crée un objet, lance __init__, et self.nom vaut \"Bip\". Bip est né !",
    mood: "celebrate",
  },
  {
    title: "Ligne 10 : un moule, plusieurs objets",
    lines: [10],
    text: "Le même moule peut resservir : zip est un deuxième Sauteur, avec SON propre nom. Deux objets, une seule classe !",
    mood: "clap",
  },
  {
    title: "Ligne 11 : donner un ordre",
    lines: [11],
    text: "Pour qu'un objet agisse, on appelle sa méthode avec un point : bip.sauter() veut dire « Bip, saute ! ». Et seul Bip saute, pas Zip.",
    mood: "idea",
  },
];

function ClassLesson({ api, step, go, done }: { api: StoryApi; step: number; go: (k: number) => void; done: () => void }) {
  const st = LESSON[step];
  const reduced = api.ctx.reduced;
  const lit = (n: number) => !st || st.lines.includes(n);
  const demoBot = (name: string, k: number) => (
    <motion.div key={name} initial={{ scale: 0, x: -40, opacity: 0 }} animate={{ scale: 1, x: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 16, delay: k * 0.1 }} className="flex flex-col items-center">
      <motion.div
        animate={step === 8 && name === "Bip" && !reduced ? { y: [0, -22, 0, -22, 0] } : { y: 0 }}
        transition={{ duration: 1.2, ease: "easeInOut", repeat: step === 8 ? Infinity : 0, repeatDelay: 0.8 }}
      >
        <MiniBot hue={140} size={44} mode={step >= 6 && name === "Bip" && step === 6 ? "wave" : "idle"} reduced={reduced} />
      </motion.div>
      <code className="text-[11.5px] font-bold">{name.toLowerCase()}</code>
      <code className="text-[10.5px] rounded px-1" style={{ background: "var(--part-avance-soft)", color: "var(--part-avance)" }}>
        nom = &quot;{name}&quot;
      </code>
    </motion.div>
  );
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold" style={{ color: "var(--part-avance)" }}>
          📘 {st ? st.title : "Leçon : les classes"}
        </h3>
        {st && (
          <span className="text-[12px] font-semibold shrink-0" style={{ color: "var(--ink-soft)" }}>
            Étape {step + 1} / {LESSON.length}
          </span>
        )}
      </div>
      <Code title="sauteur.py">
        {LESSON_CODE.map((line, k) => (
          <motion.div
            key={k}
            animate={{ opacity: lit(k + 1) ? 1 : 0.32 }}
            transition={{ duration: 0.3 }}
            className="flex rounded"
            style={{ background: st && lit(k + 1) && st.lines.length < 7 ? "rgba(159,217,168,0.16)" : undefined }}
          >
            <span className="w-6 shrink-0 select-none text-right pr-2" style={{ color: "var(--editor-ink-soft)", opacity: 0.6 }}>
              {k + 1}
            </span>
            <span style={{ whiteSpace: "pre" }}>{line}</span>
          </motion.div>
        ))}
      </Code>
      {/* the mould and what comes out of it */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.2fr)] items-center gap-2 rounded-xl p-3" style={{ background: "var(--part-avance-soft)" }}>
        <motion.div
          animate={step === 1 ? { scale: [1, 1.05, 1] } : { scale: 1 }}
          transition={{ duration: 0.6 }}
          className="rounded-xl border-2 border-dashed px-2.5 py-2 text-center"
          style={{ borderColor: "var(--part-avance)", background: "var(--paper)" }}
        >
          <div className="font-mono text-[12.5px] font-bold">🧩 class Sauteur</div>
          <div className="text-[11px] mt-1" style={{ color: "var(--ink-soft)" }}>attribut</div>
          <code className="text-[11px] rounded px-1" style={{ opacity: step >= 3 ? 1 : 0.25, background: step === 3 ? "var(--part-avance-soft)" : undefined }}>
            nom
          </code>
          <div className="text-[11px] mt-1" style={{ color: "var(--ink-soft)" }}>méthodes</div>
          <div className="flex flex-wrap justify-center gap-1">
            {["saluer()", "sauter()"].map((m, i) => (
              <code key={m} className="text-[11px] rounded px-1" style={{ opacity: step >= 4 + i ? 1 : 0.25, background: step === 4 + i ? "var(--part-avance-soft)" : undefined }}>
                {m}
              </code>
            ))}
          </div>
        </motion.div>
        <motion.span className="text-[22px]" animate={step >= 6 && !reduced ? { x: [0, 6, 0] } : {}} transition={{ duration: 0.8, repeat: Infinity }} aria-hidden="true">
          ➜
        </motion.span>
        <div className="flex justify-center gap-3 min-h-[96px] items-end" aria-live="polite">
          {step < 6 && <span className="self-center text-[12.5px] text-center" style={{ color: "var(--ink-soft)" }}>Les objets sortiront du moule ici.</span>}
          {step >= 6 && demoBot("Bip", 0)}
          {step >= 7 && demoBot("Zip", 1)}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button className="btn-ghost" onClick={() => go(step - 1)} disabled={step <= 0} aria-label="Étape précédente">
          ←
        </button>
        {step < 0 ? (
          <motion.button whileTap={{ scale: 0.95 }} className="btn-primary" style={{ background: "var(--part-avance)" }} onClick={() => go(0)}>
            📘 Commencer la leçon
          </motion.button>
        ) : step < LESSON.length - 1 ? (
          <motion.button whileTap={{ scale: 0.95 }} className="btn-primary" style={{ background: "var(--part-avance)" }} onClick={() => go(step + 1)}>
            Ligne suivante →
          </motion.button>
        ) : (
          <motion.button whileTap={{ scale: 0.95 }} className="btn-primary" style={{ background: "var(--part-avance)" }} onClick={done}>
            🤖 Créer mon équipe →
          </motion.button>
        )}
      </div>
    </div>
  );
}


export function ClassWidget({ api }: { api: StoryApi }) {
  // -1: lesson not started; LESSON.length: lesson over, the robots come next
  const [lesson, setLesson] = useState(-1);
  const [count, setCount] = useState(0);
  const [tab, setTab] = useState(CREW_CHALLENGES[0].id);
  const [solved, setSolved] = useState<string[]>([]);
  const alive = useAlive();
  const next = ROBOTS[count];
  const newcomers = api.crew.filter((f) => f.state === "new");
  const busy = api.dancing || api.performing;
  const ready = count === ROBOTS.length;

  async function create() {
    if (!next || busy) return;
    const n = count + 1;
    setCount(n);
    api.addFriend({ name: next.name, hue: next.hue });
    if (n === 1)
      api.say([
        { text: "Une classe, c'est un moule. Bip sort du moule Sauteur : il sait sauter… et il vient me rejoindre !", mood: "idea" },
        { text: "Crée les autres robots !", mood: "happy" },
      ]);
    else if (n === 2) api.say([{ text: "Nova sort d'un autre moule : la classe Danseuse. Elle n'a pas les mêmes méthodes que Bip !", mood: "curious" }]);
    else {
      await wait(2400);
      if (alive.current) await api.together();
      if (alive.current)
        api.say([
          { text: "Chaque robot a sa classe, donc ses propres méthodes. Lis bien leur fiche !", mood: "idea" },
          { text: "Certains défis sont pour un seul robot, d'autres pour toute l'équipe en même temps. À toi de les diriger !", mood: "happy" },
        ]);
    }
  }

  function open(id: string) {
    if (busy || id === tab) return;
    sfx.tap();
    setTab(id);
    const ch = CREW_CHALLENGES.find((c) => c.id === id);
    if (ch) api.say(ch.intro);
  }

  function lessonStep(k: number) {
    if (k < 0) return;
    setLesson(k);
    sfx.step();
    if (k === 6 || k === 7) sfx.pop();
    if (k === 8) sfx.jump();
    api.say([{ text: LESSON[k].text, mood: LESSON[k].mood }]);
  }

  if (lesson < LESSON.length)
    return (
      <Panel>
        <ClassLesson
          api={api}
          step={lesson}
          go={lessonStep}
          done={() => {
            sfx.success();
            setLesson(LESSON.length);
            api.say([
              { text: "Tu sais tout ! À toi de jouer : trois classes, trois moules, Sauteur, Danseuse et Musicien.", mood: "celebrate" },
              { text: "Crée l'équipe, un robot de chaque classe !", mood: "happy" },
            ]);
          }}
        />
      </Panel>
    );

  return (
    <Panel className="space-y-3">
      <Code title="robots.py">
        {count === 0 && <div style={{ color: "var(--editor-ink-soft)" }}># Trois classes, trois moules : crée les robots !</div>}
        {ROBOTS.slice(0, count).map((r) => (
          <motion.div key={r.v} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}>
            {r.v} = {fn(r.cls)}({str(`"${r.name}"`)})
          </motion.div>
        ))}
        {ready && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            equipe = [bip, nova, pixel]
          </motion.div>
        )}
      </Code>

      {!ready || newcomers.length ? (
        <>
          {/* the « factory »: a new robot pops out here, waves, then walks over to Kya's podium */}
          <div className="relative min-h-[88px] rounded-xl flex items-end justify-center gap-3 pb-1" style={{ background: "var(--part-avance-soft)" }} aria-live="polite">
            {newcomers.length === 0 && (
              <span className="absolute inset-0 flex items-center justify-center text-[13px] px-4 text-center" style={{ color: "var(--ink-soft)" }}>
                Les robots sortiront ici.
              </span>
            )}
            {newcomers.map((f) => (
              <motion.div
                key={f.name}
                layoutId={`bot-${f.name}`}
                initial={{ scale: 0, y: 30 }}
                animate={{ scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 380, damping: 15, layout: { duration: api.ctx.reduced ? 0 : 1.15, ease: "easeInOut" } }}
                className="flex flex-col items-center"
              >
                <MiniBot hue={f.hue} size={48} mode="wave" reduced={api.ctx.reduced} />
                <span className="text-[11.5px] font-bold">{f.name}</span>
              </motion.div>
            ))}
          </div>
          {next && (
            <div className="flex justify-center">
              <motion.button whileTap={{ scale: 0.95 }} className="btn-primary font-mono" onClick={() => void create()} disabled={busy} style={{ background: "var(--part-avance)" }}>
                {next.v} = {next.cls}(&quot;{next.name}&quot;) ➕
              </motion.button>
            </div>
          )}
        </>
      ) : (
        <>
          {/* each robot's card: its class and its methods (its specialities highlighted) */}
          <div className="grid grid-cols-3 gap-2">
            {ROBOTS.map((r) => (
              <div key={r.v} className="rounded-xl px-1.5 py-2 text-center" style={{ background: "var(--bg)", border: "1px solid var(--line)" }}>
                <div className="flex justify-center">
                  <MiniBot hue={r.hue} size={30} reduced={api.ctx.reduced} />
                </div>
                <div className="font-mono text-[12.5px] font-bold">{r.v}</div>
                <div className="text-[11px]" style={{ color: "var(--ink-soft)" }}>
                  classe {r.cls}
                </div>
                <div className="mt-1 flex flex-wrap justify-center gap-0.5">
                  {methodsOf(r).map((m) => {
                    const own = r.moves.some((x) => m.startsWith(x));
                    return (
                      <code key={m} className="text-[10.5px] rounded px-1" style={own ? { background: "var(--part-avance-soft)", color: "var(--part-avance)", fontWeight: 700 } : { color: "var(--ink-soft)" }}>
                        {m}
                      </code>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div role="tablist" aria-label="Défis des robots" className="flex flex-wrap gap-1.5 justify-center">
            {CREW_CHALLENGES.map((c) => {
              const on = c.id === tab;
              return (
                <motion.button
                  key={c.id}
                  role="tab"
                  aria-selected={on}
                  whileTap={{ scale: 0.94 }}
                  disabled={busy && !on}
                  onClick={() => open(c.id)}
                  className="text-[12.5px] font-semibold rounded-full border px-2.5 py-1 disabled:opacity-50"
                  style={on ? { background: "var(--part-avance)", borderColor: "var(--part-avance)", color: "#fff" } : { borderColor: "var(--line-strong)", background: "var(--paper)", color: "var(--ink)" }}
                >
                  {c.emoji} {c.title}
                  <span className="ml-1 text-[10.5px] opacity-75">{c.scope === "un" ? "· 1 robot" : "· tous"}</span>
                  {solved.includes(c.id) && " ✓"}
                </motion.button>
              );
            })}
          </div>
          {CREW_CHALLENGES.map((c) => (
            <div key={c.id} hidden={tab !== c.id}>
              <ChallengeCard ch={c} api={api} color="var(--part-avance)" onSolved={() => setSolved((s) => (s.includes(c.id) ? s : [...s, c.id]))} />
            </div>
          ))}
          <div className="flex justify-center">
            <motion.button whileTap={{ scale: 0.95 }} className="btn-ghost" disabled={busy} onClick={() => void api.together()}>
              {api.dancing ? "🎶 Ça danse…" : "🎶 Tous ensemble avec Kya !"}
            </motion.button>
          </div>
        </>
      )}
    </Panel>
  );
}

// ---- 7. Partie 4 : apprendre avec des exemples (un vrai neurone) ---------------------------------

type Guess = { food: Food; guess: boolean };

export function NeuronWidget({ api }: { api: StoryApi }) {
  const [examples, setExamples] = useState<(Example & { food: Food })[]>([]);
  const [pulse, setPulse] = useState(0);
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const [phase, setPhase] = useState<"train" | "test" | "done">("train");
  const alive = useAlive();
  // How many foods are labelled, updated at once: a click on the card that is still fading out
  // must not label the same food twice.
  const labelled = useRef(0);
  const neuron = examples.length ? learn(examples) : UNTRAINED;
  const current = TRAINING_FOODS[examples.length];

  function label(sweet: boolean, index: number) {
    if (!current || index !== labelled.current) return;
    labelled.current = index + 1;
    sfx.ding();
    const next = [...examples, { sugar: current.sugar, sweet, food: current }];
    setExamples(next);
    setPulse((p) => p + 1);
    const word = sweet ? "sucré" : "pas sucré";
    if (next.length < TRAINING_FOODS.length) {
      api.say([{ text: next.length === 1 ? `Je retiens : ${current.name}, c'est ${word}. 🧠` : `Noté : ${current.name}, ${word}.`, mood: "think" }]);
    } else {
      api.say([{ text: "Merci ! Mon neurone a placé sa frontière. À mon tour de deviner…", mood: "idea" }]);
      setPhase("test");
    }
  }

  async function guessAll() {
    setPhase("done");
    const trained = learn(examples);
    api.setMood("think");
    const out: Guess[] = [];
    for (const food of TEST_FOODS) {
      await wait(api.ctx.reduced ? 250 : 900);
      if (!alive.current) return;
      out.push({ food, guess: predict(trained, food.sugar) });
      if (out[out.length - 1].guess === food.sweet) sfx.ding();
      else sfx.oops();
      setGuesses([...out]);
      setPulse((p) => p + 1);
    }
    await wait(500);
    if (!alive.current) return;
    const score = out.filter((g) => g.guess === g.food.sweet).length;
    if (score === TEST_FOODS.length) {
      api.confetti();
      void api.hop();
      api.say([
        { text: `${score} sur ${score} ! J'ai appris toute seule… enfin, grâce à tes exemples. 🤖`, mood: "victory" },
        { text: "C'est ça, l'apprentissage supervisé : on apprend à partir d'exemples, pas de règles.", mood: "happy" },
      ]);
    } else {
      api.say([
        { text: `${score} sur ${TEST_FOODS.length}… tes exemples m'ont un peu embrouillée ! 😵‍💫`, mood: "curious" },
        { text: "Une intelligence artificielle apprend ce qu'on lui montre, même les erreurs. Tu veux réessayer ?", mood: "wink" },
      ]);
    }
  }

  function reset() {
    labelled.current = 0;
    setExamples([]);
    setGuesses([]);
    setPhase("train");
    api.say([{ text: "On recommence ! Montre-moi bien, cette fois. 😉", mood: "happy" }]);
  }

  const pct = (x: number) => `${Math.min(100, Math.max(0, x * 100))}%`;
  const boundary = Math.min(1, Math.max(0, neuron.threshold));

  return (
    <Panel className="space-y-4">
      {/* the neuron: sugar → Σ → sweet? */}
      <svg viewBox="0 0 320 70" className="w-full h-auto" aria-hidden="true">
        <line x1="50" y1="35" x2="160" y2="35" stroke="var(--line-strong)" strokeWidth="3" />
        <line x1="160" y1="35" x2="270" y2="35" stroke="var(--line-strong)" strokeWidth="3" />
        <circle cx="40" cy="35" r="20" fill="var(--part-ia-soft)" stroke="var(--part-ia)" strokeWidth="2" />
        <text x="40" y="40" textAnchor="middle" fontSize="16">🍬</text>
        <motion.circle
          cx="160" cy="35" r="24" fill="var(--paper)" stroke="var(--part-ia)" strokeWidth="3"
          key={`n${pulse}`}
          initial={{ scale: 1 }}
          animate={api.ctx.reduced ? {} : { scale: [1, 1.18, 1] }}
          transition={{ duration: 0.5, delay: 0.35 }}
          style={{ transformOrigin: "160px 35px" }}
        />
        <text x="160" y="41" textAnchor="middle" fontSize="17" fontWeight="700" fill="var(--part-ia)">Σ</text>
        <circle cx="280" cy="35" r="20" fill="var(--part-ia-soft)" stroke="var(--part-ia)" strokeWidth="2" />
        <text x="280" y="41" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--part-ia)">?</text>
        {pulse > 0 && !api.ctx.reduced && (
          <motion.circle key={`p${pulse}`} r="6" cy="35" fill="var(--part-ia)" initial={{ cx: 40, opacity: 1 }} animate={{ cx: [40, 160, 280], opacity: [1, 1, 0] }} transition={{ duration: 0.9, ease: "easeInOut" }} />
        )}
        <text x="40" y="68" textAnchor="middle" fontSize="10" fill="var(--ink-faint)">sucre</text>
        <text x="160" y="68" textAnchor="middle" fontSize="10" fill="var(--ink-faint)">neurone</text>
        <text x="280" y="68" textAnchor="middle" fontSize="10" fill="var(--ink-faint)">sucré ?</text>
      </svg>

      {/* what the neuron knows: the sugar scale, the examples and her boundary */}
      <div>
        <div className="relative h-14">
          {examples.map((e) => (
            <motion.span
              key={e.food.emoji}
              initial={{ y: -30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="absolute bottom-1 -translate-x-1/2 text-[22px] leading-none"
              style={{ left: pct(e.sugar) }}
              title={`${e.food.name} : ${e.sweet ? "sucré" : "pas sucré"}`}
            >
              {e.food.emoji}
              <span className="block mx-auto mt-0.5 w-2 h-2 rounded-full" style={{ background: e.sweet ? "var(--accent)" : "var(--success)" }} />
            </motion.span>
          ))}
          {guesses.map((g) => (
            <motion.span key={g.food.emoji} initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute top-0 -translate-x-1/2 text-[18px] leading-none opacity-80" style={{ left: pct(g.food.sugar) }}>
              {g.food.emoji}
            </motion.span>
          ))}
        </div>
        <div className="relative h-4 rounded-full overflow-hidden" style={{ background: "var(--success-soft)" }}>
          <motion.div
            className="absolute top-0 bottom-0"
            animate={neuron.weight === 1 ? { left: pct(boundary), right: "0%" } : { left: "0%", right: pct(1 - boundary) }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            style={{ background: "var(--accent-soft)" }}
          />
          <motion.div
            className="absolute top-0 bottom-0 w-[3px] -translate-x-1/2"
            animate={{ left: pct(boundary) }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            style={{ background: "var(--part-ia)" }}
          />
        </div>
        <div className="flex justify-between text-[11.5px] mt-1" style={{ color: "var(--ink-faint)" }}>
          <span>peu de sucre</span>
          <span style={{ color: "var(--part-ia)" }} className="font-semibold">— frontière du neurone —</span>
          <span>beaucoup de sucre</span>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {phase === "train" && current && (
          <motion.div key={current.emoji} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.18 }} className="flex items-center gap-4 justify-center flex-wrap">
            <div className="flex items-center gap-3">
              <motion.span initial={{ rotate: -20, scale: 0.5 }} animate={{ rotate: 0, scale: 1 }} className="text-[44px] leading-none">{current.emoji}</motion.span>
              <div className="text-left">
                <div className="font-semibold capitalize">{current.name.replace(/^(le |la |l')/, "")}</div>
                <div className="text-[12px]" style={{ color: "var(--ink-faint)" }}>Exemple {examples.length + 1} / {TRAINING_FOODS.length}</div>
              </div>
            </div>
            <div className="flex gap-2">
              <button className="btn-primary btn-sm" onClick={() => label(true, examples.length)}>Sucré 🍬</button>
              <button className="btn-ghost btn-sm" onClick={() => label(false, examples.length)}>Pas sucré 🥗</button>
            </div>
          </motion.div>
        )}
        {phase === "test" && (
          <motion.div key="test" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex justify-center">
            <button className="btn-primary" onClick={guessAll} style={{ background: "var(--part-ia)" }}>À toi, Kya ! Devine ✨</button>
          </motion.div>
        )}
        {phase === "done" && (
          <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2">
            <div className="flex justify-center gap-3 flex-wrap">
              {guesses.map((g) => {
                const right = g.guess === g.food.sweet;
                return (
                  <motion.div key={g.food.emoji} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-xl border px-3 py-2 text-center min-w-[92px]" style={{ borderColor: right ? "var(--success)" : "var(--error)" }}>
                    <div className="text-[26px] leading-none">{g.food.emoji}</div>
                    <div className="text-[12.5px] mt-1 font-semibold">{g.guess ? "sucré" : "pas sucré"}</div>
                    <div className="text-[12px]">{right ? "✅" : "❌"}</div>
                  </motion.div>
                );
              })}
            </div>
            {guesses.length === TEST_FOODS.length && (
              <div className="flex justify-center"><button className="btn-ghost btn-sm" onClick={reset}>↺ Lui réapprendre</button></div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}

// ---- 8. Le secret : Assistant("Kya"), puis ton IA -----------------------------------------------

// hue-rotate() offsets from Kya's blue (#014F86, hue ≈ 205°) to each colour
const AI_COLORS = [
  { label: "Bleu", hue: 0 },
  { label: "Violet", hue: 70 },
  { label: "Rose", hue: 125 },
  { label: "Vert", hue: 300 },
];

export function SecretWidget({ api }: { api: StoryApi }) {
  const [draft, setDraft] = useState(api.ctx.aiName);
  const [hue, setHue] = useState(api.ctx.aiHue);
  const [born, setBorn] = useState(false);
  const aiName = draft.trim().slice(0, 16) || "MonIA";

  return (
    <Panel className="space-y-4">
      <Code title="projet_final.py">
        <div>kya = {fn("Assistant")}({str('"Kya"')})</div>
        <div>kya.{fn("repondre")}({str('"Bonjour !"')})</div>
        <div style={{ color: "var(--editor-ink-soft)" }}>{">>>"} Bonjour ! Moi, c&apos;est Kya. 👋</div>
        <div className="mt-2" style={{ color: "var(--editor-com)" }}># et un jour… la tienne :</div>
        <div>
          mon_ia = {fn("Assistant")}(
          <motion.span key={aiName} initial={{ backgroundColor: "rgba(159,217,168,0.35)" }} animate={{ backgroundColor: "rgba(159,217,168,0)" }} transition={{ duration: 0.6 }}>
            {str(`"${aiName}"`)}
          </motion.span>
          )
        </div>
      </Code>

      <div className="flex items-center gap-4">
        <motion.div
          key={born ? "born" : "egg"}
          initial={born ? { scale: 0.3, rotate: -20 } : false}
          animate={born ? { scale: 1, rotate: 0, y: [0, -18, 0] } : { scale: 1 }}
          // a spring can't play 3 keyframes: the little hop (y) is a plain tween
          transition={{ type: "spring", stiffness: 300, damping: 12, y: { type: "tween", duration: 0.55, ease: "easeOut" } }}
          className="flex flex-col items-center shrink-0"
        >
          <MiniBot hue={hue} size={66} mode={born ? "dance" : "sleep"} dim={!born} reduced={api.ctx.reduced} />
          <span className="text-[12px] font-bold mt-0.5 max-w-[96px] truncate" style={{ color: "var(--accent)" }}>{aiName}</span>
        </motion.div>
        <div className="flex-1 min-w-0 space-y-2.5">
          <label className="block text-[14px] font-semibold" htmlFor="story-ai-name">Le nom de ton intelligence artificielle</label>
          <input
            id="story-ai-name"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setBorn(false);
            }}
            maxLength={16}
            autoComplete="off"
            placeholder="Ex. : Nova"
            className="w-full rounded-[9px] border px-3 py-2 text-[16px] outline-none"
            style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
          />
          <div className="flex gap-2" role="radiogroup" aria-label="Couleur de ton intelligence artificielle">
            {AI_COLORS.map((c) => (
              <button
                key={c.hue}
                role="radio"
                aria-checked={hue === c.hue}
                aria-label={c.label}
                onClick={() => setHue(c.hue)}
                className="w-7 h-7 rounded-full border-2"
                style={{ background: "var(--accent)", filter: `hue-rotate(${c.hue}deg)`, borderColor: hue === c.hue ? "var(--ink)" : "transparent" }}
              />
            ))}
          </div>
        </div>
      </div>
      <div className="flex justify-center">
        <motion.button
          whileTap={{ scale: 0.95 }}
          className="btn-primary"
          onClick={() => {
            setBorn(true);
            sfx.pop();
            sfx.success();
            api.setAi(aiName, hue);
            void api.hop();
            api.say([
              { text: `${aiName}… quel joli nom ! 💙`, mood: "clap" },
              { text: `Pour l'instant, ${aiName} n'est qu'une idée. À la fin du voyage, c'est toi qui lui donneras vie.`, mood: "happy" },
            ]);
          }}
        >
          {born ? "✨ Elle se réveille !" : "Lui donner vie ✨"}
        </motion.button>
      </div>
    </Panel>
  );
}

// ---- 9. Finale ---------------------------------------------------------------------------------

/** How the reader's AI grows after the course: from Kya's single neuron to a language model. */
const LEVELS = [
  { icon: "🧠", title: "Un neurone", text: "Ce que tu viens de faire : apprendre « sucré / pas sucré » avec des exemples.", done: true },
  { icon: "🕸️", title: "Un réseau de neurones", text: "Des milliers de neurones en couches : reconnaître une image, un son, une écriture." },
  { icon: "💬", title: "Un modèle de langage", text: "Elle lit tes phrases et te répond : en français, en anglais… et en Python." },
];

export function FinaleWidget({ api }: { api: StoryApi }) {
  const completed = useAppStore((s) => s.completed);
  const goTo = useAppStore((s) => s.goTo);
  const user = useAuthStore((s) => s.user);
  const authLoading = useAuthStore((s) => s.authLoading);
  const showSignIn = cloudEnabled && !authLoading && !user;
  const started = Object.keys(completed).length > 0;
  const reduced = api.ctx.reduced;
  const ai = api.ctx.aiName || "ton intelligence artificielle";
  const Ai = api.ctx.aiName || "Ton intelligence artificielle";
  // the levels light up one after the other, then the little chat plays
  const [level, setLevel] = useState(reduced ? LEVELS.length : 0);
  const [chat, setChat] = useState(reduced ? 3 : 0);
  const alive = useAlive();
  useEffect(() => {
    if (reduced) return;
    void (async () => {
      await wait(2200);
      for (let k = 1; k <= LEVELS.length && alive.current; k++) {
        setLevel(k);
        await wait(1100);
      }
      for (let k = 1; k <= 3 && alive.current; k++) {
        await wait(k === 1 ? 300 : 1200);
        if (alive.current) setChat(k);
      }
    })();
  }, [reduced, alive]);

  return (
    <Panel className="space-y-5 text-center">
      {/* the four parts of the journey, drawn as a path */}
      <div className="relative">
        <svg viewBox="0 0 320 40" className="absolute inset-x-0 top-1/2 -translate-y-1/2 w-full h-10" aria-hidden="true" preserveAspectRatio="none">
          <motion.path
            d="M 20 20 C 90 0, 110 40, 160 20 S 250 0, 300 20"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="3"
            strokeDasharray="6 6"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: reduced ? 0 : 1.6, ease: "easeInOut" }}
          />
        </svg>
        <div className="relative flex justify-between">
          {PHASE_ORDER.map((pid, i) => (
            <motion.div
              key={pid}
              initial={{ scale: 0, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ delay: reduced ? 0 : 0.3 + i * 0.35, type: "spring", stiffness: 400, damping: 14 }}
              className="flex flex-col items-center gap-1"
            >
              <span className="w-12 h-12 rounded-full flex items-center justify-center text-[22px] border-2" style={{ background: PART_META[pid].soft, borderColor: PART_META[pid].color }}>
                {PART_META[pid].icon}
              </span>
              <span className="text-[11.5px] font-bold leading-tight max-w-[76px]" style={{ color: PART_META[pid].color }}>{pid === "ia" ? "Intelligence artificielle" : CURRICULUM[pid].shortLabel}</span>
            </motion.div>
          ))}
        </div>
      </div>

      <div>
        <div className="font-display text-[22px] font-bold leading-tight">Mon histoire commence… avec toi.</div>
        <p className="text-[14.5px] mt-1.5" style={{ color: "var(--ink-soft)" }}>
          Au bout du chemin, tu construiras {ai}, une intelligence artificielle comme moi.
        </p>
      </div>

      {/* and then: the same AI, much smarter */}
      <div className="rounded-xl p-4 text-left space-y-3" style={{ background: "var(--part-ia-soft)" }}>
        <div className="flex items-center gap-3">
          <motion.div
            animate={{ scale: 0.85 + level * 0.1 }}
            transition={{ type: "spring", stiffness: 200, damping: 12 }}
            className="relative shrink-0"
          >
            {/* the more she knows, the brighter her glow */}
            <motion.div
              className="absolute inset-0 rounded-full"
              animate={{ opacity: level * 0.22, scale: 1 + level * 0.12 }}
              style={{ background: "radial-gradient(circle, #FFE9A8 0%, transparent 70%)", filter: "blur(4px)" }}
            />
            <MiniBot hue={api.ctx.aiHue} size={48} mode={level >= LEVELS.length ? "dance" : "idle"} reduced={reduced} />
          </motion.div>
          <div>
            <div className="text-[12px] font-bold uppercase tracking-wide" style={{ color: "var(--part-ia)" }}>Et après le parcours ?</div>
            <div className="font-display text-[17.5px] font-bold leading-snug">{Ai}, en beaucoup plus intelligente.</div>
          </div>
        </div>
        <ol className="space-y-2">
          {LEVELS.map((l, i) => {
            const lit = level > i;
            return (
              <motion.li
                key={l.title}
                animate={{ opacity: lit ? 1 : 0.35, x: lit ? 0 : -6 }}
                transition={{ duration: 0.4 }}
                className="flex gap-3 items-start rounded-lg px-3 py-2"
                style={{ background: "var(--paper)", border: `1.5px solid ${lit ? "var(--part-ia)" : "var(--line)"}` }}
              >
                <motion.span className="text-[20px] leading-none mt-0.5" animate={lit && !reduced ? { scale: [1, 1.35, 1] } : {}} transition={{ duration: 0.5 }}>
                  {l.icon}
                </motion.span>
                <span className="text-[13.5px] leading-snug">
                  <b>{l.title}</b>
                  {l.done && <span className="ml-1.5 text-[11px] font-bold rounded-full px-1.5 py-0.5" style={{ background: "var(--part-ia)", color: "#fff" }}>fait ✓</span>}
                  <br />
                  <span style={{ color: "var(--ink-soft)" }}>{l.text}</span>
                </span>
              </motion.li>
            );
          })}
        </ol>
        {/* a taste of the language model she can become */}
        <div className="space-y-1.5 text-[13.5px]" aria-live="polite">
          <AnimatePresence>
            {chat >= 1 && (
              <motion.div key="q" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="ml-auto max-w-[80%] w-fit rounded-2xl rounded-br-sm px-3 py-1.5" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
                {Ai}, écris-moi une boucle qui dit bonjour 3 fois !
              </motion.div>
            )}
            {chat === 2 && (
              <motion.div key="typing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="w-fit rounded-2xl rounded-bl-sm px-3 py-1.5" style={{ background: "var(--paper)" }}>
                <span className="inline-flex gap-1">
                  {[0, 1, 2].map((k) => (
                    <motion.span key={k} className="w-1.5 h-1.5 rounded-full" style={{ background: "var(--ink-soft)" }} animate={{ y: [0, -3, 0] }} transition={{ duration: 0.6, repeat: Infinity, delay: k * 0.15 }} />
                  ))}
                </span>
              </motion.div>
            )}
            {chat >= 3 && (
              <motion.div key="a" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="max-w-[88%] w-fit rounded-2xl rounded-bl-sm px-3 py-2" style={{ background: "var(--paper)" }}>
                Avec plaisir ! 🐍
                <code className="block mt-1 rounded-md px-2 py-1 font-mono text-[12.5px]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
                  {kw("for")} i {kw("in")} {fn("range")}({num(3)}):<br />&nbsp;&nbsp;&nbsp;&nbsp;{fn("print")}({str('"Bonjour !"')})
                </code>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <motion.button
          className="btn-primary"
          onClick={() => goTo(firstUnfinishedChapterId(completed))}
          animate={reduced ? {} : { scale: [1, 1.05, 1] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        >
          {started ? "Reprendre mon histoire →" : "Commencer le chapitre 1 →"}
        </motion.button>
        {showSignIn ? (
          <button className="btn-ghost" onClick={() => void ouvrirPageConnexion()}>
            🔐 Se connecter
          </button>
        ) : (
          <button className="btn-ghost" onClick={() => goTo("carte")}>🗺️ Voir la carte du voyage</button>
        )}
      </div>
      {showSignIn && (
        <p className="text-[13px] text-center" style={{ color: "var(--ink-soft)" }}>
          Avec un compte, ta progression te suit sur tous tes appareils.
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <button className="text-[13px] underline" style={{ color: "var(--ink-faint)" }} onClick={() => goTo("home")}>
          Aller à l&apos;accueil
        </button>
        <button className="text-[13px] underline" style={{ color: "var(--ink-faint)" }} onClick={api.restart}>
          Revoir l&apos;histoire depuis le début
        </button>
      </div>
    </Panel>
  );
}
