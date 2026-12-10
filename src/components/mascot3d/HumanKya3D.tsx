"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { MascotMood } from "@/lib/types";
import { useAppStore } from "@/store/useAppStore";
import { useResolvedTheme } from "@/lib/theme";
import { DEFAULT_LOOK, lookPalette, type KyaLook, type KyaPalette, type OutfitId } from "@/lib/kyaLook";
import { useWaxTexture } from "./Outfit3D";

/**
 * Kya « en vrai » (the workshop, /atelier): the girl the robot was named after, in 3D, built from
 * three.js shapes like the robot (no model file, works offline). A young Congolese girl with two
 * afro puffs, gold earrings and sneakers; her clothes take Kya's colour and her outfits (glasses,
 * cap, wax headwrap…). Same moods as the robot: she waves, claps, thinks, crosses her arms, dances,
 * dozes off… and her eyes follow the pointer. Stylised like an animated film, not photographic.
 * Lazy-loaded (three.js), one Canvas.
 */

export type HumanKyaProps = {
  mood: MascotMood;
  size: number;
  reduced: boolean;
  talking?: boolean;
  /** Restarts a little jump (a tap on her). */
  pokeKey?: number;
  look?: KyaLook;
};

const SKIN = "#7B4A2D";
const SKIN_SHADE = "#663B23";
const HAIR = "#1D1513";
const LIP = "#8A3A35";
const GOLD = "#E3B23C";
const SHOE = "#F4F6F8";
const PANTS = "#2B3242";

const damp = THREE.MathUtils.damp;

export default function HumanKya3D({ mood, size, reduced, talking = false, pokeKey = 0, look }: HumanKyaProps) {
  const theme = useAppStore((s) => s.theme);
  const saved = useAppStore((s) => s.kyaLook);
  const dark = useResolvedTheme(theme) === "dark";
  const shown = look ?? saved ?? DEFAULT_LOOK;
  const palette = useMemo(() => lookPalette(shown.color, dark), [shown.color, dark]);

  // pause when scrolled away
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = host.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={host} style={{ width: size, height: size * 1.15 }}>
      <Canvas
        frameloop={visible ? "always" : "never"}
        dpr={[1, 1.75]}
        resize={{ offsetSize: true }}
        flat
        camera={{ position: [0, 0.05, 6.2], fov: 30 }}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
        style={{ width: "100%", height: "100%", pointerEvents: "none" }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
        aria-hidden="true"
      >
        <ambientLight intensity={0.75} />
        <hemisphereLight args={["#FFF4E6", "#6B4A3A", 0.6]} />
        <directionalLight position={[2.5, 4, 3.5]} intensity={2.0} color="#FFF1DE" />
        <directionalLight position={[-3, 1.5, 2]} intensity={0.8} color="#D6EBFF" />
        <pointLight position={[0, 0.6, 3]} intensity={0.55} />
        <Girl mood={mood} reduced={reduced} talking={talking} pokeKey={pokeKey} palette={palette} outfit={shown.outfit} />
      </Canvas>
    </div>
  );
}

type Arm = { z: number; x: number; ez: number; ex: number };

