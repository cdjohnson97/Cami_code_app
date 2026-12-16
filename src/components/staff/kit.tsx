"use client";

import { signOutSafely } from "@/lib/signOut";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, animate, motion, useInView, useReducedMotion } from "framer-motion";
import { Mascot } from "@/components/Mascot";
import { useStandaloneApp } from "@/lib/standalone";
import { useResolvedTheme } from "@/lib/theme";
import { useAppStore } from "@/store/useAppStore";
import { copyToClipboard } from "@/lib/clipboard";
import { toast, alertError } from "@/lib/swal";
import type { AppState, MascotMood } from "@/lib/types";
import { Icon, type IconName } from "./icons";

// Chargée à part, dans le navigateur : seul l'espace enseignant s'en sert. Sa place est gardée en attendant.
const TeacherBell = dynamic(() => import("./TeacherBell"), { ssr: false, loading: () => <span className="h-9 w-9" /> });

// The building blocks of the staff spaces (/admin, /enseignant, /eleve): one shell with the
// theme switch and the navigation, then cards, figures, tabs and fields in KyaCode's tokens.
// Every animation goes through Framer Motion under <MotionConfig reducedMotion="user">.

export const spring = { type: "spring", stiffness: 380, damping: 32 } as const;
export const ease = [0.22, 1, 0.36, 1] as const;

// ------------------------------------------------------------------------------------------
// Theme
// ------------------------------------------------------------------------------------------

/**
 * Changes the theme on this device and, when signed in, on the account too: otherwise the
 * account's value would come back at the next sync in the course app (the account wins field by
 * field). Nothing else of the preferences is sent.
 */
export function persistTheme(theme: AppState["theme"]) {
  useAppStore.getState().setTheme(theme);
  void fetch("/api/me", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preferences: { theme } }),
  }).catch(() => {});
}

export function ThemeToggle({ ready }: { ready: boolean }) {
  const theme = useAppStore((s) => s.theme);
  const dark = useResolvedTheme(theme) === "dark";
  return (
    <button
      type="button"
      disabled={!ready}
      onClick={() => persistTheme(dark ? "light" : "dark")}
      className="relative flex h-9 w-[68px] flex-none items-center rounded-full border p-1 transition-colors"
      style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)", justifyContent: dark ? "flex-end" : "flex-start" }}
      aria-label={dark ? "Passer au thème clair" : "Passer au thème sombre"}
      title={dark ? "Thème clair" : "Thème sombre"}
    >
      <motion.span
        layout
        transition={spring}
        className="flex h-7 w-7 items-center justify-center rounded-full text-[15px]"
        style={{ background: "var(--accent-soft)" }}
      >
        {dark ? "🌙" : "☀️"}
      </motion.span>
    </button>
  );
}

// ------------------------------------------------------------------------------------------
// Shell
// ------------------------------------------------------------------------------------------

type Area = "admin" | "teacher" | "student";
type NavItem = { href: string; label: string; icon: IconName };

const AREAS: Record<Area, { label: string; nav: NavItem[] }> = {
  admin: {
    label: "Administration",
    nav: [
      { href: "/admin", label: "Suivi", icon: "chart" },
      { href: "/admin/classes", label: "Classes", icon: "school" },
      { href: "/admin/enseignants", label: "Enseignants", icon: "user" },
      { href: "/admin/parametres", label: "Paramètres", icon: "settings" },
    ],
  },
  teacher: {
    label: "Espace enseignant",
    nav: [
      { href: "/enseignant", label: "Mes classes", icon: "school" },
      { href: "/enseignant/discussions", label: "Discussions", icon: "chat" },
      { href: "/enseignant/activite", label: "Activité", icon: "sparkle" },
      { href: "/enseignant/exercices", label: "Exercices", icon: "puzzle" },
      { href: "/enseignant/parametres", label: "Paramètres", icon: "settings" },
    ],
  },
  student: {
    label: "Espace élève",
    nav: [{ href: "/eleve", label: "Ma classe", icon: "school" }],
  },
};

