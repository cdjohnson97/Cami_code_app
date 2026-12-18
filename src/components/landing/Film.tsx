"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { highlightCode } from "@/lib/highlight";
import { PROF_STILL } from "@/lib/mishkaAssets";

/*
 * Un seul plan-séquence, conduit par le défilement : une caméra se déplace au-dessus d'un monde fixe. Elle part de l'écran d'un
 * élève, recule et découvre la classe entière, plonge sur l'élève qui bloque, puis va jusqu'au bureau d'un professionnel.
 * Mouvement réduit : les quatre scènes, l'une sous l'autre.
 */
const W = 540, H = 350, GAP = 44;
const PRO_W = 620, PRO_H = 430;

const SCENES = [
  { id: "Élève", at: 0.08, title: "L’élève écrit. La réponse arrive tout de suite.", text: "Chaque exercice est corrigé à l’instant, avec des indices qui expliquent l’erreur." },
  { id: "Classe", at: 0.36, title: "Toute la classe, d’un seul regard.", text: "Le professeur voit en direct qui avance et qui bloque." },
  { id: "Professeur", at: 0.64, title: "Un mot, sur la bonne ligne.", text: "Le professeur ouvre le code, commente, et l’élève corrige." },
  { id: "Professionnel", at: 0.95, title: "Au bureau, on délègue et on vérifie.", text: "KyaCode Pro apprend à confier une tâche à un agent sans perdre le contrôle." },
];
const sceneAt = (p: number) => (p < 0.22 ? 0 : p < 0.49 ? 1 : p < 0.78 ? 2 : 3);

const BUDGET = 'budget = 2000\nprix = 150\nmangues = budget // prix\nprint(mangues, "mangues")';
const CODES = [
  'for i in range(5):\n    print(i * i)',
  'age = 14\nif age < 18:\n    print("Tarif réduit")',
  "total = 0\nfor n in [4, 8, 15]:\n    total = total + n",
  'def aire(a, b):\n    return a * b\n\nprint(aire(6, 4))',
  'villes = ["Dolisie", "Ouesso"]\nfor v in villes:\n    print(v)',
  "x = 10\nwhile x > 0:\n    x = x - 1",
];
const CLASS: { name: string; state: "ok" | "run" }[] = [
  { name: "Exaucé", state: "ok" }, { name: "Grâce", state: "run" }, { name: "Junior", state: "run" }, { name: "Bénie", state: "ok" },
  { name: "Destin", state: "run" }, { name: "Clara", state: "ok" }, { name: "Dieuson", state: "ok" }, { name: "Divine", state: "run" },
  { name: "Chancelle", state: "ok" }, { name: "Rayane", state: "run" }, { name: "Naomie", state: "ok" }, { name: "Yvon", state: "ok" },
];
const STUCK = 2; // Junior

function Code({ code, lang = "python", mark }: { code: string; lang?: string; mark?: number }) {
  return (
    <pre className="m-0 px-0 py-4 font-mono text-[17px] leading-[30px] [font-variant-ligatures:none]">
      {code.split("\n").map((l, i) => (
        <span key={i} className="block whitespace-pre px-6" style={mark === i + 1 ? { background: "rgba(232, 179, 106, 0.2)", boxShadow: "inset 4px 0 0 #E8B36A" } : undefined} dangerouslySetInnerHTML={{ __html: highlightCode(l, lang) || " " }} />
      ))}
    </pre>
  );
}

function Screen({ name, title, children, ring, w = W, h = H }: { name: string; title: string; children: ReactNode; ring?: string; w?: number; h?: number }) {
  return (
    <div className="relative flex flex-col overflow-hidden rounded-[20px] text-left" style={{ width: w, height: h, background: "var(--editor-bg)", color: "var(--editor-ink)", boxShadow: ring ? `0 0 0 7px ${ring}` : undefined }}>
      <div className="flex items-center gap-3 px-6 pt-5 text-[16px]">
        <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full font-semibold" style={{ background: "#7CC4F2", color: "#0B2540" }}>{name[0]}</span>
        <b>{name}</b>
        <span className="ml-auto" style={{ color: "var(--editor-ink-soft)" }}>{title}</span>
      </div>
      {children}
    </div>
  );
}

