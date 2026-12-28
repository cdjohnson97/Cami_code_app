import { expect, it } from "vitest";
import { CURRICULUM } from "@/lib/curriculum";
import { ALL_PARTS, allChapters, MISSION_PARTS, nextChapterAfter, PART_ORDER, prevChapterBefore } from "@/lib/progress";
import { emptyLocal, fullTree } from "../../vscode-extension/src/core";

it("toutes les parties sont là, dans l'ordre, et leur numéro le dit", () => {
  expect(ALL_PARTS.map((p) => p.id)).toEqual(PART_ORDER);
  expect(ALL_PARTS.length).toBe(Object.keys(CURRICULUM).length + MISSION_PARTS.length);
  expect(ALL_PARTS.map((p) => p.label)).toEqual(PART_ORDER.map((_, i) => `Partie ${i + 1}`));
});
it("une partie vient après celles dont elle a besoin", () => {
  const before = (a: string, b: string) => expect(PART_ORDER.indexOf(a), `${a} avant ${b}`).toBeLessThan(PART_ORDER.indexOf(b));
  for (const [a, b] of [["algo", "python"], ["python", "avance"], ["avance", "jeux"], ["sql", "data"], ["python", "data"], ["avance", "ia"], ["data", "ia"], ["python", "protection"], ["linux", "git"], ["linux", "docker"], ["html", "docker"]]) before(a, b);
});
it("suivant et précédent se répondent d'un bout à l'autre", () => {
  const ids = allChapters().map((x) => x.chapter.id);
  ids.forEach((id, i) => {
    expect(nextChapterAfter(id)?.id).toBe(ids[i + 1]);
    expect(prevChapterBefore(id)?.id).toBe(ids[i - 1]);
  });
});
it("l'extension VS Code suit le même ordre", () => {
  const got = fullTree(emptyLocal(), true).map((p) => p.id);
  expect(got).toEqual(PART_ORDER.filter((id) => got.includes(id)));
});
