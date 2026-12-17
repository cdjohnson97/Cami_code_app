"use client";

// L'écran où tourne le jeu de l'élève (lib/jeux/engine.ts) : 30 images par seconde, clavier ou boutons tactiles.
import { useEffect, useRef, useState } from "react";
import { BACKGROUNDS, FPS, Game, GameError, HEIGHT, IMAGES, KEYS, WIDTH, type Key } from "@/lib/jeux/engine";
import { bodyColor } from "@/lib/kyaLook";
import { sfx } from "@/lib/sfx";
import { useAppStore } from "@/store/useAppStore";

const KEYBOARD: Record<string, Key> = { ArrowLeft: "gauche", ArrowRight: "droite", ArrowUp: "haut", ArrowDown: "bas", " ": "espace" };
const LABEL: Record<Key, [sign: string, name: string]> = { gauche: ["←", "Gauche"], droite: ["→", "Droite"], haut: ["↑", "Haut"], bas: ["↓", "Bas"], espace: ["Espace", "Espace"] };

/** La tête de Kya, à la couleur choisie dans l'atelier. */
function drawKya(c: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  const u = size / 40;
  const part = (fill: string, l: number, t: number, w: number, h: number, r: number) => {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x + l * u, y + t * u, w * u, h * u, r * u);
    c.fill();
  };
  part(color, -1.2, -19, 2.4, 8, 1);
  part("#8CC8F5", -3, -20, 6, 6, 3);
  part(color, -20, -4, 6, 12, 3);
  part(color, 14, -4, 6, 12, 3);
  part(color, -17, -13, 34, 32, 12);
  part("#FFFFFF", -12.5, -7, 25, 20, 9);
  part("#10233A", -8, -2, 5, 7, 2.5);
  part("#10233A", 3, -2, 5, 7, 2.5);
  c.strokeStyle = "#10233A";
  c.lineWidth = 1.6 * u;
  c.lineCap = "round";
  c.beginPath();
  c.arc(x, y + 5.5 * u, 4 * u, 0.2 * Math.PI, 0.8 * Math.PI);
  c.stroke();
}

