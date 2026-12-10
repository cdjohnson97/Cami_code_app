"use client";

import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { detectWebgl, Mascot } from "./Mascot";
import { CodeEditor } from "./CodeEditor";
import { Confetti } from "./Confetti";
import { Typewriter } from "./kyaStory/Typewriter";
import { KyaColorPicker } from "./KyaColorPicker";
import { useResolvedTheme } from "@/lib/theme";
import { bodyColor, colorName, HEX, KYA_COLORS, OUTFITS, type KyaLook, type Outfit } from "@/lib/kyaLook";
import { achievements, isUnlocked, unlockHint, unlockProgress } from "@/lib/kyaUnlocks";
import { ATELIER_PRELUDE, ATELIER_RECIPES, ATELIER_STARTER, GESTURE_MOOD, KYA_METHODS, runAtelier } from "@/lib/kyaAtelier";
import { sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";

// L'atelier de Kya (/atelier): her colour, her outfit (« avatars », some won along the course),
// and a code workshop where a Python program — the learner's own class — styles her. What is
// chosen is saved in `kyaLook` (synced preference) and shows on every Kya of the app.

// Kya « en vrai », a girl in 3D (three.js: loaded only when asked for)
const HumanKya3D = lazy(() => import("./mascot3d/HumanKya3D"));
const noSubscribe = () => () => {};

type Tab = "couleurs" | "avatars" | "code";
const TABS: { id: Tab; label: string }[] = [
  { id: "couleurs", label: "🎨 Couleurs" },
  { id: "avatars", label: "🧢 Avatars" },
  { id: "code", label: "💻 Par le code" },
];
const STEP_MS = 950;
const sameLook = (a: KyaLook, b: KyaLook) => a.color === b.color && a.outfit === b.outfit;

export function AtelierPage() {
  const saved = useAppStore((s) => s.kyaLook);
  const setKyaLook = useAppStore((s) => s.setKyaLook);
  const swatches = useAppStore((s) => s.kyaSwatches) ?? [];
  const addKyaSwatch = useAppStore((s) => s.addKyaSwatch);
  const removeKyaSwatch = useAppStore((s) => s.removeKyaSwatch);
  const completed = useAppStore((s) => s.completed);
  const theme = useAppStore((s) => s.theme);
  const dark = useResolvedTheme(theme) === "dark";
  const reduced = !!useReducedMotion();
  const ach = useMemo(() => achievements(completed), [completed]);
  const unlockedCount = OUTFITS.filter((o) => isUnlocked(o, ach)).length;

  const [tab, setTab] = useState<Tab>("couleurs");
  // the robot, or the girl she was named after
  const [form, setForm] = useState<"robot" | "humaine">("robot");
  const webgl = useSyncExternalStore(noSubscribe, detectWebgl, () => false);
  const [poke, setPoke] = useState(0);
  // what the code workshop shows, before it is kept
  const [preview, setPreview] = useState<KyaLook | null>(null);
  const shown = preview ?? saved;
  const [talk, setTalk] = useState<{ text: string; mood: MascotMood; key: number }>({
    text: "Bienvenue dans mon atelier ! Change mes couleurs, mes tenues… ou code carrément mon style.",
    mood: "wave",
    key: 0,
  });
  const [typed, setTyped] = useState(-1);
  const [hop, setHop] = useState(0);
  const [shake, setShake] = useState<string | null>(null);
  const [confetti, setConfetti] = useState(0);
  const say = (text: string, mood: MascotMood) => setTalk((t) => ({ text, mood, key: t.key + 1 }));

  // ---- the code workshop ----
  const [code, setCode] = useState(ATELIER_STARTER);
  const [error, setError] = useState<{ text: string; line?: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const show = useRef(0); // bumped to stop a show (new run, leaving the page)
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = show;
    return () => {
      s.current++;
    };
  }, []);

  function pickColor(id: string) {
    sfx.tap();
    setPreview(null);
    setKyaLook({ ...saved, color: id });
    setHop((h) => h + 1);
    const name = colorName(id);
    say(id === "bleu" ? "Mon bleu de toujours, celui du fleuve Congo. 💙" : `${name} ? J'adore ! Ça me va bien, non ?`, "celebrate");
  }

  function pickOutfit(o: Outfit) {
    if (!isUnlocked(o, ach)) {
      sfx.oops();
      setShake(o.id);
      window.setTimeout(() => setShake(null), 500);
      say(`${o.name} : pas encore ! ${unlockHint(o, ach)} pour la débloquer. 🔒`, "think");
      return;
    }
    sfx.tap();
    setPreview(null);
    setKyaLook({ ...saved, outfit: o.id });
    setHop((h) => h + 1);
    say(o.line, o.id === "aucune" ? "happy" : "wave");
  }

  const pause = (ms: number) => new Promise<void>((r) => window.setTimeout(r, reduced ? Math.min(ms, 250) : ms));

  async function run() {
    const id = ++show.current;
    setError(null);
    const r = runAtelier(code, saved, (oid) => isUnlocked(OUTFITS.find((o) => o.id === oid)!, ach));
    // on a phone, the show is up there: bring Kya into view
    if (stage.current && stage.current.getBoundingClientRect().top < 0) stage.current.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    setPlaying(true);
    let look = { ...saved };
    setPreview(look);
    for (const e of r.events) {
      if (show.current !== id) return;
      if (e.kind === "peindre") {
        look = { ...look, color: e.color };
        setPreview(look);
        setHop((h) => h + 1);
        say(`Peinture : ${colorName(e.color)} ! 🎨`, "celebrate");
        sfx.tap();
      } else if (e.kind === "porter") {
        look = { ...look, outfit: e.outfit };
        setPreview(look);
        say(OUTFITS.find((o) => o.id === e.outfit)!.line, "wave");
        sfx.tap();
      } else if (e.kind === "dire") {
        say(e.text, "happy");
        sfx.say();
      } else {
        if (e.gesture === "sauter") setHop((h) => h + 1);
        say(
          { sauter: "Hop !", saluer: "Coucou ! 👋", danser: "Et je danse ! 💃", applaudir: "Bravo, bravo ! 👏", reflechir: "Hmm… laisse-moi réfléchir. 🤔", dormir: "Zzz… 😴", bouder: "Hmpf. 😤" }[e.gesture],
          GESTURE_MOOD[e.gesture],
        );
      }
      await pause(e.kind === "dire" ? STEP_MS + e.text.length * 30 : STEP_MS);
    }
    if (show.current !== id) return;
    setPlaying(false);
    if (!r.ok) {
      sfx.oops();
      setError({ text: r.text, line: r.line });
      say(r.text, "think");
      if (!r.events.length) setPreview(null);
      return;
    }
    sfx.success();
    if (sameLook(r.look, saved)) {
      setPreview(null);
      say(r.note ?? "Joli spectacle ! Mon look n'a pas changé : essaie peindre() ou porter().", "clap");
    } else {
      setPreview(r.look);
      say(r.note ?? "Ça te plaît ? Garde ce look… ou change ton code et relance !", "clap");
    }
  }

  // the colour picker: Kya tries the colour on while it moves
  const [pickerHex, setPickerHex] = useState(() => (HEX.test(saved.color) ? saved.color.toUpperCase() : "#2A9D8F"));
  const tryHex = useRef(0);
  function onPicker(hex: string) {
    setPickerHex(hex);
    setPreview({ ...saved, color: hex });
    // she reacts once the colour stops moving, not at every pixel
    window.clearTimeout(tryHex.current);
    tryHex.current = window.setTimeout(() => say(`${hex} ? Ooh, je l'essaie ! Garde-la si elle te plaît.`, "curious"), 700);
  }
  useEffect(() => () => window.clearTimeout(tryHex.current), []);

  function keep() {
    if (!preview) return;
    setKyaLook(preview);
    if (HEX.test(preview.color)) addKyaSwatch(preview.color);
    setPreview(null);
    setConfetti((c) => c + 1);
    setHop((h) => h + 1);
    sfx.success();
    say("Adopté ! Je garde ce look partout dans KyaCode. ✨", "celebrate");
  }
  function cancel() {
    show.current++;
    setPlaying(false);
    setPreview(null);
    say("D'accord, je reprends mon look d'avant.", "happy");
  }

  const customColor = HEX.test(shown.color) ? shown.color : HEX.test(saved.color) ? saved.color : null;

  return (
    <div>
      <Confetti token={confetti} />
      <h1 className="text-2xl mb-2">L&apos;atelier de Kya</h1>
      <p className="text-[14.5px] m-0 mb-6 max-w-[60ch]" style={{ color: "var(--ink-soft)" }}>
        Ses couleurs, ses tenues, et même ton propre code : habille Kya comme tu veux. Elle garde son look partout dans KyaCode.
      </p>

      <div className={`grid gap-6 items-start ${tab === "code" ? "lg:grid-cols-[minmax(0,0.62fr)_minmax(0,1.6fr)]" : "lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]"}`}>
        {/* the stage */}
        <div ref={stage} className="lg:sticky lg:top-6 scroll-mt-4">
          <div
            className="relative overflow-hidden rounded-3xl border px-5 pt-5 pb-4 flex flex-col items-center"
            style={{ background: "radial-gradient(ellipse at 50% 85%, var(--accent-soft) 0%, var(--paper) 70%)", borderColor: "var(--line)" }}
          >
            {/* robot or girl: the same Kya, the same colours, outfits and gestures */}
            {webgl && (
              <div role="radiogroup" aria-label="Forme de Kya" className="mb-3 inline-flex self-center rounded-full p-1 text-[12.5px] font-semibold" style={{ background: "var(--sidebar)" }}>
                {(["robot", "humaine"] as const).map((f) => (
                  <button
                    key={f}
                    role="radio"
                    aria-checked={form === f}
                    onClick={() => {
                      setForm(f);
                      say(f === "humaine" ? "Et voilà Kya en vrai ! Mêmes couleurs, mêmes tenues, mêmes gestes. 😊" : "Bip ! Me revoilà en robot. 🤖", "wave");
                    }}
                    className="relative rounded-full px-3 py-1"
                    style={{ color: form === f ? "var(--accent-ink)" : "var(--ink-soft)" }}
                  >
                    {form === f && <motion.span layoutId="atelier-form" className="absolute inset-0 rounded-full" style={{ background: "var(--accent)" }} />}
                    <span className="relative whitespace-nowrap">{f === "robot" ? "🤖 Robot" : "👧🏾 En vrai"}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="w-full min-h-[86px]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={talk.key}
                  initial={reduced ? false : { opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduced ? {} : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="font-display m-0 rounded-2xl px-4 py-3 text-[16px] leading-snug"
                  style={{ background: "var(--paper)", border: "1px solid var(--line)", boxShadow: "var(--shadow)" }}
                >
                  <span aria-hidden="true">
                    <Typewriter text={talk.text} instant={reduced} onDone={() => setTyped(talk.key)} />
                  </span>
                  <span className="sr-only" aria-live="polite">{talk.text}</span>
                </motion.p>
              </AnimatePresence>
            </div>
            <motion.div
              key={hop}
              initial={false}
              animate={hop && !reduced ? { y: [0, -26, 0, -8, 0] } : {}}
              transition={{ duration: 0.7, ease: "easeOut" }}
              className="relative mt-2"
            >
              {form === "humaine" && webgl ? (
                <button type="button" onClick={() => setPoke((p) => p + 1)} aria-label="Kya en vrai (la toucher la fait sauter)" className="block cursor-pointer">
                  <Suspense fallback={<div style={{ width: 200, height: 230 }} />}>
                    <HumanKya3D look={shown} mood={talk.mood} size={200} reduced={reduced} talking={typed !== talk.key} pokeKey={poke} />
                  </Suspense>
                </button>
              ) : (
                <Mascot look={shown} mood={talk.mood} size={200} wander={false} talking={typed !== talk.key} interactive={!playing} />
              )}
            </motion.div>
            {/* the podium */}
            <div className="-mt-5 h-6 w-48 rounded-[50%]" style={{ background: "color-mix(in srgb, var(--accent) 22%, transparent)" }} aria-hidden="true" />
            <p className="mt-3 mb-0 text-[13px] text-center" style={{ color: "var(--ink-soft)" }}>
              {colorName(shown.color)} · {OUTFITS.find((o) => o.id === shown.outfit)!.name}
              {preview && <strong style={{ color: "var(--accent)" }}> · aperçu</strong>}
            </p>
            <AnimatePresence>
              {preview && !playing && !sameLook(preview, saved) && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="mt-3 flex flex-wrap justify-center gap-2 [&>button]:whitespace-nowrap"
                >
                  <button className="btn-primary" onClick={keep}>💾 Garder ce look</button>
                  <button className="btn-ghost" onClick={cancel}>Annuler</button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* the workshop */}
        <div className="min-w-0">
          <div role="tablist" aria-label="Personnaliser Kya" className="relative mb-5 inline-flex rounded-full p-1" style={{ background: "var(--sidebar)" }}>
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className="relative rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold"
                style={{ color: tab === t.id ? "var(--accent-ink)" : "var(--ink-soft)" }}
              >
                {tab === t.id && <motion.span layoutId="atelier-tab" className="absolute inset-0 rounded-full" style={{ background: "var(--accent)" }} transition={{ type: "spring", stiffness: 320, damping: 28 }} />}
                <span className="relative">{t.label}</span>
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={tab}
              initial={reduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? {} : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              {tab === "couleurs" && (
                <div>
                  <div className="grid grid-cols-4 gap-3 sm:gap-4 max-w-[520px]">
                    {KYA_COLORS.map((c) => {
                      const on = !preview && saved.color === c.id;
                      return (
                        <motion.button
                          key={c.id}
                          whileHover={reduced ? undefined : { y: -3 }}
                          whileTap={{ scale: 0.94 }}
                          onClick={() => pickColor(c.id)}
                          aria-pressed={on}
                          className="flex flex-col items-center gap-1.5 rounded-2xl border p-2.5"
                          style={{ borderColor: on ? "var(--accent)" : "var(--line)", background: on ? "var(--accent-soft)" : "var(--paper)" }}
                        >
                          <span className="h-11 w-11 rounded-full" style={{ background: bodyColor(c.id, dark), boxShadow: "inset 0 -4px 0 rgba(0,0,0,0.18)" }} />
                          <span className="text-[12px] font-semibold text-center leading-tight">{c.name}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                  {/* her colour, freely: a picker and the learner's own palette */}
                  <div className="mt-6 max-w-[520px] rounded-2xl border p-4" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
                    <h2 className="m-0 mb-1 text-[16px]">🎨 Ta couleur, à ta guise</h2>
                    <p className="m-0 mb-3 text-[13px]" style={{ color: "var(--ink-soft)" }}>
                      Promène le rond : Kya essaie la couleur en direct. « Garder ce look » l&apos;adopte et la range dans ta palette.
                    </p>
                    <KyaColorPicker initial={pickerHex} onChange={onPicker} />
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button className="btn-ghost text-[13px]" onClick={() => addKyaSwatch(pickerHex)} disabled={swatches.includes(pickerHex.toUpperCase())}>
                        ＋ Ajouter à ma palette
                      </button>
                    </div>
                    <h3 className="m-0 mt-4 mb-2 text-[14px]">Ma palette</h3>
                    {swatches.length ? (
                      <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Ma palette">
                        {swatches.map((c) => {
                          const on = !preview && saved.color.toUpperCase() === c;
                          return (
                            <li key={c} className="group relative">
                              <button
                                onClick={() => pickColor(c)}
                                aria-pressed={on}
                                aria-label={`Habiller Kya en ${c}`}
                                title={c}
                                className="block h-9 w-9 rounded-full border-2"
                                style={{ background: c, borderColor: on ? "var(--accent)" : "var(--paper)", boxShadow: "0 0 0 1px var(--line-strong)" }}
                              />
                              <button
                                onClick={() => removeKyaSwatch(c)}
                                aria-label={`Retirer ${c} de ma palette`}
                                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] leading-none opacity-70 hover:opacity-100 focus:opacity-100"
                                style={{ background: "var(--ink)", color: "var(--paper)" }}
                              >
                                ✕
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="m-0 text-[13px]" style={{ color: "var(--ink-faint)" }}>
                        Vide pour l&apos;instant. Tes couleurs gardées viendront s&apos;y ranger{customColor ? <> (comme <code>{customColor}</code>)</> : null}.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {tab === "avatars" && (
                <div>
                  <p className="mt-0 mb-4 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
                    {unlockedCount} sur {OUTFITS.length} débloqués. Les autres se gagnent en avançant dans le parcours.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {OUTFITS.map((o) => {
                      const open = isUnlocked(o, ach);
                      const on = !preview && saved.outfit === o.id;
                      return (
                        <motion.button
                          key={o.id}
                          onClick={() => pickOutfit(o)}
                          whileHover={reduced || !open ? undefined : { y: -3 }}
                          whileTap={{ scale: 0.96 }}
                          animate={shake === o.id ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
                          transition={{ duration: 0.4 }}
                          aria-pressed={on}
                          aria-label={open ? o.name : `${o.name} (à débloquer : ${unlockHint(o, ach)})`}
                          className="relative flex flex-col items-center gap-1 rounded-2xl border px-2 pt-3 pb-2.5 text-center"
                          style={{ borderColor: on ? "var(--accent)" : "var(--line)", background: on ? "var(--accent-soft)" : "var(--paper)" }}
                        >
                          <span style={{ filter: open ? undefined : "grayscale(1) opacity(0.45)" }}>
                            <Mascot variant="2d" size={64} interactive={false} look={{ color: saved.color, outfit: o.id }} mood={on ? "happy" : "idle"} />
                          </span>
                          <span className="text-[13px] font-semibold">
                            {open ? o.emoji : "🔒"} {o.name}
                          </span>
                          {!open && (
                            <>
                              <span className="text-[11.5px] leading-tight" style={{ color: "var(--ink-faint)" }}>{unlockHint(o, ach)}</span>
                              <span className="mt-1 h-1.5 w-4/5 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
                                <span className="block h-full rounded-full" style={{ width: `${Math.round(unlockProgress(o, ach) * 100)}%`, background: "var(--accent)" }} />
                              </span>
                            </>
                          )}
                          {!o.unlock && <span className="absolute top-2 right-2 text-[10.5px] font-semibold rounded-full px-1.5" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>offert</span>}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {tab === "code" && (
                <div>
                  <p className="mt-0 mb-3 text-[13.5px] max-w-[60ch]" style={{ color: "var(--ink-soft)" }}>
                    Kya est un objet Python, <code>kya</code>, de la classe <code>Kya</code>. Écris ta propre classe pour l&apos;habiller et lui faire faire un spectacle, puis lance-le !
                  </p>
                  {/* the class Kya, as a cheat sheet */}
                  <div className="mb-3 rounded-xl border px-3.5 py-2.5 font-mono text-[12.5px] leading-relaxed" style={{ background: "var(--editor-bg)", borderColor: "var(--editor-line)", color: "var(--editor-ink)" }}>
                    <div style={{ color: "var(--editor-ink-soft)" }}># ce que kya sait faire</div>
                    {KYA_METHODS.map((m) => (
                      <div key={m.sig} className="flex flex-wrap gap-x-3">
                        <span>kya.{m.sig}</span>
                        <span style={{ color: "var(--editor-ink-soft)" }}># {m.what}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mb-3 flex flex-wrap gap-2">
                    {ATELIER_RECIPES.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setCode(r.code);
                          setError(null);
                        }}
                        className="rounded-full border px-3 py-1 text-[12.5px] font-semibold"
                        style={{ borderColor: "var(--line-strong)", color: "var(--ink-soft)" }}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                  <CodeEditor value={code} onChange={setCode} lang="python" prelude={ATELIER_PRELUDE} tall />
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button className="btn-primary" onClick={() => void run()} disabled={playing}>
                      {playing ? "Spectacle en cours…" : "▶ Lancer le spectacle"}
                    </button>
                    {playing && (
                      <button className="btn-ghost" onClick={cancel}>
                        ■ Arrêter
                      </button>
                    )}
                  </div>
                  {error && (
                    <div className="mt-3 rounded-[10px] border px-3.5 py-2.5 text-[13.5px]" role="alert" style={{ borderColor: "var(--error)", color: "var(--error)", background: "color-mix(in srgb, var(--error) 8%, var(--paper))" }}>
                      {error.text}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
