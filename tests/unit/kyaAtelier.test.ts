import { describe, expect, it } from "vitest";
import { ATELIER_RECIPES, ATELIER_STARTER, runAtelier } from "@/lib/kyaAtelier";
import { DEFAULT_LOOK, type OutfitId } from "@/lib/kyaLook";

const free = (id: OutfitId) => ["aucune", "casquette", "lunettes", "noeud"].includes(id);

describe("l'atelier par le code", () => {
  it("le programme de départ (une classe) habille Kya et la fait danser", () => {
    const r = runAtelier(ATELIER_STARTER, DEFAULT_LOOK, free);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.look).toEqual({ color: "emeraude", outfit: "lunettes" });
    expect(r.events.map((e) => e.kind)).toEqual(["peindre", "porter", "dire", "geste", "geste"]);
  });

  it("toutes les recettes marchent avec les tenues gratuites", () => {
    for (const rec of ATELIER_RECIPES) expect(runAtelier(rec.code, DEFAULT_LOOK, free).ok, rec.id).toBe(true);
  });

  it("accepte un code couleur, les accents et quelques synonymes", () => {
    const r = runAtelier('kya.peindre("#2a9d8f")\nkya.peindre("Émeraude")\nkya.peindre("rouge")', DEFAULT_LOOK, free);
    expect(r.ok && r.events).toEqual([
      { kind: "peindre", color: "#2A9D8F" },
      { kind: "peindre", color: "emeraude" },
      { kind: "peindre", color: "corail" },
    ]);
  });

  it("explique une couleur inconnue ou un code mal écrit", () => {
    const a = runAtelier('kya.peindre("turquoise")', DEFAULT_LOOK, free);
    expect(!a.ok && a.text).toContain("Je ne connais pas la couleur « turquoise »");
    const b = runAtelier('kya.peindre("#12345")', DEFAULT_LOOK, free);
    expect(!b.ok && b.text).toContain("n'est pas un code couleur");
  });

  it("refuse une tenue pas encore débloquée", () => {
    const r = runAtelier('kya.porter("couronne")', DEFAULT_LOOK, free);
    expect(!r.ok && r.text).toBe("Couronne ? Pas encore débloquée ! Continue le parcours pour la gagner. 🔒");
  });

  it("traduit les erreurs de l'interpréteur, avec la ligne dans le code de l'élève", () => {
    const a = runAtelier("kya.sauter()\nkya.voler()", DEFAULT_LOOK, free);
    expect(a).toMatchObject({ ok: false, line: 2 });
    expect(!a.ok && a.text).toContain("Je ne sais pas faire voler()");
    const b = runAtelier("Kya.sauter()", DEFAULT_LOOK, free);
    expect(!b.ok && b.text).toContain("je m'appelle kya, en minuscules");
    const c = runAtelier("kya.peindre()", DEFAULT_LOOK, free);
    expect(!c.ok && c.text).toContain('kya.peindre("…")');
    expect(!a.ok && a.events).toEqual([{ kind: "geste", gesture: "sauter" }]);
  });

  it("un programme vide ou qui ne demande rien", () => {
    expect(runAtelier("  ", DEFAULT_LOOK, free).ok).toBe(false);
    const r = runAtelier("x = 1", DEFAULT_LOOK, free);
    expect(!r.ok && r.text).toContain("ne me demande rien");
  });

  it("s'arrête après 40 actions (boucle trop longue)", () => {
    const r = runAtelier("for i in range(100):\n    kya.sauter()", DEFAULT_LOOK, free);
    expect(r.ok && r.events.length).toBe(40);
    expect(r.ok && r.note).toContain("épuisée");
  });
});
