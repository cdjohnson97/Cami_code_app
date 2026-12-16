"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { alertError, toast } from "@/lib/swal";
import {
  Avatar,
  Button,
  Card,
  CodeChip,
  Field,
  Loading,
  Message,
  PageHeader,
  Panel,
  Shell,
  StatCard,
  StatGrid,
  ease,
  fieldCls,
  fieldStyle,
} from "@/components/staff/kit";
import { ProfWelcome } from "@/components/staff/ProfWelcome";
import { Icon, type IconName } from "@/components/staff/icons";
import { DailyBars, Donut, HBars, type Slice } from "@/components/staff/dashboard/charts";
import { StudentLivePanel } from "@/components/staff/StudentLivePanel";
import { ActivityRow, ago } from "@/components/staff/ActivityList";
import { activityFeed, dailyCounts, liveSplit, pickClass, teacherNotifications, type Dashboard, type DashStudent, type TeacherNotif } from "@/lib/teacherDashboard";
import type { LiveState } from "@/lib/classLive";

// L'accueil de l'espace enseignant : un tableau de bord vivant et cliquable de toutes ses classes
// (docs/superpowers/specs/2026-12-14-tableau-enseignant-design.md). Rafraîchi toutes les 15 s.

const REFRESH_MS = 15_000;
const DAY = 86_400_000;

const STATE_LOOK: Record<LiveState, { label: string; color: string }> = {
  stuck: { label: "Peut-être bloqué·e·s", color: "#E8902A" },
  active: { label: "En train de travailler", color: "#23A55A" },
  idle: { label: "Pas là en ce moment", color: "#8A9AB0" },
  never: { label: "Jamais venu·e·s", color: "color-mix(in srgb, var(--ink) 18%, transparent)" },
};

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "plus", title: "Crée une classe", text: "Un code d'invitation à 6 caractères et un QR code sont générés." },
  { icon: "qr", title: "Partage le code", text: "Les élèves le saisissent dans Réglages, ou scannent le QR code." },
  { icon: "clock", title: "Suis-les en direct", text: "Qui travaille, sur quoi, qui bloque. Ouvre leur code et laisse-leur un mot." },
  { icon: "chart", title: "Pilote ta classe", text: "Réussites jour par jour, exercices où ça bloque, devoirs." },
];

const dateFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });

