"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { LiveCard, LiveState } from "@/lib/classLive";
import { Avatar, Card, EmptyState, spring } from "./kit";
import { StudentLivePanel } from "./StudentLivePanel";

// L'onglet « En direct » d'une classe : une carte par élève, les bloqué·e·s en haut, rafraîchi toutes les
// 10 s tant que l'onglet est affiché et la page visible. Voir lib/classLive.ts pour les règles.

const REFRESH_MS = 10_000;

const LOOK: Record<LiveState, { label: string; color: string; dot: string }> = {
  stuck: { label: "Bloqué·e ?", color: "#E8902A", dot: "#E8902A" },
  active: { label: "Actif·ve", color: "#23A55A", dot: "#23A55A" },
  idle: { label: "Inactif·ve", color: "var(--ink-soft)", dot: "var(--line-strong)" },
  never: { label: "Pas encore vu·e", color: "var(--ink-soft)", dot: "transparent" },
};

function duration(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "moins d’une minute";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h ${String(min % 60).padStart(2, "0")}` : `${Math.floor(h / 24)} j`;
}

function StudentCard({ c, now, onOpen }: { c: LiveCard; now: number; onOpen: () => void }) {
  const look = LOOK[c.state];
  const on = c.state === "stuck" || c.state === "active";
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={spring}
      className="list-none cursor-pointer rounded-(--radius) border p-4 transition-transform hover:-translate-y-0.5"
      role="button"
      tabIndex={0}
      aria-label={`Voir le code de ${c.name}`}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen())}
      style={{
        background: "var(--paper)",
        borderColor: c.state === "stuck" ? look.color : "var(--line)",
        boxShadow: c.state === "stuck" ? `0 0 0 3px color-mix(in srgb, ${look.color} 18%, transparent)` : undefined,
        opacity: on ? 1 : 0.72,
      }}
    >
      <div className="flex items-center gap-3">
        <div className="relative">
          <Avatar name={c.name} id={c.id} />
          <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5">
            {on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: look.dot }} />}
            <span className="relative inline-flex h-3.5 w-3.5 rounded-full" style={{ background: look.dot, boxShadow: "0 0 0 2px var(--paper)" }} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate font-semibold">{c.name}</p>
          <p className="m-0 text-[12.5px] font-semibold" style={{ color: look.color }}>
            {look.label}
            {c.via === "vscode" && on ? " · 💻 VS Code" : ""}
          </p>
        </div>
      </div>
      <div className="mt-3 text-[13.5px] leading-snug" style={{ color: "var(--ink-soft)" }}>
        {c.state === "never" ? (
          <p className="m-0">N’a pas encore ouvert KyaCode avec son compte depuis qu’il ou elle est dans la classe.</p>
        ) : on && c.exerciseTitle ? (
          <>
            <p className="m-0 truncate" style={{ color: "var(--ink)" }}>
              {c.done ? "✓ " : ""}« {c.exerciseTitle} »
            </p>
            <p className="m-0 truncate">{c.chapterTitle}</p>
            <p className="m-0 mt-1.5 flex flex-wrap gap-x-3">
              <span>⏱ {duration(now - (c.since ?? now))}</span>
              <span style={{ color: c.fails > 5 ? LOOK.stuck.color : undefined }}>✗ {c.fails} essai{c.fails > 1 ? "s" : ""} raté{c.fails > 1 ? "s" : ""}</span>
            </p>
          </>
        ) : on ? (
          <p className="m-0">Sur KyaCode, pas encore dans un exercice.</p>
        ) : (
          <p className="m-0">Vu·e il y a {duration(now - (c.seenAt ?? now))}{c.exerciseTitle ? `, sur « ${c.exerciseTitle} »` : ""}.</p>
        )}
      </div>
    </motion.li>
  );
}

export function LiveBoard({ classId }: { classId: string }) {
  const [cards, setCards] = useState<LiveCard[] | null>(null);
  const [at, setAt] = useState<{ server: number; local: number } | null>(null);
  const [tick, setTick] = useState(() => Date.now());
  const [failed, setFailed] = useState(false);
  // ?eleve=…&exercice=… (notification « t’a répondu ») ouvre directement le code de cet élève.
  const [open, setOpen] = useState<{ id: string; exerciseId?: string } | null>(() => {
    const q = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
    const id = q.get("eleve");
    return id ? { id, exerciseId: q.get("exercice") ?? undefined } : null;
  });
  const close = () => {
    setOpen(null);
    if (window.location.search.includes("eleve=")) window.history.replaceState(null, "", window.location.pathname); // sinon il se rouvrirait
  };

  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`/api/classes/${classId}/live`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { now: number; students: LiveCard[] };
        if (stop) return;
        setCards(data.students);
        setAt({ server: data.now, local: Date.now() });
        setFailed(false);
      } catch {
        if (!stop) setFailed(true);
      }
    };
    void load();
    const t = window.setInterval(load, REFRESH_MS);
    const clock = window.setInterval(() => setTick(Date.now()), 1000);
    const onVisible = () => !document.hidden && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      window.clearInterval(t);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [classId]);

  if (!cards) {
    return <Card><p className="m-0" style={{ color: "var(--ink-soft)" }}>{failed ? "Impossible de lire la classe pour l’instant. Nouvel essai dans 10 secondes…" : "Chargement de la classe…"}</p></Card>;
  }
  if (cards.length === 0) {
    return <Card><EmptyState title="Aucun élève pour l’instant" text="Invite des élèves (onglet « Inviter ») : tu les verras travailler ici." /></Card>;
  }

  // L'heure du serveur, avancée de ce qui s'est écoulé ici depuis la dernière lecture.
  const now = at ? at.server + (tick - at.local) : tick;
  const count = (s: LiveState) => cards.filter((c) => c.state === s).length;
  const stuck = count("stuck");
  const active = count("active") + stuck;
  const ago = at ? Math.max(0, Math.round((tick - at.local) / 1000)) : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
        <span><b style={{ color: LOOK.active.color }}>{active}</b> en train de travailler</span>
        <span><b style={{ color: stuck ? LOOK.stuck.color : undefined }}>{stuck}</b> peut-être bloqué·e{stuck > 1 ? "s" : ""}</span>
        <span style={{ color: "var(--ink-soft)" }}>sur {cards.length} élève{cards.length > 1 ? "s" : ""}</span>
        <span className="ml-auto text-[12.5px]" style={{ color: failed ? LOOK.stuck.color : "var(--ink-soft)" }}>
          {failed ? "Connexion perdue, nouvel essai…" : `Mis à jour il y a ${ago} s`}
        </span>
      </div>
      <ul className="m-0 grid grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence initial={false}>
          {cards.map((c) => (
            <StudentCard key={c.id} c={c} now={now} onOpen={() => setOpen({ id: c.id })} />
          ))}
        </AnimatePresence>
      </ul>
      <p className="m-0 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
        Bloqué·e ? = sur le même exercice depuis plus de 10 minutes, ou plus de 5 essais ratés, sans l’avoir réussi.
        Un·e élève est actif·ve s’il ou elle a agi sur KyaCode (site ou VS Code) dans les 2 dernières minutes.
        Clique sur un·e élève pour voir son code en direct et lui laisser un commentaire.
      </p>
      <AnimatePresence>{open && <StudentLivePanel key={open.id} classId={classId} studentId={open.id} exerciseId={open.exerciseId} onClose={close} />}</AnimatePresence>
    </div>
  );
}
