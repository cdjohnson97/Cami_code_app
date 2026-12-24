"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ouvrirConnexion, ouvrirPageConnexion } from "@/lib/authClient";
import { useLoginGate } from "@/lib/loginGate";
import { ADVANCED, COMMON, CORE, findProModule, JOBS, lockedBy, moduleDone, PRO_EXERCISES, PRO_MODULES, PROJECT, remaining, type ProModule } from "@/lib/pro/course";
import { useResolvedTheme } from "@/lib/theme";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { signOutSafely } from "@/lib/signOut";
import { alertError } from "@/lib/swal";
import { AppLink } from "../AppLink";
import { Mascot } from "../Mascot";
import { card, cardStyle, soft, Text } from "../parts/ui";
import { CopyBox, ExerciseView } from "./ProExercises";
import { PRO_TOOLS } from "@/lib/pro/tools";
import { Cleaner } from "./tools/Cleaner";
import { Prompts } from "./tools/Prompts";
import { TimeSaver } from "./tools/TimeSaver";

const TOOLS: Record<string, () => ReactNode> = { nettoyeur: Cleaner, consignes: Prompts, temps: TimeSaver };

/*
 * KyaCode Pro (/pro) : former des professionnels à l'intelligence artificielle. Espace à part, plein écran, où l'on vouvoie.
 * Les modules s'ouvrent l'un après l'autre (lockedBy) ; le premier se fait sans compte, les autres en demandent un.
 * La barre du haut et la liste des modules restent en place pendant le défilement.
 */
export function ProPage({ page }: { page?: string }) {
  const mod = findProModule(page);
  const Tool = page ? TOOLS[page] : undefined;
  return (
    <div className="flex min-h-dvh w-full flex-col">
      <TopBar page={page} />
      <div className="flex w-full flex-1">
        <aside className="no-print sticky hidden w-[292px] shrink-0 self-start overflow-y-auto border-r lg:block" style={{ top: BAR, height: `calc(100dvh - ${BAR}px)`, borderColor: "var(--line)", background: "var(--paper)" }}>
          <ModuleNav page={page} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="mx-auto w-full max-w-[920px] px-5 pb-24 pt-8 sm:pt-12 lg:px-10 print:p-0">
            {mod ? <Gate mod={mod}><Module key={mod.id} mod={mod} /></Gate> : Tool ? <Tool /> : page === "certificat" ? <Attestation /> : <Home />}
          </main>
          <Footer />
        </div>
      </div>
    </div>
  );
}

/** Hauteur de la barre du haut : la liste des modules et les ancres se calent dessous. */
const BAR = 60;