function Student({ typed, done }: { typed: number; done: boolean }) {
  return (
    <Screen name="Clara" title="Le budget du marché">
      <Code code={BUDGET.slice(0, typed)} />
      <div className="mt-auto flex items-center gap-4 px-6 py-4 text-[17px]" style={{ background: done ? "#1E8F72" : "rgba(232,240,248,0.08)", color: done ? "#fff" : "var(--editor-ink-soft)", transition: "background-color .3s" }}>
        {done ? <><b>✓ Exercice réussi</b><span className="ml-auto font-mono">13 mangues</span></> : "Clara écrit…"}
      </div>
    </Screen>
  );
}

function Stuck({ note, fixed }: { note: boolean; fixed: boolean }) {
  return (
    <Screen name="Junior" title="Additionner des prix" ring={fixed ? "#1E8F72" : "#E8923A"}>
      <Code code={`total = 0\nfor prix in [500, 1200, 300]${fixed ? ":" : ""}\n    total = total + prix\nprint(total)`} mark={note ? 2 : undefined} />
      <div className="mt-auto px-6 py-4 text-[17px]" style={fixed ? { background: "#1E8F72", color: "#fff" } : { background: "rgba(232,146,58,0.2)", color: "#F3C79A" }}>
        {fixed ? <span className="flex"><b>✓ Exercice réussi</b><span className="ml-auto font-mono">2000</span></span> : "Bloqué depuis 12 minutes"}
      </div>
      <div className="absolute right-4 top-[196px] flex items-end gap-2" style={{ opacity: note ? 1 : 0, transform: note ? "none" : "translateY(18px) scale(.94)", transition: "opacity .35s, transform .35s cubic-bezier(.22,1,.36,1)" }}>
        <span className="w-[250px] rounded-[16px] rounded-br-[4px] px-4 py-3 text-[16px] leading-snug" style={{ background: "#fff", color: "#10233A" }}>Regarde la fin de la ligne 2&nbsp;: il manque un signe.</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <span className="h-[62px] w-[62px] shrink-0 overflow-hidden rounded-full" style={{ background: "#DCEAF6" }}><img src={PROF_STILL} alt="Professeur" className="h-[205px] w-full max-w-none object-cover object-top" /></span>
      </div>
    </Screen>
  );
}

const LOG = [
  ["Question reçue", "Combien coûte la livraison à Talangaï ?"],
  ["Document lu", "Tarifs et livraisons"],
  ["Brouillon écrit", "La livraison coûte 1 500 FCFA."],
  ["Question reçue", "Livrez-vous à Dolisie ?"],
  ["Rien dans le dossier", "Transmis à Grâce"],
];
function Office({ lines }: { lines: number }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-[24px] text-left" style={{ width: PRO_W, height: PRO_H, background: "var(--paper)", color: "var(--ink)", boxShadow: "0 0 0 1.5px var(--line-strong), var(--shadow-lg)" }}>
      <div className="px-8 pt-7">
        <b className="font-display text-[25px]">L’agent de la boutique</b>
        <p className="m-0 text-[16.5px]" style={{ color: "var(--ink-soft)" }}>Il prépare les réponses aux clients. Il n’envoie rien.</p>
      </div>
      <ol className="m-0 flex-1 list-none px-8 pt-4 text-[17px]">
        {LOG.map(([what, detail], i) => (
          <li key={i} className="flex gap-4 py-[7px]" style={{ opacity: i < lines ? 1 : 0, transform: i < lines ? "none" : "translateX(-14px)", transition: "opacity .3s, transform .3s" }}>
            <b className="w-[176px] shrink-0">{what}</b><span style={{ color: "var(--ink-soft)" }}>{detail}</span>
          </li>
        ))}
      </ol>
      <div className="flex items-center gap-4 px-8 py-5 text-[17px]" style={{ background: "var(--success-soft)", color: "var(--success-ink)", opacity: lines > LOG.length ? 1 : 0.35, transition: "opacity .3s" }}>
        <b>1 brouillon à relire</b><span className="ml-auto rounded-[10px] px-4 py-2 font-semibold" style={{ background: "var(--success-ink)", color: "var(--success-soft)" }}>Relire et envoyer</span>
      </div>
    </div>
  );
}

