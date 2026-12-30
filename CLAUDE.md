# Notes de passation — KyaCode (Next.js, anciennement CaMI)

Ce fichier est destiné à toi, l'agent qui reprend ce projet (Claude Code ou autre). Il résume
le contexte, les décisions prises et les pièges déjà rencontrés, pour éviter de reproduire des
erreurs déjà corrigées ou de refaire un travail déjà fait. Lis-le avant de modifier quoi que ce
soit. Le `README.md` complète ce fichier côté "utilisateur" (installation, déploiement,
activation du backend) — les deux sont à jour au moment de la rédaction.

## Contexte

KyaCode (anciennement CaMI) est une appli pédagogique en français (algorithmique → Python → mini-IA, 109 exercices
corrigés automatiquement par un interpréteur maison). Ce projet Next.js est une **réécriture
complète** d'une version précédente qui tenait dans un unique fichier HTML (un Claude
Artifact). Cette réécriture a été motivée par deux demandes de l'utilisateur, dans l'ordre :

1. Refaire la page d'accueil et la présentation des 4 parties du parcours (un bug faisait
   apparaître "syntaxe Python" comme description de la Partie 4, qui parle en réalité
   d'intelligence artificielle), ajouter des animations (Framer Motion) et une animation de
   "voyage" de la mascotte à chaque changement de chapitre.
2. Après un premier échange, l'utilisateur a demandé la réécriture complète en React/Next.js
   plutôt qu'un fichier unique, jugé "trop risqué et mal organisé". Livraison en fichiers
   source téléchargeables (zip), pas de déploiement géré par l'agent.
3. Plus tard : ajout d'un backend optionnel (Supabase) pour comptes + synchronisation
   multi-appareils + tableau de bord de suivi de groupe.
4. Ensuite (2026-10-11) : l'utilisateur a demandé du **NoSQL**. Supabase a été **entièrement
   retiré** et remplacé par **MongoDB (Atlas) + Auth.js (next-auth v5) avec connexion Google
   uniquement**. Choix explicite de l'utilisateur parmi Firebase / MongoDB+Auth.js / garder
   Supabase. Plus aucune trace de Supabase dans le code — n'en réintroduis pas.
5. Novembre 2026 (« V2 », en partie écrite par un autre agent, sans mise à jour de ces notes à
   l'époque) : **connexion email/mot de passe** en plus de Google, rôle `teacher`, **espace
   enseignant** (classes, devoirs, annonces, badges de classe, export CSV), **espace élève**,
   page `/login`, alertes SweetAlert, statistiques en Recharts, détection du copier-coller,
   accès encadré à la solution, mascotte en favicon/icônes PWA. Voir la section « V2 » plus bas.
6. 2026-12-08 : remise en ordre (sécurité de la connexion email, lint à zéro erreur, docs).
7. 2026-12-08 : **CaMI devient KyaCode**, la mascotte s'appelle **Kya**, palette bleue `#014F86`
   à la place du rose, écran de lancement sans texte. Voir la section « KyaCode » plus bas.

## Ce qui a été vérifié et marche (au moment de la rédaction)

- `npx tsc --noEmit` : aucune erreur.
- `npm run build` : build de production propre, **sans dépendance réseau** (polices
  auto-hébergées via `@fontsource`, voir plus bas) — testé à la fois avec et sans backend
  Supabase configuré.
- Installation + build à froid depuis un zip du projet (sans `node_modules`/`.next`) : OK.
- Tests fonctionnels via navigateur automatisé (Playwright) : accueil, navigation complète
  (carte, glossaire, stats, sandbox, certificat, badges, réglages), résolution d'un exercice de
  bout en bout via le moteur porté (badges + confettis + toasts), responsive mobile, thème.
  Deux vrais bugs ont été trouvés et corrigés de cette façon (voir "Pièges déjà rencontrés").
- Backend MongoDB : voir la section « Backend MongoDB + Auth.js » plus bas pour ce qui a été
  testé et ce qui ne l'a pas été.

## Ce qui n'a PAS pu être vérifié ici

- Le **vrai aller-retour OAuth avec Google** (écran de consentement → callback) n'a jamais été
  fait : il faut de vrais identifiants Google Cloud. Ce qui a été testé, c'est tout le reste
  avec un cookie de session forgé (voir la section backend).
- Aucun test contre un **vrai cluster Atlas** (testé contre un conteneur Docker `mongo:7`
  local : même protocole, même driver).

## Architecture — vue d'ensemble

```
src/
  app/
    layout.tsx          Police (auto-hébergées, voir plus bas), métadonnées
    (parcours)/layout.tsx       Monte l'app une fois (ClientApp → AppShell, ssr:false)
    (parcours)/[[...slug]]/page.tsx   Pages valides + titres (rend null) — voir « URL et navigation »
    not-found.tsx         404 en français
    admin/page.tsx        Tableau de bord admin — Server Component, lit MongoDB directement :
                           résumé + « Exercices où ça bloque » + tableau des élèves
    admin/eleve/[id]/page.tsx   Détail d'un élève : statut de chaque exercice + son code
    admin/access.ts       Contrôle d'accès commun à toutes les pages admin (rôle relu en base)
    admin/ui.tsx          Composants partagés des pages admin (Shell, Message, tableaux…)
    admin/classes/…       Gestion des classes, des membres et des rôles (admin)
    enseignant/…          Espace enseignant (V2) : classes, devoirs, annonces, badges, export
    eleve/page.tsx        Espace élève (V2) : sa classe, devoirs, annonces, badges
    login/page.tsx        Connexion Google + email/mot de passe (inscription incluse), mise en
                           page à elle (Kya qui parle à côté du formulaire, `LoginKya.tsx`), pas le
                           `Shell` admin ; `?callbackUrl=` (chemin interne seulement) pour revenir après
    rejoindre/page.tsx    Cible des QR codes de classe : /rejoindre?code=… (voir « V2 »)
    api/auth/[...nextauth]/route.ts   Endpoints Auth.js (404 si backend non configuré)
    api/auth/check-email/route.ts     « Email déjà inscrit ? » — public, donc limité par IP
    api/me/route.ts        GET/PUT de la progression + préférences de l'utilisateur connecté
    api/{classes,devoirs,annonces,export,admin}/…   API V2 (rôle relu en base à chaque appel)
  auth.ts                 Config Auth.js : Google + Credentials (« email »), MongoDBAdapter, JWT
  components/
    AppShell.tsx          Orchestration : hydratation, thème, vue affichée selon l'URL (une
                           seule arborescence client ; `route` du store suit l'URL)
    AppLink.tsx           Vrai lien <a href> vers une vue, navigation sur place au clic
    CloudSync.tsx          Toute la logique de synchro (session + pull/push via /api/me)
    AccountCard.tsx         UI de connexion Google / déconnexion dans Réglages
    Mascot.tsx               Personnage : wrapper (bulle, clic) + mascotte SVG Framer Motion.
                              Choisit tout seul le rendu 3D ou SVG selon `size` et WebGL.
    mascot3d/Mascot3D.tsx     Mascotte 3D procédurale (three.js / R3F) : marche, saut, regard
                              qui suit la souris, clignement, humeurs — chargée en `lazy()`
    ChapterTravelOverlay.tsx  Animation de "voyage" entre deux chapitres
    ExerciseCard.tsx          Boucle d'interaction d'un exercice (éditeur, vérif, indices…)
    CodeEditor.tsx            Éditeur (textarea + coloration) avec suggestions et erreurs en
                              direct — logique dans lib/completions.ts et lib/diagnostics.ts
    [Home|Chapter|JourneyMap|Glossary|Stats|Sandbox|Certificate|Badges|Settings]Page.tsx
                              Une "page" par vue logique, rendues conditionnellement par
                              AppShell selon `route.view` (PAS de vrais fichiers app/*/page.tsx
                              pour celles-ci — c'est un choix délibéré, voir plus bas)
  lib/
    algoEngineCore.js      L'interpréteur pseudocode/Python — copié OCTET PAR OCTET depuis
                            l'ancienne version (voir "Porting" plus bas). Ne PAS retaper à la
                            main si tu dois le modifier un jour : risque de régression sur les
                            109 exercices.
    algoEngine.ts            Wrapper TS au-dessus (types seulement, zéro logique)
    curriculum.ts             Les 4 parties + 109 exercices + correcteurs + glossaire — aussi
                              porté verbatim. `// @ts-nocheck` en tête (voir plus bas pourquoi).
    progress.ts                Logique pure (déblocage, badges, comptage) — réécrite à la main
                                depuis l'ancienne version (pas extraite), mais testée.
    highlight.ts                 Coloration syntaxique (tokenizer maison, porté verbatim)
    partMeta.ts                   Icône/couleur/texte de chacune des 4 parties — LE fix direct
                                  du bug "Partie 4 = Python" signalé par l'utilisateur.
    cloud/config.ts                `cloudEnabled` (booléen injecté au build par next.config.ts)
    cloud/shape.ts                  Quelles clés d'AppState vont dans `progress` / `preferences`
                                    + validation serveur de chaque champ
    cloud/mongo.ts                  Client MongoDB (singleton sur globalThis) + collections typées
    credentials.ts                  Règles email/mot de passe + messages d'erreur (client ET serveur)
    rateLimit.ts                    Limiteur de tentatives en mémoire (par instance du serveur)
    adminStats.ts                   Calculs purs du tableau de bord (statut d'un exercice,
                                    stats par exercice, classement « où ça bloque »)
  store/
    useAppStore.ts          Tout l'état applicatif (Zustand + persist middleware → localStorage
                             uniquement, `skipHydration: true` + rehydrate manuel dans
                             AppShell — voir pièges pour une race condition déjà corrigée)
    useAuthStore.ts           Miroir de la session Auth.js + `isAdmin` (PAS persisté)
