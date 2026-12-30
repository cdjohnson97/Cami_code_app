"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mascot } from "@/components/Mascot";
import { newsBadgeLabel, useClassNews, type ClassNews } from "./useClassNews";

// Sur l'accueil de l'élève qui a une classe (2026-12-15) : une carte « Ma classe » avec le nombre de
// nouveautés et le bouton vers son espace classe, et, une fois par visite, une fenêtre qui montre les
// nouveaux devoirs, annonces et badges.

const SHOWN_KEY = "cami_class_news_shown";

function line(n: number, one: string, many: string) {
  return n ? `${n} ${n > 1 ? many : one}` : null;
}

/** Ordinateur seulement (demande de l'utilisateur) : sur téléphone, « Ma classe » est dans le menu. La fenêtre des nouveautés, elle, vient partout. */
export function ClassHomeCard() {
  const news = useClassNews();
  if (!news?.classId) return null;
  const c = news.counts ?? { devoirs: 0, annonces: 0, badges: 0, messages: 0 };
  const parts = [line(c.devoirs, "nouveau devoir", "nouveaux devoirs"), line(c.annonces, "annonce", "annonces"), line(c.messages, "message", "messages"), line(c.badges, "badge reçu", "badges reçus")].filter(Boolean);
  return (
    <>
      <motion.a
        href="/eleve"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ y: -2 }}
        className="relative hidden items-center gap-3 rounded-(--radius) border px-4 py-3 no-underline md:flex"
        style={{ borderColor: "var(--accent-soft)", background: "var(--paper)", color: "var(--ink)" }}
      >
        <span aria-hidden className="flex h-11 w-11 flex-none items-center justify-center rounded-[12px] text-[22px]" style={{ background: "var(--accent-soft)" }}>🏫</span>
        <span className="min-w-0 flex-1">
          <b className="block text-[15px]">Ma classe : {news.className}</b>
          <span className="block text-[13px]" style={{ color: parts.length ? "var(--accent)" : "var(--ink-soft)" }}>
            {parts.length ? parts.join(" · ") : "Devoirs, examens, discussion et annonces de ta classe."}
          </span>
          {news.defi && (
            <span className="mt-0.5 block text-[13px] font-semibold" style={{ color: "#B7791F" }}>
              🏆 Défi de la semaine : {news.defi.title}
            </span>
          )}
        </span>
        <span className="flex-none rounded-full px-3 py-1.5 text-[13px] font-semibold" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
          Mon espace classe
        </span>
        {news.total > 0 && (
          <span aria-label={`${news.total} nouveautés`} className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[12px] font-bold text-white" style={{ background: "#E5484D" }}>
            {newsBadgeLabel(news.total)}
          </span>
        )}
      </motion.a>
      <ClassNewsPopup news={news} />
    </>
  );
}

function ClassNewsPopup({ news }: { news: ClassNews }) {
  const [open, setOpen] = useState(false);
  const c = news.counts;
  const worth = !!c && c.devoirs + c.annonces + c.badges > 0;
  useEffect(() => {
    if (!worth || sessionStorage.getItem(SHOWN_KEY)) return;
    // La clé est posée à l'ouverture (pas avant) : sinon le double effet du mode strict la posait puis annulait l'ouverture.
    const t = window.setTimeout(() => {
      sessionStorage.setItem(SHOWN_KEY, "1");
      setOpen(true);
    }, 700);
    return () => window.clearTimeout(t);
  }, [worth]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="Fermer" className="absolute inset-0 cursor-default" style={{ background: "rgba(5,20,40,.45)" }} onClick={() => setOpen(false)} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="class-news-title"
            initial={{ y: 30, scale: 0.97 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl p-5 shadow-2xl"
            style={{ background: "var(--paper)", color: "var(--ink)" }}
          >
            <div className="flex items-center gap-3">
              <Mascot size={58} mood="wave" />
              <div>
                <p className="m-0 text-[12.5px] font-semibold" style={{ color: "var(--accent)" }}>{news.className}</p>
                <h2 id="class-news-title" className="m-0 text-[20px]">Du nouveau dans ta classe !</h2>
              </div>
            </div>
            {!!news.devoirs?.length && (
              <Section title="📚 Devoirs et examens">
                {news.devoirs.map((d) => (
                  <li key={d.id}>
                    <b>{d.exam ? "📝 " : ""}{d.title}</b>
                    <span className="block text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{d.count} exercice{d.count > 1 ? "s" : ""} · {d.when}</span>
                  </li>
                ))}
              </Section>
            )}
            {!!news.annonces?.length && (
              <Section title="📣 Annonces">
                {news.annonces.map((a) => (
                  <li key={a.id}>
                    <b>{a.title}</b>
                    <span className="line-clamp-2 block text-[12.5px]" style={{ color: "var(--ink-soft)" }}>{a.content}</span>
                  </li>
                ))}
              </Section>
            )}
            {!!news.badges?.length && (
              <Section title="🏅 Badges reçus">
                {news.badges.map((b) => (
                  <li key={b.id}>
                    <span className="mr-1 text-[18px]">{b.icon}</span> <b>{b.name}</b>
                  </li>
                ))}
              </Section>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>Plus tard</button>
              <Link href={`/eleve/${news.counts?.devoirs ? "devoirs" : news.counts?.annonces ? "annonces" : "badges"}`} className="btn-primary btn-sm no-underline">Voir mon espace classe</Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <p className="m-0 mb-1.5 text-[13.5px] font-semibold">{title}</p>
      <ul className="m-0 flex list-none flex-col gap-2 rounded-xl p-3 text-[14px]" style={{ background: "var(--bg-soft)" }}>
        {children}
      </ul>
    </div>
  );
}

/** Le lien « Ma classe » du menu, avec la pastille de nouveautés. */
export function ClassMenuLink() {
  const news = useClassNews();
  if (!news?.classId) return null;
  return (
    <Link href="/eleve" className="flex w-full items-center gap-2.5 rounded-[9px] px-2 py-2 text-left text-[14.5px] font-semibold no-underline" style={{ color: "var(--accent)", background: "var(--accent-soft)" }}>
      <span className="w-5 text-center">🏫</span>
      <span className="flex-1">Ma classe</span>
      {news.total > 0 && (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11.5px] font-bold text-white" style={{ background: "#E5484D" }} aria-label={`${news.total} nouveautés`}>
          {newsBadgeLabel(news.total)}
        </span>
      )}
    </Link>
  );
}
