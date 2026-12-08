// Règles de la connexion email / mot de passe, partagées entre le formulaire (/login) et le
// serveur (auth.ts). Le serveur reste la seule vraie barrière : le formulaire ne fait que
// prévenir l'élève plus tôt.

export const PASSWORD_MIN = 8;
/** Plafond pour qu'un mot de passe énorme ne coûte pas cher à hacher (pbkdf2, 100k itérations). */
export const PASSWORD_MAX = 128;
export const EMAIL_MAX = 254;

export function normalizeEmail(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

export function isValidEmail(email: string): boolean {
  return email.length > 0 && email.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Message d'erreur si le mot de passe ne convient pas pour créer un compte, sinon null. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Le mot de passe doit contenir au moins ${PASSWORD_MIN} caractères.`;
  if (password.length > PASSWORD_MAX) return `Le mot de passe ne doit pas dépasser ${PASSWORD_MAX} caractères.`;
  return null;
}

/**
 * Codes d'erreur renvoyés par le provider « email » (dans `?code=` ou le corps de la réponse) et
 * le message affiché pour chacun.
 */
export const LOGIN_ERROR_MESSAGES: Record<string, string> = {
  credentials: "Identifiant ou mot de passe incorrect.",
  email_taken: "Un compte existe déjà avec cet email (peut-être créé avec Google). Connectez-vous à la place.",
  invalid_email: "Cette adresse email n'est pas valide.",
  weak_password: `Le mot de passe doit contenir entre ${PASSWORD_MIN} et ${PASSWORD_MAX} caractères.`,
  rate_limited: "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
};
