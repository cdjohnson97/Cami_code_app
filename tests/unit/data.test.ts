import { describe, expect, it } from "vitest";
import { getCompletions } from "@/lib/completions";
import { DATA_CHAPTERS, DATA_MISSIONS, findDataMission, judgeData, MAX_DATA } from "@/lib/data/course";
import { DATA, dataPrelude, runData, VARIANT } from "@/lib/data/run";
import { diagnose } from "@/lib/diagnostics";
import { pathFor, routeForTarget, routeFromPath } from "@/lib/routes";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";

const judge = (id: string, code: string) => judgeData(findDataMission(id)!, code);
const sol = (id: string) => findDataMission(id)!.solution;

describe("les missions Données", () => {
  it.each(DATA_MISSIONS.map((m) => [m.id, m] as const))("%s : le départ échoue, la solution réussit", (_id, m) => {
    expect(judgeData(m, m.starter ?? "").ok).toBe(false);
    const v = judgeData(m, m.solution);
    expect(v.message).toBe(m.win);
    expect(v.ok).toBe(true);
    expect(m.solution.length).toBeLessThan(MAX_DATA);
    expect(diagnose(m.solution, "python", dataPrelude(m.data))).toBeNull();
  });

  it("le code donné par l'intelligence artificielle tourne sans erreur : c'est le piège", () => {
    for (const m of DATA_MISSIONS.filter((x) => x.starter?.includes("intelligence artificielle"))) expect(runData(m.starter!, m.data).error, m.id).toBeNull();
  });

  it("identifiants uniques, données connues, mêmes colonnes dans les deux versions", () => {
    expect(new Set(DATA_MISSIONS.map((m) => m.id)).size).toBe(DATA_MISSIONS.length);
    for (const c of DATA_CHAPTERS) for (const m of c.missions) expect(m.id.startsWith(`${c.id}-`) && m.data.every((d) => d in DATA)).toBe(true);
    const shape = (d: unknown) => (Array.isArray(d) && typeof d[0] === "object" ? Object.keys(d[0]) : typeof d);
    for (const k of Object.keys(DATA)) expect(shape(VARIANT[k])).toEqual(shape(DATA[k]));
    // la médiane se lit au milieu, et il n'y a qu'un champion
    for (const d of [DATA, VARIANT]) expect((d.salaires as number[]).length % 2).toBe(1);
  });

  it("une autre façon de faire passe aussi", () => {
    expect(judge("data-1-3", 'quantites = []\nfor v in ventes:\n    quantites.append(v["quantite"])\nrecord = 0\nfor q in quantites:\n    if q > record:\n        record = q').ok).toBe(true);
    expect(judge("data-3-1", 'q = [v["quantite"] for v in ventes]\nmoyenne = round(sum(q) / len(q), 1)').ok).toBe(true);
    expect(judge("data-4-1", "import matplotlib.pyplot as plt\nplt.bar(boutiques, clients)").ok).toBe(true);
    expect(judge("data-5-1", sol("data-5-1").replace("plt.show()", "plt.ylim(0, 1200)\nplt.show()")).ok).toBe(true);
    expect(judge("data-6-3", 'plt.plot(mois, pluie)\nplt.title("La saison sèche")\nplt.ylabel("mm")').ok).toBe(true);
  });

  it("les raccourcis sont refusés, avec la raison", () => {
    expect(judge("data-1-1", "nombre = 12").message).toContain("sans recopier");
    expect(judge("data-1-4", "recette = 44100").message).toContain("sans recopier");
    expect(judge("data-5-4", sol("data-5-4") + '\ngagnante = "Bacongo"').message).toContain("sans recopier");
    expect(judge("data-6-1", 'phrase = "Le champion est Manioc avec 15000 FCFA."').message).toContain("sans recopier");
    expect(judge("data-6-3", 'plt.bar(["a", "b", "c"], [1, 2, 3])\nplt.title("Mon titre")\nplt.ylabel("FCFA")').message).toContain("sans recopier");
    expect(judge("data-4-2", "plt.bar(mois, pluie)").message).toContain("plt.plot");
    expect(judge("data-4-2", "plt.plot(mois, pluie)").message).toContain("titre");
    expect(judge("data-5-1", sol("data-5-1").replace("plt.show()", "plt.ylim(900, 1100)")).message).toContain("zéro");
    expect(judge("data-5-3", findDataMission("data-5-3")!.starter!).message).toContain("ordre");
    expect(judge("data-1-1", "x = 1").message).toContain("nombre");
  });
});

describe("plt et les données", () => {
  const err = (code: string) => runData(code, ["boutiques", "clients"]).error;
  it("explique une erreur, avec la ligne de l'élève", () => {
    expect(err("a = 1\nprint(b)")).toMatchObject({ line: 2 });
    expect(err("a = 1\nplt.bar(boutiques, [1, 2])")).toMatchObject({ line: 2, message: expect.stringContaining("3 nom(s) mais 2") });
    expect(err("plt.bar(clients, boutiques)")!.message).toContain("pas un nombre");
    expect(err("plt.bar({}, 3)")!.message).toContain("deux listes");
    expect(err("plt.scatter(boutiques, clients)")!.message).toContain("nombres");
    expect(err("plt.ylim(5, 1)")!.message).toContain("plus petit");
    expect(err("plt = 3")!.message).toContain("réservé");
    expect(err("while True:\n    a = 1")).not.toBeNull();
  });
  it("plusieurs graphiques, et les parts d'un camembert", () => {
    const { charts } = runData('plt.pie(clients, labels=boutiques)\nplt.title("A")\nplt.show()\nplt.plot([1, 2], [3, 4])', ["boutiques", "clients"]);
    expect(charts.map((c) => [c.series[0].kind, c.title, c.series[0].x[0]])).toEqual([["pie", "A", "Poto-Poto"], ["plot", "", 1]]);
  });
  it("l'éditeur suggère les commandes de plt, et accepte l'import habituel", () => {
    expect(getCompletions("plt.yl", 6, "python")!.items.map((i) => i.label)).toEqual(["ylim", "ylabel"]);
    expect(diagnose("import matplotlib.pyplot as plt\nplt.pie(clients, labels=boutiques)", "python", dataPrelude(["boutiques", "clients"]))).toBeNull();
  });
});

it("a sa propre adresse, et le serveur revérifie", () => {
  expect(pathFor(routeForTarget("data-2"))).toBe("/donnees/data-2");
  expect(routeFromPath("/donnees/data-2")).toEqual({ view: "data", partChapter: "data-2" });
  expect(routeFromPath("/data/data-2")).toBeNull();
  const r = verifyNewCompletions({ completed: { "data-1-1": true, "data-1-4": true }, code: { "data-1-1": sol("data-1-1"), "data-1-4": "recette = 44100" } }, {});
  expect(r.rejected).toEqual(["data-1-4"]);
});
