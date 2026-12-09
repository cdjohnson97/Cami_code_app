"use client";

import { useEffect, useRef } from "react";

/**
 * Background of the « Intelligence artificielle » scene: biological neurons, drawn like the real
 * thing — a cell body (soma) with branching dendrites, an axon that winds to the next neuron and
 * ends on a synapse. Signals (action potentials) run down the axons in a cascade: a neuron fires,
 * the spike travels, lights the synapse, and the next neuron fires in turn; small signals creep
 * along the dendrites towards the cell bodies.
 *
 * One <canvas>: the still drawing is rendered once (per resize) into an offscreen canvas, and each
 * frame only copies it and draws the moving lights, at ~30 fps, paused when the tab is hidden.
 * (A first SVG/SMIL version animated ~120 paths with blur filters over the whole screen and froze
 * the page — don't go back to it.) Reduced motion: the still drawing only.
 */

type Pt = { x: number; y: number };

const W = 1600;
const H = 900;

/** Deterministic pseudo-random in [0, 1). */
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Cell bodies, spread around the edges of a 1600×900 scene (the middle holds the story).
const SOMAS: Pt[] = [
  { x: 150, y: 210 },
  { x: 470, y: 95 },
  { x: 830, y: 170 },
  { x: 1190, y: 90 },
  { x: 1470, y: 250 },
  { x: 1380, y: 640 },
  { x: 1000, y: 790 },
  { x: 560, y: 720 },
  { x: 200, y: 620 },
];

/** Axons: [from, to, step]. Axons of step k fire together; step k+1 when they land. */
const AXONS: [number, number, number][] = [
  [0, 1, 0],
  [0, 8, 0],
  [1, 2, 1],
  [8, 7, 1],
  [2, 3, 2],
  [7, 6, 2],
  [3, 4, 3],
  [6, 5, 3],
  [4, 5, 4],
];

const STEP = 1.15; // seconds for a spike to run down one axon
const PERIOD = 5 * STEP + 2.2; // the whole cascade, then a short rest

type Quad = { a: Pt; c: Pt; b: Pt; depth: number };
type Cubic = { a: Pt; c1: Pt; c2: Pt; b: Pt };

function dendrite(from: Pt, angle: number, len: number, depth: number, seed: number, out: Quad[]) {
  const bend = (rnd(seed, 1) - 0.5) * 0.9;
  const b = { x: from.x + Math.cos(angle) * len, y: from.y + Math.sin(angle) * len };
  const c = { x: from.x + Math.cos(angle + bend) * len * 0.55, y: from.y + Math.sin(angle + bend) * len * 0.55 };
  out.push({ a: from, c, b, depth });
  if (depth >= 2) return;
  const forks = depth === 0 ? 2 : 1 + Math.round(rnd(seed, 2));
  for (let k = 0; k < forks; k++) {
    const spread = (k - (forks - 1) / 2) * 0.75 + (rnd(seed, 3 + k) - 0.5) * 0.3;
    dendrite(b, angle + spread, len * (0.5 + rnd(seed, 6 + k) * 0.2), depth + 1, seed * 7 + k + 1, out);
  }
}

function axon(a: Pt, b: Pt, seed: number): Cubic {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const ux = dx / dist;
  const uy = dy / dist;
  const s = { x: a.x + ux * 22, y: a.y + uy * 22 };
  const e = { x: b.x - ux * 46, y: b.y - uy * 46 };
  const wob = (rnd(seed, 30) > 0.5 ? 1 : -1) * dist * 0.16;
  return {
    a: s,
    c1: { x: s.x + dx * 0.33 - uy * wob, y: s.y + dy * 0.33 + ux * wob },
    c2: { x: s.x + dx * 0.66 + uy * wob, y: s.y + dy * 0.66 - ux * wob },
    b: e,
  };
}

const cubicAt = (p: Cubic, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * u * p.a.x + 3 * u * u * t * p.c1.x + 3 * u * t * t * p.c2.x + t * t * t * p.b.x,
    y: u * u * u * p.a.y + 3 * u * u * t * p.c1.y + 3 * u * t * t * p.c2.y + t * t * t * p.b.y,
  };
};
const quadAt = (q: Quad, t: number): Pt => {
  const u = 1 - t;
  return { x: u * u * q.a.x + 2 * u * t * q.c.x + t * t * q.b.x, y: u * u * q.a.y + 2 * u * t * q.c.y + t * t * q.b.y };
};

// The whole drawing, computed once at import.
const DENDRITES = SOMAS.map((s, i) => {
  const out: Quad[] = [];
  const n = 5 + Math.floor(rnd(i, 40) * 3);
  for (let k = 0; k < n; k++) dendrite(s, (k / n) * Math.PI * 2 + rnd(i, 41 + k) * 0.6, 55 + rnd(i, 50 + k) * 45, 0, i * 31 + k, out);
  return out;
});
const AXON_PATHS = AXONS.map(([a, b], i) => axon(SOMAS[a], SOMAS[b], i));
/** When (seconds into the period) each soma fires. */
const FIRE_AT = SOMAS.map((_, i) => {
  if (i === 0) return 0;
  const incoming = AXONS.filter(([, to]) => to === i).map(([, , step]) => (step + 1) * STEP);
  return incoming.length ? Math.min(...incoming) : -1;
});

