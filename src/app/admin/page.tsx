import { ObjectId } from "mongodb";
import Link from "next/link";
import { Suspense } from "react";
import { currentUserId } from "@/lib/app/requestUser";
import { collections } from "@/lib/cloud/mongo";
import { listAccounts, overview } from "@/lib/cloud/accounts";
import { mostWanted } from "@/lib/cloud/glossarySearches";
import { PAGE_SIZE } from "@/lib/adminAccounts";
import { totalExerciseCount } from "@/lib/progress";
import { checkAdminAccess } from "./access";
import { EmptyState, HeadRow, Loading, Message, PageHeader, Panel, Row, Shell, StatCard, StatGrid, TableCard, formatAvg } from "./ui";
import { LearnersTable } from "@/components/staff/LearnersTable";

export const dynamic = "force-dynamic";

/** Les chiffres et « Exercices où ça bloque » : plus longs à calculer, ils arrivent après le reste de la page. */
async function OverviewSection() {
  const data = await overview().catch(() => null);
  if (!data) return <Message text="Les chiffres n'ont pas pu être calculés pour le moment. Recharge la page dans un instant." />;
  const { hardest, counts, avgPct, finished } = data;
  const stuckTotal = hardest.reduce((n, s) => n + s.stuck, 0);
  const accounts = counts.student + counts.teacher + counts.admin;
  return (
    <>
      <StatGrid>
        <StatCard index={0} icon="users" label="Comptes" value={accounts} hint={`${counts.student} élève${counts.student > 1 ? "s" : ""}`} />
        <StatCard index={1} icon="chart" tone="ia" label="Progression moyenne" value={avgPct} suffix=" %" hint="des élèves" />
        <StatCard index={2} icon="flag" tone="success" label="Parcours terminés" value={finished} />
        <StatCard index={3} icon="puzzle" tone={stuckTotal ? "warn" : "success"} label="Blocages en cours" value={stuckTotal} hint="exercices commencés, pas réussis" />
      </StatGrid>

      <Panel
        icon="flag"
        title="Exercices où ça bloque"
        description="Les exercices commencés mais pas encore réussis par le plus d'élèves, puis ceux qui demandent le plus d'essais. « Essais ratés » compte les « Vérifier » ratés juste avant la réussite."
      >
        {hardest.length === 0 ? (
          <TableCard minWidth={0}>
            <tbody>
              <tr>
                <td>
                  <EmptyState
                    mood="clap"
                    title="Rien à signaler pour l'instant"
                    text="Aucun exercice commencé sans être réussi, ni réussi après des essais ratés."
                  />
                </td>
              </tr>
            </tbody>
          </TableCard>
        ) : (
          <TableCard minWidth={700}>
            <thead>
              <HeadRow columns={["Exercice", "Bloqué·es", "Réussi", "Essais ratés (moy.)", "Du 1er coup", "Aide"]} />
            </thead>
            <tbody>
              {hardest.map((s, i) => (
                <Row key={s.id} index={i}>
                  <td className="px-4 py-3">
                    <span className="block font-semibold">{s.title}</span>
                    <span className="text-[12px]" style={{ color: "var(--ink-faint)" }}>
                      {s.phaseLabel} · {s.chapterTitle}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="inline-flex min-w-7 justify-center rounded-full px-2 py-0.5 text-[12.5px] font-bold tabular-nums"
                      style={{ background: s.stuck ? "var(--error-soft)" : "transparent", color: s.stuck ? "var(--error)" : "var(--ink-faint)" }}
                    >
                      {s.stuck}
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular-nums" style={{ color: "var(--ink-soft)" }}>
                    {s.passed}/{s.started}
                  </td>
                  <td className="px-4 py-3 tabular-nums" style={{ color: "var(--ink-soft)" }}>
                    {s.avgFailures === null ? "—" : formatAvg(s.avgFailures)}
                  </td>
                  <td className="px-4 py-3 tabular-nums" style={{ color: "var(--ink-soft)" }}>
                    {s.passed ? `${Math.round((s.firstTry / s.passed) * 100)} %` : "—"}
                  </td>
                  <td className="px-4 py-3 text-[12.5px] font-semibold" style={{ color: s.withSolution || s.withPaste ? "var(--warn)" : "var(--ink-faint)" }}>
                    {!s.withSolution && !s.withPaste
                      ? "aucune"
                      : [s.withSolution ? `${s.withSolution} solution${s.withSolution > 1 ? "s" : ""}` : "", s.withPaste ? `${s.withPaste} collé${s.withPaste > 1 ? "s" : ""}` : ""]
                          .filter(Boolean)
                          .join(" · ")}
                  </td>
                </Row>
              ))}
            </tbody>
          </TableCard>
        )}
      </Panel>
    </>
  );
}

