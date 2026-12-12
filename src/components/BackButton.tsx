"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { pathFor } from "@/lib/routes";

/**
 * Flèche « ← Retour » en haut de chaque page (sauf l'accueil) : revient à la page d'avant dans
 * l'app (comme le bouton Retour du navigateur), ou à l'accueil si on est arrivé directement ici
 * (lien partagé, favori, nouvel onglet) — jamais vers un autre site.
 */
export function BackButton() {
  const route = useAppStore((s) => s.route);
  const goTo = useAppStore((s) => s.goTo);
  const path = pathFor(route);
  // Les pages traversées dans cet onglet : un retour (la page d'avant revient) dépile.
  const trail = useRef<string[]>([]);
  useEffect(() => {
    const t = trail.current;
    if (t[t.length - 1] === path) return;
    if (t[t.length - 2] === path) t.pop();
    else t.push(path);
  }, [path]);
  if (route.view === "home") return null;
  return (
    <motion.button
      type="button"
      whileHover={{ x: -3 }}
      whileTap={{ scale: 0.95 }}
      onClick={() => (trail.current.length > 1 ? window.history.back() : goTo("home"))}
      className="mb-4 -ml-1 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13.5px] font-semibold"
      style={{ color: "var(--ink-soft)", background: "var(--paper)", border: "1px solid var(--line)", boxShadow: "var(--shadow)" }}
      aria-label="Retour à la page précédente"
    >
      <span aria-hidden="true" className="text-[16px] leading-none">←</span> Retour
    </motion.button>
  );
}
