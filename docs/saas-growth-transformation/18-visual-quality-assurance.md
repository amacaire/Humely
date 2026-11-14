# 18 · Assurance qualité visuelle

## Outillage [V]

Chromium (Playwright via le cache `npx`, `playwright-core`), bibliothèques système manquantes extraites localement dans le dossier temporaire (rien installé sur le système ni dans le dépôt). Scripts de capture et de mesure dans le dossier temporaire de session, **hors dépôt** : à recréer selon la note `reference-local-verification`. Non disponibles dans cette mission : Lighthouse, axe-core.

## Viewports inspectés

| Nom | Taille |
|---|---|
| Grand bureau | 1440 × 900 |
| Portable | 1280 × 720 |
| Tablette | 820 × 1180 |
| Mobile | 390 × 844 (et 360 × 740 pour l'accueil et Simulation) |

## Captures

- `screenshots/before/` : 60 captures pleine page (15 routes × 4 tailles), état au 2026-11-06 avant modification.
- `screenshots/after/` : 60 captures pleine page après le lot D1.

Convention : `desktop|laptop|tablet|mobile` + route (`desktop-home.png`, `mobile-produits-simulation.png`…).

## Ce qui a été regardé à l'œil

| Vue | Verdict |
|---|---|
| Accueil bureau, avant | Héros sans visuel (moitié droite vide) |
| Accueil mobile, avant | Texte et deux boutons, pas de visuel |
| Accueil bureau, après | Titre en 4 lignes (long mais lisible), visuel annoté à droite, CTA clair. Le titre est lourd à 60 px ; envisager 56 px |
| Accueil mobile, après | Titre lisible, CTA pleine largeur, visuel sous les engagements |
| `/tarification` bureau (avant seulement) | Calculateur propre, sans cadrage de valeur |
| `/produits/simulation` bureau (avant) | Bon héros avec maquette d'e-mail |

**Non relus individuellement** : les autres captures (tablette, portable et pages internes), qui n'ont été contrôlées que par mesure automatique. Aucune conclusion visuelle ne doit en être tirée tant qu'elles n'ont pas été relues.

## Constats après D1

| # | Constat | Gravité | Statut |
|---|---|---|---|
| V1 | Débordement mobile du héros de Simulation (préexistant) | Majeur | Corrigé |
| V2 | Débordement mobile du héros de l'accueil introduit par ma première version | Majeur | Corrigé avant livraison |
| V3 | Mon détecteur initial était aveugle aux sections `overflow-hidden` | Méthode | Détecteur corrigé |
| V4 | Section « Le moment du clic » redondante avec « La boucle » | Mineur | À arbitrer |
| V5 | Titre du héros très lourd en bureau | Mineur | À tester à 56 px |
| V6 | Visuel du héros = composition, pas capture | Limite assumée | D2.1 |
| V7 | L'accessibilité (contraste du texte 11 px `slate-400`/`slate-500`, annotations) n'a pas été mesurée avec un outil | À faire | axe |

## Critères de la barre qualité (état)

Clarté commerciale : améliorée sur l'accueil. Visibilité des fonctionnalités : encore faible (aucune capture réelle). Responsive : accueil validé ; autres pages mesurées seulement. Impression premium : correcte ; la preuve produit manque. Aucune comparaison contre un client réel (aucune donnée).


---

## Mise à jour après les lots D2 à D4 (2026-11-06)

**Captures** : `screenshots/after/` régénérées en fin de session (60 pleine page, 15 routes × 4 tailles) après tous les changements.

**Mesure automatique sur les 60 combinaisons** : statut 200, un seul `h1`, aucun élément visible débordant de la fenêtre (hors tableau défilable volontaire de la page Simulation, exclu explicitement), aucune image cassée, `og:image` présent sur les pages vitrine, JSON-LD sur l'accueil. Aucune erreur console sur cette dernière exécution (l'avertissement d'hydratation `/login` `/signup` est intermittent).

**Relu à l'œil** (viewport réel) : accueil bureau (héros, moment du clic, boucle, simulations, risques, équipes, prix, FAQ), accueil mobile (héros, moment du clic, simulations), section démo de la page Simulation (mesure uniquement : le rendu précis n'a pas été relu après le dernier recadrage). Relus ensuite : `/tarification` (bandeau d'essai en haut) et `/partenaire` (six cartes). **Non relu** : FAQ des prix en bas de `/tarification` (capturée, non regardée), tablette, pages internes, pied de page.

| # | Constat | Gravité | Statut |
|---|---|---|---|
| V4 | Redondance « moment du clic » / « boucle » | Mineur | Résolu |
| V5 | Titre du héros lourd | Mineur | Résolu (taille 3,35 rem au lieu de 3,75) |
| V6 | Visuel du héros = composition | Limite assumée | Captures réelles ajoutées sous le héros |
| V8 | Capture de la bibliothèque illisible en demi-colonne | Moyen | Recadrée sur une rangée, affichée pleine largeur |
| V9 | Sections longues invisibles sur mobile jusqu'à un défilement plus avancé | Moyen | Seuil d'observation abaissé (0,01) |
| V10 | Les captures ne montrent pas le tableau de bord, le risque ni le portefeuille | Limite | Nécessite des données de démonstration étiquetées (décision) |
| V7 | Contrastes et accessibilité non mesurés avec un outil | À faire | axe non installé |

**Critique honnête (passe 1 sur le résultat)** : le site est plus clair et montre enfin le produit, mais il reste honnête avant d'être persuasif. Il manque une démonstration animée ou interactive, des preuves sociales (aucune n'existe), des captures du pilotage (risque, rapports) et une réponse sur l'hébergement. Le héros garde une maquette étiquetée « illustrative » à côté de vraies captures : cohérent, mais à terme le héros devrait montrer l'écran réel.
