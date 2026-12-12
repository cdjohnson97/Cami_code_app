"use client";

import { lazy, Suspense, useState, useSyncExternalStore } from "react";
import { useAppStore } from "@/store/useAppStore";
import { useResolvedTheme } from "@/lib/theme";
import { MISHKA_READY, MISHKA_STILL } from "@/lib/mishkaAssets";
import { detectWebgl } from "../Mascot";
import type { MishkaMood } from "./Mishka3D";

const Mishka3D = lazy(() => import("./Mishka3D"));
const noSubscribe = () => () => {};

/**
 * Mishka posée dans un cadre (annonce de mise à jour, carte « Quoi de neuf ») : en 3D avec sa
 * tenue, ou son image fixe en mouvement réduit, sans WebGL ou si la 3D échoue.
 */
export function MishkaFigure({ mood, size, reduced }: { mood: MishkaMood; size: number; reduced: boolean }) {
  const look = useAppStore((s) => s.mishkaLook);
  const theme = useAppStore((s) => s.theme);
  const dark = useResolvedTheme(theme) === "dark";
  const webgl = useSyncExternalStore(noSubscribe, detectWebgl, () => false);
  const [failed, setFailed] = useState(false);
  const still = reduced || !webgl || failed || !MISHKA_READY;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={MISHKA_STILL} alt="" className="h-full w-full object-contain" />
  );
  return (
    <div style={{ width: Math.round(size * 0.7), height: size }} aria-hidden="true">
      {still ? img : (
        <Suspense fallback={img}>
          <Mishka3D look={look} mood={mood} size={size} reduced={reduced} dark={dark} onError={() => setFailed(true)} />
        </Suspense>
      )}
    </div>
  );
}
