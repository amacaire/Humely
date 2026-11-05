# Marque Humely

Charte visuelle complète (à ouvrir dans un navigateur) : `web/public/brand/brand-guidelines.html`
— servie aussi par l'application sur `/brand/brand-guidelines.html`.

## L'idée

Humely mesure et renforce le facteur humain face au phishing. Le symbole dit exactement cela :
**un humain dont le torse est un bouclier** — la personne *est* la protection. Ni cadenas, ni coche
dans un bouclier, ni silhouette à capuche (les clichés du secteur, interchangeables et anxiogènes).

- **Symbole** : une tête (lavande, l'« étincelle humaine ») au-dessus d'un torse en forme de bouclier à
  deux facettes (dégradé violet → indigo). Deux formes seulement : lisible à 16 px.
- **Logotype** : « humely » en minuscules, dessiné sur mesure en trait constant à extrémités arrondies
  (aucune police n'est utilisée, il est donc identique partout). « hume » en encre, « ly » en violet.
- **Promesse** : « Faites de vos équipes votre première ligne de défense. »
- **Ton** : humain, bienveillant, clair ; jamais de « maillon faible », de culpabilisation ni d'alarmisme.

## Couleurs

| Rôle | Valeur | Contraste sur blanc |
|---|---|---|
| Violet Humely (signature) | `#7C3AED` | 5,7:1 |
| Indigo profond (fin du dégradé) | `#4338CA` | 7,9:1 |
| Lavande (tête du symbole, accents sur fond sombre) | `#A78BFA` / `#C4B5FD` | 2,7:1 / 1,8:1 — jamais pour du texte sur blanc |
| Encre (logotype, fonds sombres) | `#1E1B4B` | 16:1 |

Dégradé signature : violet → indigo à 135°, réservé au symbole, à l'icône d'application et aux grands
aplats. Les couleurs de statut (vert/orange/rouge) sont réservées à leur sens dans le produit.

## Fichiers (`web/public/brand/`)

| Fichier | Usage |
|---|---|
| `humely-logo.svg` / `.png` | Horizontal, version par défaut |
| `humely-logo-white.svg` | Fonds sombres ou de couleur |
| `humely-logo-stacked.svg` | Formats carrés ou étroits |
| `humely-mark.svg` / `.png`, `-white`, `-mono` | Symbole seul (mono = `currentColor`) |
| `humely-app-icon.svg`, `-192.png`, `-512.png` | Icône d'application |

Les SVG sont **la source de vérité** : les PNG, `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` et
`opengraph-image.png` en sont exportés. Dans le code, utiliser `components/brand/HumelyLogo.tsx`
(`HumelyLogo`, `HumelyMark`) plutôt que retaper le nom ou recopier un SVG.

## Règles d'usage

- **Espace libre** : au moins le diamètre de la tête du symbole, sur les quatre côtés.
- **Tailles minimales** : logo 24 px de haut (20 mm en impression), symbole 16 px (6 mm).
- **Interdits** : étirer, recolorer, ajouter ombre ou contour, pivoter, changer les proportions
  symbole/logotype, poser sur un fond peu contrasté ou une photo chargée sans aplat.
