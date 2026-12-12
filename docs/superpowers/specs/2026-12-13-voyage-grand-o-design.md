# « Le voyage du grand O » : la complexité racontée comme l'histoire de Kya

Date : 2026-12-13. Branche : `feat/voyage-grand-o`.

## Pourquoi

Pour l'utilisateur, la complexité est **la notion la plus importante du parcours**. Le cours actuel (`lesson` de
`a-complexite`, 11 sections ; `p-complexite`, 5 sections) est riche mais reste du texte. Il veut un **tutoriel
didactique vécu comme une histoire** (le modèle est `/kya`) : des étapes, des exemples concrets, des formules, des
**courbes et graphiques animés** pour chaque idée (compter les étapes, O(1), O(n), O(n²), O(log n)…) et **du code à
écrire** à chaque étape.

## Objectifs

- Deux voyages, un par chapitre (choix de l'utilisateur) :
  - **`/complexite`** (partie 1, pseudocode) : `a-complexite` ;
  - **`/complexite-python`** (partie 2, Python) : `p-complexite`.
- Chaque scène : Kya raconte (texte tapé, Kya 3D, gestes, sons), **un graphique ou une animation** qui montre l'idée,
  **une formule expliquée**, puis **un défi de code** exécuté par le vrai interpréteur, que Kya commente.
- Un gros bouton « 🚀 Vivre le voyage du grand O » en haut de chaque chapitre de complexité ; le cours écrit reste
  dessous comme aide-mémoire. Fin du voyage : « Faire les exercices du chapitre ».
- Hors-ligne, mouvement réduit (tout affiché directement), téléphone (390 px), thème clair/sombre, comme `/kya`.

## Non-objectifs

- Ne pas changer les exercices ni les correcteurs existants des chapitres (`acx-*`, `pcx-*`).
- Ne pas toucher `algoEngineCore.js`.
- Pas de nouvelle bibliothèque de graphiques (SVG + Framer Motion, comme `AutonomyCharts`).

## Anti-objectifs

- Une deuxième copie du lecteur d'histoire (880 lignes de `KyaStoryPage`) : il faut le **réutiliser**.
- Des graphiques décoratifs sans lien avec le code de l'élève : quand c'est possible, l'animation montre **ce que le
  programme de l'élève a fait** (nombre d'étapes réellement comptées).
