"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { NabembaSketch } from "../NabembaSketch";
import { TwinTowersSketch } from "../TwinTowersSketch";

/*
 * Les croquis de Brazzaville (au crayon, fournis par l'utilisateur et redessinés en SVG) : la tour
 * Nabemba (en hauteur) et les tours jumelles (en largeur). `CitySketch` affiche l'un ou l'autre ;
 * `SketchCameo` en glisse un, au hasard, en fond d'une page (une fois sur deux) ou d'une scène de
 * l'histoire : il se trace à l'arrivée, très léger, derrière le contenu.
 */

export const SKETCHES = ["nabemba", "jumelles"] as const;
export type SketchId = (typeof SKETCHES)[number];

export const randomSketch = (): SketchId => SKETCHES[Math.floor(Math.random() * SKETCHES.length)];

export function CitySketch({ id, className, style, draw = true }: { id: SketchId; className?: string; style?: React.CSSProperties; draw?: boolean }) {
  return id === "nabemba" ? (
    <NabembaSketch className={className} style={style} draw={draw} />
  ) : (
    <TwinTowersSketch className={className} style={style} draw={draw} />
  );
}

/** Où et à quelle taille, selon le croquis (l'un est en hauteur, l'autre en largeur). */
const CAMEO_CLASS: Record<SketchId, string> = {
  nabemba: "absolute bottom-[-3vh] right-[2vw] h-[min(62vh,640px)] w-auto max-w-none",
  jumelles: "absolute bottom-[-2vh] right-[-4vw] h-auto w-[min(96vw,780px)] max-w-none",
};

/**
 * Un croquis tiré au hasard, en fond, en bas à droite (`chance` : la probabilité qu'il y en ait un).
 * Tiré au montage : le monter avec une `key` par page pour retirer à chaque page. `className` place
 * la couche (par défaut `fixed inset-0`), `color` donne l'encre.
 */
export function SketchCameo({
  chance = 0.5,
  opacity = 0.11,
  reduced,
  className = "fixed inset-0",
  color = "var(--ink)",
}: {
  chance?: number;
  opacity?: number;
  reduced: boolean;
  className?: string;
  color?: string;
}) {
  const [id] = useState<SketchId | null>(() => (Math.random() < chance ? randomSketch() : null));
  if (!id) return null;
  return (
    <motion.div
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden ${className}`}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, delay: 0.3 }}
    >
      <CitySketch
        id={id}
        draw={!reduced}
        className={CAMEO_CLASS[id]}
        style={{
          color,
          opacity,
          maskImage: "linear-gradient(to bottom, #000 78%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(to bottom, #000 78%, transparent 100%)",
        }}
      />
    </motion.div>
  );
}
