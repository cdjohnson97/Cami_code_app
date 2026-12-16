"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Avatar, EmptyState, HeadRow, ProgressBar, RolePill, Row, TableCard, fieldCls, fieldStyle, formatDate } from "./kit";
import { Icon } from "./icons";

export type LearnerRow = {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  done: number;
  pct: number;
  streak: number;
  bestStreak: number;
  updatedAt: string | null;
};

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** The admin dashboard's list of accounts: search (accents ignored), role filter, sort. */
export function LearnersTable({ rows, total }: { rows: LearnerRow[]; total: number }) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<"all" | "student" | "teacher" | "admin">("all");
  const [sort, setSort] = useState<"recent" | "progress" | "name">("recent");

  const shown = useMemo(() => {
    const q = fold(query.trim());
    const list = rows.filter(
      (r) => (role === "all" || r.role === role) && (!q || fold(`${r.name ?? ""} ${r.email ?? ""}`).includes(q))
    );
    if (sort === "progress") list.sort((a, b) => b.pct - a.pct);
    else if (sort === "name") list.sort((a, b) => (a.name ?? a.email ?? "").localeCompare(b.name ?? b.email ?? "", "fr"));
    else list.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
    return list;
  }, [rows, query, role, sort]);

  return (
    <>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Rechercher un compte</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--ink-faint)" }}>
            <Icon name="search" size={16} />
          </span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un nom ou un email…"
            className={`${fieldCls} pl-9`}
            style={fieldStyle}
          />
        </label>
        <select aria-label="Filtrer par rôle" value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={`${fieldCls} sm:w-44`} style={fieldStyle}>
          <option value="all">Tous les rôles</option>
          <option value="student">Élèves</option>
          <option value="teacher">Enseignant·es</option>
          <option value="admin">Admins</option>
        </select>
        <select aria-label="Trier" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={`${fieldCls} sm:w-48`} style={fieldStyle}>
          <option value="recent">Activité récente</option>
          <option value="progress">Progression</option>
          <option value="name">Nom</option>
        </select>
      </div>

      {shown.length === 0 ? (
        <TableCard minWidth={0}>
          <tbody>
            <tr>
              <td>
                <EmptyState title="Personne ne correspond" text="Essaie un autre nom, ou un autre rôle." mood="curious" />
              </td>
            </tr>
          </tbody>
        </TableCard>
      ) : (
        <TableCard minWidth={720}>
          <thead>
            <HeadRow columns={["Apprenant·e", "Progression", "Exercices", "Série", "Dernière activité", "Rôle"]} />
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {shown.map((r, i) => (
                <Row key={r.id} index={i}>
                  <td className="px-4 py-3">
                    <Link href={`/admin/eleve/${r.id}`} className="group flex items-center gap-3 no-underline" style={{ color: "var(--ink)" }}>
                      <Avatar name={r.name || r.email || "?"} id={r.id} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold group-hover:text-[var(--accent)]">{r.name || "(sans nom)"}</span>
                        <span className="block truncate text-[12px]" style={{ color: "var(--ink-faint)" }}>
                          {r.email || "—"}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <ProgressBar pct={r.pct} />
                  </td>
                  <td className="px-4 py-3 tabular-nums" style={{ color: "var(--ink-soft)" }}>
                    {r.done}/{total}
                  </td>
                  <td className="px-4 py-3" style={{ color: "var(--ink-soft)" }}>
                    <span className="inline-flex items-center gap-1" title={r.bestStreak > r.streak ? `Record : ${r.bestStreak}` : undefined}>
                      <span style={{ color: r.streak ? "var(--warn)" : "var(--ink-faint)" }}>
                        <Icon name="fire" size={15} />
                      </span>
                      {r.streak}
                      {r.bestStreak > r.streak && (
                        <span className="text-[11.5px]" style={{ color: "var(--ink-faint)" }}>
                          (record {r.bestStreak})
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3" style={{ color: "var(--ink-faint)" }}>
                    {formatDate(r.updatedAt)}
                  </td>
                  <td className="px-4 py-3">
                    <RolePill role={r.role} />
                  </td>
                </Row>
              ))}
            </AnimatePresence>
          </tbody>
        </TableCard>
      )}
      <p className="mt-2 text-[12px]" style={{ color: "var(--ink-faint)" }}>
        {shown.length} compte{shown.length > 1 ? "s" : ""} affiché{shown.length > 1 ? "s" : ""} sur {rows.length}.
      </p>
    </>
  );
}
