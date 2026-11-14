# Navigation latérale

La barre latérale reprend la logique d'organisation d'usecure (uPhish / uLearn) : elle est **découpée par ce qu'on est en train de
faire**, chaque espace se déplie sur ses propres pages. Le modèle est dans `web/src/components/nav/nav-groups.ts` (un seul endroit :
renommer un espace ou déplacer une page se fait là), le rendu dans `SidebarNav.tsx`, les règles testées dans `nav-groups.test.ts`.

| Espace | Pages |
|---|---|
| **Simulateur** (simulations de phishing ; icône hameçon) | Campagnes · Programmes · Modèles de campagnes · Pages de simulation · Modèles d'e-mails · Signalements |
| **Académie** (formation) | Formations Humely · **Mes formations** · Rapport de formation · Password Health |
| **Cyber League** (gamification) | entrée principale à part entière (lien direct, sans sous-menu) : le hub `/gamification` ; le catalogue de badges s'y atteint par un bouton |
| **Employés** | Employés · Groupes |
| **Risque humain** (groupe déplié, une page par question) | Vue d'ensemble (`/risk` : maturité en trois bandes, évolution, quatre comportements, couverture, trois premières actions, bouton Rapport direction) · Actions prioritaires (`/risk/actions` : cinq questions par action, effets observés, qualité des données, apprentissage post-simulation) · Accompagnement (`/risk/employees` et fiche `/risk/employees/[id]`, permission `risk.individual.view` ; titre de page « Accompagnement individuel ») · Groupes (`/risk/groups`) · Fuites de données (`/risk/exposure`) |
| **Rapports** | Résultats de simulation |

En plus : Tableau de bord en tête ; Configuration, Aide et Administration épinglés en bas.

## Choix, par rapport à la capture de référence

- **Pas de double navigation** : la barre d'onglets qui répétait les pages d'une section au-dessus du contenu a été supprimée — toutes
  les pages sont dans la barre latérale, une seule fois (testé : aucune page en double, aucune perdue).
- **Libellés courts** (≤ 24 caractères, testé) : jamais de retour à la ligne dans les 250 px.
- **Là où vous êtes est toujours visible** : la page courante est surlignée sur le trait guide de son espace ; si l'espace est replié, il
  porte un point et une icône violette. Naviguer (par un lien, un bouton) vers une page d'un espace replié le **redéplie**.
- **Mémoire** : ce que la personne plie/déplie est retenu (`localStorage`, silencieux si indisponible). Par défaut : Simulateur et
  Académie ouverts, le reste replié.
- **Permissions** : une page interdite disparaît ; un espace sans page autorisée disparaît ; un espace avec une seule page devient un
  simple lien.
- **Accessibilité** : en-têtes en `button` avec `aria-expanded`/`aria-controls`, contenu replié `inert` (hors de l'ordre de tabulation),
  animation coupée sous `prefers-reduced-motion`. Même composant dans le tiroir mobile.
- Lignes compactées pour que les quatre espaces tiennent dans 900 px de haut sans défilement.

## Deux catalogues de cours

- **Formations Humely** (`/formations`, page « Bibliothèque de formations ») : uniquement les cours **fournis et maintenus par Humely** (portée `PLATFORM`). On les consulte ;
  pas de bouton de création, pas de filtre de statut. Un lien « Mes formations » renvoie vers l'autre catalogue.
- **Mes formations** (`/formations/mes-cours`) : uniquement les cours **créés par l'organisation** (portée `ORGANIZATION`) — brouillons, publiés (donc
  assignables) et archivés. C'est ici que vivent « Créer un cours », le filtre de statut et le bouton « Assigner » des cartes. Un lien
  « Bibliothèque Humely » renvoie vers le premier.

Les deux pages sont le même composant (`CourseCatalog`) paramétré par la portée : mêmes filtres de recherche/catégorie, autre contenu,
autre texte d'état vide. La page « Créer un cours », le studio d'édition et leurs liens de retour appartiennent à « Mes formations ». La page de
**détail** d'un cours (`/formations/:id`) peut être l'un ou l'autre et son URL ne le dit pas : la page le déclare une fois le cours chargé
(`nav-hint.ts`), la barre latérale s'y conforme (« Mes formations » pour un cours de l'organisation, « Bibliothèque » pour un cours Humely) et le lien
de retour suit.

## Cartes ou liste

Les deux catalogues s'affichent **en cartes** (9 par page) ou **en liste horizontale** (une ligne par cours, 20 par page : nom avec sa
vignette et sa description, catégorie, statut, durée et niveau, dernière modification, actions). Un bouton à deux icônes à droite des
filtres bascule ; le choix est retenu (`localStorage`) et commun aux deux pages. Les colonnes Statut et Modifié n'existent que pour
« Mes formations » (les cours Humely sont tous publiés). La colonne **Nom** se trie (A→Z, Z→A, retour à l'ordre par défaut) **côté serveur**
(`GET /trainings?sort=name_asc|name_desc`, insensible à la casse, départage par identifiant) : trier seulement la page affichée serait
trompeur dès qu'il y a plusieurs pages. Pas de cases à cocher (comme sur la maquette) : aucune action groupée n'existerait derrière.

La vignette d'un cours est toujours affichée **en entier** : l'image est contenue (jamais rognée, quelles que soient ses proportions) sur
une copie floue et agrandie d'elle-même qui remplit le cadre ; les cartes sont un peu plus hautes (176 px au lieu de 128 px).