function areaOf(path: string): Area {
  if (path.startsWith("/admin")) return "admin";
  if (path.startsWith("/enseignant")) return "teacher";
  return "student";
}

/** The longest nav entry the path starts with (so /admin/classes/x lights « Classes »). */
function activeHref(path: string, nav: NavItem[]) {
  return nav
    .filter((n) => path === n.href || path.startsWith(n.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export function StaffShell({ children, back }: { children: ReactNode; back?: boolean | { href: string; label: string } }) {
  const ready = useStandaloneApp();
  const pathname = usePathname() || "/admin";
  const area = areaOf(pathname);
  const { label, nav } = AREAS[area];
  const current = activeHref(pathname, nav);
  const backLink = back === true ? { href: "/admin", label: "Tous les apprenant·es" } : back || null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen isolate" style={{ background: "var(--bg)", color: "var(--ink)" }}>
        {/* soft light in the accent colour, behind everything */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <div
            className="absolute -top-40 -right-32 h-[460px] w-[460px] rounded-full opacity-70 blur-3xl"
            style={{ background: "radial-gradient(circle, var(--accent-soft), transparent 70%)" }}
          />
          <div
            className="absolute top-1/2 -left-40 h-[380px] w-[380px] rounded-full opacity-50 blur-3xl"
            style={{ background: "radial-gradient(circle, var(--part-ia-soft), transparent 70%)" }}
          />
        </div>

        <header
          className="sticky top-0 z-30 border-b backdrop-blur-xl"
          style={{ borderColor: "var(--line)", background: "color-mix(in srgb, var(--bg) 78%, transparent)" }}
        >
          <div className="relative mx-auto flex max-w-[1120px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-8">
            <Link href={nav[0].href} className="flex items-center gap-2 no-underline" style={{ color: "var(--ink)" }}>
              <Mascot mood="happy" size={34} variant="2d" interactive={false} />
              <span className="font-display text-[19px] font-semibold leading-none">
                Kya<span style={{ color: "var(--accent)" }}>Code</span>
              </span>
              <span
                className="hidden rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide sm:inline-block lg:hidden"
                style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
              >
                {label}
              </span>
            </Link>

            <div className="ml-auto flex items-center gap-2 lg:order-3">
              {area === "teacher" && <TeacherBell />}
              {/* Le bouton « Parcours » reste pour l'élève ; prof et admin ont « Se déconnecter » à la place. */}
              {area === "student" ? (
                <Link
                  href="/"
                  className="hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium no-underline transition-colors hover:border-[var(--accent)] sm:inline-flex"
                  style={{ borderColor: "var(--line-strong)", color: "var(--ink-soft)" }}
                >
                  <Icon name="home" size={15} /> Parcours
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => void signOutSafely({ force: true, staffRole: area === "admin" ? "admin" : "teacher" })}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors hover:border-[var(--accent)]"
                  style={{ borderColor: "var(--line-strong)", color: "var(--ink-soft)" }}
                >
                  <Icon name="logout" size={15} /> <span className="hidden sm:inline">Se déconnecter</span>
                </button>
              )}
              <ThemeToggle ready={ready} />
            </div>

            {nav.length > 1 && (
              <nav
                aria-label={label}
                // Téléphone : toutes les entrées visibles, icône au-dessus du nom (avant, les dernières étaient hors de l'écran).
                className="order-last -mx-2 grid w-[calc(100%+1rem)] auto-cols-fr grid-flow-col gap-0.5 lg:order-2 lg:mx-0 lg:flex lg:w-auto lg:flex-1 lg:justify-center lg:gap-1"
              >
                {nav.map((n) => {
                  const active = n.href === current;
                  return (
                    <Link
                      key={n.href}
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className="relative isolate flex min-w-0 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1.5 text-[11px] font-medium no-underline transition-colors lg:flex-none lg:flex-row lg:gap-1.5 lg:rounded-full lg:px-3 lg:py-2 lg:text-[13.5px]"
                      style={{ color: active ? "var(--accent-ink)" : "var(--ink-soft)" }}
                    >
                      {active && (
                        <motion.span
                          layoutId="staff-nav-pill"
                          transition={spring}
                          className="absolute inset-0 -z-10 rounded-xl lg:rounded-full"
                          style={{ background: "var(--accent)", boxShadow: "var(--shadow)" }}
                        />
                      )}
                      <Icon name={n.icon} size={16} /> <span className="max-w-full truncate">{n.label}</span>
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
        </header>

        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease }}
          className="mx-auto max-w-[1120px] px-4 pb-16 pt-7 md:px-8 md:pt-10"
        >
          {backLink && (
            <Link
              href={backLink.href}
              className="group mb-5 inline-flex items-center gap-1.5 text-[13.5px] font-medium no-underline"
              style={{ color: "var(--accent)" }}
            >
              <span className="transition-transform group-hover:-translate-x-1">
                <Icon name="arrowLeft" size={16} />
              </span>
              {backLink.label}
            </Link>
          )}
          {children}
        </motion.main>
      </div>
    </MotionConfig>
  );
}

// ------------------------------------------------------------------------------------------
// Layout pieces
// ------------------------------------------------------------------------------------------

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  mood = "happy",
  actions,
  kya = true,
  figure,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  mood?: MascotMood;
  actions?: ReactNode;
  kya?: boolean;
  /** Un autre personnage à la place de Kya (le Professeur, sur l'accueil enseignant). */
  figure?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div className="flex min-w-0 items-center gap-4">
        {kya && (
          <motion.div
            initial={{ scale: 0.6, opacity: 0, rotate: -8 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ ...spring, delay: 0.05 }}
            className="hidden flex-none sm:block"
          >
            {figure ?? <Mascot mood={mood} size={68} variant="2d" />}
          </motion.div>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <div className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--accent)" }}>
              {eyebrow}
            </div>
          )}
          <h1 className="font-display text-[28px] font-semibold leading-tight md:text-[34px]">{title}</h1>
          {subtitle && (
            <p className="mt-1.5 max-w-[68ch] text-[14.5px]" style={{ color: "var(--ink-soft)" }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Fades and rises into place the first time it scrolls into view. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.5, delay, ease }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function Card({ children, className = "", hover = false }: { children: ReactNode; className?: string; hover?: boolean }) {
  return (
    <div
      className={`rounded-[20px] border transition-[transform,box-shadow,border-color] duration-300 ${hover ? "hover:-translate-y-0.5 hover:border-[var(--accent)] hover:shadow-[var(--shadow-lg)]" : ""} ${className}`}
      style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
    >
      {children}
    </div>
  );
}

/** A titled block: icon, title, short help, actions on the right. */
export function Panel({
  icon,
  title,
  description,
  actions,
  children,
  className = "",
  delay = 0,
}: {
  icon?: IconName;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <Reveal delay={delay} className={`mb-8 ${className}`}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[18px] font-semibold">
            {icon && (
              <span className="flex h-8 w-8 items-center justify-center rounded-[10px]" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                <Icon name={icon} size={17} />
              </span>
            )}
            {title}
          </h2>
          {description && (
            <p className="mt-1 max-w-[72ch] text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </Reveal>
  );
}

// ------------------------------------------------------------------------------------------
// Figures
// ------------------------------------------------------------------------------------------

/** Counts up to `value` once visible (shown at once when motion is reduced). */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced || !inView) {
      el.textContent = (reduced ? value : 0).toLocaleString("fr-FR") + suffix;
      return;
    }
    const controls = animate(0, value, {
      duration: 1.1,
      ease,
      onUpdate: (v) => {
        el.textContent = Math.round(v).toLocaleString("fr-FR") + suffix;
      },
    });
    return () => controls.stop();
  }, [value, suffix, inView, reduced]);
  return <span ref={ref}>{value.toLocaleString("fr-FR") + suffix}</span>;
}

type Tone = "accent" | "success" | "warn" | "error" | "ia";
const TONES: Record<Tone, { fg: string; bg: string }> = {
  accent: { fg: "var(--accent)", bg: "var(--accent-soft)" },
  success: { fg: "var(--success)", bg: "var(--success-soft)" },
  warn: { fg: "var(--warn)", bg: "var(--warn-soft)" },
  error: { fg: "var(--error)", bg: "var(--error-soft)" },
  ia: { fg: "var(--part-ia)", bg: "var(--part-ia-soft)" },
};

export function StatGrid({ children }: { children: ReactNode }) {
  return <div className="mb-9 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">{children}</div>;
}

export function StatCard({
  label,
  value,
  suffix,
  icon,
  tone = "accent",
  hint,
  index = 0,
}: {
  label: string;
  value: number;
  suffix?: string;
  icon: IconName;
  tone?: Tone;
  hint?: string;
  index?: number;
}) {
  const t = TONES[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, delay: 0.08 + index * 0.07, ease }}
      whileHover={{ y: -3 }}
      className="relative overflow-hidden rounded-[20px] border p-4 md:p-5"
      style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
    >
      <div
        aria-hidden="true"
        className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-60"
        style={{ background: t.bg }}
      />
      <span className="relative flex h-9 w-9 items-center justify-center rounded-[11px]" style={{ background: t.bg, color: t.fg }}>
        <Icon name={icon} size={18} />
      </span>
      <div className="relative mt-3 font-display text-[28px] font-semibold leading-none md:text-[32px]" style={{ color: "var(--ink)" }}>
        <CountUp value={value} suffix={suffix} />
      </div>
      <div className="relative mt-1.5 text-[12.5px] font-medium" style={{ color: "var(--ink-soft)" }}>
        {label}
      </div>
      {hint && (
        <div className="relative mt-0.5 text-[11.5px]" style={{ color: "var(--ink-faint)" }}>
          {hint}
        </div>
      )}
    </motion.div>
  );
}

export function ProgressBar({ pct, width = 96 }: { pct: number; width?: number }) {
  const color = pct >= 100 ? "var(--success)" : "var(--accent)";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 flex-none overflow-hidden rounded-full" style={{ width, background: "var(--line)" }}>
        {/* the width is fixed, the bar grows with scaleX: animating a width from 0 px to a % went wrong */}
        <motion.div
          className="h-full origin-left rounded-full"
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease }}
          style={{ width: `${pct}%`, background: color }}
        />
      </div>
      <span className="tabular-nums text-[12.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>
        {pct}%
      </span>
    </div>
  );
}

