/**
 * Sound effects, synthesised with the Web Audio API: no audio file to download or cache, so the
 * installed app stays usable offline. Short, soft sounds (a few notes or a puff of noise), one per
 * kind of moment. Silent until `setSoundEnabled(true)` and until the browser allows audio (the
 * context is created or resumed on the first sound after a click or a key press).
 *
 * The on/off switch is the app's `soundOn` preference (Réglages → Sons, synced with the account).
 */

type Wave = OscillatorType;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = false;

export function setSoundEnabled(on: boolean) {
  enabled = on;
  if (!on && ctx && ctx.state === "running") void ctx.suspend();
}

function audio(): { ac: AudioContext; out: GainNode } | null {
  if (!enabled || typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
    return { ac: ctx, out: master! };
  } catch {
    return null;
  }
}

/** One note: `at` seconds from now, `dur` long, optional pitch slide to `to`. */
function tone(freq: number, at: number, dur: number, opts: { type?: Wave; gain?: number; to?: number } = {}) {
  const a = audio();
  if (!a) return;
  const { ac, out } = a;
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, t);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  const peak = opts.gain ?? 0.16;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.02, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** A puff of filtered noise (whoosh, clap, footstep). */
function noise(at: number, dur: number, opts: { gain?: number; from?: number; to?: number; q?: number } = {}) {
  const a = audio();
  if (!a) return;
  const { ac, out } = a;
  const t = ac.currentTime + at;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = opts.q ?? 1.2;
  f.frequency.setValueAtTime(opts.from ?? 1200, t);
  if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  const g = ac.createGain();
  const peak = opts.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.02);
}

const notes = (list: [number, number][], dur: number, type: Wave = "triangle", gain = 0.14) => list.forEach(([f, at]) => tone(f, at, dur, { type, gain }));

/** A short tune that opens each part of the story. */
const THEMES: Record<string, () => void> = {
  hello: () => notes([[523, 0], [659, 0.12], [784, 0.24]], 0.3),
  algo: () => notes([[392, 0], [494, 0.1], [587, 0.2], [784, 0.3]], 0.22, "triangle"),
  python: () => notes([[330, 0], [415, 0.1], [494, 0.2], [659, 0.32]], 0.25, "sine", 0.18),
  avance: () => notes([[262, 0], [330, 0.09], [392, 0.18], [523, 0.27], [392, 0.4]], 0.2, "square", 0.05),
  ia: () => {
    tone(220, 0, 0.9, { type: "sine", gain: 0.1, to: 440 });
    notes([[880, 0.2], [1175, 0.38], [1047, 0.56]], 0.3, "sine", 0.09);
  },
  secret: () => notes([[294, 0], [349, 0.2], [440, 0.4], [554, 0.6]], 0.5, "sine", 0.12),
  finale: () => notes([[523, 0], [523, 0.14], [523, 0.28], [698, 0.42], [880, 0.62], [1047, 0.82]], 0.3, "triangle", 0.16),
};

export const sfx = {
  /** A button, a tab. */
  tap: () => tone(660, 0, 0.06, { type: "triangle", gain: 0.08 }),
  /** Kya starts a sentence: a tiny chirp. */
  line: () => tone(880, 0, 0.07, { type: "sine", gain: 0.05, to: 1180 }),
  /** Next step of a lesson / a walkthrough. */
  step: () => notes([[587, 0], [880, 0.07]], 0.12, "triangle", 0.1),
  /** Kya wakes up. */
  wake: () => {
    tone(260, 0, 0.5, { type: "sine", gain: 0.12, to: 520 });
    notes([[784, 0.5], [1047, 0.62]], 0.2, "triangle", 0.12);
  },
  /** Walking off to the next scene. */
  whoosh: () => noise(0, 0.9, { gain: 0.12, from: 400, to: 2400, q: 0.8 }),
  /** Arriving in a scene: its part's tune. */
  theme: (backdrop: string) => THEMES[backdrop]?.(),
  /** Something pops into existence (an object made from a class, a robot). */
  pop: () => tone(300, 0, 0.16, { type: "sine", gain: 0.2, to: 900 }),
  /** Kya shows something (AFFICHER, a chat answer). */
  say: () => tone(1046, 0, 0.09, { type: "sine", gain: 0.08 }),
  jump: () => tone(220, 0, 0.28, { type: "square", gain: 0.05, to: 660 }),
  wave: () => notes([[1319, 0], [1568, 0.08]], 0.18, "sine", 0.07),
  clap: () => [0, 0.16, 0.32].forEach((at) => noise(at, 0.07, { gain: 0.25, from: 1800, q: 0.7 })),
  dance: () => notes([[523, 0], [659, 0.12], [523, 0.24], [784, 0.36]], 0.12, "square", 0.04),
  spin: () => tone(400, 0, 0.5, { type: "sine", gain: 0.1, to: 1200 }),
  walk: () => [0, 0.22, 0.44, 0.66].forEach((at) => noise(at, 0.05, { gain: 0.12, from: 500, q: 2 })),
  /** One test passes (a row of a test table, a step up the stairs). */
  ding: () => tone(1568, 0, 0.18, { type: "sine", gain: 0.08 }),
  /** The reader's code works. */
  success: () => notes([[523, 0], [659, 0.09], [784, 0.18], [1047, 0.28]], 0.35, "triangle", 0.15),
  /** Not yet: a soft, friendly « bonk ». */
  oops: () => {
    tone(330, 0, 0.16, { type: "triangle", gain: 0.12 });
    tone(247, 0.14, 0.24, { type: "triangle", gain: 0.12 });
  },
  rocket: () => noise(0, 1.4, { gain: 0.16, from: 200, to: 3000, q: 0.6 }),
};
