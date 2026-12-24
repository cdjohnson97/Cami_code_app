"use client";

import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { runPseudo, runPython } from "@/lib/algoEngine";
import { runData } from "@/lib/data/run";
import { previewDoc } from "@/lib/html/preview";
import { dureeLisible } from "@/lib/complexityLab";
import { attention, PHRASE } from "@/lib/landing/attention";
import { DEMOS, GIT_STEPS, gitTrail, mesureTravail, type Demo } from "@/lib/landing/demos";
import { DOCKER_MISSIONS, dockerWords } from "@/lib/docker/course";
import { linuxShown, linuxWords, LINUX_MISSIONS } from "@/lib/linux/course";
import { promptOf, run as runLinux, type LinuxState } from "@/lib/linux/sim";
import { PART_META } from "@/lib/partMeta";
import { MARKET } from "@/lib/sql/course";
import { runSql } from "@/lib/sql/engine";
import { CodeEditor } from "../CodeEditor";
import { ChartView } from "../data/ChartView";
import { MeasuredCurve } from "../grandO/charts";
import { GitGraph } from "../git/GitGraph";
import { Terminal, type Entry } from "../git/Terminal";
import { GameScreen } from "../jeux/GameScreen";
import { DataTable } from "../sql/DataTable";

/*
 * Les douze parties du parcours, à essayer sur place : le code se modifie et le résultat suit, avec les moteurs du cours.
 */
export function Tour() {
  const [id, setId] = useState(DEMOS[0].id);
  const demo = DEMOS.find((d) => d.id === id)!;
  return (
    <section id="parties" aria-labelledby="titre-parties" className="mx-auto w-full max-w-[1200px] scroll-mt-20 px-5 py-24">
      <h2 id="titre-parties" className="m-0 max-w-[20ch] text-balance text-[clamp(30px,4.6vw,54px)] leading-[1.06] tracking-[-0.02em]">Douze parties. <span className="whitespace-nowrap">Essayez-les</span> ici, sans compte.</h2>
      <div className="mt-10 grid grid-cols-1 gap-x-14 gap-y-8 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="flex flex-wrap gap-x-1 gap-y-1 lg:flex-col" role="group" aria-label="Parties du parcours">
          {DEMOS.map((d) => {
            const on = d.id === id;
            return (
              <button key={d.id} type="button" aria-pressed={on} onClick={() => setId(d.id)} className="flex min-h-11 items-center gap-2 rounded-full px-3.5 text-left font-display text-[16px] font-semibold leading-tight transition-colors duration-200 lg:min-h-0 lg:rounded-[12px] lg:px-3 lg:py-2 lg:text-[25px]" style={on ? { background: PART_META[d.id].soft, color: PART_META[d.id].color } : { color: "var(--ink-faint)" }}>
                <span aria-hidden="true" className={`text-[0.85em] ${on ? "" : "opacity-60 grayscale"}`}>{PART_META[d.id].icon}</span>{d.title}
              </button>
            );
          })}
        </div>
        <div className="min-w-0 lg:min-h-[600px]">
          <p className="m-0 mb-4 text-[18px] leading-relaxed">{demo.text}{demo.try && <span style={{ color: "var(--ink-soft)" }}> {demo.try}</span>}</p>
          {demo.id === "git" ? <Git /> : demo.id === "linux" || demo.id === "docker" ? <Shell key={demo.id} docker={demo.id === "docker"} /> : <Bench key={demo.id} demo={demo} />}
        </div>
      </div>
    </section>
  );
}

function Bench({ demo }: { demo: Demo }) {
  const [code, setCode] = useState(demo.code);
  const late = useDeferredValue(code);
  return (
    <div className="grid grid-cols-1 gap-4">
      <CodeEditor value={code} onChange={setCode} lang={demo.lang} />
      {code !== demo.code && <button type="button" className="-mt-1 justify-self-start text-[14.5px] underline underline-offset-2" style={{ color: "var(--accent)" }} onClick={() => setCode(demo.code)}>Remettre le code de départ</button>}
      {demo.id === "jeux" ? <Play code={code} /> : <Output id={demo.id} lang={demo.lang} code={late} />}
      {demo.id === "ia" && <Attention />}
    </div>
  );
}

