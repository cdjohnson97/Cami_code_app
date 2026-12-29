"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ouvrirPageConnexion } from "@/lib/authClient";
import { cloudEnabled } from "@/lib/cloud/config";
import { CORE, PRO_EXERCISES } from "@/lib/pro/course";
import { totalExerciseCount } from "@/lib/progress";
import { useResolvedTheme } from "@/lib/theme";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { AppLink } from "./AppLink";
import { CornicheSketch } from "./CornicheSketch";
import { NabembaSketch } from "./NabembaSketch";
import { Apps } from "./landing/Apps";
import { ClassLife } from "./landing/ClassLife";
import { Data } from "./landing/Data";
import { Film } from "./landing/Film";
import { Internship, School } from "./landing/Futures";
import { Hero } from "./landing/Hero";
import { Reveal } from "./landing/kit";
import { Rewards } from "./landing/Rewards";
import { Solo } from "./landing/Solo";
import { Tour } from "./landing/Tour";
import { Tracks } from "./landing/Tracks";
import { VsCode } from "./landing/VsCode";
import { Why } from "./landing/Why";
import { Work } from "./landing/Work";
import { Mascot } from "./Mascot";
import { ThemeButton } from "./pro/ProPage";

/*
 * La page d'accueil commune (/bienvenue), en dehors des deux espaces. Elle présente KyaCode à tout le monde, puis mène chacun
 * chez soi : élève, professeur, professionnel. Le choix est gardé (`espace`, lib/landing) ; la fois suivante, AppShell y va
 * directement.
 */
const enter = () => document.getElementById("entrer")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

export function FrontDoor() {
  const waiting = useAuthStore((s) => cloudEnabled && (s.authLoading || (!!s.user && (s.syncStatus === "idle" || (s.syncStatus === "syncing" && s.role === null)))));
  return (
    <div className="w-full min-w-0">
      <Nav />
      {waiting ? (
        <p role="status" className="grid min-h-dvh place-content-center" style={{ color: "var(--ink-soft)" }}>Chargement…</p>
      ) : (
        <>
          <main>
            <Hero onEnter={enter} />
            <Why />
            <Film />
            <Reveal><Solo /></Reveal>
            <Reveal><ClassLife /></Reveal>
            <Reveal><Rewards /></Reveal>
            <Reveal><Data /></Reveal>
            <Reveal><Tracks /></Reveal>
            <Reveal><Tour /></Reveal>
            <Reveal><VsCode /></Reveal>
            <Reveal><Apps /></Reveal>
            <Reveal><Work /></Reveal>
            <Reveal><School /></Reveal>
            <Reveal><Internship /></Reveal>
            <Reveal><Doors /></Reveal>
            <Reveal><Questions /></Reveal>
          </main>
          <Foot />
        </>
      )}
    </div>
  );
}

function Nav() {
  const dark = useResolvedTheme(useAppStore((s) => s.theme)) === "dark";
  const setTheme = useAppStore((s) => s.setTheme);
  const user = useAuthStore((s) => s.user);
  return (
    <header className="fixed inset-x-0 top-0 z-30" style={{ background: "color-mix(in srgb, var(--bg) 95%, transparent)", backdropFilter: "blur(12px)" }}>
      <div className="mx-auto flex h-[64px] max-w-[1200px] items-center gap-0.5 px-4 sm:gap-1 sm:px-5">
        <a href="#accueil" className="mr-auto font-display text-[19px] font-semibold no-underline sm:text-[22px]" style={{ color: "var(--ink)" }}>Kya<span style={{ color: "var(--accent)" }}>Code</span></a>
        <nav aria-label="Sections" className="mr-3 hidden gap-1 text-[15px] lg:flex">
          {[["visite", "La visite"], ["data", "Data"], ["parties", "Les parties"], ["ecoles", "Écoles"], ["pros", "Professionnels"], ["questions", "Questions"]].map(([id, name]) => (
            <a key={id} href={`#${id}`} className="rounded-full px-3 py-2 no-underline hover:bg-[var(--accent-soft)]" style={{ color: "var(--ink-soft)" }}>{name}</a>
          ))}
        </nav>
        <span className="max-[359px]:hidden"><ThemeButton dark={dark} onToggle={() => setTheme(dark ? "light" : "dark")} /></span>
        {cloudEnabled && !user && <button type="button" className="min-h-11 whitespace-nowrap rounded-full px-2 text-[13px] font-semibold sm:px-3 sm:text-[15px] hover:bg-[var(--accent-soft)]" onClick={() => void ouvrirPageConnexion()}>Se connecter</button>}
        <button type="button" className="btn-primary btn-sm whitespace-nowrap !rounded-full !px-3.5 !py-2 !text-[13px] sm:!px-5 sm:!py-2.5 sm:!text-[15px]" onClick={enter}>Se lancer</button>
      </div>
    </header>
  );
}

