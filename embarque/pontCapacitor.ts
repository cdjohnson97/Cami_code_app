// Appli Android (Capacitor) : le pont `window.kyacodeNatif` que le parcours utilise (src/lib/plateforme.ts), comme
// electron/preload.cjs pour le logiciel PC. Seulement dans le parcours embarqué : le site ne charge jamais Capacitor.
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { registerPlugin, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Preferences } from "@capacitor/preferences";
import { StatusBar } from "@capacitor/status-bar";
import { cheminEspace, destination } from "@/lib/app/espaces";
import type { PontNatif } from "@/lib/plateforme";
import { alertError } from "@/lib/swal";

/** Peint ce qu'on voit derrière les barres transparentes d'Android 15 et plus (FondPlugin.java). */
const Fond = registerPlugin<{ peindre(o: { couleur: string }): Promise<void> }>("Fond");

/** L'espace classe, prof ou admin, dans une vue posée sur le parcours (EspacePlugin.java). */
interface EspacePlugin {
  ouvrir(o: { serveur: string; chemin: string; jeton: string; sombre: boolean }): Promise<void>;
  fermer(): Promise<void>;
  retour(): Promise<{ gere: boolean }>;
  oublier(o: { serveur: string }): Promise<void>;
  addListener(nom: "sortie", f: (e: { url: string }) => void): Promise<unknown>;
  addListener(nom: "theme", f: (e: { theme: "light" | "dark" }) => void): Promise<unknown>;
  addListener(nom: "echec", f: (e: { code: number }) => void): Promise<unknown>;
}
const Espace = registerPlugin<EspacePlugin>("Espace");

const CLE_JETON = "kyacode_jeton";
const CLE_DEMANDE = "kyacode_espace_demande";
const SERVEUR = process.env.NEXT_PUBLIC_APP_URL || "https://cami-ze8d.onrender.com";

/** `kyacode://auth?code=…` → le code, sinon null. */
export function codeDeLien(lien: string | undefined | null): string | null {
  if (!lien?.startsWith("kyacode://")) return null;
  try {
    const u = new URL(lien);
    return u.host === "auth" ? u.searchParams.get("code") : null;
  } catch {
    return null;
  }
}

