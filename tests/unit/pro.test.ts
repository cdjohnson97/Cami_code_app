import { describe, expect, it } from "vitest";
import { CORE, lockedBy, findProExercise, findProModule, isProId, JOBS, judgePro, MAX_PRO, PRO_EXERCISES, PRO_MODULES, PROJECT, remaining, solutionOf } from "@/lib/pro/course";
import { completedCount, findChapterEntry, totalExerciseCount } from "@/lib/progress";
import { allRouteSegments, pathFor, routeForTarget, routeFromPath, titleFor } from "@/lib/routes";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";
import { weekActivity } from "@/lib/resume";
import { PART_META } from "@/lib/partMeta";

const ex = (id: string) => findProExercise(id)!;
const sol = (id: string) => solutionOf(ex(id));
const all = (list: { id: string }[]) => Object.fromEntries(list.map((e) => [e.id, true]));

describe("KyaCode Pro", () => {
  it.each(PRO_EXERCISES.map((e) => [e.id, e] as const))("%s : le départ échoue, la solution réussit", (_id, e) => {
    expect(judgePro(e, "").ok).toBe(false);
    if (e.kind === "write") expect(judgePro(e, e.starter ?? e.placeholder).ok).toBe(false);
    if (e.kind === "pick") expect(judgePro(e, e.items.map((_, i) => i).join(",")).ok).toBe(false); // tout cocher ne marche pas
    const v = judgePro(e, solutionOf(e));
    expect(v.message).toBe(e.win);
    expect(v.ok).toBe(true);
    expect(solutionOf(e).length).toBeLessThan(MAX_PRO);
  });

  it("identifiants uniques, rangés dans leur module, jamais mêlés au parcours des élèves", () => {
    expect(new Set(PRO_EXERCISES.map((e) => e.id)).size).toBe(PRO_EXERCISES.length);
    for (const m of PRO_MODULES) for (const e of m.exercises) expect(e.id.startsWith(`pro-${m.id}-`)).toBe(true);
    expect(completedCount(all(PRO_EXERCISES))).toBe(0);
    expect(totalExerciseCount()).toBe(220);
    expect(Object.keys(PART_META)).not.toContain("pro");
    for (const m of PRO_MODULES) expect(findChapterEntry(m.id)).toBeUndefined();
    const now = Date.now();
    expect(weekActivity({ "pro-vente-1": now, "a1-1": now }, now).at(-1)!.count).toBe(1);
  });

  it("le texte s'adresse à des adultes : vouvoiement, « intelligence artificielle » en entier", () => {
    const shown = JSON.stringify(PRO_MODULES, (k, v) => (k === "model" || k === "reply" || k === "prompt" || k === "starter" ? undefined : v));
    expect(shown).not.toMatch(/\bIA\b/);
    for (const m of PRO_MODULES) for (const t of [m.goal, ...m.lesson, m.real.text]) expect(t).not.toMatch(/\b(tu|tes|toi)\b/i);
  });

  it("les messages disent ce qui ne va pas", () => {
    expect(judgePro(ex("pro-comprendre-2"), "1").message).toBe("Pas encore : il en manque 2.");
    expect(judgePro(ex("pro-comprendre-2"), "0,1,3,5")).toMatchObject({ ok: false, message: "Pas encore : 1 choix est en trop.", marks: [false, true, null, true, null, true] });
    expect(judgePro(ex("pro-comprendre-1"), "0,0,1").message).toContain("Rangez chaque élément");
    expect(judgePro(ex("pro-comprendre-1"), "0,0,0,1,2,2").message).toBe("Un élément est mal rangé.");
  });

  it("plusieurs façons d'écrire passent, les oublis sont refusés", () => {
    const ok = (id: string, t: string) => expect(judgePro(ex(id), t)).toMatchObject({ ok: true });
    const no = (id: string, t: string, why: RegExp) => { const v = judgePro(ex(id), t); expect(v.ok).toBe(false); expect(v.message).toMatch(why); };
    ok("pro-demander-3", "Peux-tu rédiger un SMS pour inviter nos clients fidèles à la soirée du vendredi 22 janvier à 18h ? Reste simple et court.");
    no("pro-demander-3", "Écris un message chaleureux et court pour inviter nos clients fidèles à une soirée.", /jour et l’heure/);
    ok("pro-ecrire-3", "Cher Monsieur Okemba, je suis désolée mais je ne pourrai pas vous recevoir mardi. Est-ce que jeudi à 10h vous convient ?");
    no("pro-ecrire-3", "Bonjour Monsieur, désolé pour mardi, tu es libre jeudi à 10 h ?", /vous/);
    no("pro-proteger-3", "Écris une lettre à Destin Moukoko pour refuser son avance sur salaire, merci.", /EMPLOYÉ/);
    no("pro-proteger-3", "Écris une lettre à [EMPLOYÉ], qui gagne 320 000 FCFA, pour refuser son avance.", /salaire/);
    no("pro-vente-3", "Bonjour Madame, je comprends. Il est garanti 6 mois et je vous fais une remise. Vous venez ?", /remise/);
    ok("pro-vente-3", "Bonjour, je comprends votre remarque. Je ne peux pas faire de remise, mais il est garanti six mois. Souhaitez-vous l’essayer ?");
    ok("pro-comptabilite-2", "Je suis sur Google Sheets. J’ai des montants dans la colonne D et un statut dans la colonne E. Quelle formule fait le total de ceux qui sont en retard ?");
    const p = "Ma tâche: écrire les relances du mois\nMa demande à l’outil: Rédige une relance polie de six lignes pour [CLIENT], facture [NUMÉRO], avec une date limite de paiement claire.\nCe que je vérifie: le montant et l’échéance\nCe que je ne donne pas: les noms des clients";
    ok("pro-projet-1", p);
    no("pro-projet-1", p.replace("les noms des clients", ""), /resteront chez vous/);
  });

  it("l'attestation : le tronc commun, un métier, le projet", () => {
    const base = all([...CORE, PROJECT].flatMap((m) => m.exercises));
    expect(remaining({})).toHaveLength(CORE.length + 2);
    expect(remaining(base)).toEqual(["Un métier au choix"]);
    for (const j of JOBS) expect(remaining({ ...base, ...all(j.exercises) })).toEqual([]);
  });

  it("a ses adresses, et le serveur revérifie", () => {
    expect(pathFor(routeForTarget("pro"))).toBe("/pro");
    expect(pathFor(routeForTarget("pro/vente"))).toBe("/pro/vente");
    expect(routeFromPath("/pro/vente")).toEqual({ view: "pro", partChapter: "vente" });
    expect(routeFromPath("/pro/inconnu")).toBeNull();
    expect(routeFromPath("/pro/certificat")).not.toBeNull();
    expect(titleFor(routeForTarget("pro/vente"))).toBe("Commerce et vente · KyaCode Pro");
    expect(allRouteSegments()).toContainEqual(["pro", "projet"]);
    expect(findProModule("vente")).toBeTruthy();
    const r = verifyNewCompletions({ completed: { "pro-comprendre-1": true, "pro-verifier-2": true }, code: { "pro-comprendre-1": sol("pro-comprendre-1"), "pro-verifier-2": "0" } }, {});
    expect(r.rejected).toEqual(["pro-verifier-2"]);
    expect(isProId("projet")).toBe(false);
  });
});

it("les modules s'ouvrent l'un après l'autre, puis les métiers, puis le projet", () => {
  const done = (...mods: typeof CORE) => Object.fromEntries(mods.flatMap((m) => m.exercises.map((e) => [e.id, true])));
  expect(lockedBy(CORE[0], {})).toBeNull();
  expect(lockedBy(CORE[1], {})?.title).toBe(CORE[0].title);
  expect(lockedBy(CORE[1], done(CORE[0]))).toBeNull();
  expect(lockedBy(CORE[3], done(CORE[0]))?.title).toBe(CORE[1].title);
  expect(lockedBy(JOBS[2], done(...CORE.slice(0, 7)))?.title).toBe(CORE[7].title);
  expect(lockedBy(JOBS[2], done(...CORE))).toBeNull();
  expect(lockedBy(PROJECT, done(...CORE))?.to).toBe("pro");
  expect(lockedBy(PROJECT, done(...CORE, JOBS[1]))).toBeNull();
  expect(lockedBy(CORE[5], done(CORE[5]))).toBeNull(); // déjà terminé : toujours ouvert
});