const ROLE_LABEL: Record<string, string> = { admin: "Admin", teacher: "Enseignant·e", student: "Élève" };

export function RolePill({ role }: { role: string }) {
  const tone = role === "admin" ? TONES.error : role === "teacher" ? TONES.accent : TONES.success;
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
      style={{ background: tone.bg, color: tone.fg }}
    >
      {ROLE_LABEL[role] ?? role}
    </span>
  );
}

/** First letters of a name in a coloured circle (the colour is stable per name). */
export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
  const initials =
    name
      .split(/[\s@._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  const tones: Tone[] = ["accent", "success", "warn", "ia", "error"];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const t = TONES[tones[h % tones.length]];
  return (
    <span
      aria-hidden="true"
      className="inline-flex flex-none items-center justify-center rounded-full font-semibold"
      style={{ width: size, height: size, background: t.bg, color: t.fg, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

// ------------------------------------------------------------------------------------------
// Tables
// ------------------------------------------------------------------------------------------

export function TableCard({ children, minWidth = 640 }: { children: ReactNode; minWidth?: number }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13.5px]" style={{ minWidth }}>
          {children}
        </table>
      </div>
    </Card>
  );
}

export function HeadRow({ columns }: { columns: string[] }) {
  return (
    <tr style={{ background: "color-mix(in srgb, var(--sidebar) 70%, transparent)" }}>
      {columns.map((h, i) => (
        <th
          key={h + i}
          className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-[0.07em]"
          style={{ color: "var(--ink-faint)" }}
        >
          {h}
        </th>
      ))}
    </tr>
  );
}

/** Table row that slides in, one after the other. */
export function Row({ children, index = 0, onClick }: { children: ReactNode; index?: number; onClick?: () => void }) {
  return (
    <motion.tr
      layout="position"
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 12 }}
      transition={{ duration: 0.3, delay: Math.min(index, 12) * 0.03, ease }}
      onClick={onClick}
      className={`border-t transition-colors hover:bg-[color-mix(in_srgb,var(--accent-soft)_45%,transparent)] ${onClick ? "cursor-pointer" : ""}`}
      style={{ borderColor: "var(--line)" }}
    >
      {children}
    </motion.tr>
  );
}

// ------------------------------------------------------------------------------------------
// States
// ------------------------------------------------------------------------------------------

export function Message({ text, mood = "think", children }: { text: ReactNode; mood?: MascotMood; children?: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease }}
      className="flex max-w-[620px] items-center gap-4 rounded-[20px] border px-5 py-5"
      style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
    >
      <div className="flex-none">
        <Mascot mood={mood} size={64} variant="2d" />
      </div>
      <div className="min-w-0 text-[14.5px]" style={{ color: "var(--ink-soft)" }}>
        {text}
        {children && <div className="mt-3">{children}</div>}
      </div>
    </motion.div>
  );
}

