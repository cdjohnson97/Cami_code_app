# KyaCode en applis (Electron + Capacitor) — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Embarquer le parcours KyaCode dans un logiciel Windows (Electron) et une appli Android (Capacitor), connectés au serveur existant par un jeton d'appli, avec rappels locaux.

**Architecture:** Un build Vite du même `src/` produit `dist-embarque/` (alias pour les imports `next/*`). Le serveur Next (Render) gagne un flux « connexion dans le navigateur → code à usage unique → jeton JWT » et accepte ce jeton sur `/api/me` et `/api/classes`. Electron et Capacitor servent `dist-embarque/` et exposent au parcours un petit pont (jeton, notifications, liens externes).

**Tech Stack:** Next 16, React 19, Vite 7 + `@vitejs/plugin-react` + `@tailwindcss/vite`, Electron + electron-builder + electron-updater, Capacitor 7 (Android), Vitest 4, Playwright 1.63.0.

**Spec:** `docs/superpowers/specs/2026-12-12-applis-bureau-mobile-design.md`

## Global Constraints

- URL du serveur de production : `https://cami-ze8d.onrender.com` (`NEXT_PUBLIC_APP_URL` du build embarqué) ; en dev : `http://localhost:3000`.
- Schéma de retour : `kyacode://auth?code=…` ; `appId` Android : `com.kyacode.app` ; protocole Electron : `app://kyacode`.
- Origines CORS autorisées, exactement : `app://kyacode`, `https://localhost`, `capacitor://localhost`, `http://localhost`.
- Jeton : JWT HS256 signé avec `AUTH_SECRET`, `sub` = id utilisateur, `aud: "kyacode-app"`, durée 90 jours. Code d'échange : 2 min, usage unique.
- Aucun secret dans `dist-embarque/`, Electron ou Android. `next-auth` reste en `5.0.0-beta.32`, `mongodb@^6`. Pas de CDN.
- Le site ne change pas de comportement : `npm run build`, `npx tsc --noEmit`, `npm run test:unit` et `npx eslint .` (0 erreur) passent à la fin de chaque tâche.
- Clés `cami_*` inchangées. Textes s'adressant à l'élève : `accord()`.
- Nouvelles dépendances / SDK : demander l'accord de l'utilisateur au moment de les installer.

## Review Focus