/** La liste des modules : à gauche sur ordinateur, dans un volet sur téléphone. */
function ModuleNav({ page, onNavigate }: { page?: string; onNavigate?: () => void }) {
  const completed = useAppStore((s) => s.completed);
  const done = PRO_EXERCISES.filter((e) => completed[e.id]).length;
  const item = (m: ProModule, n?: number) => {
    const lock = lockedBy(m, completed);
    const all = moduleDone(m, completed);
    const here = page === m.id;
    const inside = (
      <>
        <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-semibold" style={all ? { background: "var(--success-soft)", color: "var(--success-ink)" } : here ? { background: "var(--accent)", color: "var(--accent-ink)" } : { boxShadow: "inset 0 0 0 1.5px var(--line-strong)" }}>
          {all ? "✓" : lock ? "🔒" : (n ?? "")}
        </span>
        <span className="min-w-0 flex-1 leading-snug">{m.title}</span>
        {!all && !lock && doneIn(m, completed) > 0 && <span className="text-[13px]" style={soft}>{doneIn(m, completed)}/{m.exercises.length}</span>}
      </>
    );
    const cls = "flex min-h-11 items-center gap-3 rounded-[10px] px-2.5 py-1.5 text-[15px] no-underline";
    return (
      <li key={m.id}>
        {lock ? (
          <span className={cls} style={{ color: "var(--ink-faint)" }} title={`À terminer avant : ${lock.title}`}>{inside}<span className="sr-only">, verrouillé : terminez d’abord {lock.title}</span></span>
        ) : (
          <AppLink to={`pro/${m.id}`} onNavigate={onNavigate} aria-current={here ? "page" : undefined} className={`${cls} hover:bg-[var(--accent-soft)]`} style={{ color: "var(--ink)", background: here ? "var(--accent-soft)" : undefined, fontWeight: here ? 600 : undefined }}>{inside}</AppLink>
        )}
      </li>
    );
  };
  const group = (title: string, items: ReactNode) => (
    <section className="mt-5">
      <h2 className="m-0 px-2.5 text-[14px]" style={soft}>{title}</h2>
      <ul className="m-0 mt-1 list-none p-0">{items}</ul>
    </section>
  );
  const pct = Math.round((100 * done) / PRO_EXERCISES.length);
  return (
    <nav aria-label="Modules" className="px-3 pb-8 pt-5">
      <AppLink to="pro" onNavigate={onNavigate} aria-current={page ? undefined : "page"} className="block rounded-[10px] px-2.5 py-2 no-underline hover:bg-[var(--accent-soft)]" style={{ color: "var(--ink)" }}>
        <span className="flex items-baseline justify-between gap-2"><b className="text-[15.5px]">Ma formation</b><span className="text-[14px]" style={soft}>{done} sur {PRO_EXERCISES.length}</span></span>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full" style={{ background: "var(--line)" }}><span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: "var(--success)" }} /></span>
      </AppLink>
      {group("Mes outils", PRO_TOOLS.map((t) => (
        <li key={t.id}><AppLink to={`pro/${t.id}`} onNavigate={onNavigate} aria-current={page === t.id ? "page" : undefined} className="flex min-h-11 items-center gap-3 rounded-[10px] px-2.5 py-1.5 text-[15px] no-underline hover:bg-[var(--accent-soft)]" style={{ color: "var(--ink)", background: page === t.id ? "var(--accent-soft)" : undefined, fontWeight: page === t.id ? 600 : undefined }}><span aria-hidden="true" className="grid h-7 w-7 place-items-center">{t.icon}</span>{t.title}</AppLink></li>
      )))}
      {group("Les six bases", COMMON.map((m, i) => item(m, i + 1)))}
      {group("Agents et automatisation", ADVANCED.map((m, i) => item(m, COMMON.length + i + 1)))}
      {group("Votre métier", JOBS.map((m) => item(m)))}
      {group("Pour terminer", <>
        {item(PROJECT)}
        <li><AppLink to="pro/certificat" onNavigate={onNavigate} aria-current={page === "certificat" ? "page" : undefined} className="flex min-h-11 items-center gap-3 rounded-[10px] px-2.5 py-1.5 text-[15px] no-underline hover:bg-[var(--accent-soft)]" style={{ color: "var(--ink)", background: page === "certificat" ? "var(--accent-soft)" : undefined }}><span aria-hidden="true" className="grid h-7 w-7 place-items-center">🎓</span>Mon attestation</AppLink></li>
      </>)}
    </nav>
  );
}

/** Téléphone et tablette : la même liste, dans un volet (<dialog> natif : Échap et retour du focus compris). */
function ModuleDrawer({ page }: { page?: string }) {
  const box = useRef<HTMLDialogElement>(null);
  const close = () => box.current?.close();
  return (
    <>
      <button type="button" className="grid h-11 w-11 place-items-center rounded-[10px] lg:hidden" aria-label="Ouvrir la liste des modules" onClick={() => box.current?.showModal()}>
        <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10" /></svg>
      </button>
      <dialog ref={box} aria-label="Modules" className="pro-drawer m-0 h-dvh max-h-none w-[min(330px,88vw)] max-w-none overflow-y-auto border-0 p-0" style={{ background: "var(--paper)", color: "var(--ink)" }} onClick={(e) => e.target === box.current && close()}>
        <div className="flex justify-end px-3 pt-2"><button type="button" className="grid h-11 w-11 place-items-center rounded-[10px] text-[20px]" aria-label="Fermer la liste" onClick={close}>✕</button></div>
        <div className="-mt-6"><ModuleNav page={page} onNavigate={close} /></div>
      </dialog>
    </>
  );
}

