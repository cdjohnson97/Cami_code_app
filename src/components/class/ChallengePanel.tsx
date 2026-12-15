"use client";

import { apiFetch } from "@/lib/api";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Button, Card, EmptyState, Field, Loading, ease, fieldCls, fieldStyle } from "@/components/staff/kit";
import { ExercisePicker } from "@/components/staff/DevoirsTab";
import { MEDALS, type ChallengeEntry, type RankedEntry } from "@/lib/challenge";
import { alertError, confirmAction, toast } from "@/lib/swal";

// Le défi de la semaine d'une classe (2026-12-15), pour l'élève comme pour le ou la prof (qui le lance et l'arrête).

type Board = { ranked: RankedEntry[]; before: ChallengeEntry[]; late: ChallengeEntry[]; trying: ChallengeEntry[]; waiting: ChallengeEntry[] };
type Challenge = {
  id: string;
  exercise: { id: string; title: string; chapterTitle: string; href: string | null; custom: boolean };
  startAt: number;
  endAt: number;
  active: boolean;
  board?: Board;
  podium?: { name: string; rank: number }[];
  count?: number;
};
type Data = { me: string; staff: boolean; current: Challenge | null; history: Challenge[] };

const dateFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const HELP = { solution: "💡 solution vue", paste: "📋 collage", both: "💡📋 aidé·e" } as const;

function remaining(endAt: number, now: number) {
  const h = Math.max(0, Math.round((endAt - now) / 3_600_000));
  return h >= 48 ? `encore ${Math.round(h / 24)} jours` : h >= 1 ? `encore ${h} h` : "dernière heure !";
}

