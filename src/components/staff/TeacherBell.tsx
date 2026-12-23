"use client";

import { useRouter } from "next/navigation";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { NotifBell } from "@/components/NotifBell";
import { teacherNotifications, type Dashboard, type TeacherNotif } from "@/lib/teacherDashboard";
import { useTeacherBoard } from "@/store/useTeacherBoard";

// Les notifications de l'enseignant·e (2026-12-16) : un petit bouton avec un nombre, à côté de « Se déconnecter »,
// sur toutes ses pages. Un clic ouvre la liste. Remplace la grande carte de l'accueil, jugée trop grosse.

const StudentLivePanel = lazy(() => import("./StudentLivePanel").then((m) => ({ default: m.StudentLivePanel })));

const REFRESH_MS = 60_000;
const LOOK: Record<TeacherNotif["kind"], { icon: string; bg: string }> = {
  stuck: { icon: "🆘", bg: "var(--warn-soft)" },
  finished: { icon: "✅", bg: "var(--success-soft)" },
  chat: { icon: "💬", bg: "var(--accent-soft)" },
  prive: { icon: "✉️", bg: "var(--accent-soft)" },
  reponse: { icon: "↩️", bg: "var(--accent-soft)" },
  late: { icon: "⏰", bg: "var(--error-soft)" },
};

export default function TeacherBell() {
  const router = useRouter();
  const data = useTeacherBoard((s) => s.data);
  const [student, setStudent] = useState<{ id: string; classId: string; exerciseId?: string } | null>(null);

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

  const notifs = useMemo(() => (data?.classes ? teacherNotifications(data, null) : null), [data]);

  function go(n: TeacherNotif) {
    // Déjà sur cette page : elle ne lit son adresse qu'à l'ouverture, donc on la rouvre.
    const open = (to: string) => (to.split("?")[0] === window.location.pathname ? window.location.assign(to) : router.push(to));
    if (n.kind === "chat") open(`/enseignant/discussions?classe=${n.classId}`);
    else if (n.kind === "prive") open(`/enseignant/discussions?classe=${n.classId}&eleve=${n.studentId}`);
    else if (n.kind === "finished" || n.kind === "late") open(`/enseignant/classes/${n.classId}?onglet=devoirs`);
    else if (n.studentId) setStudent({ id: n.studentId, classId: n.classId, exerciseId: n.exerciseId });
  }

  return (
    <>
      <NotifBell
        items={notifs && notifs.map((n) => ({ key: n.key, ...LOOK[n.kind], text: n.text, at: n.at, onPick: () => go(n) }))}
        now={data?.now ?? 0}
        storageKey="cami_teacher_notifs_seen"
        empty="Rien de nouveau depuis la dernière fois."
      />
      {/* Dans <body> : le flou de la barre du haut enfermerait un panneau plein écran. */}
      {/* Pas d'AnimatePresence ici : avec un panneau chargé à la demande, il ne se refermait plus. */}
      {student &&
        createPortal(
          <Suspense fallback={null}>
            <StudentLivePanel classId={student.classId} studentId={student.id} exerciseId={student.exerciseId} onClose={() => setStudent(null)} />
          </Suspense>,
          document.body,
        )}
    </>
  );
}