function Footer() {
  const user = useAuthStore((s) => s.user);
  const [leaving, setLeaving] = useState(false);
  const leave = async () => {
    setLeaving(true);
    if (await signOutSafely()) return;
    setLeaving(false);
    void alertError("Votre progression n’a pas pu être enregistrée. Vérifiez votre connexion internet, puis recommencez.");
  };
  return (
    <footer className="no-print mt-auto border-t" style={{ borderColor: "var(--line)" }}>
      <div className="mx-auto flex max-w-[920px] flex-wrap items-center gap-x-5 gap-y-2 px-5 py-5 text-[14.5px]" style={soft}>
        <AppLink to="bienvenue" style={{ color: "var(--accent)" }}>Changer d’espace</AppLink>
        {user && <span className="min-w-0 [overflow-wrap:anywhere] sm:ml-auto">{user.email ?? user.name}</span>}
        {user && <button className="underline underline-offset-2" disabled={leaving} onClick={() => void leave()}>{leaving ? "Déconnexion…" : "Se déconnecter"}</button>}
      </div>
    </footer>
  );
}

function TopBar({ page }: { page?: string }) {
  const { signedOut } = useLoginGate();
  const dark = useResolvedTheme(useAppStore((s) => s.theme)) === "dark";
  const setTheme = useAppStore((s) => s.setTheme);
  return (
    <header className="no-print sticky top-0 z-30 border-b" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
      <div className="flex items-center gap-2 px-3 lg:px-5" style={{ height: BAR - 1 }}>
        <ModuleDrawer page={page} />
        <AppLink to="pro" className="mr-auto font-display text-[20px] font-semibold no-underline" style={{ color: "var(--ink)" }}>KyaCode Pro</AppLink>
        {signedOut && <button className="btn-ghost btn-sm" onClick={() => void ouvrirPageConnexion(window.location.pathname)}>Se connecter</button>}
        <ThemeButton dark={dark} onToggle={() => setTheme(dark ? "light" : "dark")} />
      </div>
    </header>
  );
}

