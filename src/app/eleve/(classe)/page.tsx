"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { DevoirCard, splitDevoirs } from "@/components/class/DevoirCard";
import { useStudentSpace } from "@/components/class/StudentSpace";
import { newsBadgeLabel, useClassNews } from "@/components/class/useClassNews";
import { Avatar, Card, CodeChip, PageHeader, STUDENT_NAV, formatDate } from "@/components/staff/kit";
import { Icon } from "@/components/staff/icons";

// « Ma classe » : ce qui est le plus urgent, une grande case par rubrique, et la dernière annonce.

export default function ClassePage() {
  const { me, classe, devoirs, annonces, badges, now } = useStudentSpace();
  const news = useClassNews(true);
  const router = useRouter();
  // Anciens liens (/eleve?onglet=devoirs) : chaque rubrique a maintenant sa page.
  useEffect(() => {
    const tab = new URLSearchParams(window.location.search).get("onglet");
    if (tab && STUDENT_NAV.some((n) => n.href === `/eleve/${tab}`)) router.replace(`/eleve/${tab}`);
  }, [router]);

  const { todo } = splitDevoirs(devoirs);
  const exams = todo.filter((d) => d.endAt).length;
  const homework = todo.length - exams;
  const customs = new Set(devoirs.flatMap((d) => (d.exercises ?? []).filter((e) => e.custom && e.status !== "passed").map((e) => e.id))).size;
  const mine = badges.filter((b) => b.mine).length;
  const plural = (n: number, one: string, many: string, none: string) => (n ? `${n} ${n > 1 ? many : one}` : none);
  const hint: Record<string, string> = {
    "/eleve/devoirs": plural(homework, "à finir", "à finir", "Tout est fini"),
    "/eleve/examens": plural(exams, "à passer", "à passer", "Aucun examen prévu"),
    "/eleve/exercices": plural(customs, "à réussir", "à réussir", "Écrits par ton prof"),
    "/eleve/defi": news?.counts?.defi ? "Un défi t’attend" : "Le classement",
    "/eleve/discussion": plural(news?.counts?.messages ?? 0, "message non lu", "messages non lus", "Parle avec ta classe"),
    "/eleve/prof": plural(news?.counts?.prive ?? 0, "message non lu", "messages non lus", "Écris-lui en privé"),
    "/eleve/annonces": plural(annonces.length, "annonce", "annonces", "Aucune annonce"),
    "/eleve/badges": plural(mine, "badge reçu", "badges reçus", "À gagner"),
  };
  const last = annonces[0];

  return (
    <>
      <PageHeader eyebrow="Ma classe" title={classe.name} subtitle={me.name ? `Mbote ${me.name} ! Voici ta classe.` : "Voici ta classe."} figure={<Avatar id={me.id} name={me.name || "Moi"} size={68} />} actions={<CodeChip code={classe.code} size="sm" />} />

      {todo[0] && (
        <section className="mb-7">
          <h2 className="m-0 mb-3 text-[16px] font-semibold">À faire en premier</h2>
          <DevoirCard d={todo[0]} now={now} />
        </section>
      )}

      <section className="mb-7">
        <h2 className="m-0 mb-3 text-[16px] font-semibold">Dans ta classe</h2>
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 lg:grid-cols-4">
          {STUDENT_NAV.slice(1).map((n) => {
            const count = (n.news && news?.counts?.[n.news]) || 0;
            return (
              <li key={n.href} className="min-w-0">
                <Link href={n.href} className="block h-full no-underline" style={{ color: "var(--ink)" }}>
                  <Card hover className="relative flex h-full flex-col gap-2 p-4">
                    <span className="flex h-10 w-10 items-center justify-center rounded-[12px]" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Icon name={n.icon} size={20} /></span>
                    <span>
                      <span className="block text-[15.5px] font-semibold">{n.label}</span>
                      <span className="block text-[13px]" style={{ color: "var(--ink-soft)" }}>{hint[n.href]}</span>
                    </span>
                    {count > 0 && (
                      <span className="absolute right-3 top-3 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[12.5px] font-bold" style={{ background: "#D6333A", color: "#fff" }}>
                        {newsBadgeLabel(count)}<span className="sr-only"> nouveauté{count > 1 ? "s" : ""}</span>
                      </span>
                    )}
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {last && (
        <section>
          <h2 className="m-0 mb-3 text-[16px] font-semibold">Dernière annonce</h2>
          <Link href="/eleve/annonces" className="block no-underline" style={{ color: "var(--ink)" }}>
            <Card hover className="p-4">
              <p className="m-0 text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{formatDate(last.createdAt)}</p>
              <p className="m-0 mt-0.5 font-semibold">{last.title}</p>
              <p className="m-0 mt-1 line-clamp-2 text-[14px]" style={{ color: "var(--ink-soft)" }}>{last.content}</p>
            </Card>
          </Link>
        </section>
      )}
    </>
  );
}
