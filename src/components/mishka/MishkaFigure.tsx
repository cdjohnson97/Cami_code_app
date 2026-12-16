"use client";

import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useResolvedTheme } from "@/lib/theme";
import { MISHKA_READY, MISHKA_STILL, PROF_STILL } from "@/lib/mishkaAssets";
import { detectWebgl } from "../Mascot";
import type { MishkaMood } from "./Mishka3D";

const Mishka3D = lazy(() => import("./Mishka3D"));
const noSubscribe = () => () => {};

/**
 * Mishka posée dans un cadre (annonce de mise à jour, carte « Quoi de neuf ») : en 3D avec sa
 * tenue, ou son image fixe en mouvement réduit, sans WebGL ou si la 3D échoue.
 * Avec `prof`, c'est le Professeur (commentaires reçus par l'élève, accueil enseignant).
 */
export function MishkaFigure({ mood, size, reduced, prof = false, facing, onReady }: { mood: MishkaMood; size: number; reduced: boolean; prof?: boolean; facing?: -1 | 1; /** Le personnage est à l'écran (3D chargée, ou image fixe). */ onReady?: () => void }) {
  const look = useAppStore((s) => s.mishkaLook);
  const theme = useAppStore((s) => s.theme);
  const dark = useResolvedTheme(theme) === "dark";
  const webgl = useSyncExternalStore(noSubscribe, detectWebgl, () => false);
  const [failed, setFailed] = useState(false);
  const still = reduced || !webgl || failed || !MISHKA_READY;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={prof ? PROF_STILL : MISHKA_STILL} alt="" className="h-full w-full object-contain" onLoad={still ? onReady : undefined} />
  );
  return (
    // le pantalon noir du Professeur se perdait sur le fond sombre : un halo clair derrière lui
    <div style={{ width: Math.round(size * 0.7), height: size, background: prof && dark ? "radial-gradient(closest-side, rgba(150, 190, 230, 0.34), transparent)" : undefined }} aria-hidden="true">
      {still ? img : (
        <Suspense fallback={img}>
          <Mishka3D prof={prof} facing={facing} look={look} mood={mood} size={size} reduced={reduced} dark={dark} onReady={onReady} onError={() => setFailed(true)} />
        </Suspense>
      )}
    </div>
  );
}
