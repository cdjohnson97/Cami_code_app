"use client";

// Mishka, Kya's creator, in 3D: a Meshy model rigged by Mixamo (public/mishka/, made by
// scripts/mishka-assets.mjs). Lazy-loaded only (three.js), with her own small Canvas.
// The clips (idle, wave, clap, talk, walk, cheer) come from anims.glb, shared by every outfit;
// `typing` is the idle clip with both arms re-aimed every frame (left arm carries the laptop,
// right hand types on it). With `prof`, the same component shows the Professeur (same skeleton): his
// own clips are `point` and `fax` (he works at the little fax machine drawn below). The head turns towards `lookAt` (Kya) or the mouse, ±35°.
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { MISHKA_ANIMS, MISHKA_AVAILABLE, MISHKA_FILES, PROF_ANIMS, PROF_FILE } from "@/lib/mishkaAssets";
import { resolveOutfit, type MishkaLook } from "@/lib/mishka";
import { Laptop3D } from "./Laptop3D";
import { MishkaAccessory3D } from "./MishkaAccessory3D";

export type MishkaMood = "idle" | "typing" | "wave" | "clap" | "talk" | "walk" | "cheer" | "look" | "point" | "fax";

type Props = {
  look: MishkaLook;
  /** The Professeur instead of Mishka (no outfit, no accessory). */
  prof?: boolean;
  mood: MishkaMood;
  /** Height in px; the box is 0.7 × as wide. */
  size: number;
  reduced: boolean;
  /** A point of the screen (px, viewport) to look at, e.g. Kya; otherwise the mouse. */
  lookAt?: { x: number; y: number } | null;
  facing?: -1 | 1;
  dark?: boolean;
  onReady?: () => void;
  onError?: () => void;
};

const FADE = 0.35;
const MAX_TURN = THREE.MathUtils.degToRad(35);

/** Rotates `bone` (in world space) so that the segment bone → child points along `dir` (world). */
function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3, amount = 1) {
  const p = bone.getWorldPosition(new THREE.Vector3());
  const c = child.getWorldPosition(new THREE.Vector3());
  const from = c.sub(p).normalize();
  const swing = new THREE.Quaternion().setFromUnitVectors(from, dir.clone().normalize());
  if (amount < 1) swing.slerp(new THREE.Quaternion(), 1 - amount);
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(swing);
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parent.invert().multiply(world));
  bone.updateMatrixWorld(true);
}

/** Turns `bone` around the world axes by yaw (Y) then pitch (X). */
function turn(bone: THREE.Object3D, yaw: number, pitch: number) {
  const delta = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, "YXZ"));
  const world = bone.getWorldQuaternion(new THREE.Quaternion()).premultiply(delta);
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parent.invert().multiply(world));
  bone.updateMatrixWorld(true);
}

/** Her stance (outside the component: three.js objects are mutable). */
function place(root: THREE.Object3D, yaw: number, visible: boolean) {
  root.rotation.y = yaw;
  root.visible = visible;
  root.updateMatrixWorld(true);
}

/** Slides the figure back along the way it faces, towards `target` metres; returns where it is. */
function slide(root: THREE.Object3D, target: number, k: number) {
  const now = THREE.MathUtils.lerp((root.userData.back as number | undefined) ?? 0, target, k);
  root.userData.back = now;
  root.position.set(-Math.sin(root.rotation.y) * now, 0, -Math.cos(root.rotation.y) * now);
  root.updateMatrixWorld(true);
  return now;
}

/** Golden outfit: warm glints on the fabric. */
function gild(materials: THREE.MeshStandardMaterial[], gold: boolean) {
  for (const m of materials) {
    m.emissive.set(gold ? "#7A5200" : "#000000");
    m.emissiveIntensity = gold ? 0.35 : 0;
    m.metalness = gold ? 0.35 : 0;
    m.roughness = gold ? 0.5 : 0.85;
  }
}

/** The camera frames her whole body, once posed (the bind pose box is not reliable). */
function frameCamera(cam: THREE.PerspectiveCamera, root: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(root, true);
  const c = box.getCenter(new THREE.Vector3());
  const height = box.max.y - box.min.y;
  const h = height * 1.16;
  const y = c.y + height * 0.03;
  cam.position.set(c.x, y, c.z + h / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))));
  cam.lookAt(c.x, y, c.z);
  cam.updateProjectionMatrix();
}