/** ☀️ ou 🌙 : le thème vers lequel on passe. */
export function ThemeButton({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
  const reduced = useReducedMotion();
  const name = dark ? "Passer au thème clair" : "Passer au thème sombre";
  return (
    <button type="button" onClick={onToggle} aria-label={name} title={name} className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full text-[20px] hover:bg-[var(--accent-soft)]">
      <motion.span key={dark ? "sun" : "moon"} aria-hidden="true" initial={reduced ? false : { rotate: -70, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 18 }}>{dark ? "☀️" : "🌙"}</motion.span>
    </button>
  );
}

const doneIn = (m: ProModule, completed: Record<string, boolean>) => m.exercises.filter((e) => completed[e.id]).length;

function Home() {
  const completed = useAppStore((s) => s.completed);
  const started = PRO_EXERCISES.some((e) => completed[e.id]);
  const left = remaining(completed);
  const next = [...CORE, PROJECT].find((m) => !moduleDone(m, completed)) ?? PROJECT;
  return (
    <>
      <section className="flex items-end gap-6">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 max-w-[18ch] text-[clamp(32px,6vw,52px)] leading-[1.08]">L’intelligence artificielle, au travail</h1>
          <p className="m-0 mt-4 max-w-[58ch] text-[17px] leading-relaxed" style={soft}>
            Apprenez à bien demander, à vérifier, à construire des agents et à automatiser vos tâches. Des exercices courts, sans une ligne de code.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {left.length ? <AppLink to={`pro/${next.id}`} className="btn-primary">{started ? `Continuer : ${next.title}` : "Commencer la formation"}</AppLink> : <AppLink to="pro/certificat" className="btn-primary">Voir mon attestation</AppLink>}
            <span className="text-[14.5px]" style={soft}>{started ? "Votre progression est gardée." : "Le premier module se fait sans compte."}</span>
          </div>
        </div>
        <div className="hidden shrink-0 sm:block"><Mascot mood="wave" size={72} interactive={false} /></div>
      </section>

      <h2 className="m-0 pt-14 text-[24px]">Mes outils</h2>
      <p className="m-0 mt-1" style={soft}>Pour votre vrai travail, dès maintenant.</p>
      <ul className="m-0 mt-4 list-none p-0">
        {PRO_TOOLS.map((t) => (
          <li key={t.id} className="border-t last:border-b" style={{ borderColor: "var(--line-strong)" }}>
            <AppLink to={`pro/${t.id}`} className="flex items-center gap-4 py-3.5 no-underline" style={{ color: "var(--ink)" }}>
              <span aria-hidden="true" className="w-6 shrink-0 text-[21px]">{t.icon}</span>
              <span className="min-w-0 flex-1"><b className="block text-[17px]">{t.title}</b><span className="block text-[15px] leading-snug" style={soft}>{t.goal}</span></span>
            </AppLink>
          </li>
        ))}
      </ul>

      <h2 className="m-0 pt-12 text-[24px]">Les six bases</h2>
      <p className="m-0 mt-1" style={soft}>Pour tous les métiers. Chaque module ouvre le suivant.</p>
      <ol className="m-0 mt-4 list-none p-0">
        {COMMON.map((m, i) => <Row key={m.id} mod={m} n={i + 1} completed={completed} />)}
      </ol>

      <h2 className="m-0 pt-12 text-[24px]">Agents et automatisation</h2>
      <p className="m-0 mt-1" style={soft}>Quand vous savez demander et vérifier, déléguez.</p>
      <ol className="m-0 mt-4 list-none p-0">
        {ADVANCED.map((m, i) => <Row key={m.id} mod={m} n={COMMON.length + i + 1} completed={completed} />)}
      </ol>

      <h2 className="m-0 pt-12 text-[24px]">Votre métier</h2>
      <p className="m-0 mt-1" style={soft}>Choisissez-en un quand les huit modules sont terminés.</p>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {JOBS.map((m) => (
          <MaybeLink key={m.id} mod={m} completed={completed} className={`${card} block p-5 no-underline`} style={cardStyle}>
            <b className="block text-[17px]">{m.title}</b>
            <span className="mt-1 block text-[15px] leading-snug" style={soft}>{m.goal}</span>
            <Status mod={m} completed={completed} />
          </MaybeLink>
        ))}
      </div>

      <h2 className="m-0 pt-12 text-[24px]">Pour terminer</h2>
      <ol className="m-0 mt-4 list-none p-0"><Row mod={PROJECT} completed={completed} /></ol>
      <p className="m-0 mt-5 max-w-[62ch] text-[15.5px] leading-relaxed">
        {left.length ? <>Votre attestation s’ouvre quand les huit modules, un métier et le projet sont terminés. <AppLink to="pro/certificat" style={{ color: "var(--accent)" }}>Voir ce qu’il reste</AppLink></> : "Tout est terminé. Félicitations !"}
      </p>
    </>
  );
}

function Row({ mod, n, completed }: { mod: ProModule; n?: number; completed: Record<string, boolean> }) {
  return (
    <li className="border-t last:border-b" style={{ borderColor: "var(--line-strong)" }}>
      <MaybeLink mod={mod} completed={completed} className="flex items-baseline gap-4 py-4 no-underline">
        {n && <span className="w-6 shrink-0 font-display text-[20px]" style={{ color: "var(--accent)" }}>{n}</span>}
        <span className="min-w-0 flex-1">
          <b className="block text-[17px]">{mod.title}</b>
          <span className="block text-[15px] leading-snug" style={soft}>{mod.goal}</span>
        </span>
        <span className="shrink-0 text-right"><Status mod={mod} completed={completed} /></span>
      </MaybeLink>
    </li>
  );
}

/** Un lien vers le module, ou un simple bloc tant qu'il est verrouillé. */
function MaybeLink({ mod, completed, className, style, children }: { mod: ProModule; completed: Record<string, boolean>; className: string; style?: React.CSSProperties; children: ReactNode }) {
  return lockedBy(mod, completed) ? (
    <div className={className} style={{ ...style, color: "var(--ink-soft)" }}>{children}</div>
  ) : (
    <AppLink to={`pro/${mod.id}`} className={className} style={{ ...style, color: "var(--ink)" }}>{children}</AppLink>
  );
}

function Status({ mod, completed }: { mod: ProModule; completed: Record<string, boolean> }) {
  const n = doneIn(mod, completed);
  const all = n === mod.exercises.length;
  if (lockedBy(mod, completed)) return <span className="mt-2 block text-[14px]" style={soft}><span aria-hidden="true">🔒</span> Verrouillé</span>;
  return <span className="mt-2 block text-[14px]" style={all ? { color: "var(--success)", fontWeight: 600 } : soft}>{all ? "✓ Terminé" : n ? `${n} sur ${mod.exercises.length}` : `${mod.minutes} min`}</span>;
}

function Gate({ mod, children }: { mod: ProModule; children: ReactNode }) {
  const { signedOut } = useLoginGate();
  const lock = lockedBy(mod, useAppStore((s) => s.completed));
  if (lock) {
    return (
      <section className={`${card} mx-auto max-w-[560px] p-6 sm:p-8`} style={cardStyle}>
        <p className="m-0 text-[34px] leading-none" aria-hidden="true">🔒</p>
        <h1 className="m-0 pt-3 text-[25px] leading-snug">« {mod.title} » s’ouvrira bientôt</h1>
        <p className="m-0 mt-3 text-[16px] leading-relaxed" style={soft}>Terminez d’abord : <b style={{ color: "var(--ink)" }}>{lock.title}</b>. Chaque module prépare le suivant.</p>
        <AppLink to={lock.to} className="btn-primary mt-5">{lock.to === "pro" ? "Choisir un métier" : "Y aller"}</AppLink>
      </section>
    );
  }
  if (mod.id === COMMON[0].id || signedOut === false) return children;
  if (signedOut === null) return <p role="status" style={soft}>Chargement…</p>;
  const here = `/pro/${mod.id}`;
  return (
    <section className={`${card} mx-auto max-w-[560px] p-6 sm:p-8`} style={cardStyle}>
      <h1 className="m-0 text-[25px] leading-snug">Connectez-vous pour ouvrir « {mod.title} »</h1>
      <p className="m-0 mt-3 text-[16px] leading-relaxed" style={soft}>Le compte est gratuit. Il garde votre progression et votre attestation sur tous vos appareils. Ce que vous avez déjà fait ici est conservé.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => void ouvrirConnexion(here)}>Continuer avec Google</button>
        <button className="btn-ghost" onClick={() => void ouvrirPageConnexion(here)}>Utiliser un email</button>
      </div>
    </section>
  );
}

