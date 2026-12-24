import crypto from "node:crypto";

// Codes d'invitation d'une classe : 6 majuscules/chiffres sans caractères ambigus, tirés avec le hasard sûr de Node
// (celui de Math.random se devine).
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const makeCode = () => Array.from({ length: 6 }, () => CHARS[crypto.randomInt(CHARS.length)]).join("");
