"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Icon } from "@/components/staff/icons";

// La cloche des notifications (2026-12-16), la même pour le ou la prof (TeacherBell) et l'élève (StudentBell) : un petit
// bouton avec le nombre de nouveautés, et une liste au clic. Ce qui a été vu est retenu sur l'appareil (`storageKey`).

export type BellItem = { key: string; icon: string; bg: string; text: string; at: number; href?: string; onPick?: () => void };

function ago(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60_000));
  return m < 1 ? "à l’instant" : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} j`;
}

/** Rendu seulement dans le navigateur (lit localStorage au montage). */
export function NotifBell({ items, now, storageKey, empty, className = "" }: { items: BellItem[] | null; now: number; storageKey: string; empty: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  });
  const [fresh, setFresh] = useState<string[]>([]); // pas encore vues au moment de l'ouverture : elles gardent un point
  const [place, setPlace] = useState<CSSProperties>({});
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = items ?? [];
  const unseen = open ? 0 : list.filter((n) => !seen.includes(n.key)).length;

  function toggle() {
    if (open) return setOpen(false);
    const r = button.current!.getBoundingClientRect();
    const w = document.documentElement.clientWidth;
    // Téléphone : toute la largeur. Sinon, 380 px calés sous la cloche, sans sortir de l'écran.
    setPlace(w < 640 ? { top: r.bottom + 10, left: 12, right: 12 } : { top: r.bottom + 10, width: 380, left: Math.max(12, Math.min(r.right - 380, w - 392)) });
    setFresh(list.filter((n) => !seen.includes(n.key)).map((n) => n.key));
    setOpen(true);
  }

  // Liste ouverte = tout est vu. On ne garde que ce qui existe encore : un·e élève qui se débloque puis se
  // rebloque redevient une nouveauté.
  const keys = list.map((n) => n.key).join("\n");
  useEffect(() => {
    if (!open) return;
    const all = keys ? keys.split("\n") : [];
    setSeen(all); // eslint-disable-line react-hooks/set-state-in-effect -- « vu » suit l'ouverture et les arrivées pendant qu'elle est ouverte
    try {
      localStorage.setItem(storageKey, JSON.stringify(all));
    } catch {
      // stockage refusé : le nombre reviendra au prochain chargement
    }
  }, [open, keys, storageKey]);

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const away = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const close = () => setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const row = "flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left text-[14px] no-underline hover:bg-[var(--bg-soft)]";
  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={unseen ? `Notifications : ${unseen} nouvelle${unseen > 1 ? "s" : ""}` : "Notifications"}
        title="Notifications"
        className={`relative flex h-9 w-9 flex-none items-center justify-center rounded-full border transition-colors hover:border-[var(--accent)] ${className}`}
        style={{ borderColor: open ? "var(--accent)" : "var(--line-strong)", color: open ? "var(--accent)" : "var(--ink-soft)", background: "var(--paper)" }}
      >
        <Icon name="bell" size={17} />
        <AnimatePresence>
          {unseen > 0 && (
            <motion.span key={unseen} initial={{ scale: 0.4 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums" style={{ background: "#D6333A", color: "#fff" }}>
              {unseen > 99 ? "99+" : unseen}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      {/* Dans <body> : le flou de la barre du haut décalerait un élément `fixed`. */}
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={panel}
              tabIndex={-1}
              role="dialog"
              aria-label="Notifications"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="fixed z-[170] overflow-hidden rounded-2xl border outline-none"
              style={{ ...place, background: "var(--paper)", borderColor: "var(--line)", boxShadow: "0 18px 50px rgba(0, 0, 0, 0.22)", color: "var(--ink)" }}
            >
              <p className="m-0 border-b px-4 py-3 text-[15px] font-semibold" style={{ borderColor: "var(--line)" }}>Notifications</p>
              {!list.length ? (
                <p className="m-0 px-4 py-5 text-[14px]" style={{ color: "var(--ink-soft)" }}>{items ? empty : "Chargement…"}</p>
              ) : (
                <ul className="m-0 flex max-h-[min(60vh,420px)] list-none flex-col gap-0.5 overflow-y-auto p-2 [scrollbar-width:thin]">
                  {list.slice(0, 30).map((n) => {
                    const isNew = fresh.includes(n.key);
                    const body = (
                      <>
                        <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full text-[15px]" style={{ background: n.bg }} aria-hidden>{n.icon}</span>
                        <span className={`min-w-0 flex-1 break-words ${isNew ? "font-semibold" : ""}`}>{n.text}</span>
                        <span className="flex-none text-[12px]" style={{ color: "var(--ink-soft)" }}>{ago(now - n.at)}</span>
                        {isNew && <span className="h-2 w-2 flex-none rounded-full" style={{ background: "#D6333A" }} role="img" aria-label="nouvelle" />}
                      </>
                    );
                    const pick = () => {
                      setOpen(false);
                      n.onPick?.();
                    };
                    return (
                      <li key={n.key}>
                        {n.href ? (
                          <Link href={n.href} onClick={pick} className={row} style={{ color: "var(--ink)" }}>{body}</Link>
                        ) : (
                          <button type="button" onClick={pick} className={row}>{body}</button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
