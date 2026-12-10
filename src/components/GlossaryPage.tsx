"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { GLOSSARY } from "@/lib/curriculum";
import { highlightCode } from "@/lib/highlight";
import { PART_META } from "@/lib/partMeta";
import { Mascot } from "./Mascot";

/*
 * Le glossaire, comme le carnet de Kya : le mot du jour en haut, une recherche (sans tenir compte des
 * accents), un filtre par partie du cours, puis les mots rangés par lettre. Chaque mot qui a un exemple
 * l'ouvre sur place, en pseudocode et en Python.
 */

type Entry = { id: string; term: string; tag: string; def: string; example?: Record<string, string> };

const ENTRIES = GLOSSARY as Entry[];

/** Les tags du glossaire, avec la partie du cours dont ils prennent la couleur. */
const TAGS: { tag: string; label: string; part: string }[] = [
  { tag: "général", label: "Général", part: "algo" },
  { tag: "python", label: "Python", part: "python" },
  { tag: "python avancé", label: "Python avancé", part: "avance" },
  { tag: "IA", label: "IA", part: "ia" },
];
const tagInfo = (tag: string) => TAGS.find((t) => t.tag === tag) ?? { tag, label: tag, part: "algo" };

/** Sans accents ni majuscules (« éléments » se trouve en tapant « elements »), même longueur. */
const fold = (s: string) =>
  [...s].map((ch) => ch.normalize("NFD").replace(/\p{Diacritic}/gu, "") || ch).join("").toLowerCase();
const plain = (html: string) => html.replace(/<[^>]+>/g, "");
const letterOf = (term: string) => fold(term[0] ?? "#").toUpperCase();

export function GlossaryPage() {
  const reduced = !!useReducedMotion();
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);

  const fq = fold(q.trim());
  const items = useMemo(
    () =>
      ENTRIES.filter((g) => (!tag || g.tag === tag) && (!fq || fold(g.term).includes(fq) || fold(plain(g.def)).includes(fq))).sort(
        (a, b) => fold(a.term).localeCompare(fold(b.term)),
      ),
    [fq, tag],
  );
  const groups = useMemo(() => {
    const m = new Map<string, Entry[]>();
    for (const g of items) m.set(letterOf(g.term), [...(m.get(letterOf(g.term)) ?? []), g]);
    return [...m.entries()];
  }, [items]);

  // le mot du jour : change chaque jour, le même toute la journée
  const [today] = useState(() => ENTRIES[Math.floor(Date.now() / 86_400_000) % ENTRIES.length]);

  const jump = (letter: string) =>
    document.getElementById(`g-${letter}`)?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });

  return (
    <div>
      <h1 className="m-0 mb-1 text-2xl">Glossaire</h1>
      <p className="mb-6 mt-0 text-[14.5px]" style={{ color: "var(--ink-soft)" }}>
        Les {ENTRIES.length} mots du parcours, expliqués simplement.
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
            placeholder="Chercher un mot…"
            className="block w-full rounded-full border py-2.5 pl-10 pr-10 text-[14.5px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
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

      <div role="radiogroup" aria-label="Partie du cours" className="-mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0" style={{ scrollbarWidth: "none" }}>
        {[null, ...TAGS.map((t) => t.tag)].map((t) => {
          const on = tag === t;
          const info = t ? tagInfo(t) : null;
          const color = info ? PART_META[info.part]?.color : "var(--accent)";
          return (
            <button
              key={t ?? "tous"}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setTag(t)}
              className="relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[13.5px] font-semibold"
              style={{ borderColor: on ? "transparent" : "var(--line)", color: on ? "#fff" : "var(--ink-soft)", background: "var(--paper)" }}
            >
              {on && (
                <motion.span
                  layoutId="glossary-tag"
                  className="absolute inset-0 rounded-full"
                  style={{ background: color }}
                  transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              {info && <span aria-hidden="true" className="relative h-2 w-2 rounded-full" style={{ background: on ? "#fff" : color }} />}
              <span className="relative">{info ? info.label : "Tous"}</span>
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
              layout={!reduced}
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
                  <Word key={g.id} g={g} q={fq} reduced={reduced} />
                ))}
              </div>
            </motion.section>
          ))}
        </AnimatePresence>

        {items.length === 0 && (
          <div className="flex items-center gap-4 rounded-[22px] border px-5 py-5" style={{ background: "var(--paper)", borderColor: "var(--line)" }}>
            <Mascot mood="think" size={58} />
            <div>
              <p className="m-0 text-[14.5px]">
                « {q.trim() || "…"} » n&apos;est pas dans le glossaire{tag ? ` (${tagInfo(tag).label})` : ""}.
              </p>
              <button
                type="button"
                className="btn-ghost btn-sm mt-2"
                onClick={() => {
                  setQ("");
                  setTag(null);
                }}
              >
                Voir tous les mots
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Un mot : son nom (la recherche surlignée), sa partie, sa définition, et son exemple s'il en a un. */
function Word({ g, q, reduced }: { g: Entry; q: string; reduced: boolean }) {
  const [open, setOpen] = useState(false);
  const langs = g.example ? Object.keys(g.example) : [];
  const [lang, setLang] = useState(langs[0] ?? "pseudo");
  const info = tagInfo(g.tag);
  const meta = PART_META[info.part];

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
      layout={reduced ? false : "position"}
      className="overflow-hidden rounded-2xl border"
      style={{ background: "var(--paper)", borderColor: "var(--line)", borderLeft: `4px solid ${meta?.color ?? "var(--line)"}` }}
    >
      <div className="px-4 py-3.5 md:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display m-0 text-[17px] font-semibold">{term}</h2>
          <span className="rounded-full px-2 py-px text-[11.5px] font-semibold" style={{ background: meta?.soft, color: meta?.color }}>
            {info.label}
          </span>
        </div>
        <div className="mt-1.5 text-[14px] leading-relaxed" style={{ color: "var(--ink-soft)" }} dangerouslySetInnerHTML={{ __html: g.def }} />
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
                      {l === "pseudo" ? "Pseudocode" : "Python"}
                    </button>
                  ))}
                </div>
              )}
              <pre
                className="m-0 overflow-x-auto whitespace-pre rounded-xl px-4 py-3 font-mono text-[13px] leading-relaxed"
                style={{ background: "var(--editor-bg)", color: "var(--editor-ink)" }}
                dangerouslySetInnerHTML={{ __html: highlightCode(g.example[lang] ?? "", lang === "pseudo" ? "pseudo" : "python") }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
