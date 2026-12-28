"use client";

import { StudentBell } from "@/components/class/StudentBell";
import { ClassMenuLink } from "@/components/class/ClassHome";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { cloudEnabled } from "@/lib/cloud/config";
import { signOutSafely } from "@/lib/signOut";
import { ALL_PARTS, chapterDone, isChapterUnlocked, totalExerciseCount, completedCount } from "@/lib/progress";
import { BADGES } from "@/lib/progress";
import type { Chapter } from "@/lib/types";
import { AppLink } from "./AppLink";
import { Ring, Unfold } from "./Unfold";
import { PART_META } from "@/lib/partMeta";
import { useResolvedTheme } from "@/lib/theme";
import { useLoginGate } from "@/lib/loginGate";

const NAV_ITEMS: { id: string; icon: string; label: string }[] = [
  { id: "kya", icon: "🤖", label: "L'histoire de Kya" },
  { id: "atelier", icon: "🎨", label: "L'atelier de Kya" },
  { id: "carte", icon: "🗺️", label: "Carte du voyage" },
  { id: "glossaire", icon: "📖", label: "Glossaire" },
  { id: "stats", icon: "📊", label: "Mes statistiques" },
  { id: "sandbox", icon: "🧪", label: "Bac à sable" },
  { id: "vrai-linux", icon: "🐧", label: "Un vrai Linux" },
  { id: "guide", icon: "⌨️", label: "Guide : éditeur et VS Code" },
  { id: "certificat", icon: "🎓", label: "Certificat" },
  { id: "reglages", icon: "⚙️", label: "Réglages" },
];

/** Door + arrow leaving it: the usual "log out" glyph, drawn inline to follow the text color. */
function LogoutIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
      <path d="M10 16l4-4-4-4" />
      <path d="M14 12H4" />
    </svg>
  );
}

/** Sign-out row at the bottom of the side navigation — only for a signed-in learner. */
function SignOutItem({ onNavigate }: { onNavigate?: () => void }) {
  const user = useAuthStore((s) => s.user);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");

  if (!cloudEnabled || !user) return null;

  async function handleSignOut() {
    setState("saving");
    const ok = await signOutSafely();
    if (!ok) {
      setState("failed");
      return;
    }
    onNavigate?.();
  }

  return (
    <div className="flex flex-col gap-0.5 pt-2 mt-1 border-t" style={{ borderColor: "var(--line)" }}>
      <button
        type="button"
        onClick={() => void handleSignOut()}
        disabled={state === "saving"}
        title="Se déconnecter"
        className="flex items-center gap-2.5 w-full text-left px-2 py-2 rounded-[9px] text-[14.5px] cursor-pointer"
        style={{ color: state === "failed" ? "var(--error)" : "var(--ink-soft)", background: "none" }}
      >
        <span className="w-5 flex justify-center">
          <LogoutIcon />
        </span>
        <span>{state === "saving" ? "Déconnexion…" : "Se déconnecter"}</span>
      </button>
      {state === "failed" && (
        <p className="px-2 pb-1 text-xs leading-snug" style={{ color: "var(--error)" }}>
          Sauvegarde impossible. Réessaie quand le réseau revient.
        </p>
      )}
    </div>
  );
}

