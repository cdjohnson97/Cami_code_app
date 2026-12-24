"use client";

import Link from "next/link";
import { PAGE_SIZE, type AccountPage } from "@/lib/adminAccounts";
import { Avatar, EmptyState, HeadRow, ProgressBar, RolePill, Row, TableCard, fieldCls, fieldStyle, formatDate } from "./kit";
import { Icon } from "./icons";
import { AccountSearch, Pager, useAccounts, type AccountFilters } from "./useAccounts";

/** The admin dashboard's list of accounts, 25 at a time: search (accents ignored), role filter and sort are done by the database. */
export function LearnersTable({ first, total }: { first: AccountPage; total: number }) {
  const { data, filters, change, reload, busy, failed } = useAccounts({ sort: "recent" }, first);
  const shown = data?.users ?? [];

  return (
    <>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <AccountSearch value={filters.q} onChange={(q) => change({ q })} />
        <select aria-label="Filtrer par rôle" value={filters.role} onChange={(e) => change({ role: e.target.value as AccountFilters["role"] })} className={`${fieldCls} sm:w-44`} style={fieldStyle}>
          <option value="all">Tous les rôles</option>
          <option value="student">Élèves</option>
          <option value="teacher">Enseignant·es</option>
          <option value="admin">Admins</option>
        </select>
        <select aria-label="Trier" value={filters.sort} onChange={(e) => change({ sort: e.target.value as AccountFilters["sort"] })} className={`${fieldCls} sm:w-48`} style={fieldStyle}>
          <option value="recent">Activité récente</option>
          <option value="progress">Progression</option>
          <option value="name">Nom</option>
          <option value="new">Inscription</option>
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
          </tbody>
        </TableCard>
      )}
      <Pager data={data} size={PAGE_SIZE} busy={busy} failed={failed} onPage={(page) => change({ page })} onRetry={reload} />
    </>
  );
}
