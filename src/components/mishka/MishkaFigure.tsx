"use client";

import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useResolvedTheme } from "@/lib/theme";
import { MISHKA_READY, MISHKA_STILL, PROF_STILL } from "@/lib/mishkaAssets";
import { detectWebgl } from "../Mascot";
import type { MishkaLook } from "@/lib/mishka";
import type { MishkaMood } from "./Mishka3D";

const Mishka3D = lazy(() => import("./Mishka3D"));
const noSubscribe = () => () => {};

/**
 * Mishka posée dans un cadre (annonce de mise à jour, carte « Quoi de neuf ») : en 3D avec sa
 * tenue, ou son image fixe en mouvement réduit, sans WebGL ou si la 3D échoue.
 * Avec `prof`, c'est le Professeur (commentaires reçus par l'élève, accueil enseignant).
 */
export function MishkaFigure({ mood, size, reduced, prof = false, facing, onReady, look: forced }: { mood: MishkaMood; size: number; reduced: boolean; prof?: boolean; facing?: -1 | 1; /** Une tenue imposée (sinon celle de l'atelier). */ look?: MishkaLook; /** Le personnage est à l'écran (3D chargée, ou image fixe). */ onReady?: () => void }) {
  const chosen = useAppStore((s) => s.mishkaLook);
  const look = forced ?? chosen;
  const theme = useAppStore((s) => s.theme);
  const dark = useResolvedTheme(theme) === "dark";
  const webgl = useSyncExternalStore(noSubscribe, detectWebgl, () => false);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(false); // la 3D est dessinée
  const still = reduced || !webgl || failed || !MISHKA_READY;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={prof ? PROF_STILL : MISHKA_STILL} alt="" className="h-full w-full object-contain" onLoad={still ? onReady : undefined} />
  );
  return (
    // le pantalon noir du Professeur se perdait sur le fond sombre : un halo clair derrière lui
    <div className="relative" style={{ width: Math.round(size * 0.7), height: size, background: prof && dark ? "radial-gradient(closest-side, rgba(150, 190, 230, 0.34), transparent)" : undefined }} aria-hidden="true">
      {still ? img : (
        <>
        {/* 5 Mo à charger : sa photo tient la place du Professeur en attendant (Mishka, elle, a plusieurs tenues) */}
        {prof && !shown && <div className="absolute inset-0">{img}</div>}
        <Suspense fallback={prof ? null : img}>
          <Mishka3D prof={prof} facing={facing} look={look} mood={mood} size={size} reduced={reduced} dark={dark} onReady={() => { setShown(true); onReady?.(); }} onError={() => setFailed(true)} />
        </Suspense>
        </>
      )}
    </div>
  );
}
