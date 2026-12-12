# KyaCode en applis : logiciel PC (Electron) et appli mobile (Capacitor)

Date : 2026-12-12. Branche de travail : `feat/applis` (depuis `dev`).

## Pourquoi

Aujourd'hui KyaCode est un site Next.js installable comme PWA. L'utilisateur veut de vraies applis pour trois
raisons, dans ses mots : **recevoir des notifications**, être **installable** (comme une vraie appli, magasins
compris) et, sur PC, être **plus rapide**.

## Objectifs

1. **Logiciel PC (Windows d'abord)** avec Electron : s'installe avec un setup `.exe`, démarre instantanément,
   marche entièrement hors-ligne, se met à jour tout seul, envoie des rappels.
2. **Appli Android** avec Capacitor : même contenu embarqué, publiable sur le Play Store, rappels locaux.
3. **Notifications** :
   - rappels sur l'appareil, sans serveur (série en cours, « Kya s'ennuie », reprise d'un chapitre commencé) ;
   - plus tard, notifications envoyées par le serveur (nouveau devoir, annonce, badge de classe).
4. Le site et la PWA continuent d'exister, sans régression.

## Non-objectifs (pour cette étape)

- iPhone / App Store (il faut un Mac et un compte Apple à 99 $/an) : le code Capacitor ne doit pas l'empêcher,
  mais on ne le construit pas.
- Mac et Linux pour le logiciel PC (Electron le permettra plus tard).
- Espace enseignant, admin, `/login` dans les applis : ils restent sur le site (l'appli ouvre le site dans le
  navigateur pour ça).
- Réécrire le parcours dans un autre framework.

## Anti-objectifs (ce qui serait un échec même si « ça marche »)

- Une appli qui n'est qu'une fenêtre sur le site en ligne (lente, refusée par les magasins, hors-ligne cassé).
- Deux copies du code du parcours à maintenir.
- Perdre la progression d'un élève en passant du site à l'appli (ou l'inverse) : la synchronisation du compte
  doit marcher entre les trois.
- Un secret (AUTH_SECRET, clé MongoDB, clé Firebase serveur) embarqué dans une appli.

## Approches considérées

- **A. Coquille sur le site en ligne** (Capacitor `server.url`, Electron `loadURL`) : rapide à faire, toujours à
  jour, mais pas plus rapide, hors-ligne fragile, souvent refusée par les magasins, connexion Google bloquée.
- **B. Parcours embarqué + serveur pour les comptes** — **choisie par l'utilisateur**. Le parcours (déjà
  entièrement côté navigateur) est construit en fichiers statiques et mis dans l'appli ; le serveur Next.js
  actuel reste la seule source pour comptes, synchro, classes et notifications.
- **Bureau : Electron ou Tauri.** Tauri est plus léger (~10 Mo) mais demande Rust et dépend du WebView du
  système. **Electron choisi par l'utilisateur** : tout en JavaScript comme le projet, rendu 3D identique,
  mises à jour automatiques simples. La vitesse vient surtout du parcours embarqué.

## Ce qui existe et ce que ça touche

Le parcours est un seul arbre client (`ClientApp` → `AppShell`, `ssr:false`, store Zustand en localStorage,
interpréteur, Kya/Mishka en three.js, fichiers `public/mishka/*.glb`). Ses seules dépendances à Next et au
serveur sont peu nombreuses :

- `next/navigation` (`usePathname` dans `AppShell`, `useRouter` dans `FeaturesSection`), `next/link`
  (`HomePage`, `AccountCard`), `next/dynamic` (`ClientApp`) ;
- `next-auth/react` (`signIn` dans `AccountCard` et `LoginWall`, `getSession` dans `CloudSync`, `signOut`
  dans `lib/signOut.ts`) ;
- `fetch("/api/...")` : `/api/me` (CloudSync, AccountCard, SettingsPage, signOut) et `/api/classes`
  (SettingsPage) ;
- le service worker (`app/sw.js`), `lib/pwa.ts`, `UpdatePrompt`, `InstallCard`, `InstallBanner` : propres au web ;
- `next.config.ts` inline au build `CAMI_CLOUD_ENABLED` et `CAMI_BUILD_TIME`.

## Conception

### 1. Un build « embarqué » du parcours, sans dupliquer le code

Un deuxième build, **Vite**, du même code source (`src/`), qui produit `dist-embarque/` : `index.html` + JS +
CSS + `mishka/` + icônes. Next ne sait pas exporter une seule partie de l'app (les routes serveur `/api`,
`/admin`… empêchent `output: "export"`), d'où Vite.

