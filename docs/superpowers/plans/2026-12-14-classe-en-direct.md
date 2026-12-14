# La classe en direct — plan

> Exécution native (inline), demandée par l'utilisateur (« vasy »).

**Goal:** onglet « En direct » dans la page d'une classe : qui travaille, sur quoi, depuis quand, qui est bloqué·e.
**Architecture:** l'élève envoie un signe de vie (site toutes les 30 s, VS Code toutes les 2 min) qui écrit
`users.live` ; la page enseignant interroge `GET /api/classes/[id]/live` toutes les 10 s. Calculs purs dans
`lib/classLive.ts`.
**Spec:** `docs/superpowers/specs/2026-12-14-classe-en-direct-design.md`

## Global Constraints
- Actif = signe de vie < 2 min. Bloqué = actif, pas réussi, et (> 10 min sur l'exercice ou > 5 essais ratés).
- Site : signe de vie toutes les 30 s, page visible, compte connecté, action dans les 2 dernières minutes.
- Enseignant : rafraîchi toutes les 10 s, onglet affiché et page visible.
- Toute route relit le rôle en base ; ids validés par `ObjectId.isValid` ; rien n'est écrit sans classe.

## Review Focus
- Élève sans classe : le POST ne doit rien écrire (204).
- Élève qui change d'exercice : `since` repart de maintenant ; même exercice : `since` gardé.
- Enseignant d'une autre classe, élève : 403 sur `/live`.
- Exercice inconnu ou id bizarre : ignoré (`cleanExerciseId`), pas de plantage.
- Élève jamais vu : carte « pas encore vu·e », pas d'erreur.

---

### Task 1: calculs purs `lib/classLive.ts`
- Produces: `ACTIVE_MS = 120_000`, `STUCK_MS = 600_000`, `STUCK_FAILS = 5`;
  `type Live = { seenAt: number; exerciseId: string | null; since: number; fails: number; via: "web" | "vscode" }`;
  `nextLive(prev: Live | null, beat: { exerciseId: string | null; fails: number; via }, now): Live` (garde `since` si
  même exercice) ; `liveCard(student: { id; name; live: Live | null; completed: Record<string, boolean> }, now)` →
  `{ id, name, state: "stuck" | "active" | "idle" | "never", seenAt, via, exerciseId, exerciseTitle, chapterTitle, since, fails, done }` ;
  `liveBoard(students, now)` triés : stuck, active, idle, never, puis nom.
- Test `tests/unit/classLive.test.ts` : seuils exacts (10 min pile = pas bloqué, 10 min + 1 s = bloqué ; 5 ratés = pas
  bloqué, 6 = bloqué), réussi jamais bloqué, inactif > 2 min, ordre du tableau, `since` gardé / remis.

### Task 2: routes
- `POST /api/presence` (session) : corps `{ exerciseId, fails }` → si `users.classId` absent : 204 ; sinon
  `users.live = nextLive(...)`, 200. Limite 20 appels / 5 min par utilisateur.
- `POST /api/app/presence` (jeton) : écrit aussi `users.live` (via `"vscode"`, `fails` reçu).
- `GET /api/classes/[id]/live` : propriétaire ou admin (rôle relu), lit `members`, leurs `live` et `progress.completed`,
  renvoie `{ now, students: liveBoard(...) }`, `cache-control: no-store`.
- Vérification : `npx tsc --noEmit`.

### Task 3: signe de vie côté site et VS Code
- `components/LiveBeat.tsx` monté par `AppShell` : si connecté, toutes les 30 s, page visible et action < 2 min →
  `POST /api/presence` avec `lastPlace.exerciseId` et `failedAttempts[exerciseId]`. Aussi juste après une action qui
  suit une pause.
- Extension : `beat()` envoie `fails: failedThisSession[panelExercise]`.

### Task 4: onglet « En direct »
- `components/staff/LiveBoard.tsx` : grille de cartes (bloqué orange, actif vert, inactif gris), légende, « mis à jour
  il y a N s », rafraîchi toutes les 10 s quand monté et page visible.
- Onglet `live` en premier dans `/enseignant/classes/[id]`, ouvert par défaut.
- Vérification : navigateur avec `/api/classes/x/live` simulé (fetch remplacé dans la page), zéro erreur console ;
  tests unitaires, tsc, eslint.
- Changelog 1.12.0 + note CLAUDE.md.
