"use client";

import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { MascotMood } from "@/lib/types";

/**
 * L'entrée de Kya sur /login. Sur ordinateur, la carte de connexion arrive posée sur le côté de
 * Kya ; Kya entre par la gauche, la pousse des deux mains jusqu'à sa place, s'époussette les
 * mains, puis revient au milieu de son espace pour se présenter. Sur téléphone (pas de côté à
 * libérer), elle entre simplement en marchant. Mouvement réduit : rien, tout est déjà en place.
 * Toucher la carte pendant l'animation la termine aussitôt (on veut pouvoir se connecter vite).
 */

/** Une pose de Kya : décalage horizontal par rapport à sa place, et comment elle s'y rend. */
export type KyaPose = {
  x: number;
  walking: boolean;
  facing: -1 | 0 | 1;
  /** durée du déplacement vers `x` ; 0 = instantané, -1 = ressort (`spring`) */
  ms: number;
  mood: MascotMood;
  ease?: [number, number, number, number] | "linear";
  spring?: Spring;
  /** elle force : elle tremble, elle transpire */
  strain?: boolean;
  /** ce qu'elle lâche dans l'effort (« Hmmmf ! », « Hop ! ») */
  effort?: string;
};

export type Spring = { stiffness: number; damping: number };

export type CardPose = {
  x: number;
  ms: number;
  ease?: [number, number, number, number];
  spring?: Spring;
  /** inclinaison (degrés) : la carte bascule un peu sous le choc */
  tilt?: number;
  visible: boolean;
};

export type LoginIntro = {
  /** null : l'entrée est finie, Kya fait sa vie (bulle, promenade). */
  kya: KyaPose | null;
  card: CardPose;
  /** pendant l'entrée : Kya passe devant la carte, la bulle et le lien sont cachés */
  playing: boolean;
  skip: () => void;
};

/** Vitesse de marche à l'entrée (px/s), au retour, et quand elle se recolle à la carte. */
const ENTER_PX_S = 240;
const BACK_PX_S = 150;
const STEP_PX_S = 170;
/** Trois coups pour amener la carte à sa place. */
const PUSHES = 3;
/** Le coup lui-même : sec, puis ça glisse. */
const SHOVE_MS = 260;
const SHOVE: [number, number, number, number] = [0.2, 0.9, 0.3, 1];
/** La carte part, dépasse un peu et revient (le rebond)… */
const CARD_BOUNCE: Spring = { stiffness: 220, damping: 13 };
/** …et Kya rebondit en arrière contre elle. */
const KYA_BOUNCE: Spring = { stiffness: 320, damping: 13 };
const RECOIL_PX = 34;
const BRACE = ["Hmm…", "Hmmmf !", "Allez… !"];
const SHOUT = ["Hop !", "Hop !!", "HOP !"];

const DONE_CARD: CardPose = { x: 0, ms: -1, visible: true };

