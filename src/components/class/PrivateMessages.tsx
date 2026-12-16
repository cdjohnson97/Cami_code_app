"use client";

import { useCallback, useEffect, useState } from "react";
import { Avatar, Button, Card, EmptyState } from "@/components/staff/kit";
import { ClassChat } from "./ClassChat";

// Les messages privés du ou de la prof : la liste de ses élèves (les plus récents en tête), puis la conversation. Sur
// téléphone, l'une après l'autre ; sur ordinateur, côte à côte.

type Thread = { id: string; name: string; unread: number; last: { text: string; at: number; mine: boolean } | null };

export function PrivateMessages({ classId, eleve, onPick }: { classId: string; eleve: string | null; onPick: (id: string | null) => void }) {
  const [list, setList] = useState<Thread[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch(`/api/classes/${classId}/prive`, { cache: "no-store" }).catch(() => null);
    setFailed(!r?.ok);
    if (r?.ok) setList(((await r.json()) as { students: Thread[] }).students);
  }, [classId]);
  useEffect(() => {
    void load(); // eslint-disable-line react-hooks/set-state-in-effect -- premier chargement
    const t = window.setInterval(() => !document.hidden && void load(), 15_000);
    return () => window.clearInterval(t);
  }, [load]);
  const seen = useCallback(() => setList((l) => l && l.map((s) => (s.id === eleve && s.unread ? { ...s, unread: 0 } : s))), [eleve]);

  if (!list) return <p role="status" className="py-8 text-center text-[14px]" style={{ color: "var(--ink-soft)" }}>{failed ? "Impossible de charger les messages. Nouvel essai dans un instant…" : "Chargement…"}</p>;
  if (!list.length)
    return (
      <Card>
        <EmptyState title="Pas encore d’élève" text="Dès qu’un·e élève rejoint la classe, tu peux lui écrire ici." />
      </Card>
    );
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <ul aria-label="Élèves" className={`m-0 list-none flex-col gap-1 p-0 lg:flex lg:max-h-[620px] lg:overflow-y-auto ${eleve ? "hidden" : "flex"}`}>
        {list.map((s) => (
          <li key={s.id}>
            <button type="button" aria-current={s.id === eleve ? "true" : undefined} onClick={() => onPick(s.id)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left" style={{ borderColor: s.id === eleve ? "var(--accent)" : "var(--line)", background: s.id === eleve ? "var(--accent-soft)" : "var(--paper)" }}>
              <Avatar id={s.id} name={s.name} size={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-semibold">{s.name}</span>
                <span className="block truncate text-[13px]" style={{ color: "var(--ink-soft)", fontWeight: s.unread ? 600 : 400 }}>{s.last ? `${s.last.mine ? "Toi : " : ""}${s.last.text}` : "Aucun message"}</span>
              </span>
              {s.unread > 0 && <span className="flex h-5 min-w-5 flex-none items-center justify-center rounded-full px-1.5 text-[12px] font-bold" style={{ background: "#D6333A", color: "#fff" }}>{s.unread}<span className="sr-only"> non lu{s.unread > 1 ? "s" : ""}</span></span>}
            </button>
          </li>
        ))}
      </ul>
      {eleve ? (
        <div className="min-w-0">
          <div className="mb-3 lg:hidden"><Button size="sm" variant="ghost" icon="arrowLeft" onClick={() => onPick(null)}>Tous les élèves</Button></div>
          <ClassChat key={eleve} classId={classId} eleve={eleve} onSeen={seen} />
        </div>
      ) : (
        <div className="hidden lg:block">
          <Card><EmptyState title="Choisis un·e élève" text="Vos messages restent entre vous deux." mood="wave" /></Card>
        </div>
      )}
    </div>
  );
}
