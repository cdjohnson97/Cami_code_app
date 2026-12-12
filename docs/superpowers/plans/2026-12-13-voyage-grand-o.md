# « Le voyage du grand O » — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (exécution native choisie). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Deux tutoriels-histoires (`/complexite` en pseudocode, `/complexite-python`) où Kya explique la complexité avec des graphiques animés et des défis de code.

**Architecture:** Le lecteur de `/kya` (`KyaStoryPage`) prend ses scènes en props. Un module pur `complexityLab` compte les étapes du code de l'élève (option `trace` du moteur) et devine sa classe de complexité. Les défis réutilisent le type `Challenge` et le composant `ChallengeCard`/`WithChallenges` de l'histoire.

**Tech Stack:** React 19, Framer Motion, SVG, interpréteur maison, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-13-voyage-grand-o-design.md`

## Global Constraints

- `algoEngineCore.js` intouché ; pas de nouvelle dépendance ; hors-ligne.
- `/kya` inchangé pour l'utilisateur (son e2e reste vert).
- Chaque défi : starter échoue, solution réussit (Vitest).
- Pseudocode : pas de listes, pas de `LONGUEUR` ; Python : dictionnaires sur une ligne.
- « intelligence artificielle » en entier ; `accord()` pour les textes genrés.

## Review Focus

1. Code de l'élève qui boucle à l'infini → `compterEtapes` renvoie une erreur lisible, la page ne gèle pas (test Task 2).
2. Code en erreur de syntaxe pour une des tailles mesurées → pas de point sur le graphique, message de Kya (test Task 2).
3. Mouvement réduit → graphiques affichés d'un coup (vérif Task 6).
4. Téléphone 390 px → graphiques lisibles, pas de défilement horizontal (vérif Task 6).
5. Quitter (Échap / ✕) depuis un voyage → retour au chapitre, pas à l'accueil (vérif Task 6).

---

### Task 1: Lecteur d'histoire réutilisable
**Files:** Modify `src/components/kyaStory/KyaStoryPage.tsx`, `types.ts` (Backdrop `grandO`, `grandOPython`), `Backdrop.tsx`.
**Produces:** `StoryPlayer({ scenes: Scene[]; sleeping?: boolean; exitTo: Route; exitLabel?: string; onOpen?: () => void })` ; `KyaStoryPage()` = `StoryPlayer` avec `SCENES`, `sleeping`, `onOpen = markKyaStorySeen`, sortie accueil.
- [ ] Remplacer chaque `SCENES` par `scenes`, les tests `sceneIdx === 0` par `sleeping && sceneIdx === 0`, `prev` par `sceneIdx > (sleeping ? 1 : 0)`, Échap/✕ → `exitTo`.
- [ ] `npm run test:e2e -- kya` → PASS ; `npx tsc --noEmit` → 0.
- [ ] Commit `refactor: lecteur d'histoire réutilisable`.

### Task 2: `complexityLab`
**Files:** Create `src/lib/complexityLab.ts`, `tests/unit/complexityLab.test.ts`.
**Produces:** `compterEtapes(code: string, lang: "pseudo"|"python", prelude?: string): { etapes: number } | { erreur: string; ligne: number | null }` (trace du moteur, `maxSteps` 200 000 → « trop long ») ; `mesurer(make: (n:number)=>string, lang, ns: number[]): { n: number; etapes: number }[]` ; `devinerComplexite(points): "O(1)"|"O(log n)"|"O(n)"|"O(n log n)"|"O(n²)"|"O(2ⁿ)"` (meilleur ajustement `etapes ≈ a·f(n)+b` sur les 6 fonctions) ; `TEMPS_PAR_ETAPE_US = 1` ; `dureeLisible(etapes: number): string` (« 1 µs », « 11,6 jours », « 3 × 10²⁹⁰ ans »).
- [ ] Tests : boucle POUR 1..n → O(n) ; double boucle → O(n²) ; division par 2 → O(log n) ; affectation → O(1) ; `TANT QUE VRAI` → `erreur` ; erreur de syntaxe → `erreur` + `ligne` ; `dureeLisible(1e12)` = « 11,6 jours ».
- [ ] FAIL → implémenter → PASS ; commit.

### Task 3: Graphiques (`src/components/grandO/`)
**Files:** `GrowthChart.tsx` (courbes 1, log n, n, n log n, n², 2ⁿ ; curseur n en échelle log 1 → 10⁶ ; temps lus par `dureeLisible` ; prop `points` pour les mesures de l'élève ; prop `only` pour n'afficher que certaines classes), `StepCounter.tsx` (code ligne par ligne + compteur, à partir de la trace), `Race.tsx` (deux barres proportionnelles aux étapes), `HandshakeGrid.tsx`, `Halving.tsx`, `GaussPairs.tsx`.
- [ ] Chaque composant respecte `useReducedMotion`. `npx tsc --noEmit`, eslint fichiers → 0 ; commit.

### Task 4: Voyage pseudocode
**Files:** Create `src/lib/grandO/pseudo.ts` (défis `Challenge`), `src/components/grandO/scenesPseudo.tsx` (8 scènes de la spec), `tests/unit/grandO.test.ts`.
- [ ] Test : chaque défi de `PSEUDO_CHALLENGES` refuse son starter et accepte sa solution ; FAIL → écrire → PASS ; commit.

### Task 5: Voyage Python
**Files:** `src/lib/grandO/python.ts`, `src/components/grandO/scenesPython.tsx` (6 scènes). Même test étendu à `PYTHON_CHALLENGES` ; commit.

### Task 6: Pages et entrées
**Files:** `lib/routes.ts` (vues `complexite`, `complexite-python`, titres), `app/(parcours)/[[...slug]]` (via routes), `AppShell.tsx` (plein écran comme `kya`), `ChapterPage.tsx` (bouton « 🚀 Vivre le voyage du grand O » sur `a-complexite` / `p-complexite`), `MishkaCameo` (pas de visite sur ces pages), `tests/e2e/grandO.spec.ts`, `CLAUDE.md`.
- [ ] e2e : ouvrir `/complexite`, passer à la scène 2, réussir un défi avec sa solution, aucune erreur console.
- [ ] Vérifs navigateur : ordinateur, 390 px, mouvement réduit, Échap → chapitre.
- [ ] `npm run build`, `npm run test:unit`, `npx eslint .` → OK ; commit.