const ease = (t: number) => t * t * (3 - 2 * t);
type Cam = [p: number, x: number, y: number, s: number];
function camera(p: number, keys: Cam[]): [number, number, number] {
  const i = keys.findIndex((k) => k[0] >= p);
  if (i <= 0) return [keys[i < 0 ? keys.length - 1 : 0][1], keys[i < 0 ? keys.length - 1 : 0][2], keys[i < 0 ? keys.length - 1 : 0][3]];
  const a = keys[i - 1], b = keys[i], t = ease((p - a[0]) / (b[0] - a[0]));
  // le zoom avance en proportion, sinon il semble freiner puis bondir
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] * (b[3] / a[3]) ** t];
}

export function Film() {
  return useReducedMotion() ? <Stills /> : <Moving />;
}

function Stills() {
  const shots = [<Student key="a" typed={BUDGET.length} done />,
    <ul key="b" className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-4">
      {CLASS.map((c, i) => <li key={c.name} className="rounded-[12px] px-3 py-2.5 text-white" style={{ background: i === STUCK ? "#A85A12" : c.state === "ok" ? "#1A7A62" : "#2A6F9F" }}><b className="block">{c.name}</b>{i === STUCK ? "Bloqué" : c.state === "ok" ? "✓ Réussi" : "Écrit…"}</li>)}
    </ul>, <Stuck key="c" note fixed={false} />, <Office key="d" lines={9} />];
  return (
    <section id="visite" aria-label="La visite" className="mx-auto grid max-w-[700px] grid-cols-1 scroll-mt-20 gap-16 px-5 py-20">
      {SCENES.map((s, i) => (
        <figure key={s.id} className="m-0 min-w-0">
          {shots[i] && <div className={`overflow-x-auto p-2 ${i === 1 ? "" : "max-sm:[zoom:0.54]"}`}>{shots[i]}</div>}
          <figcaption className="pt-4"><Caption i={i} /></figcaption>
        </figure>
      ))}
    </section>
  );
}

function Caption({ i }: { i: number }) {
  return (
    <p className="m-0 text-balance font-display text-[clamp(23px,3vw,38px)] font-semibold leading-[1.18] tracking-[-0.01em]">
      {SCENES[i].title} <span style={{ color: "var(--ink-faint)" }}>{SCENES[i].text}</span>
    </p>
  );
}

