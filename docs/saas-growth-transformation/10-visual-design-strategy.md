# 10 · Direction visuelle

Principe : **faire évoluer l'identité existante, ne pas la remplacer.** La charte (`docs/brand/README.md`, `web/public/brand/brand-guidelines.html`) est déjà cohérente : symbole humain-bouclier, violet `#7C3AED` → indigo `#4338CA`, encre `#1E1B4B`, ton « humain, bienveillant, clair ; jamais de maillon faible, de culpabilisation ni d'alarmisme ». Le site actuel utilise toutefois indigo/violet/fuchsia/ambre/cyan/émeraude/rose de façon dispersée (un accent par section).

## Principes

1. **Le produit est le visuel.** Chaque section forte montre un écran réel ou une composition fidèle de l'interface réelle.
2. **Une idée par écran.** Un message, un visuel, une action.
3. **Un seul accent de marque** (violet → indigo) ; les couleurs de statut (vert / ambre / rouge) gardent leur sens produit (solide / à pratiquer / à renforcer), comme dans la charte.
4. **Calme, pas alarmiste** : pas de rouge d'alerte décoratif, pas d'imagerie de pirate (la charte l'interdit).
5. **Le mouvement explique** : une animation = une étape de la boucle ou un état d'écran. Respecter `prefers-reduced-motion`.

## Système

| Élément | Décision |
|---|---|
| Typographie | Conserver la police actuelle du site (aucun ajout de dépendance). Titres 40 à 60 px avec interlignage serré, corps 17 à 18 px, interlignage 1,6 |
| Couleur | Fond blanc / lavande très pâle ; texte encre `#1E1B4B` ; accent violet ; sections sombres réservées à un seul moment fort (ex. cabinets ou CTA final) |
| Espacement | Échelle de 8 px ; sections de 96 à 128 px verticalement ; largeur de texte ≤ 66 caractères |
| Grille | Conteneur `max-w-6xl` existant ; deux colonnes 5/7 pour texte + démonstration |
| Cartes | Réservées aux listes réellement comparables ; ailleurs, mise en page éditoriale (texte + écran), pas de grille de cartes |
| Boutons | Un primaire plein violet, un secondaire contour ; mêmes libellés partout (voir 13) |
| Cadre d'écran | Fenêtre simple (barre de titre à trois points, ombre douce), identique pour toutes les démonstrations |

## Présentation des fonctionnalités

| Capacité | Visuel retenu | Origine des données |
|---|---|---|
| Héros accueil | Écran post-simulation : le message d'attaque avec **trois indices annotés** | Capture ou rendu fidèle de `/s/[token]`, org jetable, étiqueté « Exemple de simulation, données fictives » |
| La boucle | Frise horizontale animée à 5 étapes (test → clic → formation → rappel → nouvel essai → compétence) | Déjà documentée ; composant autonome |
| Éditeur | Capture de l'éditeur visuel | Org jetable |
| Risque humain | Capture de la vue compétences | Org jetable, données de démonstration étiquetées |
| Salariés | Capture de « Mon espace » (mobile) | Org jetable |
| Cabinets | Capture du portefeuille | Org jetable |

**Règle d'honnêteté** : toute donnée de démonstration porte la mention « Données de démonstration » à côté du visuel. Aucun chiffre de démonstration n'est présenté comme un résultat client.

## À éviter

Grilles d'icônes, dégradés fuchsia/ambre superposés, halos flous occupant la place d'une démonstration, glassmorphism, illustrations génériques générées, animations sans rôle, chiffres inventés.

## Responsive

- Mobile : visuel **sous** le titre, en pleine largeur, recadré sur l'élément qui compte (pas la fenêtre entière).
- Tablette : une colonne jusqu'à 1024 px.
- Cibles tactiles ≥ 44 px, un CTA primaire visible au premier écran.