function draw(c: CanvasRenderingContext2D, g: Game, kya: string) {
  const name = g.get("fond") as string;
  const [a, b] = BACKGROUNDS[name];
  const sky = c.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, a);
  sky.addColorStop(1, b);
  c.fillStyle = sky;
  c.fillRect(0, 0, WIDTH, HEIGHT);
  c.textAlign = "center";
  c.textBaseline = "middle";
  for (const s of g.all()) {
    if (s.image === "kya") drawKya(c, s.x, s.y, s.size, kya);
    else if (s.size > 0) {
      c.fillStyle = "#000";
      c.font = `${s.size * 0.86}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      c.fillText(IMAGES[s.image], s.x, s.y + s.size * 0.05);
    }
  }
  c.fillStyle = name === "nuit" || name === "fleuve" ? "#FFFFFF" : "#10233A";
  c.font = "600 15px sans-serif";
  if (!g.over) c.fillText(g.text, WIDTH / 2, 40, WIDTH - 20);
  c.textAlign = "left";
  c.fillText(`Score : ${Math.round(g.score * 10) / 10}`, 12, 18);
  if (typeof g.lives === "number") {
    c.textAlign = "right";
    c.fillText(`Vies : ${g.lives}`, WIDTH - 12, 18);
  }
}

/** `code` : le jeu à lancer. Donne une `key` différente pour repartir d'un autre programme. */
export function GameScreen({ code, keys, onError, onPrint }: { code: string; keys: Key[]; onError: (e: GameError) => void; onPrint: (lines: string[]) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<Key>());
  const color = useAppStore((s) => s.kyaLook.color);
  const [round, setRound] = useState(0);
  const [end, setEnd] = useState<{ over: string; text: string; score: number } | null>(null);
  const report = useRef({ onError, onPrint });
  useEffect(() => { report.current = { onError, onPrint }; });

  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const scale = Math.min(2, window.devicePixelRatio || 1) * 1.5;
    el.width = WIDTH * scale;
    el.height = HEIGHT * scale;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    const kya = bodyColor(color, false);
    const pressed = held.current;
    pressed.clear();
    let raf = 0;
    let last = performance.now();
    let late = 0;
    let shown = "";
    let said = 0;
    let score = 0;
    let game: Game;
    const stop = (e: unknown) => {
      if (!(e instanceof GameError)) throw e;
      report.current.onError(e);
    };
    const tick = (now: number) => {
      // Onglet resté caché ou ordinateur lent : on ne rattrape pas plus de trois images.
      late = Math.min(late + now - last, 3000 / FPS);
      last = now;
      try {
        while (late >= 1000 / FPS) {
          late -= 1000 / FPS;
          game.step([...pressed]);
        }
      } catch (e) {
        return stop(e);
      }
      draw(c, game, kya);
      if (game.score > score) sfx.pop();
      score = game.score;
      const out = game.printed.join("\n");
      // Quatre fois par seconde au plus : un print dans boucle ne doit pas ralentir la page.
      if (out !== shown && (game.over || now - said > 250)) {
        report.current.onPrint(game.printed);
        shown = out;
        said = now;
      }
      if (game.over) {
        if (game.over === "gagne") sfx.success();
        else sfx.oops();
        return setEnd({ over: game.over, text: game.text, score: game.score });
      }
      raf = requestAnimationFrame(tick);
    };
    try {
      game = new Game(code, 1 + Math.floor(Math.random() * 60000));
      box.current?.focus({ preventScroll: true });
      raf = requestAnimationFrame((t) => { last = t; tick(t); });
    } catch (e) {
      stop(e);
    }
    return () => cancelAnimationFrame(raf);
  }, [code, round, color]);

  const press = (k: Key, down: boolean) => { if (down) held.current.add(k); else held.current.delete(k); };
  // Toujours sur un petit écran ; sur un grand, seulement s'il est tactile.
  const touch = navigator.maxTouchPoints > 0;
  const shownKeys = KEYS.filter((k) => keys.includes(k));
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <div
        ref={box}
        tabIndex={0}
        role="application"
        aria-label={`Ton jeu. ${shownKeys.length ? `Touches : ${shownKeys.map((k) => LABEL[k][1]).join(", ")}.` : ""}`}
        className="relative overflow-hidden rounded-[14px] border outline-offset-2"
        style={{ borderColor: "var(--line-strong)" }}
        onKeyDown={(e) => {
          const k = KEYBOARD[e.key];
          // Sur « Rejouer », espace doit appuyer sur le bouton.
          if (!k || e.target !== e.currentTarget) return;
          e.preventDefault();
          press(k, true);
        }}
        onKeyUp={(e) => { const k = KEYBOARD[e.key]; if (k) press(k, false); }}
        onBlur={() => held.current.clear()}
      >
        <canvas ref={canvas} className="block h-auto w-full" style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }} />
        {end && (
          <div role="status" className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-4 text-center" style={{ background: "rgba(14, 26, 43, 0.78)", color: "#fff" }}>
            <strong className="text-[22px] leading-tight [overflow-wrap:anywhere]">{end.text || (end.over === "gagne" ? "Gagné !" : "Perdu !")}</strong>
            <span>Score : {end.score}</span>
            <button className="btn-primary" onClick={() => { setEnd(null); setRound((n) => n + 1); }}>Rejouer</button>
          </div>
        )}
      </div>
      {shownKeys.length > 0 && (
        <>
          <p className="m-0 mt-2 hidden text-center text-[13px] md:block" style={{ color: "var(--ink-soft)" }}>
            Clique sur le jeu, puis utilise {shownKeys.some((k) => k !== "espace") ? "les flèches" : ""}{shownKeys.length > 1 && shownKeys.includes("espace") ? " et " : ""}{shownKeys.includes("espace") ? "la barre d’espace" : ""}.
          </p>
          <div className={`mt-3 flex justify-center gap-2 ${touch ? "" : "md:hidden"}`}>
            {shownKeys.map((k) => (
              <button
                key={k}
                type="button"
                aria-label={LABEL[k][1]}
                className="h-14 min-w-14 flex-1 touch-none select-none rounded-[14px] border text-[20px] font-semibold active:opacity-60"
                style={{ background: "var(--accent-soft)", borderColor: "var(--line-strong)", maxWidth: k === "espace" ? 150 : 96, fontSize: k === "espace" ? 15 : undefined }}
                onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); press(k, true); }}
                onPointerUp={() => press(k, false)}
                onPointerCancel={() => press(k, false)}
                onContextMenu={(e) => e.preventDefault()}
              >
                {LABEL[k][0]}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
