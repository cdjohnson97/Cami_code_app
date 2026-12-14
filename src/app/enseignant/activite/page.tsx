"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Card, EmptyState, Loading, Message, PageHeader, Shell, fieldCls, fieldStyle } from "@/components/staff/kit";
import { StudentLivePanel } from "@/components/staff/StudentLivePanel";
import { ActivityRow } from "@/components/staff/ActivityList";
import { activityFeed, filterFeed, pickClass, type Dashboard, type FeedFilter, type FeedItem } from "@/lib/teacherDashboard";

// « Activité en direct » (2026-12-14) : tout le fil des 14 derniers jours, filtrable (classe, type,
// élève), rangé par jour, chargé par paquets. Le tableau de bord n'en montre que les dernières lignes.

const REFRESH_MS = 15_000;
const PAGE = 40;
const KINDS: { key: FeedFilter; label: string }[] = [
  { key: "all", label: "Tout" },
  { key: "passes", label: "Réussites" },
  { key: "helped", label: "Avec aide (solution, collage)" },
  { key: "reads", label: "Mots lus" },
];
const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

export default function ActivitePage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("classe")));
  const [kind, setKind] = useState<FeedFilter>("all");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<{ student: string; classId: string; exerciseId?: string } | null>(null);

  const load = useCallback(async () => {
    if (document.hidden) return;
    try {
      const r = await fetch("/api/enseignant/tableau", { cache: "no-store" });
      if (r.status === 401) throw new Error("Connecte-toi d'abord pour ouvrir ton espace enseignant.");
      if (r.status === 403) throw new Error("Cet espace est réservé aux enseignant·e·s.");
      if (!r.ok) throw new Error("Impossible de charger l’activité.");
      setData((await r.json()) as Dashboard);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de charger l’activité.");
    }
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- premier chargement depuis l'API
    void load();
    const t = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(t);
  }, [load]);
  const close = useCallback(() => setOpen(null), []);

  const feed = useMemo(() => {
    if (!data) return [];
    const view = pickClass(data, classId);
    return filterFeed(activityFeed(data, view.recent, view.reads, 2000), kind, query);
  }, [data, classId, kind, query]);
  const helped = useMemo(() => feed.filter((f) => f.kind === "pass" && f.help).length, [feed]);

  const groups = useMemo(() => {
    const out: { label: string; items: FeedItem[] }[] = [];
    for (const f of feed.slice(0, shown)) {
      const label = dayFmt.format(f.at);
      if (out.at(-1)?.label !== label) out.push({ label, items: [] });
      out.at(-1)!.items.push(f);
    }
    return out;
  }, [feed, shown]);

  if (error) return <Shell back={{ href: "/enseignant", label: "Tableau de bord" }}><Message text={error} /></Shell>;
  if (!data) return <Shell back={{ href: "/enseignant", label: "Tableau de bord" }}><Loading label="Chargement de l’activité…" /></Shell>;

  const openRow = (f: FeedItem) => {
    const s = data.students.find((x) => x.id === f.studentId);
    if (s) setOpen({ student: s.id, classId: classId && s.classIds.includes(classId) ? classId : s.classIds[0], exerciseId: f.exerciseId });
  };
  const chip = (active: boolean) => ({ background: active ? "var(--accent)" : "var(--paper)", color: active ? "var(--accent-ink)" : "var(--ink-soft)", borderColor: active ? "transparent" : "var(--line-strong)" });

  return (
    <Shell back={{ href: "/enseignant", label: "Tableau de bord" }}>
      <PageHeader
        eyebrow="Espace enseignant"
        title="Activité en direct"
        subtitle="Les réussites de tes élèves et les mots qu’ils ont lus, sur les 14 derniers jours. Une réussite aidée (solution affichée ou code collé) est signalée en orange. Clique sur une réussite pour voir le code."
        mood="think"
      />

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Classe">
        {[{ id: null as string | null, name: "Toutes mes classes" }, ...data.classes].map((c) => (
          <button key={c.id ?? "all"} role="tab" aria-selected={classId === c.id} onClick={() => { setClassId(c.id); setShown(PAGE); }} className="rounded-full border px-3.5 py-1.5 text-[13.5px] font-semibold" style={chip(classId === c.id)}>
            {c.name}
          </button>
        ))}
      </div>
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Type d’activité">
          {KINDS.map((k) => (
            <button key={k.key} role="tab" aria-selected={kind === k.key} onClick={() => { setKind(k.key); setShown(PAGE); }} className="rounded-full border px-3 py-1 text-[13px] font-semibold" style={chip(kind === k.key)}>
              {k.label}
            </button>
          ))}
        </div>
        <input value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} placeholder="Chercher un·e élève…" aria-label="Chercher un·e élève" className={`${fieldCls} md:ml-auto md:max-w-[260px]`} style={fieldStyle} />
      </div>

      <p className="m-0 mb-3 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
        {feed.length} activité{feed.length > 1 ? "s" : ""}
        {kind !== "reads" && kind !== "helped" && helped > 0 && <> · dont <b style={{ color: "#B5640E" }}>{helped} réussite{helped > 1 ? "s" : ""} aidée{helped > 1 ? "s" : ""}</b></>}
      </p>

      {feed.length === 0 ? (
        <Card><EmptyState title="Rien à afficher" text="Aucune activité ne correspond à ces filtres sur les 14 derniers jours." mood="think" /></Card>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((g) => (
            <section key={g.label}>
              <h2 className="m-0 mb-1.5 text-[13px] font-semibold first-letter:uppercase" style={{ color: "var(--ink-faint)" }}>{g.label}</h2>
              <Card className="p-2 md:p-3">
                {g.items.map((f) => (
                  <ActivityRow key={`${f.kind}-${f.studentId}-${f.at}`} f={f} now={data.now} onOpen={openRow} />
                ))}
              </Card>
            </section>
          ))}
          {shown < feed.length && (
            <button onClick={() => setShown((n) => n + PAGE)} className="self-center rounded-full px-4 py-2 text-[14px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
              Voir plus ({feed.length - shown} de plus)
            </button>
          )}
        </div>
      )}

      <AnimatePresence>
        {open && <StudentLivePanel key={`${open.student}-${open.exerciseId ?? ""}`} classId={open.classId} studentId={open.student} exerciseId={open.exerciseId} onClose={close} />}
      </AnimatePresence>
    </Shell>
  );
}