function Girl({ mood, reduced, talking, pokeKey, palette, outfit }: { mood: MascotMood; reduced: boolean; talking: boolean; pokeKey: number; palette: KyaPalette; outfit: OutfitId }) {
  const root = useRef<THREE.Group>(null!);
  const hips = useRef<THREE.Group>(null!);
  const chest = useRef<THREE.Group>(null!);
  const head = useRef<THREE.Group>(null!);
  const eyes = useRef<THREE.Group[]>([]);
  const irises = useRef<THREE.Group[]>([]);
  const brows = useRef<THREE.Mesh[]>([]);
  const smile = useRef<THREE.Mesh>(null!);
  const open = useRef<THREE.Mesh>(null!);
  const pout = useRef<THREE.Mesh>(null!);
  const shoulders = useRef<THREE.Group[]>([]);
  const elbows = useRef<THREE.Group[]>([]);
  const legs = useRef<THREE.Group[]>([]);
  const puffs = useRef<THREE.Group>(null!);
  const zzz = useRef<THREE.Group>(null!);
  const wax = useWaxTexture();

  const pointer = useRef({ x: 0, y: 0 });
  const clock = useRef(0);
  const blink = useRef({ next: 2, closing: 0 });
  const jump = useRef(-1);

  useEffect(() => {
    if (pokeKey) jump.current = 0;
  }, [pokeKey]);

  // she follows the pointer anywhere on the page
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  const hat = outfit === "casquette" || outfit === "foulard" || outfit === "toque";

  useFrame((_s, raw) => {
    const dt = Math.min(raw, 0.05);
    const t = (clock.current += dt);
    const m = reduced ? 0 : 1;
    const p = pointer.current;

    // ---- the whole body: breathing, jumps, dancing ----
    let jy = 0;
    if (jump.current >= 0) {
      jump.current += dt;
      const k = jump.current / 0.7;
      if (k >= 1) jump.current = -1;
      else jy = Math.sin(k * Math.PI) * 0.3;
    }
    const dancing = mood === "victory";
    const bouncing = mood === "celebrate" || dancing;
    const y =
      (Math.sin(t * 1.6) * 0.012 + (bouncing ? Math.abs(Math.sin(t * 3.2)) * 0.12 : 0) + (mood === "clap" ? Math.abs(Math.sin(t * 9)) * 0.02 : 0)) * m +
      jy -
      (mood === "sleep" ? 0.03 : 0);
    root.current.position.y = damp(root.current.position.y, y, 14, dt);
    hips.current.rotation.z = damp(hips.current.rotation.z, dancing ? Math.sin(t * 6.4) * 0.12 * m : 0, 8, dt);
    root.current.rotation.y = damp(root.current.rotation.y, dancing ? Math.sin(t * 3.2) * 0.35 * m : mood === "crossed" ? -0.25 : p.x * 0.12 * m, 5, dt);
    chest.current.scale.y = 1 + Math.sin(t * 1.6) * 0.012 * m;

    // ---- head: gaze, tilt, nod while talking ----
    const sleeping = mood === "sleep";
    const talk = talking && !reduced && !sleeping;
    const tilt = mood === "think" ? 0.16 : mood === "curious" ? 0.2 : sleeping ? 0.3 : mood === "crossed" ? 0.08 : 0;
    head.current.rotation.y = damp(head.current.rotation.y, sleeping ? 0 : mood === "crossed" ? -0.4 : p.x * 0.45 * m, 7, dt);
    head.current.rotation.x = damp(
      head.current.rotation.x,
      (sleeping ? 0.3 : mood === "lift" || mood === "idea" ? -0.25 : -p.y * 0.2 * m) + (talk ? Math.sin(t * 5) * 0.05 : 0),
      7,
      dt,
    );
    head.current.rotation.z = damp(head.current.rotation.z, tilt * (sleeping ? 1 : m || 1), 6, dt);
    puffs.current.rotation.z = Math.sin(t * 2.1) * 0.03 * m;

    // ---- eyes: blink, squint, follow ----
    blink.current.next -= dt;
    if (blink.current.next <= 0) {
      blink.current.next = 2.2 + Math.random() * 3.5;
      blink.current.closing = 0.13;
    }
    if (blink.current.closing > 0) blink.current.closing -= dt;
    let lid = 1;
    if (mood === "happy" || mood === "clap" || bouncing) lid = 0.55;
    if (mood === "crossed") lid = 0.6;
    if (mood === "idea" || mood === "curious") lid = 1.15;
    if (blink.current.closing > 0 || sleeping) lid = 0.07;
    eyes.current.forEach((e, i) => {
      e.scale.y = damp(e.scale.y, mood === "wink" && i === 1 ? 0.07 : lid, 22, dt);
    });
    const gx = mood === "crossed" ? -0.022 : p.x * 0.02 * m;
    const gy = mood === "lift" || mood === "idea" ? 0.02 : p.y * 0.014 * m;
    irises.current.forEach((g) => g.position.set(gx, gy, 0));

    // ---- brows ----
    const browY = mood === "idea" || mood === "curious" ? 0.03 : mood === "crossed" ? -0.015 : 0;
    const browZ = mood === "crossed" ? 0.22 : mood === "think" ? 0.1 : mood === "curious" ? -0.1 : 0;
    brows.current.forEach((b, i) => {
      b.position.y = damp(b.position.y, 0.135 + browY, 10, dt);
      b.rotation.z = damp(b.rotation.z, (i ? -1 : 1) * browZ + (mood === "think" && i ? 0.12 : 0), 10, dt);
    });

    // ---- mouth: smile, open, pout ----
    const speak = talk ? Math.max(0, Math.sin(t * 15)) * 0.8 + 0.2 : 0;
    const wide = bouncing || mood === "clap" || mood === "wave" ? 0.85 : speak;
    open.current.scale.y = damp(open.current.scale.y, Math.max(0.01, wide), 18, dt);
    open.current.visible = open.current.scale.y > 0.05;
    smile.current.visible = !open.current.visible && mood !== "crossed" && mood !== "think";
    pout.current.visible = mood === "crossed" || mood === "think";

    // ---- arms (shoulder z: raise sideways, x: forward; elbow x: bend) ----
    const sw = Math.sin(t * 7) * m;
    const rest: Arm = { z: 0.1, x: 0, ez: 0, ex: -0.12 };
    let L: Arm = { ...rest, z: -0.1 };
    let R: Arm = { ...rest };
    switch (mood) {
      case "wave":
        R = { z: 2.5, x: 0, ez: sw * 0.45, ex: -0.3 };
        break;
      case "celebrate":
        L = { z: -2.6 - sw * 0.12, x: 0, ez: 0, ex: 0 };
        R = { z: 2.6 + sw * 0.12, x: 0, ez: 0, ex: 0 };
        break;
      case "victory": {
        const d = Math.sin(t * 6.4) * m;
        L = { z: -1.4 - d * 0.6, x: -0.3, ez: 0, ex: -1.2 };
        R = { z: 1.4 - d * 0.6, x: -0.3, ez: 0, ex: -1.2 };
        break;
      }
      case "clap": {
        const c = Math.abs(Math.sin(t * 9)) * m;
        L = { z: 0.35 - c * 0.25, x: -1.2, ez: 0, ex: -0.5 };
        R = { z: -0.35 + c * 0.25, x: -1.2, ez: 0, ex: -0.5 };
        break;
      }
      case "think":
        R = { z: -0.3, x: -0.55, ez: 0, ex: -2.2 };
        L = { z: 0.45, x: -0.75, ez: 0, ex: -1.5 };
        break;
      case "crossed":
        L = { z: 0.55, x: -0.65, ez: 0, ex: -1.85 };
        R = { z: -0.55, x: -0.75, ez: 0, ex: -1.85 };
        break;
      case "coding":
        L = { z: 0.15, x: -0.85, ez: 0, ex: -0.7 + Math.sin(t * 13) * 0.08 * m };
        R = { z: -0.15, x: -0.85, ez: 0, ex: -0.7 + Math.sin(t * 13 + 1.5) * 0.08 * m };
        break;
      case "idea":
        R = { z: 2.9, x: -0.2, ez: 0, ex: 0 };
        break;
      case "lift":
        L = { z: -2.75, x: 0, ez: 0, ex: -0.2 };
        R = { z: 2.75, x: 0, ez: 0, ex: -0.2 };
        break;
      case "curious":
        L = { z: -0.75, x: 0.1, ez: 0, ex: -1.6 }; // hand on the hip
        break;
      case "sleep":
        L = { z: -0.04, x: 0.05, ez: 0, ex: 0 };
        R = { z: 0.04, x: 0.05, ez: 0, ex: 0 };
        break;
    }
    if (talk && (mood === "idle" || mood === "happy" || mood === "wink")) {
      R = { z: -0.15 + Math.sin(t * 2.6) * 0.15, x: -0.7 + Math.sin(t * 3.1) * 0.2, ez: 0, ex: -1.1 + Math.sin(t * 4.2) * 0.25 };
      L = { z: 0.12, x: -0.35 + Math.sin(t * 2.2 + 1) * 0.15, ez: 0, ex: -0.8 };
    }
    [L, R].forEach((a, i) => {
      const s = shoulders.current[i];
      const e = elbows.current[i];
      s.rotation.z = damp(s.rotation.z, a.z, 9, dt);
      s.rotation.x = damp(s.rotation.x, a.x, 9, dt);
      e.rotation.z = damp(e.rotation.z, a.ez, 12, dt);
      e.rotation.x = damp(e.rotation.x, a.ex, 9, dt);
    });

    // ---- legs: a little step when dancing, a foot tap when cross ----
    legs.current.forEach((l, i) => {
      const tap = mood === "crossed" && i === 1 ? Math.max(0, Math.sin(t * 8)) * -0.18 * m : 0;
      const step = dancing ? Math.sin(t * 6.4 + i * Math.PI) * 0.18 * m : 0;
      l.rotation.x = damp(l.rotation.x, tap + step, 12, dt);
    });

    // ---- asleep: Zzz ----
    zzz.current.visible = sleeping;
    if (sleeping) {
      zzz.current.position.y = 1.25 + ((t * 0.25) % 0.35);
      zzz.current.children.forEach((c, i) => ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.5 * Math.abs(Math.sin(t * 1.5 + i)));
    }
  });

  const skin = <meshStandardMaterial color={SKIN} roughness={0.62} />;
  const hair = <meshStandardMaterial color={HAIR} roughness={0.95} />;
  const shirt = <meshStandardMaterial color={palette.body} roughness={0.7} />;

  return (
    <group ref={root}>
      <group ref={hips}>
        {/* legs and sneakers */}
        {[-1, 1].map((s, i) => (
          <group key={s} ref={(g) => void (g && (legs.current[i] = g))} position={[s * 0.11, -0.4, 0]}>
            <mesh position={[0, -0.4, 0]}>
              <capsuleGeometry args={[0.078, 0.6, 6, 14]} />
              <meshStandardMaterial color={PANTS} roughness={0.8} />
            </mesh>
            <RoundedBox args={[0.17, 0.12, 0.3]} radius={0.05} smoothness={3} position={[0, -0.86, 0.05]}>
              <meshStandardMaterial color={SHOE} roughness={0.5} />
            </RoundedBox>
            <mesh position={[0, -0.9, 0.05]}>
              <boxGeometry args={[0.175, 0.03, 0.305]} />
              <meshStandardMaterial color={palette.accent} roughness={0.6} />
            </mesh>
          </group>
        ))}
        {/* skirt */}
        <mesh position={[0, -0.33, 0]}>
          <cylinderGeometry args={[0.25, 0.37, 0.3, 24]} />
          <meshStandardMaterial color={palette.bodyShade} roughness={0.75} />
        </mesh>

        {/* the cape goes behind her */}
        {outfit === "cape" && (
          <mesh position={[0, -0.05, -0.2]} rotation={[0.12, 0, 0]}>
            <planeGeometry args={[0.7, 0.95]} />
            <meshStandardMaterial color="#E63946" roughness={0.7} side={THREE.DoubleSide} />
          </mesh>
        )}

        {/* torso: a T-shirt in Kya's colour, with « </> » on it */}
        <group ref={chest} position={[0, 0.06, 0]}>
          <mesh scale={[1, 1, 0.78]}>
            <capsuleGeometry args={[0.245, 0.32, 8, 20]} />
            {shirt}
          </mesh>
          <mesh position={[0, 0.04, 0.2]}>
            <circleGeometry args={[0.075, 24]} />
            <meshStandardMaterial color={palette.face} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.04, 0.202]}>
            <circleGeometry args={[0.03, 16]} />
            <meshStandardMaterial color={palette.accent} />
          </mesh>
          {outfit === "noeud" && (
            <group position={[0, 0.39, 0.15]}>
              {[-1, 1].map((s) => (
                <mesh key={s} position={[s * 0.055, 0, 0]} rotation={[0, 0, s * -Math.PI / 2]}>
                  <coneGeometry args={[0.045, 0.1, 12]} />
                  <meshStandardMaterial color="#E63946" />
                </mesh>
              ))}
              <mesh>
                <sphereGeometry args={[0.025, 12, 12]} />
                <meshStandardMaterial color="#B5212E" />
              </mesh>
            </group>
          )}
        </group>

        {/* arms: short sleeve, arm, forearm, hand */}
        {[-1, 1].map((s, i) => (
          <group key={s} ref={(g) => void (g && (shoulders.current[i] = g))} position={[s * 0.3, 0.38, 0]}>
            <mesh position={[0, -0.06, 0]}>
              <sphereGeometry args={[0.1, 16, 16]} />
              {shirt}
            </mesh>
            <mesh position={[0, -0.18, 0]}>
              <capsuleGeometry args={[0.06, 0.2, 6, 12]} />
              {skin}
            </mesh>
            <group ref={(g) => void (g && (elbows.current[i] = g))} position={[0, -0.33, 0]}>
              <mesh position={[0, -0.13, 0]}>
                <capsuleGeometry args={[0.054, 0.18, 6, 12]} />
                {skin}
              </mesh>
              <mesh position={[0, -0.29, 0]} scale={[1, 1.1, 0.8]}>
                <sphereGeometry args={[0.068, 16, 16]} />
                {skin}
              </mesh>
            </group>
          </group>
        ))}

        {/* neck */}
        <mesh position={[0, 0.47, 0]}>
          <cylinderGeometry args={[0.07, 0.08, 0.16, 16]} />
          {skin}
        </mesh>

        {/* head */}
        <group ref={head} position={[0, 0.82, 0]}>
          <mesh scale={[1, 1.1, 0.96]}>
            <sphereGeometry args={[0.36, 40, 40]} />
            {skin}
          </mesh>
          {/* ears and gold hoops */}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.35, -0.02, 0]}>
              <mesh scale={[0.6, 1, 0.8]}>
                <sphereGeometry args={[0.065, 16, 16]} />
                {skin}
              </mesh>
              <mesh position={[s * 0.01, -0.1, 0.01]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[0.035, 0.009, 8, 24]} />
                <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.3} />
              </mesh>
            </group>
          ))}
          {/* hair: a cap over the top and the back, two puffs with their ties */}
          {!hat && (
            <mesh rotation={[-0.5, 0, 0]} scale={[1.04, 1.12, 1.02]}>
              <sphereGeometry args={[0.36, 36, 20, 0, Math.PI * 2, 0, 1.2]} />
              {hair}
            </mesh>
          )}
          <mesh position={[0, 0.0, -0.09]} scale={[1.03, 1.08, 0.92]}>
            <sphereGeometry args={[0.355, 32, 24]} />
            {hair}
          </mesh>
          <group ref={puffs} visible={outfit !== "foulard" && outfit !== "toque"}>
            {[-1, 1].map((s) => (
              <group key={s} position={[s * 0.3, 0.34, -0.06]}>
                <mesh>
                  <sphereGeometry args={[0.19, 24, 24]} />
                  {hair}
                </mesh>
                {/* curls */}
                {[0, 1, 2, 3, 4, 5, 6].map((k) => {
                  const a = (k / 7) * Math.PI * 2;
                  return (
                    <mesh key={k} position={[Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.05 + (k % 2) * 0.04]}>
                      <sphereGeometry args={[0.075, 12, 12]} />
                      {hair}
                    </mesh>
                  );
                })}
                <mesh position={[-s * 0.11, -0.12, 0.02]} rotation={[0.3, s * 0.5, s * 0.8]}>
                  <torusGeometry args={[0.07, 0.022, 10, 24]} />
                  <meshStandardMaterial color={palette.accent} roughness={0.5} />
                </mesh>
              </group>
            ))}
          </group>

          {/* face */}
          {[-1, 1].map((s, i) => (
            <group key={s} position={[s * 0.13, 0.02, 0.3]}>
              <group ref={(g) => void (g && (eyes.current[i] = g))}>
                <mesh scale={[1, 1.08, 0.5]}>
                  <sphereGeometry args={[0.07, 20, 20]} />
                  <meshStandardMaterial color="#FFFFFF" roughness={0.3} />
                </mesh>
                <group ref={(g) => void (g && (irises.current[i] = g))}>
                  <mesh position={[0, 0, 0.03]} scale={[1, 1, 0.4]}>
                    <sphereGeometry args={[0.048, 20, 20]} />
                    <meshStandardMaterial color="#4A2B17" roughness={0.4} />
                  </mesh>
                  <mesh position={[0, 0, 0.046]} scale={[1, 1, 0.4]}>
                    <sphereGeometry args={[0.026, 16, 16]} />
                    <meshStandardMaterial color="#0C0705" roughness={0.2} />
                  </mesh>
                  <mesh position={[0.016, 0.018, 0.055]}>
                    <sphereGeometry args={[0.011, 10, 10]} />
                    <meshBasicMaterial color="#FFFFFF" />
                  </mesh>
                </group>
                {/* eyelashes */}
                <mesh position={[s * 0.06, 0.055, 0.02]} rotation={[0, 0, s * -0.6]}>
                  <boxGeometry args={[0.045, 0.012, 0.012]} />
                  <meshStandardMaterial color={HAIR} />
                </mesh>
                <mesh position={[0, 0.07, 0.02]} scale={[1, 0.35, 0.4]}>
                  <torusGeometry args={[0.062, 0.012, 6, 20, Math.PI]} />
                  <meshStandardMaterial color={HAIR} />
                </mesh>
              </group>
              <mesh ref={(m) => void (m && (brows.current[i] = m))} position={[0, 0.135, 0.02]}>
                <boxGeometry args={[0.105, 0.022, 0.02]} />
                <meshStandardMaterial color={HAIR} />
              </mesh>
            </group>
          ))}
          {/* nose */}
          <mesh position={[0, -0.075, 0.345]} scale={[1.15, 0.8, 0.8]}>
            <sphereGeometry args={[0.036, 16, 16]} />
            <meshStandardMaterial color={SKIN_SHADE} roughness={0.6} />
          </mesh>
          {/* cheeks */}
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.205, -0.085, 0.28]} rotation={[0, s * 0.55, 0]}>
              <circleGeometry args={[0.05, 20]} />
              <meshBasicMaterial color="#D9776B" transparent opacity={0.4} />
            </mesh>
          ))}
          {/* mouth */}
          <group position={[0, -0.175, 0.318]}>
            <mesh ref={smile} rotation={[0, 0, Math.PI]}>
              <torusGeometry args={[0.058, 0.013, 8, 20, Math.PI]} />
              <meshStandardMaterial color={LIP} roughness={0.5} />
            </mesh>
            <mesh ref={open} scale={[1, 0.01, 0.4]} position={[0, -0.01, 0]}>
              <sphereGeometry args={[0.05, 20, 16]} />
              <meshStandardMaterial color="#4B1716" roughness={0.6} />
            </mesh>
            <mesh ref={pout} position={[0, -0.005, 0]} scale={[1, 0.6, 0.6]}>
              <capsuleGeometry args={[0.014, 0.05, 4, 8]} />
              <meshStandardMaterial color={LIP} roughness={0.5} />
            </mesh>
          </group>

          <HumanOutfit outfit={outfit} palette={palette} wax={wax} />
        </group>

        {/* Zzz when asleep */}
        <group ref={zzz} position={[0.42, 1.25, 0.2]} visible={false}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[i * 0.12, i * 0.13, 0]} scale={0.6 + i * 0.25}>
              <torusGeometry args={[0.04, 0.012, 6, 4]} />
              <meshBasicMaterial color={palette.accent} transparent opacity={0.7} />
            </mesh>
          ))}
        </group>
      </group>

      {/* contact shadow */}
      <mesh position={[0, -1.33, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.45, 32]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.13} />
      </mesh>
    </group>
  );
}

