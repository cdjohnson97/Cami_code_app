"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { fold, rank, WORDS, type GlossaryLang, type GlossaryWord } from "@/lib/glossary";
import { cleanQuery } from "@/lib/glossaryOnline";
import { ALL_PARTS, findChapterEntry, isChapterUnlocked } from "@/lib/progress";
import { useAppStore } from "@/store/useAppStore";
import { highlightCode } from "@/lib/highlight";
import { PART_META } from "@/lib/partMeta";
import { AppLink } from "./AppLink";
import { GlossaryOnline } from "./GlossaryOnline";
import { Mascot } from "./Mascot";

/*
 * Le glossaire, comme le carnet de Kya : le mot du jour en haut, une recherche (sans tenir compte des
 * accents), un filtre par partie du cours, puis les mots rangés par lettre. Chaque mot qui a un exemple
 * l'ouvre sur place. Chaque mot mène à son chapitre et à ses voisins. Un mot absent se cherche en ligne (GlossaryOnline).
 */

const LANGS: Record<GlossaryLang, string> = { pseudo: "Pseudocode", python: "Python", sql: "SQL", html: "HTML", sh: "Terminal" };
const partOf = (id: string) => ALL_PARTS.find((p) => p.id === id)!;
const letterOf = (term: string) => fold(term[0] ?? "#").toUpperCase();

