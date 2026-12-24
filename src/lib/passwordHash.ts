import crypto from "node:crypto";
import { promisify } from "node:util";

// En arrière-plan : le calcul est long exprès, et ne doit pas figer le serveur pour tout le monde pendant une connexion.
const pbkdf2 = promisify(crypto.pbkdf2);

// Hachage des mots de passe (serveur seulement) : pbkdf2 SHA-512, 100 000 itérations + sel.
// Partagé par la connexion email (auth.ts) et la création d'un compte enseignant par l'admin.

export function makePasswordSalt() {
  return crypto.randomBytes(16).toString("hex");
}

export async function hashPassword(password: string, salt: string) {
  return (await pbkdf2(password, salt, 100_000, 64, "sha512")).toString("hex");
}

export async function comparePassword(password: string, storedHash: string, storedSalt: string) {
  const computed = Buffer.from(await hashPassword(password, storedSalt), "hex");
  const stored = Buffer.from(storedHash, "hex");
  // Comparaison à temps constant : ne pas révéler par le temps de réponse combien d'octets concordent.
  return computed.length === stored.length && crypto.timingSafeEqual(computed, stored);
}

// Sans l, 1, 0, o : un mot de passe qu'on peut dicter ou recopier sans se tromper.
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/** Mot de passe provisoire lisible, ex. « k7mr-q2xe-9hpa » (~60 bits). */
export function generatePassword() {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}