export function useLoginIntro({
  reduced,
  column,
  card,
  kyaSize,
}: {
  reduced: boolean;
  /** la colonne de Kya (à gauche sur ordinateur) */
  column: RefObject<HTMLElement | null>;
  card: RefObject<HTMLElement | null>;
  /** taille de la mascotte sur ordinateur */
  kyaSize: number;
}): LoginIntro {
  // Avant la mesure (premier rendu), la carte est invisible et Kya hors de l'écran : pas de saut.
  // (Même départ sur le serveur et dans le navigateur, mouvement réduit ou pas : sinon l'hydratation
  // échoue. Le mouvement réduit est appliqué juste après, avant le premier affichage.)
  const [kya, setKya] = useState<KyaPose | null>({ x: -4000, walking: false, facing: 0, ms: 0, mood: "happy" });
  const [cardPose, setCardPose] = useState<CardPose>({ x: 0, ms: 0, visible: false });
  const timers = useRef<number[]>([]);
  const playing = kya !== null;

  const clear = () => {
    timers.current.forEach(window.clearTimeout);
    timers.current = [];
  };
  /**
   * Joue les étapes l'une après l'autre : chaque attente part de la fin de l'étape d'avant. (Des
   * minuteries posées d'avance partaient toutes d'un coup quand le chargement de la 3D bloquait la
   * page quelques secondes : l'entrée était sautée.)
   */
  const chain = (steps: [number, () => void][]) => {
    const next = (i: number) => {
      if (i >= steps.length) return;
      timers.current.push(
        window.setTimeout(() => {
          steps[i][1]();
          next(i + 1);
        }, steps[i][0]),
      );
    };
    next(0);
  };
  /** Kya 3D dessinée (ou pas de 3D du tout) : inutile de marcher tant qu'on ne la voit pas. */
  const whenKyaShows = (home: HTMLElement | null, go: () => void) => {
    let tries = 0;
    const look = () => {
      if (home?.querySelector("canvas") || home?.querySelector("svg") || ++tries > 30) go();
      else timers.current.push(window.setTimeout(look, 100));
    };
    look();
  };

  const skip = useCallback(() => {
    clear();
    setCardPose(DONE_CARD);
    setKya(null);
  }, []);

  // Mesurer la page puis placer la carte et Kya avant le premier affichage : c'est exactement le
  // rôle d'un effet de mise en page (sinon la carte apparaîtrait à sa place, puis sauterait).
  /* eslint-disable react-hooks/set-state-in-effect */
  useLayoutEffect(() => {
    if (reduced) {
      skip();
      return;
    }
    const col = column.current?.getBoundingClientRect();
    const box = card.current?.getBoundingClientRect();
    if (!col || !box) {
      skip();
      return;
    }
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const size = wide ? kyaSize : 110;
    // Sur ordinateur, Kya est centrée dans sa colonne ; sur téléphone, elle est à gauche de sa bulle :
    // on part de sa vraie place à l'écran (mesurée), pas d'une hypothèse sur la mise en page.
    // (elle est déjà rendue hors de l'écran : on retire ce décalage pour retrouver sa place)
    const homeEl = column.current?.querySelector<HTMLElement>("[data-kya-home]");
    const home = homeEl?.getBoundingClientRect();
    const moved = homeEl ? new DOMMatrixReadOnly(getComputedStyle(homeEl).transform).m41 : 0;
    const center = home ? home.left - moved + home.width / 2 : col.left + col.width / 2;
    // complètement hors de l'écran, à gauche
    const offscreen = -(center + size / 2 + 24);

    if (!wide) {
      setCardPose(DONE_CARD);
      setKya({ x: offscreen, walking: false, facing: 0, ms: 0, mood: "happy" });
      const ms = (Math.abs(offscreen) / ENTER_PX_S) * 1000;
      whenKyaShows(homeEl ?? null, () =>
        chain([
          [200, () => setKya({ x: 0, walking: true, facing: 1, ms, mood: "happy", ease: "linear" })],
          [ms, () => setKya(null)],
        ]),
      );
      return clear;
    }

    // La carte commence posée sur le côté de Kya : son bord gauche sur celui de la colonne.
    const shift = box.left - col.left;
    // Le bout des mains de Kya, quand elle pousse de profil, à partir de son centre.
    const reach = size * 0.3;
    // Kya, les mains sur le bord gauche de la carte (au départ, puis à l'arrivée).
    const touch = col.left - reach - center;
    const enterMs = (Math.abs(touch - offscreen) / ENTER_PX_S) * 1000;

    setCardPose({ x: -shift, ms: 0, visible: true });
    setKya({ x: offscreen, walking: false, facing: 1, ms: 0, mood: "happy" });

    // Trois coups : à chaque fois elle prend appui (elle tremble, elle force), pousse d'un coup sec,
    // la carte glisse d'un tiers du chemin, dépasse un peu et revient, et Kya rebondit en arrière ;
    // puis elle se recolle à la carte pour le coup suivant.
    const third = shift / PUSHES;
    const steps: [number, () => void][] = [
      // le temps de voir la carte, là où elle n'a rien à faire… et Kya arrive
      [450, () => setKya({ x: touch, walking: true, facing: 1, ms: enterMs, mood: "happy", ease: "linear" })],
    ];
    let wait = enterMs;
    for (let i = 0; i < PUSHES; i++) {
      const at = touch + i * third; // ses mains sur le bord de la carte
      const hit = at + third * 0.55; // jusqu'où elle accompagne le coup
      const cardTo = -shift + (i + 1) * third;
      const last = i === PUSHES - 1;
      // elle prend appui et force (elle piétine sur place, elle tremble)
      steps.push([wait, () => setKya({ x: at, walking: true, facing: 1, ms: 0, mood: "push", strain: true, effort: BRACE[i] })]);
      // le coup : la carte part avec un rebond, et bascule un peu
      steps.push([
        i === 0 ? 950 : 750,
        () => {
          setCardPose({ x: last ? 0 : cardTo, ms: -1, spring: CARD_BOUNCE, tilt: last ? -1.6 : -1.1, visible: true });
          setKya({ x: hit, walking: true, facing: 1, ms: SHOVE_MS, ease: SHOVE, mood: "push", effort: SHOUT[i] });
        },
      ]);
      // Kya rebondit en arrière ; la carte se redresse
      steps.push([
        SHOVE_MS,
        () => {
          setCardPose({ x: last ? 0 : cardTo, ms: -1, spring: CARD_BOUNCE, tilt: 0, visible: true });
          setKya({ x: hit - RECOIL_PX, walking: true, facing: 1, ms: -1, spring: KYA_BOUNCE, mood: last ? "happy" : "curious", effort: SHOUT[i] });
        },
      ]);
      if (!last) {
        // elle se recolle à la carte
        const gap = at + third - (hit - RECOIL_PX);
        const ms = (gap / STEP_PX_S) * 1000;
        steps.push([560, () => setKya({ x: at + third, walking: true, facing: 1, ms, mood: "push", ease: "linear" })]);
        wait = ms;
      } else {
        wait = 600;
      }
    }
    const done = touch + shift - RECOIL_PX + third * 0.55 - third; // là où le dernier rebond la laisse
    const backMs = (Math.abs(done) / BACK_PX_S) * 1000;
    steps.push(
      // ouf : elle souffle…
      [wait, () => setKya({ x: done, walking: false, facing: 0, ms: 0, mood: "happy", effort: "Ouf !" })],
      // …et s'époussette les mains
      [800, () => setKya({ x: done, walking: false, facing: 0, ms: 0, mood: "clap" })],
      // puis revient au milieu de son espace…
      [850, () => setKya({ x: 0, walking: true, facing: -1, ms: backMs, mood: "happy", ease: "linear" })],
      // …et se présente (la bulle « Mbote ! Moi, c'est Kya » prend le relais)
      [backMs, () => setKya(null)],
    );
    whenKyaShows(homeEl ?? null, () => chain(steps));
    return clear;
    // une seule fois, au chargement de la page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  return { kya, card: cardPose, playing, skip };
}