next.config.ts             Calcule CAMI_CLOUD_ENABLED à partir des variables serveur
```

Il n'y a plus de `proxy.ts` : il ne servait qu'à rafraîchir le cookie Supabase. Auth.js en
sessions JWT n'en a pas besoin (le cookie est ré-émis à chaque appel de `/api/auth/session`).

### URL et navigation (refait le 2026-10-15)

Chaque vue a désormais sa **vraie URL** : `/`, `/carte`, `/glossaire`, `/stats`,
`/bac-a-sable`, `/certificat`, `/badges`, `/reglages`, `/kya`, `/chapitre/<id>`. Ça corrige un problème
signalé comme majeur par l'utilisateur : avant, le bouton Retour ne marchait pas et on ne pouvait
ni partager ni mettre en favori une page. L'app reste malgré tout **une seule arborescence
client, montée une fois** ; c'est l'URL qui choisit la vue :

- `lib/routes.ts` : **source unique** des URL (chemin ↔ route, titre d'onglet, liste de toutes
  les pages). Pour ajouter une vue, ajoute-la là, puis dans le rendu conditionnel d'`AppShell`.
- `app/(parcours)/layout.tsx` monte l'app (`ClientApp` → `AppShell`, `ssr:false`). Elle est dans
  le **layout** et non dans la page parce qu'un layout n'est pas recréé quand seul le
  `[[...slug]]` change : le store, les animations et le « voyage » entre chapitres survivent à la
  navigation.
- `app/(parcours)/[[...slug]]/page.tsx` ne rend rien. Il déclare les pages valides
  (`generateStaticParams` + `dynamicParams = false` : 37 pages pré-rendues, tout le reste →
  404 via `app/not-found.tsx`) et leur `<title>`.
- Navigation : `goTo()` fait un `window.history.pushState` natif (intégré au routeur Next,
  `usePathname` suit, aucun aller-retour serveur) puis `syncRoute()`. Retour/Avancer : `AppShell`
  observe `usePathname` et appelle `syncRoute`, qui déclenche aussi l'animation de voyage.
- Liens : `components/AppLink.tsx` produit un vrai `<a href>` (Ctrl+clic → nouvel onglet,
  copier le lien), avec navigation sur place au clic simple. Barre latérale, carte et
  précédent/suivant l'utilisent. Les boutons d'action (« Continuer le parcours »…) appellent
  encore `goTo` directement.
- `/admin` et `/api/*` restent des routes à part (rendu serveur, cookies).

## Porting depuis l'ancienne version (fichier unique)

`algoEngineCore.js`, la majeure partie de `curriculum.ts` et `highlight.ts` n'ont pas été
retapés à la main : ils ont été extraits programmatiquement de l'ancien fichier HTML (recherche
de marqueurs de début/fin dans le code source concaténé des balises `<script>`) puis collés
tels quels. Objectif : zéro régression sur les 109 exercices et leurs correcteurs, qui étaient
déjà testés un par un dans l'ancienne version. Une suite de validation (154 vérifications :
77 exercices × échec-attendu-sur-le-starter + réussite-attendue-sur-la-solution) a confirmé
l'absence de régression au moment du porting — elle n'est pas incluse dans ce zip (c'était un
script Node jetable), mais si tu dois re-porter quelque chose depuis l'ancienne version,
reproduis ce genre de garde-fou plutôt que de faire confiance à une relecture visuelle.

`curriculum.ts` garde `// @ts-nocheck` en tête pour cette raison : c'est du JS dynamique déjà
testé, où un typage strict complet coûterait cher pour peu de valeur. Les exports
(`CURRICULUM`, `GLOSSARY`, `MAP_ICONS`) sont recastés explicitement en types propres
(`Curriculum`, `GlossaryEntry[]`, `Record<string,string>`) juste avant l'export, pour que les
fichiers *consommateurs* (eux, en mode strict) aient un typage correct malgré le
`@ts-nocheck` du fichier source — sans ce recast, TS infère `any` en cascade dans tous les
fichiers qui importent `CURRICULUM`.

## Pièges déjà rencontrés (pour ne pas les reproduire)

- **Police Google Fonts et build hors-ligne** : `next/font/google` fait une requête réseau à
  `fonts.googleapis.com` *pendant le build*. Dans un environnement sans accès à ce domaine
  (pare-feu d'entreprise, CI restreinte, l'environnement où ce projet a été écrit…), le build
  échoue purement et simplement. Remplacé par des paquets `@fontsource/*` (police auto-hébergée,
  importée comme CSS normal dans `layout.tsx`) — le build ne dépend plus d'aucun réseau. Si tu
  ajoutes une police, fais pareil plutôt que de revenir à `next/font/google`.
- **`middleware.ts` déprécié en Next 16** au profit de `proxy.ts` (export nommé `proxy` au lieu
  de `middleware`). Le projet n'en a plus besoin (voir architecture) ; si un jour il en faut un,
  crée un `proxy.ts`, pas un `middleware.ts`.
- **`@auth/mongodb-adapter` exige `mongodb@^6`** (peer dependency). Ne monte pas le driver en
  v7 tant que l'adaptateur ne le supporte pas.
- **`next-auth` est en v5 bêta** (`5.0.0-beta.32`, épinglé en version exacte). C'est la seule
  ligne compatible App Router / Next 16. Lis le changelog avant de changer de version.
- **`querySrv ECONNREFUSED` avec `mongodb+srv://`** : sur la machine de l'utilisateur
  (Windows, Node 24, partage de connexion iPhone), `dns.getServers()` renvoie `127.0.0.1` au
  lieu du DNS système, donc la résolution SRV échoue alors que `nslookup` fonctionne. Le
  `.env.local` utilise donc la forme standard `mongodb://` (3 hôtes + `replicaSet` +
  `authSource`, récupérés via les enregistrements SRV/TXT). Si Atlas change la topologie du
  cluster, ces hôtes sont à mettre à jour.
- **`UntrustedHost` en production hors Vercel** : avec `next start`, Auth.js répond 500 sur
  `/api/auth/*` tant que `AUTH_TRUST_HOST=true` n'est pas défini (vérifié). En `next dev` et
  sur Vercel, ce n'est pas nécessaire.
- **Types générés obsolètes dans `.next/`** : après suppression d'une route, `tsc` peut
  échouer sur `.next/dev/types/validator.ts` qui la référence encore. Supprime
  `.next/dev/types` (régénéré automatiquement), ce n'est pas un vrai bug.
- **Lint** : depuis le 2026-12-08, `npx eslint .` donne **0 erreur** (il en restait 44). Les
  avertissements restants (imports inutilisés, redirections `window.location` volontaires après
  connexion) ne bloquent pas. `eslint.config.mjs` exclut `algoEngineCore.js` et autorise
  `@ts-nocheck` dans `curriculum.ts`/`algoEngine.ts` : code porté, à ne pas retoucher pour le
  linter. Deux effets gardent un `eslint-disable react-hooks/set-state-in-effect` justifié en
  commentaire (`ChapterPage` pour l'histoire, `NotificationCenter` pour les célébrations) : ils
  transforment un événement ponctuel du store en UI, ce n'est pas dérivable de l'état. Next 16
  ne lance pas ESLint pendant `next build` : lance-le toi-même.
- **Échapper les apostrophes en JSX** : la règle `react/no-unescaped-entities` refuse `'` dans
  le texte JSX. Écris `&apos;`, ou mets la chaîne entre accolades (`{"l'aventure"}`), ou utilise
  l'apostrophe typographique `’`.
- **Race condition d'hydratation Zustand** : `useAppStore.persist.rehydrate()` est asynchrone ;
  appeler `setHydrated()` juste après sans attendre la fin du rehydrate faisait brièvement
  réapparaître la modale "Bienvenue" pour un·e utilisateur·rice déjà connu·e (état par défaut
  affiché avant que le vrai état persisté n'arrive). Fix dans `AppShell.tsx` :
  `Promise.resolve(useAppStore.persist.rehydrate()).finally(() => setHydrated())`.
- **Ne rien écrire dans le store avant `persist.rehydrate()`** (bug introduit puis corrigé
  pendant le passage aux vraies URL) : avec `skipHydration`, le middleware `persist` écrit
  l'état courant dans localStorage à **chaque** `set()`, même avant la réhydratation. Un
  `syncRoute()` lancé trop tôt écrasait la sauvegarde avec l'état par défaut : ouvrir un lien
  `/chapitre/…` **effaçait toute la progression locale**. D'où la route initiale appliquée dans
  le `.finally()` du rehydrate dans `AppShell`, juste avant `setHydrated()`. Vaut pour tout
  nouvel effet qui modifierait le store au montage.
- **Carte « Compte » et mur de connexion absents** : ce n'est pas une régression du code, c'est
  `cloudEnabled = false`. Le backend s'active seulement si les 4 variables (`MONGODB_URI`,
  `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`) sont dans `.env.local` (ou si
  `CAMI_CLOUD_ENABLED=true`). Ce fichier est ignoré par git : une copie du projet (zip, nouveau
  dossier) peut le perdre **sans que `git status` le montre**. Un serveur déjà lancé garde
  l'ancienne valeur en mémoire, donc le symptôme n'apparaît qu'au redémarrage. Réflexe avant de
  chercher un bug de code : vérifier `.env.local`, lancer `npm run doctor` (présence des
  variables + ping MongoDB), puis `GET /api/auth/providers` (200 avec `google` = actif ;
  404 = désactivé). `npm run dev` exécute `scripts/check-env.mjs` (`predev`) qui affiche l'état,
  et en développement Réglages montre un encart quand le backend est coupé.
- **`motion.path` sans `d` initial** : dans `Mascot.tsx`, animer l'attribut `d` d'un `<path>`
  SVG via `animate={{ d: ... }}` sans jamais fournir de valeur initiale produisait une erreur
  console (`d="undefined"`, SVG invalide) au premier rendu. Fix : fournir `d` en statique *et*
  en `initial={false}` en plus de `animate`.
- **Tailwind v4, incréments d'espacement non standards** : des classes comme `px-4.5`,
  `mt-5.5` (en dehors des paliers `.5` valides : seuls 0.5/1.5/2.5/3.5 existent par défaut) ne
  lèvent aucune erreur — elles ne font juste rien visuellement. Si un espacement semble ignoré
  quelque part, vérifie que la classe utilisée existe bien dans l'échelle Tailwind.
- **Mascotte 3D (three.js) : lazy, jamais statique** : `three`, `@react-three/fiber` et
  `@react-three/drei` pèsent lourd. `Mascot.tsx` garde le SVG comme rendu par défaut et comme
  fallback (WebGL absent, erreur de contexte, `prefers-reduced-motion` reste supporté) ; le
  composant 3D n'est importé que via `lazy()` dans `mascot3d/Mascot3D.tsx`, et seulement pour
  les grandes tailles (`size >= 76`). Une seule `Canvas` par écran, `dpr` plafonné à 1.75, pas de
  shadow map (fausse ombre de contact). Ne pas importer `three` depuis un composant partagé :
  ça casserait le découpage de bundle et le rendu serveur.
- **Kya est la seule mascotte (2026-12-10)** : les animations Lottie (un autre petit robot dans
  les exercices, un personnage au bureau dans le bac à sable, et des animations LottieFiles
  chargées depuis un CDN dans les espaces admin, enseignant et élève) ont été retirées à la demande
  de l'utilisateur, avec `lottie-react`. À leur place : `Mascot` (Kya), ou un emoji pour les petites
  icônes de titre. N'ajoute pas d'autre personnage de ta propre initiative
  (Mishka puis le Professeur ont été demandés par l'utilisateur).
- **`next dev` régénère `AGENTS.md`/`CLAUDE.md`** avec un bloc de règles générique s'il ne les
  trouve pas déjà avec ce bloc présent. `AGENTS.md` (dans ce dossier) contient déjà ce bloc
  pour cette raison précise — **ne le supprime pas**, sinon `next dev` écrasera ce fichier
  `CLAUDE.md` avec son propre contenu générique (`@AGENTS.md`) à la prochaine exécution, et tu
  perdras ces notes.

## Backend MongoDB + Auth.js — état actuel

Optionnel, désactivé par défaut (pas de `.env.local` dans le dossier). Il s'active seulement si
`MONGODB_URI`, `AUTH_SECRET`, `AUTH_GOOGLE_ID` et `AUTH_GOOGLE_SECRET` sont **toutes**
présentes. `next.config.ts` en déduit `CAMI_CLOUD_ENABLED`, inliné **au build**, et lu par
`lib/cloud/config.ts` côté client comme côté serveur. Conséquence : changer ces variables en
prod demande un rebuild. Désactivé, la carte « Compte » est absente, `/api/auth/*` répond 404,
`/api/me` répond 401 et `/admin` affiche un message. Procédure d'activation : voir le README.

**Données** (base `MONGODB_DB`, `cami` par défaut) :
- `users` / `accounts` : écrits par `@auth/mongodb-adapter`. On y ajoute seulement `role`
  (absent = élève, `"admin"` = accès `/admin`, à poser à la main dans Atlas).
- `progress` et `preferences` : un document par utilisateur, avec `_id` = `users._id`. Les
  champs de chacun sont listés dans `PROGRESS_KEYS` / `PREFERENCE_KEYS` (`lib/cloud/shape.ts`).
  `sidebarCollapsed` reste volontairement local à l'appareil.
- Index : liste dans `scripts/index-liste.mjs` (testée) ; `npm run index:voir` / `index:creer` / `index:retirer` (2026-12-22). **Créés par l'utilisateur le 2026-12-23** (18, selon lui) ;
  c'est lui qui lance la commande. Une nouvelle recherche fréquente autre que par `_id` → ajoute son index à la liste.

**Sécurité** : `/api/me` prend l'id utilisateur uniquement dans la session (jamais dans la
requête). Il valide chaque champ reçu via le schéma de `shape.ts` (clé inconnue, mauvais type,
clé Mongo dangereuse (`.`, `$`) → 400) et limite le corps à 1 Mo. Si tu ajoutes un champ à
`AppState` qui doit suivre le compte, ajoute-le **à la fois** dans `*_KEYS` **et** dans le
schéma correspondant (TS t'y oblige via `Record<keyof …, Check>`).

**Synchro** (`CloudSync.tsx`) : pull une fois par connexion. Depuis le 2026-10-18, la
progression de l'appareil et celle du compte sont **fusionnées** (`mergeProgress`), et les
préférences prennent la valeur du compte champ par champ (voir « Ajouts du 2026-10-18 ») ; le
résultat est renvoyé au compte. Ensuite, push débouncé à 1 s, et seulement du ou des documents
dont le JSON a changé. Aucun push n'a lieu avant la fin du pull (`readyForUser`). Une fois
connecté, si deux appareils modifient hors-ligne en parallèle, le dernier push gagne : la
fusion n'a lieu qu'à la connexion.

**Tableau de bord admin** (enrichi le 2026-10-15) : toute nouvelle page sous `/admin` doit
appeler `checkAdminAccess()` (`admin/access.ts`) en premier. La page de détail n'affiche les
données d'un élève qu'à un admin, et le test vérifie qu'un élève ne voit pas celles d'un autre.
Définitions (`lib/adminStats.ts`) :
- « commencé » = du code enregistré **différent de l'énoncé** (le code n'est sauvegardé qu'à
  l'édition ; un code remis à l'énoncé par « Réinitialiser » ne compte pas) ;
- « bloqué » = commencé mais pas réussi ;
- « essais ratés » = `passAttempts`, soit les « Vérifier » ratés **dans la session où
  l'exercice a été réussi** (le compteur de `useAppStore` n'est pas persisté). C'est donc un
  minimum, pas un total sur toute la vie de l'exercice.

Le code des élèves est affiché via `highlightCode`, qui échappe `& < >` : c'est ce qui rend le
`dangerouslySetInnerHTML` sûr, vérifié par un test avec du `<b>` dans le code. Le tableau
charge tous les documents `progress` (avec `code`) : c'est suffisant pour une ou quelques
classes, il faudra paginer ou agréger côté MongoDB au-delà de quelques centaines d'élèves.
Testé contre Docker `mongo:7` : calculs (12 vérifications sur des données construites) et
navigateur (19 vérifications : refus pour un élève sur les deux pages, classement, détail,
code coloré et échappé, 404 sur un id invalide ou inexistant).

**Testé** (le 2026-10-11, contre Docker `mongo:7` avec un cookie de session JWE forgé via
`encode` de `next-auth/jwt`, salt = nom du cookie `authjs.session-token`). Scripts jetables,
hors du repo :
- API (26 vérifications) : sans session → 401 ; GET d'un compte vide ; PUT puis GET en
  aller-retour ; PUT partiel ; rejet des champs invalides (clés `$` et `.`, types, corps
  > 1 Mo → 413) ; `/admin` (refus pour un élève, tableau pour un admin) ; signin Google qui
  redirige vers `accounts.google.com` avec le bon `redirect_uri`.
- Navigateur, Playwright (14 vérifications) : bouton Google une fois déconnecté ; pull (la
  progression et les préférences du serveur arrivent en local, thème appliqué, modale
  Bienvenue masquée) ; push d'un changement de thème vers Mongo sans écraser la progression ;
  lien admin ; compte neuf initialisé depuis l'état local ; aucune erreur JS.
- Build : sans variables (mode local) et avec un `.env.local` (le flag passe bien à `true`).

## Simplifications assumées (dette technique connue, disclosed à l'utilisateur)

Trois fonctionnalités de l'ancienne version n'avaient **pas** été portées, pour garder le
périmètre de la réécriture gérable. L'auto-complétion (point 2) a depuis été refaite
(2026-10-15, voir « Éditeur de code » plus bas) — les deux autres manquent toujours :

1. **Mode "pas à pas"** — un débogueur ligne par ligne qui existait dans l'ancienne version de
   l'interpréteur/UI. `algoEngineCore.js` a probablement encore les hooks nécessaires côté
   moteur (à vérifier) mais l'UI pour piloter ça (pas → pas → pas, surbrillance de ligne
   courante) n'existe pas dans ce projet.
2. **Auto-complétion** dans `CodeEditor.tsx` — l'éditeur actuel est un textarea + overlay de
   coloration syntaxique, sans suggestion de complétion.
3. **"Mode révision"** — présent dans l'ancienne version, absent ici (aucune trace dans le
   routeur `route` du store ni dans `Sidebar.tsx`).

Si l'utilisateur demande l'une de ces trois choses, ce sont des ajouts nets, pas des bugs à
corriger.

## Ajouts du 2026-10-18

- **Accord des textes** : préférence `gender` (`"f"` | `"m"` | `null` = formes inclusives
  « prêt·e »), demandée dans la fenêtre de bienvenue et modifiable dans Réglages
  (`GenderChoice`), synchronisée (`PREFERENCE_KEYS` + schéma). Utilise `accord()` (`lib/genre.ts`)
  pour tout nouveau texte qui s'adresse à l'élève, et `titles` + `badgeTitle()` pour un badge
  genré. Les textes du cours (`curriculum.ts`) ne s'adressent jamais à l'élève de façon genrée :
  rien à y faire.
- **Barre du haut (téléphone)** : bouton thème clair/sombre (bascule selon le thème
  *affiché* — `useResolvedTheme`, `lib/theme.ts`) et ⚙️ Réglages, à droite du logo.
- **Écran de lancement** (`SplashScreen`) : une fois par lancement (`sessionStorage`, donc ni au
  rechargement ni à la navigation), au moins 1,9 s (0,5 s si mouvement réduit) et jusqu'à la fin
  de l'hydratation. La page n'est montée qu'après, pour que son animation d'entrée soit visible.
- **Connexion obligatoire après le 1er chapitre** (`FREE_CHAPTER_COUNT`,
  `chapterNeedsAccount`, `useLoginGate` dans `lib/loginGate.ts`, `LoginWall`). Elle ne
  s'applique que si le backend est configuré **et** l'appareil en ligne : hors-ligne, on ne
  peut pas se connecter, et l'app installée doit rester utilisable. Ce n'est pas une mesure de
  sécurité (tout le cours est dans le bundle client), c'est une étape du parcours.
- **Fusion à la connexion** (`mergeProgress`, `lib/cloud/shape.ts`), au lieu de « le serveur
  écrase le local » : indispensable dès que la connexion est imposée en cours de route, sinon
  un compte existant mais vide effaçait le chapitre 1 fait sans compte. Préférences : le compte
  gagne champ par champ, l'appareil complète. Après chaque connexion, le résultat fusionné est
  renvoyé au compte.
- **Déconnexion = appareil vidé** (ordinateurs partagés : sinon la fusion ferait passer la
  progression d'un élève dans le compte du suivant). `AccountCard.signOutSafely` : PUT de l'état
  courant d'abord (en cas d'échec, message et option « quand même »), puis
  `setUser(null)` **avant** `resetProgress()`. L'ordre compte : sinon le push débouncé de
  CloudSync enverrait l'état vide au compte pendant la redirection.
- Tests (jetables, hors repo) : 21 vérifications de logique ; 31 dans le navigateur, avec la
  session et `/api/me` **simulés dans le navigateur** (`page.route`) pour ne rien écrire dans
  Atlas. Piège de test : `addInitScript(fn)` envoie le *source* de la fonction, sans ses
  variables capturées ; un état initial doit passer par `addInitScript(fn, arg)`.

## V2 — connexion email et espace enseignant (novembre 2026, revu le 2026-12-08)

**Connexion email / mot de passe** (provider `Credentials` d'id `"email"` dans `auth.ts`) :
- Inscription et connexion passent par le même `authorize`, avec `action: "signup" | "signin"`.
  Mot de passe : 8 à 128 caractères (`lib/credentials.ts`, partagé avec `/login`), hash pbkdf2
  SHA-512 100 000 itérations + sel, comparaison `crypto.timingSafeEqual`.
- **Erreurs** : lever `LoginError(code)` (sous-classe de `CredentialsSignin`), jamais une
  `Error` ordinaire (Auth.js la traite comme une panne : `error=Configuration`). Codes et
  messages : `LOGIN_ERROR_MESSAGES`. Même code `credentials` pour un email inconnu et un
  mauvais mot de passe, exprès.
- **Piège corrigé (2026-12-08)** : `/login` appelle `/api/auth/callback/email` en `fetch`. Sans
  l'en-tête `X-Auth-Return-Redirect: 1`, Auth.js redirige vers `/login?error=…`, `fetch` suit la
  redirection et reçoit **200** : un mauvais mot de passe passait pour une réussite (retour à
  l'accueil, sans connexion ni message). Avec l'en-tête, la réponse est `{ url }` ; l'erreur se
  lit dans `error`/`code` de cette URL. Vérifié dans le navigateur.
- **Limitation** (`lib/rateLimit.ts`, 2026-12-24) : sur 15 min, seuls les essais **ratés** comptent (10 par email et
  adresse IP, 100 par IP, 50 par email) ; 200 inscriptions et 200 `check-email` par IP (une école = une seule IP). En mémoire : propre à chaque instance (Cloud Run
  peut en lancer plusieurs) et vidée au redémarrage. Un frein, pas une garantie.
- **Google + email sur la même adresse** : volontairement **pas** de liaison automatique
  (`allowDangerousEmailAccountLinking`). Les emails ne sont pas vérifiés à l'inscription, donc
  quelqu'un pourrait créer un compte avec l'adresse d'un·e autre puis récupérer son compte
  Google. Résultat : `OAuthAccountNotLinked`, avec un message clair sur `/login`. Pour lever
  cette limite, il faudrait d'abord une vérification d'email.

**Rôles et classes** : `users.role` = `"student"` (ou absent), `"teacher"`, `"admin"`. Chaque
route API V2 relit le rôle **en base** (jamais dans la session, qui peut être périmée) et
vérifie l'appartenance (enseignant propriétaire de la classe, membre, ou admin). Les ids reçus
sont validés par `ObjectId.isValid` avant `new ObjectId()` (sinon 500). Collections :
`classes`, `devoirs`, `devoirs_soumis`, `annonces`, `class_badges` (types dans
`lib/cloud/mongo.ts`). Un élève rejoint une classe par code dans **Réglages**
(`POST /api/classes` `{ action: "join" }`) ; `users.classId` garde sa classe (une seule).

**Rejoindre une classe par QR code** (corrigé le 2026-12-09 ; avant, `/rejoindre` était un 404
et le QR pointait vers `example.com` sans `NEXT_PUBLIC_APP_URL`) :
- L'URL du QR vient de `classJoinUrl()` (`lib/classJoin.ts`) : `NEXT_PUBLIC_APP_URL` s'il est
  défini, sinon l'origine de la page. Navigateur uniquement (les trois pages ne la calculent
  qu'après leur chargement).
- `app/rejoindre/page.tsx` : `GET /api/classes` ; 401 → `/login?callbackUrl=/rejoindre?code=…`,
  et `/login` y ramène après connexion (email comme Google). `safeCallbackUrl` refuse tout ce qui
  n'est pas un chemin interne (`//hote`, `/\hote`, URL absolue → `/`). Déjà dans une autre classe
  → confirmation SweetAlert avant de changer. Un garde-fou (`useRef`) empêche le double POST du
  mode strict de React en dev (le 2e aurait répondu « déjà membre »).
- `POST /api/classes { action: "join" }` relit le rôle en base et **refuse les non-élèves**
  (403) : un·e enseignant·e qui scannait son propre QR devenait élève de sa classe. La réponse
  contient `alreadyMember`.
- Réglages lit la classe via `users.classId` (`/api/me` → `classId`), plus seulement via
  `preferences.classId`, que `/rejoindre` ne remplit pas.
- Limite : si la connexion Google échoue, Auth.js renvoie vers `/login?error=…` sans le
  `callbackUrl` ; l'élève doit rescanner le QR après s'être connecté·e.
- En changeant de classe, l'élève reste listé·e dans `members` de l'ancienne (comportement
  existant de `join`, Réglages compris) : seul `users.classId` change.

**Retirer un membre (admin)** : dans `admin/classes`, chaque classe de la colonne « Classes »
du tableau des utilisateurs a un bouton ✕ (confirmation SweetAlert). `removeMember` retire
aussi `users.classId` s'il pointait vers cette classe, sinon l'élève la voyait encore dans son
espace.

Testé le 2026-12-09 dans le navigateur (Playwright, API **simulée** avec `page.route`, rien dans
MongoDB) : 23 vérifications (retour après connexion, callbackUrl externe refusé, déjà membre,
changement de classe accepté/refusé, compte enseignant, erreurs 403/404, lien sans code, URL du
QR, bouton Retirer avec annulation). Les deux changements côté serveur (refus des non-élèves,
`$unset classId`) n'ont **pas** été exécutés contre une base : Docker n'était pas lancé.

**Connu et pas encore corrigé** :
- Aucun test automatisé sur les routes V2 (contrairement à `/api/me` et `/admin`).

## Déploiement Docker (ajouté le 2026-10-17)

- `Dockerfile` en plusieurs étapes, `node:24-alpine`, `output: "standalone"` (next.config.ts),
  utilisateur non-root, `HEALTHCHECK` sur `/api/health` (qui ne touche pas MongoDB, exprès).
  `AUTH_TRUST_HOST=true` est défini dans l'image.
- **Aucun secret dans l'image** : `.dockerignore` exclut tous les `.env*`, car Next lit ces
  fichiers pendant le build et ils finiraient dans les couches. Le flag cloud étant décidé au
  build, `next.config.ts` accepte `CAMI_CLOUD_ENABLED=true` explicite (argument de build Docker,
  `true` par défaut), sans avoir besoin des secrets à ce moment-là.
- **Piège corrigé : `redirect_uri` en `https://0.0.0.0:3000`.** Derrière le proxy HTTPS d'un
  hébergeur (Render), le serveur `standalone` reconstruit l'URL de la requête à partir de son
  adresse d'écoute (`HOSTNAME=0.0.0.0`). Auth.js en déduisait l'URL de callback, et Google
  bloquait la connexion (« Erreur 400 : invalid_request », message « doesn't comply with
  Google's OAuth 2.0 policy »). `app/api/auth/[...nextauth]/route.ts` reconstruit maintenant
  l'URL publique à partir de `X-Forwarded-Host`/`Host` et `X-Forwarded-Proto` ; un `AUTH_URL`
  explicite garde la priorité. Vérifié avec `node .next/standalone/server.js` et de vrais
  en-têtes `Host` (attention : `fetch` de Node **supprime** l'en-tête `Host`, il faut
  `node:http` pour tester ça).
- `docker-compose.yml` : essai local sur le port 3100 (3000 et 8080 sont pris par un autre
  projet Docker de l'utilisateur, `fixeo`). Variables dans `.env.docker` (non versionné) ; le
  nom n'est volontairement pas `.env.production`, que Next chargerait automatiquement au build.
- Hébergeur recommandé à l'utilisateur : **Google Cloud Run `africa-south1` (Johannesburg)**,
  parce que le cluster Atlas est chez AWS **`af-south-1` (Le Cap)** (lu via la commande
  `hello`). Guide pas à pas dans `DEPLOY.md` : Secret Manager, Cloud Build, `gcloud run
  deploy`, callback OAuth, publication de l'écran de consentement, Atlas `0.0.0.0/0`.

## PWA (ajoutée le 2026-10-15)

- `app/manifest.ts` : manifeste. Icônes dans `public/icons/` (any 192/512 + maskable 512),
  `app/icon.png` (onglet) et `app/apple-icon.png` (iOS), générées depuis un SVG de la tête de Kya (voir « Icône de l'appli »)
  (script jetable Playwright, hors du repo ; regénère-les plutôt que de les retoucher à la
  main). L'ancien `favicon.ico` (triangle Vercel par défaut) a été supprimé.
- `app/sw.js/route.ts` : le service worker est **une route statique**, pas un fichier de
  `public/`, pour tirer la liste des pages hors-ligne de `lib/routes.ts`. Version = date du
  build (nouveau worker et caches neufs à chaque déploiement). Stratégie : pages de l'app →
  réseau d'abord puis cache ; `/_next/static` et `/icons` → cache d'abord ; `/api`, `/admin`
  et la connexion Google → **jamais interceptés**. Si tu ajoutes une page hors de `routes.ts`,
  elle ne sera simplement pas disponible hors-ligne.
- `lib/pwa.ts` : enregistrement du worker (**production uniquement**), état d'installation
  (`useInstallState`), `promptInstall`. L'événement `beforeinstallprompt` est capturé par un
  script inline dans `app/layout.tsx`, parce qu'il peut arriver avant le chargement (différé)
  de l'app.
- UI : `InstallCard` (Réglages → Application, avec les instructions iOS et le cas générique)
  et `InstallBanner` (téléphone seulement, refermable pour de bon via localStorage).
- Testé en production (`next start`) avec Playwright : manifeste et icônes, `sw.js`
  (en-têtes, 36 pages, version stable), Chrome « installable » (aucune erreur
  d'installabilité), **hors-ligne** (lien direct vers un chapitre jamais visité, exécution du
  moteur, bac à sable, rechargement ; `/admin` non servi), bandeau et dialogue d'installation,
  parcours iPhone. Piège de test : un profil Chrome dans un dossier au chemin trop long fait
  échouer Cache Storage (« Unexpected internal error », limite de 260 caractères de Windows),
  ce qui ne concerne pas les vrais utilisateurs.
- **Turbopack (dev)** : après des suppressions ou déplacements de fichiers de route
  (`app/page.tsx`…), `next dev` peut paniquer en boucle (« Failed to write app endpoint
  /page ») et recharger la page sans fin. Remède : arrêter `next dev`, supprimer `.next/dev`,
  relancer.

## KyaCode — nom, palette et mascotte (2026-12-08)

- **Noms** : l'app s'appelle **KyaCode** dans tout texte visible (titres d'onglet, manifeste,
  logo « Kya » + « Code » en couleur d'accent, certificat, badges) ; le personnage s'appelle
  **Kya** (au féminin : « elle », dans l'histoire du cours, les messages et les illustrations).
  Dans `curriculum.ts`, le projet final utilise `Assistant("Kya")` ; les 77 solutions passent
  leur correcteur et aucun énoncé de départ ne passe (vérifié après le renommage).
- **Identifiants internes volontairement inchangés** : les clés de stockage (`cami_state_v1`,
  `cami_splash_shown`, `cami_install_banner_dismissed`), les caches du service worker
  (`cami-pages-…`, `cami-assets-…`), l'événement `cami-pwa-change`, les classes `cami-swal-*`, la
  base MongoDB `cami`, `CAMI_CLOUD_ENABLED`, `globalThis.__cami…`, le dossier et le paquet
  (`cami-next`). Les renommer effacerait la progression locale des élèves ou
  casserait le déploiement, pour un gain invisible. Ne les touche pas sans migration.
- **Palette** : accent `#014F86` (clair) / `#5AA8E0` (sombre), fonds bleutés. Les jetons CSS sont
  déclarés dans **4 blocs** de `globals.css` (`:root`, `@media (prefers-color-scheme: dark)`,
  `html[data-theme="light"]`, `html[data-theme="dark"]`) : une couleur modifiée dans un seul bloc
  ne s'applique que dans un des trois modes de thème. Les couleurs codées en dur restantes
  (`Confetti`, `PartIllustration`, `themeColor` de `layout.tsx`, manifeste) suivent la même palette.
- **Mascotte** : bleue avec une visière blanche (`--m-face`), pupilles `--m-pupil`, en SVG
  (`Mascot.tsx`) comme en 3D (`Mascot3D.tsx`, palettes `LIGHT`/`DARK`).
- **Icône de l'appli (2026-12-09)** : **la tête de Kya seule** (antenne, oreilles, visière, yeux,
  joues bleu clair, sourire), sans corps, sur une tuile bleu clair. Un seul dessin SVG génère
  toutes les tailles avec sharp (script jetable, hors du repo) : `public/favicon.svg`,
  `public/icons/*` (la version `maskable` est plus petite pour rester dans la zone sûre ronde
  d'Android), `app/icon.png` (64 px) et `app/apple-icon.png` (180 px, fond plein).
- **Écran de lancement** : la mascotte et la barre de progression seulement, sans texte
  (`aria-label="Chargement de KyaCode"` pour les lecteurs d'écran).
- **Gestes de Kya (2026-12-09)** : deux humeurs en plus, `clap` (applaudit, yeux plissés, grand
  sourire) et `crossed` (bras croisés, regard ailleurs, moue, pied qui tape), en 3D comme en SVG.
  Dans le SVG, ces deux poses masquent les bras latéraux et dessinent des bras **devant** le corps,
  avec un contour blanc (sinon ils se confondent avec le corps). `Mascot` gère une humeur
  temporaire (`reaction`) qui passe devant `mood` : toucher Kya = saut + salut + bulle ; 5 touches
  rapides = bras croisés (« Hé, ça chatouille ! »). Prop `lively` (Kya de l'accueil seulement) :
  toutes les 6 à 11 s, geste spontané (applaudir, bras croisés, salut, saut) si l'humeur est calme,
  désactivé en mouvement réduit. La fenêtre « Partie terminée » applaudit. Le nom s'écrit
  **KyaCode** (avec un y), la mascotte **Kya**.
- **Scène de l'accueil (`KyaStage.tsx`, refaite le 2026-12-10)** : remplace la version du 2026-12-09
  (Kya sur le mot qui emportait les lettres), à la demande de l'utilisateur. Design :
  `docs/superpowers/specs/2026-12-10-kya-cache-cache-design.md`.
  1. **Intro, une fois par visite** (`sessionStorage` `cami_home_intro_shown`) : un terminal à la
     place du mot, Kya (humeur `coding`) tape `print("KyaCode")`, Entrée, puis chaque lettre de la
     sortie s'envole vers sa place dans le grand mot. Le terminal garde toute sa largeur dès le
     départ (le reste de la ligne est invisible), il passe **sous** Kya et sous les lettres. Kya
     grimpe ensuite sur le mot (aux visites suivantes, elle y commence).
  2. **Promenade sur les lettres** (`perch`, ~8 s la première fois, 15 s ensuite) : petits pas, un
     geste de temps en temps. Demandé par l'utilisateur : Kya ne doit pas rester immobile.
  3. **Cache-cache** : depuis le mot, Kya saute et se cache derrière.
     « Derrière » = un `clip-path` sur la couche de Kya, coupé au haut des capitales (`CAP_TOP`,
     réglé pour Fraunces) ; elle dépasse de `PEEK_ANTENNA` puis `PEEK_EYES` px derrière K, C ou d,
     et au plus tard à la 3e cachette le « o » devient son visage (`KyaFace`, SVG). Toucher (ou
     Entrée/Espace : les lettres deviennent des boutons pendant le jeu) la bonne lettre la trouve ;
     la cachette qu'elle vient de quitter compte encore 600 ms (`GRACE_MS`). Sinon « Raté ! ». Au bout
     de 15 s elle ressort seule (« Coucou ! »), puis remonte sur le mot (retour au point 2).
  Les lettres sautillent au survol (`whileHover`). Mouvement réduit : ni intro ni jeu. Vérifié dans
  Chromium (ordinateur et 390 px), y compris en build de production. En `next dev`, une erreur
  « Router action dispatched before initialization » peut apparaître au chargement : elle vient du
  rechargement à chaud (`hmrRefresh`), pas de la scène, et n'existe pas en production.

## L'histoire de Kya comme point de départ (2026-12-10)

**Remplacé le 2026-12-17** : `/` mène à l'accueil commun `/bienvenue` (voir « KyaCode Pro »). Le reste de cette section décrit l'ancienne arrivée.

Un visiteur **tout neuf** (rien sur l'appareil : prénom jamais demandé, aucun exercice, histoire
jamais ouverte — `isNewcomer`, `lib/landing.ts`) qui ouvre `/` arrive directement sur `/kya` :
`AppShell` remplace l'URL dans le `.finally()` du rehydrate (pas d'entrée d'historique en plus), et
la fenêtre « Bienvenue » n'est pas affichée sur l'histoire, qui demande le prénom elle-même.
L'histoire est **vue dès qu'elle est ouverte** (`kyaStorySeen`, marqué au montage de
`KyaStoryPage`), même quittée au milieu : décision de l'utilisateur. `kyaStorySeen` reste sur
l'appareil (hors `AppState`, comme `sidebarCollapsed`) et `resetProgress` le remet à `false`
(déconnexion sur un ordinateur partagé : l'élève suivant revoit l'histoire). À ne pas confondre avec
`storySeen` d'`AppState`, qui concerne les histoires des chapitres. Les liens directs ne sont jamais
redirigés. La session n'est connue qu'après l'hydratation (`CloudSync` monte à ce moment-là) : si
elle révèle un compte connecté, `AppShell` renvoie à l'accueil (l'écran de lancement couvre ce
moment). Fin de l'histoire : « Commencer le chapitre 1 » (ou « Reprendre »), « 🔐 Se connecter »
si les comptes sont activés et qu'on n'est pas connecté (sinon la carte), « Aller à l'accueil ».
Vérifié dans Chromium (session simulée dans le navigateur pour le cas connecté).

**Fenêtre de bienvenue (`WelcomeKya.tsx`, refaite le 2026-12-10)** : remplace l'ancien `NameGate`
d'`AppShell` (« Bienvenue ✨ » + formulaire). C'est Kya qui parle, comme dans son histoire (Kya 3D,
bulle tapée lettre par lettre) : d'abord le prénom (« Je préfère garder le mystère » possible), puis
« prêt » ou « prête » (`GenderChoice`), puis « Prête, on y va ! ». Tant que l'histoire n'a pas été
ouverte, un bouton « Écouter d'abord l'histoire de Kya » y mène. Elle s'affiche tant que `nameAsked`
est faux, jamais sur `/kya`. L'histoire, elle, demande maintenant aussi « prêt / prête » sous
l'étiquette du prénom (`NameWidget`). Le spectacle de l'accueil (`KyaStage`) **attend** que la
fenêtre soit fermée : sinon l'intro, jouée une seule fois par visite, se perdait derrière.
Piège : `gap-x-4` n'était pas généré dans le CSS de cette page (valeur calculée `normal`) ;
`gap-3` l'est.

## Mise en page mobile

`AppShell` est en `flex-col md:flex-row`. Il était en `flex` simple depuis la réécriture : sur
téléphone, la barre du haut (☰ CaMI) devenait une colonne pleine hauteur qui mangeait environ
30 % de l'écran. Corrigé et vérifié en émulation Pixel 7 en même temps que la PWA (pas de
défilement horizontal, menu, bandeau ; ordinateur inchangé).

## L'histoire de Kya (`/kya`, 2026-12-09)

Page plein écran (ni barre latérale ni menu : `AppShell` la rend à la place de `Sidebar` + `main`)
où Kya raconte le parcours en 9 scènes : elle dort (humeur `sleep`, on la touche pour la réveiller),
se présente et demande le prénom (enregistré via `setName`, comme la fenêtre de bienvenue, qui
n'est pas affichée sur cette page), puis une scène interactive par partie du cours (valise =
variables + condition, boucle de sauts, traduction pseudocode → Python, classe `Robot` qui fait
apparaître des amis, neurone qui apprend « sucré / pas sucré »), le secret du projet final
(`Assistant("Kya")`, on nomme sa future IA) et la finale (« Vivre mon histoire » → premier chapitre
non terminé). Code dans `components/kyaStory/` : `scenes.ts` (textes et ordre), `widgets.tsx`
(parties interactives), `KyaStoryPage.tsx` (Kya 3D unique, texte tapé lettre par lettre, navigation
au clavier ←/→/Échap), `Backdrop.tsx` (fonds). Le neurone (`lib/sweetNeuron.ts`) est un vrai
apprentissage à une entrée : de mauvais exemples donnent de mauvaises réponses, c'est voulu.
Kya parle avec les mains (prop `talking` de `Mascot3D` : un geste toutes les ~1,6 s, bouche,
hochements), se promène pendant qu'elle parle, et **change de scène en marchant**, lentement (~5 s) :
elle se tourne, sort en s'effaçant, le décor glisse avec elle (`Backdrop`, prop `dir`), elle revient
de l'autre côté (`goScene`, asynchrone, verrouillé par `busy`). **« Suivant » (et →, « Passer », les
points vers l'avant) est bloqué tant que Kya parle** ou joue un programme (`locked`).
**Scénarios à coder** : l'élève écrit du code et Kya (ou ses amis robots) le jouent. Les mini-langages sont
lus par `lib/storyScripts.ts` (fonctions pures, pas le moteur : chaque erreur a sa propre
explication de Kya) : valise (`checkTrip` : vol, hôtel, activités indispensables, un par un, puis le
budget), boucle en pseudocode (`runLoop`, syntaxe du cours `POUR i DE 1 A 3` … `FINPOUR`), météo
en Python (`runWeather`). `perform(steps)` dans la page joue les étapes. Les amis robots et l'IA du lecteur sont des
`MiniBot` (SVG en entier).
**Défis (2026-12-09, `lib/storyChallenges.ts`)** : du vrai code, exécuté par **l'interpréteur du
cours** (`algoEngine`), avec un prélude caché de fonctions qui affichent des marqueurs (`@monter`,
`@Bip|sauter`) ; chaque défi juge le résultat et choisit la réaction de Kya au cas par cas. Onglets
au-dessus de l'activité de la scène (`WithChallenges`, `ChallengeCard` dans `widgets.tsx`) : grand
huit (variables + `ET`), fusée (`POUR` à l'envers), escalier (`TANT QUE`, la boucle infinie est le
piège), guichet (`FONCTION prix(age)` testée sur 5 visiteurs), pique-nique (liste + `for`), chatbot
(`def repondre(message)`, puis discussion libre). Scène des classes : **trois classes** (`Sauteur`,
`Danseuse`, `Musicien`), chacune avec ses méthodes ; 7 défis « 1 robot » ou « tous », écrits par
l'élève ; `performCrew(beats)` fait bouger **en même temps** les robots d'un même geste
(`toBeats`). Pièges du moteur : pas d'héritage de classes, une fonction ne voit **pas** les
variables globales, `POUR … PAS -1` saute des valeurs (le défi le refuse). Chaque énoncé de départ
doit échouer et chaque solution réussir : vérifié par un script Node jetable, à refaire si tu
touches un défi.
Avant les robots, la scène des classes commence par une **leçon** (`ClassLesson`, 9 étapes) : le
code d'une classe `Sauteur` expliqué ligne par ligne, puis la création d'objets (`bip`, `zip`) et
`bip.sauter()`, avec un « moule » qui montre l'attribut et les méthodes. La valise ne s'envole plus
après la réussite (demande de l'utilisateur) : elle reste, avec un tampon « Valise prête ».
**Sons** (`lib/sfx.ts`) : synthétisés avec Web Audio (aucun fichier, donc rien à mettre en cache
pour le hors-ligne), un air par partie à l'arrivée dans chaque scène, un petit son par phrase de
Kya, par geste, par étape de leçon, pour une réussite (`api.confetti()` le joue) ou une erreur
(`sfx.oops()`). Interrupteur : la préférence existante `soundOn` (Réglages → Sons, synchronisée),
aussi accessible par le bouton 🔊 de l'histoire. Le reste de l'app ne joue encore aucun son. Fond de la scène « Intelligence artificielle » : `Neurons.tsx`, de vrais
neurones dessinés dans **un seul `<canvas>`** (dessin fixe une fois, influx à 30 i/s). Une première
version en SVG/SMIL (~120 tracés animés + flous plein écran) **gelait la page** : n'y reviens pas.
Dans l'histoire, on écrit « intelligence artificielle » en entier, jamais « IA ».
**Brazzaville (2026-12-10)** : à la demande de l'utilisateur, l'histoire se passe au **Congo** : Kya
est née à Brazzaville, au bord du fleuve Congo, et rêve de voir l'océan à **Pointe-Noire**. La
monnaie est le **franc CFA** (`fcfa()` dans `storyScripts.ts` écrit « 150 000 » avec une espace
insécable) : valise à 150 000 FCFA, guichet du zoo de Brazzaville à 500 / 1000 FCFA. Prénoms
congolais (Exaucé, Grâce, Junior, Merveille, Bénie, Destin, Papa Mabiala, Maman Albertine…), fête
du 15 août, tour Nabemba, rapides du Djoué, Côte Sauvage, musée Mâ-Loango ; météo `soleil` /
`pluie` / `orage` (plus de neige) ; neurone : mangue, ananas, manioc, piment. Kya dit « Mbote ! ».
Les textes de ces défis sont testés mot pour mot dans `tests/unit/` : change les deux ensemble.
**Téléphone (2026-12-10)** : l'activité de chaque scène est **sous** Kya, donc écrire du code la
faisait sortir de l'écran (signalé par l'utilisateur : on ne voyait plus ses réponses ni ses
expressions). Quand le bloc Kya + bulle est aux deux tiers hors de l'écran (`IntersectionObserver`,
largeur < 768 px seulement), **la vraie Kya 3D** (pas une copie : l'utilisateur veut tout son corps
et tous ses mouvements) quitte sa place et descend en bas de l'écran, à 62 % de sa taille
(`DOCK_SCALE`), puis remonte quand on revient en haut. Technique (FLIP, dans `KyaStoryPage`) : la
couche `dockEl` autour de `kyaScope` passe en `position: fixed` en bas à gauche, sa place garde sa
hauteur (rien ne saute), et `animate` la fait voyager de là où elle était à là où elle arrive
(ressort ~1 s, origine en bas à gauche). La bulle à côté d'elle est `KyaDock.tsx` (même réplique,
tapée). Pièges : (1) aucun ancêtre de `dockEl` ne doit avoir de `transform`, sinon `fixed` se
cale dessus : le `layout` Framer de la colonne est coupé sur téléphone ; (2) la `Canvas` de
`Mascot3D` doit mesurer sa taille sans les transformations (`resize={{ offsetSize: true }}`), sinon
elle restait dessinée en petit après la remontée ; (3) `scrollIntoView` sur Kya ne fait rien quand
elle est épinglée : viser sa place (`kyaSlot`). Depuis la 2e demande de l'utilisateur (même jour) :
- on observe `kyaSlot` (hauteur fixe) : Kya descend quand moins de la moitié de sa place est visible ;
- **la bulle du haut se replie** (hauteur 0) pendant que Kya est en bas, et se déplie quand elle
  remonte : le code monte d'autant. Deux garde-fous contre un aller-retour sans fin (vu en test) :
  `overflow-anchor: none` sur `html` (sinon le navigateur re-défile pour compenser, ce qui ramène la
  place de Kya à l'écran) et une cale de 190 px en bas de `main` pendant la descente (sinon, en bas
  d'une page courte, la page raccourcie re-défile vers le haut) ;
- **les robots de la scène des classes descendent avec elle** (ils sont dans `kyaScope`) : `dockLeft`
  décale Kya pour garder les robots de gauche à l'écran, et la petite bulle commence après ceux de
  droite (`teamRight`). `layoutDependency` sur chaque robot : sans lui, le voyage de Kya faisait
  aussi voyager chaque robot tout seul ;
- le champ en cours de frappe remonte au-dessus de la petite Kya quand elle arrive dessus.
Clavier ouvert : Kya et sa bulle se placent
au-dessus (`useKeyboardInset`, via `visualViewport`), et `scroll-padding-bottom` évite que le champ
en cours de frappe passe dessous. Testé en émulation (390×844, 360×640, ordinateur) ; **pas** avec
un vrai clavier de téléphone. Le texte de Kya existe en double sur téléphone (bulle + bulle du bas,
`aria-hidden`) : dans un test, cible `main` (`page.locator("main").getByText(…)`).
Piège rencontré : une animation Framer Motion en ressort (`type: "spring"`) avec **plus de deux
valeurs** (`y: [0, -18, 0]`) lève une erreur qui **bloque toutes les animations de sortie** de la
page ; donner une transition `tween` à cette valeur. Design :
`docs/superpowers/specs/2026-12-09-histoire-de-kya-design.md`.

## Extension VS Code (2026-12-14)

Dossier `vscode-extension/` (projet npm à part : esbuild, `@types/vscode`, `@vscode/vsce`, TypeScript). L'extension
reprend **le cours, le moteur et les correcteurs du site** sans les recopier : esbuild les assemble depuis `../src`
(alias `@`). Le `tsconfig.json` racine et le `.dockerignore` excluent ce dossier ; ESLint ignore `dist*/`.
- `src/core.ts` (pur, testé par `tests/unit/vscodeCore.test.ts`) : arbre du parcours (verrous du site), verdict,
  progression locale, fusion avec le compte (comme `mergeProgress` : réussite d'un côté = réussie, date la plus ancienne).
- `src/extension.ts` : arbre « Parcours », fichiers d'exercice `<chapitre>/<exercice>.algo|.py` dans le stockage de
  l'extension, Exécuter / Vérifier (Ctrl+Entrée, Ctrl+Maj+Entrée), erreurs en direct (`diagnose`), suggestions
  (`getCompletions` → snippets VS Code), collages (5 / 24 h, `pasteTimes` partagé avec le site : un collage = texte
  inséré identique au presse-papiers ; refusé → `undo`), connexion et synchro. Langage `kyacode-pseudo` (`.algo`) :
  grammaire TextMate + `language-configuration.json`. `src/panel.ts` : panneau de Kya (webview, CSP avec nonce).
- **Piège** : `context.globalStorageUri` est en `vscode-userdata:` ; les documents ouverts sont en `file:`. Le dossier
  des exercices est donc reconstruit avec `Uri.file(...fsPath)`, sinon l'extension ne reconnaît pas ses fichiers.
- **Connexion** : « Se connecter » ouvre `/app-connexion?retour=vscode://kyacode.kyacode/auth` dans le navigateur ;
  la page (connexion habituelle d'abord) crée un **code à usage unique de 2 min** (collection `app_codes`,
  `lib/app/codes.ts`) et renvoie vers VS Code ; l'extension l'échange (`POST /api/app/jeton`, limité par IP) contre un
  **jeton d'appareil de 90 jours** (`lib/app/token.ts` : JWE avec `AUTH_SECRET`, autre sel que le cookie, `kind: "app"`),
  rangé dans le coffre de VS Code (`secrets`). `/api/me` accepte la session **ou** ce jeton (`userIdFromRequest`,
  `lib/app/requestUser.ts`). Retours permis : `vscode://`, `vscode-insiders://kyacode.kyacode/auth`, `kyacode://auth`
  (`safeAppReturn`). Les applis PC / Android réutiliseront ce mécanisme. Pas de révocation d'un jeton avant 90 jours.