export function GlossaryPage() {
  const reduced = !!useReducedMotion();
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);

  const fq = fold(useDeferredValue(q).trim());
  const typed = cleanQuery(q);
  const items = useMemo(
    () =>
      WORDS.filter((g) => (!tag || g.part === tag) && (!fq || rank(g, fq) > 0)).sort(
        (a, b) => fold(a.term).localeCompare(fold(b.term)),
      ),
    [fq, tag],
  );
  const groups = useMemo(() => {
    const m = new Map<string, GlossaryWord[]>();
    for (const g of items) m.set(letterOf(g.term), [...(m.get(letterOf(g.term)) ?? []), g]);
    return [...m.entries()];
  }, [items]);

  // le mot du jour : change chaque jour, le même toute la journée
  const [today] = useState(() => WORDS[Math.floor(Date.now() / 86_400_000) % WORDS.length]);

  const jump = (letter: string) =>
    document.getElementById(`g-${letter}`)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });

  /** Un mot voisin : on enlève les filtres, et on y va dès que la liste entière est affichée. */
  const [target, setTarget] = useState<string | null>(null);
  const going = useRef<string | null>(null);
  const goToWord = (id: string) => {
    going.current = id;
    setQ("");
    setTag(null);
    setTarget(id);
  };
  useEffect(() => {
    const el = going.current && items.length === WORDS.length ? document.getElementById(`mot-${going.current}`) : null;
    if (!el) return;
    going.current = null;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  }, [items, target, reduced]);

  return (
    <div>
      <h1 className="m-0 mb-1 text-2xl">Glossaire</h1>
      <p className="mb-6 mt-0 text-[14.5px]" style={{ color: "var(--ink-soft)" }}>
        Les {WORDS.length} mots du parcours, expliqués simplement.
      </p>

      {/* ── Le mot du jour ───────────────────────────────────────────────────── */}
      {today && (
        <motion.aside
          aria-label="Le mot du jour"
          className="relative mb-7 flex items-start gap-4 overflow-hidden rounded-[22px] border px-5 py-4 md:px-6"
          style={{ background: "linear-gradient(120deg, var(--accent-soft), var(--paper) 80%)", borderColor: "var(--line)" }}
          initial={reduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 180, damping: 22 }}
        >
          <div className="shrink-0 pt-1">
            <Mascot mood="idea" size={58} />
          </div>
          <div className="min-w-0">
            <div className="text-[12.5px] font-semibold" style={{ color: "var(--accent)" }}>
              Le mot du jour
            </div>
            <div className="font-display text-[21px] font-semibold leading-tight">{today.term}</div>
            <div className="mt-1 text-[14px] leading-relaxed" style={{ color: "var(--ink-soft)" }} dangerouslySetInnerHTML={{ __html: today.def }} />
          </div>
        </motion.aside>
      )}

      {/* ── Chercher et filtrer ──────────────────────────────────────────────── */}
      <div className="mb-3 flex max-w-[720px] items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px]" style={{ color: "var(--ink-faint)" }}>
            🔍
          </span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Chercher un mot"
            placeholder="Chercher un mot, en français ou en anglais…"
            className="block w-full rounded-full border py-2.5 pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden text-[14.5px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            style={{ borderColor: "var(--line-strong)", background: "var(--paper)", color: "var(--ink)" }}
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[13px]"
              style={{ background: "var(--line)", color: "var(--ink-soft)" }}
            >
              ✕
            </button>
          )}
        </div>
        <span role="status" className="shrink-0 text-[13px]" style={{ color: "var(--ink-faint)" }}>
          {items.length} mot{items.length > 1 ? "s" : ""}
        </span>
      </div>

      <div role="radiogroup" aria-label="Partie du cours" className="mb-4 flex flex-wrap gap-1.5">
        {[null, ...ALL_PARTS.map((p) => p.id)].map((t) => {
          const on = tag === t;
          const color = t ? PART_META[t].color : "var(--accent)";
          return (
            <button
              key={t ?? "tous"}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setTag(t)}
              className="relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13.5px] font-semibold"
              style={{ borderColor: on ? "transparent" : "var(--line)", color: on ? "var(--paper)" : "var(--ink-soft)", background: "var(--paper)" }}
            >
              {on && (
                <motion.span
                  layoutId="glossary-tag"
                  className="absolute inset-0 rounded-full"
                  style={{ background: color }}
                  transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              {t && <span aria-hidden="true" className="relative h-2 w-2 rounded-full" style={{ background: on ? "var(--paper)" : color }} />}
              <span className="relative">{t ? partOf(t).shortLabel : "Tous"}</span>
            </button>
          );
        })}
      </div>

      {/* les lettres : pour sauter directement */}
      {groups.length > 1 && (
        <nav aria-label="Aller à une lettre" className="mb-6 flex max-w-[720px] flex-wrap gap-1">
          {groups.map(([letter]) => (
            <button
              key={letter}
              type="button"
              onClick={() => jump(letter)}
              className="font-display flex h-8 w-8 items-center justify-center rounded-lg text-[15px] font-semibold"
              style={{ color: "var(--accent)", background: "var(--accent-soft)" }}
            >
              {letter}
            </button>
          ))}
        </nav>
      )}

      {/* ── Les mots ─────────────────────────────────────────────────────────── */}
      <div className="max-w-[720px]">
        <AnimatePresence mode="popLayout" initial={false}>
          {groups.map(([letter, list]) => (
            <motion.section
              key={letter}
              id={`g-${letter}`}
              aria-label={`Lettre ${letter}`}
              layout={!reduced && items.length < 25}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reduced ? undefined : { opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="mb-6 scroll-mt-24 grid grid-cols-[34px_1fr] gap-x-3 md:grid-cols-[48px_1fr] md:gap-x-4"
            >
              <div className="font-display pt-2 text-[26px] font-semibold leading-none md:text-[34px]" style={{ color: "var(--accent)", opacity: 0.55 }} aria-hidden="true">
                {letter}
              </div>
              <div className="flex min-w-0 flex-col gap-2.5">
                {list.map((g) => (
                  <Word key={g.id} g={g} q={fq} still={reduced || items.length >= 25} reduced={reduced} found={target === g.id} onWord={goToWord} />
                ))}
              </div>
            </motion.section>
          ))}
        </AnimatePresence>

        {items.length === 0 && (
          <p className="mb-4 mt-0 text-[14.5px]" role="status">
            Aucun mot ne correspond{tag ? ` dans la partie ${partOf(tag).shortLabel}` : ""}.{" "}
            <button type="button" className="font-semibold underline" style={{ color: "var(--accent)" }} onClick={() => { setQ(""); setTag(null); }}>
              Voir tous les mots
            </button>
          </p>
        )}
        {typed && !(tag && items.length === 0 && WORDS.some((g) => rank(g, fq) > 0)) && <GlossaryOnline key={typed} word={typed} missing={!items.some((g) => rank(g, fq) >= 2)} />}
      </div>
    </div>
  );
}

