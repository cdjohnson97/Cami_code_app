"use client";

import { apiFetch } from "@/lib/api";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { alertError, toast } from "@/lib/swal";
import { useAppStore } from "@/store/useAppStore";
import { cloudEnabled } from "@/lib/cloud/config";
import { AccountCard } from "./AccountCard";
import { VscodePresence } from "./VscodePresence";
import { InstallCard } from "./InstallCard";
import { GenderChoice } from "./GenderChoice";
import { Mascot } from "./Mascot";
import { AppLink } from "./AppLink";
import { accord } from "@/lib/genre";
import { setSoundEnabled, sfx } from "@/lib/sfx";
import type { MascotMood } from "@/lib/types";
import { MISHKA_READY, MISHKA_TOOL } from "@/lib/mishkaAssets";

type MyClass = { id: string; code: string; name: string } | null;

/*
 * Réglages : Kya en haut (avec son look), qui accueille et réagit quand on enregistre ; dessous, des
 * sections nommées, avec une barre pour y sauter (elle suit la section affichée). Le thème se choisit
 * sur trois petits aperçus de l'appli, les sons avec un interrupteur.
 */

const CARD = "rounded-(--radius) border px-5 py-4 md:px-6 md:py-5";
const CARD_STYLE = { background: "var(--paper)", borderColor: "var(--line)" } as const;
const FIELD = "rounded-[10px] border px-3 py-2 text-[14.5px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]";
const FIELD_STYLE = { borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" } as const;

/** Mini aperçus de l'appli pour chaque thème (couleurs des jetons de globals.css). */
const PREVIEW = {
  light: { bg: "#F4F7FB", side: "#E9EFF6", paper: "#FFFFFF", line: "#D3DEEA", accent: "#014F86", ink: "#10233A" },
  dark: { bg: "#0F1622", side: "#0C121C", paper: "#172131", line: "#2A3A4E", accent: "#5AA8E0", ink: "#EAF1F8" },
};

export function SettingsPage() {
  const name = useAppStore((s) => s.name);
  const setName = useAppStore((s) => s.setName);
  const setClassId = useAppStore((s) => s.setClassId);
  const gender = useAppStore((s) => s.gender);
  const setGender = useAppStore((s) => s.setGender);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const soundOn = useAppStore((s) => s.soundOn);
  const setSoundOn = useAppStore((s) => s.setSoundOn);
  const mishkaOn = useAppStore((s) => s.mishkaOn);
  const setMishkaOn = useAppStore((s) => s.setMishkaOn);
  const resetProgress = useAppStore((s) => s.resetProgress);
  const reduced = !!useReducedMotion();

  const [draft, setDraft] = useState(name || "");
  const [confirmReset, setConfirmReset] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [myClass, setMyClass] = useState<MyClass>(null);
  const [teacherClasses, setTeacherClasses] = useState<{ id: string; code: string; name: string }[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [classMsg, setClassMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // Kya réagit : elle applaudit quand on enregistre son prénom, salue quand on change le reste.
  const [kyaMood, setKyaMood] = useState<MascotMood>("wave");
  const [saved, setSaved] = useState(false);
  const moodTimer = useRef(0);
  const react = (mood: MascotMood, ms = 1800) => {
    window.clearTimeout(moodTimer.current);
    setKyaMood(mood);
    moodTimer.current = window.setTimeout(() => setKyaMood("happy"), ms);
  };
  useEffect(() => () => window.clearTimeout(moodTimer.current), []);

  useEffect(() => {
    if (!cloudEnabled) return;
    let cancelled = false;
    apiFetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then(async (data) => {
        if (cancelled) return;
        setRole(data?.role ?? null);
        // users.classId (`data.classId`) fait foi : une classe rejointe par QR code (/rejoindre)
        // n'est pas encore dans les préférences synchronisées.
        if (data?.classId || data?.preferences?.classId) {
          const r2 = await apiFetch("/api/classes");
          if (r2.ok) {
            const d = await r2.json();
            setMyClass(d.class ?? null);
          }
        }
      })
      .catch(() => {});

    if (role === "teacher" || role === "admin") {
      apiFetch("/api/classes")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (cancelled) return;
          setTeacherClasses(data?.classes ?? []);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [role]);

  async function handleCreateClass(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = (formData.get("name") as string).trim();
    if (!name) return;
    setCreating(true);
    setClassMsg(null);
    const r = await apiFetch("/api/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", name }),
    });
    const data = await r.json();
    setCreating(false);
    if (r.ok) {
      setTeacherClasses((prev) => [...prev, data.class]);
      setClassMsg({ kind: "ok", text: `Classe créée. Code d'invitation : ${data.class.code} — partage-le avec tes élèves.` });
    } else {
      setClassMsg({ kind: "error", text: data.error ?? "Impossible de créer la classe." });
    }
  }

  async function handleJoinClass() {
    if (!joinCode.trim()) return;
    setJoining(true);
    setClassMsg(null);
    const r = await apiFetch("/api/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "join", code: joinCode }),
    });
    const data = await r.json();
    setJoining(false);
    if (r.ok) {
      setClassId(data.class.id);
      setMyClass(data.class);
      setJoinCode("");
      setClassMsg({ kind: "ok", text: `Tu as rejoint la classe « ${data.class.name} ».` });
      react("clap");
    } else {
      setClassMsg({ kind: "error", text: data.error ?? "Code invalide." });
    }
  }

  function saveName(e: React.FormEvent) {
    e.preventDefault();
    setName(draft.trim() || null);
    setSaved(true);
    react("clap");
    window.setTimeout(() => setSaved(false), 1800);
  }

  function toggleSound() {
    const on = !soundOn;
    setSoundOn(on);
    setSoundEnabled(on);
    if (on) sfx.wave();
    react(on ? "celebrate" : "sleep", on ? 1800 : 1400);
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      /* (le presse-papiers peut être refusé : le code reste affiché) */
    }
  }

  const isTeacher = cloudEnabled && (role === "teacher" || role === "admin");
  const showAccount = cloudEnabled || process.env.NODE_ENV === "development";
  const sections = [
    { id: "profil", icon: "🙂", label: "Profil" },
    ...(showAccount ? [{ id: "compte", icon: "🔐", label: "Compte" }] : []),
    ...(cloudEnabled ? [{ id: "classe", icon: "🏫", label: isTeacher ? "Mes classes" : "Ma classe" }] : []),
    { id: "apparence", icon: "🎨", label: "Apparence" },
    { id: "appli", icon: "📱", label: "Application" },
    { id: "recommencer", icon: "🧹", label: "Recommencer" },
  ];

  // La section affichée : celle qui passe au milieu de l'écran.
  const [active, setActive] = useState("profil");
  // (pendant un saut demandé, la barre garde la section choisie : la dernière n'atteint jamais le milieu)
  const jumping = useRef(0);
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>("[data-section]")];
    const io = new IntersectionObserver(
      (entries) => {
        if (performance.now() < jumping.current) return;
        for (const e of entries) if (e.isIntersecting) setActive((e.target as HTMLElement).dataset.section!);
      },
      { rootMargin: "-35% 0px -60% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [sections.length]);

  // (`at` : l'heure du clic, sur la même horloge que performance.now())
  const jump = (id: string, at: number) => {
    setActive(id);
    jumping.current = at + 1200;
    document.getElementById(`r-${id}`)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };

  return (
    <div>
      {/* ── Kya accueille ─────────────────────────────────────────────────────── */}
      <motion.header
        className="relative mb-5 flex items-center gap-4 overflow-hidden rounded-[22px] px-5 py-5 md:gap-6 md:px-7"
        style={{ background: "linear-gradient(120deg, var(--accent-soft), var(--paper) 75%)", border: "1px solid var(--line)" }}
        initial={reduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 180, damping: 22 }}
      >
        <div className="shrink-0">
          <Mascot mood={kyaMood} size={70} />
        </div>
        <div className="min-w-0">
          <h1 className="m-0 text-2xl md:text-[28px]">Réglages</h1>
          <p className="m-0 mt-1 text-[14.5px]" style={{ color: "var(--ink-soft)" }}>
            {name ? `${name}, ici tu règles KyaCode à ta façon.` : "Ici, tu règles KyaCode à ta façon."}
          </p>
          <AppLink
            to="atelier"
            className="mt-2 inline-flex items-center gap-1.5 text-[13.5px] font-semibold no-underline"
            style={{ color: "var(--accent)" }}
          >
            🎨 Changer le look de Kya
          </AppLink>
        </div>
      </motion.header>

      {/* ── Aller à une section ───────────────────────────────────────────────── */}
      <nav
        aria-label="Sections des réglages"
        className="-mx-5 mb-7 overflow-x-auto px-5 md:sticky md:top-3 md:z-20 md:mx-0 md:px-0"
        style={{ scrollbarWidth: "none" }}
      >
        <div className="inline-flex gap-1 rounded-full border p-1" style={{ background: "color-mix(in srgb, var(--paper) 88%, transparent)", borderColor: "var(--line)", backdropFilter: "blur(8px)" }}>
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={(e) => jump(s.id, e.timeStamp)}
              aria-current={active === s.id ? "true" : undefined}
              className="relative whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold"
              style={{ color: active === s.id ? "var(--accent-ink)" : "var(--ink-soft)" }}
            >
              {active === s.id && (
                <motion.span
                  layoutId="settings-tab"
                  className="absolute inset-0 rounded-full"
                  style={{ background: "var(--accent)" }}
                  transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative">
                <span aria-hidden="true">{s.icon}</span> {s.label}
              </span>
            </button>
          ))}
        </div>
      </nav>

      {/* ── Profil ────────────────────────────────────────────────────────────── */}
      <Section id="profil" title="Profil" hint="Ton prénom apparaît dans les messages de Kya et sur ton certificat.">
        <div className={CARD} style={CARD_STYLE}>
          <form onSubmit={saveName} className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="r-name" className="sr-only">
              Ton prénom
            </label>
            <input
              id="r-name"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ton prénom"
              autoComplete="given-name"
              className={`${FIELD} min-w-0 flex-1 basis-[180px] sm:max-w-[260px]`}
              style={FIELD_STYLE}
            />
            <button className="btn-primary btn-sm" disabled={(draft.trim() || null) === name}>
              Enregistrer
            </button>
            <motion.span
              role="status"
              className="text-[13.5px] font-semibold"
              style={{ color: "var(--success)" }}
              initial={false}
              animate={{ opacity: saved ? 1 : 0, x: saved || reduced ? 0 : -6 }}
            >
              {saved ? "✓ Enregistré" : ""}
            </motion.span>
          </form>
          <p className="mb-2 mt-5 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
            Comment veux-tu que l&apos;appli s&apos;adresse à toi ?
          </p>
          <GenderChoice
            value={gender}
            onChange={(g) => {
              setGender(g);
              react("wave");
            }}
          />
        </div>
      </Section>

      {/* ── Compte ────────────────────────────────────────────────────────────── */}
      {showAccount && (
        <Section id="compte" title="Compte" hint="Ta progression suit ton compte, sur tous tes appareils.">
          {process.env.NODE_ENV === "development" && !cloudEnabled && (
            <div className={`${CARD} mb-4`} style={{ background: "var(--warn-soft)", borderColor: "var(--warn)" }}>
              <h3 className="mb-1 text-base" style={{ color: "var(--warn-ink)" }}>
                Backend non configuré (développement)
              </h3>
              <p className="m-0 text-[13.5px] leading-relaxed" style={{ color: "var(--warn-ink)" }}>
                La carte Compte et la connexion Google sont masquées parce que <code>.env.local</code> est absent ou
                incomplet. Lance <code>npm run doctor</code> pour voir ce qui manque, puis redémarre{" "}
                <code>npm run dev</code>.
              </p>
            </div>
          )}
          {/* (la carte a son propre titre : la section le donne déjà) */}
          <div className="[&>div]:mb-0 [&>div]:max-w-none [&>div>h3:first-child]:hidden">
            <AccountCard />
            <div className="mt-3"><VscodePresence /></div>
          </div>
        </Section>
      )}

      {/* ── Classe ────────────────────────────────────────────────────────────── */}
      {cloudEnabled && (
        <Section
          id="classe"
          title={isTeacher ? "Mes classes" : "Ma classe"}
          hint={
            isTeacher
              ? `Créez une classe et donnez son code d'invitation à vos élèves.${role === "admin" ? " (administrateur·trice)" : ""}`
              : "Rejoins la classe de ton enseignant·e pour apparaître dans son tableau de bord."
          }
        >
          {isTeacher ? (
            <>
              <div className={`${CARD} mb-4`} style={CARD_STYLE}>
                <form onSubmit={handleCreateClass} className="flex flex-wrap gap-2.5">
                  <input
                    name="name"
                    aria-label="Nom de la classe"
                    placeholder="Nom de la classe"
                    className={`${FIELD} min-w-0 flex-1 basis-[180px] sm:max-w-[260px]`}
                    style={FIELD_STYLE}
                  />
                  <button className="btn-primary btn-sm" disabled={creating}>
                    {creating ? "Création…" : "Créer la classe"}
                  </button>
                </form>
                {classMsg && (
                  <p className="mb-0 mt-3 text-[13px]" style={{ color: classMsg.kind === "ok" ? "var(--success)" : "var(--error)" }}>
                    {classMsg.text}
                  </p>
                )}
                {teacherClasses.length === 0 ? (
                  <p className="mb-0 mt-4 text-[13.5px]" style={{ color: "var(--ink-faint)" }}>
                    Aucune classe pour l&apos;instant.
                  </p>
                ) : (
                  <ul className="m-0 mt-4 list-none divide-y p-0" style={{ borderColor: "var(--line)" }}>
                    {teacherClasses.map((c) => (
                      <li key={c.id} className="flex items-center gap-3 py-2.5" style={{ borderColor: "var(--line)" }}>
                        <span className="min-w-0 flex-1 truncate font-semibold">{c.name}</span>
                        <span className="rounded-md px-2 py-0.5 font-mono text-[13px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                          {c.code}
                        </span>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => copyCode(c.code)}>
                          {copied === c.code ? "✓ Copié" : "Copier"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {teacherClasses.length > 0 && (
                <div className={CARD} style={CARD_STYLE}>
                  <h3 className="mb-1 text-base">Réglages de classe</h3>
                  <p className="mb-3 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
                    L&apos;expiration du code d&apos;invitation et le nombre maximal d&apos;élèves.
                  </p>
                  <form
                    className="grid gap-3 sm:grid-cols-[1fr_auto_auto]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const formData = new FormData(e.currentTarget);
                      const classId = formData.get("classId") as string;
                      const expiresAt = (formData.get("expiresAt") as string) || undefined;
                      const maxStudents = (formData.get("maxStudents") as string) || undefined;
                      const body: Record<string, unknown> = {};
                      if (expiresAt !== undefined) body.codeExpiresAt = expiresAt;
                      if (maxStudents !== undefined) body.maxStudents = maxStudents === "" ? null : maxStudents;
                      apiFetch(`/api/classes/${classId}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(body),
                      }).then(async (r) => {
                        if (r.ok) {
                          void toast("Réglages mis à jour");
                        } else {
                          const d = await r.json().catch(() => ({}));
                          void alertError(d.error ?? "Impossible de mettre à jour");
                        }
                      });
                    }}
                  >
                    <select name="classId" aria-label="Classe" className={`${FIELD} text-[13.5px] sm:col-span-3`} style={FIELD_STYLE}>
                      {teacherClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.code})
                        </option>
                      ))}
                    </select>
                    <input name="expiresAt" type="datetime-local" aria-label="Date d'expiration du code" className={`${FIELD} text-[13.5px]`} style={FIELD_STYLE} />
                    <input name="maxStudents" type="number" min="1" aria-label="Nombre maximal d'élèves" placeholder="Max élèves" className={`${FIELD} w-[130px] text-[13.5px]`} style={FIELD_STYLE} />
                    <button className="btn-primary btn-sm">Enregistrer</button>
                  </form>
                </div>
              )}
            </>
          ) : (
            <div className={CARD} style={CARD_STYLE}>
              {myClass ? (
                <div className="flex items-center gap-3">
                  <span className="text-[28px]" aria-hidden="true">
                    🏫
                  </span>
                  <p className="m-0 text-[14px]" style={{ color: "var(--ink-soft)" }}>
                    Tu es {accord(gender, "inscrit", "inscrite", "inscrit·e")} dans la classe{" "}
                    <strong style={{ color: "var(--ink)" }}>{myClass.name}</strong> (code {myClass.code}).
                  </p>
                </div>
              ) : (
                <>
                  <p className="mb-3 mt-0 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
                    Ton enseignant·e te donne un code à 6 caractères.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <input
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      aria-label="Code de la classe"
                      placeholder="ABC123"
                      maxLength={6}
                      className={`${FIELD} w-[150px] text-center font-mono tracking-[0.2em]`}
                      style={FIELD_STYLE}
                    />
                    <button className="btn-primary btn-sm" disabled={joining || !joinCode.trim()} onClick={handleJoinClass}>
                      {joining ? "Rejoindre…" : "Rejoindre la classe"}
                    </button>
                  </div>
                  {classMsg && (
                    <p className="mb-0 mt-3 text-[13px]" style={{ color: classMsg.kind === "ok" ? "var(--success)" : "var(--error)" }}>
                      {classMsg.text}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </Section>
      )}

      {/* ── Apparence et sons ─────────────────────────────────────────────────── */}
      <Section id="apparence" title="Apparence" hint="Le thème de l'appli et les sons.">
        <div className={CARD} style={CARD_STYLE}>
          <div role="radiogroup" aria-label="Thème" className="grid grid-cols-3 gap-2.5 md:gap-4">
            {(["auto", "light", "dark"] as const).map((t) => {
              const on = theme === t;
              return (
                <motion.button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => {
                    setTheme(t);
                    react(t === "dark" ? "sleep" : "happy", 1200);
                  }}
                  whileHover={reduced ? undefined : { y: -3 }}
                  whileTap={{ scale: reduced ? 1 : 0.97 }}
                  className="relative rounded-2xl border-2 p-1.5 text-left"
                  style={{ borderColor: on ? "var(--accent)" : "var(--line)", background: "var(--bg)" }}
                >
                  <ThemePreview kind={t} />
                  <span className="mt-1.5 flex items-center justify-between px-1 pb-0.5 text-[13px] font-semibold" style={{ color: on ? "var(--accent)" : "var(--ink-soft)" }}>
                    {t === "auto" ? "Automatique" : t === "light" ? "Clair" : "Sombre"}
                    {on && (
                      <motion.span
                        aria-hidden="true"
                        className="flex h-5 w-5 items-center justify-center rounded-full text-[11px]"
                        style={{ background: "var(--accent)", color: "var(--accent-ink)" }}
                        initial={reduced ? false : { scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", stiffness: 500, damping: 18 }}
                      >
                        ✓
                      </motion.span>
                    )}
                  </span>
                </motion.button>
              );
            })}
          </div>
          <p className="mb-0 mt-2.5 text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
            Automatique suit le réglage de ton appareil.
          </p>

          <div className="mt-5 flex items-center gap-4 border-t pt-4" style={{ borderColor: "var(--line)" }}>
            <div className="min-w-0 flex-1">
              <div id="r-sound" className="text-[14.5px] font-semibold">
                Sons
              </div>
              <div className="text-[13px]" style={{ color: "var(--ink-soft)" }}>
                Dans l&apos;histoire de Kya et pour tes réussites.
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundOn}
              aria-labelledby="r-sound"
              onClick={toggleSound}
              className="relative h-8 w-14 shrink-0 rounded-full p-1"
              style={{ background: soundOn ? "var(--accent)" : "var(--line-strong)", transition: "background .2s" }}
            >
              <motion.span
                className="flex h-6 w-6 items-center justify-center rounded-full text-[12px]"
                style={{ background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.25)" }}
                initial={false}
                animate={{ x: soundOn ? 24 : 0 }}
                transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 600, damping: 30 }}
                aria-hidden="true"
              >
                {soundOn ? "🔊" : "🔇"}
              </motion.span>
            </button>
          </div>

          {MISHKA_READY && (
            <div className="mt-4 flex items-center gap-4 border-t pt-4" style={{ borderColor: "var(--line)" }}>
              <div className="min-w-0 flex-1">
                <div id="r-mishka" className="text-[14.5px] font-semibold">
                  Mishka passe me voir
                </div>
                <div className="text-[13px]" style={{ color: "var(--ink-soft)" }}>
                  La créatrice de Kya vient parfois coder, te féliciter ou discuter avec Kya.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={mishkaOn}
                aria-labelledby="r-mishka"
                onClick={() => {
                  setMishkaOn(!mishkaOn);
                  react(mishkaOn ? "sleep" : "wave", 1200);
                }}
                className="relative h-8 w-14 shrink-0 rounded-full p-1"
                style={{ background: mishkaOn ? "var(--accent)" : "var(--line-strong)", transition: "background .2s" }}
              >
                <motion.span
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[12px]"
                  style={{ background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.25)" }}
                  initial={false}
                  animate={{ x: mishkaOn ? 24 : 0 }}
                  transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 600, damping: 30 }}
                  aria-hidden="true"
                >
                  {mishkaOn ? "👩🏾‍💻" : "💤"}
                </motion.span>
              </button>
            </div>
          )}
        </div>
      </Section>

      {/* ── Application ───────────────────────────────────────────────────────── */}
      <Section id="appli" title="Application" hint="Installer KyaCode et le garder à jour.">
        <div className="[&>div]:mb-0 [&>div]:max-w-none [&>div>h3:first-child]:hidden">
          <InstallCard />
        </div>
        {MISHKA_READY && MISHKA_TOOL && (
          <p className="mb-0 mt-3 text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
            Modèles 3D de Mishka et du Professeur créés avec {MISHKA_TOOL} (licence CC BY 4.0).
          </p>
        )}
      </Section>

      {/* ── Recommencer ───────────────────────────────────────────────────────── */}
      <Section id="recommencer" title="Recommencer" hint="Pour repartir de zéro, sur cet appareil.">
        <div className={CARD} style={{ background: "color-mix(in srgb, var(--error) 5%, var(--paper))", borderColor: "color-mix(in srgb, var(--error) 45%, transparent)" }}>
          <h3 className="mb-1 text-base">Effacer ma progression</h3>
          <p className="mb-3 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
            Ton avancement, tes badges et ton certificat disparaissent. On ne peut pas revenir en arrière.
          </p>
          {!confirmReset ? (
            <button className="btn-ghost btn-sm" style={{ borderColor: "var(--error)", color: "var(--error)" }} onClick={() => { setConfirmReset(true); react("crossed", 2400); }}>
              Effacer ma progression
            </button>
          ) : (
            <motion.div className="flex flex-wrap items-center gap-2.5" initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
              <span className="text-[13.5px] font-semibold" style={{ color: "var(--error)" }}>
                Tu es {accord(gender, "sûr", "sûre", "sûr·e")} ?
              </span>
              <button
                className="btn-primary btn-sm"
                style={{ background: "var(--error)" }}
                onClick={() => {
                  resetProgress();
                  setConfirmReset(false);
                }}
              >
                Oui, tout effacer
              </button>
              <button className="btn-ghost btn-sm" onClick={() => setConfirmReset(false)}>
                Annuler
              </button>
            </motion.div>
          )}
        </div>
      </Section>
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section id={`r-${id}`} data-section={id} aria-labelledby={`r-${id}-title`} className="mb-9 scroll-mt-24">
      <h2 id={`r-${id}-title`} className="m-0 text-[19px]">
        {title}
      </h2>
      {hint && (
        <p className="mb-3 mt-0.5 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
          {hint}
        </p>
      )}
      {!hint && <div className="mb-3" />}
      {children}
    </section>
  );
}

/** Un petit écran de l'appli dans ce thème (moitié-moitié pour « Automatique »). */
function ThemePreview({ kind }: { kind: "auto" | "light" | "dark" }) {
  const screen = (c: typeof PREVIEW.light) => (
    <svg viewBox="0 0 120 72" className="block h-full w-full" aria-hidden="true">
      <rect width="120" height="72" fill={c.bg} />
      <rect width="30" height="72" fill={c.side} />
      <rect x="6" y="8" width="18" height="4" rx="2" fill={c.accent} />
      {[20, 28, 36, 44].map((y) => (
        <rect key={y} x="6" y={y} width="16" height="3" rx="1.5" fill={c.line} />
      ))}
      <rect x="38" y="9" width="44" height="6" rx="3" fill={c.ink} opacity="0.85" />
      <rect x="38" y="22" width="74" height="40" rx="6" fill={c.paper} stroke={c.line} />
      <rect x="45" y="30" width="40" height="3.5" rx="1.75" fill={c.line} />
      <rect x="45" y="38" width="56" height="3.5" rx="1.75" fill={c.line} />
      <rect x="45" y="48" width="22" height="7" rx="3.5" fill={c.accent} />
    </svg>
  );
  return (
    <div className="relative aspect-[5/3] overflow-hidden rounded-xl">
      {kind === "auto" ? (
        <>
          {screen(PREVIEW.light)}
          <div className="absolute inset-0" style={{ clipPath: "polygon(62% 0, 100% 0, 100% 100%, 38% 100%)" }}>
            {screen(PREVIEW.dark)}
          </div>
        </>
      ) : (
        screen(PREVIEW[kind])
      )}
    </div>
  );
}
