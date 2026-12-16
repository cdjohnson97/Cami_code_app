"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ClassChat } from "@/components/class/ClassChat";
import { PrivateMessages } from "@/components/class/PrivateMessages";
import { EmptyState, Loading, Message, PageHeader, Shell, Tabs } from "@/components/staff/kit";
import type { Dashboard } from "@/lib/teacherDashboard";

// « Discussions » (2026-12-16) : la discussion de chaque classe, depuis le menu. Avant, il fallait ouvrir une
// classe puis trouver son 5e onglet, hors de l'écran sur téléphone. `?classe=<id>` ouvre une classe précise, `&eleve=<id>` les messages privés avec un·e élève.

export default function DiscussionsPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<{ text: string; login: boolean } | null>(null);
  const [picked, setPicked] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("classe")));
  const [eleve, setEleve] = useState<string | null>(() => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("eleve")));
  const [mode, setMode] = useState<"classe" | "prive">(eleve ? "prive" : "classe");
  const [read, setRead] = useState<string[]>([]); // discussions ouvertes ici : leur pastille disparaît

  useEffect(() => {
    void fetch("/api/enseignant/tableau", { cache: "no-store" })
      .then(async (r) => {
        if (r.ok) return setData((await r.json()) as Dashboard);
        setError({ login: r.status === 401, text: r.status === 401 ? "Connecte-toi d’abord pour ouvrir tes discussions." : r.status === 403 ? "Cet espace est réservé aux enseignant·e·s." : "Impossible de charger tes discussions." });
      })
      .catch(() => setError({ login: false, text: "Impossible de charger tes discussions." }));
  }, []);

  const chatOf = (id: string) => data?.chat?.find((c) => c.classId === id);
  const unread = (id: string) => (read.includes(id) ? 0 : chatOf(id)?.unread ?? 0);
  // Sans choix : la classe qui a des messages non lus, sinon celle où on a parlé en dernier.
  const classes = data?.classes ?? [];
  const current =
    classes.find((c) => c.id === picked) ??
    [...classes].sort((a, b) => Number(!!chatOf(b.id)?.unread) - Number(!!chatOf(a.id)?.unread) || (chatOf(b.id)?.last?.at ?? 0) - (chatOf(a.id)?.last?.at ?? 0))[0];
  const currentId = current?.id;
  const seen = useCallback(() => {
    if (currentId) setRead((r) => (r.includes(currentId) ? r : [...r, currentId]));
  }, [currentId]);

  return (
    <Shell>
      <PageHeader eyebrow="Espace enseignant" title="Discussions" subtitle="Écris à ta classe, ou en privé à un·e élève." mood="happy" />
      {error ? (
        <Message text={error.text}>
          {error.login && <Link href="/login?callbackUrl=/enseignant/discussions" className="btn-primary btn-sm no-underline">Se connecter</Link>}
        </Message>
      ) : !data ? (
        <Loading label="Chargement de tes discussions…" />
      ) : !current ? (
        <EmptyState title="Pas encore de classe" text="Dès que tu auras une classe, sa discussion apparaîtra ici." />
      ) : (
        <>
          {classes.length > 1 && (
            <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Choisir une classe">
              {classes.map((c) => {
                const on = c.id === current.id;
                const n = unread(c.id);
                return (
                  <button key={c.id} type="button" aria-pressed={on} onClick={() => { setPicked(c.id); setEleve(null); }} className="rounded-full border px-4 py-2 text-[14px] font-semibold" style={on ? { background: "var(--accent)", color: "var(--accent-ink)", borderColor: "transparent" } : { borderColor: "var(--line-strong)", color: "var(--ink)" }}>
                    {c.name}
                    {n > 0 && !on && (
                      <span className="ml-2 rounded-full px-1.5 text-[12px]" style={{ background: "var(--error)", color: "#fff" }} aria-label={`${n} message${n > 1 ? "s" : ""} non lu${n > 1 ? "s" : ""}`}>{n}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {classes.length === 1 && <p className="m-0 mb-3 font-semibold">{current.name}</p>}
          <Tabs
            value={mode}
            onChange={setMode}
            tabs={[
              { key: "classe", label: "Toute la classe", icon: "users" },
              { key: "prive", label: "Messages privés", icon: "chat", count: data.prive?.filter((m) => m.classId === current.id).length || undefined },
            ]}
          />
          {mode === "classe" ? <div className="max-w-[760px]"><ClassChat compact key={current.id} classId={current.id} onSeen={seen} /></div> : <PrivateMessages key={current.id} classId={current.id} eleve={eleve} onPick={setEleve} />}
        </>
      )}
    </Shell>
  );
}
