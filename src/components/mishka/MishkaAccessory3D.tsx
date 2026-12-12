"use client";

// Mishka's accessories, simple three.js shapes put on top of any outfit. Each is drawn in the
// frame of the bone it follows (Mixamo: Y up along the bone, Z forward), in metres.
// "dore" is not a shape: Mishka3D gives her clothes golden glints.
import type { MishkaAccessoryId } from "@/lib/mishka";

const CONGO = ["#009543", "#FBDE4A", "#DC241F"]; // green, yellow, red

export function MishkaAccessory3D({ accessory, at }: { accessory: MishkaAccessoryId; at: "head" | "neck" }) {
  if (at === "head") {
    if (accessory === "casquette")
      return (
        <group position={[0, 0.27, 0.02]} rotation={[-0.12, 0, 0]}>
          <mesh scale={[1.25, 0.62, 1.2]}>
            <sphereGeometry args={[0.135, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#014F86" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.005, 0.16]} rotation={[0.12, 0, 0]} scale={[1.1, 1, 0.8]}>
            <cylinderGeometry args={[0.1, 0.1, 0.012, 24, 1, false, -Math.PI / 2, Math.PI]} />
            <meshStandardMaterial color="#013A63" roughness={0.7} />
          </mesh>
        </group>
      );
    if (accessory === "bonnet")
      return (
        <group position={[0, 0.25, 0]}>
          <mesh scale={[1.3, 0.85, 1.25]}>
            <sphereGeometry args={[0.14, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#C0392B" roughness={0.95} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} scale={[1.3, 1.25, 1]}>
            <torusGeometry args={[0.14, 0.022, 10, 32]} />
            <meshStandardMaterial color="#F4F1EA" roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.13, 0]}>
            <sphereGeometry args={[0.035, 12, 10]} />
            <meshStandardMaterial color="#F4F1EA" roughness={1} />
          </mesh>
        </group>
      );
    if (accessory === "casque")
      return (
        <group position={[0, 0.12, 0]}>
          <mesh scale={[1.12, 1.15, 1]}>
            <torusGeometry args={[0.16, 0.014, 10, 40, Math.PI]} />
            <meshStandardMaterial color="#20262E" roughness={0.4} metalness={0.4} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * 0.18, -0.01, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.05, 0.05, 0.035, 24]} />
              <meshStandardMaterial color="#014F86" roughness={0.45} metalness={0.3} />
            </mesh>
          ))}
        </group>
      );
    return null;
  }
  if (accessory === "foulard")
    return (
      <group position={[0, 0.02, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.075, 0.02, 10, 28]} />
          <meshStandardMaterial color="#E67E22" roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.04, 0.07]} rotation={[0.35, 0, Math.PI]}>
          <coneGeometry args={[0.05, 0.08, 3]} />
          <meshStandardMaterial color="#8E44AD" roughness={0.8} />
        </mesh>
      </group>
    );
  if (accessory === "echarpe")
    return (
      <group position={[0, 0.01, 0]}>
        {CONGO.map((c, i) => (
          <mesh key={c} position={[0, 0.02 - i * 0.022, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.085, 0.013, 8, 28]} />
            <meshStandardMaterial color={c} roughness={0.9} />
          </mesh>
        ))}
        <mesh position={[0.05, -0.12, 0.08]} rotation={[0.1, 0, 0.1]}>
          <boxGeometry args={[0.045, 0.2, 0.015]} />
          <meshStandardMaterial color={CONGO[0]} roughness={0.9} />
        </mesh>
      </group>
    );
  return null;
}