1. Jeton expiré ou révoqué pendant que l'appli est ouverte → `/api/me` répond 401, l'appli tente `renouveler` une fois, sinon repasse en « non connecté » **sans vider la progression locale** (test dans Task 2 et Task 1).
2. Code d'échange rejoué ou après 2 min → 400, aucun jeton émis (test Task 2).
3. Appli hors-ligne au lancement → le parcours démarre, la synchro attend (pas d'erreur bloquante) (test e2e Task 3).
4. `retour` de `/app-connexion` qui n'est pas `kyacode://auth` → refusé (redirection ouverte) (test Task 2).
5. Lien interne ouvert dans Electron (`/chapitre/x`) ou rechargement → `index.html` servi, pas d'écran blanc (vérif Task 4).

---

### Task 1: Plateforme, `apiFetch` et `authClient` côté parcours

**Files:**
- Create: `src/lib/plateforme.ts`, `src/lib/api.ts`, `src/lib/authClient.ts`
- Modify: `src/components/CloudSync.tsx`, `AccountCard.tsx`, `LoginWall.tsx`, `SettingsPage.tsx`, `src/lib/signOut.ts`, `src/lib/pwa.ts` (ne rien enregistrer hors web), `AppShell.tsx` (pas d'`InstallBanner`/`UpdatePrompt` hors web)
- Test: `tests/unit/api.test.ts`

**Interfaces:**
- Produces:
  - `type Plateforme = "web" | "electron" | "android"`; `plateforme(): Plateforme` (lit `window.kyacodeNatif?.plateforme`, sinon `"web"`); `estAppli(): boolean`.
  - `interface PontNatif { plateforme: "electron"|"android"; lireJeton(): Promise<string|null>; ecrireJeton(j: string|null): Promise<void>; ouvrirExterne(url: string): Promise<void>; notifier(o:{titre:string;texte:string;dans?:number;id?:number}): Promise<void>; version(): string }` déclaré sur `window.kyacodeNatif`.
  - `API_BASE: string` (`""` sur le web, `process.env.NEXT_PUBLIC_APP_URL` en appli).
  - `apiFetch(chemin: string, init?: RequestInit): Promise<Response>` — préfixe `API_BASE`, ajoute `Authorization: Bearer` si jeton ; sur 401 en appli, appelle une fois `POST /api/app/renouveler` puis rejoue ; si toujours 401, `ecrireJeton(null)` et renvoie la 401.
  - `authClient`: `ouvrirConnexion(callbackUrl?: string): Promise<void>` (web : `signIn()` existant ; appli : `ouvrirExterne(API_BASE + "/app-connexion?retour=kyacode://auth")`), `sessionActuelle(): Promise<{ id: string; name?: string|null; email?: string|null; image?: string|null } | null>` (web : `getSession()` ; appli : `GET /api/me` → `user`), `deconnexion(): Promise<void>`, `terminerConnexion(code: string): Promise<boolean>` (appli : `POST /api/app/jeton`, range le jeton).

- [ ] **Step 1: Write the failing tests** in `tests/unit/api.test.ts` (environnement `jsdom` non requis : `globalThis.window` simulé, `fetch` remplacé par une fonction qui enregistre ses appels) :
  - `apiFetch("/api/me")` sans pont → appelle `fetch("/api/me", …)` sans en-tête `Authorization`.
  - avec pont (jeton `"j1"`, `API_BASE` = `https://cami-ze8d.onrender.com`) → URL `https://cami-ze8d.onrender.com/api/me`, en-tête `Authorization: Bearer j1`.
  - réponse 401 puis `renouveler` → 200 `{jeton:"j2"}` puis 200 → un seul renouvellement, `ecrireJeton("j2")`, 3 appels `fetch`.
  - 401 puis `renouveler` 401 → `ecrireJeton(null)`, résultat status 401, **le store n'est pas réinitialisé** (aucun appel à `resetProgress`).
- [ ] **Step 2:** `npx vitest run tests/unit/api.test.ts` → FAIL (modules absents).
- [ ] **Step 3:** Implémenter les trois modules ; `API_BASE` lu une fois au chargement.
- [ ] **Step 4:** Remplacer chaque `fetch("/api/…")` du parcours par `apiFetch`, chaque `signIn/getSession/signOut` de `next-auth/react` du parcours par `authClient` (sur le web, comportement identique). `grep -rn 'fetch("/api\|next-auth/react' src/components src/lib src/store` → seulement `authClient.ts`.
- [ ] **Step 5:** `npm run test:unit` → PASS ; `npx tsc --noEmit` → 0 erreur.
- [ ] **Step 6: Commit** `feat(applis): plateforme, apiFetch et authClient`

### Task 2: Jeton d'appli côté serveur

**Files:**
- Create: `src/lib/appToken.ts`, `src/lib/requestUser.ts`, `src/lib/cors.ts`, `src/app/app-connexion/page.tsx`, `src/app/api/app/jeton/route.ts`, `src/app/api/app/renouveler/route.ts`
- Modify: `src/app/api/me/route.ts`, `src/app/api/classes/route.ts` (+ `[id]` si utilisée par le parcours), `src/lib/cloud/mongo.ts` (collection `app_codes`), `src/app/login/page.tsx` (accepter `callbackUrl=/app-connexion?…` — déjà interne)
- Test: `tests/unit/appToken.test.ts`, `tests/unit/cors.test.ts`

**Interfaces:**
- Consumes: rien de Task 1 (contrat HTTP seulement).
- Produces:
  - `signerJeton(userId: string, secret: string, maintenant?: number): string` ; `verifierJeton(jeton: string, secret: string, maintenant?: number): { userId: string; exp: number } | null` (HMAC SHA-256 avec `node:crypto`, comparaison `timingSafeEqual`, `aud` vérifié).
  - `utilisateurDeLaRequete(req: Request): Promise<string | null>` — `Authorization: Bearer` valide → `userId` ; sinon `auth()` → `session.user.id`.
  - `entetesCors(origine: string | null): Record<string,string>` (vide si origine non autorisée) ; `reponseOptions(req): Response` pour `OPTIONS`.
  - Collection `app_codes` : `{ _id: string /* code aléatoire 32 octets base64url */, userId: string, expire: Date }`, consommée par `findOneAndDelete`.
  - HTTP : `GET /app-connexion?retour=kyacode://auth` ; `POST /api/app/jeton {code}` → `200 {jeton, expire}` | `400` ; `POST /api/app/renouveler` (Bearer valide) → `200 {jeton, expire}` | `401`. Toutes les réponses `/api/app/*`, `/api/me`, `/api/classes` portent `entetesCors`.

- [ ] **Step 1: Write the failing tests:**
  - `appToken.test.ts` : aller-retour signer/vérifier donne le bon `userId` ; `exp` = maintenant + 90 j ; jeton modifié d'un caractère → `null` ; autre secret → `null` ; `maintenant` au-delà d'`exp` → `null` ; `aud` différent → `null`.
  - `cors.test.ts` : chacune des 4 origines autorisées → `Access-Control-Allow-Origin` égal à l'origine + `Allow-Headers` contient `Authorization` ; `https://evil.example` et `null` → objet vide.
  - logique de code (fonction pure `codeValide(doc, maintenant)` dans `appToken.ts`) : expiré → false ; dans les 2 min → true.
  - `safeRetour(retour: string): string | null` : `kyacode://auth` → accepté ; `https://evil.example`, `kyacode://autre`, `javascript:` → `null`.
- [ ] **Step 2:** `npx vitest run tests/unit/appToken.test.ts tests/unit/cors.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter `appToken.ts`, `cors.ts`, `requestUser.ts`.
- [ ] **Step 4:** `app-connexion/page.tsx` (Server Component) : pas de session → `redirect("/login?callbackUrl=" + encodeURIComponent("/app-connexion?retour=kyacode://auth"))` ; session → insère un code, puis page avec bouton « Ouvrir KyaCode » vers `kyacode://auth?code=…` (+ redirection auto). `retour` passe par `safeRetour`, sinon message d'erreur. Backend coupé → 404.
- [ ] **Step 5:** Routes `jeton` et `renouveler` ; `/api/me` et `/api/classes` utilisent `utilisateurDeLaRequete` et répondent à `OPTIONS`.
- [ ] **Step 6:** Vérif sans écrire dans Atlas : `npm run test:unit` → PASS ; `npm run build` → OK ; `curl -i -X OPTIONS -H "Origin: app://kyacode" http://localhost:3000/api/me` (serveur de dev déjà lancé) → `Access-Control-Allow-Origin: app://kyacode` ; `curl -i -H "Authorization: Bearer x" …/api/me` → 401.
- [ ] **Step 7: Commit** `feat(applis): jeton d'appli, /app-connexion et CORS`

### Task 3: Build embarqué Vite

**Files:**
- Create: `vite.embarque.config.mts`, `embarque/index.html`, `embarque/main.tsx`, `embarque/shims/navigation.ts`, `embarque/shims/link.tsx`, `embarque/shims/dynamic.tsx`, `tests/e2e/embarque.spec.ts`
- Modify: `package.json` (scripts `build:embarque`, `preview:embarque`), `.gitignore` (`dist-embarque/`), `tsconfig.json` (exclure `dist-embarque`), `playwright.config.ts` (projet `embarque` qui sert `dist-embarque` sur 3220)

**Interfaces:**
- Consumes: `plateforme()`, `estAppli()` (Task 1).
- Produces: `npm run build:embarque` → `dist-embarque/index.html` + assets + `mishka/` + `icons/` ; variable `KYACODE_API` (défaut `https://cami-ze8d.onrender.com`) → `NEXT_PUBLIC_APP_URL` ; `CAMI_CLOUD_ENABLED=true`, `CAMI_BUILD_TIME` définis par `define`.
- Shims : `usePathname(): string` (suit `location.pathname`, `popstate` et `pushState`/`replaceState` patchés une fois) ; `useRouter(): { push(href:string):void; replace(href:string):void; back():void }` ; `Link` = `<a>` ; `dynamic(loader, opts)` = `React.lazy` + `Suspense` avec `opts.loading`.

- [ ] **Step 1: Write the failing e2e test** `tests/e2e/embarque.spec.ts` (projet `embarque`) : `/` charge, la page contient « KyaCode » ; navigation vers `/carte` par un lien puis `page.goBack()` → retour à l'accueil ; ouverture directe de `/chapitre/a-variables` → titre du chapitre visible ; `context.setOffline(true)` puis rechargement servi par le serveur statique → toujours rendu (le serveur local reste joignable, on coupe seulement l'API distante via `page.route("https://cami-ze8d.onrender.com/**", r => r.abort())`) → pas d'erreur console non gérée.
- [ ] **Step 2:** Demander l'accord pour `npm i -D vite @vitejs/plugin-react @tailwindcss/vite`, installer. `npx playwright test --project embarque` → FAIL (pas de build).
- [ ] **Step 3:** Écrire la config Vite (alias `@/` → `src/`, `next/navigation|link|dynamic` → shims, `publicDir: "public"` filtré pour ne pas copier `login/`), l'entrée et les shims ; importer `globals.css` et les polices comme `app/layout.tsx`.
- [ ] **Step 4:** `npm run build:embarque` → OK, aucune chaîne `AUTH_SECRET`/`MONGODB_URI` dans `dist-embarque` (`grep -r` vide).
- [ ] **Step 5:** `npx playwright test --project embarque` → PASS ; `npm run build` (site) → OK.
- [ ] **Step 6: Commit** `feat(applis): build embarqué du parcours avec Vite`

### Task 4: Logiciel Windows (Electron) avec rappels et mises à jour

**Files:**
- Create: `electron/main.cjs`, `electron/preload.cjs`, `electron/protocole.cjs`, `src/lib/rappels.ts`, `src/components/RappelsNatifs.tsx` (monté par `AppShell` si `estAppli()`), `electron-builder.yml`
- Modify: `package.json` (`main: electron/main.cjs`, scripts `electron:dev`, `electron:build`), `SettingsPage.tsx` (section Application : « Rester dans la zone de notification » en appli PC)
- Test: `tests/unit/rappels.test.ts`

**Interfaces:**
- Consumes: `PontNatif` (Task 1), `dist-embarque/` (Task 3), `authClient.terminerConnexion` (Task 1).
- Produces:
  - `prochainsRappels(etat: { derniereActivite: number|null; serie: number; chapitreEnCours: string|null; prenom: string|null; gender: "f"|"m"|null }, maintenant: number): { id: number; dans: number; titre: string; texte: string }[]` — au plus 2 : demain 18 h si pas d'activité aujourd'hui (série > 0 → « Ta série de N jours t'attend »), et à J+3 « Kya s'ennuie… » ; rien si `derniereActivite` est null.
  - `preload` expose `window.kyacodeNatif` (`plateforme: "electron"`), jeton via `safeStorage` dans `userData/jeton.bin`.
  - IPC : `kyacode:jeton:lire|ecrire`, `kyacode:externe`, `kyacode:notifier`, évènement `kyacode:connexion` (code) vers la page.

- [ ] **Step 1: Write the failing test** `rappels.test.ts` : activité aujourd'hui → aucun rappel pour demain mais un à J+3 ; activité hier, série 5 → texte contient « 5 jours » ; `derniereActivite` null → `[]` ; `gender: "f"` → texte accordé (via `accord`) ; tous les `dans` > 0.
- [ ] **Step 2:** `npx vitest run tests/unit/rappels.test.ts` → FAIL ; implémenter ; → PASS.
- [ ] **Step 3:** Demander l'accord pour `npm i -D electron electron-builder` et `npm i electron-updater`, installer.
- [ ] **Step 4:** `main.cjs` : instance unique, `protocol.registerSchemesAsPrivileged` pour `app` (standard, secure, fetch), `protocol.handle("app", …)` sert `dist-embarque/` et renvoie `index.html` pour tout chemin sans fichier ; `setAsDefaultProtocolClient("kyacode")` ; `second-instance`/`open-url` → extrait `code` et envoie `kyacode:connexion` ; `webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true }` ; `will-navigate`/`setWindowOpenHandler` → externe seulement vers l'URL du serveur ; zone de notification (fermer = cacher si l'option est active) ; `autoUpdater.checkForUpdatesAndNotify()` en production. `RappelsNatifs` envoie `prochainsRappels` au principal à chaque changement, qui planifie des `Notification` (minuteries, recalculées au lancement).
- [ ] **Step 5:** `electron-builder.yml` : `appId: com.kyacode.app`, `productName: KyaCode`, NSIS, icône depuis `public/icons/icon-512.png`, `files: [electron/**, dist-embarque/**]`, `protocols: [{ name: KyaCode, schemes: [kyacode] }]`, `publish: github` (dépôt `cdjohnson97/Cami_code_app`).
- [ ] **Step 6:** Vérif : `npm run electron:dev` (embarque construit avec `KYACODE_API=http://localhost:3000`) → fenêtre KyaCode, accueil rendu, rechargement sur `/chapitre/a-variables` → chapitre rendu ; `npm run electron:build` → `dist-electron/KyaCode Setup <version>.exe` créé. Lien `kyacode://auth?code=test` → la page reçoit l'évènement (journal). Fin : `npm run test:unit` → PASS.
- [ ] **Step 7: Commit** `feat(applis): logiciel Windows Electron, rappels et mises à jour`

### Task 5: Appli Android (Capacitor)

**Files:**
- Create: `capacitor.config.ts`, `src/lib/pontCapacitor.ts` (implémente `PontNatif` avec les plugins, installé au démarrage de `embarque/main.tsx` si `Capacitor.isNativePlatform()`), `android/` (généré par `npx cap add android`, versionné)
- Modify: `embarque/main.tsx`, `package.json` (scripts `android:sync`, `android:apk`), `ExerciseCard.tsx` ou `NotificationCenter` (demande de permission après le 1er exercice réussi, phrase de Kya)

**Interfaces:**
- Consumes: `PontNatif`, `prochainsRappels`, `authClient.terminerConnexion`, `dist-embarque/`.
- Produces: `installerPontCapacitor(): void` (pose `window.kyacodeNatif` avec `plateforme: "android"`) ; `demanderPermissionNotifications(): Promise<boolean>` ; écoute `App.addListener("appUrlOpen")` → `terminerConnexion(code)` ; `App.addListener("backButton")` → `history.back()` ou quitter à l'accueil.

- [ ] **Step 1:** Demander l'accord pour `@capacitor/core @capacitor/cli @capacitor/android @capacitor/app @capacitor/browser @capacitor/preferences @capacitor/local-notifications @capacitor/splash-screen @capacitor/status-bar`, et vérifier la présence d'Android Studio / SDK et d'un JDK 21 (`java -version`, `%ANDROID_HOME%`) ; s'ils manquent, demander à l'utilisateur.
- [ ] **Step 2:** `capacitor.config.ts` (`appId: "com.kyacode.app"`, `appName: "KyaCode"`, `webDir: "dist-embarque"`) ; `npx cap add android` ; filtre d'intention `kyacode://auth` dans `AndroidManifest.xml`.
- [ ] **Step 3:** `pontCapacitor.ts` + permission différée ; les rappels passent par `LocalNotifications.schedule` (mêmes `id`, annulés puis replanifiés).
- [ ] **Step 4:** Vérif : `npm run build:embarque && npx cap sync android` → OK ; `cd android && gradlew assembleDebug` → `app-debug.apk` ; si un émulateur ou téléphone est branché (`adb devices`), installer et ouvrir : accueil rendu, retour Android fonctionne. `npm run test:unit` et `npx tsc --noEmit` → OK.
- [ ] **Step 5: Commit** `feat(applis): appli Android Capacitor`

### Task 6: Nouveautés de classe envoyées aux applis

**Files:**
- Create: `src/app/api/app/nouveautes/route.ts`, `src/app/api/app/appareil/route.ts`, `src/lib/nouveautes.ts`
- Modify: `src/components/RappelsNatifs.tsx` (interroge `nouveautes` au lancement et toutes les 30 min, notifie), `src/lib/cloud/mongo.ts` (collection `appareils`)
- Test: `tests/unit/nouveautes.test.ts`

**Interfaces:**
- Consumes: `utilisateurDeLaRequete`, `entetesCors` (Task 2), `apiFetch`, `PontNatif.notifier` (Task 1).
- Produces: `nouveautesDepuis(items: { type: "devoir"|"annonce"|"badge"; titre: string; creeLe: Date }[], depuis: number): { titre: string; texte: string }[]` ; `GET /api/app/nouveautes?depuis=<ms>` → devoirs, annonces et badges de la classe de l'élève (`users.classId`) créés après `depuis` ; `POST/DELETE /api/app/appareil {plateforme, jetonPush?}` → document `appareils` `{ userId, plateforme, jetonPush, majLe }`. Le dernier `depuis` est gardé dans `localStorage` `cami_nouveautes_depuis`.

- [ ] **Step 1: Write the failing test** : éléments avant `depuis` exclus ; un devoir → titre « 📚 Nouveau devoir » + son titre ; une annonce → « 📣 » ; liste vide → `[]`.
- [ ] **Step 2:** FAIL → implémenter → `npx vitest run tests/unit/nouveautes.test.ts` PASS.
- [ ] **Step 3:** Routes (élève sans classe → `[]`, sans jeton → 401) ; appel depuis `RappelsNatifs`. Firebase (push Android) **reste à faire** : il demande un projet Firebase créé par l'utilisateur ; noter dans `DEPLOY.md`.
- [ ] **Step 4:** `npm run test:unit`, `npm run build` → OK.
- [ ] **Step 5: Commit** `feat(applis): nouveautés de classe notifiées dans les applis`

### Task 7: Documentation

**Files:** Modify `CLAUDE.md` (section « Applis Electron et Android »), `README.md` (construire et installer les applis), `DEPLOY.md` (Render : rien à changer côté variables ; publier une version GitHub pour les mises à jour PC ; Firebase plus tard ; Play Store).

- [ ] **Step 1:** Rédiger ; `npm run build`, `npm run test:unit`, `npx eslint .` → 0 erreur.
- [ ] **Step 2: Commit** `docs(applis): build, installation et déploiement des applis`