export default function EnseignantDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [state, setState] = useState<string | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [hard, setHard] = useState<string | null>(null);
  const [open, setOpen] = useState<{ student: string; classId: string; exerciseId?: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [newClass, setNewClass] = useState(false);

  const load = useCallback(async () => {
    if (document.hidden) return;
    try {
      const r = await fetch("/api/enseignant/tableau", { cache: "no-store" });
      if (r.status === 401) throw new Error("Connecte-toi d'abord pour ouvrir ton espace enseignant.");
      if (r.status === 403) throw new Error("Cet espace est réservé aux enseignant·e·s.");
      if (!r.ok) throw new Error("Impossible de charger tes classes.");
      setData((await r.json()) as Dashboard);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger tes classes.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- premier chargement depuis l'API
    void load();
    const t = window.setInterval(load, REFRESH_MS);
    const onVisible = () => !document.hidden && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const closePanel = useCallback(() => setOpen(null), []);

  // Échap ferme la fenêtre « Nouvelle classe ».
  useEffect(() => {
    if (!newClass) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setNewClass(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newClass]);

  async function handleCreateClass(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get("name") ?? "").trim();
    if (!name) return;
    const codeExpiresAt = String(fd.get("codeExpiresAt") ?? "") || undefined;
    const maxStudents = String(fd.get("maxStudents") ?? "");
    setCreating(true);
    const r = await fetch("/api/classes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", name, codeExpiresAt, maxStudents: maxStudents ? Number(maxStudents) : undefined }),
    });
    setCreating(false);
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      return void alertError((d as { error?: string }).error ?? "Impossible de créer la classe.");
    }
    form.reset();
    setNewClass(false);
    void toast(`Classe « ${name} » créée : partage son code avec tes élèves`);
    void load();
  }

  const createForm = (
    <form onSubmit={handleCreateClass} className="grid grid-cols-1 gap-3 md:grid-cols-[1.6fr_1fr_0.8fr_auto] md:items-end">
      <Field label="Nom de la classe">
        <input name="name" required maxLength={60} placeholder="Ex. : 3e A" className={fieldCls} style={fieldStyle} autoFocus />
      </Field>
      <Field label="Le code expire le">
        <input name="codeExpiresAt" type="date" className={fieldCls} style={fieldStyle} />
      </Field>
      <Field label="Élèves max.">
        <input name="maxStudents" type="number" min={1} max={1000} placeholder="—" className={fieldCls} style={fieldStyle} />
      </Field>
      <Button type="submit" icon="plus" disabled={creating}>
        {creating ? "Création…" : "Créer"}
      </Button>
    </form>
  );

  if (error && !data)
    return (
      <Shell>
        <Message text={error}>
          <Link href="/login?callbackUrl=/enseignant" className="btn-primary btn-sm no-underline">
            Se connecter
          </Link>
        </Message>
      </Shell>
    );
  if (!data)
    return (
      <Shell>
        <Loading label="Chargement de tes classes…" />
      </Shell>
    );

  // ----- Aucune classe : on explique et on crée la première -----
  if (data.classes.length === 0)
    return (
      <Shell>
        <PageHeader eyebrow="Espace enseignant" title="Bienvenue !" subtitle="Crée ta première classe : ton tableau de bord s'animera dès que tes élèves travailleront." figure={<ProfWelcome stuck={false} finished={0} />} />
        <Panel icon="plus" title="Crée ta première classe" description="Le code d'invitation est généré tout seul. La date d'expiration et le nombre d'élèves sont facultatifs.">
          <Card className="p-4 md:p-5">{createForm}</Card>
        </Panel>
        <Panel icon="sparkle" title="Comment ça marche">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <motion.div key={s.title} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: i * 0.07, ease }}>
                <Card className="h-full p-4">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>{i + 1}</span>
                    <span style={{ color: "var(--accent)" }}><Icon name={s.icon} size={17} /></span>
                  </div>
                  <p className="font-semibold">{s.title}</p>
                  <p className="mt-1 text-[13px]" style={{ color: "var(--ink-soft)" }}>{s.text}</p>
                </Card>
              </motion.div>
            ))}
          </div>
        </Panel>
      </Shell>
    );

  return (
    <Shell>
      <Board
        data={data}
        classId={classId}
        setClassId={(id) => {
          setClassId(id);
          setState(null);
          setHard(null);
        }}
        state={state}
        setState={setState}
        day={day}
        setDay={setDay}
        hard={hard}
        setHard={setHard}
        openStudent={(student, cid, exerciseId) => setOpen({ student, classId: cid, exerciseId })}
        onNewClass={() => setNewClass(true)}
        stale={!!error}
      />
      <AnimatePresence>
        {open && <StudentLivePanel key={`${open.student}-${open.exerciseId ?? ""}`} classId={open.classId} studentId={open.student} exerciseId={open.exerciseId} onClose={closePanel} />}
      </AnimatePresence>
      <AnimatePresence>
        {newClass && (
          <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button aria-label="Fermer" className="absolute inset-0 cursor-default" style={{ background: "color-mix(in srgb, var(--ink) 35%, transparent)" }} onClick={() => setNewClass(false)} />
            <motion.div role="dialog" aria-label="Nouvelle classe" initial={{ y: 20, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 20, scale: 0.97 }} className="relative w-full max-w-[760px]">
              <Card className="p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="m-0 font-display text-[22px]">Nouvelle classe</h2>
                  <button onClick={() => setNewClass(false)} aria-label="Fermer" style={{ color: "var(--ink-soft)" }}><Icon name="x" /></button>
                </div>
                {createForm}
              </Card>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Shell>
  );
}

function Board({
  data,
  classId,
  setClassId,
  state,
  setState,
  day,
  setDay,
  hard,
  setHard,
  openStudent,
  onNewClass,
  stale,
}: {
  data: Dashboard;
  classId: string | null;
  setClassId: (id: string | null) => void;
  state: string | null;
  setState: (s: string | null) => void;
  day: number | null;
  setDay: (d: number | null) => void;
  hard: string | null;
  setHard: (h: string | null) => void;
  openStudent: (student: string, classId: string, exerciseId?: string) => void;
  onNewClass: () => void;
  stale: boolean;
}) {
  const view = useMemo(() => pickClass(data, classId), [data, classId]);
  const days = useMemo(() => dailyCounts(view.recent, data.now, 14), [view.recent, data.now]);
  const split = liveSplit(view.students);
  const week = view.recent.filter((r) => data.now - r.at < 7 * DAY).length;
  const selectedDay = days.find((d) => d.start === day);
  const feed = activityFeed(data, view.recent, view.reads, 8, selectedDay);
  const cls = data.classes.find((c) => c.id === classId) ?? null;
  const byId = new Map(data.students.map((s) => [s.id, s]));
  const classFor = (s: DashStudent) => (classId && s.classIds.includes(classId) ? classId : s.classIds[0]);
  const studentsIn = (key: string) => view.students.filter((s) => s.card.state === key).sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const focusStudents = state ? studentsIn(state) : [...studentsIn("stuck"), ...studentsIn("active")];
  const hardRow = view.hardest.find((h) => h.id === hard);

  const slices: Slice[] = (["stuck", "active", "idle", "never"] as const).map((k) => ({ key: k, label: STATE_LOOK[k].label, value: split[k], color: STATE_LOOK[k].color }));

  const progressBars = classId
    ? [...view.students].sort((a, b) => b.pct - a.pct).map((s) => ({ key: s.id, label: s.name, value: s.pct, max: 100, text: `${s.pct} %`, sub: `${s.done} exercices` }))
    : data.classes.map((c) => {
        const inC = data.students.filter((s) => s.classIds.includes(c.id));
        const avg = inC.length ? Math.round(inC.reduce((n, s) => n + s.pct, 0) / inC.length) : 0;
        return { key: c.id, label: c.name, value: avg, max: 100, text: `${avg} %`, sub: `${inC.length} élève${inC.length > 1 ? "s" : ""}` };
      });

  const notifs = teacherNotifications(data, classId);
  const upcoming = [...view.devoirs].sort((a, b) => (a.dueDate ?? Infinity) - (b.dueDate ?? Infinity)).filter((d) => !d.dueDate || d.dueDate > data.now - 7 * DAY).slice(0, 6);

  return (
    <>
      <PageHeader
        eyebrow={cls ? `Espace enseignant · ${cls.name}` : "Espace enseignant"}
        title={`${greeting(data.now)}${data.name ? `, ${data.name}` : ""} !`}
        subtitle={cls ? <>Code d’invitation <b>{cls.code}</b> · tout le tableau ci-dessous concerne cette classe.</> : notifs.length ? `${notifs.length} chose${notifs.length > 1 ? "s" : ""} à regarder dans tes classes. Clique sur une notification pour y aller.` : "Tout est calme dans tes classes. Clique sur un graphique pour aller plus loin."}
        figure={<ProfWelcome stuck={split.stuck > 0} finished={notifs.filter((n) => n.kind === "finished").length} />}
        actions={
          <div className="flex flex-wrap gap-2">
            {cls && (
              <Link href={`/enseignant/classes/${cls.id}`} className="no-underline">
                <Button variant="soft" icon="arrowRight">Ouvrir la classe</Button>
              </Link>
            )}
            <Button icon="plus" onClick={onNewClass}>Nouvelle classe</Button>
          </div>
        }
      />

      {/* Filtre par classe : tout le tableau suit */}
      <div className="mb-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="Classe affichée">
        {[{ id: null as string | null, name: "Toutes mes classes" }, ...data.classes].map((c) => {
          const on = classId === c.id;
          const n = c.id ? data.students.filter((s) => s.classIds.includes(c.id!) && (s.card.state === "active" || s.card.state === "stuck")).length : 0;
          return (
            <button
              key={c.id ?? "all"}
              role="tab"
              aria-selected={on}
              onClick={() => setClassId(c.id)}
              className="relative isolate rounded-full border px-4 py-2 text-[14px] font-semibold"
              style={{ borderColor: on ? "transparent" : "var(--line-strong)", color: on ? "var(--accent-ink)" : "var(--ink)" }}
            >
              {on && <motion.span layoutId="class-pill" className="absolute inset-0 -z-10 rounded-full" style={{ background: "var(--accent)" }} />}
              {c.name}
              {n > 0 && <span className="ml-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: "#23A55A" }} aria-label={`${n} au travail`} />}
            </button>
          );
        })}
        {stale && <span className="ml-auto text-[12.5px]" style={{ color: "#E8902A" }}>Connexion perdue, nouvel essai…</span>}
      </div>

      <NotificationsCard
        notifs={notifs}
        now={data.now}
        onOpen={(n) => {
          if (n.kind === "chat") window.location.assign(`/enseignant/classes/${n.classId}?onglet=discussion`);
          else if (n.kind === "finished") window.location.assign(`/enseignant/classes/${n.classId}?onglet=devoirs`);
          else if (n.studentId) openStudent(n.studentId, n.classId);
        }}
      />

      <StatGrid>
        <StatCard index={0} icon="users" label="Élèves" value={view.students.length} />
        <StatCard index={1} icon="clock" tone="success" label="Au travail maintenant" value={split.active + split.stuck} />
        <StatCard index={2} icon="flag" tone="warn" label="Peut-être bloqué·e·s" value={split.stuck} />
        <StatCard index={3} icon="check" tone="ia" label="Réussites (7 jours)" value={week} />
      </StatGrid>

      <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
        <Panel icon="clock" title="En ce moment" description="Clique sur une part ou sur un·e élève pour voir son code et lui laisser un mot.">
          <Card className="p-4 md:p-5">
            <Donut slices={slices} selected={state} onSelect={setState} center={{ value: split.active + split.stuck, label: "au travail" }} />
            <div className="mt-4 border-t pt-3" style={{ borderColor: "var(--line)" }}>
              <p className="m-0 mb-2 text-[13px] font-semibold" style={{ color: "var(--ink-soft)" }}>
                {state ? STATE_LOOK[state as LiveState].label : "Bloqué·e·s puis au travail"}
              </p>
              {focusStudents.length === 0 ? (
                <p className="m-0 text-[14px]" style={{ color: "var(--ink-soft)" }}>{state ? "Personne dans cette catégorie." : "Personne ne travaille en ce moment."}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {focusStudents.slice(0, 8).map((s) => (
                    <li key={s.id}>
                      <button onClick={() => openStudent(s.id, classFor(s))} className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]">
                        <Avatar name={s.name} size={30} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-semibold">{s.name}</span>
                          <span className="block truncate text-[12.5px]" style={{ color: STATE_LOOK[s.card.state].color === STATE_LOOK.never.color ? "var(--ink-soft)" : STATE_LOOK[s.card.state].color }}>
                            {s.card.exerciseTitle ? `« ${s.card.exerciseTitle} »` : s.card.state === "never" ? "Pas encore venu·e" : "Sur KyaCode"}
                            {s.card.state === "stuck" ? ` · ${s.card.fails} essais ratés` : ""}
                            {s.card.via === "vscode" && (s.card.state === "active" || s.card.state === "stuck") ? " · 💻" : ""}
                            {s.card.state === "idle" && s.card.seenAt ? ` · ${ago(data.now - s.card.seenAt)}` : ""}
                          </span>
                        </span>
                        <Icon name="arrowRight" size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </Panel>

        <Panel icon="chart" title="Réussites, 14 derniers jours" description="Clique sur un jour : l’activité récente montre ce jour-là.">
          <Card className="p-4 md:p-5">
            <DailyBars days={days} selected={day} onSelect={setDay} />
          </Card>
        </Panel>

        <Panel icon="flag" title={classId ? "Progression de chaque élève" : "Progression par classe"} description={classId ? "Part du parcours réussie. Clique sur un·e élève pour voir son code." : "Moyenne du parcours réussi. Clique sur une classe pour la regarder de près."}>
          <Card className="p-3 md:p-4">
            <HBars
              bars={progressBars}
              empty="Aucun·e élève pour l’instant."
              onPick={(k) => {
                if (classId) {
                  const s = byId.get(k);
                  if (s) openStudent(s.id, classFor(s));
                } else setClassId(k);
              }}
            />
          </Card>
        </Panel>

        <Panel icon="puzzle" title="Où ça bloque" description="Les exercices que le plus d’élèves ont essayés sans les réussir. Clique pour voir qui.">
          <Card className="p-3 md:p-4">
            <HBars
              bars={view.hardest.map((h) => ({ key: h.id, label: h.title, sub: h.chapterTitle, value: h.stuck, max: Math.max(1, ...view.hardest.map((x) => x.started)), color: "#E8902A", text: `${h.stuck} / ${h.started}` }))}
              active={hard}
              empty="Rien ne bloque pour l’instant 🎉"
              onPick={(k) => setHard(hard === k ? null : k)}
            />
            <AnimatePresence>
              {hardRow && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <p className="m-0 mt-3 mb-1 px-2 text-[13px] font-semibold" style={{ color: "var(--ink-soft)" }}>Ont essayé « {hardRow.title} » sans réussir :</p>
                  <div className="flex flex-wrap gap-2 px-2 pb-1">
                    {hardRow.studentIds.map((id) => {
                      const s = byId.get(id);
                      if (!s) return null;
                      return (
                        <button key={id} onClick={() => openStudent(id, classFor(s), hardRow.id)} className="flex items-center gap-2 rounded-full border px-2.5 py-1 text-[13px]" style={{ borderColor: "var(--line-strong)" }}>
                          <Avatar name={s.name} size={22} /> {s.name}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </Card>
        </Panel>

        <Panel icon="calendar" title="Devoirs" description="Les prochaines dates limites. Clique pour ouvrir les devoirs de la classe.">
          <Card className="p-3 md:p-4">
            {upcoming.length === 0 ? (
              <p className="m-0 px-2 text-[14px]" style={{ color: "var(--ink-soft)" }}>Aucun devoir en cours. Tu peux en donner depuis la page d’une classe, onglet Devoirs.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {upcoming.map((d) => {
                  const late = d.dueDate !== null && d.dueDate < data.now;
                  return (
                    <li key={d.id}>
                      <Link href={`/enseignant/classes/${d.classId}?onglet=devoirs`} className="block rounded-lg px-2 py-2 no-underline hover:bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]" style={{ color: "var(--ink)" }}>
                        <div className="flex items-baseline gap-2 text-[14px]">
                          <span className="min-w-0 flex-1 truncate font-semibold">{d.title}</span>
                          <span className="shrink-0 text-[12.5px]" style={{ color: late ? "#E8902A" : "var(--ink-soft)" }}>
                            {d.dueDate ? `${late ? "Terminé le" : "Pour le"} ${dateFmt.format(d.dueDate)}` : "Sans date"}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
                          <span className="truncate">{data.classes.find((c) => c.id === d.classId)?.name} · {d.exerciseTitle}</span>
                          <span className="ml-auto shrink-0 font-semibold" style={{ color: "var(--ink)" }}>{d.done} / {d.total} réussi</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
                          <motion.div className="h-full origin-left rounded-full" style={{ background: "#23A55A", width: "100%" }} initial={{ scaleX: 0 }} animate={{ scaleX: d.total ? d.done / d.total : 0 }} transition={{ duration: 0.7, ease }} />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </Panel>

        <Panel
          icon="sparkle"
          title="Activité récente"
          description={selectedDay ? undefined : "Les dernières réussites, et tes commentaires lus par les élèves."}
          actions={
            selectedDay && (
              <button onClick={() => setDay(null)} className="rounded-full px-3 py-1 text-[13px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                {dateFmt.format(selectedDay.start)} ✕
              </button>
            )
          }
        >
          <Card className="p-2 md:p-3">
            {feed.length === 0 ? (
              <p className="m-0 px-2 py-1 text-[14px]" style={{ color: "var(--ink-soft)" }}>{selectedDay ? "Rien ce jour-là." : "Pas encore d’activité sur les 14 derniers jours."}</p>
            ) : (
              // Hauteur bornée : avec beaucoup d'élèves, le fil complet est sur sa propre page.
              <div className="max-h-[340px] overflow-y-auto pr-1">
                {feed.map((f) => (
                  <ActivityRow key={`${f.kind}-${f.studentId}-${f.at}`} f={f} now={data.now} onOpen={(x) => { const s = data.students.find((y) => y.id === x.studentId); if (s) openStudent(s.id, classFor(s), x.exerciseId); }} />
                ))}
              </div>
            )}
            <Link href={`/enseignant/activite${classId ? `?classe=${classId}` : ""}`} className="mt-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[13.5px] font-semibold no-underline" style={{ color: "var(--accent)", background: "var(--accent-soft)" }}>
              Toute l’activité en direct <Icon name="arrowRight" size={15} />
            </Link>
          </Card>
        </Panel>
      </div>

      <Panel icon="school" title="Mes classes" description="Ouvre une classe pour l’onglet En direct, les élèves, les devoirs, les annonces et les badges.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.classes.map((c, i) => {
            const inC = data.students.filter((s) => s.classIds.includes(c.id));
            const sp = liveSplit(inC);
            return (
              <motion.div key={c.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.05, ease }}>
                <Link href={`/enseignant/classes/${c.id}`} className="block h-full no-underline" style={{ color: "var(--ink)" }}>
                  <Card hover className="group flex h-full flex-col p-5">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <span className="block truncate font-display text-[20px] font-semibold">{c.name}</span>
                        <span className="text-[12.5px]" style={{ color: "var(--ink-faint)" }}>{inC.length} élève{inC.length > 1 ? "s" : ""}</span>
                      </div>
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full transition-transform group-hover:translate-x-1" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                        <Icon name="arrowRight" size={17} />
                      </span>
                    </div>
                    <p className="m-0 mb-3 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
                      {sp.active + sp.stuck > 0 ? (
                        <>
                          <span style={{ color: "#23A55A" }}>● {sp.active + sp.stuck} au travail</span>
                          {sp.stuck > 0 && <span style={{ color: "#E8902A" }}> · {sp.stuck} bloqué·e{sp.stuck > 1 ? "s" : ""} ?</span>}
                        </>
                      ) : (
                        "Personne en ce moment"
                      )}
                    </p>
                    <div className="mt-auto">
                      <CodeChip code={c.code} size="sm" />
                    </div>
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </Panel>
    </>
  );
}

function greeting(now: number) {
  const h = new Date(now).getHours();
  return h < 5 ? "Bonsoir" : h < 18 ? "Bonjour" : "Bonsoir";
}

const NOTIF_LOOK: Record<TeacherNotif["kind"], { icon: string; bg: string }> = {
  stuck: { icon: "🆘", bg: "var(--warn-soft)" },
  finished: { icon: "✅", bg: "var(--success-soft)" },
  chat: { icon: "💬", bg: "var(--accent-soft)" },
};

/** Notifications de l'accueil : élèves bloqué·e·s, devoirs terminés, messages non lus (lib/teacherDashboard.ts). */
function NotificationsCard({ notifs, now, onOpen }: { notifs: TeacherNotif[]; now: number; onOpen: (n: TeacherNotif) => void }) {
  return (
    <Card className="mb-6 p-4 md:p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-[18px]" aria-hidden>🔔</span>
        <h2 className="m-0 text-[16px] font-semibold">Notifications</h2>
        {notifs.length > 0 && <span className="rounded-full px-2 text-[12px] font-bold text-white" style={{ background: "#E5484D" }}>{notifs.length}</span>}
      </div>
      {notifs.length === 0 ? (
        <p className="m-0 text-[13.5px]" style={{ color: "var(--ink-faint)" }}>Rien de nouveau : personne n’est bloqué, et il n’y a pas de message en attente.</p>
      ) : (
        <ul className="m-0 flex max-h-72 list-none flex-col gap-1.5 overflow-y-auto p-0 [scrollbar-width:thin]">
          {notifs.slice(0, 30).map((n, i) => (
            <motion.li key={`${n.kind}-${n.studentId ?? n.classId}-${n.at}-${i}`} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: Math.min(i, 8) * 0.03, ease }}>
              <button type="button" onClick={() => onOpen(n)} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-[13.5px] hover:bg-[var(--bg-soft)]">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-[15px]" style={{ background: NOTIF_LOOK[n.kind].bg }} aria-hidden>{NOTIF_LOOK[n.kind].icon}</span>
                <span className="min-w-0 flex-1">{n.text}</span>
                <span className="flex-none text-[12px]" style={{ color: "var(--ink-faint)" }}>{ago(now - n.at)}</span>
              </button>
            </motion.li>
          ))}
        </ul>
      )}
    </Card>
  );
}

