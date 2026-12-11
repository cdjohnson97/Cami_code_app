/**
 * Le « crayon » des croquis de Brazzaville (la tour Nabemba, les tours jumelles) : des traits à main
 * levée, qui tremblent un peu, avec un hasard à graine fixe (le dessin est identique à chaque rendu,
 * serveur comme navigateur), et le composant qui les affiche. Seulement des traits, sans fond :
 * `currentColor`, donc la couleur vient de la page.
 *
 * Avec `draw`, le dessin se trace tout seul à l'affichage (CSS `stroke-dashoffset`, sans JavaScript à
 * chaque image), dans l'ordre des `order` : les contours d'abord, les détails ensuite. Mouvement
 * réduit : affiché d'un coup. Pour le retracer, remonter le composant (nouvelle `key`).
 * Ensuite, la « main invisible » (`InvisibleHand`) repasse sans fin sur des traits pris au hasard.
 */

import { InvisibleHand } from "./InvisibleHand";

export type Stroke = { d: string; w: number; o: number; order: number };

/** Hasard à graine fixe (mulberry32). */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Pt = [number, number];

/** Un crayon : `line` et `arc` ajoutent des traits à `strokes`, `rand` est le hasard du dessin. */
export function pencil(seed: number) {
  const rand = rng(seed);
  const jitter = (k: number) => (rand() - 0.5) * 2 * k;
  const f = (n: number) => Math.round(n * 10) / 10;
  const strokes: Stroke[] = [];

  /** Un trait à main levée par une suite de points (légèrement bougé, parfois repassé). */
  function line(pts: Pt[], w: number, o: number, order: number, shake = 1.6, twice = false) {
    const pass = (k: number) => {
      const p = pts.map(([x, y]) => [x + jitter(shake * k), y + jitter(shake * k)] as const);
      let d = `M${f(p[0][0])} ${f(p[0][1])}`;
      if (p.length === 2) {
        // a straight stroke still bends a little, like a hand-drawn one
        const mx = (p[0][0] + p[1][0]) / 2 + jitter(shake * 1.5);
        const my = (p[0][1] + p[1][1]) / 2 + jitter(shake * 1.5);
        d += ` Q${f(mx)} ${f(my)} ${f(p[1][0])} ${f(p[1][1])}`;
      } else {
        for (let i = 1; i < p.length; i++) d += ` L${f(p[i][0])} ${f(p[i][1])}`;
      }
      strokes.push({ d, w, o, order });
    };
    pass(1);
    if (twice) pass(1.4);
  }

  /** Arc d'ellipse (angles en radians, 0 = à droite, π/2 = devant/en bas). */
  function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, o: number, order: number, twice = false) {
    const n = Math.max(6, Math.round((Math.abs(a1 - a0) * (rx + ry)) / 18));
    const pts: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
    }
    line(pts, w, o, order, 1.2, twice);
  }

  return { rand, jitter, line, arc, strokes };
}

export function PencilSketch({
  strokes,
  orders,
  viewBox,
  className,
  style,
  draw = true,
  seconds = 1.8,
}: {
  strokes: Stroke[];
  /** combien de valeurs d'`order` (pour étaler le tracé) */
  orders: number;
  viewBox: string;
  className?: string;
  style?: React.CSSProperties;
  draw?: boolean;
  /** à peu près le temps entre le premier et le dernier groupe de traits */
  seconds?: number;
}) {
  return (
    <svg
      viewBox={viewBox}
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {draw && (
        <style>{`
          .nb-s { stroke-dasharray: 1; stroke-dashoffset: 1; animation: nb-draw 1.5s cubic-bezier(.45,.05,.3,1) forwards; }
          @keyframes nb-draw { to { stroke-dashoffset: 0; } }
          @media (prefers-reduced-motion: reduce) { .nb-s { animation: none; stroke-dashoffset: 0; } }
        `}</style>
      )}
      {draw && <InvisibleHand startAfter={seconds + 1.9} />}
      {strokes.map((s, i) => (
        <path
          key={i}
          d={s.d}
          strokeWidth={s.w * 1.6}
          strokeOpacity={s.o}
          pathLength={draw ? 1 : undefined}
          className={draw ? "nb-s" : undefined}
          style={draw ? { animationDelay: `${(s.order / orders) * seconds + (i % 9) * 0.04}s` } : undefined}
        />
      ))}
    </svg>
  );
}
