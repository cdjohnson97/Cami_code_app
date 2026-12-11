"use client";

import { useEffect, useRef } from "react";

/*
 * La « main invisible » des croquis au crayon : une fois le dessin tracé, un crayon qu'on ne voit pas
 * repasse sans fin sur quelques traits pris au hasard. Chaque trait s'efface à rebours puis se retrace,
 * un petit groupe de traits voisins à la fois, toutes les une à deux secondes. Le dessin ne disparaît
 * jamais.
 *
 * Posée dans le `<svg>` de `PencilSketch` (elle n'y dessine rien : un `<g>` vide, qui lui donne accès
 * au `<svg>`), seulement quand le dessin se trace (`draw`) : les traits ont alors `pathLength = 1` et
 * `stroke-dasharray: 1`. Web Animations API : rien n'est rendu par React à chaque passage.
 * En pause quand l'onglet est caché ; rien du tout en mouvement réduit.
 */
export function InvisibleHand({ startAfter }: { startAfter: number }) {
  const ref = useRef<SVGGElement>(null);

  useEffect(() => {
    const svg = ref.current?.ownerSVGElement;
    if (!svg || typeof svg.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const paths = Array.from(svg.querySelectorAll<SVGPathElement>("path.nb-s"));
    if (!paths.length) return;

    let timer = 0;
    const running = new Set<Animation>();
    const pass = () => {
      if (!document.hidden) {
        // a few neighbouring strokes (they are drawn one after the other, so they sit side by side)
        const first = Math.floor(Math.random() * paths.length);
        const count = 1 + Math.floor(Math.random() * 4);
        for (let k = 0; k < count && first + k < paths.length; k++) {
          const a = paths[first + k].animate(
            [
              { strokeDashoffset: 0, offset: 0 },
              { strokeDashoffset: 1, offset: 0.42 },
              { strokeDashoffset: 1, offset: 0.5 },
              { strokeDashoffset: 0, offset: 1 },
            ],
            { duration: 1500 + Math.random() * 700, delay: k * 140, easing: "cubic-bezier(.45,.05,.3,1)" },
          );
          running.add(a);
          a.onfinish = a.oncancel = () => running.delete(a);
        }
      }
      timer = window.setTimeout(pass, 900 + Math.random() * 1100);
    };
    timer = window.setTimeout(pass, startAfter * 1000);
    return () => {
      window.clearTimeout(timer);
      running.forEach((a) => a.cancel());
    };
  }, [startAfter]);

  return <g ref={ref} />;
}
