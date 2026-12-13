"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { alertError, confirmAction, toast } from "@/lib/swal";
import { findExerciseEntry } from "@/lib/staffExercises";
import {
  Button,
  Card,
  CodeChip,
  EmptyState,
  Loading,
  Message,
  PageHeader,
  Panel,
  Shell,
  StatCard,
  StatGrid,
  ease,
  formatDate,
} from "@/components/staff/kit";
import { Icon } from "@/components/staff/icons";

type Annonce = { id: string; title: string; content: string; createdAt: string };
type Devoir = { id: string; exerciseId: string; title: string; dueDate: string | null; createdAt: string; submitted?: boolean };
type Badge = { id: string; name: string; description: string; icon: string };
type Me = { role: string; classId: string | null; name: string | null; email: string | null; preferences?: { name?: string | null } | null };

const DAY = 86_400_000;

function dueLabel(due: string | null) {
  if (!due) return { text: "Sans date limite", tone: "accent" as const };
  const days = Math.ceil((new Date(due).getTime() - Date.now()) / DAY);
  if (days < 0) return { text: `En retard (${formatDate(due)})`, tone: "error" as const };
  if (days === 0) return { text: "Pour aujourd'hui", tone: "warn" as const };
  if (days === 1) return { text: "Pour demain", tone: "warn" as const };
  return { text: `Dans ${days} jours`, tone: days <= 3 ? ("warn" as const) : ("accent" as const) };
}

const TONE = {
  accent: { bg: "var(--accent-soft)", fg: "var(--accent)" },
  warn: { bg: "var(--warn-soft)", fg: "var(--warn)" },
  error: { bg: "var(--error-soft)", fg: "var(--error)" },
  success: { bg: "var(--success-soft)", fg: "var(--success)" },
};

