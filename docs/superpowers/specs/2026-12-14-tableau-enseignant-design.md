# Tableau de bord enseignant — conception (courte)

Date : 2026-12-14. Demandé par l'utilisateur : l'accueil `/enseignant` ne montrait que la liste des classes et le
formulaire de création, tout le reste était caché dans chaque classe. « Le dashboard doit être interactif et navigable
avec des graphiques. »

- **Filtre** en haut : « Toutes mes classes » ou une classe ; tout le tableau suit.
- **Chiffres** : élèves, en train de travailler, peut-être bloqués, réussites sur 7 jours.
- **En ce moment** : anneau actifs / bloqués / inactifs / jamais vus (clic sur une part = la liste de ces élèves) ;
  élèves bloqués en premier ; clic sur un·e élève = son code en direct (`StudentLivePanel`).
- **Réussites, 14 derniers jours** : barres par jour (survol = nombre, clic = l'activité de ce jour).
- **Progression** : par classe (toutes) — clic = filtre sur la classe ; par élève (une classe).
- **Où ça bloque** : 5 exercices où le plus d'élèves ont essayé sans réussir ; clic = les élèves, puis leur code.
- **Devoirs** : prochaines dates limites, combien l'ont réussi ; clic = la classe, onglet Devoirs.
- **Activité récente** : réussites et commentaires lus.
- **Classes** : cartes vivantes (« 🟢 4 au travail · 1 bloqué·e »), « Nouvelle classe » dans une fenêtre.
- Rafraîchi toutes les 15 s (page visible). Une route : `GET /api/enseignant/tableau` (rôle relu en base, classes du
  ou de la propriétaire). Calculs purs testés dans `lib/teacherDashboard.ts`. Graphiques SVG maison + Framer Motion
  (comme les statistiques de l'élève), pas de bibliothèque de graphiques.
