# Kya se promène sur l'accueil et joue avec les lettres de « KyaCode »

> **Remplacé le 2026-12-10** par `2026-12-10-kya-cache-cache-design.md` (intro en code + cache-cache).

Design court, approuvé le 2026-12-09.

## Intention

Sur l'accueil, Kya paraît coincée : ses « promenades » se font dans son propre carré de 140 px.
L'utilisateur veut qu'elle marche sur toute la largeur et qu'elle joue avec les lettres du nom :
les sortir une par une puis les remettre. Le but est une mascotte vivante et drôle, qui donne envie
de rester sur l'accueil.

## Ce qui est décidé

- **Une scène** en haut de l'accueil, sur toute la largeur de la colonne principale (pas sur la
  barre latérale). Kya (environ 110 px, 3D) et le mot « KyaCode » (environ 52 px, plus grand qu'avant)
  posés sur le même sol. Le mot reste le titre visible de la page.
- **Marche** : Kya marche d'un point à l'autre de la scène, le corps tourné dans le sens de la
  marche, s'arrête, regarde l'utilisateur, fait parfois un geste (applaudir, saluer, bras croisés).
  C'est le conteneur qui se déplace ; les petites promenades internes au carré 3D sont coupées ici.
- **Jeu des lettres** : quelques secondes après l'arrivée, puis environ toutes les 25 s. Pour chaque
  lettre : Kya marche jusqu'à elle, la tire (la lettre s'écrase un peu puis jaillit), la tient
  au-dessus de sa tête, la fait tourner, puis la remet en place avec un petit rebond.
  Parfois (environ 1 fois sur 3), deux lettres voisines se retrouvent inversées (« KayCode ») :
  Kya a l'air perplexe, les remet dans l'ordre, puis applaudit à la fin.
- Toucher Kya garde son effet (saut + salut + bulle).
- **Mouvement réduit** : ni marche ni jeu ; Kya reste immobile à côté du mot.

## Révision du 2026-12-09 (demande de l'utilisateur)

- **Au départ, Kya est debout sur le mot** et s'y promène à petits pas. Au bout de **20 s**, elle saute
  à terre (« À moi de jouer ! ») pour jouer ; à la fin de la partie, elle remonte sur le mot, et ainsi
  de suite (20 s sur le mot entre deux parties).
- **Elle emporte chaque lettre** : après l'avoir tirée, elle marche avec la lettre au-dessus de la
  tête (environ 70 à 130 px, du côté où il y a de la place), la fait tourner, revient et la remet.
  L'inversion arrive quand elle la ramène dans la case voisine, puis elle corrige.
- Mouvement réduit : elle reste debout sur le mot, immobile.

## Approches envisagées

1. **Le conteneur de Kya se déplace dans une scène HTML, les lettres sont des éléments animés**
   (Framer Motion `useAnimate`, choisi). Réutilise la Kya 3D existante, une seule toile WebGL,
   lettres restent du vrai texte (accessible, net).
2. Agrandir la toile 3D à toute la largeur et faire les lettres en 3D : plus cohérent visuellement,
   mais toile WebGL énorme (coûteuse), texte 3D flou et inaccessible, gros travail.
3. Tout en SVG/CSS sans 3D : léger, mais on perd la Kya 3D qui vient d'être faite.

## Laissé au constructeur

Vitesses, durées, hauteur exacte de levée des lettres, choix des gestes pendant les pauses ; une
humeur 3D « lift » (bras levés, regard vers le haut) et deux props 3D (`facing`, `wander`) pour
orienter la marche et couper la promenade interne.
