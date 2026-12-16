# KyaCode pour VS Code

Le parcours KyaCode dans VS Code : les mêmes exercices, le même moteur et les mêmes correcteurs que le site.

- **Parcours** (icône KyaCode à gauche) : parties, chapitres (verrouillés comme sur le site) et exercices.
- Un clic sur un exercice ouvre son fichier (`.algo` pour le pseudocode, `.py` pour Python) et le panneau de Kya.
- **▶ Exécuter** (Ctrl+Entrée) et **✓ Vérifier** (Ctrl+Maj+Entrée) en haut du fichier.
- Couleurs, suggestions des blocs du cours et erreurs en direct, aussi pour le pseudocode.
- **Se connecter** ouvre KyaCode dans le navigateur ; la progression suit ensuite le compte (site, téléphone).
  Sans compte, elle reste sur l'ordinateur.
- Collages limités à 5 par 24 h, comptés avec le site.
- **Compte enseignant** : la vue **Mes élèves en direct** montre chaque classe (élèves bloqué·e·s en tête). Un clic
  ouvre le code de l'élève, relu toutes les 3 s ; le « + » dans la marge laisse un mot sur une ligne.

Réglage : `kyacode.serveur` (adresse du site, par défaut celui de production).

## Développement

```bash
npm install
npm run build          # dist/extension.js (le cours et le moteur viennent de ../src)
./run-tests.sh         # tests d'intégration dans une copie isolée de VS Code
npm run package        # kyacode-<version>.vsix
```

Installer le `.vsix` : VS Code → Extensions → « … » → *Install from VSIX…*.
