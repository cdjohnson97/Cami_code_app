"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { alertError, confirmAction, toast } from "@/lib/swal";
import { QrCode } from "@/components/QrCode";
import { classJoinUrl } from "@/lib/classJoin";
import { flatChapters } from "@/lib/progress";
import {
  Avatar,
  Button,
  Card,
  CodeChip,
  EmptyState,
  Field,
  HeadRow,
  Loading,
  Message,
  ProgressBar,
  Reveal,
  Row,
  Shell,
  StatCard,
  StatGrid,
  TableCard,
  Tabs,
  TabPanel,
  ease,
  fieldCls,
  fieldStyle,
  formatDate,
} from "@/components/staff/kit";
import { Icon } from "@/components/staff/icons";
import { LiveBoard } from "@/components/staff/LiveBoard";

type Student = { id: string; name: string | null; email: string | null; completed: number; total: number; pct: number; streak: number; lastVisitDay: string | null };
type Devoir = { id: string; title: string; exerciseId: string; dueDate: string | null; createdAt: string };
type Annonce = { id: string; title: string; content: string; createdAt: string };
type Badge = { id: string; name: string; description: string; icon: string };
type Soumis = { id: string; userId: string; name: string | null; email: string | null; status: string; submittedAt: string | null; note: string | null };
type ClassInfo = { id: string; code: string; name: string; memberCount: number; codeExpiresAt: string | null; maxStudents: number | null };
type StatsResponse = {
  class: ClassInfo;
  stats: { totalStudents: number; avgPct: number; completedCourse: number; totalExercises: number };
  students: Student[];
  devoirs: Devoir[];
};

type TabKey = "live" | "eleves" | "devoirs" | "annonces" | "badges" | "partage";

const BACK = { href: "/enseignant", label: "Mes classes" };
const BADGE_ICONS = ["🏅", "⭐", "🚀", "🧠", "💡", "🔥", "🎯", "🏆", "🌟", "💪"];

/** Every exercise of the course, grouped by chapter, for the homework picker. */
function useExerciseIndex() {
  return useMemo(() => {
    const groups = flatChapters().map(({ phase, chapter }) => ({
      label: `${phase.shortLabel} · ${chapter.title}`,
      exercises: chapter.exercises.map((ex) => ({ id: ex.id, title: ex.title })),
    }));
    const titles = new Map<string, string>();
    for (const g of groups) for (const ex of g.exercises) titles.set(ex.id, `${ex.title} (${g.label})`);
    return { groups, titles };
  }, []);
}

async function send(url: string, method: string, body?: object) {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, error: (d as { error?: string }).error };
}