const Title = ({ children }: { children: ReactNode }) => <h3 className="m-0 text-[clamp(26px,3vw,36px)] leading-[1.1]" style={{ color: "inherit" }}>{children}</h3>;
function Doors() {
  const { setEspace } = useAppStore.getState();
  const known = useAppStore((s) => s.kyaStorySeen || Object.keys(s.completed).length > 0);
  const [first] = useState(!known);
  const door = "flex flex-col rounded-[26px] p-7 no-underline transition-transform duration-200 hover:-translate-y-1 motion-reduce:transition-none sm:p-9";
  const pill = "mt-7 self-start rounded-full px-6 py-3 text-[16px] font-semibold";
  return (
    <section id="entrer" aria-labelledby="titre-entrer" className="mx-auto max-w-[1200px] scroll-mt-16 px-5 py-24">
      <h2 id="titre-entrer" className="m-0 text-[clamp(30px,4.6vw,54px)] leading-[1.06] tracking-[-0.02em]">Par où <span className="whitespace-nowrap">voulez-vous</span> entrer ?</h2>
      <p className="m-0 mt-3 text-[18px]" style={{ color: "var(--ink-soft)" }}>Chaque espace est séparé. Votre choix est gardé, et vous pourrez en changer.</p>
      <div className="mt-9 grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
        <AppLink to={first ? "kya" : "home"} onClick={() => setEspace("eleve")} className={`${door} lg:row-span-2`} style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
          <span className="mb-8 self-start rounded-full p-4" style={{ background: "var(--paper)" }}><Mascot variant="2d" mood="wave" size={96} interactive={false} /></span>
          <Title>J’apprends à coder</Title>
          <p className="m-0 mt-3 max-w-[44ch] flex-1 text-[17px] leading-relaxed">Avec ta classe ou tout seul. Tu pars de zéro avec Kya, et tu vas jusqu’au certificat. {totalExerciseCount()} exercices, le premier chapitre sans compte.</p>
          <span className={pill} style={{ background: "var(--paper)", color: "var(--ink)" }}>Entrer comme élève</span>
        </AppLink>
        <AppLink to="pro" onClick={() => setEspace("pro")} className={door} style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
          <Title>Je suis professionnel</Title>
          <p className="m-0 mt-3 flex-1 text-[17px] leading-relaxed" style={{ color: "var(--editor-ink-soft)" }}>KyaCode Pro vous forme à l’intelligence artificielle, sans coder : {CORE.length} modules, votre métier, un projet. {PRO_EXERCISES.length} exercices et une attestation.</p>
          <span className={pill} style={{ background: "#7CC4F2", color: "#0B2540" }}>Entrer comme professionnel</span>
        </AppLink>
        <div className="flex flex-col rounded-[26px] border p-7 sm:p-9" style={{ background: "var(--paper)", borderColor: "var(--line-strong)" }}>
          <Title>J’enseigne</Title>
          <p className="m-0 mt-3 flex-1 text-[17px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>Suivez le code de vos élèves en direct, donnez des devoirs et des examens, écrivez vos propres exercices. KyaCode ouvre votre accès et vos classes.</p>
          {cloudEnabled && <button type="button" className={pill} style={{ background: "var(--accent-soft)", color: "var(--accent)" }} onClick={() => void ouvrirPageConnexion()}>Se connecter comme professeur</button>}
        </div>
      </div>
    </section>
  );
}

