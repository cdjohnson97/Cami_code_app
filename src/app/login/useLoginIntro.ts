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
  /** durée du déplacement vers `x` ; 0 = instantané, -1 = ressort */
  ms: number;
  mood: MascotMood;
  ease?: [number, number, number, number] | "linear";
};

export type CardPose = { x: number; ms: number; ease?: [number, number, number, number]; visible: boolean };

export type LoginIntro = {
  /** null : l'entrée est finie, Kya fait sa vie (bulle, promenade). */
  kya: KyaPose | null;
  card: CardPose;
  /** pendant l'entrée : Kya passe devant la carte, la bulle et le lien sont cachés */
  playing: boolean;
  skip: () => void;
};

/** Vitesse de marche à l'entrée (px/s) et durée de la poussée. */
const ENTER_PX_S = 240;
const BACK_PX_S = 150;
const PUSH_MS = 2300;
/** Pousser lourd : démarrage lent, puis ça glisse, puis ça s'arrête en douceur. */
const HEAVY: [number, number, number, number] = [0.55, 0, 0.3, 1];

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
  const [kya, setKya] = useState<KyaPose | null>(reduced ? null : { x: -4000, walking: false, facing: 0, ms: 0, mood: "happy" });
  const [cardPose, setCardPose] = useState<CardPose>(reduced ? DONE_CARD : { x: 0, ms: 0, visible: false });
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
    if (reduced) return; // (état initial : tout est déjà en place)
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
    const pushed = touch + shift;
    const enterMs = (Math.abs(touch - offscreen) / ENTER_PX_S) * 1000;
    const backMs = (Math.abs(pushed) / BACK_PX_S) * 1000;

    setCardPose({ x: -shift, ms: 0, visible: true });
    setKya({ x: offscreen, walking: false, facing: 1, ms: 0, mood: "happy" });

    whenKyaShows(homeEl ?? null, () =>
      chain([
        // le temps de voir la carte, là où elle n'a rien à faire… et Kya arrive
        [450, () => setKya({ x: touch, walking: true, facing: 1, ms: enterMs, mood: "happy", ease: "linear" })],
        // elle pose les mains et prend appui (elle piétine sur place un instant)
        [enterMs, () => setKya({ x: touch, walking: true, facing: 1, ms: 0, mood: "push" })],
        // elle pousse : la carte et elle avancent ensemble, avec la même courbe (les mains restent dessus)
        [
          420,
          () => {
            setCardPose({ x: 0, ms: PUSH_MS, ease: HEAVY, visible: true });
            setKya({ x: pushed, walking: true, facing: 1, ms: PUSH_MS, mood: "push", ease: HEAVY });
          },
        ],
        // ouf : elle s'époussette les mains
        [PUSH_MS, () => setKya({ x: pushed, walking: false, facing: 0, ms: 0, mood: "clap" })],
        // puis revient au milieu de son espace…
        [900, () => setKya({ x: 0, walking: true, facing: -1, ms: backMs, mood: "happy", ease: "linear" })],
        // …et se présente (la bulle « Mbote ! Moi, c'est Kya » prend le relais)
        [backMs, () => setKya(null)],
      ]),
    );
    return clear;
    // une seule fois, au chargement de la page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  return { kya, card: cardPose, playing, skip };
}
