"use client";

import { apiFetch } from "@/lib/api";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { cloudEnabled } from "@/lib/cloud/config";
import { useAuthStore } from "@/store/useAuthStore";
import type { PresenceView } from "@/lib/app/presence";
import { AppLink } from "./AppLink";

// « En ce moment dans VS Code » : l'élève voit sur le site qu'une séance de l'extension est en cours
// (ou quand était la dernière). Pendant une séance en direct, la progression du compte est relue
// (événement `cami-repull`, voir CloudSync) : ce qui est réussi dans VS Code apparaît ici aussi.

const POLL_MS = 60_000;

function ago(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "hier" : `il y a ${d} jours`;
}

export function VscodePresence({ compact = false }: { compact?: boolean }) {
  const user = useAuthStore((s) => s.user);
  const [p, setP] = useState<PresenceView | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const lastSeen = useRef<number | null>(null);

  useEffect(() => {
    if (!cloudEnabled || !user) return;
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const res = await apiFetch("/api/app/presence", { cache: "no-store" });
        if (!res.ok || stop) return;
        const v = ((await res.json()) as { vscode: PresenceView | null }).vscode;
        setP(v);
        setNow(Date.now());
        // VS Code a bougé depuis la dernière lecture : on récupère ce qui y a été réussi.
        if (v && lastSeen.current !== null && v.seenAt > lastSeen.current) window.dispatchEvent(new Event("cami-repull"));
        lastSeen.current = v?.seenAt ?? 0;
      } catch {
        // hors ligne
      }
    };
    void load();
    const t = window.setInterval(load, POLL_MS);
    const onVisible = () => !document.hidden && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user]);

  if (!p) return null;
  const title = p.exerciseTitle ? `« ${p.exerciseTitle} »` : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`flex items-center gap-3 rounded-(--radius) border ${compact ? "px-3.5 py-2.5" : "px-4 py-3"}`}
      style={{ background: "var(--paper)", borderColor: p.live ? "color-mix(in srgb, #23a55a 55%, var(--line))" : "var(--line)" }}
      role="status"
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[18px]" style={{ background: "color-mix(in srgb, #007ACC 16%, var(--paper))" }} aria-hidden="true">
        💻
        {p.live && (
          <span className="absolute -right-0.5 -top-0.5 flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70" style={{ background: "#23a55a" }} />
            <span className="relative inline-flex h-3 w-3 rounded-full" style={{ background: "#23a55a", boxShadow: "0 0 0 2px var(--paper)" }} />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1 text-[14px] leading-snug">
        <b>{p.live ? "En ce moment dans VS Code" : "Ta dernière séance dans VS Code"}</b>
        <span className="block truncate" style={{ color: "var(--ink-soft)" }}>
          {p.live
            ? title ? `Tu travailles sur ${title}. Tes réussites arrivent ici toutes seules.` : "L’extension KyaCode est ouverte. Tes réussites arrivent ici toutes seules."
            : `${ago(now - p.seenAt)}${title ? `, sur ${title}` : ""}`}
        </span>
      </div>
      {!compact && (
        <AppLink to="guide" className="shrink-0 text-[13px] font-semibold underline" style={{ color: "var(--accent)" }}>
          Guide VS Code
        </AppLink>
      )}
    </motion.div>
  );
}
