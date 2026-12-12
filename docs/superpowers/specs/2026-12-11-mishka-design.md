# Mishka, la créatrice de Kya — design

Date : 2026-12-11. Statut : à valider par l'utilisateur (relu par un constructeur indépendant).

## Intention

KyaCode a une mascotte, Kya, qui est un robot. L'utilisateur veut un personnage **humain** auquel
l'élève peut s'identifier : **Mishka**, une jeune développeuse congolaise (Brazzaville) aux lunettes
rondes dorées, cheveux bouclés, créoles dorées, montre connectée, qui travaille sur son ordinateur
portable. Deux images de référence fournies par l'utilisateur (sweat à capuche bleu « DEV · BUILD ·
CREATE » avec motifs de circuits ; pull noir) et une vidéo de 8 s (balancement, frappe au clavier)
fixent son allure.

**Son rôle** (décidé par l'utilisateur) : **c'est elle qui a créé Kya**, et elle passe voir comment
Kya évolue. Cohérent avec l'histoire actuelle (« un petit robot né à Brazzaville » qui a ensuite
appris à coder) : Mishka l'a programmée, Kya a grandi en apprenant avec l'élève.

## Objectifs

1. Mishka en **vrai modèle 3D animé** (squelette + animations de personnage), **fidèle aux images**
   (« garde le personnage comme elle est »), aux mouvements réalistes. Pas de vidéo.
2. Elle **apparaît au hasard** pour : travailler sur son ordinateur, féliciter l'élève, saluer,
   discuter avec Kya.
3. L'écran de son ordinateur montre **du vrai code** (plus le faux texte des images : « yython »,
   Kinshasa).
4. Elle **remplace la Kya « en vrai »** (`HumanKya3D`) de l'atelier.
5. On peut **l'habiller et changer sa tenue** dans l'atelier.

## Non-objectifs

