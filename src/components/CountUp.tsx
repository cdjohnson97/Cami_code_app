"use client";

import { useEffect } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";

/** Un nombre qui défile jusqu'à sa valeur (statistiques, accueil). */
export function CountUp({ to, delay = 0, suffix = "" }: { to: number; delay?: number; suffix?: string }) {
  const reduced = !!useReducedMotion();
  const value = useMotionValue(reduced ? to : 0);
  const shown = useTransform(value, (v) => `${Math.round(v)}${suffix}`);
  useEffect(() => {
    if (reduced) {
      value.set(to);
      return;
    }
    const run = animate(value, to, { duration: Math.min(1.6, 0.5 + to * 0.03), delay, ease: [0.16, 1, 0.3, 1] });
    return () => run.stop();
  }, [to, delay, reduced, value]);
  return <motion.span>{shown}</motion.span>;
}