/** Les mots cherchés en ligne par les élèves : ceux à écrire dans le glossaire. */
async function WantedWords() {
  const words = await mostWanted().catch(() => null);
  return (
    <Panel icon="flag" title="Mots à ajouter au glossaire" description="Ce que les élèves ont cherché en ligne parce que le mot manquait, du plus demandé au moins demandé. On ne garde jamais qui a cherché.">
      {!words ? (
        <Message text="Cette liste n'a pas pu être lue pour le moment." />
      ) : words.length === 0 ? (
        <EmptyState mood="clap" title="Aucun mot manquant" text="Personne n'a encore cherché un mot absent du glossaire." />
      ) : (
        <TableCard minWidth={0}>
          <thead>
            <HeadRow columns={["Mot", "Recherches", "Réponse trouvée"]} />
          </thead>
          <tbody>
            {words.map((w, i) => (
              <Row key={w.word} index={i}>
                <td className="px-4 py-3 font-semibold [overflow-wrap:anywhere]">{w.word}</td>
                <td className="px-4 py-3 tabular-nums">{w.count}</td>
                <td className="px-4 py-3" style={{ color: "var(--ink-soft)" }}>{w.source ?? "aucune"}</td>
              </Row>
            ))}
          </tbody>
        </TableCard>
      )}
    </Panel>
  );
}

export default async function AdminPage() {
  const access = await checkAdminAccess();
  if (!access.ok) {
    return (
      <Shell>
        <Message text={access.message}>
          <Link href="/login?callbackUrl=/admin" className="btn-primary btn-sm no-underline">
            Se connecter
          </Link>
        </Message>
      </Shell>
    );
  }

  const first = await listAccounts({ q: "", role: null, sort: "recent", page: 1, size: PAGE_SIZE }).catch(() => null);
  if (!first) {
    return (
      <Shell>
        <Message text="Impossible de joindre MongoDB pour le moment." />
      </Shell>
    );
  }

  const myId = await currentUserId();
  const me = myId ? await collections().users.findOne({ _id: new ObjectId(myId) }, { projection: { name: 1 } }).catch(() => null) : null;
  const firstName = (me?.name ?? "").split(" ")[0];
  const hour = Number(new Intl.DateTimeFormat("fr-FR", { hour: "numeric", hourCycle: "h23", timeZone: "Africa/Brazzaville" }).format(new Date()));
  const hello = hour >= 5 && hour < 18 ? "Bonjour" : "Bonsoir";

  return (
    <Shell>
      <PageHeader
        eyebrow="Administration · suivi des apprenant·es"
        title={`${hello}${firstName ? `, ${firstName}` : ""} !`}
        subtitle="Regarde d'abord où ça bloque. Le détail de chaque compte, exercice par exercice, est en bas."
        mood="coding"
      />

      <Suspense fallback={<Loading label="Calcul des chiffres…" />}>
        <OverviewSection />
      </Suspense>

      <Panel icon="users" title="Apprenant·es" description="Clique sur un nom pour voir le détail exercice par exercice, avec son code.">
        {first.total === 0 ? <Message text="Personne ne s'est encore connecté." mood="curious" /> : <LearnersTable first={first} total={totalExerciseCount()} />}
      </Panel>

      <Suspense fallback={<Loading label="Lecture des mots cherchés…" />}>
        <WantedWords />
      </Suspense>
    </Shell>
  );
}