- Pas de changement de l'histoire de Kya (`/kya`) pour l'instant (pourra venir plus tard).
- Pas de personnalisation du visage, de la peau ou des cheveux : Mishka reste elle-même.
- Pas de voix ni de son propre à Mishka (les sons existants de l'app restent).
- Kya reste la mascotte principale partout où elle est aujourd'hui.

## Anti-objectifs (échec même si « ça marche »)

- Mishka qui ne ressemble plus aux images (style « formes simples » comme `HumanKya3D`).
- Mishka qui gêne l'élève pendant qu'il écrit du code ou lit un énoncé.
- Une appli plus lente au chargement : le modèle ne doit jamais être dans le premier chargement.
- Une Mishka qui ne marche plus hors-ligne une fois l'appli installée.

## Approches envisagées

- **A. Modèle 3D généré depuis une image, avec squelette et animations Mixamo — choisie par
  l'utilisateur.** Seule option fidèle à l'allure *et* aux mouvements réalistes. Coût : l'utilisateur
  génère les fichiers sur des services en ligne avec son propre compte ; quelques Mo à charger.
- B. L'image découpée en morceaux et animée en 2D : fidèle, mais mouvements de marionnette, toujours
  de face, bras cachés derrière l'ordinateur à redessiner. Écartée.
- C. Améliorer `HumanKya3D` (formes three.js) : pas de dépendance externe, mais ne ressemblera jamais
  aux images. Écartée.

## Contraintes

- Next 16, React, three `^0.187`, `@react-three/fiber` 9, `@react-three/drei` 10 (déjà installés :
  `useGLTF`, `useAnimations` disponibles, **aucune nouvelle dépendance** prévue).
- three.js seulement en `lazy()`, une seule `Canvas` par écran, `dpr` plafonné à 1.75, pas de shadow
  map (règles de `CLAUDE.md` pour la mascotte 3D).
- Hors-ligne : aucun CDN. Les fichiers du modèle sont servis par l'appli. Le service worker
  (`app/sw.js/route.ts`) ne met en cache que `/_next/static` et `/icons` : il faut y ajouter le
  dossier des modèles (cache d'abord, mis en cache au premier affichage, pas à l'installation).
- `prefers-reduced-motion` et absence de WebGL : image fixe de Mishka (pas de 3D, pas d'apparition
  animée).
- Textes : genre et accords via `accord()` quand Mishka s'adresse à l'élève ; « intelligence
  artificielle » en entier dans tout texte lié à l'histoire.
- Préférences synchronisées : toute nouvelle préférence va dans `PREFERENCE_KEYS` **et** dans le
  schéma de `lib/cloud/shape.ts`.
- L'utilisateur crée lui-même les comptes sur les services de génération ; l'agent ne crée aucun
  compte et ne télécharge rien sans accord.

## Fabrication du modèle (étapes de l'utilisateur, guidées par l'agent)

1. **Image de référence en pose « T »** : Mishka de face, en pied, bras écartés à l'horizontale,
   **sans ordinateur**, fond uni, même style que les images fournies. Générée avec l'outil qui a fait
   les deux images. Une image par tenue complète (au minimum : sweat à capuche bleu, pull noir).
2. **Image → modèle 3D** : un service d'image-vers-3D (Meshy ou Tripo, offre gratuite), export
   `.glb` texturé.
3. **Squelette + animations** : Mixamo (Adobe, gratuit) : rig automatique, puis animations
   téléchargées **sans peau** sur le même squelette : repos (respiration), frappe au clavier assise ou
   debout, salut de la main, applaudissements, parler en gesticulant, marche, pouce levé / joie.
4. L'utilisateur dépose les fichiers dans un dossier ; l'agent les assemble (un `.glb` par tenue +
   un `.glb` d'animations partagées), les allège (Draco/meshopt, textures en WebP ≤ 1024 px) et les
   range dans `public/mishka/`.

L'agent écrit ces étapes en détail (réglages, noms des animations, angle et cadrage de l'image) dans
un guide, `docs/mishka-modele-3d.md`, **avant** tout code.

**Validation du modèle (étape bloquante)** : avant toute intégration, l'agent affiche le modèle
généré sous tous les angles, à côté des images de référence ; l'utilisateur dit oui ou non. Si une
image de face donne un dos ou des lunettes ratés, on refait avec plusieurs vues (face, profil, dos).

**Ordre du travail (décision de l'agent)** : pendant que l'utilisateur fabrique les fichiers, l'agent
fait tout ce qui n'en dépend pas : répliques et règles d'apparition (`lib/`, testées), ordinateur 3D et
son écran de code, préférences, réglages. Pas de modèle de démonstration téléchargé : l'intégration
3D commence avec les vrais fichiers de l'utilisateur. Tout est derrière une vérification « fichiers
présents » : sans eux, Mishka n'apparaît nulle part et **`HumanKya3D` reste dans l'atelier** ; il
n'est supprimé que quand Mishka la remplace pour de bon.

**Poids (décision de l'agent)** : viser 3 Mo au plus par tenue (textures 1024 px en WebP, maillage
compressé), animations partagées à part. Rien n'est préchargé : téléchargé à la première apparition,
puis gardé pour le hors-ligne.

## Décisions de l'utilisateur après relecture

- **Au travail, debout, l'ordinateur en main**, comme sur les images et la vidéo (pas de bureau ni de
  chaise). Les animations Mixamo de frappe étant surtout assises, la pose « tient l'ordinateur et tape
  d'une main » est ajustée par l'agent (bras et mains posés sur les os, au-dessus d'une animation de
  repos debout).
- **KyaCode reste gratuit** : une mention de l'outil de génération 3D (licence CC BY) dans Réglages
  → Application suffit.
- **Offres gratuites seulement** : si le premier rendu n'est pas assez fidèle, on réessaie avec
  plusieurs vues et d'autres réglages, sans abonnement payant. Un rendu un peu moins parfait est
  accepté.

## Ce qu'on construit

### Composant `Mishka3D` (`components/mishka/Mishka3D.tsx`, chargé en `lazy()`)

- Mention de licence : Réglages → Application, une ligne « Modèle 3D
  de Mishka créé avec … (CC BY) ».
- Charge le `.glb` de la tenue choisie + les animations partagées ; joue une **humeur** avec fondu
  enchaîné entre animations : `idle`, `typing`, `wave`, `clap`, `talk`, `walk`, `cheer`.
- **Une `Canvas` à elle**, petite, seulement le temps d'une visite (exception assumée à la règle
  « une seule `Canvas` par écran » : Kya garde la sienne, en 3D, sur l'accueil, les statistiques, le
  bac à sable et le voyage). Pour « regarder Kya », Mishka tourne la tête vers la position à l'écran
  de Kya, lue dans la page. Pas de scène commune.
- La tête suit doucement la souris (ou se tourne vers Kya quand elles discutent), clignement des yeux
  si le modèle a des « blend shapes », sinon rien.
- **L'ordinateur portable** est un objet three.js fait par l'agent, accroché aux mains pendant
  `typing` (et posé/absent dans les autres humeurs). Son écran est une texture `<canvas>` où du **vrai
  code s'écrit en direct**, un code qui parle de Kya, par exemple :
  ```python
  class Kya:
      def __init__(self):
          self.chapitres = []
      def apprendre(self, chapitre):
          self.chapitres.append(chapitre)
  ```
  Thème de l'éditeur aux couleurs de KyaCode.