export function ChallengePanel({ classId }: { classId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    const r = await apiFetch(`/api/classes/${classId}/defi`, { cache: "no-store" });
    const d = (await r.json().catch(() => ({}))) as Data & { error?: string };
    if (!r.ok) return setError(d.error ?? "Impossible de charger le défi.");
    setData(d);
  }, [classId]);
  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- chargement initial
  }, [load]);

  async function stop() {
    if (!(await confirmAction({ title: "Arrêter le défi maintenant ?", text: "Le classement est figé tel qu’il est.", confirm: "Arrêter", danger: true }))) return;
    const r = await apiFetch(`/api/classes/${classId}/defi`, { method: "DELETE" });
    if (!r.ok) return void alertError("Impossible d’arrêter le défi.");
    void load();
  }

  if (error) return <p className="m-0 text-[13.5px]" style={{ color: "var(--error)" }}>{error}</p>;
  if (!data) return <Loading />;
  const cur = data.current;
  const meIn = (b?: Board) => b && [...b.ranked, ...b.before, ...b.late, ...b.trying, ...b.waiting].find((x) => x.studentId === data.me);
  const mine = meIn(cur?.board);

  return (
    <div className="flex flex-col gap-5">
      {data.staff && (
        <AnimatePresence initial={false}>
          {creating ? (
            <motion.div key="form" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <NewChallenge classId={classId} replacing={!!cur?.active} onDone={(ok) => { setCreating(false); if (ok) void load(); }} />
            </motion.div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button icon="plus" onClick={() => setCreating(true)}>{cur?.active ? "Lancer un autre défi" : "Lancer un défi"}</Button>
              {cur?.active && <Button variant="ghost" icon="x" onClick={() => void stop()}>Arrêter le défi</Button>}
            </div>
          )}
        </AnimatePresence>
      )}

      {!cur ? (
        <Card>
          <EmptyState
            title="Pas encore de défi"
            text={data.staff ? "Choisis un exercice : toute la classe le tente cette semaine, et un classement s’affiche." : "Quand ton prof lancera un défi, toute la classe tentera le même exercice, avec un classement."}
            mood="curious"
          />
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="p-5" style={{ background: "linear-gradient(135deg, color-mix(in srgb, var(--accent) 14%, var(--paper)), var(--paper))" }}>
            <p className="m-0 text-[12.5px] font-semibold" style={{ color: "var(--accent)" }}>
              🏆 {cur.active ? `Défi de la semaine · ${remaining(cur.endAt, now)}` : "Dernier défi (terminé)"}
            </p>
            <h2 className="m-0 mt-1 text-[22px] leading-tight">{cur.exercise.title}</h2>
            <p className="m-0 mt-1 text-[13.5px]" style={{ color: "var(--ink-soft)" }}>
              {cur.exercise.chapterTitle} · {cur.active ? `jusqu’au ${dateFmt.format(cur.endAt)}` : `terminé le ${dateFmt.format(cur.endAt)}`}
            </p>
            {!data.staff && cur.active && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {mine?.passed ? (
                  <span className="rounded-full px-3 py-1.5 text-[13.5px] font-semibold" style={{ background: "var(--success-soft)", color: "var(--success)" }}>
                    {"rank" in mine ? `✓ Réussi : tu es ${(mine as RankedEntry).rank === 1 ? "1er·e" : `${(mine as RankedEntry).rank}e`} !` : "✓ Déjà réussi avant le défi"}
                  </span>
                ) : cur.exercise.href ? (
                  <Link href={cur.exercise.href} className="btn-primary btn-sm no-underline">Relever le défi</Link>
                ) : null}
              </div>
            )}
            <p className="m-0 mt-3 text-[12px]" style={{ color: "var(--ink-faint)" }}>
              Classement : d’abord sans aide (ni solution, ni collage), puis le moins d’essais ratés, puis le plus rapide. Seules les réussites pendant le défi comptent.
            </p>
          </div>
          {cur.board && <BoardView board={cur.board} me={data.me} />}
        </Card>
      )}

      {data.history.length > 0 && (
        <div>
          <p className="m-0 mb-2 text-[14px] font-semibold">Défis précédents</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-3 py-2 text-[13.5px]" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
                <b className="min-w-0 flex-1 truncate">{h.exercise.title}</b>
                <span style={{ color: "var(--ink-faint)" }}>{dayFmt.format(h.startAt)} → {dayFmt.format(h.endAt)}</span>
                <span>{h.podium?.length ? h.podium.map((p) => `${MEDALS[p.rank - 1]} ${p.name}`).join("  ") : "personne n’a réussi"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function BoardView({ board, me }: { board: Board; me: string }) {
  const rest: [string, ChallengeEntry[]][] = [
    ["Déjà réussi avant le défi", board.before],
    ["Réussi après la fin", board.late],
    ["En train d’essayer", board.trying],
    ["Pas encore commencé", board.waiting],
  ];
  return (
    <div className="p-4">
      {board.ranked.length === 0 ? (
        <p className="m-0 text-[13.5px]" style={{ color: "var(--ink-faint)" }}>Personne n’a encore réussi : la première place est libre !</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {board.ranked.map((r, i) => (
            <motion.li
              key={r.studentId}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: Math.min(i, 10) * 0.05, ease }}
              className="flex items-center gap-3 rounded-xl px-3 py-2 text-[14px]"
              style={{ background: r.studentId === me ? "var(--accent-soft)" : i < 3 ? "var(--bg-soft)" : "transparent" }}
            >
              <span className="w-8 text-center text-[18px] font-bold" aria-label={`${r.rank}e`}>{MEDALS[i] ?? r.rank}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{r.studentId === me ? `${r.name} (toi)` : r.name}</span>
              <span className="text-[12.5px]" style={{ color: "var(--ink-soft)" }}>
                {r.help ? HELP[r.help] : "sans aide"} · {r.attempts ? `${r.attempts} essai${r.attempts > 1 ? "s" : ""} raté${r.attempts > 1 ? "s" : ""}` : "du premier coup"}
              </span>
            </motion.li>
          ))}
        </ol>
      )}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {rest.map(([t, list]) =>
          list.length ? (
            <div key={t}>
              <p className="m-0 mb-1 text-[12.5px] font-semibold" style={{ color: "var(--ink-soft)" }}>{t} ({list.length})</p>
              <p className="m-0 text-[13px]" style={{ color: "var(--ink-faint)" }}>{list.map((x) => (x.studentId === me ? `${x.name} (toi)` : x.name)).join(", ")}</p>
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}

function NewChallenge({ classId, replacing, onDone }: { classId: string; replacing: boolean; onDone: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  // Fin par défaut : dans 7 jours, à 18 h (heure locale).
  const [end, setEnd] = useState(() => {
    const d = new Date(Date.now() + 7 * 86_400_000);
    d.setHours(18, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T18:00`;
  });
  const [busy, setBusy] = useState(false);
  async function launch() {
    if (!picked.length) return void alertError("Choisis l’exercice du défi.");
    if (replacing && !(await confirmAction({ title: "Remplacer le défi en cours ?", text: "Il s’arrête maintenant, son classement est gardé dans « Défis précédents ».", confirm: "Lancer le nouveau défi", icon: "question" }))) return;
    setBusy(true);
    const r = await apiFetch(`/api/classes/${classId}/defi`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exerciseId: picked[0], endAt: new Date(end).toISOString() }) });
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!r.ok) return void alertError(d.error ?? "Impossible de lancer le défi.");
    void toast("🏆 Défi lancé : tes élèves le voient dans leur espace");
    onDone(true);
  }
  return (
    <Card className="p-4 md:p-5">
      <p className="m-0 mb-3 text-[14.5px] font-semibold">Nouveau défi : un exercice pour toute la classe</p>
      <ExercisePicker selected={picked} onChange={setPicked} single />
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,260px)_1fr] sm:items-end">
        <Field label="Fin du défi">
          <input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className={fieldCls} style={fieldStyle} />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => onDone(false)}>Annuler</Button>
          <Button icon="trophy" disabled={busy} onClick={() => void launch()}>{busy ? "Lancement…" : "Lancer le défi"}</Button>
        </div>
      </div>
    </Card>
  );
}
