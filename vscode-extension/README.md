# KyaCode pour VS Code

Le parcours KyaCode dans VS Code : les mêmes exercices, le même moteur et les mêmes correcteurs que le site.

- **Parcours** (icône KyaCode à gauche) : parties, chapitres (verrouillés comme sur le site) et exercices.
- Un clic sur un exercice ouvre son fichier (`.algo` pour le pseudocode, `.py` pour Python) et le panneau de Kya.
- **▶ Exécuter** (Ctrl+Entrée) et **✓ Vérifier** (Ctrl+Maj+Entrée) en haut du fichier.
- Couleurs, suggestions des blocs du cours et erreurs en direct, aussi pour le pseudocode.
- **Se connecter** ouvre KyaCode dans le navigateur ; la progression suit ensuite le compte (site, téléphone).
  Sans compte, elle reste sur l'ordinateur.
- **SQL** : un fichier `.sql` par mission ; Ctrl+Entrée lance et corrige, le tableau et les étapes sont dans le panneau.
- **Git** : le terminal « KyaCode Git » et les fichiers de la mission dans l'éditeur. Le Git est simulé : rien à
  installer, aucun dossier de l'ordinateur n'est touché.
- **Sites web** (`.html`, la page se dessine pendant la frappe), **Données** (graphiques) et **Jeux** (on joue dans le
  panneau). Toutes ces parties à missions demandent un compte.
- **Mes devoirs** : devoirs, examens et défi de la classe, avec les exercices écrits par le ou la prof.
- Collages limités à 5 par 24 h, comptés avec le site.
- **Compte enseignant** : la vue **Mes élèves en direct** montre chaque classe (élèves bloqué·e·s en tête). Un clic
  ouvre le code de l'élève, relu toutes les 3 s ; le « + » dans la marge laisse un mot sur une ligne, et la réponse
  de l'élève s'affiche dessous. L'élève répond depuis le panneau de Kya.

Réglage : `kyacode.serveur` (adresse du site, par défaut celui de production).

## Développement

```bash
npm install
npm run build          # dist/extension.js (le cours et le moteur viennent de ../src)
./run-tests.sh         # tests d'intégration dans une copie isolée de VS Code
npm run package        # kyacode-<version>.vsix
```

Installer le `.vsix` : VS Code → Extensions → « … » → *Install from VSIX…*.
