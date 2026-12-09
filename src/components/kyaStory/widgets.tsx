"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { firstUnfinishedChapterId } from "@/lib/progress";
import { PART_META } from "@/lib/partMeta";
import { PHASE_ORDER, CURRICULUM } from "@/lib/curriculum";
import { learn, predict, TEST_FOODS, TRAINING_FOODS, UNTRAINED, type Example, type Food } from "@/lib/sweetNeuron";
import { Mascot } from "../Mascot";
import type { StoryApi } from "./types";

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

// ---- 2. Bonjour : le prénom ---------------------------------------------------------------------

export function NameWidget({ api }: { api: StoryApi }) {
  const storeName = useAppStore((s) => s.name);
  const setName = useAppStore((s) => s.setName);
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

const BUDGET = 500;
const TAGS = [
  { id: "vol", icon: "✈️", value: 220 },
  { id: "hotel", icon: "🏨", value: 180 },
  { id: "activites", icon: "🎡", value: 90 },
  { id: "souvenirs", icon: "🎁", value: 60 },
];

export function SuitcaseWidget({ api }: { api: StoryApi }) {
  const [packed, setPacked] = useState<string[]>([]);
  const total = TAGS.filter((t) => packed.includes(t.id)).reduce((a, t) => a + t.value, 0);
  const ok = total <= BUDGET;

  function toggle(id: string) {
    const next = packed.includes(id) ? packed.filter((p) => p !== id) : [...packed, id];
    setPacked(next);
    const nextTotal = TAGS.filter((t) => next.includes(t.id)).reduce((a, t) => a + t.value, 0);
    const tag = TAGS.find((t) => t.id === id)!;
    if (next.length === 1 && packed.length === 0) {
      api.say([{ text: `${tag.id} = ${tag.value} : une boîte nommée « ${tag.id} » qui garde ${tag.value}. Voilà une variable !`, mood: "idea" }]);
    } else if (nextTotal > BUDGET && total <= BUDGET) {
      api.say([
        { text: `${nextTotal} € ? SINON… trop cher ! 😱`, mood: "crossed" },
        { text: "Retire quelque chose de la valise : clique sur une étiquette.", mood: "curious" },
      ]);
    } else if (nextTotal <= BUDGET && (total > BUDGET || next.length === 3) && next.length >= 3) {
      void api.hop();
      api.say([
        { text: `${nextTotal} €, c'est moins que ${BUDGET} : budget ok ! ✅`, mood: "clap" },
        { text: "SI… ALORS… SINON : avec une condition, mon programme décide tout seul.", mood: "happy" },
      ]);
    }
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
      transition={{ type: "spring", stiffness: 420, damping: 26 }}
      className="font-mono text-[13px] font-semibold rounded-lg border-2 border-dashed px-2.5 py-1.5"
      style={{ borderColor: "var(--part-algo)", background: "var(--part-algo-soft)", color: "var(--ink)" }}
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
            animate={packed.length ? { rotate: [0, -1.5, 1.5, 0] } : {}}
            transition={{ duration: 0.4 }}
            key={packed.length}
            className="rounded-2xl border-4 min-h-[96px] p-3 flex flex-wrap gap-2 justify-center items-center"
            style={{ borderColor: "var(--part-algo)", background: "color-mix(in srgb, var(--part-algo-soft) 55%, var(--paper))" }}
          >
            {inBag.length ? inBag.map(tagButton) : (
              <span className="text-[13px]" style={{ color: "var(--ink-faint)" }}>Clique sur les étiquettes pour remplir la valise</span>
            )}
          </motion.div>
        </div>
      </LayoutGroup>
      <Code title="valise.algo">
        <div>total = {inBag.length ? inBag.map((t, i) => <span key={t.id}>{i > 0 && " + "}{num(t.value)}</span>) : num(0)}</div>
        <div className="flex items-center gap-2">
          <span>{kw("SI")} total {"<="} {num(BUDGET)} {kw("ALORS")}</span>
          {packed.length > 0 && (
            <motion.span key={String(ok)} initial={{ scale: 0 }} animate={{ scale: 1 }} className="text-[11px] rounded px-1.5" style={{ background: ok ? "var(--success)" : "var(--error)", color: "#fff" }}>
              {ok ? "VRAI" : "FAUX"}
            </motion.span>
          )}
        </div>
        <div style={{ opacity: packed.length && !ok ? 0.35 : 1 }}>&nbsp;&nbsp;&nbsp;&nbsp;{fn("AFFICHER")}({str('"budget ok"')})</div>
        <div>{kw("SINON")}</div>
        <div style={{ opacity: packed.length && ok ? 0.35 : 1 }}>&nbsp;&nbsp;&nbsp;&nbsp;{fn("AFFICHER")}({str('"trop cher !"')})</div>
        <div>{kw("FINSI")}</div>
        <AnimatePresence mode="wait">
          {packed.length > 0 && (
            <motion.div key={`${total}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="mt-2 pt-2 border-t" style={{ borderColor: "var(--editor-line)", color: ok ? "var(--editor-str)" : "var(--editor-err)" }}>
              {">"} total = {total} → {ok ? "budget ok ✅" : "trop cher ! ❌"}
            </motion.div>
          )}
        </AnimatePresence>
      </Code>
    </Panel>
  );
}

// ---- 4. Partie 1 : la boucle --------------------------------------------------------------------

export function LoopWidget({ api }: { api: StoryApi }) {
  const [times, setTimes] = useState(5);
  const [i, setI] = useState(0);
  const [running, setRunning] = useState(false);
  const alive = useAlive();

  async function run() {
    setRunning(true);
    api.setMood("celebrate");
    for (let k = 1; k <= times; k++) {
      if (!alive.current) return;
      setI(k);
      await api.hop();
      if (api.ctx.reduced) await wait(350);
    }
    if (!alive.current) return;
    setRunning(false);
    api.say(
      times >= 8
        ? [{ text: `${times} sauts… pfiou ! 🥵 Mais une seule ligne de code.`, mood: "crossed" }, { text: "Une boucle ne se fatigue jamais. Moi, un peu !", mood: "wink" }]
        : [{ text: `${times} sauts, et une seule ligne de code. Les boucles, c'est magique ! 🔁`, mood: "clap" }],
    );
  }

  return (
    <Panel className="space-y-4">
      <Code title="sauts.algo">
        <div className="flex items-center gap-1.5 flex-wrap">
          {kw("POUR")} i {kw("DE")} {num(1)} {kw("A")}
          <span className="inline-flex items-center rounded-md" style={{ background: "rgba(255,255,255,0.08)" }}>
            <button aria-label="Moins de sauts" disabled={running || times <= 1} onClick={() => setTimes((t) => t - 1)} className="px-1.5 disabled:opacity-30">−</button>
            {num(times)}
            <button aria-label="Plus de sauts" disabled={running || times >= 10} onClick={() => setTimes((t) => t + 1)} className="px-1.5 disabled:opacity-30">+</button>
          </span>
          {kw("FAIRE")}
        </div>
        <motion.div animate={running ? { backgroundColor: ["rgba(140,200,245,0)", "rgba(140,200,245,0.18)", "rgba(140,200,245,0)"] } : {}} transition={{ duration: 0.5, repeat: running ? Infinity : 0 }} className="rounded">
          &nbsp;&nbsp;&nbsp;&nbsp;{fn("sauter")}()
        </motion.div>
        <div>{kw("FINPOUR")}</div>
      </Code>
      <div className="flex items-center justify-between gap-3">
        <div className="font-mono text-[15px]" aria-live="polite">
          i ={" "}
          <AnimatePresence mode="popLayout">
            <motion.span key={i} initial={{ y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 14, opacity: 0 }} className="inline-block font-bold text-[22px]" style={{ color: "var(--part-algo)" }}>
              {i || "–"}
            </motion.span>
          </AnimatePresence>
        </div>
        <button className="btn-primary" onClick={run} disabled={running}>
          {running ? "Ça saute…" : "▶ Exécuter"}
        </button>
      </div>
    </Panel>
  );
}

// ---- 5. Partie 2 : du pseudocode à Python -------------------------------------------------------

const TRANSLATION: [ReactNode, ReactNode | null][] = [
  [<>nom = {str('"Kya"')}</>, <>nom = {str('"Kya"')}</>],
  [<>{kw("SI")} budget {"<="} {num(500)} {kw("ALORS")}</>, <>{kw("if")} budget {"<="} {num(500)}:</>],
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
    </Panel>
  );
}

// ---- 6. Partie 3 : les classes et les robots amis -----------------------------------------------

const FRIENDS = [
  { name: "Bip", hue: 140 },
  { name: "Nova", hue: 280 },
  { name: "Pixel", hue: 320 },
  { name: "Volt", hue: 40 },
  { name: "Zia", hue: 200 },
  { name: "Bloop", hue: 100 },
];

export function ClassWidget({ api }: { api: StoryApi }) {
  const [count, setCount] = useState(0);
  const next = FRIENDS[count];

  function create() {
    const n = count + 1;
    setCount(n);
    if (n === 1) api.say([{ text: "Une classe, c'est un moule. Chaque objet sorti du moule a son propre nom.", mood: "idea" }]);
    else if (n === 3) api.say([{ text: "On commence à être nombreux ! 🎉", mood: "clap" }]);
    else if (n === FRIENDS.length) {
      api.say([
        { text: "Toute une équipe de robots…", mood: "happy" },
        { text: "Mais il nous manque encore quelque chose. Quelque chose de… intelligent. 🤔", mood: "think" },
      ]);
    } else api.setMood("happy");
  }

  return (
    <Panel className="space-y-4">
      <Code title="robots.py">
        <div>{kw("class")} {fn("Robot")}:</div>
        <div>&nbsp;&nbsp;&nbsp;&nbsp;{kw("def")} {fn("__init__")}(self, nom):</div>
        <div>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;self.nom = nom</div>
        {FRIENDS.slice(0, count).map((f) => (
          <motion.div key={f.name} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}>
            {f.name.toLowerCase()} = {fn("Robot")}({str(`"${f.name}"`)})
          </motion.div>
        ))}
      </Code>
      <div className="min-h-[92px] flex flex-wrap justify-center gap-3" aria-live="polite">
        <AnimatePresence>
          {FRIENDS.slice(0, count).map((f, i) => (
            <motion.div
              key={f.name}
              initial={{ scale: 0, y: 30, rotate: -30 }}
              animate={{ scale: 1, y: 0, rotate: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 14 }}
              className="flex flex-col items-center"
            >
              <div style={{ filter: `hue-rotate(${f.hue}deg)` }}>
                <Mascot mood={i === count - 1 ? "wave" : "happy"} size={46} variant="2d" interactive={false} />
              </div>
              <span className="text-[11.5px] font-bold mt-0.5">{f.name}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="flex justify-center">
        {next ? (
          <motion.button whileTap={{ scale: 0.95 }} className="btn-primary font-mono" onClick={create} style={{ background: "var(--part-avance)" }}>
            Robot(&quot;{next.name}&quot;) ➕
          </motion.button>
        ) : (
          <span className="text-[14px] font-semibold" style={{ color: "var(--part-avance)" }}>Toute l&apos;équipe est là ! 🤖🤖🤖</span>
        )}
      </div>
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
        { text: "Une IA apprend ce qu'on lui montre, même les erreurs. Tu veux réessayer ?", mood: "wink" },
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
  const [hue, setHue] = useState(AI_COLORS[1].hue);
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
          style={{ filter: `hue-rotate(${hue}deg)${born ? "" : " grayscale(0.85) opacity(0.65)"}` }}
        >
          <Mascot mood={born ? "celebrate" : "sleep"} size={84} variant="2d" interactive={false} />
          <span className="text-[12px] font-bold -mt-1 max-w-[96px] truncate" style={{ color: "var(--accent)" }}>{aiName}</span>
        </motion.div>
        <div className="flex-1 min-w-0 space-y-2.5">
          <label className="block text-[14px] font-semibold" htmlFor="story-ai-name">Le nom de ton IA</label>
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
          <div className="flex gap-2" role="radiogroup" aria-label="Couleur de ton IA">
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
            api.setAiName(aiName);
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

export function FinaleWidget({ api }: { api: StoryApi }) {
  const completed = useAppStore((s) => s.completed);
  const goTo = useAppStore((s) => s.goTo);
  const started = Object.keys(completed).length > 0;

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
            transition={{ duration: api.ctx.reduced ? 0 : 1.6, ease: "easeInOut" }}
          />
        </svg>
        <div className="relative flex justify-between">
          {PHASE_ORDER.map((pid, i) => (
            <motion.div
              key={pid}
              initial={{ scale: 0, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ delay: api.ctx.reduced ? 0 : 0.3 + i * 0.35, type: "spring", stiffness: 400, damping: 14 }}
              className="flex flex-col items-center gap-1"
            >
              <span className="w-12 h-12 rounded-full flex items-center justify-center text-[22px] border-2" style={{ background: PART_META[pid].soft, borderColor: PART_META[pid].color }}>
                {PART_META[pid].icon}
              </span>
              <span className="text-[11.5px] font-bold" style={{ color: PART_META[pid].color }}>{CURRICULUM[pid].shortLabel}</span>
            </motion.div>
          ))}
        </div>
      </div>

      <div>
        <div className="font-display text-[22px] font-bold leading-tight">Mon histoire commence… avec toi.</div>
        <p className="text-[14.5px] mt-1.5" style={{ color: "var(--ink-soft)" }}>
          {api.ctx.aiName ? `Au bout du chemin, tu construiras ${api.ctx.aiName}, ta propre IA.` : "Au bout du chemin, tu construiras ta propre IA."}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <motion.button
          className="btn-primary"
          onClick={() => goTo(firstUnfinishedChapterId(completed))}
          animate={api.ctx.reduced ? {} : { scale: [1, 1.05, 1] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        >
          {started ? "Reprendre mon histoire →" : `Vivre mon histoire →`}
        </motion.button>
        <button className="btn-ghost" onClick={() => goTo("carte")}>🗺️ Voir la carte du voyage</button>
      </div>
      <button className="text-[13px] underline" style={{ color: "var(--ink-faint)" }} onClick={api.restart}>
        Revoir l&apos;histoire depuis le début
      </button>
    </Panel>
  );
}
