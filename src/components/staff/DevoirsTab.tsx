"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { flatChapters } from "@/lib/progress";
import { MAX_DEVOIR_EXERCISES, devoirWhen, type DevoirRow } from "@/lib/devoirs";
import { alertError, confirmAction, toast } from "@/lib/swal";
import { Avatar, Button, Card, EmptyState, Field, ease, fieldCls, fieldStyle, formatDate } from "./kit";
import { Icon } from "./icons";
import { StudentLivePanel } from "./StudentLivePanel";
import { HELP_LABEL } from "./HelpTag";

// L'onglet Devoirs d'une classe (devoirs riches, 2026-12-14) : un devoir = plusieurs exercices du
// parcours ; le suivi élèves × exercices (✓ réussi, ✗ essayé, — pas fait) est calculé depuis la
// progression. Pas de note (décision de l'utilisateur).

export type DevoirItem = { id: string; title: string; exerciseId: string; exercises?: { id: string; title: string; chapterTitle: string }[]; dueDate: string | null; startAt?: string | null; endAt?: string | null; createdAt: string };
type Suivi = { exercises: { id: string; title: string; chapterTitle: string }[]; students: ({ id: string; name: string } & DevoirRow)[] };

const CELL = {
  passed: { label: "✓", color: "#1E9150", bg: "color-mix(in srgb, #23A55A 16%, transparent)", text: "réussi" },
  started: { label: "✗", color: "#C46F12", bg: "color-mix(in srgb, #E8902A 16%, transparent)", text: "essayé, pas encore réussi" },
  todo: { label: "—", color: "var(--ink-faint)", bg: "transparent", text: "pas fait" },
} as const;

