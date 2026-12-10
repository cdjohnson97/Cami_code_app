import { describe, expect, it } from "vitest";
import { CHATBOT, CREW_CHALLENGES, ESCALIER, FUSEE, GRAND8, GUICHET, PIQUENIQUE, toBeats, type Challenge, type Verdict } from "@/lib/storyChallenges";

const CHALLENGES: Challenge[] = [GRAND8, FUSEE, ESCALIER, GUICHET, PIQUENIQUE, CHATBOT, ...CREW_CHALLENGES];
const crew = (id: string) => CREW_CHALLENGES.find((c) => c.id === id)!;
/** Everything Kya says, on one line (to look for a message). */
const words = (v: Verdict) => v.say.map((s) => s.text).join(" ");

describe("les 13 défis de l'histoire", () => {
  it("sont bien 13, avec des identifiants uniques", () => {
    expect(CHALLENGES).toHaveLength(13);
    expect(CREW_CHALLENGES.map((c) => c.id)).toEqual(["bip3", "danse", "talents", "salut", "noms", "toupie", "final"]);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(13);
  });

  describe.each(CHALLENGES.map((c) => [c.id, c] as const))("%s", (_id, ch) => {
    it("refuse le code de départ, avec une explication", () => {
      const v = ch.judge(ch.starter);
      expect(v.ok).toBe(false);
      expect(v.say.length).toBeGreaterThan(0);
      expect(words(v).trim()).not.toBe("");
    });

    it("accepte la solution", () => {
      const v = ch.judge(ch.solution);
      expect(v, words(v)).toMatchObject({ ok: true });
    });
  });
});

describe("messages d'erreur précis", () => {
  it("bip.danser() : Bip est un Sauteur, Nova sait danser", () => {
    const v = crew("danse").judge("bip.danser()");
    expect(v.ok).toBe(false);
    expect(v.line).toBe(1);
    expect(v.say).toEqual([
      { text: "Ligne 1 : Oups ! Bip est un Sauteur : sa classe n'a pas de méthode danser() ! Nova sait le faire, pas Bip.", mood: "crossed" },
    ]);
  });

  it("une méthode que plusieurs robots connaissent : « savent »", () => {
    const v = crew("salut").judge("pixel.tourner()");
    expect(words(v)).toContain("Pixel est un Musicien : sa classe n'a pas de méthode tourner() ! Bip et Nova savent le faire, pas Pixel.");
  });

  it("escalier sans marche = marche + 1 : boucle infinie expliquée", () => {
    const v = ESCALIER.judge(ESCALIER.starter);
    expect(v.ok).toBe(false);
    expect(v.say).toHaveLength(1);
    expect(v.say[0].mood).toBe("crossed");
    expect(v.say[0].text).toContain("Ta variable marche ne change jamais : ajoute marche = marche + 1 dans la boucle.");
    // Kya a commencé à grimper avant que le programme ne soit arrêté
    expect(v.steps?.length).toBeGreaterThan(0);
  });

  it("escalier : < ou <= ?", () => {
    const v = ESCALIER.judge("marche = 1\nTANT QUE marche < 6\n    monter()\n    marche = marche + 1\nFINTANTQUE");
    expect(words(v)).toContain("Je me suis arrêtée à la marche 5 : il en reste 1 !");
  });

  it("fusée : PAS -1 est refusé", () => {
    const v = FUSEE.judge("POUR i DE 5 A 1 PAS -1\n    AFFICHER(i)\nFINPOUR\ndecoller()");
    expect(v.ok).toBe(false);
    expect(words(v)).toContain("PAS n'est pas dans mon cours");
  });

  it("fusée : compter à l'endroit, et décoller dans la boucle", () => {
    expect(words(FUSEE.judge(FUSEE.starter))).toContain("c'est compter à l'endroit");
    const inside = FUSEE.judge("POUR i DE 1 A 5\n    AFFICHER(6 - i)\n    decoller()\nFINPOUR");
    expect(words(inside)).toContain("La fusée a décollé 5 fois ?!");
  });

  it("grand huit : la sécurité d'abord (Exaucé ne doit pas monter)", () => {
    const v = GRAND8.judge("SI taille >= 100 ALORS\n    monter()\nSINON\n    attendre()\nFINSI");
    expect(words(v)).toContain("Exaucé ne mesure que 110 cm");
    expect(v.checks?.map((c) => c.ok)).toEqual([false, true, true, false]);
  });

  it("guichet : Maman Albertine a 65 ans pile", () => {
    const v = GUICHET.judge("FONCTION prix(age)\n    SI age < 12 ALORS\n        RETOURNER 500\n    SINON SI age > 65 ALORS\n        RETOURNER 0\n    FINSI\n    RETOURNER 1000\nFINFONCTION");
    expect(words(v)).toContain("Maman Albertine a 65 ans pile");
  });

  it("guichet : les tarifs sont en francs CFA", () => {
    const v = GUICHET.judge(GUICHET.solution);
    expect(v.ok).toBe(true);
    expect(v.checks?.map((c) => c.detail)).toEqual(["500 FCFA", "1000 FCFA", "1000 FCFA", "0 FCFA", "0 FCFA"]);
  });

  it("pique-nique : sans eau, on a soif", () => {
    expect(words(PIQUENIQUE.judge(PIQUENIQUE.starter))).toContain('panier.append("eau")');
  });

  it("chatbot : répond à un message libre avec la fonction de l'élève", () => {
    expect(CHATBOT.ask!(CHATBOT.solution, "Merci Kya")).toEqual({ text: "Avec plaisir !" });
    expect(CHATBOT.ask!(CHATBOT.solution, '   ')).toEqual({ error: "Écris un message !" });
    // les guillemets du message ne cassent pas le programme
    expect(CHATBOT.ask!(CHATBOT.solution, 'Une "blague" ?')).toHaveProperty("text");
  });

  it("une erreur de syntaxe donne la ligne dans le code de l'élève (pas dans le prélude)", () => {
    const v = crew("bip3").judge("for i in range(3):\nbip.sauter()");
    expect(v.ok).toBe(false);
    expect(v.line).toBe(2);
  });
});

