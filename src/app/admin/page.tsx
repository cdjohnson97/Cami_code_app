import { ObjectId } from "mongodb";
import Link from "next/link";
import { currentUserId } from "@/lib/app/requestUser";
import { collections } from "@/lib/cloud/mongo";
import { totalExerciseCount, completedCount } from "@/lib/progress";
import { exerciseStats, hardestExercises } from "@/lib/adminStats";
import { checkAdminAccess } from "./access";
import { EmptyState, HeadRow, Message, PageHeader, Panel, Row, Shell, StatCard, StatGrid, TableCard, formatAvg } from "./ui";
import { LearnersTable } from "@/components/staff/LearnersTable";

export const dynamic = "force-dynamic";

async function loadDashboard() {
  const { users, progress, preferences } = collections();
  const [userDocs, progressDocs, preferenceDocs] = await Promise.all([
    // An ObjectId embeds its creation time: sorting on _id = newest accounts first.
    users.find({}, { projection: { name: 1, email: 1, role: 1 } }).sort({ _id: -1 }).toArray(),
    progress
      .find({}, { projection: { completed: 1, passAttempts: 1, code: 1, streak: 1, bestStreak: 1, updatedAt: 1, usedSolution: 1, usedPaste: 1 } })
      .toArray(),
    preferences.find({}, { projection: { name: 1 } }).toArray(),
  ]);

  const progressByUser = new Map(progressDocs.map((d) => [d._id.toHexString(), d]));
  const preferencesByUser = new Map(preferenceDocs.map((d) => [d._id.toHexString(), d]));
  const total = totalExerciseCount();

  const rows = userDocs.map((u) => {
    const id = u._id.toHexString();
    const prog = progressByUser.get(id);
    const done = completedCount(prog?.completed || {});
    return {
      id,
      // The first name chosen in the app wins over the Google account's full name.
      name: preferencesByUser.get(id)?.name || u.name || null,
      email: u.email ?? null,
      role: u.role ?? "student",
      done,
      pct: total ? Math.round((done / total) * 100) : 0,
      streak: prog?.streak ?? 0,
      bestStreak: prog?.bestStreak ?? 0,
      updatedAt: prog?.updatedAt ? new Date(prog.updatedAt).toISOString() : null,
    };
  });

  return { rows, hardest: hardestExercises(exerciseStats(progressDocs), 10) };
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

  const data = await loadDashboard().catch(() => null);
  if (!data) {
    return (
      <Shell>
        <Message text="Impossible de joindre MongoDB pour le moment." />
      </Shell>
    );
  }

  const { rows, hardest } = data;
  const total = totalExerciseCount();
  const learners = rows.filter((r) => r.role === "student");
  const avgPct = learners.length ? Math.round(learners.reduce((n, r) => n + r.pct, 0) / learners.length) : 0;
  const completedCourse = learners.filter((r) => r.pct === 100).length;
  const stuckTotal = hardest.reduce((n, s) => n + s.stuck, 0);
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
        subtitle={
          stuckTotal
            ? `${stuckTotal} blocage${stuckTotal > 1 ? "s" : ""} en cours : regarde « Exercices où ça bloque » ci-dessous. Le détail de chaque compte est en bas.`
            : "Aucun blocage en cours. Le détail de chaque compte, exercice par exercice, est en bas."
        }
        mood="coding"
      />

      <StatGrid>
        <StatCard index={0} icon="users" label="Comptes" value={rows.length} hint={`${learners.length} élève${learners.length > 1 ? "s" : ""}`} />
        <StatCard index={1} icon="chart" tone="ia" label="Progression moyenne" value={avgPct} suffix=" %" hint="des élèves" />
        <StatCard index={2} icon="flag" tone="success" label="Parcours terminés" value={completedCourse} />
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

      <Panel icon="users" title="Apprenant·es" description="Clique sur un nom pour voir le détail exercice par exercice, avec son code.">
        {rows.length === 0 ? <Message text="Personne ne s'est encore connecté." mood="curious" /> : <LearnersTable rows={rows} total={total} />}
      </Panel>
    </Shell>
  );
}