/** `single` : un seul exercice (défi de la semaine) ; cocher en remplace un autre. */
export function ExercisePicker({ selected, onChange, single = false }: { selected: string[]; onChange: (ids: string[]) => void; single?: boolean }) {
  // Les exercices écrits par le ou la prof (« Mes exercices ») passent en premier.
  const [mine, setMine] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    let live = true;
    void fetch("/api/exercices-profs", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { exercises: [] }))
      .then((d: { exercises?: { id: string; title: string }[] }) => live && setMine((d.exercises ?? []).map((e) => ({ id: e.id, title: e.title }))))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const groups = useMemo(
    () => [
      ...(mine.length ? [{ id: "mes-exercices", label: "✏️ Mes exercices", exercises: mine }] : []),
      ...flatChapters().map(({ phase, chapter }) => ({ id: chapter.id, label: `${phase.shortLabel} · ${chapter.title}`, exercises: chapter.exercises.map((e) => ({ id: e.id, title: e.title })) })),
    ],
    [mine],
  );
  const titleOf = useMemo(() => new Map(groups.flatMap((g) => g.exercises.map((e) => [e.id, e.title] as const))), [groups]);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = fold(query.trim());
  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter((x) => x !== id));
    else if (single) onChange([id]);
    else if (selected.length >= MAX_DEVOIR_EXERCISES) void alertError(`${MAX_DEVOIR_EXERCISES} exercices au plus par devoir.`);
    else onChange([...selected, id]);
  };
  return (
    <div>
      <div className="mb-2 flex min-h-9 flex-wrap gap-1.5">
        {selected.length === 0 ? (
          <span className="text-[13px]" style={{ color: "var(--ink-faint)" }}>Aucun exercice choisi : coche-les ci-dessous.</span>
        ) : (
          selected.map((id, i) => (
            <button key={id} type="button" onClick={() => toggle(id)} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }} title="Retirer">
              {i + 1}. {titleOf.get(id)} <Icon name="x" size={12} />
            </button>
          ))
        )}
      </div>
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher un exercice…" className={fieldCls} style={fieldStyle} aria-label="Chercher un exercice" />
      <div className="mt-2 max-h-[300px] overflow-y-auto rounded-xl border" style={{ borderColor: "var(--line)" }}>
        {groups.map((g) => {
          const list = q ? g.exercises.filter((e) => fold(e.title).includes(q) || fold(g.label).includes(q)) : g.exercises;
          if (!list.length) return null;
          const open = !!q || openGroup === g.id;
          const n = g.exercises.filter((e) => selected.includes(e.id)).length;
          return (
            <div key={g.id} className="border-b last:border-b-0" style={{ borderColor: "var(--line)" }}>
              <button type="button" onClick={() => setOpenGroup(open && !q ? null : g.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[14px] font-semibold" aria-expanded={open}>
                <span className="transition-transform" style={{ transform: open ? "rotate(90deg)" : undefined }}>▸</span>
                <span className="min-w-0 flex-1 truncate">{g.label}</span>
                {n > 0 && <span className="rounded-full px-2 text-[12px]" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>{n}</span>}
              </button>
              {open && (
                <ul className="m-0 list-none px-3 pb-2 pl-8">
                  {list.map((e) => (
                    <li key={e.id}>
                      <label className="flex cursor-pointer items-center gap-2 py-1 text-[14px]">
                        <input type="checkbox" checked={selected.includes(e.id)} onChange={() => toggle(e.id)} className="h-4 w-4 accent-[var(--accent)]" />
                        {e.title}
                      </label>
                    </li>
                  ))}
                  {!q && !single && (
                    <li>
                      <button
                        type="button"
                        className="mt-1 text-[12.5px] font-semibold underline"
                        style={{ color: "var(--accent)" }}
                        onClick={() => {
                          const ids = g.exercises.map((e) => e.id);
                          const all = ids.every((id) => selected.includes(id));
                          const next = all ? selected.filter((x) => !ids.includes(x)) : [...selected, ...ids.filter((id) => !selected.includes(id))];
                          if (next.length > MAX_DEVOIR_EXERCISES) return void alertError(`${MAX_DEVOIR_EXERCISES} exercices au plus par devoir.`);
                          onChange(next);
                        }}
                      >
                        {g.exercises.every((e) => selected.includes(e.id)) ? "Tout décocher" : "Tout le chapitre"}
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SuiviTable({ classId, devoir, data }: { classId: string; devoir: DevoirItem; data: Suivi }) {
  const [open, setOpen] = useState<{ student: string; exerciseId: string } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const count = (s: DevoirRow["state"]) => data.students.filter((x) => x.state === s).length;
  if (!data.students.length) return <p className="m-0 text-[13px]" style={{ color: "var(--ink-faint)" }}>Pas encore d’élève dans la classe.</p>;
  return (
    <>
      <p className="m-0 mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px]">
        <span><b style={{ color: CELL.passed.color }}>{count("done")}</b> fini</span>
        <span><b style={{ color: CELL.started.color }}>{count("in_progress")}</b> en cours</span>
        <span><b>{count("todo")}</b> pas commencé</span>
        {devoir.endAt ? <span style={{ color: "var(--ink-faint)" }}>· « retard » = réussi après la fin de l’examen, « avant » = déjà réussi avant son début</span> : devoir.dueDate && <span style={{ color: "var(--ink-faint)" }}>· « en retard » = réussi après le {formatDate(devoir.dueDate)}</span>}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-separate text-[13.5px]" style={{ borderSpacing: "0 4px" }}>
          <thead>
            <tr>
              <th className="pr-3 text-left font-semibold" style={{ color: "var(--ink-soft)" }}>Élève</th>
              {data.exercises.map((e, i) => (
                <th key={e.id} className="px-1 text-center font-semibold" style={{ color: "var(--ink-soft)" }} title={`${e.title} (${e.chapterTitle})`}>
                  <span className="block max-w-[110px] truncate">{i + 1}. {e.title}</span>
                </th>
              ))}
              <th className="pl-2 text-right font-semibold" style={{ color: "var(--ink-soft)" }}>Réussis</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => (
              <tr key={s.id}>
                <td className="whitespace-nowrap pr-3">
                  <span className="flex items-center gap-2"><Avatar name={s.name} size={24} id={s.id} /> {s.name}</span>
                </td>
                {s.cells.map((c, i) => {
                  const look = CELL[c.status];
                  const ex = data.exercises[i];
                  return (
                    <td key={c.exerciseId} className="px-1 text-center">
                      <button
                        type="button"
                        disabled={c.status === "todo"}
                        onClick={() => setOpen({ student: s.id, exerciseId: c.exerciseId })}
                        title={`${s.name} · ${ex.title} : ${look.text}${c.late ? " (en retard)" : ""}${c.early ? " (avant le début de l’examen)" : ""}${c.help ? ` — ${HELP_LABEL[c.help]}` : ""}${c.status !== "todo" ? " — clique pour voir son code" : ""}`}
                        className="inline-flex h-8 min-w-11 items-center justify-center gap-1 rounded-lg px-2 font-bold disabled:cursor-default"
                        style={{ color: look.color, background: look.bg }}
                      >
                        {look.label}
                        {c.help && <span aria-hidden className="text-[12px]">{c.help === "solution" ? "💡" : c.help === "paste" ? "📋" : "⚠️"}</span>}
                        {c.late && <span className="text-[10.5px] font-semibold">retard</span>}
                        {c.early && <span className="text-[10.5px] font-semibold">avant</span>}
                      </button>
                    </td>
                  );
                })}
                <td className="pl-2 text-right font-semibold tabular-nums">{s.passed}/{s.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 mt-2 text-[12.5px]" style={{ color: "var(--ink-faint)" }}>✓ réussi · ✗ essayé sans réussir · — pas fait · 💡 solution affichée · 📋 code collé. Clique sur une case pour voir le code de l’élève.</p>
      <AnimatePresence>
        {open && <StudentLivePanel key={`${open.student}-${open.exerciseId}`} classId={classId} studentId={open.student} exerciseId={open.exerciseId} onClose={close} />}
      </AnimatePresence>
    </>
  );
}

export function DevoirsTab({ classId, devoirs, reload }: { classId: string; devoirs: DevoirItem[]; reload: () => void }) {
  // Une seule lecture de l'heure par affichage de l'onglet (règle de pureté du rendu).
  const [now] = useState(() => Date.now());
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [exam, setExam] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [suivi, setSuivi] = useState<Record<string, Suivi>>({});

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const title = String(fd.get("title") ?? "").trim();
    if (!title || !selected.length) return void alertError("Donne un titre et choisis au moins un exercice.");
    let when: { dueDate: string | null; startAt?: string; endAt?: string };
    if (exam) {
      // Heures locales du prof → instants exacts (ISO) : l'examen a lieu au même moment pour tout le monde.
      const day = String(fd.get("examDay") ?? "");
      const from = String(fd.get("examStart") ?? "");
      const to = String(fd.get("examEnd") ?? "");
      if (!day || !from || !to) return void alertError("Donne le jour, l’heure de début et l’heure de fin de l’examen.");
      const start = new Date(`${day}T${from}`);
      const end = new Date(`${day}T${to}`);
      if (!(end > start)) return void alertError("L’heure de fin doit être après l’heure de début.");
      when = { dueDate: end.toISOString(), startAt: start.toISOString(), endAt: end.toISOString() };
    } else {
      when = { dueDate: String(fd.get("dueDate") ?? "") || null };
    }
    setBusy(true);
    const r = await fetch("/api/devoirs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ classId, exerciseIds: selected, title, ...when }) });
    setBusy(false);
    if (!r.ok) return void alertError(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Impossible de créer le devoir.");
    form.reset();
    setSelected([]);
    setExam(false);
    void toast("Devoir créé : tes élèves le voient dans leur espace");
    reload();
  }

  async function remove(d: DevoirItem) {
    const ok = await confirmAction({ title: "Supprimer ce devoir ?", text: `« ${d.title} » disparaîtra de l'espace des élèves.`, confirm: "Supprimer", danger: true });
    if (!ok) return;
    const r = await fetch(`/api/devoirs/${d.id}`, { method: "DELETE" });
    if (!r.ok) return void alertError("Impossible de supprimer le devoir.");
    void toast("Devoir supprimé");
    reload();
  }

  async function toggle(id: string) {
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    const r = await fetch(`/api/devoirs/${id}/suivi`, { cache: "no-store" });
    if (!r.ok) return void alertError("Impossible de charger le suivi du devoir.");
    const data = (await r.json()) as Suivi;
    setSuivi((s) => ({ ...s, [id]: data }));
  }

  return (
    <>
      <Card className="mb-5 p-4 md:p-5">
        <form onSubmit={create} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1.6fr_0.9fr]">
            <Field label="Titre du devoir">
              <input name="title" required maxLength={100} placeholder="Ex. : Les boucles, pour lundi" className={fieldCls} style={fieldStyle} />
            </Field>
            {!exam && (
              <Field label="Date limite (facultative)">
                <input name="dueDate" type="date" className={fieldCls} style={fieldStyle} />
              </Field>
            )}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[14px]">
            <input type="checkbox" checked={exam} onChange={(e) => setExam(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            C’est un examen : il a une heure de début et une heure de fin
          </label>
          {exam && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Jour de l’examen">
                <input name="examDay" type="date" required className={fieldCls} style={fieldStyle} />
              </Field>
              <Field label="Début">
                <input name="examStart" type="time" required className={fieldCls} style={fieldStyle} />
              </Field>
              <Field label="Fin">
                <input name="examEnd" type="time" required className={fieldCls} style={fieldStyle} />
              </Field>
            </div>
          )}
          <Field label={`Exercices du parcours (${selected.length} / ${MAX_DEVOIR_EXERCISES})`}>
            <ExercisePicker selected={selected} onChange={setSelected} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" icon="plus" disabled={busy || !selected.length}>
              {busy ? "Création…" : `Donner ce devoir${selected.length ? ` (${selected.length} exercice${selected.length > 1 ? "s" : ""})` : ""}`}
            </Button>
          </div>
        </form>
      </Card>

      {devoirs.length === 0 ? (
        <Card>
          <EmptyState title="Aucun devoir pour l'instant" text="Choisis des exercices du parcours ci-dessus, avec une date limite si tu veux." mood="idea" />
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {devoirs.map((d, i) => {
            const when = devoirWhen(d, now);
            const exercises = d.exercises ?? [];
            return (
              <motion.div key={d.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: i * 0.04, ease }}>
                <Card className="overflow-hidden">
                  <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="m-0 font-semibold">{d.title}</p>
                      <p className="m-0 truncate text-[12.5px]" style={{ color: "var(--ink-faint)" }}>
                        {exercises.length} exercice{exercises.length > 1 ? "s" : ""} : {exercises.map((e) => e.title).join(", ")}
                      </p>
                    </div>
                    <span className="flex-none rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: when.phase === "closed" ? "var(--error-soft)" : !d.dueDate ? "var(--accent-soft)" : "var(--warn-soft)", color: when.phase === "closed" ? "var(--error)" : !d.dueDate ? "var(--accent)" : "var(--warn)" }}>
                      {d.endAt ? "📝 " : ""}{when.text}
                    </span>
                    <div className="flex flex-none gap-2">
                      <Button size="sm" variant={openId === d.id ? "primary" : "ghost"} icon="chart" onClick={() => void toggle(d.id)}>Suivi</Button>
                      <Button size="sm" variant="danger" icon="trash" title={`Supprimer ${d.title}`} onClick={() => void remove(d)} />
                    </div>
                  </div>
                  <AnimatePresence initial={false}>
                    {openId === d.id && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden border-t" style={{ borderColor: "var(--line)", background: "var(--bg)" }}>
                        <div className="p-4">
                          {suivi[d.id] ? <SuiviTable classId={classId} devoir={d} data={suivi[d.id]} /> : <p className="m-0 text-[13px]" style={{ color: "var(--ink-faint)" }}>Chargement…</p>}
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
  );
}
