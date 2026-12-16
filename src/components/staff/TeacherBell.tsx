"use client";

import { useRouter } from "next/navigation";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { teacherNotifications, type Dashboard, type TeacherNotif } from "@/lib/teacherDashboard";
import { useTeacherBoard } from "@/store/useTeacherBoard";
import { ago } from "./ActivityList";
import { Icon } from "./icons";

// Les notifications de l'enseignant·e (2026-12-16) : un petit bouton avec un nombre, à côté de « Se déconnecter »,
// sur toutes ses pages. Un clic ouvre la liste. Remplace la grande carte de l'accueil, jugée trop grosse.

const StudentLivePanel = lazy(() => import("./StudentLivePanel").then((m) => ({ default: m.StudentLivePanel })));

const REFRESH_MS = 60_000;
const SEEN_KEY = "cami_teacher_notifs_seen";
const LOOK: Record<TeacherNotif["kind"], { icon: string; bg: string }> = {
  stuck: { icon: "🆘", bg: "var(--warn-soft)" },
  finished: { icon: "✅", bg: "var(--success-soft)" },
  chat: { icon: "💬", bg: "var(--accent-soft)" },
};

function readSeen(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export default function TeacherBell() {
  const router = useRouter();
  const data = useTeacherBoard((s) => s.data);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>(readSeen); // chargé seulement dans le navigateur (voir kit.tsx)
  const [fresh, setFresh] = useState<string[]>([]); // pas encore vues au moment de l'ouverture : elles gardent un point
  const [student, setStudent] = useState<{ id: string; classId: string } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const tick = () => {
      // Sur l'accueil, le tableau de bord publie déjà ses données : pas de deuxième lecture.
      if (document.hidden || Date.now() - useTeacherBoard.getState().at < REFRESH_MS - 5_000) return;
      void fetch("/api/enseignant/tableau", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<Dashboard>) : null))
        .then((d) => d && useTeacherBoard.getState().publish(d))
        .catch(() => {});
    };
    const first = window.setTimeout(tick, 1_500);
    const t = window.setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const notifs = useMemo(() => (data?.classes ? teacherNotifications(data, null) : []), [data]);
  const unseen = open ? 0 : notifs.filter((n) => !seen.includes(n.key)).length;

  function toggle() {
    if (open) return setOpen(false);
    setFresh(notifs.filter((n) => !seen.includes(n.key)).map((n) => n.key));
    setOpen(true);
  }

  // Liste ouverte = tout est vu. On ne garde que ce qui existe encore : un·e élève qui se débloque puis se
  // rebloque redevient une nouveauté.
  useEffect(() => {
    if (!open) return;
    const keys = notifs.map((n) => n.key);
    setSeen(keys); // eslint-disable-line react-hooks/set-state-in-effect -- « vu » suit l'ouverture et les arrivées pendant qu'elle est ouverte
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify(keys));
    } catch {
      // stockage refusé : le nombre reviendra au prochain chargement
    }
  }, [open, notifs]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  function go(n: TeacherNotif) {
    setOpen(false);
    if (n.kind === "chat") router.push(`/enseignant/discussions?classe=${n.classId}`);
    else if (n.kind === "finished") router.push(`/enseignant/classes/${n.classId}?onglet=devoirs`);
    else if (n.studentId) setStudent({ id: n.studentId, classId: n.classId });
  }

  return (
    <div ref={wrap}>
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unseen ? `Notifications : ${unseen} nouvelle${unseen > 1 ? "s" : ""}` : "Notifications"}
        title="Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors hover:border-[var(--accent)]"
        style={{ borderColor: open ? "var(--accent)" : "var(--line-strong)", color: open ? "var(--accent)" : "var(--ink-soft)" }}
      >
        <Icon name="bell" size={17} />
        <AnimatePresence>
          {unseen > 0 && (
            <motion.span key={unseen} initial={{ scale: 0.4 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums" style={{ background: "#D6333A", color: "#fff" }}>
              {unseen > 99 ? "99+" : unseen}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          // Calé sur la barre du haut (son conteneur est `relative`) : pleine largeur sur téléphone.
          <motion.div
            role="dialog"
            aria-label="Notifications"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-x-4 top-14 z-40 overflow-hidden rounded-2xl border sm:left-auto sm:w-[380px] md:right-8"
            style={{ background: "var(--paper)", borderColor: "var(--line)", boxShadow: "0 18px 50px rgba(0, 0, 0, 0.22)", color: "var(--ink)" }}
          >
            <p className="m-0 border-b px-4 py-3 text-[15px] font-semibold" style={{ borderColor: "var(--line)" }}>Notifications</p>
            {!notifs.length ? (
              <p className="m-0 px-4 py-5 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>{data ? "Rien de nouveau : personne n’est bloqué, et aucun message ne t’attend." : "Chargement…"}</p>
            ) : (
              <ul className="m-0 flex max-h-[min(60vh,420px)] list-none flex-col gap-0.5 overflow-y-auto p-2 [scrollbar-width:thin]">
                {notifs.slice(0, 30).map((n) => (
                  <li key={n.key}>
                    <button type="button" onClick={() => go(n)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-[13.5px] hover:bg-[var(--bg-soft)]">
                      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-[15px]" style={{ background: LOOK[n.kind].bg }} aria-hidden>{LOOK[n.kind].icon}</span>
                      <span className={`min-w-0 flex-1 break-words ${fresh.includes(n.key) ? "font-semibold" : ""}`}>{n.text}</span>
                      <span className="flex-none text-[12px]" style={{ color: "var(--ink-faint)" }}>{ago((data?.now ?? n.at) - n.at)}</span>
                      {fresh.includes(n.key) && <span className="h-2 w-2 flex-none rounded-full" style={{ background: "#D6333A" }} aria-label="nouvelle" />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dans <body> : le flou de la barre du haut enfermerait un panneau plein écran. */}
      {/* Pas d'AnimatePresence ici : avec un panneau chargé à la demande, il ne se refermait plus. */}
      {student &&
        createPortal(
          <Suspense fallback={null}>
            <StudentLivePanel classId={student.classId} studentId={student.id} onClose={() => setStudent(null)} />
          </Suspense>,
          document.body,
        )}
    </div>
  );
}