const QUESTIONS: [q: string, a: string][] = [
  ["Faut-il payer ?", "Non. Le premier chapitre et le premier module professionnel s’ouvrent sans compte. La suite demande un compte, gratuit, pour garder votre progression."],
  ["Faut-il un ordinateur ?", "Non. Tout se fait aussi sur un téléphone, avec une barre de symboles pour écrire du code. KyaCode peut s’installer sur l’écran d’accueil depuis les Réglages."],
  ["Je n’ai jamais codé. C’est pour moi ?", "Oui. Le parcours commence par des consignes en français, avant le moindre mot de Python."],
  ["KyaCode Pro demande-t-il de savoir coder ?", "Non. On y apprend à bien demander, à vérifier une réponse, à protéger les données, à construire un agent et à automatiser une tâche."],
  ["Je n’ai ni école ni classe. Je peux m’inscrire ?", "Oui. Un compte gratuit suffit pour suivre tout le parcours, à votre rythme, jusqu’au certificat. Vous pourrez rejoindre une classe plus tard."],
  ["Comment se passent les stages ?", "En ligne, en télétravail, avec nos entreprises partenaires en France. Les étudiants travaillent depuis chez eux."],
  ["Qui gagne les cadeaux du trimestre ?", "Dans chaque école, les trois élèves qui ont gagné le plus de badges pendant le trimestre : ordinateurs, tablettes, téléphones, t-shirts et pulls, objets connectés."],
  ["Comment une classe rejoint-elle KyaCode ?", "La classe et l’accès du professeur sont créés par KyaCode. Les élèves la rejoignent ensuite avec un code ou en scannant un QR code."],
  ["Que vaut l’attestation ?", "Elle montre un travail accompli, exercice par exercice. Ce n’est pas un diplôme d’État."],
];
function Questions() {
  return (
    <section id="questions" aria-labelledby="titre-questions" className="mx-auto grid max-w-[1200px] scroll-mt-16 grid-cols-1 gap-8 px-5 pb-28 pt-10 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-14">
      <h2 id="titre-questions" className="m-0 text-[clamp(30px,4.6vw,54px)] leading-[1.06] tracking-[-0.02em]">Questions</h2>
      <div>
        {QUESTIONS.map(([q, a]) => (
          <details key={q} className="group border-b" style={{ borderColor: "var(--line-strong)" }}>
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[19px] font-semibold [&::-webkit-details-marker]:hidden">{q.replace(" ?", "\u00a0?")}<span aria-hidden="true" className="text-[26px] font-normal leading-none transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none" style={{ color: "var(--accent)" }}>+</span></summary>
            <p className="m-0 max-w-[64ch] pb-5 text-[17px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

const VIEWS = [{ name: "La tour Nabemba", Sketch: NabembaSketch }, { name: "Le pont de la Corniche", Sketch: CornicheSketch }];
/** Un carrousel de deux croquis de Brazzaville ; chacun se trace en arrivant. Choisir une vue l'arrête. */
function Foot() {
  const box = useRef<HTMLElement>(null);
  const near = useInView(box, { amount: 0.3 });
  const reduced = !!useReducedMotion();
  const [at, setAt] = useState(0);
  const [mine, setMine] = useState(false);
  useEffect(() => {
    if (!near || mine || reduced) return;
    const t = window.setTimeout(() => setAt((at + 1) % VIEWS.length), 9000);
    return () => window.clearTimeout(t);
  }, [near, mine, reduced, at]);
  const { Sketch } = VIEWS[at];
  return (
    <footer ref={box} className="relative overflow-hidden" style={{ background: "var(--paper)" }}>
      <div className="mx-auto max-w-[1200px] px-5 pb-10 pt-12">
        <div aria-hidden="true" className="h-[clamp(240px,40vw,500px)]" style={{ color: "var(--accent)" }}>
          <AnimatePresence mode="wait">
            {near && <motion.div key={at} className="h-full" initial={{ x: reduced ? 0 : 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: reduced ? 0 : -60, opacity: 0 }} transition={{ duration: reduced ? 0 : 0.45 }}><Sketch className="h-full w-full" draw={!reduced} /></motion.div>}
          </AnimatePresence>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-1" role="group" aria-label="Choisir un dessin">
          {VIEWS.map((v, i) => <button key={v.name} type="button" aria-pressed={i === at} onClick={() => { setMine(true); setAt(i); }} className="min-h-11 rounded-full px-4 text-[15.5px] font-semibold transition-colors" style={i === at ? { background: "var(--accent-soft)", color: "var(--accent)" } : { color: "var(--ink-soft)" }}>{v.name}</button>)}
        </div>
      </div>
    </footer>
  );
}