type Rig = {
  root: THREE.Object3D;
  bones: Record<string, THREE.Object3D>;
  materials: THREE.MeshStandardMaterial[];
};

function useRig(url: string): Rig {
  const gltf = useGLTF(url, false);
  return useMemo(() => {
    const root = cloneSkinned(gltf.scene);
    const bones: Record<string, THREE.Object3D> = {};
    const materials: THREE.MeshStandardMaterial[] = [];
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name.replace(/^mixamorig:?/, "")] = o;
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        m.frustumCulled = false;
        m.material = (m.material as THREE.MeshStandardMaterial).clone();
        materials.push(m.material as THREE.MeshStandardMaterial);
      }
    });
    return { root, bones, materials };
  }, [gltf.scene]);
}

function Figure({ url, look, prof = false, mood, reduced, lookAt, facing = 1, dark, onReady }: Omit<Props, "size" | "onError"> & { url: string }) {
  const rig = useRig(url);
  const files = useGLTF(prof ? [MISHKA_ANIMS, PROF_ANIMS] : [MISHKA_ANIMS], false);
  // only the tracks of bones she has: one outfit has no finger bones (three would warn for each)
  const clips = useMemo(
    () =>
      files.flatMap((f) => f.animations).map((c) => {
        const own = c.clone();
        own.tracks = own.tracks.filter((t) => rig.bones[t.name.split(".")[0].replace(/^mixamorig:?/, "")]);
        return own;
      }),
    [files, rig.bones],
  );
  const { camera, gl, invalidate } = useThree();
  const mixer = useMemo(() => new THREE.AnimationMixer(rig.root), [rig.root]);
  const current = useRef<THREE.AnimationAction | null>(null);
  const laptop = useRef<THREE.Group>(null);
  const desk = useRef<THREE.Group>(null);
  const fax = useRef<THREE.Group>(null);
  const hat = useRef<THREE.Group>(null);
  const neck = useRef<THREE.Group>(null);
  const gaze = useRef({ yaw: 0, pitch: 0 });
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const frames = useRef(0);

  useEffect(() => {
    const move = (e: PointerEvent) => (pointer.current = { x: e.clientX, y: e.clientY });
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  // golden outfit: warm glints on the fabric
  useEffect(() => gild(rig.materials, !prof && look.accessory === "dore"), [look.accessory, prof, rig.materials]);

  // one clip per mood, cross-faded
  useEffect(() => {
    const name = mood === "typing" ? "idle" : mood;
    const clip = clips.find((c) => c.name === name) ?? clips.find((c) => c.name === "idle");
    if (!clip) return;
    const next = mixer.clipAction(clip);
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.reset().play();
    if (current.current && current.current !== next) current.current.crossFadeTo(next, reduced ? 0 : FADE, false);
    current.current = next;
    invalidate();
  }, [mood, clips, mixer, reduced, invalidate]);

  useEffect(() => () => void mixer.stopAllAction(), [mixer]);

  useFrame(({ clock }, dt) => {
    mixer.update(reduced ? 0 : Math.min(dt, 0.1));
    place(rig.root, (facing === 1 ? 0.32 : -0.32) * (mood === "walk" ? 4.6 : 1), frames.current >= 3);
    if (fax.current) {
      // the fax clip walks up to the machine: step back as much, so he stays in the middle
      const back = slide(rig.root, mood === "fax" ? 0.8 : 0, reduced ? 1 : Math.min(1, dt * 4));
      fax.current.visible = mood === "fax" && back > 0.65;
      fax.current.position.copy(rig.root.position);
      fax.current.rotation.y = rig.root.rotation.y;
    }
    const b = rig.bones;
    const t = clock.elapsedTime;

    // typing: standing at a high desk, facing her laptop (screen towards her), both hands on the
    // keyboard. The desk carries the laptop: nothing to hold, the arms only reach the keys.
    if (laptop.current) laptop.current.visible = mood === "typing";
    if (desk.current) desk.current.visible = mood === "typing";
    if (mood === "typing" && laptop.current && desk.current && b.Hips && b.Spine2 && b.LeftArm && b.LeftForeArm && b.LeftHand && b.RightArm && b.RightForeArm && b.RightHand) {
      const yaw = rig.root.rotation.y;
      const body = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const hips = b.Hips.getWorldPosition(new THREE.Vector3());
      const chest = b.Spine2.getWorldPosition(new THREE.Vector3());
      const top = hips.y + (chest.y - hips.y) * 0.55; // desk top, a little below the elbows
      const base = new THREE.Vector3(hips.x, top, hips.z);
      // the hinge (laptop origin) is away from her, the keyboard comes back towards her
      laptop.current.position.copy(base).add(body(0, 0, 0.5));
      laptop.current.rotation.set(0, yaw + Math.PI, 0);
      const feet = b.LeftFoot ? b.LeftFoot.getWorldPosition(new THREE.Vector3()).y - 0.08 : top - 1;
      desk.current.position.copy(base).add(body(0, 0, 0.39));
      desk.current.rotation.set(0, yaw, 0);
      desk.current.children[1]?.scale.set(1, Math.max(0.2, top - feet), 1); // the stem reaches the floor
      const tapL = reduced ? 0 : Math.max(0, Math.sin(t * Math.PI * 9)) * 0.014;
      const tapR = reduced ? 0 : Math.max(0, Math.sin(t * Math.PI * 9 + 2.1)) * 0.014;
      const reach = (arm: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, side: number, key: THREE.Vector3) => {
        aim(arm, fore, body(side * 0.12, -1, 0.42)); // elbows close to the body
        aim(fore, hand, key.clone().sub(fore.getWorldPosition(new THREE.Vector3())));
        const finger = hand.children.find((c) => /Middle1$/.test(c.name));
        if (finger) aim(hand, finger, body(-side * 0.08, -0.12, 1)); // fingers forward, resting on the keys
      };
      // the wrists stop at the front edge of the laptop, above the desk: the fingers reach forward onto the
      // keys and never go under the desk top
      reach(b.LeftArm, b.LeftForeArm, b.LeftHand, 1, base.clone().add(body(0.07, 0.06 + tapL, 0.25)));
      reach(b.RightArm, b.RightForeArm, b.RightHand, -1, base.clone().add(body(-0.07, 0.06 + tapR, 0.25)));
    }

    // the head: towards Kya, the mouse, or the laptop
    if (b.Head && b.Neck) {
      let yaw = 0, pitch = 0;
      const target = lookAt ?? pointer.current;
      const rect = gl.domElement.getBoundingClientRect();
      if (mood === "typing") pitch = 0.55;
      else if (target && rect.width > 0) {
        const dx = (target.x - (rect.left + rect.width / 2)) / Math.max(window.innerWidth / 2, 1);
        const dy = (target.y - (rect.top + rect.height * 0.15)) / Math.max(window.innerHeight / 2, 1);
        yaw = THREE.MathUtils.clamp(dx, -1, 1) * MAX_TURN - rig.root.rotation.y * 0.6;
        pitch = THREE.MathUtils.clamp(dy, -1, 1) * MAX_TURN * 0.5;
      }
      if (mood === "walk" || mood === "cheer" || mood === "look" || mood === "fax") yaw = pitch = 0;
      const g = gaze.current;
      const k = reduced ? 1 : Math.min(1, dt * 5);
      g.yaw += (THREE.MathUtils.clamp(yaw, -MAX_TURN, MAX_TURN) - g.yaw) * k;
      g.pitch += (pitch - g.pitch) * k;
      turn(b.Neck, g.yaw * 0.4, g.pitch * 0.4);
      turn(b.Head, g.yaw * 0.6, g.pitch * 0.6);
    }

    // accessories follow the head / neck, without their scale
    const follow = (holder: THREE.Group | null, bone: THREE.Object3D | undefined) => {
      if (!holder || !bone) return;
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      bone.matrixWorld.decompose(p, q, s);
      holder.position.copy(p);
      holder.quaternion.copy(q);
    };
    follow(hat.current, b.Head);
    follow(neck.current, b.Neck);

    // framed on the 3rd frame: by then the clip has posed her (the bind pose box is off)
    frames.current++;
    if (frames.current === 3) {
      frameCamera(camera as THREE.PerspectiveCamera, rig.root);
      onReady?.();
    }
  });

  return (
    <>
      <primitive object={rig.root} />
      {/* the high desk: a top, and a stem whose height (scale y) is fitted to her each frame */}
      <group ref={desk} visible={false}>
        <mesh position={[0, -0.018, 0]}>
          <boxGeometry args={[0.46, 0.03, 0.34]} />
          <meshStandardMaterial color={dark ? "#5B4636" : "#8A6A4F"} roughness={0.7} />
        </mesh>
        <group>
          <mesh position={[0, -0.5, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 1, 12]} />
            <meshStandardMaterial color="#3A4048" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, -1, 0]}>
            <cylinderGeometry args={[0.13, 0.15, 0.02, 24]} />
            <meshStandardMaterial color="#3A4048" metalness={0.5} roughness={0.4} />
          </mesh>
        </group>
      </group>
      <group ref={laptop} visible={false} scale={0.92}>
        <Laptop3D typing={mood === "typing" && !reduced} dark={!!dark} />
      </group>
      {prof ? (
        <group ref={fax} visible={false}>
          <FaxMachine dark={!!dark} />
        </group>
      ) : (
        <>
          <group ref={hat}>
            <MishkaAccessory3D accessory={look.accessory} at="head" />
          </group>
          <group ref={neck}>
            <MishkaAccessory3D accessory={look.accessory} at="neck" />
          </group>
        </>
      )}
    </>
  );
}

