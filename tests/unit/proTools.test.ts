import { describe, expect, it } from "vitest";
import { clean, restore } from "@/lib/pro/clean";
import { buildPrompt, EMPTY, FIELDS, MAX_LIBRARY, missing, MODELS, readLibrary, withSaved, type Saved } from "@/lib/pro/prompts";
import { duration, EXAMPLE, gain, readTasks, totals } from "@/lib/pro/time";

const masked = (t: string) => clean(t).text;

describe("nettoyeur de données", () => {
  it.each([
    ["Écris à Destin Moukoko, matricule 4471, téléphone 05 111 22 33.", ["Destin", "Moukoko", "4471", "05 111"]],
    ["Mme Mabiala a appelé. Rappeler Mabiala lundi.", ["Mabiala"]],
    ["Bonjour Grâce Okemba, votre compte n° 0012-88-451 est ouvert.", ["Grâce", "Okemba", "0012-88-451"]],
    ["Joindre junior.b+pro@exemple.co.test ou +242 06 612 34 56", ["junior.b", "612 34 56"]],
    ["Dr N'Guesso et M. Jean-Paul LOEMBA", ["Guesso", "Jean-Paul", "LOEMBA"]],
    ["IBAN FR76 3000 6000 0112 3456 7890 189 merci", ["3000 6000", "189"]],
    ["Née le 12 mars 1990, elle habite 14 bis avenue de l’Indépendance, Brazzaville", ["1990", "Indépendance"]],
    ["Né le 03/04/1988. Carte 4970 1012 3456 7890", ["03/04/1988", "4970"]],
    ["Passeport : 12AB34567 ; mot de passe : kya2026!", ["12AB34567", "kya2026"]],
    ["Téléphone:0661123456", ["0661123456"]],
  ])("%s", (text, secrets) => {
    const out = masked(text);
    for (const s of secrets) expect(out, out).not.toContain(s);
  });

  it("laisse les montants, les dates et les mots courants", () => {
    for (const t of ["Loyer : 250 000 FCFA par mois, à payer avant le 5.", "Total 1 500 000 000 FCFA", "Livraison le 12.05.2026 et le 03/04/2027", "Bonjour Madame, Merci Beaucoup", "Commande n° 2148, 12 chaises", "Réunion Lundi Matin à 09 h 30"])
      expect(masked(t).replace("Merci Beaucoup", ""), t).not.toMatch(/\[/);
  });

  it("la même personne garde la même étiquette, et la réponse retrouve les vraies données", () => {
    const text = "Destin Moukoko a écrit. Destin Moukoko attend. Mail : d@x.test";
    const c = clean(text);
    expect(c.text).toBe("[Nom 1] a écrit. [Nom 1] attend. Mail : [Email 1]");
    expect(c.found[0]).toMatchObject({ value: "Destin Moukoko", count: 2 });
    expect(restore(c.text, c.found)).toBe(text);
    expect(restore("Cher [nom 1], [autre chose]", c.found)).toBe("Cher Destin Moukoko, [autre chose]");
  });
  it("une étiquette déjà dans le texte n'est pas réutilisée", () => {
    const text = "[Nom 1] et Destin Moukoko";
    const c = clean(text);
    expect(c.text).toBe("[Nom 1] et [Nom 2]");
    expect(restore(c.text, c.found)).toBe(text);
  });
  it("on peut ajouter un mot, en laisser un, et ce qui est douteux est signalé", () => {
    const text = "Le projet Mangue avec Exaucé à Pointe Noire.";
    const c = clean(text);
    expect(c.doubts).toEqual(expect.arrayContaining(["Mangue", "Exaucé"]));
    expect(clean(text, ["exaucé"]).text).toContain("avec [Autre 1] à");
    expect(clean(text, [], ["Pointe Noire"]).text).toContain("Pointe Noire");
    expect(clean("rien", ["", "  ", "(a+"]).text).toBe("rien");
  });
  it("un très long texte reste rapide", () => {
    const t0 = performance.now();
    clean(("Destin Moukoko 05 111 22 33 " + "a".repeat(200) + " " + "1 ".repeat(60) + "\n").repeat(60));
    clean("A".repeat(20_000));
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});

describe("atelier de consignes", () => {
  it("assemble les cases remplies, et dit ce qui manque", () => {
    expect(buildPrompt(EMPTY)).toBe("");
    expect(buildPrompt({ ...EMPTY, but: " Écrire ", limites: "Rien inventer", ask: false })).toBe("But : Écrire\n\nLimites : Rien inventer");
    expect(buildPrompt({ ...EMPTY, but: "x" })).toContain("pose-moi tes questions");
    expect(missing({ ...EMPTY, but: "x" }).map((f) => f.id)).toEqual(["contexte", "format", "limites"]);
    for (const m of MODELS) expect(missing(m)).toEqual([]);
    for (const t of [...MODELS.map(buildPrompt), ...FIELDS.map((f) => f.example)]) expect(clean(t).found, t).toEqual([]); // pas de fausse alerte
  });
  it("la bibliothèque se relit, remplace le même nom, refuse de déborder", () => {
    const s = (id: string, name: string, but = "b"): Saved => ({ ...EMPTY, id, name, but });
    const one = withSaved([], s("1", "Mail"))!;
    expect(readLibrary(one)).toEqual([s("1", "Mail")]);
    expect(readLibrary(withSaved(readLibrary(one), s("2", " mail ", "c"))!).map((x) => x.id)).toEqual(["2"]);
    const full = Array.from({ length: 14 }, (_, i) => s(String(i), `n${i}`, "x".repeat(1200)));
    expect(withSaved(full, s("z", "z", "x".repeat(MAX_LIBRARY)))).toBeNull();
    for (const bad of [undefined, "", "{}", "[1,null,{}]", "pas du json"]) expect(readLibrary(bad)).toEqual([]);
  });
});

describe("calculateur de temps", () => {
  const tasks = EXAMPLE.map((t, i) => ({ ...t, id: String(i) }));
  it("additionne, classe, et montre une perte comme une perte", () => {
    const t = totals(tasks);
    expect(t.now).toBe(250 + 120 + 160 + 270);
    expect(t.saved).toBe(100 + 70 + 40);
    expect(t.yearHours).toBe(161);
    expect(t.best.map((x) => x.name)).toEqual(["Répondre aux mails", "Écrire un compte rendu", "Préparer un devis"]);
    const slow = { id: "s", name: "x", times: 2, now: 5, then: 9 };
    expect(gain(slow)).toBe(-8);
    expect(totals([slow])).toMatchObject({ saved: -8, best: [], worse: [slow] });
  });
  it("durées et données relues sans danger", () => {
    expect([95, 40, 120, 0, -61].map(duration)).toEqual(["1 h 35", "40 min", "2 h", "0 min", "1 h 01"]);
    expect(readTasks(JSON.stringify(tasks))).toEqual(tasks);
    expect(readTasks('[{"id":"a","times":-3,"now":"x","then":1e9}]')).toEqual([{ id: "a", name: "", times: 0, now: 0, then: 2400 }]);
    expect(readTasks("[")).toEqual([]);
  });
});
