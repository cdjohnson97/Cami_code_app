// Petites briques des parties à missions (Git, SQL), partagées avec le panneau de l'extension VS Code : pas d'import du site ici.
export const card = "rounded-(--radius) border";
export const cardStyle = { background: "var(--paper)", borderColor: "var(--line)" };
export const soft = { color: "var(--ink-soft)" };

/** `code` entre accents graves → <code>. */
export function Text({ children }: { children: string }) {
  const tidy = children.replace(/ (?=[?!:;»])/g, " ").replace(/« /g, "« ");
  return <>{tidy.split("`").map((t, i) => (i % 2 ? <code key={i} className="[font-variant-ligatures:none] [overflow-wrap:anywhere]">{t}</code> : t))}</>;
}