- **Accessoires** posés sur les os (tête, cou) : objets three.js faits par l'agent.
- Repli : image fixe (`public/mishka/mishka.webp`, rendu du modèle) si pas de WebGL ou mouvement
  réduit.

### Apparitions (`components/mishka/MishkaCameo.tsx` + `lib/mishka.ts` pour la logique pure)

- **Au travail** : de temps en temps, sur une page du parcours (pas sur un chapitre ouvert sur un
  exercice), Mishka entre en bas d'un coin, s'installe et code quelques secondes, puis repart.
  Fréquence : une page sur quatre environ, au plus une fois par minute.
- **Félicitations** : quand l'élève réussit un exercice (`completeExercise`), une fois sur trois
  environ, et à chaque fin de chapitre (en plus de la célébration existante) : elle applaudit ou
  lève le pouce, avec une bulle.
- **Avec Kya, sur l'accueil** : quand le spectacle de l'accueil (`KyaStage`) est au repos, Mishka
  arrive parfois, salue Kya, et elles échangent deux ou trois répliques (bulles alternées), puis elle
  repart.
- **Jamais** pendant la frappe dans un éditeur (focus dans `CodeEditor`), ni sur `/kya`, `/login`,
  les pages admin/enseignant/élève, ni pendant l'écran de lancement ou une fenêtre modale.
- Un clic sur Mishka : elle salue et dit une réplique.
- Réglages → interrupteur « Mishka passe me voir » (préférence `mishkaOn`, synchronisée, activée par
  défaut).

### Répliques (`lib/mishkaLines.ts`, pures et testées)

Choisies selon la vraie progression (`achievements()`), au genre de l'élève (`accord()`), avec son
prénom s'il est connu. Ton : fière de Kya, reconnaissante envers l'élève. Exemples :
- à l'élève : « Grâce à toi, Kya comprend les fonctions maintenant. Bravo ! »
- à Kya : « Tu as appris les boucles ? Je ne t'avais jamais montré ça ! » — Kya : « C'est
  [prénom] qui m'a appris ! »
- au travail (bulle courte, rare) : « Je prépare la prochaine version de Kya… »

Une quarantaine de répliques au départ, réparties par situation et par partie du cours.

### Atelier

- L'interrupteur « 🤖 Robot / 👧🏾 En vrai » devient « 🤖 Kya / 👩🏾‍💻 Mishka ». `HumanKya3D` est
  **supprimé** (et ses tenues 3D propres).
- Onglet Mishka : **garde-robe** à elle (préférence `mishkaLook`, synchronisée) :
  - **tenues complètes** (un modèle chacune) : sweat à capuche bleu (offert), pull noir (offert),
    d'autres plus tard selon les images que l'utilisateur générera ;
  - **accessoires** (objets ajoutés) : rien, casquette, foulard (wax), bonnet, casque audio,
    écharpe ; certains offerts, d'autres à débloquer **avec les mêmes paliers que Kya**
    (`kyaUnlocks.ts` : 5 exercices, 1 chapitre, 25 exercices, 1 partie, tout le parcours).
    Répartition (décision de l'agent) : rien et casquette offerts ; foulard wax à 5 exercices,
    bonnet à 1 chapitre, casque audio à 25 exercices, écharpe à 1 partie, et une tenue dorée « fin du
    parcours » pour tout le parcours.
- « Par le code » reste pour Kya seulement.

## Vérification

- Tests unitaires (Vitest) : choix des répliques (situation, progression, genre, prénom), règles
  d'apparition (fréquence, pages interdites, pas pendant la frappe), validation de `mishkaLook` et
  `mishkaOn`.
- Navigateur (Playwright, `tests/e2e`) : apparition au travail, félicitations après un exercice
  réussi, dialogue avec Kya sur l'accueil, changement de tenue dans l'atelier, aucune erreur console,
  ordinateur et 390 px, thème clair et sombre, mouvement réduit (image fixe).
- Production : Mishka disponible hors-ligne après un premier affichage ; premier chargement de
  l'appli non alourdi (le `.glb` n'est demandé qu'à la première apparition).

## Laissé au constructeur

- Les durées exactes, les courbes de fondu entre animations, la taille à l'écran et le coin choisi.
- La forme exacte des accessoires et de l'ordinateur 3D, tant qu'ils vont avec le style du modèle.
- Le découpage des fichiers et la façon d'assembler / compresser les `.glb`.
- Le texte exact des répliques, dans le ton décrit plus haut.
