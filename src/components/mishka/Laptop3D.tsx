"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { screenAt } from "@/lib/laptopScreen";

/**
 * Mishka's laptop, made of three.js shapes (no file). Its screen is a <canvas> texture where a real
 * Python program about Kya types itself (`lib/laptopScreen.ts`), redrawn 10 times a second while
 * `typing`. Sizes in metres, hinge at the origin, keyboard towards +z: Mishka3D attaches it to her
 * hand. Only loaded by Mishka3D (three.js stays out of shared components).
 */

const W = 0.32; // width
const D = 0.22; // depth
const T = 0.014; // thickness of each half
const OPEN = THREE.MathUtils.degToRad(105);
const TEX_W = 512;
const TEX_H = 320;

type Theme = { bg: string; gutter: string; text: string; keyword: string; string: string; comment: string; number: string; cursor: string };
const DARK: Theme = { bg: "#0E1726", gutter: "#4A5B73", text: "#DCE6F2", keyword: "#5AA8E0", string: "#E5B567", comment: "#6B7F99", number: "#C792EA", cursor: "#5AA8E0" };
const LIGHT: Theme = { bg: "#F6F9FC", gutter: "#9AA8BA", text: "#1B2735", keyword: "#014F86", string: "#9A5B00", comment: "#7A8797", number: "#6A3FB5", cursor: "#014F86" };
const KEYWORDS = new Set(["class", "def", "self", "print", "return", "for", "in", "if"]);

/** Draws one frame of the screen: a tiny editor with line numbers and colours. */
function drawScreen(ctx: CanvasRenderingContext2D, ms: number, theme: Theme) {
  const { lines, cursor } = screenAt(ms);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, TEX_W, TEX_H);
  // window bar
  ctx.fillStyle = theme === DARK ? "#16233A" : "#E3EAF2";
  ctx.fillRect(0, 0, TEX_W, 22);
  ["#FF5F57", "#FEBC2E", "#28C840"].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(14 + i * 14, 11, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = theme.gutter;
  ctx.font = "12px monospace";
  ctx.fillText("kya.py — KyaCode", 64, 15);

  const lh = 25;
  const x0 = 38;
  ctx.font = "18px monospace";
  ctx.textBaseline = "middle";
  const cw = ctx.measureText("m").width;
  lines.forEach((line, i) => {
    const y = 40 + i * lh;
    ctx.fillStyle = theme.gutter;
    ctx.fillText(String(i + 1).padStart(2), 6, y);
    // colour by token: comment, strings, keywords, the rest
    if (line.trimStart().startsWith("#")) {
      ctx.fillStyle = theme.comment;
      ctx.fillText(line, x0, y);
      return;
    }
    let x = x0;
    for (const tok of line.match(/"[^"]*"?|\w+|\s+|[^\w\s"]/g) ?? []) {
      ctx.fillStyle = tok.startsWith('"') ? theme.string : KEYWORDS.has(tok) ? theme.keyword : /^\d+$/.test(tok) ? theme.number : theme.text;
      ctx.fillText(tok, x, y);
      x += tok.length * cw;
    }
  });
  // blinking cursor
  if (Math.floor(ms / 500) % 2 === 0) {
    ctx.fillStyle = theme.cursor;
    ctx.fillRect(x0 + cursor.col * cw, 40 + cursor.line * lh - 9, 2, 18);
  }
}

/** Redraws the screen and hands it to the GPU (outside the component: three.js objects are mutable). */
function paint(canvas: HTMLCanvasElement, texture: THREE.CanvasTexture, ms: number, theme: Theme) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  drawScreen(ctx, ms, theme);
  texture.needsUpdate = true;
}

export function Laptop3D({ typing, dark }: { typing: boolean; dark: boolean }) {
  const theme = dark ? DARK : LIGHT;
  const { canvas, texture } = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = TEX_W;
    c.height = TEX_H;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { canvas: c, texture: tex };
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);

  const started = useRef<number | null>(null);
  const last = useRef(-1);
  useFrame(({ clock }) => {
    const now = clock.elapsedTime * 1000;
    if (started.current === null) started.current = now;
    const ms = typing ? now - started.current : 60_000; // not typing: the finished program stays
    const frame = Math.floor(ms / 100); // 10 frames a second
    if (frame === last.current) return;
    last.current = frame;
    paint(canvas, texture, ms, theme);
  });

  const shell = <meshStandardMaterial color={dark ? "#7E8894" : "#A9B2BC"} metalness={0.55} roughness={0.38} />;
  return (
    <group>
      {/* base, keyboard towards +z */}
      <RoundedBox args={[W, T, D]} radius={0.005} smoothness={3} position={[0, T / 2, D / 2]}>
        {shell}
      </RoundedBox>
      <mesh position={[0, T + 0.0005, D * 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W * 0.88, D * 0.42]} />
        <meshStandardMaterial color="#1E242C" roughness={0.9} />
      </mesh>
      <mesh position={[0, T + 0.0005, D * 0.8]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[W * 0.34, D * 0.22]} />
        <meshStandardMaterial color={dark ? "#6E7884" : "#98A2AD"} roughness={0.5} metalness={0.3} />
      </mesh>
      {/* lid, opened around the hinge */}
      <group position={[0, T, 0]} rotation={[-(OPEN - Math.PI / 2), 0, 0]}>
        <RoundedBox args={[W, D, T]} radius={0.005} smoothness={3} position={[0, D / 2, -T / 2]}>
          {shell}
        </RoundedBox>
        <mesh position={[0, D / 2, 0.0006]}>
          <planeGeometry args={[W * 0.92, D * 0.86]} />
          <meshBasicMaterial map={texture} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}
