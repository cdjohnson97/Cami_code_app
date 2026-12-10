"use client";

// What Kya wears, in 3D. Two parts: what sits on the head (in the head group's coordinates: the
// head is a 1.5 × 1.2 × 1.0 box centred on 0, eyes at (±0.3, 0.12, 0.48), ears at ±0.79) and what
// sits on the body (root coordinates: body centred at (0, -0.3), 0.94 × 0.9 × 0.7).
import { useMemo } from "react";
import * as THREE from "three";
import type { OutfitId } from "@/lib/kyaLook";

const RED = "#E63946";
const GOLD = "#F2C230";
const INK = "#1F2937";

/** A wax print (orange background, green and yellow motifs), drawn once into a texture. */
export function useWaxTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "#E8772E";
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        const cx = x * 32 + (y % 2 ? 16 : 0) + 16;
        const cy = y * 32 + 16;
        g.fillStyle = "#1B7F4B";
        g.beginPath();
        g.arc(cx, cy, 11, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#F7D046";
        g.beginPath();
        g.arc(cx, cy, 6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#7A1F2B";
        g.beginPath();
        g.arc(cx, cy, 2.5, 0, Math.PI * 2);
        g.fill();
      }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}

export function OutfitHead({ outfit }: { outfit: OutfitId }) {
  const wax = useWaxTexture();
  switch (outfit) {
    case "casquette":
      return (
        <group position={[0, 0.5, 0]}>
          <mesh scale={[1.08, 0.62, 0.8]}>
            <sphereGeometry args={[0.72, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={RED} roughness={0.55} side={THREE.DoubleSide} />
          </mesh>
          {/* visor */}
          <mesh position={[0, 0.02, 0.62]} rotation={[0.18, 0, 0]} scale={[1, 0.08, 0.7]}>
            <cylinderGeometry args={[0.5, 0.5, 1, 32, 1, false, -Math.PI / 2, Math.PI]} />
            <meshStandardMaterial color={RED} roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.45, 0]}>
            <sphereGeometry args={[0.07, 12, 12]} />
            <meshStandardMaterial color="#FFFFFF" />
          </mesh>
        </group>
      );
    case "lunettes":
      return (
        <group position={[0, 0.12, 0.66]}>
          {[-0.3, 0.3].map((x) => (
            <mesh key={x} position={[x, 0, 0]}>
              <torusGeometry args={[0.22, 0.035, 12, 36]} />
              <meshStandardMaterial color={INK} roughness={0.35} metalness={0.3} />
            </mesh>
          ))}
          <mesh position={[0, 0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.025, 0.025, 0.18, 8]} />
            <meshStandardMaterial color={INK} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.56, 0.02, -0.25]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.022, 0.022, 0.5, 8]} />
              <meshStandardMaterial color={INK} />
            </mesh>
          ))}
        </group>
      );
    case "casque":
      return (
        <group>
          <mesh position={[0, 0.08, 0]} scale={[1, 0.86, 1]}>
            <torusGeometry args={[0.86, 0.06, 12, 40, Math.PI]} />
            <meshStandardMaterial color={INK} roughness={0.4} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.86, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <mesh>
                <cylinderGeometry args={[0.24, 0.24, 0.2, 24]} />
                <meshStandardMaterial color={INK} roughness={0.4} />
              </mesh>
              <mesh position={[0, s * 0.105, 0]}>
                <cylinderGeometry args={[0.15, 0.15, 0.02, 24]} />
                <meshStandardMaterial color={RED} emissive={RED} emissiveIntensity={0.25} />
              </mesh>
            </group>
          ))}
        </group>
      );
    case "foulard":
      return (
        <group position={[0, 0.34, -0.02]}>
          <mesh scale={[1.06, 0.62, 0.78]}>
            <sphereGeometry args={[0.8, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial map={wax} roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
          {/* the knot, on top */}
          <mesh position={[0.18, 0.5, 0.08]} rotation={[0, 0, -0.6]} scale={[1.3, 0.7, 0.8]}>
            <sphereGeometry args={[0.17, 16, 12]} />
            <meshStandardMaterial map={wax} roughness={0.8} />
          </mesh>
          <mesh position={[-0.12, 0.52, 0.06]} rotation={[0, 0, 0.7]} scale={[1.3, 0.7, 0.8]}>
            <sphereGeometry args={[0.15, 16, 12]} />
            <meshStandardMaterial map={wax} roughness={0.8} />
          </mesh>
        </group>
      );
    case "couronne":
      return (
        <group position={[0, 0.68, 0]}>
          <mesh>
            <cylinderGeometry args={[0.42, 0.42, 0.2, 28, 1, true]} />
            <meshStandardMaterial color={GOLD} metalness={0.65} roughness={0.25} side={THREE.DoubleSide} />
          </mesh>
          {[0, 1, 2, 3, 4].map((k) => {
            const a = (k / 5) * Math.PI * 2;
            return (
              <mesh key={k} position={[Math.sin(a) * 0.4, 0.18, Math.cos(a) * 0.4]}>
                <coneGeometry args={[0.08, 0.2, 10]} />
                <meshStandardMaterial color={GOLD} metalness={0.65} roughness={0.25} />
              </mesh>
            );
          })}
          <mesh position={[0, 0, 0.42]}>
            <sphereGeometry args={[0.055, 12, 12]} />
            <meshStandardMaterial color={RED} emissive={RED} emissiveIntensity={0.3} />
          </mesh>
        </group>
      );
    case "toque":
      return (
        <group position={[0, 0.66, 0]}>
          <mesh>
            <cylinderGeometry args={[0.46, 0.5, 0.22, 28]} />
            <meshStandardMaterial color={INK} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.13, 0]} rotation={[0, Math.PI / 4, 0]}>
            <boxGeometry args={[1.05, 0.05, 1.05]} />
            <meshStandardMaterial color={INK} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.17, 0]}>
            <sphereGeometry args={[0.05, 10, 10]} />
            <meshStandardMaterial color={GOLD} metalness={0.5} />
          </mesh>
          {/* the tassel */}
          <mesh position={[0.5, -0.02, 0.32]}>
            <cylinderGeometry args={[0.025, 0.05, 0.32, 8]} />
            <meshStandardMaterial color={GOLD} metalness={0.4} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}

export function OutfitBody({ outfit }: { outfit: OutfitId }) {
  switch (outfit) {
    case "noeud":
      return (
        <group position={[0, -0.13, 0.4]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.13, 0, 0]} rotation={[0, 0, (s * Math.PI) / 2]}>
              <coneGeometry args={[0.11, 0.24, 4]} />
              <meshStandardMaterial color={RED} roughness={0.5} />
            </mesh>
          ))}
          <mesh>
            <sphereGeometry args={[0.065, 12, 12]} />
            <meshStandardMaterial color={RED} roughness={0.5} />
          </mesh>
        </group>
      );
    case "cape":
      return (
        <group position={[0, -0.12, -0.36]} rotation={[0.14, 0, 0]}>
          <mesh position={[0, -0.55, 0]}>
            <boxGeometry args={[1.12, 1.25, 0.04]} />
            <meshStandardMaterial color={RED} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.04, 0.2]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.06, 0.06, 0.9, 12]} />
            <meshStandardMaterial color={GOLD} metalness={0.5} roughness={0.3} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
}