- Entrée `embarque/main.tsx` qui monte `AppShell` directement.
- Les imports Next sont redirigés par **alias Vite** vers de petits équivalents (`embarque/shims/`) :
  `next/navigation` (`usePathname` suit `location.pathname` + `popstate` + le `pushState` déjà utilisé par
  `goTo`), `next/link` (un `<a>`), `next/dynamic` (`React.lazy`).
- Les variables de build (`CAMI_CLOUD_ENABLED=true`, `CAMI_BUILD_TIME`, `NEXT_PUBLIC_*`) sont définies par
  `define` dans la config Vite.
- Les polices `@fontsource` et le CSS Tailwind v4 passent par les plugins Vite officiels.
- Les fichiers propres au web (service worker, invitation à installer, `UpdatePrompt`) ne sont pas montés en
  mode embarqué : un module `lib/plateforme.ts` dit où l'on tourne (`web` | `electron` | `android`).
- Routage : URLs inchangées (`/chapitre/a-variables`…). Electron et Capacitor renvoient `index.html` pour
  toute adresse inconnue (voir 3 et 4).

### 2. Parler au serveur depuis l'appli : base d'URL et jeton

- `lib/api.ts` : `apiFetch(chemin, options)`. Sur le web, rien ne change (même origine, cookie). Dans une
  appli, il préfixe l'URL publique du serveur (`NEXT_PUBLIC_APP_URL`, définie au build embarqué) et ajoute
  `Authorization: Bearer <jeton>`. Tous les `fetch("/api/...")` du parcours passent par lui.
- `lib/authClient.ts` remplace les appels directs à `next-auth/react` : `ouvrirConnexion()`, `sessionActuelle()`,
  `deconnexion()`. Sur le web : `signIn`/`getSession`/`signOut` comme aujourd'hui. Dans une appli : le flux par
  jeton ci-dessous.
- **Côté serveur** (nouveau, dans le même projet Next) :
  - `GET /app-connexion?retour=kyacode://auth` : page du site, ouverte **dans le vrai navigateur** du
    téléphone ou du PC. Elle utilise la connexion existante (Google ou email/mot de passe, `/login`), puis
    fabrique un **jeton d'appli** pour l'utilisateur connecté et redirige vers
    `kyacode://auth?code=<code à usage unique>` (le jeton lui-même ne passe pas dans l'URL).
  - `POST /api/app/jeton` `{ code }` → `{ jeton, expire }` : échange le code (valable 2 min, une fois) contre un
    jeton JWT signé avec `AUTH_SECRET` (`sub` = id utilisateur, durée 90 jours), renouvelable par
    `POST /api/app/renouveler`.
  - Les routes utilisées par le parcours (`/api/me`, `/api/classes`) acceptent **soit** la session Auth.js
    (cookie) **soit** ce jeton, via une seule fonction `utilisateurDeLaRequete(req)`. L'id vient toujours du
    jeton vérifié, jamais du corps de la requête (même règle qu'aujourd'hui).
  - **CORS** sur ces routes, seulement pour les origines des applis (`app://kyacode`, `https://localhost`,
    `capacitor://localhost`).
- Le jeton est rangé hors du localStorage du parcours : `safeStorage` d'Electron (chiffré par Windows), et
  `@capacitor/preferences` sur Android. La déconnexion le supprime et vide l'appareil comme aujourd'hui
  (`resetProgress`).
- La connexion obligatoire après le 1er chapitre (`useLoginGate`) reste la même, en ouvrant le flux ci-dessus.

### 3. Le logiciel PC (Electron)

- Dossier `electron/` (processus principal en TypeScript compilé, ou JS simple), `electron-builder` pour le
  setup Windows (NSIS), icône = tête de Kya.
- Le parcours est servi par un protocole maison `app://kyacode/…` (fichiers de `dist-embarque/`, et
  `index.html` pour toute route), `contextIsolation: true`, `nodeIntegration: false`, et un `preload` qui
  n'expose que : `jeton` (lire/écrire/effacer), `notifier`, `ouvrirDansLeNavigateur`, `version`.
- Liens externes (site, espace enseignant, `/app-connexion`) → navigateur par défaut (`shell.openExternal`),
  seulement pour l'adresse du site.
- Protocole `kyacode://` enregistré au système (retour de connexion) ; une seule instance de l'appli.
- **Rappels** : le processus principal planifie les notifications Windows (Electron `Notification`) à partir
  de l'état que le parcours lui envoie (dernier jour d'activité, série). L'appli reste dans la zone de
  notification quand on ferme la fenêtre (option dans Réglages, activée par défaut), pour pouvoir rappeler.
