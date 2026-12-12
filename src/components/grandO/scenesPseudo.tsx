"use client";

import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import type { Scene, StoryApi } from "../kyaStory/types";
import { Panel, WithChallenges } from "../kyaStory/widgets";
import { BigOCurves, CLASS_COLOR, SizeSlider } from "./charts";
import { GaussPairs, Halving, HandshakeGrid, Race, StepCounter } from "./demos";
import { BUS, CHEF, COMPTEUR, GAUSS, MOITIES, POIGNEES } from "@/lib/grandO/pseudo";
import type { Classe } from "@/lib/complexityLab";
import { sfx } from "@/lib/sfx";

/*
 * « Le voyage du grand O » en pseudocode (/complexite) : 8 scènes, chacune avec une animation qui
 * montre l'idée, une formule expliquée et un défi de code. Design :
 * docs/superpowers/specs/2026-12-13-voyage-grand-o-design.md.
 */

const COLOR = "var(--part-algo)";
const CHIP = "Le grand O · pseudocode";

/** Une formule, en grand, avec sa lecture en français. */
export function Formula({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="rounded-xl px-4 py-3 text-center" style={{ background: "color-mix(in srgb, var(--accent) 9%, var(--paper))", border: "1.5px dashed var(--accent)" }}>
      <div className="font-display text-[20px] font-bold" style={{ color: "var(--accent)" }}>{children}</div>
      {note && <div className="mt-1 text-[13px]" style={{ color: "var(--ink-soft)" }}>{note}</div>}
    </div>
  );
}

const Stack = ({ children }: { children: ReactNode }) => <div className="space-y-3">{children}</div>;
const Tip = ({ children }: { children: ReactNode }) => (
  <p className="m-0 rounded-lg px-3 py-2 text-[13.5px] leading-snug" style={{ background: "var(--bg)" }}>{children}</p>
);

// ---- Le quiz des règles du grand O ----------------------------------------------------------------

const QUIZ: { code: string; answer: Classe; why: string }[] = [
  { code: "x = n * 2\nAFFICHER(x)", answer: "O(1)", why: "Deux instructions, quel que soit n : constant." },
  { code: "POUR i DE 1 A n\n    AFFICHER(i)\nFINPOUR", answer: "O(n)", why: "Une boucle de n tours : n étapes (plus des constantes qu’on oublie)." },
  { code: "POUR i DE 1 A n\n    POUR j DE 1 A n\n        AFFICHER(i * j)\n    FINPOUR\nFINPOUR", answer: "O(n²)", why: "Boucles imbriquées : n × n." },
  { code: "POUR i DE 1 A n\n    AFFICHER(i)\nFINPOUR\nPOUR j DE 1 A n\n    AFFICHER(j)\nFINPOUR", answer: "O(n)", why: "Deux boucles l’une APRÈS l’autre : n + n = 2n, et on oublie le 2." },
];

function RulesQuiz({ api }: { api: StoryApi }) {
  const [picked, setPicked] = useState<(Classe | null)[]>(QUIZ.map(() => null));
  const choices: Classe[] = ["O(1)", "O(n)", "O(n²)"];
  return (
    <div className="space-y-3">
      {QUIZ.map((q, i) => {
        const p = picked[i];
        const ok = p === q.answer;
        return (
          <div key={i} className="rounded-xl border px-3 py-2.5" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
            <pre className="m-0 mb-2 overflow-x-auto rounded-lg p-2 text-[12.5px]" style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}>{q.code}</pre>
            <div className="flex flex-wrap items-center gap-1.5">
              {choices.map((c) => (
                <motion.button
                  key={c}
                  whileTap={{ scale: 0.92 }}
                  className="rounded-full border px-3 py-1 text-[13px] font-semibold"
                  style={{ borderColor: CLASS_COLOR[c], background: p === c ? CLASS_COLOR[c] : "var(--paper)", color: p === c ? "#fff" : CLASS_COLOR[c] }}
                  onClick={() => {
                    setPicked((all) => all.map((v, k) => (k === i ? c : v)));
                    if (c === q.answer) {
                      sfx.success();
                      api.say([{ text: `Oui ! ${q.why}`, mood: "clap" }]);
                    } else {
                      sfx.oops();
                      api.say([{ text: `Pas tout à fait… Compte les tours de boucle : ${q.why}`, mood: "think" }]);
                    }
                  }}
                >
                  {c}
                </motion.button>
              ))}
              {p && <span className="text-[13px]">{ok ? "✅" : "❌"}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---- Les scènes ------------------------------------------------------------------------------------

const MarketScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[]}
    main={{
      id: "marche",
      label: "🛒 Le marché",
      node: (
        <Panel>
          <Stack>
            <Race
              title="Retrouver le cahier d’un client parmi 1 000 000"
              lanes={[
                { label: "Maman Albertine : page après page", emoji: "📒", etapes: 1_000_000, color: CLASS_COLOR["O(n)"] },
                { label: "Papa Mabiala : cahiers rangés, il coupe en deux", emoji: "📚", etapes: 20, color: CLASS_COLOR["O(log n)"] },
              ]}
            />
            <Tip>
              Même ordinateur, même client… et <b>50 000 fois</b> moins d’étapes. La différence ne vient pas de la machine : elle vient
              de <b>l’algorithme</b>.
            </Tip>
          </Stack>
        </Panel>
      ),
    }}
  />
);

const StepsScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[COMPTEUR]}
    main={{
      id: "etapes",
      label: "🔢 Compter",
      node: (
        <Panel>
          <Stack>
            <StepCounter lang="pseudo" code={"total = 0\nPOUR i DE 1 A 4\n    total = total + i\nFINPOUR\nAFFICHER(total)"} />
            <Formula note="1 étape pour total = 0, puis 2 étapes par tour (le POUR et l’addition), puis 1 pour AFFICHER.">T(n) ≈ 2n + 2</Formula>
            <Tip>On ne mesure pas en secondes (ça dépend de l’ordinateur) mais en <b>étapes</b> : le travail que fait l’algorithme quand les données grandissent.</Tip>
          </Stack>
        </Panel>
      ),
    }}
  />
);

const RulesScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[]}
    main={{
      id: "regles",
      label: "📏 Les règles",
      node: (
        <Panel>
          <Stack>
            <Formula note="On garde le terme qui grandit le plus vite, et on oublie les nombres devant.">3n² + 5n + 12 → O(n²)</Formula>
            <BigOCurves only={["O(n)", "O(n²)"]} />
            <Tip>
              <b>Les 3 règles :</b> ① les constantes s’oublient (2n → n) ; ② des boucles <b>l’une après l’autre</b> s’additionnent (n + n = O(n)) ;
              ③ des boucles <b>l’une dans l’autre</b> se multiplient (n × n = O(n²)).
            </Tip>
            <b className="block text-[14px]">À toi : quelle est la complexité de chaque code ?</b>
            <RulesQuiz api={api} />
          </Stack>
        </Panel>
      ),
    }}
  />
);

const GaussScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[GAUSS]}
    main={{
      id: "gauss",
      label: "🧮 La ruse",
      node: (
        <Panel>
          <Stack>
            <GaussPairs n={10} />
            <Formula note="Quel que soit n : une multiplication, une addition, une division. Toujours pareil.">1 + 2 + … + n = n × (n + 1) / 2 → O(1)</Formula>
            <Race
              title="Additionner de 1 à 1 000 000"
              lanes={[
                { label: "Avec une boucle", emoji: "🔁", etapes: 1_000_000, color: CLASS_COLOR["O(n)"] },
                { label: "Avec la formule de Gauss", emoji: "⚡", etapes: 3, color: CLASS_COLOR["O(1)"] },
              ]}
            />
          </Stack>
        </Panel>
      ),
    }}
  />
);

const BusScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[BUS]}
    main={{
      id: "bus",
      label: "🚌 Le bus",
      node: (
        <Panel>
          <Stack>
            <BigOCurves only={["O(1)", "O(n)"]} highlight="O(n)" />
            <Formula note="Deux fois plus d’arrêts → deux fois plus de temps. Une droite.">T(n) = a × n + b → O(n)</Formula>
            <Tip>Exemples de la vie réelle en O(n) : lire une liste de courses, compter les billets d’une liasse, vérifier chaque élève d’une classe.</Tip>
          </Stack>
        </Panel>
      ),
    }}
  />
);

const HandshakeScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[POIGNEES]}
    main={{
      id: "fete",
      label: "🎉 La fête",
      node: (
        <Panel>
          <Stack>
            <HandshakeGrid start={6} />
            <Formula note="n × (n − 1) / 2 = n²/2 − n/2 : le terme qui domine, c’est n².">n × (n − 1) / 2 → O(n²)</Formula>
            <BigOCurves only={["O(n)", "O(n²)"]} highlight="O(n²)" />
          </Stack>
        </Panel>
      ),
    }}
  />
);

const LogScene = ({ api }: { api: StoryApi }) => (
  <WithChallenges
    api={api}
    color={COLOR}
    challenges={[MOITIES]}
    main={{
      id: "devine",
      label: "🎯 Devine",
      node: (
        <Panel>
          <Stack>
            <Halving n={100} />
            <Formula note="Après k coupures il reste n / 2ᵏ possibilités. On s’arrête quand il en reste 1 : 2ᵏ = n, donc k = log₂(n).">
              2ᵏ = n ⟺ k = log₂(n) → O(log n)
            </Formula>
            <Tip>log₂(1 000) ≈ 10 · log₂(1 000 000) ≈ 20 · log₂(1 000 000 000) ≈ 30. Multiplier les données par 1 000 n’ajoute que 10 étapes !</Tip>
          </Stack>
        </Panel>
      ),
    }}
  />
);