export default function ElevePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const [devoirs, setDevoirs] = useState<Devoir[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [classe, setClasse] = useState<{ id: string; code: string; name: string } | null>(null);
  const [sending, setSending] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const meR = await fetch("/api/me");
      if (meR.status === 401) throw new Error("Connecte-toi pour retrouver ta classe, tes devoirs et tes annonces.");
      if (!meR.ok) throw new Error("Impossible de charger ton espace élève.");
      const meData: Me = await meR.json();
      setMe(meData);
      if (meData.role !== "student" || !meData.classId) return;

      const [clsR, annoncesR, devoirsR, badgesR] = await Promise.all([
        fetch(`/api/classes/${meData.classId}`),
        fetch(`/api/annonces?classId=${meData.classId}`),
        fetch(`/api/devoirs?classId=${meData.classId}`),
        fetch(`/api/classes/${meData.classId}/badges`),
      ]);
      if (!clsR.ok || !annoncesR.ok || !devoirsR.ok || !badgesR.ok) throw new Error("Impossible de charger ta classe.");
      const [cls, annoncesData, devoirsData, badgesData] = await Promise.all([clsR.json(), annoncesR.json(), devoirsR.json(), badgesR.json()]);
      setClasse({ id: cls.id, code: cls.code, name: cls.name });
      setAnnonces(annoncesData.annonces ?? []);
      setDevoirs(devoirsData.devoirs ?? []);
      setBadges(badgesData.badges ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger ton espace élève.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load from the API
    void load();
  }, [load]);

  async function handleSubmit(d: Devoir) {
    const ok = await confirmAction({
      title: "Rendre ce devoir ?",
      text: `« ${d.title} » sera marqué comme terminé pour ton enseignant·e.`,
      confirm: "Rendre",
      icon: "question",
    });
    if (!ok) return;
    setSending(d.id);
    const r = await fetch(`/api/devoirs/${d.id}/soumis`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "termine", note: null }),
    });
    setSending(null);
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      return void alertError((data as { error?: string }).error ?? "Impossible de rendre le devoir.");
    }
    setDevoirs((list) => list.map((x) => (x.id === d.id ? { ...x, submitted: true } : x)));
    void toast("Devoir rendu, bravo !");
  }

  const pending = useMemo(() => devoirs.filter((d) => !d.submitted), [devoirs]);

  if (loading)
    return (
      <Shell>
        <Loading label="Chargement de ta classe…" />
      </Shell>
    );
  if (error)
    return (
      <Shell>
        <Message text={error}>
          <Link href="/login?callbackUrl=/eleve" className="btn-primary btn-sm no-underline">
            Se connecter
          </Link>
        </Message>
      </Shell>
    );
  if (!me)
    return (
      <Shell>
        <Message text="Utilisateur introuvable." />
      </Shell>
    );
  if (me.role !== "student")
    return (
      <Shell>
        <Message text="Cette page est réservée aux élèves." mood="wink">
          <Link href={me.role === "admin" ? "/admin" : "/enseignant"} className="btn-primary btn-sm no-underline">
            {me.role === "admin" ? "Administration" : "Mon espace enseignant"}
          </Link>
        </Message>
      </Shell>
    );
  if (!me.classId || !classe)
    return (
      <Shell>
        <Message text="Tu n'es inscrit·e dans aucune classe pour l'instant. Demande le code d'invitation à 6 caractères à ton enseignant·e, puis saisis-le dans Réglages → Ma classe (ou scanne son QR code)." mood="curious">
          <Link href="/reglages" className="btn-primary btn-sm no-underline">
            Ouvrir les réglages
          </Link>
        </Message>
      </Shell>
    );

  const firstName = me.preferences?.name || me.name?.split(" ")[0] || null;

  return (
    <Shell>
      <PageHeader
        eyebrow="Ma classe"
        title={classe.name}
        subtitle={firstName ? `Mbote ${firstName} ! Voici les devoirs, les annonces et les badges de ta classe.` : "Voici les devoirs, les annonces et les badges de ta classe."}
        mood={pending.length ? "coding" : "clap"}
        actions={<CodeChip code={classe.code} size="sm" />}
      />

      <StatGrid>
        <StatCard index={0} icon="calendar" tone={pending.length ? "warn" : "success"} label="Devoirs à rendre" value={pending.length} />
        <StatCard index={1} icon="check" tone="success" label="Devoirs rendus" value={devoirs.length - pending.length} />
        <StatCard index={2} icon="megaphone" tone="ia" label="Annonces" value={annonces.length} />
        <StatCard index={3} icon="trophy" tone="accent" label="Badges de la classe" value={badges.length} />
      </StatGrid>

      <div className="grid gap-x-6 lg:grid-cols-[1.25fr_1fr]">
        <Panel icon="calendar" title="Devoirs">
          {devoirs.length === 0 ? (
            <Card>
              <EmptyState title="Aucun devoir pour l'instant" text="Profites-en pour avancer dans le parcours !" mood="victory" />
            </Card>
          ) : (
            <div className="flex flex-col gap-3">
              <AnimatePresence initial={false}>
                {devoirs.map((d, i) => {
                  const due = d.submitted ? { text: "Rendu", tone: "success" as const } : dueLabel(d.dueDate);
                  const entry = findExerciseEntry(d.exerciseId);
                  return (
                    <motion.div key={d.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: i * 0.05, ease }}>
                      <Card className="p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                          <span
                            className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px]"
                            style={{ background: TONE[due.tone].bg, color: TONE[due.tone].fg }}
                          >
                            <Icon name={d.submitted ? "check" : "calendar"} size={19} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">{d.title}</p>
                            <p className="truncate text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                              {entry ? `${entry.exerciseTitle} · ${entry.chapterTitle}` : d.exerciseId}
                            </p>
                          </div>
                          <span className="flex-none rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: TONE[due.tone].bg, color: TONE[due.tone].fg }}>
                            {due.text}
                          </span>
                        </div>
                        {!d.submitted && (
                          <div className="mt-3 flex flex-wrap gap-2 sm:pl-[52px]">
                            {entry && (
                              <Link href={`/chapitre/${entry.chapterId}`} className="no-underline">
                                <Button size="sm" variant="soft" icon="arrowRight">
                                  Ouvrir l&apos;exercice
                                </Button>
                              </Link>
                            )}
                            <Button size="sm" icon="check" disabled={sending === d.id} onClick={() => void handleSubmit(d)}>
                              {sending === d.id ? "Envoi…" : "J'ai terminé"}
                            </Button>
                          </div>
                        )}
                      </Card>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </Panel>

        <div>
          <Panel icon="megaphone" title="Annonces">
            {annonces.length === 0 ? (
              <Card>
                <EmptyState title="Pas d'annonce" text="Ton enseignant·e n'a encore rien publié." />
              </Card>
            ) : (
              <ol className="m-0 flex list-none flex-col gap-3 border-l-2 p-0 pl-5" style={{ borderColor: "var(--accent-soft)" }}>
                {annonces.map((a, i) => (
                  <motion.li key={a.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: i * 0.05, ease }} className="relative">
                    <span aria-hidden="true" className="absolute -left-[27px] top-4 h-3 w-3 rounded-full border-2" style={{ background: "var(--paper)", borderColor: "var(--accent)" }} />
                    <Card className="p-4">
                      <p className="font-semibold">{a.title}</p>
                      <p className="mt-1 whitespace-pre-line text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
                        {a.content}
                      </p>
                      <p className="mt-2 text-[11.5px]" style={{ color: "var(--ink-faint)" }}>
                        {formatDate(a.createdAt)}
                      </p>
                    </Card>
                  </motion.li>
                ))}
              </ol>
            )}
          </Panel>

          <Panel icon="trophy" title="Badges de la classe">
            {badges.length === 0 ? (
              <Card>
                <EmptyState title="Pas encore de badge" mood="victory" />
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {badges.map((b, i) => (
                  <motion.div key={b.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} whileHover={{ y: -3, rotate: -1 }} transition={{ duration: 0.3, delay: i * 0.05, ease }}>
                    <Card className="flex items-center gap-3 p-4">
                      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full text-[26px]" style={{ background: "var(--warn-soft)" }}>
                        {b.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold">{b.name}</span>
                        <span className="block text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
                          {b.description}
                        </span>
                      </span>
                    </Card>
                  </motion.div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>
    </Shell>
  );
}