function Module({ mod }: { mod: ProModule }) {
  const completed = useAppStore((s) => s.completed);
  const goTo = useAppStore((s) => s.goTo);
  const [step, setStep] = useState(() => Math.max(0, mod.exercises.findIndex((e) => !completed[e.id])));
  const ex = mod.exercises[step];
  const [real, setReal] = useState(() => moduleDone(mod, completed));
  const [jump, setJump] = useState(0); // « Essayer pour de vrai » : déplie puis descend
  useEffect(() => {
    if (jump) document.getElementById("pour-de-vrai")?.scrollIntoView({ block: "start" });
  }, [jump]);
  const finished = moduleDone(mod, completed);
  const last = step === mod.exercises.length - 1;
  // Après un module commun : le suivant, puis le choix du métier ; après un métier : le projet ; après le projet : l'attestation.
  const base = CORE.indexOf(mod);
  const after = base >= 0 && base < CORE.length - 1 ? { to: `pro/${CORE[base + 1].id}`, label: `Module suivant : ${CORE[base + 1].title}` } : base >= 0 ? { to: "pro", label: "Choisir votre métier" } : mod === PROJECT ? { to: "pro/certificat", label: "Voir mon attestation" } : { to: "pro/projet", label: "Passer au projet" };
  const show = (i: number) => {
    setStep(i);
    document.getElementById("exercices")?.scrollIntoView({ block: "start" });
  };
  const next = () => {
    const todo = mod.exercises.findIndex((e, i) => i > step && !completed[e.id]);
    const any = todo >= 0 ? todo : mod.exercises.findIndex((e) => !completed[e.id]);
    if (any >= 0) show(any);
    else if (!last) show(step + 1);
    else {
      setReal(true);
      setJump((n) => n + 1);
    }
  };
  return (
    <>
      <AppLink to="pro" className="text-[15px] no-underline" style={{ color: "var(--accent)" }}>← Tous les modules</AppLink>
      <h1 className="m-0 pt-3 text-[clamp(28px,5vw,40px)] leading-tight">{mod.title}</h1>
      <p className="m-0 mt-1 text-[17px]" style={soft}>{mod.goal}</p>

      <div className="mt-6 max-w-[68ch] text-[17px] leading-relaxed">
        {mod.lesson.map((t) => <p key={t} className="m-0 mt-3"><Text>{t}</Text></p>)}
      </div>
      <dl className="m-0 mt-5 grid max-w-[76ch] grid-cols-1 gap-x-6 text-[15.5px] leading-relaxed sm:grid-cols-[auto_1fr] sm:gap-y-2">
        {mod.points.map(([what, how]) => (
          <div key={what} className="contents">
            <dt className="font-semibold">{what}</dt>
            <dd className="m-0 mb-2 sm:mb-0" style={soft}><Text>{how}</Text></dd>
          </div>
        ))}
      </dl>

      <div id="exercices" className="mt-9 scroll-mt-20">
        {mod.exercises.length > 1 && (
          <nav aria-label="Exercices" className="mb-3 flex flex-wrap gap-2">
            {mod.exercises.map((e, i) => (
              <button key={e.id} onClick={() => show(i)} aria-current={i === step ? "step" : undefined} aria-label={`Exercice ${i + 1} : ${e.title}${completed[e.id] ? " (réussi)" : ""}`} className="h-10 w-10 rounded-full border text-[15px] font-semibold" style={i === step ? { background: "var(--accent)", borderColor: "var(--accent)", color: "var(--accent-ink)" } : completed[e.id] ? { background: "var(--success-soft)", borderColor: "transparent", color: "var(--success-ink)" } : { background: "var(--paper)", borderColor: "var(--line-strong)" }}>
                {completed[e.id] && i !== step ? "✓" : i + 1}
              </button>
            ))}
          </nav>
        )}
        <ExerciseView key={ex.id} id={ex.id} onNext={next} nextLabel={last && finished ? "Essayer pour de vrai" : "Exercice suivant"} />
      </div>

      <ForReal mod={mod} open={real} onToggle={() => setReal(!real)} />
      {finished && <button className="btn-primary mt-8" onClick={() => goTo(after.to)}>{after.label}</button>}
    </>
  );
}

