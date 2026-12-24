"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AccountPage, Role, Sort } from "@/lib/adminAccounts";
import { Button, fieldCls, fieldStyle } from "./kit";
import { Icon } from "./icons";

export type AccountFilters = { q: string; role: Role | "all"; sort: Sort; page: number };

export async function fetchAccounts(params: Record<string, string | number>, signal?: AbortSignal): Promise<AccountPage> {
  const p = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const r = await fetch(`/api/admin/users?${p}`, { signal, cache: "no-store" });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Les comptes, 25 à la fois : la base cherche et trie. `first` : la première page, si le serveur l'a déjà donnée. */
export function useAccounts(start: Partial<AccountFilters> = {}, first: AccountPage | null = null) {
  const [filters, setFilters] = useState<AccountFilters>({ q: "", role: "all", sort: "new", page: 1, ...start });
  const [data, setData] = useState<AccountPage | null>(first);
  const [busy, setBusy] = useState(!first);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  const skip = useRef(!!first);
  const typed = useRef("");

  useEffect(() => {
    if (skip.current) return;
    const ctrl = new AbortController();
    // On attend la fin de la frappe avant de demander ; un clic, lui, part tout de suite.
    const wait = filters.q === typed.current ? 0 : 300;
    const t = window.setTimeout(async () => {
      typed.current = filters.q;
      try {
        setData(await fetchAccounts(filters, ctrl.signal));
        setFailed(false);
      } catch {
        if (ctrl.signal.aborted) return;
        setFailed(true);
      }
      setBusy(false);
    }, wait);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [filters, turn]);

  const go = () => {
    skip.current = false;
    setBusy(true);
  };
  /** Change la recherche, le rôle ou le tri (retour à la première page), ou la page. */
  const change = (f: Partial<AccountFilters>) => {
    go();
    setFilters((old) => ({ ...old, page: 1, ...f }));
  };
  const reload = useCallback(() => {
    skip.current = false;
    setBusy(true);
    setTurn((n) => n + 1);
  }, []);
  return { data, filters, change, reload, busy, failed };
}

export function AccountSearch({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  return (
    <label className="relative block flex-1">
      <span className="sr-only">Rechercher un compte</span>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--ink-faint)" }}>
        <Icon name="search" size={16} />
      </span>
      <input value={value} maxLength={60} onChange={(e) => onChange(e.target.value)} placeholder="Rechercher un nom ou un email…" className={`${fieldCls} pl-9`} style={fieldStyle} />
    </label>
  );
}

/** « 26 à 50 sur 1 204 comptes », avec Précédent et Suivant. */
export function Pager({ data, size, busy, failed, onPage, onRetry }: { data: AccountPage | null; size: number; busy: boolean; failed: boolean; onPage: (p: number) => void; onRetry: () => void }) {
  if (failed)
    return (
      <p role="alert" className="mt-3 flex flex-wrap items-center gap-3 text-[13px]" style={{ color: "var(--error)" }}>
        La liste n’a pas pu être chargée.
        <Button size="sm" variant="ghost" icon="refresh" onClick={onRetry}>Réessayer</Button>
      </p>
    );
  if (!data) return null;
  const from = (data.page - 1) * size;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[13px]" style={{ color: "var(--ink-soft)" }}>
      <span aria-live="polite">
        {busy ? "Chargement…" : data.total === 0 ? "Aucun compte" : `${from + 1} à ${from + data.users.length} sur ${data.total.toLocaleString("fr-FR")} compte${data.total > 1 ? "s" : ""}`}
      </span>
      {data.pages > 1 && (
        <span className="flex items-center gap-2">
          <Button size="sm" variant="ghost" disabled={busy || data.page <= 1} onClick={() => onPage(data.page - 1)}>Précédent</Button>
          <span className="tabular-nums">Page {data.page} sur {data.pages}</span>
          <Button size="sm" variant="ghost" disabled={busy || data.page >= data.pages} onClick={() => onPage(data.page + 1)}>Suivant</Button>
        </span>
      )}
    </div>
  );
}