/** The fax on its small cabinet, where the hands of the `fax` clip go (metres, in front of him). */
function FaxMachine({ dark }: { dark: boolean }) {
  const box = (position: [number, number, number], size: [number, number, number], color: string, tilt = 0) => (
    <mesh position={position} rotation={[tilt, 0, 0]}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </mesh>
  );
  return (
    <group position={[0.12, 0, 0.95]}>
      {box([0, 0.4, 0], [0.56, 0.8, 0.36], dark ? "#5B4636" : "#8A6A4F")}
      {box([0, 0.87, 0], [0.48, 0.14, 0.32], "#DDE4EA")}
      {box([0, 0.945, -0.06], [0.42, 0.02, 0.14], "#34404C", 0.2)}
      {box([0, 1.0, 0.12], [0.3, 0.2, 0.006], "#FFFFFF", -0.35)}
    </group>
  );
}

class Boundary extends Component<{ onError?: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Loads her files ahead of time (AppShell, once the app is idle), so she shows up without a hitch. */
export function preloadMishka(look: MishkaLook) {
  const url = MISHKA_FILES[resolveOutfit(look, MISHKA_AVAILABLE)];
  if (url) useGLTF.preload(url, false);
  useGLTF.preload(MISHKA_ANIMS, false);
}

export default function Mishka3D(props: Props) {
  const { look, prof, size, onError } = props;
  // hors de l'écran, plus aucune image calculée : la page défile sans à-coups
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const url = prof ? PROF_FILE : MISHKA_FILES[resolveOutfit(look, MISHKA_AVAILABLE)] ?? MISHKA_FILES.sweat!;
  return (
    <div ref={box} style={{ width: Math.round(size * 0.7), height: size }}>
      <Boundary onError={onError}>
        <Canvas
          frameloop={visible ? "always" : "never"}
          dpr={[1, 1.75]}
          resize={{ offsetSize: true }}
          camera={{ position: [0, 1, 6], fov: 20 }}
          gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
          style={{ width: "100%", height: "100%", pointerEvents: "none" }}
          onCreated={({ gl }) => {
            gl.setClearColor(0x000000, 0);
            gl.domElement.addEventListener("webglcontextlost", () => onError?.(), { once: true });
          }}
          aria-hidden="true"
        >
          <hemisphereLight args={["#FFF6EC", "#5A4A40", 1.5]} />
          <directionalLight position={[1.5, 3, 4]} intensity={1.9} color="#FFF1DE" />
          <directionalLight position={[-3, 1.5, 1]} intensity={0.6} color="#D6EBFF" />
          <Suspense fallback={null}>
            <Figure {...props} url={url} />
          </Suspense>
        </Canvas>
      </Boundary>
    </div>
  );
}
