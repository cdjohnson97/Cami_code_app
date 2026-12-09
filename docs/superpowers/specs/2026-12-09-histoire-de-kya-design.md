# L'histoire de Kya — page `/kya`

Design court, 2026-12-09. L'utilisateur a demandé une page où Kya se présente et raconte son
parcours, avec seulement la mascotte et des animations liées à ce qu'elle dit, interactive, qui
invite à la fin à vivre son histoire et à créer une IA comme elle. Consigne : « surprends-moi » —
les choix ci-dessous sont donc les miens.

## Intention

Donner envie de commencer. Le parcours existe déjà (4 parties, l'histoire du voyage de Kya dans
`curriculum.ts`) ; cette page le raconte comme une petite histoire animée dont l'élève est acteur,
et finit sur la révélation du projet final : `Assistant("Kya")`. À la fin du parcours, c'est
l'élève qui construit Kya, puis sa propre IA.

## Ce qui est décidé (mes choix)

- **Une vraie page** `/kya` (« L'histoire de Kya »), dans `lib/routes.ts` comme les autres vues
  (lien partageable, disponible hors ligne). Plein écran : ni barre latérale ni menu, seulement
  Kya, le texte qu'elle dit et ce qui l'illustre. Lien depuis l'accueil et la barre latérale.
- **Des scènes**, une à la fois, avec des points de progression, « Suivant », les flèches du
  clavier et « Quitter ». Kya (3D, grande) parle dans un texte qui s'écrit lettre par lettre ; son
  humeur suit chaque phrase. Le fond change de couleur avec la partie du cours.
  1. **Elle dort** (nouvelle humeur `sleep`, nuit étoilée, « Z z z »). On la touche pour la
     réveiller.
  2. **Bonjour** : elle se présente et demande le prénom (enregistré comme dans la fenêtre de
     bienvenue ; si on le connaît déjà, elle le dit).
  3. **Partie 1 · variables et conditions** : on remplit sa valise en cliquant sur des étiquettes
     `vol = 220`… ; le total se calcule et un `SI total <= 500 ALORS` s'évalue sous nos yeux.
  4. **Boucles** : « Exécuter » une boucle `POUR i DE 1 A 5` : Kya saute cinq fois, compteur à l'écran.
  5. **Partie 2 · Python** : un bouton traduit le pseudocode en Python ligne par ligne ; un avion
     traverse l'écran.
  6. **Partie 3 · classes** : chaque clic sur `Robot("…")` fait apparaître un petit robot ami avec
     son nom.
  7. **Partie 4 · IA** : on lui apprend à reconnaître les aliments sucrés. Un vrai neurone à une
     entrée (le taux de sucre) apprend un seuil à partir des exemples donnés, puis devine seul trois
     nouveaux aliments. Si on lui donne de mauvais exemples, elle se trompe : c'est la leçon.
  8. **Le secret** : le dernier projet du parcours s'appelle `Assistant("Kya")`. On donne un nom et
     une couleur à sa future IA, et le code `mon_ia = Assistant("…")` s'écrit en direct.
  9. **Finale** : confettis, « Vivre mon histoire » (premier chapitre non terminé) et la carte.
- **Mouvement réduit** : texte affiché d'un coup, pas de sauts ni de décor animé ; tout reste
  utilisable.

## Approches envisagées

1. **Scènes pilotées par l'état, une seule Kya 3D gardée d'une scène à l'autre** (choisie) : une
   seule toile WebGL, Kya ne se recharge pas, transitions de décor et de widgets en Framer Motion.
2. Défilement vertical façon « scrollytelling » : élégant sur ordinateur, mais il faut une Kya
   collée à l'écran et les interactions se mélangent au défilement, surtout sur téléphone.
3. Une vidéo ou une animation Lottie : pas interactive, et lourde.

## Laissé au constructeur

Textes exacts, durées, couleurs de fond, liste des aliments et de leur taux de sucre, noms des
robots amis.