export function EmptyState({ title, text, mood = "curious", action }: { title: string; text?: string; mood?: MascotMood; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <Mascot mood={mood} size={72} variant="2d" />
      <p className="mt-3 font-semibold">{title}</p>
      {text && (
        <p className="mt-1 max-w-[46ch] text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
          {text}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Loading({ label = "Chargement…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16" role="status" aria-live="polite">
      <Mascot mood="think" size={84} variant="2d" />
      <p className="mt-3 text-[14px]" style={{ color: "var(--ink-soft)" }}>
        {label}
      </p>
      <div className="mt-8 grid w-full max-w-[760px] grid-cols-2 gap-3 md:grid-cols-4" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="cami-skeleton h-24 rounded-[20px]" />
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------
// Tabs
// ------------------------------------------------------------------------------------------

export type TabDef<K extends string> = { key: K; label: string; icon: IconName; count?: number };

export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: TabDef<K>[]; value: K; onChange: (k: K) => void }) {
  const id = useId();
  return (
    <div
      role="tablist"
      // Téléphone : les onglets passent à la ligne. Une bande qui défile cachait les derniers (« Discussion »).
      className="mb-6 flex flex-wrap gap-1 rounded-3xl border p-1 lg:flex-nowrap lg:overflow-x-auto lg:rounded-full"
      style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "var(--shadow)" }}
    >
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className="relative isolate flex flex-none items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-medium transition-colors"
            style={{ color: active ? "var(--accent-ink)" : "var(--ink-soft)" }}
          >
            {active && (
              <motion.span
                layoutId={`tab-${id}`}
                transition={spring}
                className="absolute inset-0 -z-10 rounded-full"
                style={{ background: "var(--accent)" }}
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              <Icon name={t.icon} size={16} />
              {t.label}
              {typeof t.count === "number" && (
                <span
                  className="rounded-full px-1.5 text-[11px] font-semibold tabular-nums"
                  style={{
                    background: active ? "color-mix(in srgb, var(--accent-ink) 22%, transparent)" : "var(--accent-soft)",
                    color: active ? "var(--accent-ink)" : "var(--accent)",
                  }}
                >
                  {t.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Cross-fade between tab contents. */
export function TabPanel({ k, children }: { k: string; children: ReactNode }) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={k}
        role="tabpanel"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.25, ease }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

// ------------------------------------------------------------------------------------------
// Fields and buttons
// ------------------------------------------------------------------------------------------

export const fieldCls =
  "w-full rounded-[12px] border px-3.5 py-2.5 text-[14px] outline-none transition-[border-color,box-shadow] focus:border-[var(--accent)] focus:shadow-[0_0_0_3px_var(--accent-soft)]";
export const fieldStyle = { borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" } as const;

export function Field({ label, hint, children, className = "" }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[12.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>
        {label}
      </span>
      {children}
      {hint && (
        <span className="mt-1 block text-[11.5px]" style={{ color: "var(--ink-faint)" }}>
          {hint}
        </span>
      )}
    </label>
  );
}

export function Button({
  children,
  icon,
  variant = "primary",
  size = "md",
  type = "button",
  onClick,
  disabled,
  title,
  className = "",
}: {
  children?: ReactNode;
  icon?: IconName;
  variant?: "primary" | "ghost" | "danger" | "soft";
  size?: "sm" | "md";
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  className?: string;
}) {
  const styles: Record<string, React.CSSProperties> = {
    primary: { background: "var(--accent)", color: "var(--accent-ink)", borderColor: "transparent" },
    ghost: { background: "transparent", color: "var(--ink)", borderColor: "var(--line-strong)" },
    danger: { background: "var(--error-soft)", color: "var(--error)", borderColor: "transparent" },
    soft: { background: "var(--accent-soft)", color: "var(--accent)", borderColor: "transparent" },
  };
  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={!children ? title : undefined}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[12px] border font-semibold transition-[filter,opacity] hover:brightness-[1.06] disabled:cursor-not-allowed disabled:opacity-50 ${size === "sm" ? "px-2.5 py-1.5 text-[12.5px]" : "px-4 py-2.5 text-[13.5px]"} ${className}`}
      style={styles[variant]}
    >
      {icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />}
      {children}
    </motion.button>
  );
}

/** The invitation code, big, with a copy button that turns into a tick. */
export function CodeChip({ code, size = "md" }: { code: string; size?: "sm" | "md" | "lg" }) {
  const [copied, setCopied] = useState(false);
  async function copy(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (await copyToClipboard(code)) {
      setCopied(true);
      void toast(`Code ${code} copié`);
      setTimeout(() => setCopied(false), 1800);
    } else {
      void alertError("Impossible de copier le code. Sélectionne-le à la main.");
    }
  }
  const font = size === "lg" ? "text-[26px] tracking-[0.18em]" : size === "sm" ? "text-[14px] tracking-[0.12em]" : "text-[18px] tracking-[0.15em]";
  return (
    <span
      className="inline-flex items-center gap-2 rounded-[14px] border py-1.5 pl-3 pr-1.5"
      style={{ background: "var(--accent-soft)", borderColor: "color-mix(in srgb, var(--accent) 35%, transparent)" }}
    >
      <span className={`font-mono font-bold ${font}`} style={{ color: "var(--accent)" }}>
        {code}
      </span>
      <motion.button
        type="button"
        onClick={copy}
        whileTap={{ scale: 0.85 }}
        className="flex h-8 w-8 items-center justify-center rounded-[10px] transition-colors"
        style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
        aria-label={`Copier le code ${code}`}
        title="Copier le code"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={copied ? "ok" : "copy"}
            initial={{ scale: 0.4, opacity: 0, rotate: -30 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0.4, opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            <Icon name={copied ? "check" : "copy"} size={16} strokeWidth={2.2} />
          </motion.span>
        </AnimatePresence>
      </motion.button>
    </span>
  );
}

export const formatDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export { StaffShell as Shell };