- Une scène qui gèle la page (leçon de `Neurons.tsx` : un seul `<canvas>` ou peu d'éléments SVG animés).

## Approche

Une seule raisonnable : **généraliser le lecteur d'histoire**. `KyaStoryPage` reçoit sa liste de scènes, sa clé de
progression et sa sortie en props ; `/kya` lui passe `SCENES` comme aujourd'hui (aucun changement visible), les deux
voyages lui passent les leurs. Les alternatives écartées : une page à part (duplique la mécanique : Kya qui marche
entre les scènes, bulle, dock téléphone, sons, défis) ; enrichir le texte du chapitre avec des animations (ne donne
pas le côté « histoire avec étapes » demandé).

## Conception

### Lecteur réutilisable
- `KyaStoryPage` devient `StoryPlayer({ scenes, storageKey?, exit, title })` ; `KyaStoryPage` = `StoryPlayer` avec
  `SCENES`. `kyaStorySeen` ne concerne que `/kya`.
- Nouvelles vues dans `lib/routes.ts` (`complexite`, `complexite-python`), rendues plein écran par `AppShell` comme
  `kya` ; ajoutées au service worker (automatique via `routes.ts`).
- Nouveaux fonds `Backdrop` : `grandO` (marché de Brazzaville, encre de la partie Algo) et `grandOPython`.

### Compter les étapes « pour de vrai »
- `lib/complexityLab.ts` (pur, testé) : `compterEtapes(code, lang, n)` exécute le code de l'élève avec l'option
  `trace` du moteur (ou un compteur caché dans un prélude) et renvoie le nombre d'instructions exécutées ;
  `mesurer(code, lang, ns)` → `[{ n, etapes }]` ; `devinerComplexite(points)` → `"O(1)" | "O(log n)" | "O(n)" |
  "O(n log n)" | "O(n²)" | "O(2ⁿ)"` par comparaison des rapports de croissance.
- Les défis réutilisent `Challenge` de `storyChallenges.ts` (énoncé, starter, solution, `judge`) dans de nouveaux
  fichiers `lib/grandO/pseudo.ts` et `lib/grandO/python.ts`. Règle du projet : chaque starter échoue, chaque
  solution réussit (test Vitest).

### Graphiques animés (`components/grandO/`)
- `GrowthChart` : les courbes 1, log n, n, n log n, n², 2ⁿ ; curseur n (1 → 1 000 000, échelle log) ; les courbes se
  tracent à l'ouverture ; tableau des temps à 1 µs/étape (« 11,6 jours »). Les points mesurés du code de l'élève
  s'ajoutent sur le graphique.
- `StepCounter` : le code s'exécute ligne par ligne (surbrillance), un compteur d'étapes défile.
- `Race` : deux algorithmes font la course (barres de progression proportionnelles aux étapes).
- `HandshakeGrid` (n² : grille qui se remplit), `Halving` (log n : l'intervalle coupé en deux), `Padlock` (2ⁿ).

### Les scènes — partie 1, pseudocode (`/complexite`), ~8 scènes
1. **Le marché de Poto-Poto** — pourquoi la vitesse compte (deux vendeurs, deux méthodes) ; course animée.
2. **Compter les étapes** — `T(n)`, compteur d'étapes animé ; défi : compléter une boucle et prédire son nombre d'étapes.
3. **Les règles du grand O** — on garde le terme dominant, on oublie les constantes ; graphique 3n+5 vs n² ; défi de classement.
4. **O(1) : la ruse de Gauss** — n(n+1)/2 expliquée en images (les paires qui font n+1) ; défi `somme_rapide` sans boucle ; course boucle vs formule.
5. **O(n) : le bus de Mpila** — un passager à la fois ; défi ; courbe droite mesurée sur le code de l'élève.
6. **O(n²) : les poignées de main** — grille qui se remplit, n(n−1)/2 ; défi `POUR j DE i+1 A n`.
7. **O(log n) : devine le nombre** — intervalle coupé en deux, 2ᵏ = n ; défi `TANT QUE` + `//`.
8. **Le tableau final** — toutes les courbes, curseur n, temps réels ; O(n log n), O(2ⁿ) (cadenas) ; défi : classer 4 programmes ; fin : exercices du chapitre.

### Les scènes — partie 2, Python (`/complexite-python`), ~6 scènes
1. **Ce que coûte Python** — `in` sur une liste O(n) vs un dictionnaire O(1), course animée sur 3 000 éléments.
2. **Le répertoire Mobile Money** — dictionnaire ; défi `numero_de`.
3. **Le « déjà vu »** — doublons O(n²) → O(n) avec un `set`/dict ; défi ; graphique des deux versions mesurées.
4. **Deux articles pour un budget** — deux-sommes ; défi.
5. **La recherche binaire** — `Halving` sur une liste triée ; défi `deviner`.
6. **Les bons réflexes** — récapitulatif, courbes ; fin vers les exercices.

### Textes et ton
Kya parle à l'élève (accord avec `accord()`), Brazzaville et le franc CFA, formules écrites en clair (`n(n+1)/2`,
`2ᵏ = n`) et lues à voix haute dans la bulle. « intelligence artificielle » en entier.

## Contraintes

- Tests : `tests/unit/complexityLab.test.ts`, `tests/unit/grandO.test.ts` (starters échouent, solutions passent,
  `devinerComplexite` reconnaît chaque classe) ; e2e `tests/e2e/grandO.spec.ts` (ouvrir, passer une scène, réussir
  un défi, zéro erreur console). `/kya` existant : son test e2e doit rester vert.
- Moteur : pas de dictionnaire Python sur plusieurs lignes ; pas de `LONGUEUR` ni de listes en pseudocode.

## Laissé au développeur

Le dessin exact des fonds et des animations, la répartition des fichiers sous `components/grandO/`, le texte exact
des répliques (dans l'esprit du cours actuel, qu'il réutilise), le seuil de `devinerComplexite`.
