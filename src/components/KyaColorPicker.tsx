"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { HEX } from "@/lib/kyaLook";

/**
 * A colour picker of its own (no library, works offline): a saturation × brightness square, a hue
 * bar and a hex field. `onChange` fires while dragging (live preview on Kya); the parent decides
 * what keeps the colour. Keyboard: arrows move the knobs (Shift = bigger steps).
 */

type Hsv = { h: number; s: number; v: number };

function hexToHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return "#" + [f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function KyaColorPicker({ initial, onChange }: { initial: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(HEX.test(initial) ? initial : "#2A9D8F"));
  const [text, setText] = useState(() => hsvToHex(hsv));
  const square = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const hex = hsvToHex(hsv);

  function update(next: Hsv) {
    setHsv(next);
    const h = hsvToHex(next);
    setText(h);
    onChange(h);
  }

  // ---- dragging (mouse, finger, pen) ----
  function drag(el: HTMLDivElement | null, e: PointerEvent, apply: (x: number, y: number) => void) {
    if (!el) return;
    const r = el.getBoundingClientRect();
    apply(clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height));
  }
  const onSquare = (e: PointerEvent) => drag(square.current, e, (x, y) => update({ ...hsv, s: x, v: 1 - y }));
  const onBar = (e: PointerEvent) => drag(bar.current, e, (x) => update({ ...hsv, h: Math.min(359.9, x * 360) }));
  function grab(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
  }

  // ---- keyboard ----
  function squareKeys(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, Partial<Hsv>> = {
      ArrowLeft: { s: clamp01(hsv.s - step) },
      ArrowRight: { s: clamp01(hsv.s + step) },
      ArrowUp: { v: clamp01(hsv.v + step) },
      ArrowDown: { v: clamp01(hsv.v - step) },
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    update({ ...hsv, ...moves[e.key] });
  }
  function barKeys(e: KeyboardEvent) {
    const step = e.shiftKey ? 20 : 4;
    const d = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -step : e.key === "ArrowRight" || e.key === "ArrowUp" ? step : 0;
    if (!d) return;
    e.preventDefault();
    update({ ...hsv, h: (hsv.h + d + 360) % 360 });
  }

  const knob = "pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white";
  const knobShadow = "0 0 0 1px rgba(0,0,0,0.25), 0 2px 6px rgba(0,0,0,0.3)";

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={square}
        role="slider"
        tabIndex={0}
        aria-label="Saturation et luminosité"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.s * 100)}
        aria-valuetext={`saturation ${Math.round(hsv.s * 100)} %, luminosité ${Math.round(hsv.v * 100)} %`}
        onPointerDown={(e) => {
          grab(e);
          onSquare(e);
        }}
        onPointerMove={(e) => e.buttons && onSquare(e)}
        onKeyDown={squareKeys}
        className="relative h-40 w-full cursor-crosshair touch-none rounded-xl outline-offset-2"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
      >
        <span className={knob} style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex, boxShadow: knobShadow }} />
      </div>
      <div
        ref={bar}
        role="slider"
        tabIndex={0}
        aria-label="Teinte"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(hsv.h)}
        onPointerDown={(e) => {
          grab(e);
          onBar(e);
        }}
        onPointerMove={(e) => e.buttons && onBar(e)}
        onKeyDown={barKeys}
        className="relative h-4 w-full cursor-pointer touch-none rounded-full outline-offset-2"
        style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
      >
        <span className={knob} style={{ left: `${(hsv.h / 360) * 100}%`, top: "50%", background: `hsl(${hsv.h} 100% 50%)`, boxShadow: knobShadow }} />
      </div>
      <label className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: "var(--ink-soft)" }}>
        <span className="h-8 w-8 shrink-0 rounded-lg border" style={{ background: hex, borderColor: "var(--line)" }} />
        Code
        <input
          value={text}
          onChange={(e) => {
            const v = e.target.value.trim();
            setText(v);
            const full = v.startsWith("#") ? v : `#${v}`;
            if (HEX.test(full)) {
              setHsv(hexToHsv(full));
              onChange(full.toUpperCase());
            }
          }}
          maxLength={7}
          spellCheck={false}
          aria-label="Code couleur (#RRGGBB)"
          className="w-[7.5em] rounded-lg border px-2 py-1 font-mono text-[13.5px] uppercase outline-none focus:border-(--accent)"
          style={{ borderColor: "var(--line-strong)", background: "var(--bg)", color: "var(--ink)" }}
        />
      </label>
    </div>
  );
}
