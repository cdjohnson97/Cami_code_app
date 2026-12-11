# Le pont de la Corniche au crayon, dans l'appli — design court

## Intention
L'utilisateur a fourni des images de Brazzaville, redessinées en croquis. La tour Nabemba et les tours jumelles
sont déjà dans l'appli ; le pont de la Corniche n'existe qu'en fond d'écran Lively. Il veut le voir apparaître
au hasard dans l'appli, comme les deux autres. **L'église au clocher n'y va pas** (décision de l'utilisateur).

## Approches considérées
- **A. Le pont rejoint les croquis existants, aux mêmes endroits** (choisie par l'utilisateur) : fond léger d'une
  page sur deux du parcours (`SketchCameo`), décors de l'histoire de Kya (~60 % des scènes), diaporama de
  `/login`. Le tirage se fait parmi 3 croquis au lieu de 2.
- B. A, plus de petits croquis dans les sections (cartes des parties de l'accueil, fin de chapitre…) : écartée,
  l'utilisateur veut rester discret.

## Ce qui se construit
- `components/CornicheSketch.tsx` : le pont au crayon, avec le même crayon que les autres
  (`sketch/pencil.tsx` : traits tremblés à graine fixe, `currentColor`, tracé à l'affichage, d'un coup en
  mouvement réduit). Croquis **en largeur**, repris de la géométrie du fond d'écran :
  - deux pylônes en H ;
  - les haubans en éventail (une douzaine par côté et par pylône) ;
  - le tablier légèrement bombé avec son garde-corps, et quelques piles des viaducs d'accès ;
  - la rive, le fleuve en traits horizontaux, deux pirogues, quelques oiseaux.
  - Pas de ville ni de couleurs. Les animations du fond d'écran (voitures, pirogues qui avancent, couleurs des
    haubans) ne viennent pas : seul le dessin se trace.
  - Ordre du tracé : pylônes, tablier, haubans, puis détails et eau.
- `sketch/CitySketch.tsx` : `SKETCHES` gagne `"pont"`, avec sa place en fond de page (en bas à droite, en
  largeur, comme les tours jumelles).
- `app/login/page.tsx` : sa place dans le diaporama (en largeur, posé en bas) ; le diaporama passe par les
  3 croquis à tour de rôle.
- Les commentaires et `CLAUDE.md` (section « Brazzaville au crayon ») sont mis à jour.

## Contraintes
Hors-ligne (aucun fichier à télécharger), lisible en thème clair et sombre, rien de nouveau au rendu serveur
(même graine → même dessin), mouvement réduit respecté.

## Vérification
`npx tsc --noEmit`, `npx eslint .`, `npm run test:unit`. Dans Chromium : le pont dans le fond d'une page, dans
une scène de l'histoire et dans le diaporama de `/login`, en clair et en sombre, sur ordinateur et à 390 px,
sans erreur console.

## Laissé au constructeur
Le détail du dessin (nombre exact de traits, graine, proportions) et l'opacité précise, à régler à l'œil pour
qu'il pèse autant que les deux autres croquis.