- **Mises à jour** : `electron-updater` + GitHub Releases du dépôt (public). Un setup non signé déclenche
  l'avertissement SmartScreen de Windows : acceptable au début, signature de code plus tard.

### 4. L'appli Android (Capacitor)

- `capacitor.config.ts` (`appId: com.kyacode.app`, `webDir: dist-embarque`), projet `android/` généré et
  versionné. Capacitor sert déjà `index.html` pour les routes inconnues.
- Plugins : `@capacitor/app` (retour `kyacode://auth`, bouton retour Android → historique), `@capacitor/browser`
  (ouvrir `/app-connexion` dans un onglet du navigateur), `@capacitor/preferences` (jeton),
  `@capacitor/local-notifications` (rappels), `@capacitor/splash-screen`, `@capacitor/status-bar`.
- La permission de notifications est demandée au bon moment (après le 1er exercice réussi, avec une phrase de
  Kya), jamais au premier lancement.
- Un APK de test d'abord ; la publication Play Store (compte à 25 $, fiche, captures) se fait quand
  l'utilisateur le décide.

### 5. Notifications envoyées par le serveur (dernière étape)

- Collection `appareils` : `{ userId, plateforme, jetonPush, majLe }`, enregistrée par l'appli après connexion
  (`POST /api/app/appareil`), supprimée à la déconnexion.
- Android : Firebase Cloud Messaging (`@capacitor/push-notifications`), envoi côté serveur avec la clé de compte
  de service dans Secret Manager (jamais dans l'appli).
- PC : pas de service push gratuit simple sous Windows pour une appli non publiée sur le Store ; l'appli
  interroge `GET /api/app/nouveautes` au lancement et toutes les 30 min, et affiche une notification locale.
- Déclencheurs : création d'un devoir, d'une annonce, d'un badge de classe dans les routes V2 existantes.

### 6. Ordre de livraison (chaque étape utilisable seule)

1. Build embarqué (Vite) + `lib/plateforme.ts` + `apiFetch` + `authClient` — le site ne change pas.
2. Côté serveur : `/app-connexion`, `/api/app/jeton`, `/api/app/renouveler`, jeton accepté par `/api/me` et
   `/api/classes`, CORS.
3. Logiciel PC Electron (setup, protocole, connexion, rappels, mises à jour).
4. Appli Android Capacitor (APK de test, connexion, rappels).
5. Notifications serveur (Android push, PC par interrogation).

## Contraintes

- Next 16, React 19, Tailwind v4, three.js lazy : inchangés. `next-auth` reste en `5.0.0-beta.32`.
- Pas de CDN, tout hors-ligne (règle du projet). Les identifiants internes `cami_*` ne changent pas.
- Rien de ce qui touche le site ne doit casser : `npm run build`, `npm test` et les tests existants passent à
  chaque étape.
- Installer de nouvelles dépendances (Vite, Electron, electron-builder, Capacitor, Android Studio / SDK) se fait
  avec l'accord de l'utilisateur au moment où on en a besoin.

## Laissé au développeur

Le découpage exact des fichiers de `embarque/` et `electron/`, la forme des messages entre parcours et
processus principal, le texte des rappels (dans le ton de Kya, accordé avec `accord()`), les tests (unitaires
pour `apiFetch`/jeton/CORS, e2e Playwright sur le build embarqué servi en local).

## Décisions prises par l'agent (à vérifier)

- Vite pour le build embarqué (Next ne peut pas exporter une partie seulement).
- Jeton d'appli JWT signé avec `AUTH_SECRET`, 90 jours, code à usage unique dans le lien de retour.
- Windows d'abord pour le PC, Android d'abord pour le mobile.
- Mises à jour PC par GitHub Releases (le dépôt est public).

## Réponses de l'utilisateur

- Le site en production est **https://cami-ze8d.onrender.com** (hébergé sur **Render**) : c'est l'URL que les
  applis appellent (`NEXT_PUBLIC_APP_URL` du build embarqué). En développement, le build embarqué peut viser
  `http://localhost:3000`.
- Conception approuvée le 2026-12-12 (« le plan me convient, vas-y »).
- L'appli PC reste dans la zone de notification pour pouvoir envoyer les rappels.