export default function EnseignantClassDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<StatsResponse | null>(null);
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // ?onglet=devoirs (lien du tableau de bord) ouvre directement cet onglet.
  const [tab, setTab] = useState<TabKey>(() => {
    const asked = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("onglet") : null;
    return (["live", "eleves", "devoirs", "annonces", "badges", "partage"] as const).find((k) => k === asked) ?? "live";
  });
  const [openDevoir, setOpenDevoir] = useState<string | null>(null);
  const [soumis, setSoumis] = useState<Record<string, Soumis[]>>({});
  const [badgeIcon, setBadgeIcon] = useState("🏅");
  const [busy, setBusy] = useState(false);
  const [joinUrl, setJoinUrl] = useState("");
  const { groups, titles } = useExerciseIndex();

  const load = useCallback(async () => {
    try {
      const [statsR, badgesR, annoncesR] = await Promise.all([
        fetch(`/api/classes/${id}/stats`),
        fetch(`/api/classes/${id}/badges`),
        fetch(`/api/annonces?classId=${id}`),
      ]);
      if (statsR.status === 403) throw new Error("Seul·e l'enseignant·e de cette classe (ou un admin) peut l'ouvrir ici.");
      if (!statsR.ok || !badgesR.ok || !annoncesR.ok) throw new Error("Impossible de charger la classe.");
      const [stats, badgesData, annoncesData] = await Promise.all([statsR.json(), badgesR.json(), annoncesR.json()]);
      setData(stats);
      setJoinUrl(classJoinUrl(stats.class.code));
      setBadges(badgesData.badges ?? []);
      setAnnonces(annoncesData.annonces ?? []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger la classe.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load from the API
    void load();
  }, [load]);

  async function handleCreateDevoir(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const title = String(fd.get("title") ?? "").trim();
    const exerciseId = String(fd.get("exerciseId") ?? "");
    const dueDate = String(fd.get("dueDate") ?? "") || null;
    if (!title || !exerciseId) return void alertError("Donne un titre et choisis un exercice.");
    setBusy(true);
    const r = await send("/api/devoirs", "POST", { classId: id, exerciseId, title, dueDate });
    setBusy(false);
    if (!r.ok) return void alertError(r.error ?? "Impossible de créer le devoir.");
    form.reset();
    void toast("Devoir créé");
    void load();
  }

  async function handleDeleteDevoir(d: Devoir) {
    const ok = await confirmAction({ title: "Supprimer ce devoir ?", text: `« ${d.title} » disparaîtra de l'espace des élèves.`, confirm: "Supprimer", danger: true });
    if (!ok) return;
    const r = await send(`/api/devoirs/${d.id}`, "DELETE");
    if (!r.ok) return void alertError(r.error ?? "Impossible de supprimer le devoir.");
    void toast("Devoir supprimé");
    void load();
  }

  async function toggleSoumis(devoirId: string) {
    if (openDevoir === devoirId) return setOpenDevoir(null);
    setOpenDevoir(devoirId);
    const r = await fetch(`/api/devoirs/${devoirId}/soumis`);
    if (!r.ok) return void alertError("Impossible de charger les rendus.");
    const d = await r.json();
    setSoumis((s) => ({ ...s, [devoirId]: d.soumis ?? [] }));
  }

  async function handleCreateAnnonce(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const title = String(fd.get("title") ?? "").trim();
    const content = String(fd.get("content") ?? "").trim();
    if (!title || !content) return void alertError("Il faut un titre et un message.");
    setBusy(true);
    const r = await send("/api/annonces", "POST", { classId: id, title, content });
    setBusy(false);
    if (!r.ok) return void alertError(r.error ?? "Impossible de publier l'annonce.");
    form.reset();
    void toast("Annonce publiée");
    void load();
  }

  async function handleCreateBadge(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get("name") ?? "").trim();
    const description = String(fd.get("description") ?? "").trim();
    if (!name || !description) return void alertError("Il faut un nom et une description.");
    setBusy(true);
    const r = await send(`/api/classes/${id}/badges`, "POST", { name, description, icon: badgeIcon });
    setBusy(false);
    if (!r.ok) return void alertError(r.error ?? "Impossible de créer le badge.");
    form.reset();
    void toast("Badge créé");
    void load();
  }

  async function handleRemoveStudent(s: Student) {
    const ok = await confirmAction({
      title: "Retirer cet élève ?",
      text: `${s.name || s.email || "Cet élève"} ne fera plus partie de la classe. Sa progression est gardée sur son compte.`,
      confirm: "Retirer",
      danger: true,
      icon: "question",
    });
    if (!ok) return;
    const r = await send("/api/classes", "POST", { action: "removeMember", classId: id, userId: s.id });
    if (!r.ok) return void alertError(r.error ?? "Impossible de retirer l'élève.");
    void toast("Élève retiré·e");
    void load();
  }

  async function handleExport() {
    const r = await fetch(`/api/export/classes/${id}`);
    if (!r.ok) return void alertError("Impossible d'exporter la classe.");
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `classe-${(data?.class.name ?? id).replace(/[^\p{L}\p{N}_-]+/gu, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    void toast("Export téléchargé");
  }

  if (loading)
    return (
      <Shell back={BACK}>
        <Loading label="Chargement de la classe…" />
      </Shell>
    );
  if (error || !data)
    return (
      <Shell back={BACK}>
        <Message text={error ?? "Classe introuvable."} />
      </Shell>
    );

  const { class: cls, stats, students, devoirs } = data;
  const expired = cls.codeExpiresAt ? new Date(cls.codeExpiresAt) < new Date() : false;

  return (
    <Shell back={BACK}>
      <Reveal>
        <Card className="mb-8 p-5 md:p-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
              <div className="mb-1 text-[12px] font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--accent)" }}>
                Ma classe
              </div>
              <h1 className="mb-3 font-display text-[30px] font-semibold leading-tight md:text-[36px]">{cls.name}</h1>
              <div className="flex flex-wrap items-center gap-3">
                <CodeChip code={cls.code} />
                {cls.codeExpiresAt && (
                  <span
                    className="rounded-full px-2.5 py-1 text-[12px] font-semibold"
                    style={{ background: expired ? "var(--error-soft)" : "var(--warn-soft)", color: expired ? "var(--error)" : "var(--warn)" }}
                  >
                    {expired ? "Code expiré" : `Expire le ${formatDate(cls.codeExpiresAt)}`}
                  </span>
                )}
                {cls.maxStudents && (
                  <span className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                    {stats.totalStudents}/{cls.maxStudents} élèves
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" icon="download" onClick={() => void handleExport()}>
                Export CSV
              </Button>
              <Link href={`/enseignant/parametres?classe=${cls.id}`} className="no-underline">
                <Button variant="soft" icon="settings">
                  Réglages
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </Reveal>

      <StatGrid>
        <StatCard index={0} icon="users" label="Élèves" value={stats.totalStudents} />
        <StatCard index={1} icon="chart" tone="ia" label="Progression moyenne" value={stats.avgPct} suffix=" %" />
        <StatCard index={2} icon="flag" tone="success" label="Parcours terminés" value={stats.completedCourse} />
        <StatCard index={3} icon="calendar" tone="warn" label="Devoirs" value={devoirs.length} />
      </StatGrid>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "live", label: "En direct", icon: "clock" },
          { key: "eleves", label: "Élèves", icon: "users", count: students.length },
          { key: "devoirs", label: "Devoirs", icon: "calendar", count: devoirs.length },
          { key: "annonces", label: "Annonces", icon: "megaphone", count: annonces.length },
          { key: "badges", label: "Badges", icon: "trophy", count: badges.length },
          { key: "partage", label: "Inviter", icon: "qr" },
        ]}
      />

      <TabPanel k={tab}>
        {tab === "live" && <LiveBoard classId={id} />}
        {tab === "eleves" &&
          (students.length === 0 ? (
            <Card>
              <EmptyState
                title="Aucun élève pour l'instant"
                text="Partage le code de la classe (onglet « Inviter ») : les élèves le saisissent dans Réglages ou scannent le QR code."
                action={
                  <Button icon="qr" onClick={() => setTab("partage")}>
                    Inviter des élèves
                  </Button>
                }
              />
            </Card>
          ) : (
            <TableCard minWidth={640}>
              <thead>
                <HeadRow columns={["Élève", "Progression", "Exercices", "Série", ""]} />
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {[...students]
                    .sort((a, b) => b.pct - a.pct)
                    .map((s, i) => (
                      <Row key={s.id} index={i}>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-3">
                            <Avatar name={s.name || s.email || "?"} />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold">{s.name || "(sans nom)"}</span>
                              <span className="block truncate text-[12px]" style={{ color: "var(--ink-faint)" }}>
                                {s.email || "—"}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <ProgressBar pct={s.pct} />
                        </td>
                        <td className="px-4 py-3 tabular-nums" style={{ color: "var(--ink-soft)" }}>
                          {s.completed}/{s.total}
                        </td>
                        <td className="px-4 py-3" style={{ color: "var(--ink-soft)" }}>
                          <span className="inline-flex items-center gap-1">
                            <span style={{ color: s.streak ? "var(--warn)" : "var(--ink-faint)" }}>
                              <Icon name="fire" size={15} />
                            </span>
                            {s.streak}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button size="sm" variant="danger" icon="x" title={`Retirer ${s.name || s.email || "cet élève"}`} onClick={() => void handleRemoveStudent(s)} />
                        </td>
                      </Row>
                    ))}
                </AnimatePresence>
              </tbody>
            </TableCard>
          ))}

        {tab === "devoirs" && (
          <>
            <Card className="mb-5 p-4 md:p-5">
              <form onSubmit={handleCreateDevoir} className="grid grid-cols-1 gap-3 md:grid-cols-[1.2fr_1.6fr_0.9fr_auto] md:items-end">
                <Field label="Titre du devoir">
                  <input name="title" required maxLength={100} placeholder="Ex. : Boucles — à rendre lundi" className={fieldCls} style={fieldStyle} />
                </Field>
                <Field label="Exercice du parcours">
                  <select name="exerciseId" required defaultValue="" className={fieldCls} style={fieldStyle}>
                    <option value="" disabled>
                      Choisir un exercice…
                    </option>
                    {groups.map((g) => (
                      <optgroup key={g.label} label={g.label}>
                        {g.exercises.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {ex.title}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </Field>
                <Field label="Date limite">
                  <input name="dueDate" type="date" className={fieldCls} style={fieldStyle} />
                </Field>
                <Button type="submit" icon="plus" disabled={busy}>
                  Créer
                </Button>
              </form>
            </Card>
            {devoirs.length === 0 ? (
              <Card>
                <EmptyState title="Aucun devoir pour l'instant" text="Choisis un exercice du parcours ci-dessus, avec une date limite si tu veux." mood="idea" />
              </Card>
            ) : (
              <div className="flex flex-col gap-3">
                {devoirs.map((d, i) => {
                  const late = d.dueDate ? new Date(d.dueDate) < new Date() : false;
                  const rendus = soumis[d.id];
                  return (
                    <motion.div key={d.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: i * 0.04, ease }}>
                      <Card className="overflow-hidden">
                        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">{d.title}</p>
                            <p className="truncate text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                              {titles.get(d.exerciseId) ?? d.exerciseId}
                            </p>
                          </div>
                          <span
                            className="flex-none rounded-full px-2.5 py-1 text-[12px] font-semibold"
                            style={{
                              background: !d.dueDate ? "var(--accent-soft)" : late ? "var(--error-soft)" : "var(--warn-soft)",
                              color: !d.dueDate ? "var(--accent)" : late ? "var(--error)" : "var(--warn)",
                            }}
                          >
                            {d.dueDate ? `${late ? "Échu le" : "Pour le"} ${formatDate(d.dueDate)}` : "Sans date limite"}
                          </span>
                          <div className="flex flex-none gap-2">
                            <Button size="sm" variant={openDevoir === d.id ? "primary" : "ghost"} icon="check" onClick={() => void toggleSoumis(d.id)}>
                              Rendus
                            </Button>
                            <Button size="sm" variant="danger" icon="trash" title={`Supprimer ${d.title}`} onClick={() => void handleDeleteDevoir(d)} />
                          </div>
                        </div>
                        <AnimatePresence initial={false}>
                          {openDevoir === d.id && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.3, ease }}
                              className="overflow-hidden border-t"
                              style={{ borderColor: "var(--line)", background: "var(--bg)" }}
                            >
                              <div className="p-4">
                                {!rendus ? (
                                  <p className="text-[13px]" style={{ color: "var(--ink-faint)" }}>
                                    Chargement…
                                  </p>
                                ) : (
                                  <>
                                    <p className="mb-2 text-[13px] font-semibold" style={{ color: "var(--ink-soft)" }}>
                                      {rendus.length}/{stats.totalStudents} élève{stats.totalStudents > 1 ? "s ont" : " a"} rendu ce devoir
                                    </p>
                                    {rendus.length > 0 && (
                                      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                                        {rendus.map((s) => (
                                          <li key={s.id} className="flex flex-wrap items-center gap-2 text-[13px]">
                                            <Avatar name={s.name || s.email || "?"} size={26} />
                                            <span className="font-semibold">{s.name || s.email || "(sans nom)"}</span>
                                            <span style={{ color: "var(--ink-faint)" }}>
                                              {s.status === "termine" ? `rendu le ${formatDate(s.submittedAt)}` : "en cours"}
                                            </span>
                                            {s.note && <span style={{ color: "var(--ink-soft)" }}>· « {s.note} »</span>}
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </Card>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {tab === "annonces" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.2fr]">
            <Card className="h-fit p-4 md:p-5">
              <form onSubmit={handleCreateAnnonce} className="flex flex-col gap-3">
                <Field label="Titre">
                  <input name="title" required maxLength={100} placeholder="Ex. : Contrôle vendredi" className={fieldCls} style={fieldStyle} />
                </Field>
                <Field label="Message">
                  <textarea name="content" required maxLength={2000} rows={4} placeholder="Ce que tes élèves doivent savoir…" className={`${fieldCls} resize-y`} style={fieldStyle} />
                </Field>
                <Button type="submit" icon="megaphone" disabled={busy}>
                  Publier l&apos;annonce
                </Button>
              </form>
            </Card>
            {annonces.length === 0 ? (
              <Card>
                <EmptyState title="Aucune annonce pour l'instant" text="Elles s'affichent dans l'espace élève de chaque membre de la classe." />
              </Card>
            ) : (
              <ol className="relative m-0 flex list-none flex-col gap-3 border-l-2 p-0 pl-5" style={{ borderColor: "var(--accent-soft)" }}>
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
          </div>
        )}

        {tab === "badges" && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.2fr]">
            <Card className="h-fit p-4 md:p-5">
              <form onSubmit={handleCreateBadge} className="flex flex-col gap-3">
                <div>
                  <span className="mb-1.5 block text-[12.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>
                    Icône
                  </span>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Icône du badge">
                    {BADGE_ICONS.map((ic) => (
                      <motion.button
                        key={ic}
                        type="button"
                        role="radio"
                        aria-checked={badgeIcon === ic}
                        whileTap={{ scale: 0.85 }}
                        onClick={() => setBadgeIcon(ic)}
                        className="flex h-10 w-10 items-center justify-center rounded-[12px] border text-[20px] transition-colors"
                        style={{
                          borderColor: badgeIcon === ic ? "var(--accent)" : "var(--line)",
                          background: badgeIcon === ic ? "var(--accent-soft)" : "var(--bg)",
                        }}
                      >
                        {ic}
                      </motion.button>
                    ))}
                  </div>
                </div>
                <Field label="Nom du badge">
                  <input name="name" required maxLength={40} placeholder="Ex. : Persévérant·e" className={fieldCls} style={fieldStyle} />
                </Field>
                <Field label="Description">
                  <input name="description" required maxLength={140} placeholder="Ex. : A réussi tous les exercices des boucles" className={fieldCls} style={fieldStyle} />
                </Field>
                <Button type="submit" icon="trophy" disabled={busy}>
                  Créer le badge
                </Button>
              </form>
            </Card>
            {badges.length === 0 ? (
              <Card>
                <EmptyState title="Aucun badge pour l'instant" text="Les badges de classe s'affichent dans l'espace de tes élèves." mood="victory" />
              </Card>
            ) : (
              <div className="grid content-start gap-3 sm:grid-cols-2">
                {badges.map((b, i) => (
                  <motion.div
                    key={b.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileHover={{ y: -3, rotate: -1 }}
                    transition={{ duration: 0.3, delay: i * 0.05, ease }}
                  >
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
          </div>
        )}

        {tab === "partage" && (
          <Card className="p-5 md:p-8">
            <div className="grid items-center gap-8 md:grid-cols-[auto_1fr]">
              <div className="mx-auto rounded-[20px] border p-4" style={{ borderColor: "var(--line)", background: "#fff" }}>
                {joinUrl && <QrCode data={joinUrl} size={220} />}
              </div>
              <div>
                <h2 className="mb-2 font-display text-[24px] font-semibold">Invite tes élèves</h2>
                <p className="mb-4 text-[14px]" style={{ color: "var(--ink-soft)" }}>
                  Ils scannent le QR code avec leur téléphone, ou saisissent ce code dans <b>Réglages → Ma classe</b> de KyaCode.
                </p>
                <CodeChip code={cls.code} size="lg" />
                <p className="mt-4 break-all text-[12px]" style={{ color: "var(--ink-faint)" }}>
                  {joinUrl}
                </p>
              </div>
            </div>
          </Card>
        )}
      </TabPanel>
    </Shell>
  );
}