- Tests : `vscode-extension/run-tests.sh` lance `test/suite.ts` **dans** une copie isolée de VS Code (profil à part,
  `--extensionTestsPath`) : 7 vérifications (ouverture, erreur en direct, suggestions, Vérifier refuse/valide, code
  gardé, autres `.py` non touchés). `tests/unit/appToken.test.ts` pour le jeton. **Pas testé** : l'aller-retour complet
  de connexion (il écrirait dans Atlas) et le panneau à l'œil (le clic en arrière-plan dans VS Code ne marche pas).
- **Panneau vivant (0.2.0, 2026-12-14)** : le panneau est une petite appli React (`webview/main.tsx`, assemblée par
  `build.mjs` en `dist/webview.js`) qui réutilise **les vrais composants du site** : `Mascot` (Kya 3D), `Mishka3D`,
  `Confetti`, `sfx`. Les fichiers de Mishka sont copiés dans `media/mishka/` (l'extension pèse ~4 Mo) et
  `@/lib/mishkaAssets` est remplacé à l'assemblage par `webview/mishkaAssets.ts` (adresse donnée par VS Code). Messages
  extension ↔ panneau : `src/protocol.ts`. Réussite → fenêtre « Exercice réussi ! » + confettis, puis l'exercice suivant
  s'ouvre seul après 3 s (`nextExercise`, « Rester ici » pour annuler ; « Chapitre terminé ! » à la fin d'un chapitre).
  Collage → Mishka entre en marchant avec sa bulle (plus une simple notification VS Code). Kya code pendant la frappe,
  s'endort après 1 min. Le thème suit VS Code (`vscode-light`/`vscode-dark` sur `<body>`).
- **Contre la triche** : (1) un **bloc inséré d'un coup sans presse-papiers** (suggestion d'assistant acceptée avec Tab)
  compte comme un collage (`isBlockInsert`, ≥ 30 caractères hors espaces ; les blocs proposés par KyaCode et « Énoncé de
  départ » ne comptent pas) ; (2) **le serveur revérifie chaque nouvelle réussite** (`lib/cloud/verifyCompletions.ts`,
  appelé par `PUT /api/me`, site **et** extension) : le correcteur du cours est relancé sur le code enregistré, une
  réussite qui ne passe pas est retirée et renvoyée dans `rejected` (l'extension la retire aussi chez elle). 93 exercices
  revérifiés en ~0,2 s. Ce qui reste possible : recopier une réponse à la main.
- **0.3.0 (2026-12-14, suite)** : la fenêtre de réussite montre **Mishka** (3D, `cheer`/`clap` puis `talk`), plus Kya ;
  la bulle de collage a une **barre des collages restants** (`quota` dans le message `mishka`). La page `/app-connexion`
  dit « 👉 Clique ici pour retourner dans VS Code ».
- **0.4.1 (2026-12-14) : le code d'un agent est retiré après les 5 collages.** Avant, seul un changement en un seul
  morceau, fait dans l'éditeur affiché, était regardé, et le retrait passait par « Annuler » : le code d'un agent
  (modifications en plusieurs morceaux, fichier en arrière-plan ou écrit sur le disque) restait. Maintenant : une copie
  du texte de chaque fichier d'exercice (`snapshots`), l'ajout trouvé par `insertedPart` (core, testé), le texte d'avant
  remis par `WorkspaceEdit` puis enregistré, et un `FileSystemWatcher` pour les fichiers fermés écrits sur le disque
  (comparés à `local.code`). Une mise en forme (seulement des espaces) ne compte pas. Testé dans VS Code (`run-tests.sh`).
- **Espace prof dans VS Code (0.5.0, 2026-12-16)** : `src/teacher.ts`. Compte `teacher`/`admin` (rôle lu dans `/api/me`) →
  vue « Mes élèves en direct » (`kyacode.eleves`, contexte `kyacode.teacher`), relue toutes les 10 s (30 s si cachée), pastille
  = élèves bloqué·e·s. Le code s'ouvre en lecture seule (`kyacode-eleve:`, relu toutes les 3 s), les mots passent par l'API de
  commentaires de VS Code. L'onglet est **figé sur un exercice** (lien « suivre » si l'élève change), sinon un mot en cours
  d'écriture partirait sur le mauvais. Mêmes routes `live` que le site, qui acceptent maintenant le jeton (`currentUserId`).
  Test avec un faux serveur dans `test/suite.ts`. Si VS Code attend une mise à jour, les tests ne démarrent pas : fermer VS Code.
- **Espace prof complet (0.7.0, 2026-12-16)** : signalé par l'utilisateur, un compte prof voyait le parcours de l'élève. `setTeacher`
  (`extension.ts`, rôle gardé dans `globalState` pour s'ouvrir directement au bon endroit) cache « Parcours » et montre « Mes élèves en
  direct », « Exercices à donner » et « Devoirs donnés » (`src/teacherExercises.ts`). Donner = `POST /api/devoirs`, un devoir par classe.
  `lib/cloud/customs.ts`, `/api/devoirs` et son suivi acceptent maintenant le jeton (`currentUserId`). Tests quand VS Code attend une
  mise à jour : copier son dossier d'installation ailleurs et lancer `VSCODE_EXE=<copie>/Code.exe bash run-tests.sh`.
- **Essais du prof et page « Bienvenue » (0.8.0, 2026-12-16)** : ▶ ouvre une copie de l'exercice dans le dossier `essais/` (à part de
  `exercices/` : ni progression, ni limite de collages, rien d'envoyé) ; Exécuter marche aussi sur le code d'un élève et sur un brouillon
  (`codeOf`, contextes `kyacode.canRun` / `canCheck`). `src/welcome.ts` : page sans script, une version prof et une élève, ouverte à chaque
  connexion et une fois pour un compte déjà connecté ; bouton « ? » pour la revoir. Change-la si un raccourci ou une vue change.
- **Git et SQL (0.9.0, 2026-12-17)** : `missionTree` (`core.ts`) les ajoute en bas du parcours (compte obligatoire, chapitres l'un après l'autre).
  SQL : `findExercise` donne une mission sous la forme d'un exercice (fichier `.sql`, collages comptés) ; Exécuter = Vérifier, comme sur le site.
  Git : `src/git.ts` = un terminal (`Pseudoterminal`, ligne de commande dans `lineEditor.ts`, pur) et un `FileSystemProvider` `kyacode-git:` pour les
  fichiers ; enregistrer un fichier est une ligne `:ecrire`. Le panneau (`webview/Missions.tsx`) reprend les vues du site (`GitViews`, `SqlViews`,
  `GitGraph`, `parts/ui`) : n'y importe rien qui dépende de Next. Leurs classes Tailwind sont assemblées par `build.mjs` dans `dist/site.css` : un
  nouveau fichier de vue s'ajoute aux `@source` de `webview/site.css`. Tests : `vscodeMissions.test.ts` et `test/suite.ts` (toutes les missions Git).
- **Sites web, Données, Jeux et devoirs (0.10.0, 2026-12-17)** : `missionKind` (`core.ts`) donne à chaque mission écrite dans un fichier (`.sql`, `.html`,
  `.py`) son correcteur du site et son `prelude` (erreurs en direct) ; le panneau rejoue le code (`code` dans `result` / `pass`) avec les vues du site. La
  page HTML suit la frappe (message `live`). Le jeu ne démarre qu'une fois la fenêtre de réussite fermée. « Mes devoirs » (`src/homework.ts`, contexte
  `kyacode.student`) : `/api/devoirs` et le défi de `/api/eleve/nouveautes` ; un exercice de prof est un fichier `prof/custom-<id>`, gardé à part de la
  progression (`globalState`) et corrigé par le serveur (`/rendu`). Pour ajouter une partie à missions : `missionKind`, une vue dans `webview/Missions.tsx`
  et ses `@source`. Discussion, messages, bac à sable, atelier et statistiques restent sur le site. Dans `test/suite.ts`, les collages du jour sont déjà
  pris : écrire une longue solution avec `typeText`.
- **Présence** (`lib/app/presence.ts`, testé ; `POST/GET /api/app/presence`) : l'extension envoie un signe de vie (jeton
  d'appareil) à l'ouverture d'un exercice puis au plus toutes les 2 min tant que VS Code a le focus et qu'on y travaille
  (`users.vscode = { seenAt, exerciseId }`). Le site (`VscodePresence`, accueil, Réglages, guide) relit toutes les
  minutes : « En ce moment dans VS Code » (moins de 5 min, `LIVE_MS`) ou la dernière séance (7 jours au plus). Quand
  `seenAt` avance, il envoie `cami-repull` : `CloudSync` relit la progression du compte et la **fusionne** (seulement
  les clés de progression, `useAppStore.setState`), donc les réussites faites dans VS Code apparaissent sans recharger.
- **Guide** (`/guide`, `GuidePage.tsx`, entrée ⌨️ du menu) : onglets « Dans le navigateur » (raccourcis de `CodeEditor`)
  et « Dans VS Code » (installer, se connecter, raccourcis de `package.json`, ce qui est noté ; `#vscode` ouvre cet
  onglet). Si tu changes un raccourci, change le guide. L'extension se télécharge depuis
  **`public/telechargements/kyacode.vsix`** : à recopier après chaque `npm run package`.