const Box = ({ children }: { children: ReactNode }) => <div className="overflow-x-auto rounded-[16px] border p-4 sm:p-5" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>{children}</div>;
const Fault = ({ children }: { children: ReactNode }) => <p role="status" className="m-0 rounded-[12px] px-4 py-3 text-[15.5px]" style={{ background: "var(--error-soft)", color: "var(--error-ink)" }}>{children}</p>;
const Lines = ({ lines }: { lines: string[] }) => <pre className="m-0 whitespace-pre-wrap font-mono text-[15px] leading-[1.75] [font-variant-ligatures:none]">{lines.slice(0, 40).join("\n") || "Rien n’est affiché."}</pre>;

function Output({ id, lang, code }: { id: string; lang: string; code: string }) {
  return useMemo(() => {
    if (id === "html") return <iframe title="La page obtenue" sandbox="" srcDoc={previewDoc(code)} className="block h-[320px] w-full rounded-[16px] border-0" style={{ boxShadow: "0 0 0 1px var(--line-strong)", background: "#fff", colorScheme: "light" }} />;
    if (id === "sql") {
      const r = runSql(MARKET, code);
      if (r.error) return <Fault>Ligne {r.error.line} : {r.error.message}</Fault>;
      const last = r.results.at(-1);
      return last ? <DataTable label="Résultat de la requête" columns={last.columns} rows={last.rows.slice(0, 12)} /> : <Fault>Commencez par SELECT pour voir des lignes.</Fault>;
    }
    if (id === "algo") {
      const r = mesureTravail(code);
      if ("erreur" in r) return <Fault>{r.ligne ? `Ligne ${r.ligne} : ` : ""}{r.erreur}</Fault>;
      const million = r.classe === "O(1)" ? 1 : r.classe === "O(log n)" ? 20 : r.classe === "O(n)" ? 1e6 : r.classe === "O(n log n)" ? 2e7 : r.classe === "O(n²)" ? 1e12 : null;
      return (
        <Box>
          <p role="status" className="m-0 mb-4 text-[17px] leading-relaxed"><b className="mr-2 font-display text-[26px]">{r.classe}</b>{million === null ? "Pour un million d’éléments, ce programme ne finirait jamais." : `Pour un million d’éléments, à un million d’étapes par seconde : environ ${dureeLisible(million)}.`}</p>
          <div className="max-w-[520px]"><MeasuredCurve key={r.classe} points={r.points} classe={r.classe} /></div>
        </Box>
      );
    }
    if (id === "data") {
      const r = runData(code, []);
      if (r.error) return <Fault>{r.error.line ? `Ligne ${r.error.line} : ` : ""}{r.error.message}</Fault>;
      return r.charts.length ? <Box><ChartView chart={r.charts.at(-1)!} /></Box> : <Fault>Terminez par plt.show() pour voir le graphique.</Fault>;
    }
    const r = (lang === "python" ? runPython : runPseudo)(code, { maxSteps: 20_000 });
    return (
      <>
        {(r.success || r.output.length > 0) && <Box><Lines lines={r.output} /></Box>}
        {!r.success && <Fault>{r.error?.line ? `Ligne ${r.error.line} : ` : ""}{r.error?.message}</Fault>}
      </>
    );
  }, [id, lang, code]);
}

/** Le terminal des parcours Linux et Docker, sur l'ordinateur d'une de leurs missions. */
function Shell({ docker }: { docker: boolean }) {
  const [{ s, entries }, set] = useState<{ s: LinuxState; entries: Entry[] }>(() => ({ s: docker ? DOCKER_MISSIONS.find((m) => m.id === "docker-2-1")!.start() : LINUX_MISSIONS[0].start(), entries: [] }));
  const send = (line: string) => {
    if (line === "clear") return set({ s, entries: [] });
    const r = runLinux(s, line);
    const out = r.open ? [{ text: "L’éditeur s’ouvre dans le parcours. Ici, essayez les commandes proposées.", kind: "dim" as const }] : r.out;
    set({ s: r.state, entries: [...entries, { line, branch: null, prompt: promptOf(s), out }].slice(-60) });
  };
  return <Terminal entries={entries} prompt={promptOf(s)} placeholder={docker ? "docker run hello-world" : "ls"} shown={linuxShown} chips={docker ? ["docker run hello-world", "docker run -d --name web -p 8080:80 nginx", "curl http://localhost:8080", "docker ps -a", "docker rm -f web"] : ["ls", "cat bienvenue.txt", "cd cours", "pwd", "ps aux"]} options={(docker ? dockerWords : linuxWords)(s)} onRun={send} />;
}