function Moving() {
  const track = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1280, h: 800 });
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 110, damping: 26, mass: 0.4 });
  const [p, setP] = useState(0); // arrondi : le texte et les états changent, la caméra, elle, suit `smooth`
  useMotionValueEvent(smooth, "change", (v) => setP(Math.round(v * 200) / 200));
  useEffect(() => {
    const el = stage.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = size;
  const cols = w > h ? 4 : 3;
  const rows = CLASS.length / cols;
  const me = cols === 4 ? 5 : 4; // l'écran de départ, au milieu de la classe
  const pos = (i: number) => [(i % cols) * (W + GAP), Math.floor(i / cols) * (H + GAP)];
  const gw = cols * W + (cols - 1) * GAP, gh = rows * H + (rows - 1) * GAP;
  const room = h * 0.5; // le bas de l'écran est pour la légende
  const fit = (tw: number, th: number, max: number) => Math.min(max, (w * 0.9) / tw, room / th);
  const near = fit(W, H, 1.3), all = fit(gw, gh, 1), pro = fit(PRO_W, PRO_H, 1.2);
  const [mx, my] = pos(me), [sx, sy] = pos(STUCK);
  const px = gw + 900, py = gh / 2 - PRO_H / 2;
  const keys: Cam[] = [
    [0.15, mx + W / 2, my + H / 2, near], [0.31, gw / 2, gh / 2, all], [0.42, gw / 2, gh / 2, all], [0.55, sx + W / 2, sy + H / 2, near],
    [0.74, sx + W / 2, sy + H / 2, near], [0.81, (sx + px) / 2 + W / 2, (sy + py) / 2 + H / 2, near * 0.5], [0.88, px + PRO_W / 2, py + PRO_H / 2, pro],
  ];
  const transform = useTransform(smooth, (v) => {
    const [x, y, s] = camera(v, keys);
    return `translate(${w / 2 - x * s}px, ${72 + room / 2 - y * s}px) scale(${s})`;
  });

  const scene = sceneAt(p);
  const labels = p > 0.22 && p < 0.5;
  const go = (i: number) => {
    const el = track.current!;
    window.scrollTo({ top: el.offsetTop + SCENES[i].at * (el.offsetHeight - window.innerHeight), behavior: "smooth" });
  };

  return (
    <section ref={track} id="visite" aria-label="La visite" className="relative" style={{ height: "620vh" }}>
      <div ref={stage} className="sticky top-0 h-dvh overflow-hidden">
        <motion.div aria-hidden="true" className="absolute left-0 top-0 origin-top-left" style={{ transform }}>
          {CLASS.map((c, i) => {
            const [x, y] = pos(i);
            const tone = i === STUCK ? "#B4600F" : i === me || c.state === "ok" ? "#1E8F72" : "#2F7FB8";
            return (
              <div key={i} className="absolute" style={{ left: x, top: y, width: W, height: H, opacity: i === me || p > 0.15 ? (i === me || i === STUCK || p < 0.49 ? 1 : 0.25) : 0, transition: "opacity .5s" }}>
                {i === me ? (
                  <Student typed={Math.round(BUDGET.length * Math.min(1, 0.25 + p / 0.12))} done={p > 0.11} />
                ) : i === STUCK ? (
                  <Stuck note={p > 0.6} fixed={p > 0.69} />
                ) : (
                  <Screen name={c.name} title=""><Code code={CODES[i % CODES.length]} /></Screen>
                )}
                {/* vue de loin : le nom et l'état, en grand */}
                <div className="absolute inset-0 flex flex-col justify-between rounded-[20px] p-8 text-left" style={{ background: tone, color: "#fff", opacity: labels ? 1 : 0, transition: "opacity .35s" }}>
                  <b className="font-display text-[78px] leading-none">{i === me ? "Clara" : c.name === "Clara" ? "Trésor" : c.name}</b>
                  <span className="text-[54px] leading-none">{i === STUCK ? "Bloqué" : i === me || c.state === "ok" ? "✓ Réussi" : "Écrit…"}</span>
                </div>
              </div>
            );
          })}
          <div className="absolute" style={{ left: px, top: py }}><Office lines={Math.floor((p - 0.82) / 0.022)} /></div>
        </motion.div>

        <div className="absolute inset-x-0 bottom-0 px-5 pb-6 pt-10 text-center" style={{ background: "linear-gradient(transparent, var(--bg) 30%)" }}>
          <div className="mx-auto grid max-w-[900px]">
            {SCENES.map((s, i) => (
              <div key={s.id} className="[grid-area:1/1]" aria-hidden={i !== scene} style={{ opacity: i === scene ? 1 : 0, transform: i === scene ? "none" : `translateY(${i < scene ? -16 : 16}px)`, transition: "opacity .35s, transform .35s" }}><Caption i={i} /></div>
            ))}
          </div>
          <div className="mt-5 flex justify-center gap-0.5 sm:gap-2" role="group" aria-label="Aller à une scène">
            {SCENES.map((s, i) => (
              <button key={s.id} type="button" onClick={() => go(i)} aria-current={i === scene ? "step" : undefined} className="min-h-11 rounded-full px-2.5 text-[13px] font-semibold transition-colors sm:px-4 sm:text-[15px]" style={i === scene ? { background: "var(--ink)", color: "var(--bg)" } : { color: "var(--ink-soft)" }}>{s.id}</button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
