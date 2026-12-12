# Fabriquer Mishka en 3D — le guide

Mishka, la créatrice de Kya, doit devenir un vrai personnage 3D qui bouge. Tu vas fabriquer ses
fichiers avec trois outils gratuits, puis me les envoyer : je m'occupe de tout le reste (conversion,
ordinateur portable, accessoires, apparitions dans l'appli).

Compte une à deux heures la première fois. Il faut le faire **une fois par tenue complète** : au
départ, le **sweat à capuche bleu** et le **pull noir**.

Les étiquettes des boutons peuvent changer un peu d'une version des sites à l'autre : si un nom ne
correspond pas exactement, cherche le bouton le plus proche.

---

## Étape 1 — L'image de Mishka en pose « T »

Les outils 3D ont besoin d'elle **debout, de face, les bras écartés à l'horizontale**, et **sans
l'ordinateur** : sinon l'ordinateur et ses mains seraient soudés à son corps, et elle ne pourrait jamais
saluer ni applaudir.

Fais cette image avec **l'outil qui a créé tes deux images** de Mishka, en lui donnant une de tes images
comme référence, et ce texte (à adapter pour la tenue) :

> Même personnage que l'image de référence, exactement le même visage, les mêmes lunettes rondes
> dorées, les mêmes cheveux noirs bouclés courts, les mêmes créoles dorées et la même montre
> connectée. Style animation 3D. Elle est debout, de face, en pied (de la tête aux chaussures), en
> pose « T » : les deux bras tendus à l'horizontale sur les côtés, paumes vers le bas, doigts écartés,
> jambes légèrement écartées. Pas d'ordinateur, rien dans les mains. Tenue : sweat à capuche bleu
> pétrole avec l'inscription « DEV · BUILD · CREATE » et des motifs de circuits sur la manche, capuche
> baissée, pantalon noir, baskets. Fond blanc uni, éclairage neutre et doux, sans ombre portée.

Pour le **pull noir**, remplace la ligne « Tenue » par : *pull noir col rond, pantalon noir, baskets*.

**Vérifie** avant de passer à la suite :
- on la voit en entier, pieds compris, et rien n'est coupé ;
- les bras sont bien à l'horizontale, les mains séparées du corps ;
- le visage, les lunettes et les cheveux ressemblent bien à Mishka.

Si l'outil le permet, fais aussi **une vue de dos** dans la même pose : la 3D sera bien meilleure
(sans elle, l'outil invente son dos).

## Étape 2 — L'image devient un modèle 3D (Meshy)

1. Crée un compte gratuit sur **Meshy** (meshy.ai).
2. Choisis **Image to 3D**, dépose ton image (et la vue de dos si l'outil propose plusieurs vues).
3. Réglages :
   - **texture : activée** (couleurs et motifs de la tenue) ;
   - **nombre de polygones (polycount) : environ 30 000**, pour que le fichier reste léger ;
   - si on te demande une pose : **T-pose** ou **A-pose**.
4. Lance la génération, puis regarde le modèle en le faisant tourner. Si les lunettes sont fondues dans
   le visage ou si le dos est raté, relance (une autre image, ou avec la vue de dos). Reste sur l'offre
   gratuite : un rendu un peu moins parfait est accepté.
5. **Télécharge au format OBJ** (un `.zip` avec le modèle `.obj`, ses matériaux `.mtl` et ses
   textures), **sans aucune option « rig » ou « animation »**. Ne prends pas le FBX : il peut contenir
   un squelette, et Mixamo refuse alors le modèle (« unable to load your skeleton »).
6. **Tripo** demande de payer pour télécharger : on reste sur Meshy.
7. **Si le fichier pèse plus de 5 Mo** (Meshy peut donner 1,6 million de triangles et 75 Mo malgré le
   réglage), Mixamo le refuse. Envoie-le-moi tel quel (même en `.glb`) : je l'allège à 40 000 triangles
   avec une texture de 2048 px, et je te rends un `.zip` OBJ prêt pour Mixamo.

À savoir : avec l'offre gratuite, ton modèle est public et sous licence **CC BY** : on affichera une
petite mention de l'outil dans Réglages → Application. Note **le nom de l'outil** que tu as utilisé.

## Étape 3 — Le squelette et les animations (Mixamo)

1. Crée un compte gratuit sur **Mixamo** (mixamo.com, d'Adobe).
2. **Upload Character** : dépose **le `.zip` OBJ de l'étape 2 tel quel**, sans le décompresser.
   Si Mixamo affiche « unable to load your skeleton » ou « unable to map your existing skeleton »,
   c'est que le fichier contient déjà un squelette : reprends l'export OBJ sans option de rig.
3. Place les marqueurs sur le modèle : **menton, poignets, coudes, genoux, aine**. Choisis
   **Skeleton LOD : Standard Skeleton (65)**. Valide : Mixamo crée le squelette.
4. Télécharge **le personnage** : bouton **Download**, Format **FBX Binary (.fbx)**, Skin **With Skin**,
   Pose **T-pose**. Renomme-le **`mishka-sweat.fbx`** (ou **`mishka-pull.fbx`** pour le pull noir).
5. Les animations (une seule fois, elles servent à toutes les tenues) : pour chacune, cherche-la dans
   l'onglet **Animations**, clique dessus, puis **Download** avec Format **FBX Binary**, Skin **Without
   Skin**, **30 images par seconde**. Renomme chaque fichier exactement ainsi :

   | Animation à chercher dans Mixamo | Nom du fichier |
   |---|---|
   | Breathing Idle | `idle.fbx` |
   | Waving | `wave.fbx` |
   | Clapping | `clap.fbx` |
   | Talking | `talk.fbx` |
   | Walking (coche **In Place**) | `walk.fbx` |
   | Victory Idle | `cheer.fbx` |
   | Looking Around | `look.fbx` |

   Si une animation n'existe plus sous ce nom, prends la plus proche et garde le nom de fichier.

Le travail sur l'ordinateur (debout, l'ordi en main, une main qui tape) ne vient pas de Mixamo : je
règle cette pose moi-même.

## Étape 4 — Ce que tu m'envoies

Mets tous les fichiers dans **un seul dossier**, par exemple `Documents\Mishka-3D\` :

```
mishka-sweat.fbx
mishka-pull.fbx
idle.fbx  wave.fbx  clap.fbx  talk.fbx  walk.fbx  cheer.fbx  look.fbx
```

Puis dis-moi :
- le chemin du dossier ;
- le nom de l'outil de l'étape 2 (Meshy) ;
- en une phrase, ce qui t'a semblé raté, s'il y a quelque chose (dos, lunettes, cheveux…).

Je convertis les fichiers et je te montre Mishka sous quatre angles, à côté de tes images. **C'est toi
qui décides** si elle te convient avant que je l'intègre dans l'appli.

---

*Pour l'agent qui reprend ce travail : la conversion se fait avec `scripts/mishka-assets.mjs` (plan
`docs/superpowers/plans/2026-12-11-mishka.md`, tâche 7).*

## Pour l'agent : conversion dans l'appli

Une fois les FBX Mixamo reçus (personnage « With Skin » + animations « Without Skin ») :
`node scripts/mishka-assets.mjs <dossier personnage> <dossier animations> [dossier vues]`. Le dossier
personnage contient `mishka-<tenue>.fbx` et la texture `mishka-<tenue>.jpg` (celle du `.zip` OBJ envoyé à
Mixamo). Le script écrit `public/mishka/` et affiche la taille de chaque fichier (3 Mo au plus par tenue).
