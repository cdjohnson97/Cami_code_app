// Où tourne le parcours : le site (web), le logiciel Windows (Electron) ou l'appli Android (Capacitor).
// Les applis exposent un petit pont, `window.kyacodeNatif` (voir electron/preload.cjs). Sur le web il n'existe pas.

export type Plateforme = "web" | "electron" | "android";

export interface PontNatif {
  plateforme: "electron" | "android";
  /** Adresse du serveur KyaCode (comptes, classes), ex. https://cami-ze8d.onrender.com. */
  serveur: string;
  /** Jeton d'appareil de 90 jours (lib/app/token.ts), rangé chiffré par l'appli. */
  lireJeton(): Promise<string | null>;
  ecrireJeton(jeton: string | null): Promise<void>;
  /** Ouvre une adresse dans le vrai navigateur (connexion Google, liens externes). */
  ouvrirExterne(url: string): Promise<void>;
  /** Le code reçu par kyacode://auth?code=… après la connexion dans le navigateur. */
  surConnexion(rappel: (code: string) => void): () => void;
  /** Remplace tous les rappels programmés (lib/rappels.ts) : notifications locales, même fenêtre fermée. */
  programmerRappels(rappels: { id: number; dans: number; titre: string; texte: string }[]): Promise<void>;
  version(): string;
}

declare global {
  interface Window {
    kyacodeNatif?: PontNatif;
  }
}

export function pontNatif(): PontNatif | null {
  return (typeof window !== "undefined" && window.kyacodeNatif) || null;
}
export function plateforme(): Plateforme {
  return pontNatif()?.plateforme ?? "web";
}
export function estAppli(): boolean {
  return plateforme() !== "web";
}
