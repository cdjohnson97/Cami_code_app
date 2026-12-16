// Où dessiner chaque commit (GitGraph) : une ligne par commit, le plus récent en haut, une colonne par ligne de travail.
import { ancestors, headCommit, type GitState } from "./sim";

export type Node = { id: string; lane: number; row: number; /** Plus rattaché à aucune branche. */ lost: boolean };

/** Les commits que cet ordinateur connaît (ceux de GitHub pas encore reçus n'en font pas partie). */
const known = (s: GitState) => new Set([headCommit(s), ...Object.values(s.branches), ...Object.values(s.tracking)].flatMap((c) => [...ancestors(s, c)]));

export function layoutGraph(trail: GitState[]): Node[] {
  const s = trail[trail.length - 1];
  const alive = known(s);
  const seen = new Set(trail.flatMap((t) => [...known(t)]));
  const shown = s.order.filter((c) => seen.has(c)).reverse();
  const lane = new Map<string, number>();
  let lanes = 0;
  /** Descend de parent en parent, jusqu'à un commit déjà placé. `join` : prolonger sa colonne s'il en est le bout. */
  const follow = (tip: string | null | undefined, join: boolean) => {
    const chain: string[] = [];
    let c = tip ?? undefined;
    while (c && !lane.has(c)) {
      chain.push(c);
      c = s.commits[c].parents[0];
    }
    if (!chain.length) return;
    const at = c !== undefined ? lane.get(c)! : -1;
    const free = join && c !== undefined && !shown.some((x) => lane.get(x) === at && s.order.indexOf(x) > s.order.indexOf(c!));
    const l = free ? at : lanes++;
    for (const x of chain) lane.set(x, l);
  };
  follow(s.branches.main, false);
  follow(s.tracking.main, true);
  for (const [b, c] of Object.entries(s.branches)) if (b !== "main") follow(c, false);
  for (const c of Object.values(s.tracking)) follow(c, true);
  for (const c of shown) follow(c, false);
  return shown.map((id, row) => ({ id, row, lane: lane.get(id)!, lost: !alive.has(id) }));
}