- Paquet : `npm run package` → `kyacode-<version>.vsix` (publieur `kyacode`, pas encore sur le Marketplace : il faut un
  compte éditeur Microsoft à l'utilisateur).

## Éditeur CodeMirror 6 (2026-12-14)

`CodeEditor.tsx` est maintenant un **CodeMirror 6** (paquets `@codemirror/*` + `@lezer/highlight`, embarqués : pas de
CDN, hors-ligne OK). Mêmes props qu'avant (`value`, `onChange`, `lang`, `onPasteCode`, `prelude`, `tall`) : exercices,
bac à sable et atelier n'ont pas changé. Ce qui est gardé : barre de symboles, « Ligne · Col », message d'erreur
cliquable, `data-code-editor` (Mishka), limite de collages (`domEventHandlers.paste`), pas de ligatures.
- Langage : `lib/editor/kyaLanguage.ts` (`StreamLanguage`, même découpage que `highlight.ts`, couleurs `--editor-*`) et
  repli des blocs par indentation (`blockFolding`, ouvreurs de `opensBlock`). Test : `tests/unit/kyaLanguage.test.ts`.
- Suggestions : `getCompletions` sert de source unique (`override`, `filter: false`) ; `applyCompletion` applique le bloc.
- Erreurs : `linter` (450 ms) appelle `diagnose` et remplit aussi le message sous l'éditeur ; rien avant la 1re frappe.
- Touches : Entrée, Tab/Maj+Tab, Retour arrière, Ctrl+/ et paires automatiques passent par `editorKeys.ts`
  (`applyEdit` ne remplace que la partie changée) — **un seul curseur** ; avec plusieurs curseurs, CodeMirror gère.
  En plus : Ctrl+F (recherche, panneau en bas), Ctrl+D, Alt+glisser, repli (marge).
- L'éditeur est recréé si `lang`, `prelude` ou `tall` change ; un `value` changé de l'extérieur remplace le texte
  sans compter comme une frappe (pas d'`onChange`, pas d'erreur affichée).
- Piège de test : taper plusieurs caractères d'un coup (`insertText`) ne passe pas par les paires automatiques ;
  tester touche par touche. Et cliquer dans `.cm-content` avant de taper (le focus n'y est pas par défaut).
- Les sections ci-dessous décrivent l'ancien textarea : leurs règles de comportement (vocabulaire, graphies, blocs,
  erreurs) restent vraies, les détails de DOM (`execCommand`, `<pre>` superposé, hauteur du textarea) ne le sont plus.

## Éditeur de code — suggestions et erreurs en direct

Ajoutés le 2026-10-15 à la demande de l'utilisateur ; l'ancienne version (fichier HTML) n'était
plus disponible, donc **conçus de zéro**, pas portés.

- **Suggestions** (`lib/completions.ts`, fonctions pures) : mots-clés, blocs (snippets avec
  indentation + position du curseur `$0`), fonctions intégrées, méthodes après un `.`, et noms
  déjà présents dans le code de l'élève. Le vocabulaire ne contient **que ce que
  `algoEngineCore.js` sait exécuter** (builtins de `callFunc`, méthodes de `callMethod`, pas de
  `pass`/`import`) : si tu ajoutes un builtin au moteur, ajoute-le aussi là. Les blocs pseudo
  suivent les graphies du cours (`FINSI`, `FINPOUR`, `FINTANTQUE`, `FINFONCTION` en un mot ;
  `TANT QUE`, `SINON SI` en deux). Clavier : ↑/↓, Entrée ou Tab pour valider, Échap,
  Ctrl+Espace pour ouvrir à la demande. Un mot déjà complet qui n'est pas un bloc (`SINON`,
  `return`, une variable) ferme la liste, sinon l'Entrée de fin de ligne insérerait une
  suggestion plus longue.
- **Erreurs en direct** (`lib/diagnostics.ts`) : pas d'analyseur statique. Le code passe par le
  **vrai interpréteur** (pur, synchrone, sans E/S), 450 ms après la dernière frappe, avec
  `maxSteps` réduit à 20 000. Le dépassement de ce budget et les erreurs JS internes du moteur
  ne sont pas affichés. Rien ne s'affiche tant que l'élève n'a pas tapé : **41 des 77 énoncés
  de départ ne s'exécutent pas tels quels** (trous à compléter) et s'afficheraient en rouge
  dès l'ouverture.
- Le moteur (`algoEngineCore.js`) n'a **pas** été modifié pour ça.
- **Barre de symboles** (en bas de l'éditeur, sous le code et au-dessus du message d'erreur, qui apparaît et disparaît et la ferait sauter sinon ; symboles différents en pseudo et en Python) :
  l'insertion passe par `document.execCommand("insertText")`, volontairement malgré son statut
  de méthode dépréciée. C'est le seul moyen d'écrire dans un textarea en gardant l'historique
  d'annulation natif (Ctrl+Z) et l'événement `input` (donc suggestions et erreurs réagissent).
  Il y a un repli manuel s'il échoue. `onMouseDown` + `preventDefault` sur la barre garde le
  focus, donc le clavier du téléphone reste ouvert.
- La liste de suggestions **suit** le curseur au défilement et au redimensionnement, au lieu de
  se fermer : sur téléphone, la page défile toute seule pendant la frappe. Elle ne se ferme que
  si la ligne sort de l'écran.
- Ligatures de police désactivées dans l'éditeur : JetBrains Mono affichait `!=` comme « ≠ ».
- Vérifié : les 77 solutions et les 32 alternatives du cours ne déclenchent aucune fausse
  erreur (analyse la plus lente : 15 ms). Tests navigateur Playwright : liste, navigation au
  clavier, snippets, méthodes, soulignement, numéro de ligne, clic sur le message, disparition
  après correction, pseudo et Python. Scripts jetables, hors du repo.
- `CodeEditor` accepte un `prelude` (code caché exécuté avant celui de l'élève, pour les erreurs en
  direct) : `diagnose(code, lang, prelude)` retire le décalage de lignes. Utilisé par l'atelier.

## Page de connexion vivante, atelier et bureau de Kya (2026-12-10)

