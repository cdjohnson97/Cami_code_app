"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Card,
  Tabs,
  TabPanel,
  CodeChip,
  EmptyState,
  Loading,
  Message,
  PageHeader,
  Shell,
  StatCard,
  StatGrid,
  ease,
  formatDate,
} from "@/components/staff/kit";
import { devoirWhen } from "@/lib/devoirs";
import { Icon } from "@/components/staff/icons";
import { ClassChat } from "@/components/class/ClassChat";
import { ChallengePanel } from "@/components/class/ChallengePanel";

type Annonce = { id: string; title: string; content: string; createdAt: string };
type DevoirExercise = { id: string; title: string; chapterId: string | null; chapterTitle: string; href?: string | null; custom?: boolean; status?: "passed" | "started" | "todo"; late?: boolean };
type Devoir = { id: string; exerciseId: string; exercises?: DevoirExercise[]; title: string; dueDate: string | null; startAt?: string | null; endAt?: string | null; createdAt: string; passed?: number; total?: number; state?: "done" | "in_progress" | "todo" };
type Badge = { id: string; name: string; description: string; icon: string; mine?: boolean };
type News = { counts?: { devoirs: number; annonces: number; badges: number; messages: number; defi?: number } };
type TabKey = "devoirs" | "examens" | "exercices" | "defi" | "discussion" | "annonces" | "badges";
const TAB_KEYS: TabKey[] = ["devoirs", "examens", "exercices", "defi", "discussion", "annonces", "badges"];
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
  // Heure lue une fois par affichage de la page (règle de pureté du rendu).
  const [now] = useState(() => Date.now());
  const [badges, setBadges] = useState<Badge[]>([]);
  const [classe, setClasse] = useState<{ id: string; code: string; name: string } | null>(null);
  const [news, setNews] = useState<News["counts"]>(undefined);
  // ?onglet=… (lien de l'accueil) ouvre directement un onglet.
  const [tab, setTab] = useState<TabKey>(() => {
    const asked = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("onglet") : null;
    return TAB_KEYS.find((k) => k === asked) ?? "devoirs";
  });

  const load = useCallback(async () => {
    try {
      const meR = await fetch("/api/me");
      if (meR.status === 401) throw new Error("Connecte-toi pour retrouver ta classe, tes devoirs et tes annonces.");
      if (!meR.ok) throw new Error("Impossible de charger ton espace élève.");
      const meData: Me = await meR.json();
      setMe(meData);
      if (meData.role !== "student" || !meData.classId) return;

      void fetch("/api/eleve/nouveautes", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: News | null) => d?.counts && setNews(d.counts))
        .catch(() => {});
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

  // Fini = tous les exercices du devoir réussis (calculé par le serveur depuis la progression).
  const pending = useMemo(() => devoirs.filter((d) => d.state !== "done"), [devoirs]);
  const homework = useMemo(() => devoirs.filter((d) => !d.endAt), [devoirs]);
  const exams = useMemo(() => devoirs.filter((d) => !!d.endAt), [devoirs]);
  // Les exercices écrits par le ou la prof, une fois chacun, avec le devoir où ils sont.
  const customs = useMemo(() => {
    const seen = new Map<string, DevoirExercise & { devoir: string; locked: boolean }>();
    for (const d of devoirs)
      for (const e of d.exercises ?? []) if (e.custom && !seen.has(e.id)) seen.set(e.id, { ...e, devoir: d.title, locked: devoirWhen(d, now).phase === "upcoming" });
    return [...seen.values()];
  }, [devoirs, now]);

  // Ouvrir un onglet = ses nouveautés sont vues (la discussion se marque toute seule en se chargeant).
  useEffect(() => {
    const key = tab === "devoirs" || tab === "examens" ? "devoirs" : tab === "annonces" ? "annonces" : tab === "badges" ? "badges" : null;
    if (!key || !classe || !news?.[key]) return;
    void fetch("/api/eleve/nouveautes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: [key] }) }).then(() =>
      setNews((n) => (n ? { ...n, [key]: 0 } : n)),
    );
  }, [tab, classe, news]);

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

  const renderDevoir = (d: Devoir, i: number) => {
                  const done = d.state === "done";
                  const when = devoirWhen(d, now);
                  const due = done
                    ? { text: "Fini 🎉", tone: "success" as const }
                    : d.endAt
                      ? { text: `📝 ${when.text}`, tone: when.phase === "closed" ? ("error" as const) : ("warn" as const) }
                      : dueLabel(d.dueDate);
                  // Examen pas encore commencé : on voit l'heure, pas encore les exercices à ouvrir.
                  const locked = when.phase === "upcoming";
                  const exercises = d.exercises ?? [];
                  return (
                    <motion.div key={d.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: i * 0.05, ease }}>
                      <Card className="p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-[12px]" style={{ background: TONE[due.tone].bg, color: TONE[due.tone].fg }}>
                            <Icon name={done ? "check" : "calendar"} size={19} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">{d.title}</p>
                            <p className="text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                              {d.passed ?? 0} / {d.total ?? exercises.length} exercice{(d.total ?? exercises.length) > 1 ? "s" : ""} réussi{(d.passed ?? 0) > 1 ? "s" : ""}
                            </p>
                          </div>
                          <span className="flex-none rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: TONE[due.tone].bg, color: TONE[due.tone].fg }}>
                            {due.text}
                          </span>
                        </div>
                        <ul className="m-0 mt-3 flex list-none flex-col gap-1 p-0 sm:pl-[52px]">
                          {exercises.map((e) => {
                            const look = e.status === "passed" ? { s: "✓", c: "#1E9150", t: e.late ? "réussi (en retard)" : "réussi" } : e.status === "started" ? { s: "✗", c: "#C46F12", t: "pas encore réussi" } : { s: "—", c: "var(--ink-faint)", t: "à faire" };
                            const body = (
                              <>
                                <span className="w-5 text-center font-bold" style={{ color: look.c }} aria-hidden>{look.s}</span>
                                <span className="min-w-0 flex-1 truncate">{e.title}<span className="ml-2 text-[12px]" style={{ color: "var(--ink-faint)" }}>{e.chapterTitle}</span></span>
                                <span className="shrink-0 text-[12px] font-semibold" style={{ color: look.c }}>{look.t}</span>
                              </>
                            );
                            return (
                              <li key={e.id}>
                                {(e.href ?? (e.chapterId ? `/chapitre/${e.chapterId}` : null)) && (e.status !== "passed" || e.custom) && !locked ? (
                                  <Link href={e.href ?? `/chapitre/${e.chapterId}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[14px] no-underline hover:bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]" style={{ color: "var(--ink)" }}>
                                    {body}
                                    <Icon name="arrowRight" size={14} />
                                  </Link>
                                ) : (
                                  <div className="flex items-center gap-2 px-2 py-1.5 text-[14px]">{body}</div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </Card>
                    </motion.div>
                  );
                };

  const list = (items: Devoir[], empty: { title: string; text: string }) =>
    items.length === 0 ? (
      <Card>
        <EmptyState title={empty.title} text={empty.text} mood="victory" />
      </Card>
    ) : (
      <div className="flex flex-col gap-3">
        <AnimatePresence initial={false}>{items.map(renderDevoir)}</AnimatePresence>
      </div>
    );
  const mineBadges = badges.filter((b) => b.mine);

  return (
    <Shell>
      <PageHeader
        eyebrow="Ma classe"
        title={classe.name}
        subtitle={firstName ? `Mbote ${firstName} ! Tes devoirs, tes examens, la discussion et les annonces de ta classe.` : "Tes devoirs, tes examens, la discussion et les annonces de ta classe."}
        mood={pending.length ? "coding" : "clap"}
        actions={<CodeChip code={classe.code} size="sm" />}
      />

      <StatGrid>
        <StatCard index={0} icon="calendar" tone={pending.length ? "warn" : "success"} label="Devoirs et examens à finir" value={pending.length} />
        <StatCard index={1} icon="check" tone="success" label="Finis" value={devoirs.length - pending.length} />
        <StatCard index={2} icon="megaphone" tone="ia" label="Annonces" value={annonces.length} />
        <StatCard index={3} icon="trophy" tone="accent" label="Mes badges" value={mineBadges.length} />
      </StatGrid>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "devoirs", label: "Devoirs", icon: "calendar", count: news?.devoirs || undefined },
          { key: "examens", label: "Examens", icon: "clock", count: exams.filter((d) => d.state !== "done").length || undefined },
          { key: "exercices", label: "Exercices du prof", icon: "edit", count: customs.filter((e) => e.status !== "passed").length || undefined },
          { key: "defi", label: "Défi de la semaine", icon: "trophy", count: news?.defi ? 1 : undefined },
          { key: "discussion", label: "Discussion", icon: "users", count: news?.messages || undefined },
          { key: "annonces", label: "Annonces", icon: "megaphone", count: news?.annonces || undefined },
          { key: "badges", label: "Badges", icon: "trophy", count: news?.badges || undefined },
        ]}
      />

      <div className="mt-5">
        {tab === "devoirs" && <TabPanel k="devoirs">{list(homework, { title: "Aucun devoir pour l’instant", text: "Profites-en pour avancer dans le parcours !" })}</TabPanel>}
        {tab === "examens" && (
          <TabPanel k="examens">
            <p className="m-0 mb-3 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
              Un examen a une heure de début et une heure de fin : ses exercices s’ouvrent au début, et une réussite après la fin compte « en retard ».
            </p>
            {list(exams, { title: "Aucun examen prévu", text: "Ton prof n’a pas programmé d’examen." })}
          </TabPanel>
        )}
        {tab === "exercices" && (
          <TabPanel k="exercices">
            {customs.length === 0 ? (
              <Card>
                <EmptyState title="Pas encore d’exercice de ton prof" text="Quand ton prof écrit ses propres exercices et les met dans un devoir, tu les retrouves ici." />
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {customs.map((e) => {
                  const done = e.status === "passed";
                  const inner = (
                    <Card hover={!e.locked} className="flex h-full items-center gap-3 p-4">
                      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] text-[20px]" style={{ background: done ? TONE.success.bg : TONE.accent.bg }}>{done ? "✅" : "✏️"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{e.title}</span>
                        <span className="block text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                          {e.devoir} · {e.locked ? "s’ouvre au début de l’examen" : done ? "réussi" : e.status === "started" ? "commencé" : "à faire"}
                        </span>
                      </span>
                      {!e.locked && <Icon name="arrowRight" size={16} />}
                    </Card>
                  );
                  return e.locked || !e.href ? <div key={e.id}>{inner}</div> : <Link key={e.id} href={e.href} className="no-underline" style={{ color: "var(--ink)" }}>{inner}</Link>;
                })}
              </div>
            )}
          </TabPanel>
        )}
        {tab === "defi" && (
          <TabPanel k="defi">
            <ChallengePanel classId={classe.id} />
          </TabPanel>
        )}
        {tab === "discussion" && (
          <TabPanel k="discussion">
            <ClassChat classId={classe.id} onSeen={() => setNews((n) => (n && n.messages ? { ...n, messages: 0 } : n))} />
          </TabPanel>
        )}
        {tab === "annonces" && (
          <TabPanel k="annonces">
            {annonces.length === 0 ? (
              <Card>
                <EmptyState title="Pas d’annonce" text="Ton enseignant·e n’a encore rien publié." />
              </Card>
            ) : (
              <div className="max-h-[min(65vh,600px)] overflow-y-auto rounded-2xl border p-4 pl-6 [scrollbar-width:thin]" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
                <ol className="m-0 flex list-none flex-col gap-4 border-l-2 p-0 pl-5" style={{ borderColor: "var(--accent-soft)" }}>
                  {annonces.map((a, i) => (
                    <motion.li key={a.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: Math.min(i, 8) * 0.04, ease }} className="relative">
                      <span aria-hidden="true" className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2" style={{ background: "var(--paper)", borderColor: "var(--accent)" }} />
                      <p className="m-0 text-[11.5px] font-semibold" style={{ color: "var(--accent)" }}>{formatDate(a.createdAt)}</p>
                      <p className="m-0 mt-0.5 font-semibold">{a.title}</p>
                      <p className="m-0 mt-1 whitespace-pre-line break-words text-[13.5px]" style={{ color: "var(--ink-soft)" }}>{a.content}</p>
                    </motion.li>
                  ))}
                </ol>
              </div>
            )}
          </TabPanel>
        )}
        {tab === "badges" && (
          <TabPanel k="badges">
            <p className="m-0 mb-3 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
              Ton prof crée des badges pour la classe et les décerne à ceux qui les méritent (entraide, persévérance, défi réussi…).
            </p>
            {badges.length === 0 ? (
              <Card>
                <EmptyState title="Pas encore de badge" text="Ton prof n’a pas encore créé de badge pour la classe." mood="victory" />
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[...badges].sort((x, y) => Number(!!y.mine) - Number(!!x.mine)).map((b, i) => (
                  <motion.div key={b.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} whileHover={b.mine ? { y: -3, rotate: -1 } : undefined} transition={{ duration: 0.3, delay: i * 0.04, ease }}>
                    <Card className="flex items-center gap-3 p-4">
                      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full text-[26px]" style={{ background: b.mine ? "var(--warn-soft)" : "var(--bg-soft)", filter: b.mine ? undefined : "grayscale(1)", opacity: b.mine ? 1 : 0.55 }}>
                        {b.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold">{b.name}</span>
                        <span className="block text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{b.description}</span>
                        <span className="mt-0.5 block text-[11.5px] font-semibold" style={{ color: b.mine ? "var(--success)" : "var(--ink-faint)" }}>{b.mine ? "✓ Reçu" : "À gagner"}</span>
                      </span>
                    </Card>
                  </motion.div>
                ))}
              </div>
            )}
          </TabPanel>
        )}
      </div>
    </Shell>
  );
}
