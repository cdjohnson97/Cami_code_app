"use client";

import { DOCKER_CHAPTERS, dockerWords } from "@/lib/docker/course";
import { size, statusOf, type Box, type Docker } from "@/lib/docker/engine";
import { here, type LinuxState } from "@/lib/linux/sim";
import { ForReal, Place } from "../linux/LinuxPage";
import { TerminalCourse } from "../linux/TerminalCourse";
import { card, cardStyle, PartGate, soft } from "../parts/PartKit";

const REAL = [
  "Sur Windows ou Mac : installe Docker Desktop, gratuit pour apprendre, depuis le site officiel de Docker. Il lui faut un ordinateur assez récent, avec 4 Go de mémoire au moins.",
  "Sur Ubuntu : `sudo apt install docker.io docker-compose-v2`, puis `sudo usermod -aG docker ton-nom`, et reconnecte-toi.",
  "Commence par `docker run hello-world`, puis refais le chapitre 3 avec ton propre programme Python. Attention à ton forfait : une image pèse souvent plus de 100 Mo.",
  "Pour essayer Kubernetes chez toi, Docker Desktop a un bouton pour l’activer. Rien ne presse : Compose suffit pour ton premier site.",
];

/** Le parcours Docker, « Mettre son app en ligne » : le terminal de Linux, avec un faux Docker dedans (lib/docker). */
export function DockerPage({ chapterId }: { chapterId?: string }) {
  return (
    <PartGate name="Docker" chapters={DOCKER_CHAPTERS} chapterId={chapterId}>
      {(id) => (
        <TerminalCourse
          chapterId={id}
          chapters={DOCKER_CHAPTERS}
          title="Docker : mets ton app en ligne"
          subtitle="Range ton programme dans une boîte qui marche partout, puis envoie-la sur un serveur. Tout est simulé : rien à installer, rien à télécharger."
          end="Tu as vu tout le parcours Docker. Bravo !"
          words={dockerWords}
          placeholder="docker ps"
          view={(s) => <><Boxes s={s} /><Place s={s} /></>}
        >
          <ForReal title="Refaire tout ça avec le vrai Docker" steps={REAL} />
        </TerminalCourse>
      )}
    </PartGate>
  );
}

const bare = (ref: string) => ref.replace(/:latest$/, "").replace(/^.*\//, "");
const STATE: Record<Box["status"], { color: string; word: string }> = {
  running: { color: "var(--success)", word: "en marche" },
  exited: { color: "var(--ink-faint)", word: "arrêté" },
  created: { color: "var(--ink-faint)", word: "créé, jamais démarré" },
  restarting: { color: "var(--error)", word: "plante en boucle" },
};

/** Ce que Docker garde sur l'ordinateur où l'on est : les boîtes et leurs portes, les images, les volumes, et la grappe. */
function Boxes({ s }: { s: LinuxState }) {
  const d = here(s).docker;
  if (!d) return null;
  const volumes = Object.keys(d.volumes);
  return (
    <section aria-label="Ce que fait Docker" className={`${card} min-w-0 p-3.5 sm:p-4`} style={cardStyle}>
      {d.kube && <Cluster kube={d.kube} />}
      <h3 className="m-0 text-[15px]">Les conteneurs de cet ordinateur</h3>
      {d.boxes.length ? (
        <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
          {d.boxes.map((b) => <Crate key={b.id} b={b} />)}
        </ul>
      ) : (
        <p className="m-0 mt-2 text-[14px]" style={soft}>Aucun pour l’instant.</p>
      )}
      {(d.images.length > 0 || volumes.length > 0) && (
        <dl className="m-0 mt-4 grid grid-cols-1 gap-2 text-[14px]">
          {d.images.length > 0 && <Row name="Images" items={d.images.map((x) => `${bare(x.ref)} (${size(x.img.mb)})`)} />}
          {volumes.length > 0 && <Row name="Volumes" items={volumes} />}
        </dl>
      )}
    </section>
  );
}
const Row = ({ name, items }: { name: string; items: string[] }) => (
  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
    <dt className="font-semibold">{name} :</dt>
    <dd className="m-0 min-w-0 [overflow-wrap:anywhere]" style={soft}>{items.join(", ")}</dd>
  </div>
);

/** Une boîte, dessinée comme un conteneur du port : ses portes à gauche, son programme dedans. */
function Crate({ b }: { b: Box }) {
  const on = b.status === "running", st = STATE[b.status];
  return (
    <li className="min-w-0 rounded-[10px] border-2 p-3" style={{ borderColor: on ? "var(--part-docker)" : "var(--line-strong)", borderStyle: on ? "solid" : "dashed", background: on ? "var(--part-docker-soft)" : "transparent" }} title={statusOf(b)}>
      <p className="m-0 truncate font-mono text-[14.5px] font-bold [font-variant-ligatures:none]">{b.name}</p>
      <p className="m-0 truncate text-[13px]" style={soft}>image {bare(b.ref)}</p>
      <p className="m-0 mt-1.5 flex items-center gap-1.5 text-[13.5px]"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: st.color }} />{st.word}</p>
      {b.ports.map((p) => <p key={p.out} className="m-0 mt-1 text-[13.5px]">porte <b>{p.out}</b> dehors, <b>{p.in}</b> dedans</p>)}
      {b.mounts.map((m) => <p key={m.to} className="m-0 mt-1 text-[13px] [overflow-wrap:anywhere]" style={soft}>{m.from[0] === "/" ? "dossier" : "volume"} {m.from.replace("/home/kya", "~")} branché sur {m.to}</p>)}
    </li>
  );
}

function Cluster({ kube }: { kube: NonNullable<Docker["kube"]> }) {
  return (
    <div className="mb-5">
      <h3 className="m-0 text-[15px]">La grappe Kubernetes</h3>
      {kube.deps.map((d) => {
        const pods = kube.pods.filter((p) => p.of === d.name), up = pods.filter((p) => p.status === "Running").length;
        return (
          <div key={d.name} className="mt-2">
            <p className="m-0 text-[14px]" style={soft}>{d.name} : {d.replicas} {d.replicas > 1 ? "copies demandées" : "copie demandée"}, {up} en marche</p>
            <ul className="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
              {pods.map((p) => (
                <li key={p.name} className="rounded-[9px] border-2 px-2.5 py-1.5 text-[13px]" style={p.status === "Running" ? { borderColor: "var(--part-docker)", background: "var(--part-docker-soft)" } : { borderColor: "var(--error)", background: "var(--error-soft)", color: "var(--error-ink)" }}>
                  <span className="font-mono">{p.name.split("-").at(-1)}</span> version {p.ref.split(":").at(-1)}{p.status !== "Running" && ", en panne"}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {!kube.deps.length && <p className="m-0 mt-2 text-[14px]" style={soft}>Vide pour l’instant.</p>}
    </div>
  );
}