/** Du neurone aux transformers : l'idée d'« attention », sur une phrase (lib/landing/attention.ts). */
function Attention() {
  const [at, setAt] = useState(PHRASE.indexOf("elle"));
  const parts = attention(at);
  const best = parts.indexOf(Math.max(...parts));
  return (
    <Box>
      <h3 className="m-0 text-[21px]">Et les grands modèles, comme ceux qui discutent ?</h3>
      <p className="m-0 mt-2 max-w-[62ch] text-[16.5px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>Ce sont des millions de neurones comme le vôtre, rangés dans une forme appelée transformer. Son idée clé : chaque mot regarde les autres pour comprendre la phrase. Touchez un mot.</p>
      <div className="mt-5 flex flex-wrap gap-x-1.5 gap-y-2" role="group" aria-label="Choisir un mot">
        {PHRASE.map((w, i) => (
          <button key={w} type="button" aria-pressed={i === at} onClick={() => setAt(i)} className="flex min-h-11 flex-col items-center gap-1 rounded-[10px] px-2 font-display text-[clamp(20px,2.4vw,27px)] font-semibold" style={{ color: i === at ? "var(--accent)" : "var(--ink)" }}>
            <span className={i === at ? "underline underline-offset-4" : ""}>{w}</span>
            <span aria-hidden="true" className="block h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--line)" }}><span className="block h-full origin-left rounded-full transition-transform duration-500 motion-reduce:transition-none" style={{ background: "var(--accent)", transform: `scaleX(${parts[i]})` }} /></span>
            <span className="font-sans text-[13.5px] font-normal tabular-nums" style={{ color: "var(--ink-soft)" }}>{Math.round(parts[i] * 100)} %</span>
          </button>
        ))}
      </div>
      <p role="status" className="m-0 mt-4 text-[16.5px]">« {PHRASE[at]} » regarde surtout « {PHRASE[best]} ».{PHRASE[at] === "elle" && " Voilà comment la machine devine de qui on parle."} <span style={{ color: "var(--ink-soft)" }}>Exemple simplifié.</span></p>
    </Box>
  );
}

/** Le jeu ne démarre qu'à la demande : il prend le clavier et fait du bruit. */
function Play({ code }: { code: string }) {
  const [game, setGame] = useState<{ n: number; code: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const start = () => { setError(null); setGame((g) => ({ n: (g?.n ?? 0) + 1, code })); };
  return (
    <div className="grid gap-3">
      <button type="button" className="btn-primary justify-self-start" onClick={start}>{game ? "Relancer avec ce code" : "Jouer"}</button>
      {error && <Fault>{error}</Fault>}
      {game && <GameScreen key={game.n} code={game.code} keys={["gauche", "droite"]} onPrint={() => {}} onError={(e) => setError(e.message)} />}
    </div>
  );
}

function Git() {
  const [n, setN] = useState(1);
  const trail = useMemo(() => gitTrail(GIT_STEPS.length), []);
  const end = n === GIT_STEPS.length;
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <div>
        <ol className="m-0 list-none rounded-[16px] p-5 font-mono text-[14.5px] leading-[1.6]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>
          {GIT_STEPS.slice(0, n).map((s) => <li key={s.cmd} className="py-1 [overflow-wrap:anywhere]"><span aria-hidden="true" style={{ color: "var(--editor-str)" }}>$ </span>{s.cmd}</li>)}
        </ol>
        <p role="status" className="m-0 mt-3 text-[16px]">{GIT_STEPS[n - 1].what}</p>
        <button type="button" className="btn-primary mt-4" onClick={() => setN(end ? 1 : n + 1)}>{end ? "Recommencer" : "Commande suivante"}</button>
      </div>
      <Box><GitGraph trail={trail.slice(0, n + 1)} /></Box>
    </div>
  );
}
