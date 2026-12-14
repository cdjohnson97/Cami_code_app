# La classe en direct — conception (courte)

Date : 2026-12-14. Approuvée par l'utilisateur (« vasy »). Première des quatre parties du programme classes /
enseignant·e·s (1. en direct, 2. code en direct + commentaire, 3. devoirs riches, 4. défi de la semaine).

## Pourquoi
Pendant un cours, l'enseignant·e doit voir d'un coup d'œil qui travaille, sur quoi, et surtout qui est bloqué·e,
pour aller l'aider. Ça prépare la partie 2 (ouvrir le code d'un élève).

## Ce qu'on construit
- **Onglet « En direct »** dans la page d'une classe (`/enseignant/classes/[id]`), en premier. Une carte par élève :
  point vert si actif (signe de vie < 2 min), exercice et chapitre ouverts, depuis combien de temps, essais ratés,
  💻 si c'est dans VS Code, ✓ si l'exercice est déjà réussi. Inactif : gris, « vu il y a … ».
- **Bloqué·e** (orange, en haut) : actif, exercice pas réussi, et plus de 10 min sur cet exercice **ou** plus de 5
  essais ratés. Puis les actifs, puis les inactifs (par nom).
- Rafraîchi toutes les **10 s** tant que l'onglet est affiché et la page visible.
- **Côté élève** : le site envoie un signe de vie toutes les **30 s** tant que la page est visible, qu'un compte est
  connecté et qu'il y a eu une action (clavier, souris, toucher) dans les 2 dernières minutes. Il envoie le dernier
  exercice touché (`lastPlace`) et ses essais ratés. L'extension VS Code fait pareil avec son signe de vie existant.
  Le serveur n'écrit rien si l'élève n'a pas de classe.

## Choix techniques (les miens)
- Données : `users.live = { seenAt, exerciseId, since, fails, via: "web" | "vscode" }`. `since` est gardé tant que
  l'exercice ne change pas (calculé côté serveur). `users.vscode` reste pour l'affichage côté élève.
- Routes : `POST /api/presence` (session du site), `POST /api/app/presence` (jeton VS Code, déjà là, écrit aussi
  `live`), `GET /api/classes/[id]/live` (propriétaire ou admin, rôle relu en base). Calculs purs et testés dans
  `lib/classLive.ts`.
- Rafraîchissement par interrogation régulière (pas de SSE) : simple, marche partout derrière Render.

## Hors du périmètre
Voir le code (partie 2), alertes sonores, historique des séances, vue élève de la présence des autres.