function FinaleScene({ api }: { api: StoryApi }) {
  const goTo = useAppStore((s) => s.goTo);
  return (
    <WithChallenges
      api={api}
      color={COLOR}
      challenges={[CHEF]}
      main={{
        id: "tableau",
        label: "📊 Le grand tableau",
        node: (
          <Panel>
            <Stack>
              <BigOCurves />
              <SizeSlider start={1000} />
              <Tip>
                <b>O(n log n)</b> : les meilleurs tris (couper en deux, puis fusionner). <b>O(2ⁿ)</b> : essayer tous les codes d’un cadenas de n
                chiffres binaires ; à n = 64, plus que l’âge de l’Univers. C’est pour ça que les mots de passe longs protègent !
              </Tip>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button className="btn-primary" onClick={() => goTo("a-complexite")}>📝 Faire les exercices du chapitre</button>
                <button className="btn-ghost" onClick={() => api.restart()}>↺ Revoir le voyage</button>
              </div>
            </Stack>
          </Panel>
        ),
      }}
    />
  );
}

const scene = (s: Omit<Scene, "chip" | "color" | "backdrop">): Scene => ({ chip: CHIP, color: COLOR, backdrop: "grandO", ...s });

export const PSEUDO_SCENES: Scene[] = [
  scene({
    id: "marche",
    intro: ({ name }) => [
      { text: `${name ? `${name}, bienvenue` : "Bienvenue"} au marché de Poto-Poto ! Aujourd’hui, je t’emmène découvrir LE secret des grands programmeurs. ⏱️`, mood: "wave" },
      { text: "Deux vendeurs cherchent le cahier d’un client parmi un million. Même tâche… mais pas du tout la même méthode.", mood: "curious" },
      { text: "Lance la course, et regarde bien la différence.", mood: "idea" },
    ],
    Widget: MarketScene,
  }),
  scene({
    id: "etapes",
    intro: () => [
      { text: "Pour comparer deux algorithmes, on ne chronomètre pas : on COMPTE leurs étapes.", mood: "think" },
      { text: "Une étape, c’est une instruction exécutée : une affectation, un test, un tour de boucle…", mood: "idea" },
      { text: "Lance mon petit programme pas à pas, et regarde le compteur grimper.", mood: "happy" },
    ],
    Widget: StepsScene,
  }),
  scene({
    id: "regles",
    intro: () => [
      { text: "Compter TOUTES les étapes, c’est long. Alors les informaticiens ont inventé le grand O.", mood: "idea" },
      { text: "Le grand O ne garde que l’essentiel : comment le travail GRANDIT quand n devient énorme.", mood: "think" },
      { text: "Trois règles suffisent. Lis-les, puis teste-toi avec le petit quiz !", mood: "wink" },
    ],
    Widget: RulesScene,
  }),
  scene({
    id: "gauss",
    intro: () => [
      { text: "Il y a longtemps, un maître a demandé à sa classe d’additionner les nombres de 1 à 100.", mood: "curious" },
      { text: "Le petit Gauss a répondu 5050 en quelques secondes. Sa ruse ? Additionner les nombres PAR PAIRES.", mood: "idea" },
      { text: "1 + 100, 2 + 99, 3 + 98… toujours 101 ! Regarde avec 10 nombres.", mood: "happy" },
    ],
    Widget: GaussScene,
  }),
  scene({
    id: "bus",
    intro: () => [
      { text: "Le bus de Mpila s’arrête à chaque arrêt, un par un. Deux fois plus d’arrêts, deux fois plus de temps.", mood: "happy" },
      { text: "C’est O(n), la complexité « linéaire » : une droite sur le graphique.", mood: "idea" },
      { text: "C’est souvent ce qu’on peut faire de mieux quand il faut regarder chaque donnée au moins une fois.", mood: "think" },
    ],
    Widget: BusScene,
  }),
  scene({
    id: "fete",
    intro: () => [
      { text: "Fête du 15 août ! Chaque invité serre la main de tous les autres. 🤝", mood: "celebrate" },
      { text: "Avec 10 invités : 45 poignées. Avec 100 : 4 950. Avec 1 000 : presque 500 000 !", mood: "curious" },
      { text: "Ajoute des invités et regarde la grille se remplir : c’est O(n²), la complexité « quadratique ».", mood: "idea" },
    ],
    Widget: HandshakeScene,
  }),
  scene({
    id: "devine",
    intro: () => [
      { text: "Je pense à un nombre entre 1 et 100. Tu as droit à « plus » ou « moins ». Combien d’essais ?", mood: "wink" },
      { text: "La bonne stratégie : toujours proposer LE MILIEU. Chaque essai élimine la moitié des possibilités.", mood: "idea" },
      { text: "C’est O(log n), la complexité « logarithmique » : presque aussi rapide que O(1) !", mood: "celebrate" },
    ],
    Widget: LogScene,
  }),
  scene({
    id: "tableau",
    intro: ({ name }) => [
      { text: "Voici toutes les courbes réunies. Fais glisser n, et regarde les temps exploser… ou pas.", mood: "idea" },
      { text: "À un million de données : O(log n) répond en 20 µs, O(n²) met 11,6 jours. Même ordinateur !", mood: "curious" },
      { text: `${name ? `${name}, dernier` : "Dernier"} défi : rendre rapide un algorithme lent. Après ça, tu penseras toujours « complexité » avant de coder. 🏆`, mood: "victory" },
    ],
    Widget: FinaleScene,
    confettiOnEnter: true,
  }),
];
