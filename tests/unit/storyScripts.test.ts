import { describe, expect, it } from "vitest";
import { checkTrip, LOOP_MAX, runLoop, runWeather, TRIP_BUDGET, type Result } from "@/lib/storyScripts";

/** The mistake Kya points out (fails the test if the program was accepted). */
function oops(r: Result) {
  if (r.ok) throw new Error(`programme accepté alors qu'une erreur était attendue : ${JSON.stringify(r.steps)}`);
  return r.oops;
}

describe("runLoop (la boucle de Kya)", () => {
  it("répète le corps de la boucle, avec la valeur de i", () => {
    const r = runLoop("POUR i DE 1 A 3\n    sauter()\n    AFFICHER(i)\nFINPOUR");
    expect(r).toEqual({
      ok: true,
      steps: [
        { kind: "act", act: "sauter", i: 1 },
        { kind: "say", text: "1", i: 1 },
        { kind: "act", act: "sauter", i: 2 },
        { kind: "say", text: "2", i: 2 },
        { kind: "act", act: "sauter", i: 3 },
        { kind: "say", text: "3", i: 3 },
      ],
    });
  });

  it("accepte FAIRE, FIN POUR, À accentué, des actions hors boucle et un texte entre guillemets", () => {
    const r = runLoop("saluer()\npour k de 2 à 3 faire\n  AFFICHER('Youpi')\nFIN POUR\napplaudir()");
    expect(r.ok).toBe(true);
    if (r.ok)
      expect(r.steps).toEqual([
        { kind: "act", act: "saluer", i: undefined },
        { kind: "say", text: "Youpi", i: 2 },
        { kind: "say", text: "Youpi", i: 3 },
        { kind: "act", act: "applaudir", i: undefined },
      ]);
  });

  it("autorise exactement LOOP_MAX tours", () => {
    expect(runLoop(`POUR i DE 1 A ${LOOP_MAX}\nsauter()\nFINPOUR`).ok).toBe(true);
  });

  it.each<[string, string, string, number | undefined]>([
    ["programme vide", "  \n\n", "Ton programme est vide", undefined],
    ["AFFICHER sans argument", "AFFICHER()", "AFFICHER a besoin de quelque chose à afficher", 1],
    ["action presque connue", "sauterr()", "« sauterr() » ? Je ne connais pas… Tu voulais dire sauter() ?", 1],
    ["action inconnue", "programmer()", "« programmer() » ? Je ne sais pas faire ça !", 1],
    ["mauvaise variable dans la boucle", "POUR i DE 1 A 2\nAFFICHER(x)\nFINPOUR", "La variable « x » n'existe pas ici. Dans ta boucle, la variable s'appelle i.", 2],
    ["texte sans guillemets hors boucle", "AFFICHER(Youpi)", "« Youpi » ? Cette variable n'existe pas. Pour afficher un texte, mets-le entre guillemets : AFFICHER(\"Youpi\")", 1],
    ["expression non gérée", "AFFICHER(1 + 2)", "Je n'arrive pas à afficher ça. Essaie AFFICHER(\"un texte\") ou AFFICHER(i).", 1],
    ["parenthèses oubliées", "sauter", "Il manque les parenthèses : écris sauter().", 1],
    ["boucle dans une boucle", "POUR i DE 1 A 2\nPOUR j DE 1 A 2\nsauter()\nFINPOUR\nFINPOUR", "Une boucle dans une boucle ?", 2],
    ["POUR incomplet dans une boucle", "POUR i DE 1 A 2\nPOUR\nFINPOUR", "Une boucle dans une boucle ?", 2],
    ["ligne incomprise", "sauter() sauter()", "Ligne 1 : je n'ai pas compris « sauter() sauter() ».", 1],
    ["borne qui n'est pas un nombre", "POUR i DE 1 A n\nsauter()\nFINPOUR", "« n » ? Je ne connais pas sa valeur. Écris un nombre, par exemple POUR i DE 1 A 3.", 1],
    ["boucle à l'envers", "POUR i DE 3 A 1\nsauter()\nFINPOUR", "De 3 à 1 ? La boucle ne tourne pas une seule fois", 1],
    ["trop de tours", `POUR i DE 1 A ${LOOP_MAX + 1}\nsauter()\nFINPOUR`, `${LOOP_MAX + 1} fois ?! Pitié, je suis un petit robot : ${LOOP_MAX} fois maximum.`, 1],
    ["ligne POUR mal écrite", "POUR i 1 A 3\nsauter()\nFINPOUR", "La ligne POUR s'écrit comme ça : POUR i DE 1 A 3.", 1],
    ["FINPOUR tout seul", "sauter()\nFINPOUR", "Un FINPOUR tout seul ?", 2],
    ["FINPOUR oublié", "sauter()\nPOUR i DE 1 A 3\nsauter()", "Il manque FINPOUR à la fin", 2],
    ["boucle vide", "POUR i DE 1 A 3\nFINPOUR", "Ta boucle est vide", undefined],
  ])("%s → message précis", (_name, src, text, line) => {
    const o = oops(runLoop(src));
    expect(o.text).toContain(text);
    expect(o.line).toBe(line);
  });

  it("donne une humeur adaptée à chaque erreur", () => {
    expect(oops(runLoop("POUR i DE 3 A 1\nsauter()\nFINPOUR")).mood).toBe("sleep");
    expect(oops(runLoop("POUR i DE 1 A 50\nsauter()\nFINPOUR")).mood).toBe("crossed");
    expect(oops(runLoop("POUR i DE 1 A 2\nPOUR j DE 1 A 2\nFINPOUR\nFINPOUR")).mood).toBe("wink");
  });
});

