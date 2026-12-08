# KiaCode — nouveau nom, palette bleue et écran de lancement épuré

Date : 2026-12-08 · Branche : `feat/kiacode` (partie de `chore/remise-en-ordre`, PR #7)

## Intention

L'application change d'identité : elle s'appelle **KiaCode**, sa mascotte s'appelle **Kia**, et le
rose disparaît au profit d'un bleu marine **#014F86** avec des touches de blanc. L'écran de
lancement perd son texte pour ne garder que la mascotte.

## Décisions prises avec l'utilisateur

- Nom de l'app : **KiaCode**, partout où il est visible.
- Nom de la mascotte : **Kia** (histoire du cours, messages, illustrations).
- Couleur principale : **#014F86** et ses variantes, à la place du rose, sur la plateforme et la
  mascotte. Mascotte en bleu avec des touches blanches.
- Écran de lancement : retirer le texte.

## Propositions de l'agent (non contestées, à corriger si besoin)

- **Lancement** : retirer les lettres C·a·M·I, le slogan et le « CaMI… » gris affiché pendant
  le chargement. Restent la mascotte (arrivée + salut) et la barre de progression.
- **Mascotte A** : corps bleu, visière/visage blanc, antenne bleu clair (pas B, presque toute
  blanche, qui disparaîtrait sur le fond blanc).
- **Fond** : le beige chaud (#F3EFE7) devient un blanc froid (#F4F7FB), papier #FFFFFF.
- **Partie 4 (IA)** : passe du bleu #2D6FB0 à un cyan, pour rester distincte du nouvel accent.

## Palette

| Jeton | Clair | Sombre |
|---|---|---|
| `--accent` | #014F86 | #5AA8E0 |
| `--accent-hover` | #013A63 | #7DBCEB |
| `--accent-soft` | #DCEAF6 | #13304A |
| `--accent-ink` (texte sur accent) | #FFFFFF | #04121F |
| `--bg` | #F4F7FB | bleu nuit (#0F1622) |
| `--paper` | #FFFFFF | #172131 |

Encres, bordures, ombres, éditeur de code (mot-clé rose → bleu clair), confettis et
`theme_color` suivent la même teinte. Vert (réussite), ambre et rouge (erreur) ne changent pas.

## Périmètre du renommage

- **Visible** : titres d'onglet, métadonnées, manifeste PWA (nom, `short_name`, couleurs), logo
  de la barre latérale, accueil, connexion, certificat, badges, glossaire, 404, bannière
  d'installation, admin, textes du cours (~40 mentions dans `curriculum.ts`), illustrations,
  README, CLAUDE.md, DEPLOY.md.
- **Exercices** : le projet final crée `Assistant("CaMI")` (énoncé, code de départ, solution).
  Remplacé par `Assistant("Kia")` partout de façon cohérente, puis **vérification** : chaque
  solution du chapitre passe toujours le correcteur et chaque code de départ échoue toujours.
- **Non renommé, exprès** : identifiants internes (`cami_state_v1`, clés `sessionStorage` et
  `localStorage`, base MongoDB `cami`, classes CSS `cami-swal-*`, variable
  `CAMI_CLOUD_ENABLED`, nom du dossier et du dépôt). Les renommer effacerait la progression
  des élèves ou casserait les déploiements, sans rien changer à l'écran.

## Hors périmètre

- Nouveau logo (le `</>` reste, recoloré).
- Nouvelle animation de mascotte : on garde marche + salut, on change seulement les couleurs.

## Laissé à l'implémentation

- Nuances exactes des ombres et du bleu nuit en sombre, à ajuster à l'œil dans le navigateur.
- Icônes PWA, favicon et `apple-icon` régénérés depuis le SVG de la mascotte recolorée.

## Vérification

`tsc`, `eslint` (0 erreur), `next build` ; navigateur : lancement, accueil, carte, chapitre,
voyage entre chapitres (mascotte 3D), thème clair et sombre, connexion, manifeste ; script de
vérification des exercices modifiés.
