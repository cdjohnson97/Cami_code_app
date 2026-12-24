// Ce que l'admin demande pour parcourir les comptes, 25 à la fois (lib/cloud/accounts.ts). Pur : partagé et testé.

export const PAGE_SIZE = 25;
export const ROLES = ["student", "teacher", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const SORTS = ["new", "recent", "progress", "name"] as const;
export type Sort = (typeof SORTS)[number];
export type AccountQuery = { q: string; role: Role | null; sort: Sort; page: number; size: number };

export type AccountRow = {
  id: string;
  name: string | null;
  email: string | null;
  role: Role;
  done: number;
  pct: number;
  streak: number;
  bestStreak: number;
  updatedAt: string | null;
  classes: { id: string; name: string; role: string }[];
};
export type AccountPage = { users: AccountRow[]; total: number; page: number; pages: number; counts: Record<Role, number> };

const int = (v: string | null, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return v && Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function parseAccountQuery(p: URLSearchParams): AccountQuery {
  return {
    q: (p.get("q") ?? "").trim().slice(0, 60),
    role: ROLES.find((r) => r === p.get("role")) ?? null,
    sort: SORTS.find((s) => s === p.get("sort")) ?? "new",
    page: int(p.get("page"), 1, 100_000, 1),
    size: int(p.get("size"), 1, 500, PAGE_SIZE),
  };
}

/** Lettres accentuées ramenées à leur lettre simple, pour chercher et trier (la base ne sait pas le faire). */
export const ACCENTS: Record<string, string> = { a: "àâäáãå", c: "ç", e: "éèêë", i: "îïíì", n: "ñ", o: "ôöóòõ", u: "ùûüú", y: "ÿý" };

/** « helene » trouve « Hélène », et l'inverse. Le reste du texte est cherché tel quel, jamais comme une expression. */
export function searchPattern(q: string): string {
  return [...q.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()]
    .map((c) => (ACCENTS[c] ? `[${c}${ACCENTS[c]}${ACCENTS[c].toUpperCase()}]` : c.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&")))
    .join("");
}