describe("runWeather (la météo)", () => {
  it.each([
    ['meteo = "soleil"', "soleil", "soleil"],
    ["meteo='pluie'", "pluie", "pluie"],
    ['  meteo = "orage"  ', "orage", "orage"],
    ['meteo = "brouillard"', "brouillard", "autre"],
  ])("%s → branche %s", (line, value, branch) => {
    expect(runWeather(line)).toEqual({ ok: true, value, branch });
  });

  it.each([
    ["ligne vide", "   ", 'Écris une valeur pour la météo, par exemple : meteo = "soleil"'],
    ["== au lieu de =", 'meteo == "soleil"', "Deux == servent à comparer."],
    ["accent dans le nom", 'météo = "soleil"', "la variable s'appelle meteo, sans accent ni majuscule"],
    ["majuscule dans le nom", 'Meteo = "soleil"', "la variable s'appelle meteo, sans accent ni majuscule"],
    ["autre variable", 'temps = "soleil"', "La ligne doit commencer par meteo = …"],
    ["guillemet fermant oublié", 'meteo = "soleil', "Il manque un guillemet à la fin du texte !"],
    ["texte sans guillemets", "meteo = soleil", 'Sans guillemets, Python cherche une variable nommée soleil… qui n\'existe pas ! Écris "soleil".'],
    ["valeur qui n'est pas un texte", "meteo = 42", "La météo, c'est un texte : mets-la entre guillemets."],
  ])("%s → message précis", (_name, line, text) => {
    const r = runWeather(line);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.oops.text).toContain(text);
  });
});

describe("checkTrip (la valise)", () => {
  it("accepte les trois indispensables (et les souvenirs ne sont pas obligatoires)", () => {
    expect(checkTrip(["vol", "hotel", "activites"])).toEqual({ ok: true });
  });

  it.each([
    [[], "vol", "Sans billet d'avion, pas de Pointe-Noire !"],
    [["hotel", "activites"], "vol", "Sans billet d'avion"],
    [["vol", "activites", "souvenirs"], "hotel", "Sans hôtel, où vais-je dormir ?"],
    [["vol", "hotel"], "activites", "Sans activités, je vais m'ennuyer"],
  ])("signale l'indispensable manquant (%j → %s), un à la fois", (packed, item, text) => {
    const r = checkTrip(packed);
    expect(r).toMatchObject({ ok: false, reason: "missing", item });
    if (!r.ok) expect(r.text).toContain(text);
  });

  it("refuse un budget dépassé, avec le total", () => {
    const r = checkTrip(["vol", "hotel", "activites", "souvenirs"]);
    expect(r).toEqual({ ok: false, reason: "budget", text: "160\u00a0000 FCFA ? C'est plus que mes 150\u00a0000 FCFA ! Retire ce qui n'est pas indispensable.", item: undefined });
  });

  it("se moque du yacht quand il fait dépasser le budget", () => {
    const r = checkTrip(["vol", "hotel", "activites", "yacht"]);
    expect(r).toMatchObject({ ok: false, reason: "budget", item: "yacht" });
    if (!r.ok) expect(r.text).toContain("Un yacht ?!");
  });
});