export function installerPontCapacitor(): void {
  // Le code de connexion peut arriver avant que le parcours écoute (appli lancée par le lien) : on le garde.
  let enAttente: string | null = null;
  const ecouteurs = new Set<(code: string) => void>();
  const recevoir = (lien: string | undefined) => {
    const code = codeDeLien(lien);
    if (!code) return;
    void Browser.close().catch(() => {});
    if (ecouteurs.size === 0) enAttente = code;
    ecouteurs.forEach((f) => f(code));
  };
  void App.addListener("appUrlOpen", ({ url }) => recevoir(url));
  void App.getLaunchUrl().then((r) => recevoir(r?.url));

  // Toucher un rappel ouvre le chapitre où l'élève s'était arrêté·e.
  void LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
    const url = (notification.extra as { url?: string } | undefined)?.url;
    if (url) window.history.pushState(null, "", url);
  });

  // ---------- l'espace classe, prof ou admin ----------
  const lireJeton = async () => (await Preferences.get({ key: CLE_JETON })).value;
  const surEspace = new Set<Parameters<NonNullable<PontNatif["surEspace"]>>[0]>();
  const seConnecter = () => Browser.open({ url: `${SERVEUR}/app-connexion?retour=${encodeURIComponent("kyacode://auth")}` });
  const ouvrirEspace = async (chemin: string) => {
    const jeton = await lireJeton();
    if (!jeton) {
      // La connexion se fait dans le navigateur ; l'espace demandé s'ouvre au retour (ecrireJeton).
      localStorage.setItem(CLE_DEMANDE, JSON.stringify({ chemin, quand: Date.now() }));
      return void (await seConnecter());
    }
    await Espace.ouvrir({ serveur: SERVEUR, chemin, jeton, sombre: themeSombre() });
  };
  const ouvrir = async (url: string) => {
    const d = destination(url, SERVEUR);
    if (d.ou === "espace") await ouvrirEspace(d.chemin);
    else if (d.ou === "parcours") window.history.pushState(null, "", d.chemin);
    else if (d.ou === "connexion") await seConnecter();
    else if (d.ou === "deconnexion") surEspace.forEach((f) => f({ type: "deconnexion" }));
    else if (d.ou === "navigateur") await Browser.open({ url: d.url });
  };
  void Espace.addListener("sortie", ({ url }) => void ouvrir(url));
  void Espace.addListener("theme", ({ theme }) => surEspace.forEach((f) => f({ type: "theme", theme })));
  void Espace.addListener("echec", ({ code }) => {
    if (code === 401) void seConnecter();
    else void alertError("Ton espace ne s’ouvre pas. Il a besoin d’internet : vérifie ta connexion, puis réessaie. Le parcours, lui, marche sans internet.");
  });

  // Bouton retour d'Android : page précédente de l'espace ouvert ou du parcours, sinon on quitte.
  void App.addListener("backButton", async ({ canGoBack }) => {
    if ((await Espace.retour().catch(() => null))?.gere) return;
    if (canGoBack && window.location.pathname !== "/") window.history.back();
    else void App.exitApp();
  });

  let version = "";
  void App.getInfo().then((i) => (version = i.version)).catch(() => {});

  const pont: PontNatif = {
    plateforme: "android",
    serveur: SERVEUR,
    lireJeton,
    ecrireJeton: async (jeton) => {
      if (jeton) await Preferences.set({ key: CLE_JETON, value: jeton });
      else await Preferences.remove({ key: CLE_JETON });
      await Espace.oublier({ serveur: SERVEUR }).catch(() => {});
      const demande = JSON.parse(localStorage.getItem(CLE_DEMANDE) ?? "null") as { chemin: string; quand: number } | null;
      localStorage.removeItem(CLE_DEMANDE);
      const chemin = cheminEspace(demande?.chemin);
      if (jeton && chemin && Date.now() - demande!.quand < 10 * 60_000) await ouvrirEspace(chemin);
    },
    ouvrirExterne: async (url) => {
      await ouvrir(url);
    },
    surEspace: (rappel) => {
      surEspace.add(rappel);
      return () => surEspace.delete(rappel);
    },
    surConnexion: (rappel) => {
      ecouteurs.add(rappel);
      if (enAttente) {
        const code = enAttente;
        enAttente = null;
        rappel(code);
      }
      return () => ecouteurs.delete(rappel);
    },
    programmerRappels: async (rappels) => {
      try {
        let permis = (await LocalNotifications.checkPermissions()).display;
        if (permis === "prompt" || permis === "prompt-with-rationale") permis = (await LocalNotifications.requestPermissions()).display;
        await LocalNotifications.cancel({ notifications: [1, 2, 3, 4, 5].map((id) => ({ id })) });
        if (permis !== "granted" || rappels.length === 0) return;
        await LocalNotifications.schedule({
          notifications: rappels.slice(0, 5).map((r) => ({ id: r.id, title: r.titre, body: r.texte, extra: { url: r.url }, schedule: { at: new Date(Date.now() + r.dans) } })),
        });
      } catch {
        // Pas de notifications (refusées, appareil sans service) : le parcours continue sans rappels.
      }
    },
    version: () => version,
  };
  window.kyacodeNatif = pont;
  suivreTheme();
}

const themeSombre = () => document.documentElement.dataset.theme === "dark" || (document.documentElement.dataset.theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);

/** Les barres du haut et du bas d'Android prennent la couleur du thème (clair ou sombre). */
function suivreTheme(): void {
  let derniere = "";
  const appliquer = () => {
    const styles = getComputedStyle(document.documentElement);
    const fond = styles.getPropertyValue("--sidebar").trim();
    const sombre = themeSombre();
    if (!/^#[0-9a-f]{6}$/i.test(fond) || fond + sombre === derniere) return;
    derniere = fond + sombre;
    void StatusBar.setBackgroundColor({ color: fond }).catch(() => {}); // Android 14 et avant
    // (le style remet le fond d'origine : la peinture vient après)
    void SystemBars.setStyle({ style: sombre ? SystemBarsStyle.Dark : SystemBarsStyle.Light })
      .catch(() => {})
      .then(() => Fond.peindre({ couleur: fond }))
      .catch(() => {});
  };
  appliquer();
  new MutationObserver(appliquer).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", appliquer);
}
