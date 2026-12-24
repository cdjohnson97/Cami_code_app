"use client";

import { useEffect, useState } from "react";
import type { AccountRow } from "@/lib/adminAccounts";
import { fieldCls, fieldStyle } from "./kit";
import { fetchAccounts } from "./useAccounts";

/** Choisir un·e élève en tapant son nom : 8 propositions, au lieu d'une liste de toute l'école. */
export function StudentPicker({ value, onChange }: { value: AccountRow | null; onChange: (u: AccountRow | null) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<AccountRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (value || q.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      fetchAccounts({ q, role: "student", sort: "name", size: 8 }, ctrl.signal)
        .then((d) => (setFound(d.users), setFailed(false)))
        .catch(() => !ctrl.signal.aborted && setFailed(true));
    }, 300);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [q, value]);

  const label = (u: AccountRow) => `${u.name || "(sans nom)"} — ${u.email || "sans email"}`;
  const open = !value && q.trim().length >= 2;
  return (
    <div>
      <input
        value={value ? label(value) : q}
        aria-label="Élève à ajouter"
        maxLength={200}
        placeholder="Tape un nom ou un email…"
        onChange={(e) => {
          onChange(null);
          setFound(null);
          setQ(value ? "" : e.target.value);
        }}
        className={fieldCls}
        style={fieldStyle}
      />
      {open && (
        <ul className="m-0 mt-2 list-none rounded-xl border p-1" style={{ borderColor: "var(--line)" }}>
          {failed ? (
            <li className="px-3 py-2 text-[13px]" style={{ color: "var(--error)" }}>La recherche n’a pas marché. Réessaie.</li>
          ) : !found ? (
            <li className="px-3 py-2 text-[13px]" style={{ color: "var(--ink-faint)" }}>Recherche…</li>
          ) : found.length === 0 ? (
            <li className="px-3 py-2 text-[13px]" style={{ color: "var(--ink-faint)" }}>Aucun·e élève ne correspond.</li>
          ) : (
            found.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => onChange(u)} className="w-full truncate rounded-lg px-3 py-2 text-left text-[13.5px] hover:bg-[var(--accent-soft)]">
                  {label(u)}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