/** « Essayez pour de vrai » : se plie et se déplie, ouvert tout seul une fois le module terminé. */
function ForReal({ mod, open, onToggle }: { mod: ProModule; open: boolean; onToggle: () => void }) {
  const reduced = !!useReducedMotion();
  return (
    <section id="pour-de-vrai" className="mt-10 scroll-mt-20 overflow-hidden rounded-[20px]" style={{ background: "var(--accent-soft)" }}>
      <h2 className="m-0 text-[21px]">
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls="pour-de-vrai-corps" className="flex w-full items-center gap-4 px-5 py-4 text-left sm:px-7 sm:py-5">
          <span aria-hidden="true" className="text-[30px] leading-none">🧪</span>
          <span className="min-w-0 flex-1 leading-snug">
            Essayez pour de vrai
            <span className="block font-body text-[15px] font-normal" style={soft}>Une demande prête à copier dans votre outil</span>
          </span>
          <motion.svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" initial={false} animate={{ rotate: open ? 180 : 0 }} transition={{ duration: reduced ? 0 : 0.25 }}><path d="M6 9l6 6 6-6" /></motion.svg>
        </button>
      </h2>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id="pour-de-vrai-corps" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: reduced ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}>
            <div className="px-5 pb-6 sm:px-7">
              <p className="m-0 mb-4 max-w-[68ch] text-[16px] leading-relaxed"><Text>{mod.real.text}</Text> Ne donnez aucune donnée privée.</p>
              <CopyBox text={mod.real.prompt} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

const NAME_KEY = "pro-nom";

function Attestation() {
  const completed = useAppStore((s) => s.completed);
  const at = useAppStore((s) => s.completedAt);
  const typed = useAppStore((s) => s.code[NAME_KEY]);
  const first = useAppStore((s) => s.name);
  const family = useAppStore((s) => s.lastName);
  const saveCode = useAppStore((s) => s.saveCode);
  const left = remaining(completed);
  if (left.length) {
    return (
      <section className="max-w-[60ch]">
        <h1 className="m-0 text-[clamp(28px,5vw,40px)] leading-tight">Votre attestation vous attend</h1>
        <p className="m-0 mt-3 text-[17px]" style={soft}>Il vous reste à terminer :</p>
        <ul className="m-0 mt-2 pl-5 text-[17px] leading-loose">{left.map((t) => <li key={t}>{t}</li>)}</ul>
        <AppLink to="pro" className="btn-primary mt-6">Retour aux modules</AppLink>
      </section>
    );
  }
  const name = typed ?? [first, family].filter(Boolean).join(" ");
  const jobs = JOBS.filter((j) => moduleDone(j, completed)).map((j) => j.title);
  const needed = [...CORE, PROJECT, ...JOBS.filter((j) => moduleDone(j, completed))].flatMap((m) => m.exercises);
  const date = Math.max(0, ...needed.map((e) => at[e.id] ?? 0)); // 0 : date inconnue
  return (
    <>
      <div className="no-print mb-6 flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-[15px] font-semibold">
          Nom sur l’attestation
          <input value={name} maxLength={60} onChange={(e) => saveCode(NAME_KEY, e.target.value)} className="w-full rounded-[10px] border px-3 py-2.5 text-[16px] font-normal" style={{ background: "var(--paper)", borderColor: "var(--line-strong)", color: "var(--ink)" }} />
        </label>
        <button className="btn-primary" disabled={!name.trim()} onClick={() => window.print()}>Imprimer ou enregistrer en PDF</button>
      </div>
      {/* Couleurs fixes : la même feuille à l'écran, en thème sombre et sur papier. */}
      <article className="px-6 py-10 text-center sm:px-14 sm:py-14" style={{ background: "#FFFFFF", color: "#10233A", border: "1px solid #014F86", outline: "5px solid #014F86", outlineOffset: "-12px", printColorAdjust: "exact" }}>
        <p className="m-0 font-display text-[20px] font-semibold" style={{ color: "#014F86" }}>KyaCode Pro</p>
        <h1 className="m-0 pt-6 text-[clamp(26px,5vw,40px)] leading-tight" style={{ color: "#10233A" }}>Attestation de réussite</h1>
        <p className="m-0 mt-6 text-[16px]">décernée à</p>
        <p className="m-0 mt-1 font-display text-[clamp(24px,5vw,36px)] font-semibold [overflow-wrap:anywhere]">{name.trim() || "Votre nom"}</p>
        <p className="mx-auto mb-0 mt-5 max-w-[52ch] text-[16px] leading-relaxed">pour avoir terminé la formation « L’intelligence artificielle, au travail » : bien demander, écrire, travailler sur des documents, vérifier, protéger les données, construire un agent et automatiser.</p>
        <p className="m-0 mt-4 text-[16px]">{jobs.length > 1 ? "Métiers" : "Métier"} : <b>{jobs.join(", ")}</b></p>
        {date > 0 && <p className="m-0 mt-8 text-[15px]">Le {new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</p>}
      </article>
      <p className="no-print m-0 mt-4 text-[14.5px]" style={soft}>{PRO_MODULES.filter((m) => moduleDone(m, completed)).length} modules terminés. Cette attestation montre un travail accompli ; ce n’est pas un diplôme d’État.</p>
    </>
  );
}