/** Un grand bloc du menu, qu'on replie d'un clic. Le choix est retenu sur l'appareil. */
function MenuGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const key = `cami_menu_${id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== "0";
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(key, open ? "0" : "1");
    } catch {} // stockage refusé : le menu marche quand même
  };
  return (
    <div className="flex-none border-t pt-2" style={{ borderColor: "var(--line)" }}>
      <button type="button" aria-expanded={open} aria-controls={key} onClick={toggle} className="flex w-full items-center justify-between rounded-[9px] px-2 py-2 text-left text-[13px] font-semibold hover:bg-[var(--accent-soft)]" style={{ color: "var(--ink-soft)" }}>
        {title}
        <span aria-hidden="true" className="text-[16px] leading-none transition-transform duration-200" style={{ transform: open ? "rotate(90deg)" : "none" }}>›</span>
      </button>
      <div id={key}><Unfold open={open} className="pt-1">{children}</Unfold></div>
    </div>
  );
}

/** La partie de la page affichée ; ailleurs, celle où l'élève s'est arrêté·e, sinon la première pas finie. */
function useCurrentPart(): { here: string | undefined; current: string } {
  const route = useAppStore((s) => s.route);
  const completed = useAppStore((s) => s.completed);
  const last = useAppStore((s) => s.lastPlace?.chapterId);
  const chapterId = route.view === "chapter" ? route.chapterId : route.partChapter;
  const partOf = (id?: string) => ALL_PARTS.find((p) => p.chapters.some((c: Chapter) => c.id === id))?.id;
  const here = partOf(chapterId) ?? ALL_PARTS.find((p) => p.id === route.view)?.id;
  const next = ALL_PARTS.find((p) => p.chapters.some((c: Chapter) => !chapterDone(c, completed)));
  return { here, current: here ?? partOf(last) ?? (next ?? ALL_PARTS[0]).id };
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const route = useAppStore((s) => s.route);
  const completed = useAppStore((s) => s.completed);
  const earnedBadges = useAppStore((s) => s.earnedBadges);
  const streak = useAppStore((s) => s.streak);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const gate = useLoginGate();

  // Une seule partie ouverte à la fois : le menu reste court. Aller dans une autre partie l'ouvre toute seule.
  const { here, current } = useCurrentPart();
  const [open, setOpen] = useState<string | null>(current);
  const [seen, setSeen] = useState(here);
  if (here !== seen) {
    setSeen(here);
    if (here) setOpen(here);
  }

  // Le chapitre affiché reste visible dans le menu (on ne fait défiler que le menu, jamais la page).
  const reduced = !!useReducedMotion();
  const list = useRef<HTMLElement>(null);
  const activeId = route.view === "chapter" ? route.chapterId : route.partChapter;
  useEffect(() => {
    const t = window.setTimeout(() => {
      const row = list.current?.querySelector('[aria-current="page"]');
      const menu = list.current?.closest("aside");
      if (!row || !menu) return;
      const a = row.getBoundingClientRect(), b = menu.getBoundingClientRect();
      if (a.top < b.top + 60 || a.bottom > b.bottom - 60) menu.scrollBy({ top: a.top - b.top - b.height / 2, behavior: reduced ? "auto" : "smooth" });
    }, 420); // une fois la partie déroulée
    return () => window.clearTimeout(t);
  }, [activeId, reduced]);

  const total = totalExerciseCount();
  const done = completedCount(completed);
  const pct = total ? Math.round((done / total) * 100) : 0;

  return (
    <>
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 24 }}
        className="flex-none flex items-baseline gap-2 px-1 pt-1 pb-1.5 no-underline text-left cursor-pointer"
      >
        <AppLink
          to="home"
          onNavigate={onNavigate}
          aria-current={route.view === "home" ? "page" : undefined}
          className="flex items-baseline gap-2 px-1 pt-1 pb-1.5 no-underline text-left cursor-pointer"
        >
          <span className="font-mono text-[13px] font-semibold rounded-[6px] border-[1.5px] px-1.5 py-px" style={{ color: "var(--accent)", borderColor: "var(--accent)" }}>{"</>"}</span>
          <span className="font-display text-[19px] font-semibold" style={{ color: "var(--ink)" }}>Kya<span style={{ color: "var(--accent)" }}>Code</span></span>
        </AppLink>
      </motion.div>

      <div className="flex-none rounded-xl border px-3.5 py-3" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
        <div className="flex justify-between text-[12.5px] mb-1.5" style={{ color: "var(--ink-soft)" }}>
          <span>Progression</span><span>{done}/{total}</span>
        </div>
        <div className="h-[7px] rounded-full overflow-hidden" style={{ background: "var(--line)" }}>
          <motion.div className="h-full rounded-full" style={{ background: "var(--accent)" }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5, ease: "easeOut" }} />
        </div>
      </div>

      <div className="flex-none flex items-center justify-between px-1 text-xs" style={{ color: "var(--ink-soft)" }}>
        <span>{streak > 0 ? `🔥 ${streak} jour${streak > 1 ? "s" : ""} de suite` : "Bienvenue !"}</span>
        <AppLink
          to="badges"
          onNavigate={onNavigate}
          aria-current={route.view === "badges" ? "page" : undefined}
          className="flex items-center gap-1.5 no-underline font-semibold px-1.5 py-0.5 rounded-md cursor-pointer"
          style={route.view === "badges" ? { color: "var(--accent)", background: "var(--accent-soft)" } : { color: "var(--ink-soft)" }}
        >
          🏅 {Object.keys(earnedBadges).length}/{BADGES.length}
        </AppLink>
      </div>

      <div className="flex-none flex gap-[3px] rounded-[10px] border p-1" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
        {(["auto", "light", "dark"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTheme(t)}
            className="flex-1 rounded-[7px] py-1.5 text-[11px] font-semibold cursor-pointer"
            style={theme === t ? { background: "var(--accent-soft)", color: "var(--accent)" } : { color: "var(--ink-faint)", background: "none" }}
          >
            {t === "auto" ? "🖥 Auto" : t === "light" ? "☀️ Clair" : "🌙 Sombre"}
          </button>
        ))}
      </div>

      <MenuGroup id="parcours" title="Le parcours">
      <nav ref={list} aria-label="Les parties du parcours" className="flex-none flex flex-col gap-1">
        {ALL_PARTS.map((phase, pi) => {
          const expanded = open === phase.id;
          const { icon, color, soft } = PART_META[phase.id];
          const chaptersDone = phase.chapters.filter((c: Chapter) => chapterDone(c, completed)).length;
          const finished = chaptersDone === phase.chapters.length;
          const exercises = phase.chapters.flatMap((c: Chapter) => c.exercises);
          return (
            <div key={phase.id} className="rounded-[13px] transition-colors duration-300" style={{ background: expanded ? soft : "transparent" }}>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`menu-${phase.id}`}
                onClick={() => setOpen(expanded ? null : phase.id)}
                className="group flex w-full items-center gap-2.5 rounded-[13px] px-1.5 py-1 text-left text-[14.5px] font-semibold hover:bg-[var(--accent-soft)]"
                style={{ color: "var(--ink)" }}
              >
                <span className="transition-transform duration-200 motion-safe:group-hover:scale-110">
                  <Ring value={exercises.filter((e) => completed[e.id]).length / exercises.length} size={30} color={finished ? "var(--success)" : color}>
                    <span className="text-[14px]">{icon}</span>
                  </Ring>
                </span>
                <span className="min-w-0 flex-1 truncate" title={phase.label}>{pi + 1}. {phase.shortLabel}</span>
                <span className="flex-none text-[12px] font-medium" style={{ color: finished ? "var(--success)" : "var(--ink-soft)" }}>
                  {finished ? "✓" : `${chaptersDone}/${phase.chapters.length}`}
                  <span className="sr-only"> {finished ? "partie terminée" : "chapitres terminés"}</span>
                </span>
                <span aria-hidden="true" className="w-3 flex-none text-center text-[15px] leading-none transition-transform duration-300" style={{ transform: expanded ? "rotate(90deg)" : "none", color: "var(--ink-soft)" }}>›</span>
              </button>
              <div id={`menu-${phase.id}`}>
                <Unfold open={expanded} className="px-1.5 pb-2 pt-1">
                  {phase.chapters.map((ch: Chapter, ci: number) => {
                    const active = activeId === ch.id;
                    const count = ch.exercises.length;
                    const passed = ch.exercises.filter((e) => completed[e.id]).length;
                    const unlocked = isChapterUnlocked(ch.id, completed);
                    const className = "relative flex w-full items-start gap-2.5 rounded-[10px] px-1 py-[7px] text-left text-[14px] leading-snug no-underline";
                    const content = (
                      <>
                        {/* le rail d'un chapitre au suivant : il se remplit quand le chapitre est fini */}
                        {ci < phase.chapters.length - 1 && (
                          <span aria-hidden="true" className="absolute -bottom-[7px] left-[14px] top-[31px] w-[2px]" style={{ background: "var(--line-strong)" }}>
                            <motion.span className="block h-full w-full origin-top" style={{ background: color }} initial={{ scaleY: 0 }} animate={{ scaleY: passed === count ? 1 : 0 }} transition={{ delay: reduced ? 0 : 0.15 + ci * 0.07, duration: reduced ? 0 : 0.3 }} />
                          </span>
                        )}
                        <Ring value={passed / count} size={22} color={passed === count ? "var(--success)" : color}>
                          <span className="text-[10.5px] font-bold" style={{ color: passed === count ? "var(--success)" : "var(--ink-soft)" }}>
                            {passed === count ? "✓" : !unlocked ? "🔒" : gate.mustSignIn(ch.id) ? "🔐" : ci + 1}
                          </span>
                        </Ring>
                        <span className="min-w-0 flex-1 pt-px">{ch.title}</span>
                        {unlocked && passed < count && (
                          <span className="flex-none pt-0.5 text-[12px] font-medium" style={{ color: "var(--ink-soft)" }}>
                            {passed}/{count}<span className="sr-only"> exercices réussis</span>
                          </span>
                        )}
                      </>
                    );
                    return (
                      <motion.div key={ch.id} initial={reduced ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 + ci * 0.035, duration: 0.28, ease: "easeOut" }}>
                        {unlocked ? (
                          <AppLink
                            to={ch.id}
                            onNavigate={onNavigate}
                            aria-current={active ? "page" : undefined}
                            className={`${className} transition-colors duration-200 ${active ? "font-semibold" : "hover:bg-[var(--paper)]"}`}
                            style={active ? { background: "var(--paper)", color: "var(--ink)", boxShadow: "var(--shadow)" } : { color: "var(--ink)" }}
                          >
                            {content}
                          </AppLink>
                        ) : (
                          // Locked chapters aren't links: nothing to open yet.
                          <span aria-disabled="true" className={className} style={{ color: "var(--ink-soft)", cursor: "not-allowed" }}>{content}</span>
                        )}
                      </motion.div>
                    );
                  })}
                </Unfold>
              </div>
            </div>
          );
        })}
      </nav>
      </MenuGroup>

      <MenuGroup id="outils" title="Outils et pages">
      <div className="flex flex-col gap-0.5">
        {NAV_ITEMS.map((item, ni) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduced ? 0 : 0.05 + ni * 0.03, duration: reduced ? 0 : 0.28 }}
            whileHover={reduced ? undefined : { x: 3 }}
            whileTap={{ scale: 0.98 }}
          >
            <AppLink
              to={item.id}
              onNavigate={onNavigate}
              aria-current={route.view === item.id ? "page" : undefined}
              className="flex items-center gap-2.5 w-full text-left px-2 py-2 rounded-[9px] no-underline text-[14.5px]"
              style={route.view === item.id ? { background: "var(--accent-soft)", color: "var(--accent)", fontWeight: 600 } : { color: "var(--ink-soft)" }}
            >
              <span className="w-5 text-center">{item.icon}</span>
              <span>{item.label}</span>
            </AppLink>
          </motion.div>
        ))}
      </div>
      </MenuGroup>
      <div className="flex-none flex flex-col gap-0.5">
        <StaffLink />
        <ClassMenuLink />
        <SignOutItem onNavigate={onNavigate} />
      </div>
    </>
  );
}

/** Lien vers l'espace enseignant ou admin (hors du parcours : vrai lien), visible seulement pour ces rôles. */
function StaffLink() {
  const role = useAuthStore((s) => s.role);
  if (role !== "teacher" && role !== "admin") return null;
  return (
    <a
      href={role === "admin" ? "/admin" : "/enseignant"}
      className="flex items-center gap-2.5 w-full text-left px-2 py-2 rounded-[9px] no-underline text-[14.5px] font-semibold"
      style={{ color: "var(--accent)", background: "var(--accent-soft)" }}
    >
      <span className="w-5 text-center">🏫</span>
      <span>{role === "admin" ? "Espace admin" : "Mon espace enseignant"}</span>
    </a>
  );
}

/** Top-bar shortcuts (phones), opposite the logo: light/dark switch + Réglages. */
function TopBarActions() {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const route = useAppStore((s) => s.route);
  const shown = useResolvedTheme(theme);
  const next = shown === "dark" ? "light" : "dark";
  const buttonClass = "w-[38px] h-[38px] rounded-[9px] border flex items-center justify-center text-[17px] no-underline";
  const buttonStyle = { borderColor: "var(--line-strong)", background: "var(--paper)", color: "var(--ink)" };

  return (
    <div className="ml-auto flex items-center gap-2">
      <StudentBell className="!h-[38px] !w-[38px] !rounded-[9px]" />
      <button
        aria-label={next === "dark" ? "Passer au thème sombre" : "Passer au thème clair"}
        title={next === "dark" ? "Thème sombre" : "Thème clair"}
        onClick={() => setTheme(next)}
        className={buttonClass}
        style={buttonStyle}
      >
        {shown === "dark" ? "☀️" : "🌙"}
      </button>
      <AppLink
        to="reglages"
        aria-label="Réglages"
        title="Réglages"
        aria-current={route.view === "reglages" ? "page" : undefined}
        className={buttonClass}
        style={route.view === "reglages" ? { ...buttonStyle, borderColor: "var(--accent)", background: "var(--accent-soft)" } : buttonStyle}
      >
        ⚙️
      </AppLink>
    </div>
  );
}

export function Sidebar() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);

  return (
    <>
      <div className="md:hidden flex items-center gap-3 sticky top-0 z-[145] border-b px-4 py-3" style={{ background: "var(--sidebar)", borderColor: "var(--line)" }}>
        <button
          aria-label="Ouvrir le menu"
          onClick={() => setDrawerOpen(true)}
          className="w-[38px] h-[38px] rounded-[9px] border flex items-center justify-center text-lg"
          style={{ borderColor: "var(--line-strong)", background: "var(--paper)", color: "var(--ink)" }}
        >
          ☰
        </button>
        <span className="font-display text-base font-semibold">Kya<span style={{ color: "var(--accent)" }}>Code</span></span>
        <TopBarActions />
      </div>

      {drawerOpen && (
        <div className="md:hidden fixed inset-0 z-[140]" style={{ background: "rgba(20,18,28,0.45)" }} onClick={() => setDrawerOpen(false)} />
      )}

      <aside
        className={`md:sticky md:top-0 md:h-screen md:translate-x-0 fixed top-0 left-0 h-screen z-[150] w-[min(84vw,320px)] transition-all duration-300 ease-out border-r flex flex-col gap-4 px-4 py-6 overflow-y-auto overflow-x-hidden overscroll-contain ${drawerOpen ? "translate-x-0" : "-translate-x-full"} ${collapsed ? "md:w-0 md:px-0 md:py-6 md:opacity-0 md:pointer-events-none md:overflow-hidden md:border-transparent" : "md:w-[272px] md:opacity-100"}`}
        style={{ background: "var(--sidebar)", borderColor: "var(--line)" }}
      >
        <SidebarContent onNavigate={() => setDrawerOpen(false)} />
      </aside>

      <motion.button
        aria-label={collapsed ? "Afficher le menu" : "Réduire le menu"}
        title={collapsed ? "Afficher le menu" : "Réduire le menu"}
        onClick={toggleSidebar}
        className="hidden md:flex items-center justify-center w-7 h-7 rounded-full border fixed top-6 z-[160] text-[12px] leading-none transition-[left] duration-300 ease-out cursor-pointer"
        animate={{ rotate: collapsed ? 180 : 0 }}
        transition={{ type: "spring", stiffness: 400, damping: 20 }}
        style={{
          left: collapsed ? "14px" : "258px",
          background: "var(--paper)",
          borderColor: "var(--line-strong)",
          color: "var(--ink-soft)",
          boxShadow: "var(--shadow)",
        }}
      >
        {collapsed ? "›" : "‹"}
      </motion.button>
    </>
  );
}
