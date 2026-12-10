"use client";

import { useEffect, useRef } from "react";

/**
 * Background of the sign-in page: an artificial neural network — layers of neurons, every one
 * linked to the next layer — that « thinks »: signals leave the input layer, run along the links,
 * light up the neurons they reach, and those fire in turn, layer after layer. The neurons drift
 * a little, like breathing.
 *
 * One <canvas>, ~30 fps, paused when the tab is hidden; colours from the page's --accent (so it
 * follows the theme). Reduced motion: a still drawing. Same rules as the story's Neurons.tsx (an
 * SVG with many animated paths froze the page: don't go there).
 */

const LAYERS = [4, 6, 7, 6, 3];
const FPS = 30;

type Node = { x: number; y: number; phase: number; glow: number };
type Pulse = { layer: number; from: number; to: number; t: number; speed: number };

/** Deterministic pseudo-random in [0, 1). */
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function readColors() {
  const css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue("--accent").trim() || "#014F86";
  const dark = document.documentElement.getAttribute("data-theme") === "dark" || (!document.documentElement.hasAttribute("data-theme") && matchMedia("(prefers-color-scheme: dark)").matches);
  return { accent, dark };
}

export function NeuralNet({ reduced }: { reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let w = 0;
    let h = 0;
    // neurons and signals are smaller on a phone
    let r = 1;
    let colors = readColors();
    let nodes: Node[][] = [];
    const pulses: Pulse[] = [];

    function layout() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas!.clientWidth;
      h = canvas!.clientHeight;
      canvas!.width = Math.round(w * dpr);
      canvas!.height = Math.round(h * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      r = Math.max(0.5, Math.min(1, Math.min(w, h) / 760));
      // on a narrow screen the network stands upright (layers top to bottom)
      const upright = w < h;
      nodes = LAYERS.map((count, li) =>
        Array.from({ length: count }, (_, ni) => {
          const along = 0.08 + (li / (LAYERS.length - 1)) * 0.84;
          const across = (ni + 1) / (count + 1);
          const jitter = (rnd(li * 10 + ni, 3) - 0.5) * 0.05;
          return {
            x: (upright ? across + jitter : along) * w,
            y: (upright ? along : across + jitter) * h,
            phase: rnd(li * 10 + ni, 7) * Math.PI * 2,
            glow: 0,
          };
        }),
      );
    }

    function fire(layer: number, from: number) {
      if (layer >= LAYERS.length - 1) return;
      // a neuron sends its signal to two or three neurons of the next layer
      const next = LAYERS[layer + 1];
      const n = 2 + ((Math.random() * 2) | 0);
      for (let k = 0; k < n; k++) pulses.push({ layer, from, to: (Math.random() * next) | 0, t: 0, speed: 0.012 + Math.random() * 0.012 });
    }

    const pos = (n: Node, time: number) => ({ x: n.x + Math.sin(time * 0.0006 + n.phase) * 6, y: n.y + Math.cos(time * 0.0005 + n.phase) * 6 });

    function draw(time: number) {
      const { accent, dark } = colors;
      ctx!.clearRect(0, 0, w, h);
      ctx!.lineWidth = 1;
      // links
      ctx!.strokeStyle = accent;
      ctx!.globalAlpha = dark ? 0.14 : 0.1;
      ctx!.beginPath();
      for (let li = 0; li < nodes.length - 1; li++)
        for (const a of nodes[li])
          for (const b of nodes[li + 1]) {
            const p = pos(a, time);
            const q = pos(b, time);
            ctx!.moveTo(p.x, p.y);
            ctx!.lineTo(q.x, q.y);
          }
      ctx!.stroke();
      // signals
      ctx!.fillStyle = accent;
      for (const s of pulses) {
        const p = pos(nodes[s.layer][s.from], time);
        const q = pos(nodes[s.layer + 1][s.to], time);
        const x = p.x + (q.x - p.x) * s.t;
        const y = p.y + (q.y - p.y) * s.t;
        ctx!.globalAlpha = dark ? 0.9 : 0.7;
        ctx!.beginPath();
        ctx!.arc(x, y, 2.6 * r, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.globalAlpha = 0.18;
        ctx!.beginPath();
        ctx!.arc(x, y, 7 * r, 0, Math.PI * 2);
        ctx!.fill();
      }
      // neurons
      for (const layer of nodes)
        for (const n of layer) {
          const p = pos(n, time);
          ctx!.globalAlpha = (dark ? 0.35 : 0.22) + n.glow * 0.6;
          ctx!.beginPath();
          ctx!.arc(p.x, p.y, (7 + n.glow * 3) * r, 0, Math.PI * 2);
          ctx!.fill();
          if (n.glow > 0.05) {
            ctx!.globalAlpha = n.glow * 0.25;
            ctx!.beginPath();
            ctx!.arc(p.x, p.y, (18 + n.glow * 8) * r, 0, Math.PI * 2);
            ctx!.fill();
          }
        }
      ctx!.globalAlpha = 1;
    }

    function step() {
      for (let i = pulses.length - 1; i >= 0; i--) {
        const s = pulses[i];
        s.t += s.speed;
        if (s.t >= 1) {
          pulses.splice(i, 1);
          const target = nodes[s.layer + 1][s.to];
          target.glow = 1;
          if (pulses.length < 60) fire(s.layer + 1, s.to);
        }
      }
      for (const layer of nodes) for (const n of layer) n.glow *= 0.93;
      // a new thought now and then, from the input layer
      if (pulses.length < 8 && Math.random() < 0.06) fire(0, (Math.random() * LAYERS[0]) | 0);
    }

    layout();
    const ro = new ResizeObserver(() => {
      layout();
      if (reduced) draw(0);
    });
    ro.observe(canvas);
    const mo = new MutationObserver(() => {
      colors = readColors();
      if (reduced) draw(0);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => {
      colors = readColors();
      if (reduced) draw(0);
    };
    mq.addEventListener("change", onScheme);

    let raf = 0;
    let last = 0;
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || time - last < 1000 / FPS) return;
      last = time;
      step();
      draw(time);
    };
    if (reduced) draw(0);
    else {
      fire(0, 1);
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      mq.removeEventListener("change", onScheme);
    };
  }, [reduced]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" />;
}
