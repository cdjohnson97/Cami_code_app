"use client";

// Objectifs, fichiers et GitHub d'une mission Git : page /git et panneau de l'extension VS Code.
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ancestors, filesOf, headCommit, staged, unstaged, untracked, type GitState } from "@/lib/git/sim";
import { card, cardStyle, soft } from "../parts/ui";

export function Goals({ labels, done }: { labels: string[]; done: boolean[] }) {
  const reduced = !!useReducedMotion();
  return (
    <ul className="m-0 mt-4 grid list-none gap-2 p-0" aria-label="Objectifs">
      {labels.map((label, i) => {
        const ok = done[i];
        return (
          <li key={label} className="flex items-start gap-2.5 text-[14.5px] leading-snug" style={ok ? { color: "var(--success)", fontWeight: 600 } : undefined}>
            <motion.span
              className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold"
              style={ok ? { background: "var(--success)", borderColor: "var(--success)", color: "var(--paper)" } : { borderColor: "var(--line-strong)" }}
              animate={{ scale: ok && !reduced ? [1, 1.35, 1] : 1 }}
              transition={{ duration: 0.35 }}
            >
              {ok && "✓"}
            </motion.span>
            <span>
              <span className="sr-only">{ok ? "Fait : " : "À faire : "}</span>
              {label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Les trois endroits où vit un fichier : dossier → préparation → dernier commit. */
export function Zones({ s, onOpen }: { s: GitState; onOpen: (file: string) => void }) {
  const state: Record<string, string> = {};
  if (s.inited) for (const f of untracked(s)) state[f] = "pas suivi";
  for (const c of unstaged(s)) state[c.file] = c.type;
  for (const f of s.merging?.files ?? []) state[f] = "conflit";
  const files = [...new Set([...Object.keys(s.work), ...Object.keys(state)])].sort();
  const ready = s.inited ? staged(s) : [];
  const last = Object.keys(filesOf(s, headCommit(s))).sort();
  return (
    <section aria-label="Où sont tes fichiers" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Zone title="Ton dossier" hint="touche un fichier pour l’ouvrir" empty="Le dossier est vide.">
        {files.map((f) => (
          <Chip key={f} name={f} tag={state[f]} tone={state[f] === "conflit" ? "error" : state[f] ? "warn" : undefined} onClick={f in s.work ? () => onOpen(f) : undefined} />
        ))}
      </Zone>
      <Zone title="Zone de préparation" hint="rempli par git add" empty="Rien de préparé.">
        {ready.map((c) => <Chip key={c.file} name={c.file} tag={c.type} tone="success" />)}
      </Zone>
      <Zone title="Dernier commit" hint="rempli par git commit" empty="Aucun commit.">
        {last.map((f) => <Chip key={f} name={f} />)}
      </Zone>
    </section>
  );
}

function Zone({ title, hint, empty, children }: { title: string; hint: string; empty: string; children: React.ReactNode[] }) {
  return (
    <div className={`${card} min-w-0 p-3.5`} style={cardStyle}>
      <h3 className="m-0 text-[15px]">{title}</h3>
      <p className="m-0 mb-2.5 text-[12.5px]" style={soft}>{hint}</p>
      <div className="flex flex-wrap gap-1.5">
        {children.length ? <AnimatePresence initial={false}>{children}</AnimatePresence> : <span className="text-[13.5px]" style={soft}>{empty}</span>}
      </div>
    </div>
  );
}

function Chip({ name, tag, tone, onClick }: { name: string; tag?: string; tone?: "warn" | "success" | "error"; onClick?: () => void }) {
  const reduced = !!useReducedMotion();
  const style = tone ? { background: `var(--${tone}-soft)`, color: `var(--${tone}-ink)` } : { background: "var(--accent-soft)", color: "var(--ink)" };
  const Tag = onClick ? motion.button : motion.span;
  return (
    <Tag
      onClick={onClick}
      initial={reduced ? false : { opacity: 0, scale: 0.7 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      className={`flex items-center gap-1.5 rounded-[8px] px-2.5 font-mono text-[13px] ${onClick ? "min-h-[36px]" : "min-h-[30px]"}`}
      style={style}
    >
      {name}
      {tag && <span className="font-sans text-[12px] opacity-80">{tag}</span>}
    </Tag>
  );
}

export function GitHub({ s, onRun }: { s: GitState; onRun: (line: string) => void }) {
  const r = s.remote!;
  const onMain = ancestors(s, r.branches.main);
  return (
    <section className={`${card} p-4`} style={cardStyle}>
      <h3 className="m-0 text-[16px]">☁️ GitHub</h3>
      <p className="m-0 font-mono text-[12.5px] [overflow-wrap:anywhere]" style={soft}>{r.url}</p>
      {!Object.keys(r.branches).length && <p className="m-0 mt-2 text-[14px]" style={soft}>Le dépôt en ligne est vide.</p>}
      <ul className="m-0 mt-3 grid list-none gap-3 p-0">
        {Object.entries(r.branches).map(([b, c]) => {
          const pr = r.prs.findLast((p) => p.branch === b);
          const n = ancestors(s, c).size;
          return (
            <li key={b} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14.5px]">
              <span className="min-w-0 flex-1 basis-[200px]">
                <b>{b}</b>
                <span className="block text-[13px]" style={soft}>
                  {s.commits[c].msg}, par {s.commits[c].author} ({n} commit{n > 1 ? "s" : ""})
                </span>
              </span>
              {pr?.merged && onMain.has(c) && <span className="text-[13.5px] font-semibold" style={{ color: "var(--success)" }}>✓ Pull request fusionnée</span>}
              {pr && !pr.merged && <button className="btn-primary btn-sm" onClick={() => onRun(`:pr fusionner ${b}`)}>Fusionner la pull request</button>}
              {b !== "main" && (!pr || pr.merged) && !onMain.has(c) && <button className="btn-primary btn-sm" onClick={() => onRun(`:pr ouvrir ${b}`)}>Ouvrir une pull request</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
