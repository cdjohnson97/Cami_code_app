// Liens d'invitation à une classe (QR codes) et redirection après connexion.

/** Chemin de la page qui fait rejoindre une classe, code inclus. */
export function classJoinPath(code: string): string {
  return `/rejoindre?code=${encodeURIComponent(code)}`;
}

/**
 * URL complète encodée dans le QR code d'une classe. `NEXT_PUBLIC_APP_URL` garde la priorité
 * (utile si l'enseignant·e ouvre l'app par une adresse que les élèves ne peuvent pas joindre) ;
 * sinon, l'origine de la page affichée. À n'appeler que côté navigateur.
 */
export function classJoinUrl(code: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || window.location.origin).replace(/\/+$/, "");
  return base + classJoinPath(code);
}

/**
 * Chemin interne sûr où revenir après la connexion (`/login?callbackUrl=…`). Tout ce qui
 * pourrait sortir du site (`//hote`, `/\hote`, `https://…`) est remplacé par l'accueil.
 */
export function safeCallbackUrl(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  return raw;
}

/** Page de connexion qui ramène ensuite à `path`. */
export function loginUrlFor(path: string): string {
  return `/login?callbackUrl=${encodeURIComponent(path)}`;
}