/** Un mot : son nom (la recherche surlignée), sa partie, sa définition, et son exemple s'il en a un. */
function Word({ g, q, reduced, still, found, onWord }: { g: GlossaryWord; q: string; reduced: boolean; still: boolean; found: boolean; onWord: (id: string) => void }) {
  const unlocked = useAppStore((s) => isChapterUnlocked(g.chapter, s.completed));
  const [open, setOpen] = useState(false);
  const langs = Object.keys(g.example ?? {}) as GlossaryLang[];
  const [lang, setLang] = useState<GlossaryLang>(langs[0] ?? "pseudo");
  const part = partOf(g.part);
  const meta = PART_META[g.part];
  const chapter = findChapterEntry(g.chapter)!.chapter;

  // le terme, avec la partie cherchée surlignée
  const at = q ? fold(g.term).indexOf(q) : -1;
  const term =
    at < 0 ? (
      g.term
    ) : (
      <>
        {g.term.slice(0, at)}
        <mark className="rounded px-0.5" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
          {g.term.slice(at, at + q.length)}
        </mark>
        {g.term.slice(at + q.length)}
      </>
    );

  return (
    <motion.article
      id={`mot-${g.id}`}
      tabIndex={-1}
      layout={still ? false : "position"}
      className="scroll-mt-24 overflow-hidden rounded-2xl border outline-none transition-shadow duration-500"
      style={{ background: "var(--paper)", borderColor: "var(--line)", borderLeft: `4px solid ${meta.color}`, boxShadow: found ? "0 0 0 2px var(--accent)" : "none" }}
    >
      <div className="px-4 py-3.5 md:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display m-0 text-[17px] font-semibold">{term}</h2>
          <span className="rounded-full px-2 py-px text-[11.5px] font-semibold" style={{ background: meta.soft, color: meta.color }}>
            {part.shortLabel}
          </span>
          {fold(g.en) !== fold(g.term) && <span lang="en" className="text-[13px] italic" style={{ color: "var(--ink-soft)" }}>{g.en}</span>}
        </div>
        <div className="mt-1.5 text-[14px] leading-relaxed" style={{ color: "var(--ink-soft)" }} dangerouslySetInnerHTML={{ __html: g.def }} />
        <p className="m-0 mt-2 text-[13px] leading-relaxed" style={{ color: "var(--ink-soft)" }}>
          {unlocked ? (
            <>Appris dans <AppLink to={g.chapter} className="font-semibold" style={{ color: "var(--accent)" }}>{part.shortLabel}, « {chapter.title} »</AppLink></>
          ) : (
            <>🔒 Tu l’apprendras dans {part.shortLabel}, « {chapter.title} »</>
          )}
        </p>
        {g.see.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[13px]">
            <span style={{ color: "var(--ink-soft)" }}>Voir aussi</span>
            {g.see.map((id) => (
              <button key={id} type="button" onClick={() => onWord(id)} className="rounded-full px-2.5 py-1 font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                {WORDS.find((w) => w.id === id)!.term}
              </button>
            ))}
          </div>
        )}
        {g.example && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold"
            style={{ color: "var(--accent)" }}
          >
            <motion.span aria-hidden="true" animate={{ rotate: open ? 90 : 0 }} transition={{ duration: reduced ? 0 : 0.2 }} className="inline-block">
              ▸
            </motion.span>
            {open ? "Cacher l’exemple" : "Voir un exemple"}
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && g.example && (
          <motion.div
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduced ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.3, 0.7, 0.4, 1] }}
          >
            <div className="px-4 pb-4 md:px-5">
              {langs.length > 1 && (
                <div role="tablist" aria-label="Langage de l'exemple" className="mb-2 flex gap-1">
                  {langs.map((l) => (
                    <button
                      key={l}
                      type="button"
                      role="tab"
                      aria-selected={lang === l}
                      onClick={() => setLang(l)}
                      className="rounded-md px-2.5 py-1 text-[12.5px] font-semibold"
                      style={lang === l ? { background: "var(--editor-bg)", color: "var(--editor-ink)" } : { color: "var(--ink-faint)" }}
                    >
                      {LANGS[l]}
                    </button>
                  ))}
                </div>
              )}
              <pre
                className="m-0 overflow-x-auto whitespace-pre rounded-xl px-4 py-3 font-mono text-[13px] leading-relaxed"
                style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}
                dangerouslySetInnerHTML={{ __html: highlightCode(g.example[lang] ?? "", lang) }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
