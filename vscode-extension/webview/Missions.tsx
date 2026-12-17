// Les missions Git et SQL dans le panneau de Kya : les mêmes vues que le site (/git et /sql), à côté du terminal ou de l'éditeur.
import { useMemo, useState } from "react";
import { GitGraph } from "@/components/git/GitGraph";
import { GitHub, Goals, Zones } from "@/components/git/GitViews";
import { Text } from "@/components/parts/ui";
import { Output, Tables } from "@/components/sql/SqlViews";
import { chipsFor, findMission, GIT_CHAPTERS, playMission, readable } from "@/lib/git/course";
import { findSqlMission, judgeSql, MARKET, SQL_CHAPTERS } from "@/lib/sql/course";
import type { FromPanel, PanelExercise } from "../src/protocol";

export const missionOf = (ex: PanelExercise) => (ex.lang === "git" ? findMission(ex.id) : ex.lang === "sql" ? findSqlMission(ex.id) : undefined);

const gitChapter = (id: string) => GIT_CHAPTERS.find((c) => c.missions.some((m) => m.id === id));
const sqlChapter = (id: string) => SQL_CHAPTERS.find((c) => c.missions.some((m) => m.id === id));

/** La leçon du chapitre : ouverte à la première mission, repliée ensuite. */
function Lesson({ id }: { id: string }) {
  const c = gitChapter(id) ?? sqlChapter(id)!;
  return (
    <details className="lesson" open={c.missions[0].id === id}>
      <summary>{c.emoji} La leçon : {c.title}</summary>
      {c.intro.map((t) => <p key={t}><Text>{t}</Text></p>)}
      <p className="real"><Text>{c.real}</Text></p>
      <dl>
        {c.commands.map(([cmd, what]) => (
          <div key={cmd}>
            <dt><code>{cmd}</code></dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function SolutionOf({ id }: { id: string }) {
  return <pre>{findSqlMission(id)?.solution ?? findMission(id)?.solution.map(readable).join("\n")}</pre>;
}

export function GitMission({ id, lines, send }: { id: string; lines: string[]; send: (m: FromPanel) => void }) {
  const mission = findMission(id)!;
  const play = useMemo(() => playMission(mission, lines), [mission, lines]);
  return (
    <div className="site">
      <Goals labels={mission.goals.map((g) => g.label)} done={play.goals} />
      <div className="chips" role="group" aria-label="Commandes à poser dans le terminal">
        {chipsFor(gitChapter(id)!).map((c) => <button key={c} onClick={() => send({ type: "gitPick", text: c })}>{c.trim()}</button>)}
      </div>
      <section className="box">
        <h3>Historique</h3>
        <GitGraph trail={play.trail} />
      </section>
      <Zones s={play.s} onOpen={(name) => send({ type: "gitFile", name })} />
      {play.s.remote && (
        <GitHub
          s={play.s}
          onRun={(line) => {
            const [, action, branch] = line.split(" ");
            send({ type: "gitPr", action: action as "ouvrir" | "fusionner", branch });
          }}
        />
      )}
      <Lesson id={id} />
    </div>
  );
}

export function SqlMission({ id, code }: { id: string; code: string | null }) {
  const mission = findSqlMission(id)!;
  const [table, setTable] = useState<string | null>(null);
  const ran = useMemo(() => (code === null ? null : judgeSql(mission, code)), [mission, code]);
  const fine = ran && !ran.outcome.error ? ran : null;
  return (
    <div className="site">
      {fine && <Output key={code} verdict={fine} />}
      <Tables db={fine ? fine.outcome.db : MARKET} mission={mission} picked={table} onPick={setTable} />
      <Lesson id={id} />
    </div>
  );
}
