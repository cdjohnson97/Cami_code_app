"use client";

import { LINUX_CHAPTERS, linuxWords } from "@/lib/linux/course";
import { here, listing, modeText, seat, type LinuxState } from "@/lib/linux/sim";
import { AppLink } from "../AppLink";
import { card, cardStyle, PartGate, soft } from "../parts/PartKit";
import { Text } from "../parts/ui";
import { TerminalCourse } from "./TerminalCourse";

/** Le parcours Linux : de vraies commandes dans un ordinateur simulé (lib/linux/sim.ts), puis dans un serveur au loin. */
export function LinuxPage({ chapterId }: { chapterId?: string }) {
  return (
    <PartGate name="Linux" chapters={LINUX_CHAPTERS} chapterId={chapterId}>
      {(id) => (
        <TerminalCourse
          chapterId={id}
          chapters={LINUX_CHAPTERS}
          title="Linux : pilote un vrai serveur"
          subtitle="Tape les commandes des gens du métier, d’abord sur l’ordinateur de Kya, puis sur un serveur au loin. Rien à installer, rien à casser."
          end="Tu as vu tout le parcours Linux. Bravo !"
          words={linuxWords}
          view={(s) => <Place s={s} />}
        >
          <section className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`} style={cardStyle}>
            <div className="min-w-0 flex-1 basis-[260px]">
              <h3 className="m-0 text-[16px]">L’atelier libre : un vrai Linux</h3>
              <p className="m-0 mt-1 text-[14.5px]" style={soft}>Un petit ordinateur s’allume dans ton navigateur, sans mission. Sur ordinateur seulement.</p>
            </div>
            <AppLink to="vrai-linux" className="btn-ghost no-underline">Essayer un vrai Linux</AppLink>
          </section>
          <ForReal title="Refaire tout ça sur un vrai Linux" steps={REAL} />
        </TerminalCourse>
      )}
    </PartGate>
  );
}

/** Là où l'on est : l'ordinateur, le chemin, et ce qu'il y a dans le dossier (droits compris). */
export function Place({ s }: { s: LinuxState }) {
  const { cwd, machine, user } = seat(s);
  const m = here(s);
  const files = listing(s).filter((f) => f.name[0] !== ".");
  const away = machine !== "pc";
  return (
    <section aria-label="Où tu es" className={`${card} min-w-0 p-3.5 sm:p-4`} style={away ? { background: "var(--part-linux-soft)", borderColor: "var(--part-linux)" } : cardStyle}>
      <h3 className="m-0 text-[15px]">{away ? "Tu es sur le serveur, au loin" : "Tu es sur l’ordinateur de Kya"}{user !== "kya" && `, avec le compte ${user}`}</h3>
      <p className="m-0 mt-1 font-mono text-[14px] [overflow-wrap:anywhere]">
        /{cwd.split("/").filter(Boolean).map((p, i, all) => <span key={i} style={i === all.length - 1 ? { fontWeight: 700 } : soft}> {p} {i < all.length - 1 && "/"}</span>)}
      </p>
      {files.length ? (
        <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-x-6 gap-y-1.5 p-0 sm:grid-cols-2">
          {files.slice(0, 24).map(({ name, node }) => (
            <li key={name} className="flex min-w-0 items-baseline justify-between gap-3 text-[14px]">
              <span className="min-w-0 truncate"><span aria-hidden="true">{node.d ? "📁" : node.m & 0o100 ? "⚙️" : "📄"}</span> {name}</span>
              <span className="shrink-0 font-mono text-[12px] [font-variant-ligatures:none]" style={soft}>{modeText(node)} {node.u}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 mt-2 text-[14px]" style={soft}>Rien de visible dans ce dossier.</p>
      )}
      {away && (
        <p className="m-0 mt-3 text-[13.5px]">
          Site web : {m.services.nginx ? (m.services.nginx.active ? "en marche" : "arrêté") : "pas installé"}. Pare-feu : {m.fw.on ? `allumé, ports ouverts : ${m.fw.allow.join(", ") || "aucun"}` : "éteint"}.
        </p>
      )}
    </section>
  );
}

const REAL = [
  "Sur Windows : ouvre PowerShell en administrateur, tape `wsl --install`, puis redémarre. Ubuntu s’ouvre ensuite comme une application.",
  "Sur Mac : l’application Terminal connaît déjà presque toutes ces commandes. Il manque `apt`, `systemctl` et `ufw`.",
  "Sur un vieil ordinateur : Ubuntu s’installe gratuitement depuis une clé USB. Demande de l’aide la première fois, car l’installation peut effacer le disque.",
  "Un vrai serveur se loue pour quelques milliers de francs CFA par mois. Prépare-le dans l’ordre du chapitre 7 : clé ssh, pare-feu, mises à jour, puis ton site.",
];

/** Facultatif : refaire les mêmes gestes hors de KyaCode. */
export function ForReal({ title, steps }: { title: string; steps: string[] }) {
  return (
    <details className={`${card} p-4 text-[15px] leading-relaxed`} style={cardStyle}>
      <summary className="cursor-pointer font-semibold">{title}</summary>
      <p className="m-0 mt-3">Ici, l’ordinateur est simulé : ses commandes et ses messages ressemblent aux vrais, mais il en connaît moins. Quand tu es à l’aise, essaie pour de vrai. Rien n’est obligatoire.</p>
      <ul className="m-0 mt-2 grid gap-2 pl-5">{steps.map((t) => <li key={t}><Text>{t}</Text></li>)}</ul>
    </details>
  );
}