describe("toBeats (les robots bougent ensemble)", () => {
  it("regroupe le même geste de robots différents", () => {
    expect(
      toBeats([
        { who: "Bip", act: "saluer" },
        { who: "Nova", act: "saluer" },
        { who: "Pixel", act: "saluer" },
      ]),
    ).toEqual([
      [
        { who: "Bip", act: "saluer" },
        { who: "Nova", act: "saluer" },
        { who: "Pixel", act: "saluer" },
      ],
    ]);
  });

  it("sépare deux gestes du même robot, et deux gestes différents", () => {
    expect(
      toBeats([
        { who: "Bip", act: "sauter" },
        { who: "Bip", act: "sauter" },
        { who: "Nova", act: "danser" },
        { who: "Pixel", act: "applaudir" },
      ]),
    ).toEqual([[{ who: "Bip", act: "sauter" }], [{ who: "Bip", act: "sauter" }], [{ who: "Nova", act: "danser" }], [{ who: "Pixel", act: "applaudir" }]]);
  });

  it("fait parler ensemble ceux qui disent quelque chose", () => {
    const beats = toBeats([
      { who: "Bip", say: "Je suis Bip" },
      { who: "Nova", say: "Je suis Nova" },
      { who: "Nova", act: "tourner" },
    ]);
    expect(beats.map((b) => b.map((e) => e.who))).toEqual([["Bip", "Nova"], ["Nova"]]);
  });

  it("ne renvoie rien pour aucun événement", () => {
    expect(toBeats([])).toEqual([]);
  });

  it("le grand final compte les mouvements d'ensemble", () => {
    const v = crew("final").judge(crew("final").starter);
    expect(words(v)).toContain("Toute l'équipe a bougé ensemble 1 fois, il en faut 3 !");
  });
});