- **`/login` hors de l'app** : `AppShell` n'y est pas monté, donc le thème n'était jamais appliqué
  (la page restait sombre). `useStandaloneApp()` (`lib/standalone.ts`) réhydrate le store si besoin
  et pose `data-theme` sur `<html>` ; à utiliser pour toute page hors du parcours qui veut le thème ou
  le look de Kya. Interrupteur ☀️/🌙 en haut à droite (désactivé tant que le store n'est pas prêt).
- **Fond « réseau de neurones »** (`components/NeuralNet.tsx`) : un seul `<canvas>`, couches
  [4,6,7,6,3] (verticales si l'écran est plus haut que large), influx d'une couche à l'autre, 30 i/s,
  en pause quand l'onglet est caché, dessin fixe en mouvement réduit. Couleur lue dans `--accent`,
  suit le thème (MutationObserver sur `data-theme` + `prefers-color-scheme`).
- **Kya parle** (`app/login/LoginKya.tsx`) : un cycle de raisons d'apprendre (toutes les ~6 s), avec
  un geste chacune ; l'une d'elles **écrit « KyaCode » lettre par lettre** au-dessus d'elle (étincelle
  qui avance, puis elle applaudit). Mot de passe en cours de frappe → elle dort (`peeking`).
- **Look de Kya** (`lib/kyaLook.ts`, sans dépendance au cours) : 8 couleurs (`KYA_COLORS`) ou un code
  `#RRGGBB`, et 9 tenues (`OUTFITS`) : **4 offertes** (Classique, casquette, lunettes, nœud papillon),
  5 à débloquer (`lib/kyaUnlocks.ts` : 5 exercices, 1 chapitre, 25 exercices, 1 partie, tout le
  parcours). Préférence **`kyaLook`**, synchronisée (`PREFERENCE_KEYS` + `isLook`). `Mascot` (SVG,
  `OutfitSVG.tsx`) et `Mascot3D` (`Outfit3D.tsx`) l'appliquent partout ; prop `look` pour un aperçu.
  Le bleu d'origine garde exactement l'ancienne palette ; les autres sont dérivées (`lookPalette`).
  Les chapeaux (casquette, foulard, toque) cachent l'antenne.
- **L'atelier de Kya** (`/atelier`, `AtelierPage.tsx`, entrée 🎨 du menu) : onglets Couleurs,
  Avatars (verrouillés en gris, avec ce qui reste à faire et une barre) et **Par le code** : `kya` est
  un objet de la classe `Kya` (prélude caché `ATELIER_PRELUDE`, `lib/kyaAtelier.ts`) dont les méthodes
  `peindre`, `porter`, `dire` et 7 gestes affichent des marqueurs `@kind|valeur` ; l'élève écrit sa
  propre classe (`MonStyle`) et `runAtelier` rejoue le spectacle sur l'aperçu. Rien n'est gardé sans
  « 💾 Garder ce look ». Une tenue verrouillée ou une méthode inconnue → message de Kya avec la ligne
  (décalée du prélude). 40 événements max.
- **Bureau du bac à sable** (`KyaDesk.tsx`) : Kya (la vraie, 3D) travaille assise derrière son
  ordinateur, se lève et s'étire, va prendre un café (machine, tasse qui fume), regarde le fleuve
  Congo et la tour Nabemba par la fenêtre, danse la rumba, fait la sieste ; boutons pour lui demander
  une activité. « Exécuter » la fait réagir (saut si ça marche, « regarde la ligne N » sinon). Positions
  en % de la largeur ; mouvement réduit → elle reste à son bureau, sans boutons.
- Tests : `tests/unit/kyaLook.test.ts`, `tests/unit/kyaAtelier.test.ts`. Vérifié dans Chromium
  (ordinateur et 390 px, thème clair et sombre, aucune erreur console).
- **Suite (même jour)** :
  - `/login` : Kya **se promène** dans sa colonne après chaque phrase (`walking` + `facing`, ~105 px/s,
    ordinateur seulement ; une marche commencée va jusqu'au bout). « Continuer sans compte » est
    **sous Kya** sur ordinateur, en bas de page sur téléphone. La page tient dans l'écran (plus de
    défilement de 48 px dû à `min-h` + `pb-12`) et le fond (réseau de neurones, halo) est `fixed`.
  - **Sélecteur de couleur** (`KyaColorPicker.tsx`, sans bibliothèque) : carré saturation/luminosité,
    barre de teinte, champ `#RRGGBB`, clavier (flèches, Maj = grands pas). Kya essaie la couleur en
    direct (aperçu) ; « Garder ce look » l'adopte et la range dans **« Ma palette »** : préférence
    `kyaSwatches` (10 max, `withSwatch`/`isSwatches`), synchronisée.
  - **Éditeur** (`CodeEditor`) : bug corrigé partout. Avec une ligne plus large que l'éditeur, la
    barre de défilement horizontale prenait la place de la dernière ligne (`rows` ne la compte pas) :
    le textarea défilait verticalement **tout seul** et le curseur clignotait une ligne à côté du
    texte coloré. Sa hauteur vaut maintenant contenu + barre, `overflow-y: hidden`, et `scrollTop`
    est recopié sur le `<pre>`. Piège de test : Playwright lance Chromium avec `--hide-scrollbars`
    (barres de 0 px) ; pour voir le bug, `ignoreDefaultArgs: ["--hide-scrollbars"]`. Prop `tall`
    (atelier) : plus haut, police 14,5 px ; l'onglet « Par le code » élargit la colonne de l'éditeur.
  - **Kya « en vrai »** (`mascot3d/HumanKya3D.tsx`, chargée en `lazy()`, une seule `Canvas`) : une
    jeune Congolaise en 3D faite de formes three.js (pas de modèle à télécharger, hors-ligne) : deux
    couettes afro, créoles dorées, tee-shirt à la couleur de Kya, jupe, baskets. Mêmes humeurs que
    le robot (salut, applaudit, réfléchit, bras croisés, danse, dort avec des « Zzz »…), regard qui
    suit la souris, bouche qui parle, 8 tenues adaptées. Interrupteur « 🤖 Robot / 👧🏾 En vrai » sur
    la scène de l'atelier seulement (pas une préférence : ailleurs, Kya reste le robot). Stylisée
    façon film d'animation, pas photo-réaliste.

## Entrée de Kya sur /login, statistiques vivantes et mises à jour de l'app (2026-12-10, suite)

- **Entrée de Kya** (`app/login/useLoginIntro.ts`) : sur ordinateur, la carte de connexion arrive
  posée sur le côté de Kya ; Kya entre par la gauche et la pousse **en trois coups** (demande de
  l'utilisateur) : à chaque fois elle prend appui (elle tremble, gouttes de sueur, « Hmmmf ! »), pousse
  d'un coup sec (« Hop ! »), la carte glisse d'un tiers avec un **rebond** (ressort) et bascule un peu
  (`tilt`), Kya rebondit en arrière puis se recolle à la carte. Ensuite « Ouf ! », elle s'époussette les
  mains (`clap`), revient au milieu et se présente (« Mbote ! Moi, c'est Kya… »). Humeur `push` : bras
  tendus, buste penché, presque de profil (3D ; en SVG, les bras du clavier). Sur téléphone, elle entre
  simplement en marchant. Mouvement réduit : rien. Toucher ou focaliser la carte termine l'entrée
  aussitôt. Les étapes sont **enchaînées** (chaque attente part de la fin de la précédente) : des
  minuteries posées d'avance partaient toutes d'un coup quand le chargement de la 3D bloquait la page
  quelques secondes. On attend aussi que Kya soit dessinée (`canvas`/`svg`). La place de Kya est
  mesurée en retirant son décalage déjà appliqué (`DOMMatrixReadOnly(...).m41`).
- **Hydratation de /login** : l'état de départ de l'entrée est **le même** sur le serveur et dans le
  navigateur (le mouvement réduit n'est appliqué qu'ensuite, dans l'effet de mise en page) ; de même,
  la carte garde le même `initial` et les boutons gardent `whileTap` (Framer leur ajoute `tabindex` :
  `whileTap={{ scale: reduced ? 1 : 0.98 }}`, pas `reduced ? undefined : …`). Sinon : « Hydration
  failed » en mouvement réduit. Vérifié dans Chromium avec `reducedMotion: "reduce"`.
- **Brazzaville au crayon** : deux croquis fournis par l'utilisateur, redessinés en SVG trait par trait
  (pas de vectorisation automatique : un crayonné donnerait des milliers de taches) :
  `components/NabembaSketch.tsx` (la tour Nabemba, en hauteur) et `components/TwinTowersSketch.tsx` (les
  tours jumelles de Mpila, en largeur : lames + cylindres à dôme, bâtiment de verre et jet d'eau,
  réverbères, palmiers, ciel venteux). Un troisième (2026-12-11) : `components/CornicheSketch.tsx`, **le pont
  de la Corniche** (en largeur : deux pylônes en H, haubans en éventail, tablier et lampadaires, rive, fleuve
  et pirogues), repris du fond d'écran Lively du pont. L'église au clocher, faite aussi en fond d'écran, n'est
  **pas** dans l'appli (décision de l'utilisateur). Le « crayon » commun est `components/sketch/pencil.tsx`
  (`pencil(graine)` → `line`, `arc`, `rand` ; `PencilSketch` affiche) : traits tremblés à graine fixe
  (identiques serveur / navigateur), seulement des traits, `currentColor`, tracé à l'affichage (CSS
  `stroke-dashoffset`, dans l'ordre des `order`), affiché d'un coup en mouvement réduit. Ensuite (2026-12-11), la « main
  invisible » (`sketch/InvisibleHand.tsx`, posée dans `PencilSketch` quand `draw`) repasse sans fin sur un
  petit groupe de traits voisins pris au hasard (effacé à rebours puis retracé, Web Animations API, toutes
  les 1 à 2 s) : partout où un croquis se trace. En pause onglet caché, rien en mouvement réduit. Sans aplat, un
  trait « derrière » doit être coupé : `seen(points, caché)` dans `TwinTowersSketch` (les nuages derrière
  les tours, le pied des tours derrière le bâtiment de verre et les palmiers). Changer la graine ou
  l'ordre des appels à `rand` change tout le dessin.
- **Fond de /login** : **diaporama** des croquis (`BrazzavilleBackdrop`, la liste `SKETCHES`), à tour de rôle
  toutes les 17 s, en commençant par l'un d'eux au hasard (le pont est posé sous la colonne de Kya, sinon la
  carte de connexion cache un pylône) ; chacun se trace en arrivant, l'autre s'efface. Tiré
  au hasard seulement dans le navigateur (le serveur n'en rend aucun : pas d'écart d'hydratation).
  Mouvement réduit : un seul, fixe. La photo d'avant (`public/login/brazzaville.webp`) a été retirée.
- **Croquis au hasard ailleurs** (`components/sketch/CitySketch.tsx`, `SketchCameo`) : une page sur deux
  du parcours (tirage à chaque page, `key` = la vue), un croquis se trace en bas à droite, très léger
  (opacité 0,11), derrière le contenu : `AppShell` a `isolate` et la couche est en `-z-10` (sinon le fond
  de `body` la couvrait). Dans l'histoire, ~60 % des décors (`Backdrop`, sauf « ia » et ses neurones), à
  l'encre de la scène (`currentColor`).
- **Carte du voyage** (`JourneyMapPage.tsx`, refaite) : le trajet de Kya **de Brazzaville à
  Pointe-Noire** (comme le chemin de fer Congo-Océan) : une gare par chapitre sur une route qui serpente
  (gares alternées sur ordinateur, le long du bord gauche sur téléphone, tout placé en absolu à partir
  de la largeur mesurée), un panneau par partie, la tour Nabemba au départ, l'océan et ses vagues à
  l'arrivée. À l'ouverture, la route parcourue se trace et Kya (SVG) **voyage dessus** jusqu'à l'étape
  en cours (CSS `offset-path` + `offset-distance` en px, même courbe d'accélération que le tracé), puis
  la page y descend doucement. Piège corrigé : sur téléphone le tracé ne dépend pas de la largeur, donc
  la longueur mesurée avant l'affichage (0) n'était jamais refaite et Kya restait au départ : la mesure
  dépend aussi de `width`.
- **/login sur téléphone : Kya ne parle pas** (demande de l'utilisateur : la bulle la faisait bouger).
  La bulle n'existe que sur ordinateur (`hidden md:block`) ; sur téléphone, Kya garde ses gestes, se
  promène après chaque réplique et ne bouge pas la bouche (`talking` seulement si `wide`). Le texte
  reste dans une zone `aria-live` invisible pour les lecteurs d'écran.
- **Réglages** (`SettingsPage.tsx`, refaite) : Kya en haut avec son look (elle applaudit quand on
  enregistre le prénom, dort quand on coupe le son…), lien vers l'atelier, puis des sections nommées
  (`Section`) avec une barre pour y sauter, qui suit la section affichée (IntersectionObserver ; pendant un
  saut demandé, elle garde le choix, sinon la dernière section, trop basse, n'était jamais active). Thème
  choisi sur trois mini-aperçus de l'appli (`ThemePreview`, couleurs des jetons recopiées), sons avec un
  interrupteur (`role="switch"`). `AccountCard` et `InstallCard` y gardent leur code : un enveloppe
  leur retire leur titre et leur largeur maximale. Les appels classe/enseignant n'ont pas changé.
- **Glossaire** (`GlossaryPage.tsx`, refait) : mot du jour (change chaque jour), recherche **sans
  accents** (`fold`, le terme trouvé est surligné), filtre par tag aux couleurs des parties
  (`général`→Algo, `python`, `python avancé`→Avancé, `IA`), index des lettres, mots rangés par lettre,
  exemple qui s'ouvre sur place avec onglets Pseudocode / Python, Kya qui réfléchit quand rien ne correspond.
- **Statistiques** (`StatsPage.tsx`, refaite) : anneau du parcours qui se remplit, chiffres qui
  défilent (`CountUp`, une `MotionValue`), Kya (3D) qui commente selon la progression, barres par
  partie à leurs couleurs, **mosaïque** (une case par exercice, rangées par chapitre), « Ta façon de
  travailler » (premier coup, essais ratés, solutions) et badges. L'ancienne courbe « dans le temps »
  était **inventée** (l'app ne garde aucune date par exercice) : ne la remets pas sans vraies données.
  Recharts n'y est plus utilisé.
- **« Est-ce que tu progresses par toi-même ? » (2026-12-13)** : demandé par l'utilisateur, le but est de voir si
  l'élève devient autonome (sans indice ni solution). Calculs purs et testés dans `lib/autonomy.ts`, **par chapitre
  dans l'ordre du parcours** (pas dans le temps, faute de dates) : courbe d'autonomie sur 100 (100 du premier coup, −15 par essai raté,
  40 au moins, 0 avec aide) avec sa droite de tendance (`slope`). Verdict à partir de 3 chapitres : pente > 3 →
  « progresse », < −3 ou derniers chapitres < 50 → « plus d'efforts », sinon « régulier ». Graphiques en SVG maison
  (`components/stats/AutonomyCharts.tsx`, Framer Motion, pas de bibliothèque). **Mishka** vient donner son avis
  (`mishkaReview`, événement `mishka-review` de `lib/mishkaSay.ts`) : 3 ou 4 bulles, **au moins 25 s**
  (`reviewTimings`), bouton ✕ pour la renvoyer, elle part si on quitte la page, et la visite « travail » au hasard
  n'a pas lieu sur cette page. Elle respecte l'interrupteur « Mishka passe me voir ».
- **`completedAt`** (date de première réussite de chaque exercice, en ms) est enregistrée depuis le 2026-12-13 et
  synchronisée (`PROGRESS_KEYS`, la fusion garde la plus ancienne). Les exercices réussis avant n'en ont pas : une
  future vue « par semaine » ne doit pas les inventer.
- **Mises à jour de l'app** (`lib/pwa.ts`, `UpdatePrompt.tsx`, `app/sw.js`) : la version d'un build est
  sa date, `CAMI_BUILD_TIME` (`next.config.ts`, inlinée dans les pages **et** le service worker). Un
  nouveau worker s'installe en arrière-plan puis **attend** (plus de `skipWaiting` automatique, sauf à la
  toute première installation). L'app vérifie au lancement, au retour dans l'app (après 10 min) et toutes
  les 30 min. Worker en attente de la **même** version que la page (page déjà rechargée depuis le
  réseau) → il prend la main sans rien demander ; sinon Kya propose « 🔄 Mettre à jour » (message
  `SKIP_WAITING`, puis rechargement au `controllerchange`) ou « Plus tard » (la nouvelle version démarre
  seule à la prochaine ouverture complète). Réglages → Application : version affichée et « Rechercher une
  mise à jour ». Production seulement (pas de worker en `next dev`). Pour tester : deux builds avec des
  `CAMI_BUILD_TIME` différents servis tour à tour sur le même port, avec un profil Chromium persistant.

## Profil pas à pas, page « Au revoir », chargement différé (2026-12-13)

- **Première connexion** (`ProfileOnboarding.tsx`, monté par `AppShell`) : tant que `profileDone` est faux pour un compte
  connecté **et relu** (`syncStatus === "synced"`) : prénom + nom (pré-remplis depuis le compte) + accord, pays (liste
  `datalist`), code de classe (élèves seulement, `POST /api/classes {action:"join"}`, « Je n'ai pas de code »), puis
  **Mishka présente Kya** et son atelier. Préférences synchronisées `lastName`, `country`, `profileDone`
  (`saveProfile`). Les comptes existants le voient **une fois** aussi. `useAuthStore.role` est rempli au pull.
  `WelcomeKya` n'apparaît plus quand un compte est connecté ou en cours de vérification.
- **Déconnexion** (`lib/signOut.ts`) : prénom gardé dans `sessionStorage` (`cami_bye_name`), `markNameAsked()` après
  `resetProgress()` (plus de fenêtre « Comment tu t'appelles ? »), redirection vers **`/au-revoir`**
  (`app/au-revoir/page.tsx`, hors d'`AppShell`) : « Au revoir… n'oublie pas de réviser », le labo de `KyaDesk` (Kya et
  Mishka au travail), une astuce de révision, « Me reconnecter » / « Continuer sans compte ».
- **Plus de fenêtre en début de chapitre** : l'histoire reste dans la page, `storySeen` est seulement noté.
- **Accueil** : « Commencer » tant que rien n'est commencé (aucun exercice réussi ni brouillon), « Reprendre » ensuite ;
  l'énoncé devient une carte « Ta mission » (3 lignes, `.task-brief`, code en pastilles, `<pre>` retirés).
- **Curseur main** partout où l'on clique (`globals.css` : Tailwind v4 laisse les boutons en flèche).
- **Débordement sur téléphone** des espaces staff : une grille sans `grid-cols-1` s'élargit au contenu (`truncate` =
  largeur min du texte entier). Toutes les grilles de ces pages ont maintenant `grid-cols-1` à la base.
- **Squelettes de chargement** (`PageSkeleton.tsx`, classe `.page-bone`) : **seulement pendant un vrai chargement** :
  premier affichage de l'appli (avant l'hydratation, à la place de l'ancienne Kya seule, donc plus long sur une
  connexion lente) et vérification du compte à l'ouverture d'un chapitre. **Jamais à chaque changement de page**
  (essayé puis retiré à la demande de l'utilisateur : ça cassait la navigation instantanée). Le chargement différé
  (`lazy`) a aussi été retiré.
- **Déconnexion** : `signOutSafely` pose tout de suite un voile plein écran (`#cami-leaving`), puis
  `signOut({ redirect: false })` et `location.replace("/au-revoir")` : avant, l'accueil vidé s'affichait un instant.
- **Accueil sur téléphone** : la carte « Bonjour » est bord à bord et remplit l'écran sous la barre du haut (Kya en
  grand, flèche « Commencer/Reprendre » qui descend à `#reprendre`).

## Accueil de l'élève qui revient (2026-12-13)

- `HomePage` garde la présentation (KyaStage, parties, fonctionnalités) **seulement pour un nouveau venu**. Dès que
  `isReturning` (`lib/resume.ts` : connecté·e, ou au moins un exercice réussi, ou une `lastPlace`), c'est
  `HomeDashboard.tsx` : ciel qui suit l'heure réelle (`Sky` : matin/après-midi/soir/nuit, astre sur un arc, étoiles,
  nuages), salutation + Kya qui tape où l'élève s'est arrêté·e, carte « Reprendre » (exercice, brouillon coloré ou
  énoncé), 4 chiffres (`CountUp`), « Ta semaine » (`completedAt`, 7 jours), prochaine tenue de Kya, parcours en perles.
- **`lastPlace`** (`AppState`, `PROGRESS_KEYS`, schéma validé, la plus récente gagne à la fusion) : posée par
  `syncRoute` à l'ouverture d'un chapitre et par `saveCode` quand on touche un exercice (`withLastPlace`).
  `resumePoint` : exercice où l'on était s'il n'est pas réussi, sinon le premier non réussi du chapitre, sinon le
  chapitre suivant (`moved`). Tests : `tests/unit/resume.test.ts`.

## Flèche retour et barres de défilement (2026-12-13)

- **`BackButton`** (monté par `AppShell` en haut de `main`, sauf à l'accueil et dans les histoires plein écran) :
  revient à la page d'avant **dans l'app** (`history.back()`), ou à l'accueil si on est arrivé directement sur la page
  (la pile des pages traversées est tenue dans le composant : jamais de retour vers un autre site).
- **Barres de défilement masquées partout** (`globals.css` : `scrollbar-width: none` + `::-webkit-scrollbar`), le
  défilement marche toujours. Exception voulue : l'éditeur de code garde ses barres fines (`[scrollbar-width:thin]` sur
  ses propres éléments), une longue ligne doit rester visiblement défilable.
- Statistiques : le graphique empilé « Comment tu réussis, chapitre après chapitre » a été **retiré** (demande de
  l'utilisateur) ; reste la courbe d'autonomie et le verdict.

## Nouvelles versions : Mishka les annonce, carte « Quoi de neuf » (2026-12-13)

- **Depuis le 2026-12-14 (décision de l'utilisateur)** : la carte « Quoi de neuf » n'annonce **que les versions
  `major: true`**. Les autres restent dans Réglages → « Voir les nouveautés ». L'annonce de mise à jour de Mishka
  (`UpdatePrompt`) apparaît toujours. Ne mets `major` que sur un vrai grand changement pour l'élève.
- **`lib/changelog.ts` (`RELEASES`)** : les notes de version, la plus récente EN HAUT, numéro `x.y.z`.
  **À chaque mise en production qui change quelque chose pour l'élève, ajoute une entrée** (titre + 2 ou 3 points
  écrits pour l'élève). `tests/unit/changelog.test.ts` vérifie l'ordre et le format. `APP_RELEASE` = la première.
- **Annonce** (`UpdatePrompt.tsx`) : quand un nouveau service worker attend, c'est **Mishka** (3D, `MishkaFigure`,
  image fixe en mouvement réduit ou sans WebGL) qui vient dire « Psst ! J’ai amélioré KyaCode », avec le numéro et le
  titre de la nouvelle version lus sur **`/api/version`** (servi par le nouveau déploiement, jamais mis en cache ;
  hors-ligne : la date du build), et « Mettre à jour » / « Plus tard ». Mécanique de mise à jour inchangée (`lib/pwa.ts`).
  En dev (pas de worker) : `__camiPreviewUpdate()` dans la console fait venir l'annonce.
- **Carte « Quoi de neuf »** (`WhatsNew.tsx`) : au lancement, si la version n'a pas encore été vue sur l'appareil
  (clé locale `cami_seen_release`), Mishka présente la version (numéro, titre, date) et ses nouveautés, et celles
  manquées depuis (3 au plus, `releasesToShow`). Tout nouveau visiteur : rien (version notée en silence) ; appareil
  déjà utilisé sans trace : la dernière version. Rouvrable dans Réglages → Application (« 🗞️ Voir les nouveautés »,
  qui affiche aussi « Version x.y.z »). Pas sur les pages plein écran. Pendant la carte, la Mishka des visites est
  retirée (`useWhatsNewOpen`) : une seule Mishka à l'écran.

## Espaces admin, enseignant et élève redessinés (2026-12-13)

- **Kit commun** : `components/staff/kit.tsx` (client) : `StaffShell` (alias `Shell`), barre du haut collante avec
  navigation selon la zone (`/admin` → Suivi · Classes · Paramètres ; `/enseignant` → Mes classes · Paramètres ;
  `/eleve`), interrupteur ☀️/🌙 et lien « Parcours » ; puis `PageHeader` (Kya en SVG), `StatCard`/`CountUp`, `Panel`,
  `Tabs`/`TabPanel`, `TableCard`/`Row`, `CodeChip` (copie + toast), `Field`/`fieldCls`, `Button`, `Loading`
  (squelettes `.cami-skeleton`), `EmptyState`, `Message`. Icônes en traits dans `components/staff/icons.tsx` (pas
  d'emoji d'interface). `app/admin/ui.tsx` ne fait plus que ré-exporter le kit + `formatDate`/`formatAvg` : les pages
  serveur (`/admin`, `/admin/eleve/[id]`) appellent ces fonctions, elles ne doivent donc pas venir d'un module client.
- **Thème** : `StaffShell` appelle `useStandaloneApp()` (pages hors d'`AppShell`). `persistTheme()` change le thème
  local **et** l'envoie au compte (`PUT /api/me { preferences: { theme } }`), sinon la synchro du parcours remettrait
  l'ancien. `MotionConfig reducedMotion="user"` couvre tout l'espace.
- **Piège** : une pastille animée `absolute -z-10` dans un bouton passe **derrière** le fond du conteneur (onglets,
  navigation) : le bouton doit avoir `isolate`. Et `ProgressBar` anime `scaleX` sur une largeur fixe : animer
  `width` de 0 à un `%` affichait des barres pleines pour les lignes hors de l'écran.
- **SweetAlert** (`lib/swal.ts`) : une seule feuille de style injectée dans `<head>` (`#cami-swal-theme`), jetons CSS
  (suit clair/sombre), `buttonsStyling: false`, animations d'entrée maison (coupées en mouvement réduit). Aides :
  `toast()`, `confirmAction({ danger })` (bouton rouge, focus sur Annuler), `alertError()`. Plus aucun
  `SweetAlert.fire` direct dans l'app : passe par `swal()`.
- **Paramètres** (`/admin/parametres`, `/enseignant/parametres`, `components/staff/StaffSettings.tsx`) : nom affiché
  (`preferences.name` via `PUT /api/me`), thème, et réglages d'une classe (nom, expiration du code, élèves max,
  **nouveau code**) via `PATCH /api/classes/[id]`, désormais ouvert à l'enseignant·e **propriétaire** (rôle relu en
  base) et plus seulement à l'admin. `?classe=<id>` présélectionne une classe.
- **Corrigés au passage** : la page classe de l'enseignant·e plantait (elle lisait `data.name`/`data.members` alors
  que `/stats` renvoie `{ class, stats, students, devoirs }`) ; la création de devoir envoyait `action`, refusé par le
  schéma (400) ; l'export était enregistré en `.json` (c'est du CSV) ; `/stats` calculait le total d'exercices au
  hasard (il utilise `totalExerciseCount()`) ; l'enseignant·e ne pouvait retirer personne (`removeMember` était
  réservé à l'admin : il accepte maintenant le ou la propriétaire, pour des élèves seulement) ; l'élève ne savait pas
  quels devoirs il avait rendus (`GET /api/devoirs` ajoute `submitted` pour un élève). Le formulaire « ajouter un
  membre » vide de la page enseignant a été retiré (l'ajout reste un geste d'admin).
- Vérifié dans Chromium (Playwright, **API simulée** avec `page.route`, rien dans MongoDB) : ordinateur et 390 px,
  clair et sombre, onglets, rendus d'un devoir, alertes de confirmation et de saisie, zéro erreur console. **Pas**
  vérifiés avec des données : `/admin` et `/admin/eleve/[id]` (rendu serveur qui lit MongoDB), et les nouvelles
  écritures serveur (PATCH classe, retrait par l'enseignant·e, `submitted`) n'ont pas tourné contre une base.

## Mishka, la créatrice de Kya (2026-12-11/12)

Personnage humain en 3D (jeune développeuse de Brazzaville, lunettes rondes, créoles) qui a créé Kya et
passe voir comment elle grandit. Design : `docs/superpowers/specs/2026-12-11-mishka-design.md` ; plan :
`docs/superpowers/plans/2026-12-11-mishka.md`.
- **Fichiers** (`public/mishka/`) : `sweat.glb`, `pull.glb` (maillage 40 000 triangles + squelette Mixamo +
  texture JPEG 1024 px, ~2,5 Mo chacun), `anims.glb` (clips `idle`, `wave`, `clap`, `talk`, `walk` — sur place,
  `cheer`, `look`), `mishka.webp` (image fixe). Fabriqués par `node scripts/mishka-assets.mjs <dossier personnage>
  <dossier animations> [dossier vues]` à partir des FBX Mixamo (personnage « With Skin » + `mishka-<tenue>.jpg`,
  animations « Without Skin »). Meshy donne ~1,6 million de triangles : Mixamo refuse, il faut d'abord alléger
  (meshoptimizer, déjà dans `node_modules`) et lui envoyer un `.zip` OBJ. Le « pull » est en fait un sweat noir.
- `lib/mishkaAssets.ts` (`MISHKA_FILES`, `MISHKA_TOOL = "Meshy"`, `MISHKA_READY`), garde-robe `lib/mishka.ts`,
  préférences synchronisées `mishkaOn` / `mishkaLook`, répliques `lib/mishkaLines.ts`, règles d'apparition
  `lib/mishkaVisits.ts` (testées).
- **`components/mishka/Mishka3D.tsx`** (lazy, sa propre `Canvas`, `useGLTF(url, false)` : pas de Draco) : un
  `AnimationMixer` à elle, fondu de 0,35 s entre humeurs. `typing` = clip `idle` + bras ré-orientés à chaque
  image (`aim` : on fait pivoter un os pour que le segment os → enfant pointe dans une direction monde ; pas
  besoin de connaître les axes locaux Mixamo). Elle travaille debout à un **pupitre haut** (plateau + pied
  dont la hauteur suit ses pieds), l'ordinateur posé dessus, écran vers elle, les poignets au bord avant
  du portable, **au-dessus du plateau**, doigts tendus vers les touches (os `…Middle1`) : rien ne doit passer
  sous le pupitre (demande de l'utilisateur). Tête vers Kya
  (`lookAt`) ou la souris, ±35°. Accessoires (`MishkaAccessory3D`) recopiés sur la position/rotation de l'os
  `Head`/`Neck` sans son échelle. **La caméra est cadrée à la 3e image** (le cadre de la pose de liaison est
  faux) et elle reste invisible avant. Les mutations three.js passent par des fonctions hors du composant
  (`place`, `gild`, `frameCamera`) : la règle `react-hooks/immutability` refuse de modifier une valeur de hook.
- **`MishkaCameo.tsx`** (monté par `AppShell` si `MISHKA_READY`) : en bas à droite, 260 px de haut (160 sur téléphone), au plus une visite toutes les 30 s, entre et sort en marchant ;
  `work` (ordinateur), `congrats`, `chapterDone` (après la fermeture de la fenêtre de fin de chapitre),
  `withKya` sur l'accueil quand `KyaStage` pose `data-kya-phase="perch"` (bulles alternées, celle de Kya
  au-dessus de la scène). Jamais pendant la frappe (`[data-code-editor]`, posé par `CodeEditor`), avec une
  fenêtre ouverte, sur `/kya`. Clic → salut. Mouvement réduit ou pas de WebGL → image fixe.
- **Atelier** : interrupteur « 🤖 Kya / 👩🏾‍💻 Mishka » (onglets Tenues / Accessoires, choix gardé aussitôt).
  `HumanKya3D` (« Kya en vrai ») a été supprimée.
- Service worker : `/mishka/` en cache d'abord (mis en cache à la première visite).
- **Voyage entre chapitres** : Mishka n'y apparaît **pas** (retirée à la demande de l'utilisateur, ne la
  remets pas). Ses fichiers sont **préchargés** 4 s après le chargement de l'appli (`preloadMishka`, depuis
  `AppShell`, sauf mouvement réduit ou sans WebGL), pour que ses visites démarrent sans à-coup.
- **Bac à sable** (`KyaDesk`, `MishkaAtWork`) : Mishka debout à son ordinateur à côté du bureau de Kya,
  comme si elle la concevait, avec une petite phrase toutes les 10 s ; pas d'apparition « travail » sur cette page.
- **Collages limités** (`lib/pasteQuota.ts`, testé) : 5 collages de code par 24 h glissantes dans les
  exercices. `pasteTimes` est dans `AppState` et **suit le compte** (`PROGRESS_KEYS`, schéma : 50 nombres au
  plus ; la fusion à la connexion réunit les deux listes) : deux élèves sur un même appareil ont chacun leur
  compteur (la déconnexion vide l'appareil, la reconnexion ramène les collages du compte). Le 6e est refusé
  (`onPasteCode` renvoie `false` → `preventDefault`). À chaque collage, `ExerciseCard` appelle `mishkaSay()`
  (`lib/mishkaSay.ts`, évènement DOM `mishka-say`) : Mishka arrive aussitôt (même pendant la frappe, même si
  « Mishka passe me voir » est coupé) et rappelle que c'est noté dans le parcours et combien il en reste.
- Non fait : test e2e des apparitions, vérification hors-ligne en production, essai à 390 px.

## Chapitres « complexité » et « algorithmes classiques » (2026-12-12)

Écrits à la main (pas portés). Pour l'utilisateur, c'est **la notion la plus importante du parcours** : le
cours doit rester riche (explications, formules, cas réels), ne le raccourcis pas.
- **`a-complexite`** clôt la partie 1, en **pseudocode**, juste après `a-projet` et avant Python. Bandeau
  `important` (« le chapitre le plus important… », affiché aussi dans la fenêtre d'histoire à l'entrée du
  chapitre) + **cours en 11 sections** (`lesson`) : pourquoi, compter des étapes, règles du grand O, O(1)
  (Gauss), O(n), O(n²) (poignées de main), O(log n) (devine le nombre), O(n log n) et O(2ⁿ), tableau des temps,
  méthode de lecture, pire cas et mémoire. 5 exercices sans listes (le pseudocode du cours n'en a pas).
- **`p-complexite`** suit `p-dictionnaires` dans la partie 2 (Python) : coût des opérations Python, le
  dictionnaire en O(1), la technique du « déjà vu » (O(n²) → O(n)), recherche en O(log n), bons réflexes.
  6 exercices (répertoire Mobile Money, recette, doublons, deux articles pour un budget, devine le nombre,
  lire la complexité). Les tests de `pcx-3`/`pcx-4` utilisent 3 000 éléments : une solution en O(n²) dépasse
  la limite de 200 000 étapes du moteur et reçoit un message « ton algorithme est en O(n²) ».
- **`pa-algos`** reste dans la partie 3 (après `pa-recursivite`) : recherche linéaire et binaire, tri par
  sélection, à bulles, fusion.
- Champs de chapitre ajoutés : `important?` et `lesson?: {title, html}[]` (`types.ts`, rendus par
  `ChapterPage`, styles `.lesson*` dans `globals.css` : `.formula`, `.real`, `.trap`, tableaux). Le moteur ne lit
  **pas** un dictionnaire Python écrit sur plusieurs lignes : garde-les sur une ligne dans les exercices.
- Les correcteurs refusent les raccourcis (`sorted`, `.sort`, `.index`, `sum`, boucles là où il n'en faut pas).
  `tests/unit/complexite.test.ts` : chaque énoncé échoue, chaque solution et dernier indice réussit, et une
  solution O(n²) est refusée.

## Le voyage du grand O (2026-12-13)

Demandé par l'utilisateur : la complexité expliquée **comme un tuto, en histoire** (comme `/kya`), avec exemples
concrets, formules, courbes animées et code à écrire. Design : `docs/superpowers/specs/2026-12-13-voyage-grand-o-design.md`.
- **Deux voyages plein écran** : `/complexite` (pseudocode, 8 scènes : marché de Poto-Poto, compter les étapes, règles
  du grand O + quiz, Gauss O(1), bus de Mpila O(n), poignées de main O(n²), devine le nombre O(log n), grand tableau)
  et `/complexite-python` (5 scènes : `in` liste/dictionnaire, « déjà vu », deux articles pour un budget, recherche
  binaire, réflexes). Vues `complexite` / `complexite-python` dans `routes.ts` ; `STORY_VIEWS` = pages plein écran,
  sans Mishka. Accès : bouton « 🚀 Vivre le voyage du grand O » en haut des chapitres `a-complexite` / `p-complexite`
  (`GRAND_O_VOYAGES`) ; ✕/Échap ramènent au chapitre. **La première ouverture du chapitre lance le voyage tout seul**, avant le cours écrit (`lib/grandO/seen.ts`, clé locale `cami_grand_o_seen`, marquée aussi quand on ouvre le voyage par son adresse). Le cours écrit reste dans le chapitre. Ces pages ne passent
  pas par le mur de connexion (comme `/kya`).
- **Lecteur d'histoire réutilisable** : `StoryPlayer({ scenes, sleeping, exitTo, onOpen })` dans `KyaStoryPage.tsx`
  (`/kya` = `sleeping` + `markKyaStorySeen`). `WithChallenges` est exporté ; sans défi, pas d'onglets.
- **`lib/complexityLab.ts`** : `compterEtapes` compte les **tics du moteur** par dichotomie sur `maxSteps` (sans
  trace : la trace recopie toutes les variables à chaque pas et **saturait la mémoire** avec de grandes listes) ;
  `devinerComplexite` (moindres carrés sur O(1)…O(2ⁿ)), `dureeLisible` (1 µs l'étape). `executer` (avec trace) ne
  sert qu'au petit `StepCounter` animé.
- **Défis** : `lib/grandO/pseudo.ts` (6) et `lib/grandO/python.ts` (4). Chaque juge vérifie les réponses **puis mesure
  la complexité du code de l'élève** (`mesurerAppel` : étapes de « préparation + appel » moins la préparation) et
  la montre sous l'éditeur (`MeasuredCurve`). Plusieurs départs donnent la bonne réponse mais sont refusés pour leur
  complexité (boucle au lieu de la formule, O(n²) au lieu du « déjà vu »…). Trop d'étapes = refusé aussi.
  `tests/unit/grandO.test.ts` : départ refusé, solution acceptée, classe mesurée attendue. Refais-le si tu touches un défi.
- Animations : `components/grandO/charts.tsx` (courbes, curseur n avec temps réels, mesures) et `demos.tsx` (code pas à
  pas avec compteur, course, grille des poignées de main, recherche par moitiés, paires de Gauss). Mouvement réduit :
  tout s'affiche d'un coup. e2e : `tests/e2e/grandO.spec.ts`.
- Pseudocode du moteur : affectation `=`, sortie `AFFICHER(x)` (avec parenthèses), `//` division entière.

## Exercices : indices et éditeur (2026-12-12)

- **Indices** (`ExerciseCard`) : visibles **20 s** (`HINT_MS`, barre qui se vide), puis repliés pour libérer
  la place ; « 👀 Revoir les indices » les rouvre 20 s. Un indice sur plusieurs lignes s'affiche en code coloré.
- **Éditeur** (`CodeEditor` + fonctions pures `lib/editorKeys.ts`, testées) : Entrée garde l'indentation et
  l'augmente après `:` ou un bloc pseudocode (`SI … ALORS`, `POUR`, `TANT QUE`, `FONCTION`, `SINON`), la
  diminue après `return`/`break` ; Tab / Maj+Tab sur plusieurs lignes ; Retour arrière enlève un niveau
  d'indentation ou une paire vide ; `( [ { " '` se ferment seuls (et taper le fermant le saute) ; Ctrl+/
  commente. Ligne du curseur surlignée, « Ligne · Col » à droite de la barre de symboles (ordinateur). Toutes
  les modifications passent par `execCommand("insertText")` sur la seule partie changée : Ctrl+Z marche.

## Branches (2026-12-12)

`main` = production, `dev` = préproduction : une nouveauté part d'une branche `feat/…`, arrive dans `dev` par
PR, y est testée (en local pour l'instant), puis `dev` → `main` par PR. Le serveur de dev (Cloud Run) et sa base
`cami_dev` sont **à faire plus tard** : voir « Branches et préproduction » dans `DEPLOY.md`.

## La classe en direct (2026-12-14)

Première des quatre parties du programme classes (suivent : code d'un élève en direct + commentaire, devoirs riches,
défi de la semaine). Design : `docs/superpowers/specs/2026-12-14-classe-en-direct-design.md`.
- **Onglet « En direct »**, premier et ouvert par défaut, dans `/enseignant/classes/[id]` (`components/staff/LiveBoard.tsx`) :
  une carte par élève, rafraîchie toutes les 10 s (page visible). Bloqué·e (orange, en haut) = actif, exercice pas
  réussi, et plus de 10 min dessus **ou** plus de 5 essais ratés ; actif = signe de vie de moins de 2 min. Règles pures et
  testées dans `lib/classLive.ts` (`tests/unit/classLive.test.ts`).
- **Signe de vie** : `LiveBeat` (monté par `AppShell`) → `POST /api/presence` toutes les 30 s si connecté, page visible et
  action dans les 2 dernières minutes (exercice = `lastPlace`, essais = `failedAttempts`). L'extension VS Code : son signe
  de vie existant (`POST /api/app/presence`, au plus une fois par minute) envoie aussi `fails`. Les deux écrivent
  `users.live` via `recordBeat` (`lib/cloud/live.ts`), **seulement si l'élève a une classe** ; `since` est gardé tant
  que l'exercice ne change pas.
- `GET /api/classes/[id]/live` : propriétaire ou admin (rôle relu en base).
- Vérifié : Playwright avec l'API **simulée** (ordre des cartes, états, VS Code, ordinateur et 390 px, zéro erreur).
  **Pas** exécuté contre une base : les écritures `users.live` n'ont pas tourné sur MongoDB.
- **Partie 2 (même jour) : le code en direct et les commentaires du prof.** Un clic sur une carte ouvre
  `StudentLivePanel` : code de l'exercice en cours (`progress.code`, déjà poussé 1 à 3 s après la frappe par le site
  comme par VS Code), relu toutes les 3 s, énoncé, essais ratés. Clic sur une ligne → commentaire (300 caractères,
  `lib/liveNotes.ts`, testé) dans la collection `live_notes` (`GET/POST /api/classes/[id]/live/[studentId]`, propriétaire
  ou admin via `classForTeacher`, élève membre de la classe). L'élève les reçoit **dans la réponse à son signe de vie**
  (`notesFor`, non lus de moins de 24 h, 5 au plus) : sur le site, `TeacherNoteBubble` (Kya, en bas à droite ; « Voir la
  ligne » ouvre le chapitre et surligne la ligne via `lib/editor/teacherLine.ts` + prop `markLine` de `CodeEditor` ;
  « Compris ! » → `POST /api/notes/[id]/lu`, session ou jeton, et le prof voit « lu »). Dans VS Code (0.4.0) : carte
  dans le panneau de Kya (ou notification si le panneau est fermé), ligne surlignée en orange avec le commentaire au
  survol. Le signe de vie VS Code part au plus une fois par minute quand VS Code a le focus : un commentaire y arrive
  en une minute au plus. Les toasts SweetAlert n'ont plus le flou d'arrière-plan des fenêtres (`cami-swal-toast-container`).
  Vérifié dans Chromium avec l'API simulée (prof : ouvrir, commenter ; élève : bulle, ligne surlignée, « lu ») ;
  **pas** contre une base, et le panneau VS Code n'a pas été testé à l'œil.

## Répondre aux commentaires du prof (2026-12-23, 1.29.0)

L'élève répond à un commentaire (`live_notes.reply`, une seule réponse par commentaire ; pour continuer, le ou la prof écrit un nouveau mot).
- `POST /api/notes/[id]/reponse` (session ou jeton) : seulement l'élève à qui le mot est adressé ; vaut « lu » ; prévient le ou la prof (sorte `reponses`).
- Élève : `NoteReply` / `NoteReplyForm` (`components/class/NoteReply.tsx`) dans la bulle du Professeur, les devoirs et la page d'un exercice de prof. Un
  mot ouvert depuis la cloche passe par `openNote` : la bulle le montre dans le chapitre, même ancien ou sur tout l'exercice (ligne 0).
- Prof : réponse sous le mot dans `StudentLivePanel` et dans la cloche (`Dashboard.replies`) ; `?eleve=&exercice=` sur la page d'une classe ouvre le code.
- VS Code 0.11.0 : répondre depuis le panneau de Kya ou la notification, réponse dans le fil côté prof. À publier **après** le serveur 1.29.0.

## Tableau de bord enseignant (2026-12-14)

L'accueil `/enseignant` (demande de l'utilisateur : « il n'y a presque rien à part créer une classe ») est un tableau
de bord vivant et cliquable. Design : `docs/superpowers/specs/2026-12-14-tableau-enseignant-design.md`.
- Une route, `GET /api/enseignant/tableau` (rôle relu en base, classes dont on est propriétaire) : élèves avec leur
  carte en direct (`liveCard`), réussites des 14 derniers jours (`completedAt`), commentaires lus, exercices où ça
  bloque par classe et pour « all » (`hardestExercises` de `adminStats`), devoirs avec « réussi / total ».
- Filtre par classe, jours en heure locale et fil d'activité dans le navigateur : `lib/teacherDashboard.ts` (testé).
- Graphiques SVG maison (`components/staff/dashboard/charts.tsx` : `DailyBars`, `Donut`, `HBars`), pas de bibliothèque
  (Recharts reste dans `package.json` mais n'est plus importé nulle part). Tout est cliquable : part de l'anneau →
  liste des élèves ; jour → activité de ce jour ; classe → filtre ; élève ou exercice bloquant → `StudentLivePanel`
  (prop `exerciseId`) ; devoir → `/enseignant/classes/[id]?onglet=devoirs`. « Nouvelle classe » dans une fenêtre.
- Vérifié dans Chromium avec l'API simulée (ordinateur et 390 px, sans débordement, zéro erreur console). Pas contre
  une base.

## Devoirs riches (2026-12-14)

Troisième partie du programme classes. Un devoir contient **1 à 20 exercices** du cours (`devoirs.exerciseIds` ;
`exerciseId` = le premier, gardé pour les anciens devoirs à un seul exercice). **Pas de note, pas de bouton « Rendre »**
(décision de l'utilisateur : « fait ou pas, réussi ou non ») : tout est calculé depuis la progression par
`lib/devoirs.ts` (testé) : `devoirRow` → ✓ réussi / ✗ essayé (code différent de l'énoncé) / — pas fait, et « en
retard » = réussi (`completedAt`) après la fin du jour de la date limite. L'ancienne route `devoirs/[id]/soumis` reste
mais n'est plus appelée.
- Prof : `components/staff/DevoirsTab.tsx` (sélecteur d'exercices par chapitre avec recherche et « Tout le chapitre »,
  puis « Suivi » : tableau élèves × exercices via `GET /api/devoirs/[id]/suivi`, propriétaire ou admin ; une case
  cliquable ouvre `StudentLivePanel` sur cet exercice).
- Élève (`/eleve`) : `GET /api/devoirs` renvoie pour un élève l'état de chaque exercice, `passed/total` et `state`
  (`done` / `in_progress` / `todo`) ; chaque exercice pas encore réussi est un lien vers son chapitre.
- Vérifié dans Chromium avec l'API simulée (création à plusieurs exercices, suivi, case → code, vue élève). Pas contre
  une base.

## Créer un compte enseignant depuis l'admin (2026-12-14)

`/admin/enseignants` (onglet « Enseignants » de l'admin, `components/staff/AdminTeachers.tsx`) : l'admin crée directement
un compte email/mot de passe au rôle `teacher` (`POST /api/admin/enseignants`, `checkAdminAccess`). Sans mot de passe
choisi, le serveur en génère un lisible (`generatePassword`, `lib/passwordHash.ts`, ex. `k7mr-q2xe-9hpa`), renvoyé **une
seule fois** et affiché avec un message prêt à copier (adresse de connexion, email, mot de passe). Email déjà inscrit →
409, puis confirmation et `{ email, promote: true }` (le rôle devient `teacher`, le mot de passe ne change pas). La liste
montre classes et élèves ; ✕ remet le rôle `student` (route existante `PATCH /api/admin/users/[id]/role`). Le hachage
(pbkdf2) a été sorti d'`auth.ts` vers `lib/passwordHash.ts` (testé), sans changement. Vérifié dans Chromium avec l'API
simulée (le contrôle admin étant fait au rendu serveur, le composant a été monté sur une page d'essai supprimée ensuite).
Pas contre une base.

## Retours enseignants (2026-12-14, suite)

- **Bug corrigé, annonces** : `api/annonces` lisait `me.id` sur un `ObjectId` nu (qui a lui-même une propriété `.id` :
  ses octets), donc le compte n'était jamais trouvé et tout le monde était « élève » (403). `currentUser()` renvoie
  maintenant `{ id }`, comme les autres routes. Piège à retenir : `tsc` ne voit rien, `ObjectId.id` existe.
- **Aide visible** : `helpOf` (`lib/teacherDashboard.ts`, testé) lit `usedSolution` / `usedPaste` de la progression :
  `solution` | `paste` | `both`. Étiquette `HelpTag` dans le fil d'activité, 💡/📋 dans les cases du suivi des devoirs.
- **Activité** : la carte du tableau de bord ne montre que 8 lignes (hauteur bornée) ; tout le fil est sur
  `/enseignant/activite` (onglet « Activité » : classe, type « Avec aide », recherche d'élève sans accents, par jour,
  « Voir plus » par 40 ; `filterFeed`, testé ; clic → code de l'élève).
- **Examens** : `devoirs.startAt` / `endAt` (instants exacts, saisis en heure locale du prof). En retard = réussi
  après `endAt` (à la minute) ; `early` = déjà réussi avant `startAt` (« avant » dans le suivi). Avant le début, l'élève
  voit l'heure mais pas les liens vers les exercices. Textes : `devoirWhen` (`lib/devoirs.ts`, testé).
- **Arrivée selon le rôle** : `/login` sans `callbackUrl` envoie vers `/accueil` (serveur : rôle relu en base →
  `/enseignant`, `/admin` ou `/`). Sur l'accueil du parcours, un bandeau mène à l'espace enseignant / admin.

## Exercices écrits par les profs (2026-12-14)

Un·e enseignant·e écrit ses exercices (`/enseignant/exercices`, `components/staff/CustomExerciseEditor.tsx`) : titre, énoncé
(texte simple, `code` entre accents graves, rendu par `textToHtml`, échappé), Python ou pseudocode, code de départ,
**solution** (jamais envoyée à l'élève) et 1 à 10 tests `{ call, expected, hidden }` : `call` est du code ajouté après celui de
l'élève (ex. `print(carre(3))`, facultatif), sa sortie doit valoir `expected` (espaces de fin de ligne ignorés). Correcteur pur
et testé : `lib/customExercise.ts` (`gradeCustom`, `cleanCustomExercise` refuse un exercice dont la solution ne passe pas ses
tests, `runCustom`), le vrai moteur du cours, 200 000 étapes au plus.
- Collections `custom_exercises` et `custom_submissions` (`_id` = `<exercice>:<élève>`). Accès commun dans
  `lib/cloud/customs.ts` (`teacherId`, `access` : propriétaire ou admin ; élève seulement si l'exercice est dans un devoir de
  sa classe, et pas avant le début d'un examen → 423). Routes : `api/exercices-profs` (GET/POST), `[id]` (GET sans solution ni
  tests cachés pour l'élève, PUT, DELETE refusé s'il est dans un devoir), `[id]/rendu` (enregistre le code ; avec
  `check: true`, **le serveur corrige** et note la réussite : le navigateur ne peut pas la déclarer).
- Dans un devoir, un exercice de prof s'écrit `custom:<id Mongo>` dans `exerciseIds` (`isCustomId`, `lib/devoirs.ts`) ;
  `devoirRow` prend leur état en 5e argument (`customStates`). Suivi, tableau de bord, liste élève et code en direct
  (`?exercice=custom:…`) les gèrent. Page élève : `/eleve/exercice/[id]`.
- **Donner un exercice (2026-12-16)** : créer un exercice ne le montre à personne, et rien ne le disait (signalé par l'utilisateur).
  `GiveExercise.tsx` s'ouvre dès la création et sur chaque carte : un devoir d'un exercice par classe cochée (`POST /api/devoirs`).
  La carte dit « Donné à … » ou « Pas encore donné » (`givenTo`, `classes` dans `GET /api/exercices-profs`). `access` ouvre aussi
  l'exercice quand il est le défi de la classe (avant : 403). Testé : `customAccess.test.ts` ; pas contre une base.
- **Piège trouvé** : ne jamais mettre un `CodeEditor` dans `Field` (un `<label>`) : un clic dans l'éditeur activait le premier
  bouton de sa barre de symboles (« Indenter », 4 espaces). D'où `CodeField` (un `div`).
- Vérifié : tests unitaires (`customExercise.test.ts`, `devoirs.test.ts`) et Chromium avec l'API **simulée** (prof : test raté
  puis réussi, création ; élève : exécuter, vérifier raté puis réussi, énoncé échappé). **Pas** contre une base.

## Espace classe, discussion, badges décernés, accueil des profs (2026-12-15)

- **Nouveautés de l'élève** : `users.seen` garde la dernière visite de chaque rubrique (`devoirs`, `annonces`, `badges`,
  `chat:<classe>`). `GET /api/eleve/nouveautes` compte ce qui est arrivé depuis (`lib/classNews.ts`, testé) ; `POST`
  `{ keys }` les marque vues (ouvrir l'onglet suffit). `useClassNews` (une requête partagée, toutes les 2 min) alimente
  `ClassHomeCard` (accueil : carte « Ma classe » + pastille rouge), `ClassMenuLink` (menu) et la fenêtre « Du nouveau dans
  ta classe ! » (une fois par visite, `sessionStorage` `cami_class_news_shown`, posée **à l'ouverture**, sinon le double
  effet du mode strict l'empêchait de s'ouvrir).
- **`/eleve` en onglets** (remplacés par des pages le 2026-12-16, voir plus bas) : Devoirs / Examens (un examen = `endAt`) / Exercices du prof / Discussion / Annonces (frise dans
  un cadre qui défile) / Badges (« ✓ Reçu » ou « À gagner »). `?onglet=` ouvre un onglet.
- **Discussion de classe** (`class_messages`, `api/classes/[id]/messages`, `components/class/ClassChat.tsx`) : élèves
  membres, prof propriétaire, admin (`lib/cloud/classAccess.ts`, rôle relu en base). Réponse à un message précis
  (`replyTo`), suppression par l'auteur·rice ou le ou la prof, 20 messages/min, 1000 caractères. En direct (voir plus bas).
- **Menus sur téléphone (2026-12-16)** : `/enseignant/discussions` (menu « Discussions », `?classe=`) montre la discussion de chaque
  classe ; l'onglet de la classe reste. Le menu des espaces staff est une grille (icône au-dessus du nom), et les onglets (`Tabs`)
  passent à la ligne sous 1024 px : une bande qui défile, sans barre visible, cachait « Discussion » et « Paramètres ».
- **Cloche du prof (2026-12-16)** : `TeacherBell.tsx` (barre du haut, pages `/enseignant` seulement) remplace la carte Notifications.
  Nombre = pas encore vues (`key` de `teacherNotifications`, clé locale `cami_teacher_notifs_seen`) ; ouvrir la liste les marque vues.
  Données partagées avec l'accueil par `useTeacherBoard`.
- **Classes créées par l'admin seulement (2026-12-16)** : `POST /api/classes {action:"create"}` refuse tout autre rôle (403). L'admin
  choisit le ou la prof (`teacherId`, à la création ou par `PATCH /api/classes/[id]`, admin seulement) dans `/admin/classes` ; sans
  choix, la classe reste à l'admin (« Pas encore de prof »). Testé : `classCreation.test.ts`, fausse base.
- **Badges** : avant, le prof créait des badges que personne ne recevait. Maintenant `awards: { userId, at }[]`,
  `PATCH /api/classes/[id]/badges { badgeId, studentId, award }` et `DELETE ?badge=` (propriétaire ou admin),
  `BadgeAwards.tsx` (cases à cocher par élève).
- **Prof / admin** : plus de bouton « Parcours » dans leur espace, mais « Se déconnecter » (`signOutSafely({ staffRole })`) ;
  `/au-revoir` affiche alors une page sobre (`cami_bye_role`). Accueil prof : « Bonjour, <prénom> ! » et carte
  Notifications (`teacherNotifications`, testé : élèves bloqué·e·s en tête, devoirs terminés, messages non lus), données
  `finished` / `chat` / `name` ajoutées à `/api/enseignant/tableau`. Accueil admin : salutation + blocages en cours.
- **Éditeur d'exercices des profs** : « Comment ça marche ? » (3 étapes), 4 exemples complets (`CUSTOM_EXAMPLES`, testés :
  solution acceptée, départ refusé), aperçu « Ta solution affiche », bouton « Remplir avec ce qu'affiche ma solution »
  (`expectedFor`) et avertissements (`testWarnings` : code ajouté qui recopie la solution, guillemets, rien d'affiché,
  `print(...)` dans la sortie attendue).
- Vérifié dans Chromium avec l'API **simulée** (élève : onglets, réponse dans la discussion, frise qui défile, badges ;
  prof : notifications, pas de « Parcours », badge décerné, discussion ; accueil : fenêtre une seule fois, pastille ;
  éditeur : exemple, remplissage, avertissements). **Pas** contre une base.

## Défi de la semaine (2026-12-15)

Quatrième partie du programme classes. Le ou la prof (propriétaire, ou admin) lance un défi : **un seul exercice** du cours ou
écrit par un prof (`custom:<id>`), jusqu'à une date de fin (une semaine par défaut, entre 1 h et 31 jours, `challengeWindow`).
Un seul défi à la fois : en lancer un autre arrête celui en cours, gardé dans « Défis précédents » (5 derniers, podium).
- Collection `class_challenges` ; route `api/classes/[id]/defi` (GET : élève membre, prof, admin via `classViewer` ; POST /
  DELETE : prof propriétaire ou admin). Le classement est calculé à la lecture depuis la progression (`completedAt`,
  `passAttempts`, `usedSolution`/`usedPaste`) ou `custom_submissions` (`passedAt`, `attempts`, `pasted`).
- Règles pures et testées (`lib/challenge.ts`, `challengeBoard`) : seules les réussites **pendant** le défi sont classées ;
  d'abord sans aide, puis le moins d'essais ratés, puis la plus rapide. À part : déjà réussi avant (ou sans date), réussi
  après la fin, en train d'essayer, pas commencé.
- UI commune `components/class/ChallengePanel.tsx` : onglet « Défi » de la classe côté prof (sélecteur `ExercisePicker` en
  mode `single`) et « Défi de la semaine » dans `/eleve`. `/api/eleve/nouveautes` renvoie `defi` (le défi en cours pas encore
  réussi), affiché dans `ClassHomeCard` ; il n'entre pas dans la pastille.
- Vérifié dans Chromium avec l'API **simulée** (élève : classement, « (toi) », défis précédents, 390 px sans débordement ;
  prof : sélection d'un seul exercice, lancement, arrêt). **Pas** contre une base.

## Logiciel Windows (Electron, 2026-12-15)

Plan : `docs/superpowers/plans/2026-12-12-applis-bureau-mobile.md` (étapes 1 à 4 faites ; Android et nouveautés poussées restent).
- **Parcours ↔ serveur** : tout appel passe par `apiFetch` (`lib/api.ts`) et toute connexion par `lib/authClient.ts`. Sur le
  web, rien ne change (même adresse, cookie, Auth.js importé à la demande). Dans une appli, `window.kyacodeNatif`
  (`lib/plateforme.ts`, interface `PontNatif`) donne le serveur et le jeton d'appareil (90 j, le même que VS Code) ;
  un 401 oublie le jeton sans toucher à la progression. **N'écris plus `fetch("/api/…")` dans le parcours.**
- **Serveur** : `currentUserId()` (`lib/app/requestUser.ts`) = session du site **ou** jeton, utilisé par `classes`,
  `classes/[id]`, `eleve/nouveautes`, `presence` et `classViewer` (`/api/me` et les notes passaient déjà par
  `userIdFromRequest`). CORS dans `src/proxy.ts` pour les seules origines de `lib/cors.ts` (`app://kyacode`, Capacitor).
  `/api/me` renvoie aussi `id`.
- **Build embarqué** : `npm run build:embarque` (Vite, `vite.embarque.config.mts`, entrée `embarque/`) → `dist-embarque/`
  + `routes.json`. `next/navigation`, `next/link`, `next/dynamic` sont remplacés par `embarque/shims/` ; un lien vers une
  page hors du parcours (espace classe, connexion…) s'ouvre sur le site dans le navigateur. `KYACODE_API` change le serveur.
- **Electron** (`electron/`, son propre `package.json` avec seulement `electron-updater`) : `main.cjs` sert `dist-embarque`
  sous `app://kyacode` (index.html pour toute page du parcours), jeton chiffré par `safeStorage`, `kyacode://auth?code=…`
  (instance unique), rappels locaux (`lib/rappels.ts`, testé, `RappelsNatifs`), zone de notification (fermer = rester en
  arrière-plan, décochable dans le menu de l'icône). Pas de service worker, de bandeau d'installation ni d'annonce de
  mise à jour du site dans une appli. Installeur : `npm run electron:build` (`scripts/electron-build.cjs`) → **`~/KyaCode-installeur/`**, hors du projet : `default-workspace` porte l’étiquette Windows « intégrité faible », héritée par tout `.exe` fabriqué dedans, qui ne peut alors plus écrire dans `%TEMP%` (« Error writing temporary file »). Le script corrige aussi un bug d’electron-builder 26.18 (environnement vidé, sans TEMP, pour l’installeur intermédiaire). Pense à `npm install`
  dans `electron/` d'abord, sinon electron-builder embarque les 355 Mo du site).
- **Electron 43, pas 45** : la 45 plante au démarrage sur la machine de l'utilisateur (`0xc0000005`).
- **Pièges de test** : depuis Claude (Bash, PowerShell, même le panneau Terminal), Electron ne démarre pas : l'isolation
  de l'appli Claude empêche le bac à sable de Chromium et le verrou d'instance (`Lock file can not be created`).
  `--no-sandbox --user-data-dir=<dossier hors AppData>` et `KYACODE_ESSAI=1` vont plus loin, sans fiabilité ; la dernière
  étape de l'installeur NSIS (qui lance l'exe) échoue aussi. **Lancer et construire l'installeur hors de Claude.**
  Le parcours embarqué, lui, se teste dans Chromium (Playwright) avec un faux `window.kyacodeNatif` (`addInitScript`).
- Vérifié : tests unitaires (`api`, `cors`, `rappels`), Playwright sur `dist-embarque` avec pont simulé (jeton envoyé,
  navigation et retour, hors-ligne, connexion ouverte dans le navigateur), CORS et jeton refusé sur le serveur de dev.
  **Pas vérifié** : la fenêtre Electron elle-même, l'aller-retour de connexion, les notifications, l'installeur.

### Espaces et notifications dans le logiciel (0.2.0, 2026-12-17)

Signalé par l'utilisateur : l'espace élève ou prof s'ouvrait dans le navigateur (seul le parcours est embarqué).
- `ouvrir(adresse)` (`main.cjs`) décide où va une adresse : parcours → page embarquée ; `ESPACES` (`/eleve`, `/enseignant`, `/admin`, `/rejoindre`,
  `/accueil`) → **le site, dans la fenêtre**, sous notre barre de titre (`WebContentsView`, session `persist:espace`) ; le reste → vrai navigateur.
  Le jeton est ajouté par `onBeforeSendHeaders` aux seules requêtes vers notre serveur ; la page ne le voit jamais et n'a pas le pont
  (`espace-preload.cjs` n'expose que `kyacodeEspace`). Les pages d'espace gardent donc leurs `fetch` ordinaires.
- **Toute route ou page serveur d'un espace doit utiliser `currentUserId()`, jamais `auth()`** : sinon elle marche sur le site mais pas dans le logiciel.
- « Se déconnecter » de l'espace arrive sur `/au-revoir`, intercepté : c'est le parcours qui enregistre, vide l'appareil et oublie le jeton. Le thème
  suit dans les deux sens. Écrire ou effacer le jeton vide la session de l'espace (PC partagé).
- **Notifications** : Electron n'a pas de Web Push. `sendPush` range aussi la notification dans `app_notifs` (2 jours) pour qui a ouvert le logiciel dans
  le mois (`users.appSeenAt`) et n'a pas coupé cette sorte ; `main.cjs` les demande toutes les minutes (`GET /api/app/notifications?depuis=`), même
  fenêtre fermée. Clic → la bonne page ; plus de 3 d'un coup → une seule. Les rappels de Kya sont gardés dans `reglages.json` (avant : une minuterie,
  perdue à l'arrêt). Menu de l'icône : « Démarrer avec Windows » (`--cache` : icône seule, décoché par défaut).
- Pièges : `event.returnValue` s'écrit mais ne se relit pas ; `node_modules/electron` ne démarre pas (intégrité faible du dossier), tester
  `win-unpacked` avec Playwright `_electron` (`KYACODE_ESSAI=1`, `KYACODE_API` vers un faux serveur devant `next start` ; `next dev` derrière un
  proxy ne s'hydrate pas). Testé ainsi (20 vérifications), pas avec un vrai compte.

## Rappels « reviens coder » (1.24.0, logiciel 0.2.1, 2026-12-17)

Après 1, 2, 3, 7 et 14 jours sans venir (puis plus rien), à partir de l'heure choisie (18 h par défaut), une notification dit à quel exercice l'élève
s'était arrêté·e et ouvre ce chapitre. `lib/rappels.ts` (pur, testé) écrit le texte et décide du moment, pour les deux canaux :
- **Navigateurs et téléphones inscrits** : `lib/cloud/rappels.ts` (au plus un par jour, `users.rappelAt`), lancé par `GET /api/rappels`, que
  `.github/workflows/rappels.yml` appelle chaque heure (il n'y a pas de tâche planifiée sur l'hébergeur ; cet appel sert aussi à `checkDeadlines`).
  GitHub coupe ces tâches après 60 jours sans activité sur le dépôt. Le fuseau vient de l'appareil (`push_subscriptions.tz`).
- **Logiciel PC et Android** : `RappelsNatifs` programme les cinq sur l'appareil, sans internet. `sendPush(…, "coder")` ne remplit donc pas `app_notifs`.
- Réglage : préférence synchronisée `rappelHeure` (null = coupé), `RappelSettings` ; `RappelInvite` propose une fois les notifications sur l'accueil.
  Le serveur doit être en 1.24.0 **avant** d'installer un logiciel 0.2.1 : un serveur plus ancien refuse `rappelHeure` (400) et la synchro échoue.
- La dernière visite compte `lastVisitDay`, `lastPlace` et les signes de vie (VS Code compris). `recordVisit` tourne aussi quand on revient sur une appli
  restée ouverte. Pas vérifié : un vrai envoi par Google / Apple.

## Appli Android (Capacitor 9, 2026-12-15)

- `capacitor.config.ts` (`com.kyacode.app`, `webDir: dist-embarque`), projet `android/` versionné (`local.properties` et
  `build/` ignorés). Pont : `embarque/pontCapacitor.ts` (installé par `embarque/main.tsx` si `Capacitor.isNativePlatform()`) :
  jeton dans `Preferences` (**pas chiffré**, contrairement au PC), connexion par `Browser.open` puis `appUrlOpen`
  (`kyacode://auth`, filtre d'intention dans `AndroidManifest.xml`), rappels par `LocalNotifications` (permission demandée
  au premier rappel), bouton retour, barre d'état aux couleurs du thème. Origine `https://localhost` (CORS déjà ouvert).
- `npm run android:apk` → `~/KyaCode-installeur/KyaCode.apk` (APK release signé (voir plus bas), `scripts/android-apk.cjs`, JDK d'Android
  Studio). Icônes et écran de démarrage : `node scripts/android-icones.mjs` (tête de Kya).
- **Pas vérifié** : l'émulateur ne démarre pas depuis Claude (reste « offline »). À essayer sur un vrai téléphone.

### Barre d'état Android (0.2.0, 2026-12-28)

Le haut de l'appli passait sous l'heure et la batterie. **Pas de `viewport-fit=cover` dans `embarque/index.html`** : sans lui, Capacitor (`SystemBars`) décale la page de la
hauteur exacte des barres de chaque téléphone, encoche et clavier compris, sur toutes les pages. `FondPlugin.java` (`Fond.peindre`) colore ce qu'on voit derrière les barres,
qu'Android 15 rend transparentes. Pas vérifié : ni émulateur (mémoire insuffisante), ni vrai téléphone.

### Connexion des applis et APK signé (corrigés le 2026-12-15)

Quatre causes empêchaient la connexion d'aboutir dans le logiciel PC ; à ne pas réintroduire :
- **`new URL("app://kyacode/…").origin` vaut `"null"` dans Node** : `will-navigate` prenait la page du logiciel pour un
  site étranger et bloquait tout rechargement (donc celui qui suit la connexion). Utiliser `chezNous(u)` (`main.cjs`).
- « Se connecter avec un email » ouvrait `/login` tout court : connecté·e sur le site, jamais dans l'appli. Dans le
  parcours, passer par `ouvrirPageConnexion()` / `ouvrirConnexion()` (`authClient.ts`), jamais `location.assign("/login")`.
- Le code à usage unique était rejoué après le rechargement ; le 401 reçu faisait effacer le jeton neuf par `apiFetch`.
  L'échange se fait maintenant avec `fetch`, une seule fois par code, et un échec est dit à l'élève.
- La seconde copie lancée par le lien pouvait utiliser le code elle-même : `app.exit(0)`, pas `app.quit()`.
- APK : version **release** signée (v1+v2+v3) avec la clé `~/KyaCode-cle-android/` (hors du dépôt, à sauvegarder : sans
  elle, plus de mise à jour possible). Un APK signé avec une autre clé ne s'installe pas par-dessus : désinstaller avant.
- **Essais possibles depuis Claude** hors bac à sable : `win-unpacked/KyaCode.exe --user-data-dir=… --remote-debugging-port=…`
  avec `KYACODE_ESSAI=1` (ne détourne pas `kyacode://`) et `KYACODE_API` vers un faux serveur local ; émulateur Android
  avec un AVD neuf sans Play Store (les AVD existants restent « unauthorized »).
- Vérifié ainsi : lien → échange → rechargement → `/api/me` dans le vrai Electron (faux serveur) ; installation, ouverture et
  réception du lien sur Android 17 (émulateur). Pas vérifié : un vrai compte, un vrai téléphone.

## Le Professeur et les nouvelles tenues de Mishka (2026-12-16)

- **Le Professeur** (c'est son nom, demandé par l'utilisateur) : même squelette Mixamo que Mishka, donc même composant,
  `Mishka3D` / `MishkaFigure` avec la prop `prof`. Fichiers dans `public/mishka/` (déjà mis en cache par le service
  worker) : `prof.glb`, `prof-anims.glb` (clips `point` et `fax`), `prof.webp` ; les autres clips viennent de `anims.glb`.
- Côté élève : `TeacherNoteBubble` (à la place de Kya) : il entre en marchant une fois la 3D chargée (`onReady`), salue, parle ;
  « Voir la ligne » → `point`. Mishka ne vient pas pendant ce temps (`[data-professeur]`). Côté enseignant :
  `components/staff/ProfWelcome.tsx` dans `PageHeader` (prop `figure`) : salut, applaudit (devoir terminé), `look` si un·e élève
  est bloqué·e, sinon travaille au fax (`FaxMachine`, formes three ; il recule de 0,8 m car le clip avance vers la machine).
  Sous 640 px, il se tient en bas à droite de l'écran (portail dans `body`, ne bloque pas les touchers).
- **Tenues** `motifs` et `bleu` (offertes). Mixamo ne trouve qu'un doigt par main sur `motifs` (deux essais) :
  `scripts/mishka-hands.mjs` (`graftHands`, liste `ONE_FINGER`) lui copie les cinq doigts de `bleu`, dont la main a la même
  forme. Donc construire `bleu.glb` avant `motifs`. `Mishka3D` retire toujours des clips les pistes sans os.
- **Conversion** : `scripts/mixamo-prepare.mjs` (Meshy → .zip pour Mixamo), puis `scripts/mishka-assets.mjs` (FBX + .jpg du même
  nom dans un même dossier → .glb ; seuls les personnages et séries d'animations présents sont refaits). Mixamo attachait les
  longues tresses aux bras : `freeHair` (liste `LONG_HAIR`) les rend au buste.
- **Mains tordues (2026-12-16)** : la pose de repos donnée par Mixamo doit ressembler à celle de `sweat`. Le premier `prof`
  (paumes vers l'avant) avait la main décalée de 85°, `motifs` (4 doigts non trouvés) l'avant-bras de 82° : poignets tordus
  dans toutes les animations. `mixamo-prepare.mjs` met les paumes vers le sol (`PAUMES_AVANT`) et garde les mains fines.
  Sur Mixamo, prendre « Standard Skeleton (65) » et vérifier les os des doigts du fichier reçu.
- L'extension VS Code n'embarque ni le Professeur ni ces deux tenues (poids) : le sweat les remplace.
- Vérifié dans Chromium avec l'API simulée (ordinateur, 390 px, sombre, mouvement réduit), pas contre une base.

## Espace élève en pages, photos, messages privés, notifications (2026-12-16, 1.21.0)

- **`/eleve` n'a plus d'onglets** : une page par rubrique dans `src/app/eleve/(classe)/` (`devoirs`, `examens`, `exercices`, `defi`,
  `discussion`, `prof`, `annonces`, `badges`), données lues une fois par `StudentSpaceLayout` (`useStudentSpace`). Menu = `STUDENT_NAV`
  (`staff/kit.tsx`) : barre du bas sur téléphone (Cours, 3 entrées, « Plus » = `<dialog>` natif), rangée sous le logo dès 1024 px.
  Les anciens liens `?onglet=` sont redirigés. Pour ajouter une rubrique : `STUDENT_NAV` + une page.
- **Cloche** : `NotifBell` (commune), `TeacherBell`, `StudentBell` (espace classe, barre du haut du parcours, accueil). Liste de l'élève :
  `studentNotifs` (`lib/classNews.ts`, testé), servie par `/api/eleve/nouveautes`.
- La cloche ne liste que ce qui n'a pas encore été vu sur l'appareil (demande de l'utilisateur). Messages privés du prof : au-delà de
  `SMALL_CLASS` (12) élèves, seulement les conversations, 20 à la fois, et une recherche (`pickThreads`, testé).
- **Petite icône de la barre d'état** (silhouette blanche de Kya) : `public/icons/badge-96.png` (`badge` du service worker) et `ic_stat_kya`
  (Android), dessinées par `scripts/android-icones.mjs`.
- **Photos** : `avatars` (256 px, JPEG fait dans le navigateur, 80 Ko au plus), `PUT/DELETE /api/me/photo`, `GET /api/avatars/[id]`
  (soi, sa classe, admin). Sans photo, le serveur renvoie une image transparente : `Avatar` garde l'initiale dessous. Donne `id` à `Avatar`.
- **Messages privés** prof ↔ élève : même route que la discussion avec `?eleve=<id>` (`class_messages.studentId`). **Toute lecture de la
  discussion de classe doit filtrer `studentId: null`.** Un admin qui n'est pas le ou la prof n'y a pas accès. « En train d'écrire » : `{ typing: true }`,
  effacé après 7 s.
- **« Vu »** (messages privés seulement) : `receipts` (`lib/classNews.ts`, testé) compare mes messages à `peer.seenAt`, la dernière lecture de
  l'autre (`users.seen[room.key]`). **Discussion de classe côté prof** : petite fenêtre (`compact` de `ClassChat`, 760 px de large au plus),
  demandée par l'utilisateur ; les messages privés et l'élève gardent la grande.
- **Commentaire sur tout l'exercice** = `live_notes` ligne 0, renvoyé à part (`general`) : l'extension 0.5.0 planterait sur une ligne 0.
- **« Qui l'a fait ? »** (`ExerciseSuivi`, `/api/exercices-profs/[id]/suivi`) : note de participation dans `lib/participation.ts` (20 réussi, 15 en
  retard, 10 essayé, 0 rien). Les devoirs, eux, restent sans note (décision plus ancienne de l'utilisateur).
- **Notifications sur l'appareil** : Web Push sans bibliothèque (`lib/push/crypto.ts`, testé avec l'exemple du RFC 8291). Clés VAPID créées toutes
  seules dans `server_settings` : **les effacer désinscrit tout le monde**. Envoi : `notify()` / `sendPush` (`lib/cloud/push.ts`). Retards et
  échéances : `checkDeadlines()`, lancé par les signes de vie (pas de tâche planifiée : rien ne part si personne n'utilise le site).
  Choix par sorte dans Réglages / Paramètres (`NotifSettings`). Pas encore dans le logiciel PC ni l'appli Android (il faudrait FCM).
- **VS Code 0.6.0** : photo du compte en haut du panneau, du ou de la prof sur un commentaire, de l'élève dans l'infobulle.
- Vérifié : tests unitaires ; Chromium avec l'API **simulée** (390, 360, 1280 px, clair et sombre, zéro erreur console) ; réception d'une
  notification par le service worker en production locale (CDP `deliverPushMessage`, il faut `channel: "chromium"`). **Pas** vérifié : une
  vraie base, l'envoi par Google/Mozilla/Apple, un vrai téléphone, l'extension 0.6.0 dans VS Code (mise à jour de VS Code en attente).

## Parcours Git (2026-12-16, 1.22.0)

`/git` et `/git/<chapitre>` (`components/git/GitPage.tsx`) : **Partie 5 du parcours de l'élève**, 6 chapitres, 23 missions. **Compte obligatoire**
(demandé par l'utilisateur ; même mur que les chapitres après le premier, levé hors connexion), premier chapitre ouvert dès qu'on a un compte, les
suivants l'un après l'autre. `MISSION_PARTS` / `ALL_PARTS` (`lib/progress.ts`) : utilise `ALL_PARTS` pour montrer les parties (menu, accueil, statistiques,
détail admin). **Git compte dans la progression générale, le certificat et les tenues** (choix de l'utilisateur ; SQL aussi, 144 en tout) : `allChapters()`.
`flatChapters()` = le cours sans Git ni SQL (carte, devoirs, correcteurs, blocages). Dans l'extension VS Code, `treeOf` = le cours, `missionTree` = les parties à missions.
- `lib/git/sim.ts` : faux Git **pur et déterministe** (identifiants compris) : fichiers, préparation, commits, branches, fusion à trois
  avec conflits, reset/revert, et un faux GitHub (`remote`, pull request). `run(état, ligne)` → nouvel état + texte. Git réel simplifié :
  pas de sous-dossiers, `push --force` interdit, messages en français. `lib/git/graph.ts` place les commits dans le dessin (`GitGraph`).
- `lib/git/course.ts` : leçons et missions. Les objectifs regardent **l'état atteint**, pas les mots tapés. Si tu touches une mission,
  `tests/unit/git.test.ts` vérifie que le départ échoue et que `solution` réussit.
- **Seule donnée gardée : les lignes tapées**, dans `code["git-…"]` (18 000 caractères au plus), avec `completed["git-…"]`. Tout se recalcule en
  les rejouant, y compris sur le serveur (`verifyCompletions.ts`) : changer `sim.ts` peut donc invalider une mission en cours. Les actions à la
  souris sont aussi des lignes (`:ecrire fichier "texte"`, `:pr ouvrir branche`). Refaire une mission réussie n'écrase rien (`practice`).
- Badge `git-maitrise`. `completeExercise` ne note pas `passAttempts` pour Git (pas d'essais comptés).
- Vérifié dans Chromium (API simulée, ordinateur et 390 px, clair et sombre). Pas contre une vraie base, ni avec un clavier de téléphone.

## Parcours SQL (2026-12-16, 1.23.0)

`/sql` et `/sql/<chapitre>` (`components/sql/SqlPage.tsx`) : **Partie 6**, 6 chapitres, 28 missions sur la base d'un marché de Brazzaville (`vendeurs`,
`produits`, `ventes`). Mêmes règles d'accès et de comptage que Git ; ce que Git et SQL ont en commun est dans `components/parts/PartKit.tsx`.
- `lib/sql/engine.ts` : petit moteur SQL **pur**, erreurs en français, qui garde les étapes de chaque SELECT (montrées une à une). Connaît : SELECT
  (DISTINCT, JOIN, LEFT JOIN, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, sous-requêtes, CASE), INSERT, UPDATE, DELETE, CREATE / DROP TABLE.
  `tests/unit/sql.test.ts` compare ses réponses au **vrai SQLite** (`node:sqlite`) : ajoute une requête à `QUERIES` si tu ajoutes une fonction.
  Écarts voulus : UPPER / LOWER / LIKE comprennent les accents ; une colonne hors de GROUP BY est refusée si elle a plusieurs valeurs.
- `lib/sql/course.ts` : `judgeSql` compare le **résultat**, pas le texte ; toute bonne requête passe. Chaque SELECT est rejugé sur une autre base
  (`VARIANT_SQL`), pour refuser une réponse recopiée. Une mission triée ne doit pas avoir d'ex æquo (testé). Le serveur revérifie avec la même fonction.
- Seule la requête est gardée (`code["sql-…"]`) ; la base repart de zéro à chaque lancement. Collages comptés comme dans le cours (`registerPaste`).
- `CodeEditor` accepte `lang="sql"` (couleurs, suggestions, `--`). Pas d'erreur en direct en SQL : une requête à moitié tapée est toujours fausse.

## Parcours Sites web : HTML et CSS (2026-12-17, 1.25.0)

`/html` et `/html/<chapitre>` (`components/html/HtmlPage.tsx`) : **Partie 7**, 6 chapitres, 27 missions autour de la boutique de Maman Albertine. Angle
choisi avec l'utilisateur (il craignait que les intelligences artificielles rendent le web inutile à apprendre) : une page livrée par une intelligence
artificielle, que l'élève lit, vérifie, répare, puis la sienne. Les pages fautives sont écrites d'avance : aucun appel à un modèle. Mêmes règles d'accès et
de comptage que Git et SQL (171 exercices en tout). Pas de JavaScript : le serveur ne peut pas exécuter sans risque celui d'un élève.
- `lib/html/page.ts` : lecteur de HTML et de CSS **pur** (même résultat dans le navigateur et sur le serveur), volontairement plus strict qu'un
  navigateur : une balise oubliée est une erreur expliquée, avec sa ligne. `Page.css(élément, propriété, largeur)` applique cascade, héritage et `@media`
  de largeur ; `contrast` mesure la lisibilité. `:hover`, `@keyframes`… sont ignorés, pas refusés.
- `lib/html/course.ts` : chaque mission a un `check(page)` qui dit ce qui manque, ou null. Il regarde la page obtenue, jamais le texte tapé.
  `tests/unit/html.test.ts` : chaque départ échoue, chaque solution passe, les raccourcis sont refusés.
- Aperçu (`Preview.tsx`, `lib/html/preview.ts`) : `<iframe sandbox="" srcdoc>` avec une CSP sans réseau ; les images (`mangue.png`…) sont des dessins SVG
  de `IMAGES`. `<base href="about:srcdoc">` est nécessaire, sinon un lien `#x` ouvre KyaCode dans l'aperçu.
- Éditeur : `lang="html"` (`lib/html/tokens.ts` pour les couleurs, `lib/html/complete.ts` pour les suggestions). Pas d'erreur en direct.
- Piège de test : une capture Playwright « page entière » montre l'iframe en blanc ; capturer l'écran, ou lire le cadre.
- Suite prévue par l'utilisateur, une partie à la fois : données et graphiques puis jeux en Python (faits, ci-dessous), entreprises, puis protection en ligne.

## Parcours Données (2026-12-17, 1.26.0)

`/donnees` et `/donnees/<chapitre>` (`components/data/DataPage.tsx`, id `data`) : **Partie 8**, 6 chapitres, 26 missions en Python sur les ventes d'un
marché : regarder, nettoyer, résumer, dessiner, repérer un graphique qui trompe, raconter. Mêmes règles d'accès et de comptage que Git, SQL et HTML
(197 exercices).
- `lib/data/run.ts` : le code passe par l'interpréteur du cours, précédé d'un prélude caché (les données + un faux `plt` qui retient les appels).
  Mêmes commandes que matplotlib. `plainPython` accepte `import matplotlib…` et `labels=`, que le moteur ne connaît pas. `readCharts` refuse en français
  un mauvais appel. Garde les données petites : 5 000 étapes au plus, et le moteur recopie toutes les variables à chaque étape.
- `lib/data/course.ts` : `judgeData` compare les variables demandées et le dernier graphique à ceux de la solution, puis recommence sur `VARIANT` (autres
  valeurs, mêmes colonnes) pour refuser une réponse recopiée. Le serveur revérifie avec la même fonction. Les codes « écrits par une intelligence
  artificielle » sont rédigés d'avance et doivent tourner sans erreur (testé) : c'est le piège. Les données sont inventées, y compris la pluie.
- `components/data/ChartView.tsx` : SVG maison, couleurs `--viz-1` à `--viz-6` (4 blocs de `globals.css`, vérifiées pour les daltoniens). Il respecte
  `plt.ylim` même quand l'axe trompe : c'est le sujet du chapitre 5. Toucher le graphique lit la valeur la plus proche.

## Parcours Jeux en Python (2026-12-17, 1.27.0)

`/jeux` et `/jeux/<chapitre>` (`components/jeux/GamesPage.tsx`, id `jeux`) : **Partie 9**, 6 chapitres, 23 missions. L'élève écrit `debut(jeu)` et
`boucle(jeu)` (30 fois par seconde) et joue aussitôt, au clavier ou avec des boutons tactiles. Mêmes règles d'accès et de comptage que les autres parties à
missions (220 exercices).
- `lib/jeux/engine.ts` : `Game` garde **l'interpréteur du cours vivant** (il est le `this` d'`onPrint`) et rappelle `boucle` avec `callFunc` à chaque image.
  `algoEngineCore.js` n'est pas modifié. Pur : le hasard vient d'une graine (`jeu.hasard`), tirée au sort seulement quand l'élève joue. 5 000 étapes par
  image, et un budget pour toute une correction (`trop de choses`). Les fonctions ne voient pas les variables globales : tout se range dans `jeu`.
- `lib/jeux/course.ts` : `check(start)` **joue à la place de l'élève** (touches, lutins déplacés avec `put`) et regarde l'écran, jamais le texte du code.
  `tests/unit/jeux.test.ts` : chaque départ se lance sans erreur mais échoue, chaque solution passe.
- `components/jeux/GameScreen.tsx` : dessin dans un `<canvas>`, emojis de `IMAGES`, tête de Kya à la couleur de l'atelier. Les boutons tactiles sont toujours
  là sous 768 px : `hover` et `maxTouchPoints` ne sont pas fiables sur tous les téléphones.
- Fin d'une partie à missions : la phrase de la fenêtre est dans `LEARNT` (`NotificationCenter.tsx`) ; ajoute-la pour une nouvelle partie.

## KyaCode Pro (2026-12-17, 1.28.0)

`/pro` et `/pro/<module>` (`components/pro/ProPage.tsx`) : former des **professionnels** à l'intelligence artificielle, sans code. Demandé par
l'utilisateur à la place d'une Partie 10 « en entreprise » pour les élèves. Espace à part, plein écran (`STORY_VIEWS`), **sans aucun lien dans
l'interface des élèves** (demande de l'utilisateur ; seulement « Changer d'espace » dans Réglages) : on y **vouvoie**, Kya est
discrète. Les modules s'ouvrent **l'un après l'autre** (`lockedBy`, testé : les huit communs, puis les métiers, puis le projet) ; barre du haut et liste des
modules fixes (volet sur téléphone). Le premier module se fait sans compte, les autres en demandent un (`signedOut`, `loginGate.ts`).
- **Page vitrine** `/bienvenue` (`FrontDoor.tsx` + `components/landing/`), l'accueil commun, refaite le 2026-12-17 au niveau de gethoy.app (référence de
  l'utilisateur) : `Hero` (Kya et sa bande obéissent à une ligne de code, `runAtelier`), `Film` (un plan-séquence conduit par le défilement : une caméra
  va de l'élève à la classe, au professeur, au bureau d'un pro ; quatre scènes fixes en mouvement réduit), `Tour` (les neuf parties, vrais moteurs, code
  modifiable ; démos dans `lib/landing/demos.ts`, testées). Aussi : `Why`, `ClassLife` (collage refusé, devoir en direct,
  exercice de prof ; scènes jouées une fois par `usePlay`), `VsCode` (vraies captures `public/vitrine/vscode-*.webp`, refaites par `node captures.mjs` dans
  `vscode-extension/`, VS Code isolé et faux élèves), `Futures` (école, stage). Ajoutés à la demande de
  l'utilisateur : `Solo` (élève sans école ni classe, certificat), `Data` (30 ventes qui deviennent une décision, `lib/landing/sales.ts`), `Tracks` (data,
  ingénierie en intelligence artificielle, ingénierie logicielle : **une présentation** des parties existantes, l'app n'a pas de choix de voie), `Apps`
  (captures `app-*.webp` du vrai site), `Work` (semaine de 35 h, courbe d'heures libérées **calculée** par `lib/landing/delegation.ts`, jamais de statistique
  inventée) et, en pied de page, le carrousel tour Nabemba / Corniche. Personnages 3D par `MishkaLive` (`kit.tsx`), montés seulement à l'écran. La démo « attention »
  (`lib/landing/attention.ts`) est un exemple : **le cours n'a pas de leçon sur les transformers**. Stages confirmés par l'utilisateur : entreprises en France,
  **en ligne, en télétravail** (pas sur place au début). Cadeaux du trimestre (`Rewards`, annonce de l'utilisateur du 2026-12-18) : les trois élèves aux badges les plus nombreux de chaque école gagnent ordinateur, tablette, téléphone, t-shirt, pull ou objet connecté. Le certificat élève s'imprime (`.print-sheet`, `globals.css`). `useScroll` + `sticky` : aucun ancêtre ne doit avoir `overflow: hidden`. Élève ou professionnel : Choix gardé dans la préférence
  synchronisée `espace` ; `startPath` (`lib/landing/index.ts`, testé) décide où mène `/`. Un élève d'avant ce choix n'est jamais interrogé ; un lien direct
  est toujours respecté. Remplace l'ancienne redirection des nouveaux venus vers `/kya` : l'histoire s'ouvre après la porte « élève ».
- `lib/pro/course.ts` (six bases + projet), `agents.ts` (construire un agent, automatiser), `jobs.ts` (quatre métiers), `kit.ts` (types). Trois sortes d'exercices : `pick` (cocher des cartes ou des
  lignes d'un document), `sort` (ranger), `write` (texte libre, jugé par une liste de points tolérants : `has` / `without` sur le texte sans accents).
  Les réponses « de l'intelligence artificielle » sont rédigées d'avance (`reply`) : aucun appel à un modèle, donc gratuit et hors-ligne.
- Réponses et réussites sont gardées dans `code["pro-…"]` et `completed["pro-…"]` (donc synchronisées et revérifiées par le serveur), mais **ne comptent
  pas** dans le parcours : pas de badge (`completePro`), pas de certificat élève, ni « Ta semaine », ni le fil du prof (`isProId`). Utilise `isProId`
  partout où tu parcours `completed` ou `completedAt` sans passer par les chapitres.
- Attestation (`/pro/certificat`) : les huit modules communs (`CORE`), un métier au choix et le projet (`remaining`). Imprimée par `window.print()` ; nom dans `code["pro-nom"]`.
- Pas dans l'extension VS Code, exprès (il n'y a pas de code). Testé : `tests/unit/pro.test.ts` (chaque départ échoue, chaque solution passe).

## Hors ligne et vérification du compte (2026-12-21, 1.28.1)

Signalé sur un téléphone : sans réseau, les chapitres chargeaient sans fin. `navigator.onLine` ne suffit pas (wifi sans internet, forfait épuisé, serveur
endormi ; dans l'appli Android il était toujours vrai, faute de la permission `ACCESS_NETWORK_STATE`). Règle : **rien n'attend le serveur sans limite**.
- `sessionActuelle` (`authClient.ts`) : 6 s au plus ; pas de réponse = une **erreur**, `null` = le serveur a dit « personne ». N'y remets pas `getSession`.
- `gateState` (`loginGate.ts`, testé) : mur de connexion seulement si le serveur a répondu « personne ». Serveur injoignable → ouvert. Appareil qui a déjà
  un compte (`knownAccount`, clé locale `cami_known_account`) → ouvert tout de suite. `setUser(null)` jamais pour une panne de réseau (`setUnreachable`).
- `CloudSync` redemande le compte au retour du réseau, au retour dans l'app et toutes les 30 s ; un pull raté est refait aussi.

## Discussion de classe en direct (2026-12-22, 1.28.2)

Avant, chaque fenêtre relisait MongoDB toutes les 4 s. Maintenant une connexion reste ouverte (Server-Sent Events) : sans nouveau message, aucune requête.
- `GET /api/classes/[id]/messages/flux` (`?eleve=` en privé) → `openStream` (`lib/chatStream.ts`). Accès vérifié à l'ouverture ; fermée au bout de 10 à 12 min, le
  navigateur revient et l'accès est revérifié. `removeMember` appelle `disconnect` : un·e élève retiré·e est coupé·e tout de suite.
- `lib/realtime.ts` : qui a quelle discussion ouverte, **en mémoire de ce serveur**. Les routes passent par `lib/cloud/relay.ts` (2026-12-23), qui prévient aussi
  les autres serveurs : événements déposés dans `chat_events` (effacés après une minute), relus chaque seconde tant que quelqu'un a une discussion ouverte ici.
  Avant, un prof sur `localhost` et un élève sur le site en ligne (même base) ne se voyaient plus : ni messages, ni « écrit ». Relais en panne → listes
  relues toutes les 10 s. Les deux serveurs doivent être en 1.29.0 ou plus.
- `lib/chatLive.ts` (pur, testé) : les événements et leur effet. `useChatStream` : ouvert seulement page visible, liste relue à chaque (re)connexion ; si le
  direct ne passe pas, relecture toutes les 10 s. « Vu » part du navigateur qui a vraiment reçu le message.
- L'en-tête `no-transform` est nécessaire : sans lui, la compression retient les messages.
- Tests : `classChat.test.ts` (vraies routes, fausse base `fakeClass.ts`). Vérifié aussi avec deux navigateurs, pas contre une vraie base ni sur Render.

## Pages admin légères et sécurité (2026-12-24, 1.30.0)

- **Comptes par 25** (`lib/cloud/accounts.ts`, `lib/adminAccounts.ts`, `GET /api/admin/users?q=&role=&sort=&page=`) : la base cherche (sans
  accents, `searchPattern`), trie et découpe. Ne charge plus jamais tous les comptes : `useAccounts` / `Pager` pour une liste, `StudentPicker` pour
  choisir un·e élève. Les chiffres de `/admin` (`overview`) arrivent après le reste (`Suspense`), gardés 2 min, et ne relisent que le code des
  exercices pas encore réussis (`UNFINISHED_CODE`).
- `src/proxy.ts` refuse les écritures venues d'un autre site et les corps de plus de 4 Mo (`lib/requestGuard.ts`, testé). En-têtes et CSP dans
  `next.config.ts` : **tout nouveau service externe (image, script, API appelée du navigateur) doit y être ajouté**, sinon le navigateur le bloque.
  L'aperçu HTML hérite de cette CSP, d'où `base-uri about:`.
- `clientIp` lit l'en-tête de l'hébergeur (Cloudflare sur Render, `x-real-ip` sur Railway) : à revoir si l'hébergement change.
- Export CSV : passe toujours par `csvCell` (un nom « =… » serait exécuté comme une formule). Un admin ne peut pas changer son propre rôle.
- Hachage des mots de passe asynchrone (`await hashPassword`). Pas fait : vérification de l'adresse email, limites partagées entre serveurs.

## Outils de KyaCode Pro (2026-12-24)

`/pro/nettoyeur`, `/pro/consignes`, `/pro/temps` (`PRO_TOOLS`, `components/pro/tools/`), ouverts sans compte et sans module à terminer.
- `lib/pro/clean.ts` (testé) : des règles, pas un modèle. Même donnée → même étiquette, `restore` remet les vraies données dans la réponse ;
  `doubts` = mots à relire. **Rien n'est gardé ni envoyé** : n'y ajoute ni sauvegarde ni statistique. La copie attend « J'ai relu ».
- Consignes et tâches sont dans `code["pro-outil-consignes"]` et `code["pro-outil-temps"]`, donc sur le compte. Le calculateur n'utilise que les
  chiffres de la personne : pas de gain inventé. Les notes de version sont lues par les élèves : n'y parle pas de Pro.

## Parcours Protection (2026-12-24, 1.31.0)

`/protection` et `/protection/<chapitre>` (`components/protection/ProtectionPage.tsx`, id `protection`) : **Partie 10**, 6 chapitres, 32 missions : messages
pièges, adresses, mots de passe, chiffrement, données personnelles, défendre son programme. Mêmes règles d'accès et de comptage que les autres parties à
missions (252 exercices). On n'y apprend qu'à se défendre.
- `lib/protection/course.ts` : trois sortes de missions, `pick` (cocher), `sort` (ranger), `code` (une fonction Python). `judgeCode` compare la fonction de
  l'élève à celle de la solution sur `calls` (montrés) puis `extra` (cachés). `given` = fonctions déjà prêtes, exécutées avant son code.
- L'interpréteur n'a ni `ord`, ni `texte * nombre`, ni f-string, ni variable globale dans une fonction, ni `for k, v in` : n'en demande pas.
- Une réponse à cocher ou à ranger est gardée **en phrases** (`toSaved` / `fromSaved`) pour que le ou la prof la lise. Changer le texte d'un élément fait donc
  perdre cette réponse à qui l'avait donnée (la réussite reste).
- Adresses d'exemple en `.example` ou `.test` seulement (testé) : aucune vraie adresse ni vraie banque.
- `lib/quiz.ts` et `components/parts/Quiz.tsx` : cocher et ranger, communs avec KyaCode Pro. Pas encore dans l'extension VS Code (`missionTree` la cache).

## Parcours Linux (2026-12-24, 1.32.0)

`/linux` et `/linux/<chapitre>` (`components/linux/LinuxPage.tsx`, id `linux`) : **Partie 11**, 7 chapitres, 34 missions, du premier `pwd` à un serveur
préparé, sauvegardé et réparé. Mêmes règles d'accès et de comptage que les autres parties à missions (286 exercices).
- `lib/linux/sim.ts` : faux Ubuntu **pur et déterministe** (date fixe), avec deux ordinateurs (`pc`, `serveur`) : fichiers, droits, comptes, programmes, services,
  paquets, pare-feu, ssh, cron. Comme Git, seules les lignes tapées sont gardées et le serveur les rejoue : changer `sim.ts` peut invalider une mission en cours.
- Le serveur rejoue des lignes venues de n'importe qui : jamais d'expression régulière écrite par l'élève (`glob`, `matches` sont faits main), et tout travail
  passe par `charge` (`MAX_WORK` par ligne). Une nouvelle commande qui lit ou parcourt beaucoup doit l'appeler.
- `lib/linux/course.ts` : les objectifs regardent l'état atteint. `typed` = une commande tapée **et réussie**. `tests/unit/linux.test.ts` : départ refusé, solution
  acceptée sans erreur, raccourcis dangereux refusés, lignes bizarres sans plantage.
- `Terminal` et `FileEditor` (`components/git/`) sont communs avec Git : `prompt`, `shown`, `placeholder`. Pas dans l'extension VS Code (`missionTree` la cache).

## Parcours Docker (2026-12-24, 1.33.0)

`/docker` et `/docker/<chapitre>` (`components/docker/DockerPage.tsx`, id `docker`) : **Partie 12**, 6 chapitres, 29 missions, de « qu'est-ce qu'un serveur ? » à une
boutique mise en ligne, mise à jour et réparée, avec une découverte de Kubernetes. Mêmes règles d'accès et de comptage que les autres parties à missions (315 exercices).
- Le faux Docker vit **dans le Linux simulé** : `Machine.docker` (absent = `docker`, `kubectl` et `python3` « introuvables », comme dans le parcours Linux). `cd`, `nano`,
  `ssh`, `scp` et `curl` sont donc ceux de Linux. `lib/docker/` : `engine.ts` (images, conteneurs, recette), `compose.ts`, `kube.ts`, `yaml.ts`, `app.ts`.
- Aucun programme n'est exécuté : `readApp` (`app.ts`) **lit** les petits sites Flask du cours (imports, `os.environ`, pages, `redis`). Une forme de code nouvelle dans une
  mission doit d'abord y être ajoutée. Tout travail passe par `h.work` : le serveur rejoue des lignes venues de n'importe qui.
- Le registre (`LinuxState.hub`, `registre.example`) est commun aux deux ordinateurs. Les buts regardent le site comme un client : `visit(s, port)`, sans changer l'état.
- `TerminalCourse` (`components/linux/`) est la page commune à Linux et Docker. Comme pour Linux, changer un simulateur peut invalider une mission en cours.
- Le terminal ne coupe plus les lignes de tableau : elles défilent sur téléphone. Pas dans l'extension VS Code (`missionTree` la cache).

## Un vrai Linux : l'atelier libre (2026-12-24, 1.33.0)

`/vrai-linux` (`components/linux/RealLinuxPage.tsx`, `lib/linux/machine.ts`) : un vrai petit Alpine dans le navigateur (v86 + xterm.js), sans mission ni
correction, ouvert depuis la page Linux. Demandé par l'utilisateur ; les missions restent sur le Linux simulé (vérifiable par le serveur, léger, hors ligne).
- `public/atelier-linux/` : `etat.bin.gz` est la **mémoire d'une machine déjà allumée** (2 à 3 s au lieu de 10), donc liée à la version de v86 et à `RAM`. Environ 14 Mo,
  chargés seulement au clic, puis gardés par le service worker. Se refabrique avec `scripts/atelier-linux/` (voir son README), sans Docker.
- **Ordinateur seulement** (`COMPUTER`) : essai du 2026-12-24, trop lent avec un processeur bridé. Retiré du logiciel PC et de l'appli Android (ils ouvrent le site ou l'expliquent).
- Licences GPL : `LICENCES.txt` donne les versions et le code source. À mettre à jour avec l'image.
- Pas d'Internet dedans ; `apt`, `ssh`, `git`… répondent par une phrase (`systeme/usr/local/bin/absent`).
- Pièges : ne jamais cacher le terminal avec `visibility` (en mouvement réduit, il refuse le clavier) ; arrêter la machine avant `restore_state`.

## Menu en parties repliables (2026-12-24, 1.33.1)

`Sidebar.tsx` : une seule partie ouverte à la fois (demande de l'utilisateur : le menu devenait trop long). Aller dans une partie l'ouvre toute seule ; ailleurs,
c'est celle de `lastPlace`. Les deux grands blocs (« Le parcours », « Outils et pages ») se replient aussi, choix gardé sur l'appareil (`cami_menu_*`). Une nouvelle partie de `ALL_PARTS` y apparaît d'elle-même, une nouvelle page s'ajoute à `NAV_ITEMS`.

## Ordre du parcours (2026-12-28, 1.33.2)

Les parties étaient rangées dans l'ordre où elles avaient été écrites. Ordre choisi par l'utilisateur : 1 Algo, 2 Python, 3 Avancé, 4 Jeux, 5 SQL, 6 Données, 7 IA,
8 Sites web, 9 Protection (place choisie par l'agent), 10 Linux, 11 Docker, 12 Git. **Les numéros cités dans les sections plus haut sont les anciens.**
- `PART_ORDER` (`lib/progress.ts`) est la seule source : menu, accueil, statistiques, vitrine, extension (`fullTree`). Les numéros en viennent, sauf ceux écrits dans
  `curriculum.ts` et `kyaStory/scenes.ts` : `tests/unit/ordre.test.ts` vérifie les premiers. Une nouvelle partie s'ajoute à `PART_ORDER`.
- Rien ne change dans les identifiants, les réussites ni les verrous : Algo, Python, Avancé et IA s'ouvrent l'un après l'autre, les parties à missions dès qu'on a un compte.
- Menu (`Sidebar`) : un anneau par partie et par chapitre (exercices réussis), rail qui se remplit, `Unfold` pour tout ce qui se déroule. `ChapterProgress` : barre collante
  en haut d'un chapitre du cours (une case par exercice, trait de lecture) ; `Reveal` : blocs qui arrivent au défilement. Tout est immobile en mouvement réduit.
- L'ordre des chapitres dans une partie n'a pas bougé : l'histoire de Kya relie chacun au suivant (`story`, `teaser`).

## Glossaire enrichi et recherche en ligne (2026-12-28, 1.34.0)

- `lib/glossary.ts` : `WORDS` = les premiers mots (`GLOSSARY` de `curriculum.ts`) + 80 des parties à missions, avec `en`, `part`, `chapter`, `see`. Un nouveau mot s'ajoute à `NEW` ;
  `tests/unit/glossary.test.ts` vérifie les liens et **exécute les exemples**.
- `lib/glossaryOnline.ts` : Vikidia puis Wikipédia par leur API officielle (pas de scraping), nom exact puis recherche. Mieux vaut rien qu'un mauvais article : bon titre (ou synonyme)
  **et** informatique dans les premières phrases. Wikipédia refuse (429) les demandes en rafale : garder le moins d'appels possible. Source et licence toujours affichées.
- `GET /api/glossaire?q=` : ouvert sans compte, limité par IP. `glossary_searches` garde le mot, le nombre de recherches et la réponse (une semaine), **jamais qui** ; oublié après
  90 jours. `/admin` montre les mots les plus demandés (`mostWanted`). Pas testé contre une vraie base.

## Télécharger l'appli Android (2026-12-29, 1.34.0)

Réglages → Application propose `public/telechargements/kyacode.apk` (`InstallCard`, pas dans nos applis ni sur iPhone). `npm run android:apk` y recopie l'APK ; change alors
`src/lib/androidApk.ts` : `tests/unit/androidApk.test.ts` compare la version à `build.gradle` et la taille au fichier. Chaque nouvel APK ajoute 17 Mo au dépôt : n'en publie que si utile.

## L'appli perdait la connexion (2026-12-29, 1.34.1, appli Android 0.2.1)

`GET /api/app/presence` lisait `auth()` (cookie du site seulement) et répondait 401 aux applis ; `apiFetch` effaçait alors leur jeton, et plus rien ne s'enregistrait
(« Sauvegarde impossible ») alors que le réseau marchait. Règles : une route d'API n'appelle jamais `auth()` elle-même (`currentUserId` ou `userIdFromRequest`, vérifié par
`tests/unit/appSession.test.ts`) ; seul un 401 de `/api/me` fait oublier le jeton, et il envoie `SESSION_PERDUE` (`lib/api.ts`), que `CloudSync` traduit en « non connecté·e ».
Logiciel PC : il embarque ce code, donc un ancien `.exe` garde la panne même si le serveur est à jour (réparé dans le 0.2.2, 2026-12-30). Sans jeton, « Espace élève » passe par le
navigateur pour la connexion, puis `espaceDemande` (`main.cjs`) ouvre l’espace dans le logiciel. Essayé avec Playwright `_electron` : attendre `kyacode:pret` avant d’envoyer un code.
Menu (`Sidebar`), en grille d’icônes (parties et pages sur 3 colonnes, chapitres sur 2, sous la rangée de leur partie ; demande de l’utilisateur) : `Highlight` = fond qui glisse (`layoutId`), mesuré dans le menu grâce à `layoutRoot` ; petites animations `menu-*` dans `globals.css`. Réglages : la barre de
sections n'existe plus sous 768 px (demande de l'utilisateur).

## Espace classe, prof et admin dans l'appli Android (2026-12-30, 1.34.2, appli 0.2.2)

Avant, l'espace s'ouvrait dans le navigateur. `EspacePlugin.java` l'affiche dans une seconde vue posée sur le parcours (cachée dessous, donc animations en pause).
- `GET /api/app/session?vers=/eleve` échange le jeton de l'appli (en-tête obligatoire) contre le cookie de session du site, un jour. Le serveur doit être en 1.34.2 **avant** l'appli 0.2.2.
- `lib/app/espaces.ts` (testé) décide où va une adresse ; la liste des pages d'espace est recopiée dans `EspacePlugin.java` et `electron/main.cjs` : change les trois.
- `android/app/src/main/assets/espace.js` = l'équivalent d'`espace-preload.cjs` ; un export y passe par le partage d'Android. `kyacodeEspace` vaut `"android"` ou `true` (PC).
- Essayé avec le vrai pont JS de Capacitor et de faux plugins ; la vue Java elle-même **pas** encore sur un téléphone.

## Installer les applis depuis le site (2026-12-30, 1.34.3, applis 0.2.3)

- `lib/androidApk.ts` : adresses, versions et tailles (testées). L'installeur Windows (125 Mo, trop gros pour git) est joint à la release GitHub `v<version>` sous le nom
  `KyaCode-Setup-<version>.exe`, avec son `.blockmap` et `latest.yml` : c'est aussi là qu'`electron-updater` cherche les mises à jour. **Publier la release avant le site.**
- Android : `InstallBanner` propose l'appli (plus la PWA) et ouvre `AndroidGuide`, quatre étapes. iPhone : ajout à l'écran d'accueil, seul moyen permis par Apple.
- L'histoire de Kya ne s'ouvre plus jamais au lancement (demande de l'utilisateur) ; elle reste dans le menu et sur l'accueil. Carte « Ma classe » de l'accueil : ordinateur seulement.

## Commandes utiles

```bash
npm install
npm run doctor            # vérifie .env.local + ping MongoDB (à lancer en cas de doute)
npm run dev              # http://localhost:3000
npm run build             # build de prod (rapide, hors-ligne)
npx tsc --noEmit           # vérif de types seule, plus rapide qu'un build complet
npx eslint .                # lint (aussi exécuté par `next build`)
npm test                    # tests unitaires (Vitest) puis test de fumée de /kya (Playwright)
```

**Tests committés (2026-12-09)** : seule « L'histoire de Kya » en a pour l'instant.
- `tests/unit/` (Vitest, `npm run test:unit`, ~2 s) : `storyChallenges.ts` (les 13 défis
  refusent leur code de départ et acceptent leur solution, messages d'erreur précis, `toBeats`)
  et `storyScripts.ts` (`runLoop`, `runWeather`, `checkTrip`, chaque message d'erreur). Alias
  `@/` configuré dans `vitest.config.mts`. Vitest 4 et non 5 : la 5 exige `@types/node` ≥ 22.
- `tests/e2e/kya.spec.ts` (Playwright, `npm run test:e2e`, ~1 à 2 min) : réveil de Kya, scène
  des classes, leçon jusqu'à « Créer mon équipe », les trois robots, un défi raté puis réussi,
  **zéro erreur console**. `playwright.config.ts` lance `next dev` sur le port **3210** (3000 est
  souvent pris) et réutilise un serveur déjà lancé sur ce port. Sans `.env.local`, le backend
  est coupé : rien n'est écrit dans MongoDB.
- `@playwright/test` est épinglé en **1.63.0** parce que son Chromium (révision 1243) est déjà
  téléchargé sur la machine de l'utilisateur. Si tu changes de version :
  `npx playwright install chromium`.

Le reste de l'app n'a toujours que des vérifications jetables (scripts Playwright hors du
repo) : si tu en ajoutes, mets-les dans `tests/e2e` sur le même modèle.
