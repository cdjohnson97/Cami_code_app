import { describe, expect, it } from "vitest";
import { comparePassword, generatePassword, hashPassword, makePasswordSalt } from "@/lib/passwordHash";
import { passwordProblem } from "@/lib/credentials";

describe("mots de passe des comptes créés par l'admin", () => {
  it("génère un mot de passe valable, lisible et différent à chaque fois", () => {
    const a = generatePassword();
    expect(passwordProblem(a)).toBeNull();
    expect(a).toMatch(/^[a-km-z2-9]{4}-[a-km-z2-9]{4}-[a-km-z2-9]{4}$/);
    expect(generatePassword()).not.toBe(a);
  });
  it("le hachage se vérifie et refuse un autre mot de passe", async () => {
    const salt = makePasswordSalt();
    const h = await hashPassword("bonjour-kya", salt);
    expect(await comparePassword("bonjour-kya", h, salt)).toBe(true);
    expect(await comparePassword("bonjour-kyo", h, salt)).toBe(false);
  });
});
