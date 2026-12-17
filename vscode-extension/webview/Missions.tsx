// Les missions dans le panneau de Kya : les mêmes vues que le site (Git, SQL, page web, graphiques, jeu), à côté du terminal ou de l'éditeur.
import { useEffect, useMemo, useRef, useState } from "react";
import { ChartView } from "@/components/data/ChartView";
import { DataTables } from "@/components/data/DataTables";
import { GitGraph } from "@/components/git/GitGraph";
import { GitHub, Goals, Zones } from "@/components/git/GitViews";
import { Preview, type Screen } from "@/components/html/Preview";
import { GameScreen } from "@/components/jeux/GameScreen";
import { Text } from "@/components/parts/ui";
import { Output, Tables } from "@/components/sql/SqlViews";
import { chipsFor, findMission, GIT_CHAPTERS, playMission, readable } from "@/lib/git/course";
import { DATA_CHAPTERS, findDataMission, judgeData } from "@/lib/data/course";
import { findHtmlMission, HTML_CHAPTERS } from "@/lib/html/course";
import { findGameMission, GAME_CHAPTERS } from "@/lib/jeux/course";
import type { GameError } from "@/lib/jeux/engine";
import { findSqlMission, judgeSql, MARKET, SQL_CHAPTERS } from "@/lib/sql/course";
import type { FromPanel, PanelExercise } from "../src/protocol";

const written = (id: string) => findSqlMission(id) ?? findHtmlMission(id) ?? findDataMission(id) ?? findGameMission(id);
export const missionOf = (ex: PanelExercise) => (ex.part ? (findMission(ex.id) ?? written(ex.id)) : undefined);

const gitChapter = (id: string) => GIT_CHAPTERS.find((c) => c.missions.some((m) => m.id === id));
const chapterOf = (id: string) => [...GIT_CHAPTERS, ...SQL_CHAPTERS, ...HTML_CHAPTERS, ...DATA_CHAPTERS, ...GAME_CHAPTERS].find((c) => c.missions.some((m) => m.id === id))!;

/** La leçon du chapitre : ouverte à la première mission, repliée ensuite. */
function Lesson({ id }: { id: string }) {
  const c = chapterOf(id);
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
  return <pre>{written(id)?.solution ?? findMission(id)?.solution.map(readable).join("\n")}</pre>;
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

/** La page de l'élève, qui change pendant qu'il ou elle écrit. */
export function HtmlMission({ id, code }: { id: string; code: string }) {
  const [screen, setScreen] = useState<Screen>(findHtmlMission(id)!.wide ? "desktop" : "phone");
  return (
    <div className="site">
      <Preview code={code} screen={screen} onScreen={setScreen} />
      <Lesson id={id} />
    </div>
  );
}

export function DataMission({ id, code }: { id: string; code: string | null }) {
  const mission = findDataMission(id)!;
  const ran = useMemo(() => (code === null ? null : judgeData(mission, code).run), [mission, code]);
  return (
    <div className="site">
      {ran?.charts.map((c, i) => <ChartView key={`${code}${i}`} chart={c} />)}
      {!!ran?.output.length && <Printed lines={ran.output} />}
      <DataTables names={mission.data} />
      <Lesson id={id} />
    </div>
  );
}

const Printed = ({ lines }: { lines: string[] }) => (
  <section>
    <h3>Ce que ton code affiche</h3>
    <pre>{lines.join("\n")}</pre>
  </section>
);

/** `launch` change à chaque lancement : le jeu repart de zéro, même si le code n'a pas bougé. */
export function JeuMission({ id, code, launch }: { id: string; code: string | null; launch: number }) {
  return (
    <div className="site">
      {code !== null && <Play key={launch} id={id} code={code} />}
      <Lesson id={id} />
    </div>
  );
}

function Play({ id, code }: { id: string; code: string }) {
  const [crash, setCrash] = useState<GameError | null>(null);
  const [printed, setPrinted] = useState<string[]>([]);
  const box = useRef<HTMLElement>(null);
  useEffect(() => box.current?.scrollIntoView({ block: "nearest" }), []);
  return (
    <section ref={box} aria-label="Ton jeu">
      <GameScreen code={code} keys={findGameMission(id)!.keys ?? []} onError={setCrash} onPrint={(l) => setPrinted([...l])} />
      {crash && <pre className="err">⚠ {crash.line ? `Ligne ${crash.line} : ` : ""}{crash.message}</pre>}
      {printed.length > 0 && <Printed lines={printed} />}
    </section>
  );
}
