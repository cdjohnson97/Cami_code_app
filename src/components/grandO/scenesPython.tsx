"use client";

import type { ReactNode } from "react";
import { useAppStore } from "@/store/useAppStore";
import type { Scene, StoryApi } from "../kyaStory/types";
import { Panel, WithChallenges } from "../kyaStory/widgets";
import { BigOCurves, CLASS_COLOR, SizeSlider } from "./charts";
import { Halving, Race, StepCounter } from "./demos";
import { Formula } from "./scenesPseudo";
import { BINAIRE, BUDGET, DEJA_VU, MOBILE_MONEY } from "@/lib/grandO/python";

/*
 * « Le voyage du grand O » en Python (/complexite-python) : le coût caché des opérations Python, le
 * dictionnaire en O(1), la technique du « déjà vu », la recherche binaire et les bons réflexes.
 */

const COLOR = "var(--part-python)";
const CHIP = "Le grand O · Python";
const Stack = ({ children }: { children: ReactNode }) => <div className="space-y-3">{children}</div>;
const Tip = ({ children }: { children: ReactNode }) => (
  <p className="m-0 rounded-lg px-3 py-2 text-[13.5px] leading-snug" style={{ background: "var(--bg)" }}>{children}</p>
);

const COSTS: [string, string, string][] = [
  ["x in liste", "O(n)", "regarde chaque élément"],
  ["x in dico", "O(1)", "va droit au tiroir"],
  ["dico[cle]", "O(1)", "lecture directe"],
  ["liste[i]", "O(1)", "accès par position"],
  ["liste.append(x)", "O(1)", "ajout à la fin"],
  ["liste.insert(0, x)", "O(n)", "décale tout le monde"],
  ["sorted(liste)", "O(n log n)", "un bon tri"],
  ["for x in liste", "O(n)", "un tour par élément"],
];

function CostTable() {
  return (
    <div className="overflow-x-auto rounded-xl border" style={{ borderColor: "var(--line)", background: "var(--paper)" }}>
      <table className="w-full text-[13.5px]">
        <thead>
          <tr style={{ color: "var(--ink-soft)" }}>
            <th className="px-3 py-2 text-left font-semibold">Opération</th>
            <th className="px-3 py-2 text-left font-semibold">Coût</th>
            <th className="px-3 py-2 text-left font-semibold">Pourquoi</th>
          </tr>
        </thead>
        <tbody>
          {COSTS.map(([op, c, why]) => (
            <tr key={op} className="border-t" style={{ borderColor: "var(--line)" }}>
              <td className="px-3 py-1.5 font-mono">{op}</td>
              <td className="px-3 py-1.5 font-bold" style={{ color: CLASS_COLOR[c as keyof typeof CLASS_COLOR] }}>{c}</td>
              <td className="px-3 py-1.5">{why}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const InScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[MOBILE_MONEY]}
    main={{
      id: "in",
      label: "📇 Liste ou dictionnaire",
      node: (
        <Panel>
          <Stack>
            <Race
              title="« Destin » est-il dans un répertoire de 1 000 000 contacts ?"
              lanes={[
                { label: "nom in liste : on regarde un par un", emoji: "📜", etapes: 1_000_000, color: CLASS_COLOR["O(n)"] },
                { label: "nom in dico : on va au bon tiroir", emoji: "🗄️", etapes: 1, color: CLASS_COLOR["O(1)"] },
              ]}
            />
            <Formula note="Le dictionnaire calcule où ranger chaque clé (une « table de hachage ») : il n'a jamais besoin de chercher.">in sur une liste → O(n) · in sur un dictionnaire → O(1)</Formula>
            <CostTable />
          </Stack>
        </Panel>
      ),
    }}
  />
);

const DejaVuScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[DEJA_VU]}
    main={{
      id: "dejavu",
      label: "👀 Le carnet",
      node: (
        <Panel>
          <Stack>
            <StepCounter lang="python" code={'noms = ["Exaucé", "Grâce", "Junior", "Grâce"]\nvus = {}\nfor nom in noms:\n    if nom in vus:\n        print("Doublon :", nom)\n    vus[nom] = True'} />
            <Race
              title="Chercher un doublon parmi 10 000 noms"
              lanes={[
                { label: "Comparer chaque paire (deux boucles)", emoji: "🔁", etapes: 50_000_000, color: CLASS_COLOR["O(n²)"] },
                { label: "Un carnet des noms déjà vus", emoji: "📒", etapes: 10_000, color: CLASS_COLOR["O(n)"] },
              ]}
            />
            <Formula note="On échange un peu de mémoire (le carnet) contre énormément de temps.">n × (n − 1) / 2 comparaisons → n questions au carnet</Formula>
          </Stack>
        </Panel>
      ),
    }}
  />
);

const BudgetScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[BUDGET]}
    main={{
      id: "budget",
      label: "🛍️ Le marché",
      node: (
        <Panel>
          <Stack>
            <Formula note="Pour un prix p, le partenaire idéal coûte exactement budget − p. On ne cherche plus : on demande au carnet.">p + q = budget ⟺ q = budget − p</Formula>
            <BigOCurves only={["O(n)", "O(n²)"]} />
            <Tip>Même astuce que le « déjà vu » : chaque fois que tu écris deux boucles pour « trouver une paire », demande-toi si un dictionnaire ne ferait pas le travail en une seule.</Tip>
          </Stack>
        </Panel>
      ),
    }}
  />
);

const BinaryScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[BINAIRE]}
    main={{
      id: "binaire",
      label: "🔎 Couper en deux",
      node: (
        <Panel>
          <Stack>
            <Halving n={1000} />
            <Formula note="Chaque comparaison élimine la moitié de la liste. Mais attention : la liste doit être triée !">1 000 éléments → 10 coups · 1 000 000 → 20 coups : O(log n)</Formula>
          </Stack>
        </Panel>
      ),
    }}
  />
);

function ReflexScene({ api }: { api: StoryApi }) {
  const goTo = useAppStore((s) => s.goTo);
  return (
    <WithChallenges
      api={api}
      color={COLOR}
      challenges={[]}
      main={{
        id: "reflexes",
        label: "🧠 Les réflexes",
        node: (
          <Panel>
            <Stack>
              <SizeSlider only={["O(1)", "O(log n)", "O(n)", "O(n log n)", "O(n²)"]} start={10000} />
              <Tip>
                <b>Les 4 réflexes :</b> ① « est-ce que x est dedans ? » → un dictionnaire ; ② deux boucles imbriquées → cherche le « déjà vu » ;
                ③ liste triée → recherche binaire ; ④ ne trie pas dans une boucle : trie une fois avant.
              </Tip>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button className="btn-primary" onClick={() => goTo("p-complexite")}>📝 Faire les exercices du chapitre</button>
                <button className="btn-ghost" onClick={() => api.restart()}>↺ Revoir le voyage</button>
              </div>
            </Stack>
          </Panel>
        ),
      }}
    />
  );
}

const scene = (s: Omit<Scene, "chip" | "color" | "backdrop">): Scene => ({ chip: CHIP, color: COLOR, backdrop: "grandOPython", ...s });

export const PYTHON_SCENES: Scene[] = [
  scene({
    id: "in",
    intro: ({ name }) => [
      { text: `${name ? `${name}, te` : "Te"} revoilà ! En Python, certaines lignes ont l’air innocentes… mais cachent des boucles. 🐍`, mood: "wave" },
      { text: "Exemple : « nom in contacts ». Sur une liste, Python regarde chaque élément. Sur un dictionnaire, il va droit au but.", mood: "idea" },
      { text: "Lance la course, puis garde ce petit tableau des coûts sous les yeux.", mood: "happy" },
    ],
    Widget: InScene,
  }),
  scene({
    id: "dejavu",
    intro: () => [
      { text: "Grâce organise un mariage et veut savoir si un invité est inscrit deux fois.", mood: "curious" },
      { text: "Comparer chaque invité à tous les autres ? O(n²). Mieux : noter chaque nom dans un carnet, et regarder si on l’a « déjà vu ».", mood: "idea" },
      { text: "Lance mon petit programme pas à pas : un seul parcours suffit !", mood: "happy" },
    ],
    Widget: DejaVuScene,
  }),
  scene({
    id: "budget",
    intro: () => [
      { text: "Au marché, tu as exactement 3 500 FCFA et tu veux deux articles qui font pile ce prix.", mood: "curious" },
      { text: "Le réflexe débutant : essayer toutes les paires. Le réflexe de pro : pour chaque prix, chercher son partenaire dans un carnet.", mood: "idea" },
    ],
    Widget: BudgetScene,
  }),
  scene({
    id: "binaire",
    intro: () => [
      { text: "Le répertoire de la mairie de Brazzaville est trié par ordre alphabétique. Comment y trouver un nom très vite ?", mood: "think" },
      { text: "Comme « devine le nombre » : on ouvre au milieu, et on garde la bonne moitié. Encore et encore.", mood: "idea" },
    ],
    Widget: BinaryScene,
  }),
  scene({
    id: "reflexes",
    intro: ({ name }) => [
      { text: "Bravo ! Tu as maintenant les réflexes d’un vrai développeur Python. 🏆", mood: "celebrate" },
      { text: "Fais glisser n jusqu’à 1 000 000 et regarde : le bon choix de structure, c’est des jours gagnés.", mood: "idea" },
      { text: `${name ? `${name}, à` : "À"} toi de jouer dans les exercices du chapitre !`, mood: "victory" },
    ],
    Widget: ReflexScene,
    confettiOnEnter: true,
  }),
];