/** 0 → 1 → 0 bump around `at` (seconds), `width` wide, on a looping clock `t`. */
function bump(t: number, at: number, width: number) {
  let d = Math.abs(t - at);
  d = Math.min(d, PERIOD - d);
  return d >= width ? 0 : 1 - d / width;
}

export function Neurons({ reduced }: { reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const color = getComputedStyle(document.documentElement).getPropertyValue("--part-ia").trim() || "#2A8C9C";
    const still = document.createElement("canvas");
    let scale = 1;
    let ox = 0;
    let oy = 0;
    let dpr = 1;

    const toScreen = (p: Pt) => ({ x: ox + p.x * scale, y: oy + p.y * scale });

    function drawStill() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas!.width = still.width = Math.round(w * dpr);
      canvas!.height = still.height = Math.round(h * dpr);
      // like preserveAspectRatio="xMidYMid slice": cover the screen, centred
      scale = Math.max(w / W, h / H) * dpr;
      ox = (w * dpr - W * scale) / 2;
      oy = (h * dpr - H * scale) / 2;
      const g = still.getContext("2d")!;
      g.clearRect(0, 0, still.width, still.height);
      g.globalAlpha = 0.38;
      g.strokeStyle = color;
      g.lineCap = "round";
      for (const branches of DENDRITES)
        for (const q of branches) {
          const a = toScreen(q.a);
          const c = toScreen(q.c);
          const b = toScreen(q.b);
          g.lineWidth = [4.2, 2.4, 1.3][q.depth] * scale;
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.quadraticCurveTo(c.x, c.y, b.x, b.y);
          g.stroke();
        }
      g.lineWidth = 2.6 * scale;
      for (const p of AXON_PATHS) {
        const a = toScreen(p.a);
        const c1 = toScreen(p.c1);
        const c2 = toScreen(p.c2);
        const b = toScreen(p.b);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, b.x, b.y);
        g.stroke();
        g.fillStyle = color;
        g.beginPath();
        g.arc(b.x, b.y, 6 * scale, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 0.6;
      for (const s of SOMAS) {
        const c = toScreen(s);
        const grad = g.createRadialGradient(c.x - 4 * scale, c.y - 5 * scale, 2 * scale, c.x, c.y, 22 * scale);
        grad.addColorStop(0, "#FFFFFF");
        grad.addColorStop(0.45, color);
        grad.addColorStop(1, color);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(c.x, c.y, 21 * scale, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = color;
        g.beginPath();
        g.arc(c.x + 3 * scale, c.y - 2 * scale, 7 * scale, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }

    function glow(p: Pt, r: number, alpha: number) {
      const grad = ctx!.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(0.35, `rgba(255,226,150,${alpha * 0.85})`);
      grad.addColorStop(1, "rgba(255,181,71,0)");
      ctx!.fillStyle = grad;
      ctx!.beginPath();
      ctx!.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx!.fill();
    }

    function frame(time: number) {
      ctx!.clearRect(0, 0, canvas!.width, canvas!.height);
      ctx!.drawImage(still, 0, 0);
      if (reduced) return;
      const t = (time / 1000) % PERIOD;
      // signals creeping along the dendrites, towards the cell body
      DENDRITES.forEach((branches, i) => {
        for (let k = 0; k < branches.length; k += 4) {
          const q = branches[k];
          const u = 1 - ((time / 1000 / (1.8 + rnd(i * 13 + k, 60))) + rnd(i, k)) % 1;
          glow(toScreen(quadAt(q, u)), 7 * scale, 0.55);
        }
      });
      // cell bodies flash when they fire
      SOMAS.forEach((s, i) => {
        const at = FIRE_AT[i];
        if (at < 0) return;
        const f = bump(t, at + 0.1, 0.55);
        if (f > 0) glow(toScreen(s), 46 * scale, f * 0.9);
      });
      // spikes running down the axons, and the synapse they light up
      AXON_PATHS.forEach((p, i) => {
        const step = AXONS[i][2];
        const u = (t - step * STEP) / STEP;
        if (u >= 0 && u <= 1) {
          const pos = toScreen(cubicAt(p, u));
          glow(pos, 18 * scale, 1);
        }
        const syn = bump(t, (step + 1) * STEP, 0.35);
        if (syn > 0) glow(toScreen(p.b), 16 * scale, syn);
      });
    }

    let raf = 0;
    let last = 0;
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      if (time - last < 33) return; // ~30 fps is plenty for a background
      last = time;
      frame(time);
    };
    const onResize = () => {
      drawStill();
      frame(performance.now());
    };
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden && !reduced) raf = requestAnimationFrame(loop);
    };

    drawStill();
    frame(performance.now());
    if (!reduced) raf = requestAnimationFrame(loop);
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [reduced]);

  return <canvas ref={ref} className="absolute inset-0 w-full h-full" aria-hidden="true" />;
}