/** Her outfits (head-local coordinates: head centre at 0, radius ≈ 0.36). */
function HumanOutfit({ outfit, palette, wax }: { outfit: OutfitId; palette: KyaPalette; wax: THREE.Texture }) {
  const dark = <meshStandardMaterial color="#1F2937" roughness={0.4} />;
  switch (outfit) {
    case "lunettes":
      return (
        <group position={[0, 0.02, 0.35]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.13, 0, 0]}>
              <torusGeometry args={[0.085, 0.012, 8, 28]} />
              {dark}
            </mesh>
          ))}
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[0.09, 0.014, 0.014]} />
            {dark}
          </mesh>
        </group>
      );
    case "casquette":
      return (
        <group position={[0, 0.06, 0]}>
          <mesh rotation={[-0.25, 0, 0]}>
            <sphereGeometry args={[0.385, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={palette.body} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.06, 0.38]} rotation={[0.28, 0, 0]} scale={[1, 0.12, 1]}>
            <cylinderGeometry args={[0.24, 0.24, 0.1, 28, 1, false, -Math.PI / 2, Math.PI]} />
            <meshStandardMaterial color={palette.bodyShade} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.39, -0.08]}>
            <sphereGeometry args={[0.03, 10, 10]} />
            <meshStandardMaterial color={palette.accent} />
          </mesh>
        </group>
      );
    case "foulard":
      return (
        <group position={[0, 0.1, -0.03]}>
          <mesh scale={[1.06, 1.25, 1.06]} rotation={[-0.3, 0, 0]}>
            <sphereGeometry args={[0.37, 32, 18, 0, Math.PI * 2, 0, 1.35]} />
            <meshStandardMaterial map={wax} roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0.12, 0.43, -0.02]} rotation={[0, 0, -0.5]} scale={[1.3, 0.8, 1]}>
            <sphereGeometry args={[0.12, 16, 16]} />
            <meshStandardMaterial map={wax} roughness={0.8} />
          </mesh>
        </group>
      );
    case "casque":
      return (
        <group>
          <mesh position={[0, 0.03, 0]} rotation={[0, 0, 0]}>
            <torusGeometry args={[0.41, 0.03, 10, 32, Math.PI]} />
            <meshStandardMaterial color={palette.bodyShade} roughness={0.4} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.4, -0.01, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.11, 0.11, 0.08, 24]} />
              <meshStandardMaterial color={palette.accent} roughness={0.4} />
            </mesh>
          ))}
        </group>
      );
    case "couronne":
      return (
        <group position={[0, 0.5, 0]}>
          <mesh>
            <cylinderGeometry args={[0.2, 0.2, 0.1, 24, 1, true]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.25} side={THREE.DoubleSide} />
          </mesh>
          {[0, 1, 2, 3, 4].map((k) => {
            const a = (k / 5) * Math.PI * 2;
            return (
              <mesh key={k} position={[Math.sin(a) * 0.2, 0.09, Math.cos(a) * 0.2]}>
                <coneGeometry args={[0.04, 0.09, 4]} />
                <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.25} />
              </mesh>
            );
          })}
          <mesh position={[0, 0, 0.2]}>
            <sphereGeometry args={[0.025, 10, 10]} />
            <meshStandardMaterial color="#E63946" />
          </mesh>
        </group>
      );
    case "toque":
      return (
        <group position={[0, 0.3, 0]}>
          <mesh scale={[1, 0.7, 1]}>
            <sphereGeometry args={[0.34, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#1F2937" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.2, 0]} rotation={[0, Math.PI / 4, 0]}>
            <boxGeometry args={[0.62, 0.035, 0.62]} />
            <meshStandardMaterial color="#1F2937" roughness={0.6} />
          </mesh>
          <mesh position={[0.25, 0.08, 0.15]}>
            <cylinderGeometry args={[0.008, 0.008, 0.22, 6]} />
            <meshStandardMaterial color={GOLD} />
          </mesh>
          <mesh position={[0.25, -0.04, 0.15]}>
            <sphereGeometry args={[0.025, 8, 8]} />
            <meshStandardMaterial color={GOLD} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}
