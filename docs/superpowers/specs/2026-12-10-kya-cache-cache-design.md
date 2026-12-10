# Accueil : Kya écrit « KyaCode », puis joue à cache-cache (design court)

Date : 2026-12-10. Approuvé par l'utilisateur (« oui avec le jeu, vas-y »).
Remplace la scène décrite dans `2026-12-09-kya-stage-design.md` (Kya debout sur le mot qui emporte
les lettres).

## Intention

L'utilisateur voulait une autre animation de Kya avec le mot « KyaCode » sur l'accueil. Parmi trois
pistes, il a choisi : **d'abord Kya écrit le titre en code, puis, après quelques secondes, elle joue à
cache-cache**, avec un vrai petit jeu (on la trouve en touchant la lettre).

## Ce qu'on voit

1. **Intro (une fois par visite, ~4–5 s)** : un petit terminal apparaît à la place du mot. Kya,
   à côté, tape `print("KyaCode")` lettre par lettre (humeur `coding`), appuie sur Entrée ; la sortie
   `KyaCode` s'affiche puis chaque lettre s'envole vers sa place dans le grand mot. Le terminal
   disparaît, Kya salue. Les visites suivantes de l'accueil (même session) : le mot apparaît comme
   avant (lettres qui sautent en place), sans terminal.
2. **Cache-cache (quelques secondes après)** : bulle « On joue à cache-cache ? Trouve-moi ! », Kya
   saute par-dessus le mot et disparaît derrière. Elle change de cachette toutes les 2–3 s : son
   antenne puis ses yeux dépassent derrière une lettre haute (K, C, d) ; parfois le « o » de « Code »
   devient son visage et fait un clin d'œil.
   - Toucher la lettre où elle est → elle bondit hors du mot : « Trouvée ! 🎉 ».
   - Mauvaise lettre → la lettre tremble, petit « Raté ! ».
   - Personne ne la trouve en 15 s → elle ressort seule : « Coucou ! ».
   Ensuite elle reste à côté du mot 15–20 s (petits gestes), puis nouvelle partie.
3. Survol des lettres à la souris : elles sautillent comme des touches de piano.

## Contraintes

- Kya reste la mascotte 3D (une seule toile, `size` 104), le mot reste du vrai texte (lisible,
  accessible). Le visage dans le « o » est un petit SVG.
- Mouvement réduit : pas d'intro ni de jeu, mot immobile, Kya debout à côté.
- Rien n'est écrit dans le store (clé `sessionStorage` `cami_home_intro_shown`, préfixe interne
  habituel).
- Pendant le jeu, les lettres sont des boutons accessibles au clavier ; un message pour lecteur
  d'écran annonce le jeu.

## Approches envisagées

- **Retenue** : garder la structure de `KyaStage` (Kya déplacée par des valeurs `x`/`y`, lettres
  animées par `useAnimate`) et réécrire la chorégraphie. Pour « derrière le mot », la couche de Kya
  est découpée (`clip-path`) au niveau du haut des lettres pendant qu'elle se cache.
- Kya en SVG plat pour cette scène : plus facile à cacher, mais différente du reste de l'appli.
- Animation Lottie : figée, pas de jeu possible, et Kya n'y ressemblerait pas.

## Laissé au constructeur

Durées exactes, hauteur de découpe et de « coup d'œil » (réglées à l'écran), forme du terminal.

## Ajouts demandés le 2026-12-10 (approuvés)

- **Kya marche sur les lettres** entre les parties (comme l'ancienne scène) : après l'intro, elle
  grimpe sur le mot et s'y promène à petits pas (gestes de temps en temps), puis saute pour le
  cache-cache ; après chaque partie elle remonte sur le mot. Aux visites suivantes, elle commence
  debout sur le mot.
- **L'histoire de Kya comme point de départ** : à la toute première ouverture (rien de sauvegardé
  sur l'appareil — pas de prénom demandé, aucun exercice — et histoire jamais vue), `/` mène
  directement à `/kya` (remplacement d'URL, pas de nouvelle entrée d'historique) ; la fenêtre
  « Bienvenue » n'y est pas affichée. L'histoire est **vue dès qu'on l'ouvre** (quitter au milieu
  compte comme vue, décision de l'utilisateur). Les liens directs ne sont jamais redirigés ; une
  personne déjà connectée (compte existant sur un nouvel appareil) est renvoyée à l'accueil dès que
  la session est connue. Fin de l'histoire : « Commencer le chapitre 1 », « Se connecter » (si les
  comptes sont activés et qu'on n'est pas connecté), et un lien vers l'accueil.
