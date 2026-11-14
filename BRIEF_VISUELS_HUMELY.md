# Brief visuels : les quatre produits Humely

Ce document complète `BRIEF_VISUELS.md` (autres emplacements du site). Il liste les captures qui présentent **Simulation, Sensibilisation, Risque humain et Sentinel** sur l'accueil. Chaque section produit de la page se remplit toute seule dès qu'un fichier est déposé au bon nom.

## Fonctionnement

1. Déposez le fichier dans `web/public/marketing/` **avec le nom exact** de la colonne « Fichier ».
2. Relancez le serveur (ou reconstruisez). Le site lit lui-même les dimensions de l'image.
3. **Sans fichier**, la section n'affiche pas d'image vide : elle montre un panneau « Dans l'application » qui liste les vraies rubriques du menu du produit avec leur vraie description (pas une fausse interface). Dès que la capture principale existe, elle remplace ce panneau.
4. Légendes, textes alternatifs et noms de fichiers : `web/src/lib/marketing-assets.ts`.

## Règles communes à toutes les captures

- **Organisation de démonstration** : nom évidemment fictif (par exemple « Exemple SAS »), 25 collaborateurs fictifs en `@example.com` répartis en 3 groupes d'au moins 5 personnes, 2 ou 3 campagnes terminées aux résultats variés. Aucune donnée de production, aucun nom ni logo réel.
- **Fenêtre** : navigateur à 1440 px de large, thème clair, zoom 100 %, **x2** (retina). Fermez la visite guidée, la pastille « Reprendre la visite guidée » et les notifications.
- **Cadrage** : zone de contenu **sans la barre latérale ni la barre supérieure**, sauf indication contraire. Largeur recommandée **1100 px CSS** (2200 px à x2) : à cette largeur, le texte reste lisible une fois affiché dans la page (≈ 560 px).
- **Format** : JPEG qualité 85 à 90, moins de 450 Ko.
- **Masquer** : le nom de l'utilisateur connecté, tout identifiant, toute adresse réelle.

## État

| Emplacement | Fichier | Remarque |
|---|---|---|
| Héros (accueil) | `dashboard-overview.png` | ✅ Tableau de bord fourni par le propriétaire (1574 × 911) |


| Produit | Fichier | Priorité | État |
|---|---|---|---|
| Simulation | `post-simulation.jpg` | — | ✅ Capturé |
| Simulation | `campaign-library.jpg` | — | ✅ Capturé |
| Simulation | `hero-indices.jpg` (héros) | — | ✅ Capturé |
| Simulation | `simulation-report.jpg` | **P1** | ❌ À produire |
| Sensibilisation | `course-detail.jpg` | — | ✅ Capturé |
| Sensibilisation | `training-report.jpg` | **P1** | ❌ À produire |
| Sensibilisation | `program-automation.jpg` | **P1** | ❌ À produire |
| Risque humain | `risk-overview.jpg` | **P1** | ❌ À produire |
| Risque humain | `risk-actions.jpg` | **P1** | ❌ À produire |
| Risque humain | `risk-people.jpg` | P2 | ❌ À produire |
| Sentinel | `sentinel-overview.jpg` | **P1** | ❌ À produire (voir réserve) |
| Sentinel | `sentinel-findings.jpg` | **P1** | ❌ À produire (voir réserve) |
| Sentinel | `sentinel-privileged.jpg` | P2 | ❌ À produire (voir réserve) |

Les quatre captures déjà présentes ont été prises sur une organisation jetable, en lecture seule (aperçus administrateur), puis supprimée. Vous pouvez les refaire avec vos données.

---

## Humely Simulation

### `simulation-report.jpg` (P1) : le rapport d'une campagne terminée

| Champ | Contenu |
|---|---|
| **Page** | Campagnes, puis une campagne terminée, page **Rapport** (`/campaigns/[id]/report`) |
| **Objectif commercial** | Prouver que la simulation débouche sur un état des lieux chiffré : ce qui a été ouvert, cliqué, saisi, signalé. C'est ce qui répond à « et ensuite, qu'est-ce que j'en tire ? » |
| **À faire apparaître** | L'entonnoir (envoyés, ouvertures, clics, saisies d'identifiants, signalements) et les points d'attention mis en évidence par le rapport |
| **Cadrage** | Contenu uniquement, de l'en-tête du rapport jusqu'à la fin de l'entonnoir |
| **Format** | JPEG, 2200 × 1500 px (ratio 3:2) |
| **Fond** | Fond natif, thème clair |
| **Choisir** | Une campagne aux résultats **contrastés** (quelques clics, quelques signalements) : un rapport où tout est à zéro ne démontre rien |
| **À masquer** | Noms de personnes s'il y en a |

Autres captures simulation déjà couvertes : `hero-indices.jpg` (l'enquête guidée), `post-simulation.jpg` (la page après le clic), `campaign-library.jpg` (les modèles). Facultatif, pour la page produit (non branché sur l'accueil) : l'éditeur visuel d'e-mails en plein écran, avec un modèle de la bibliothèque ouvert (`simulation-editor.jpg`, 2400 × 1500 px).

---

## Humely Sensibilisation

### `training-report.jpg` (P1) : le rapport de formation

| Champ | Contenu |
|---|---|
| **Page** | Académie, **Rapport de formation** (`/formations/reports`) |
| **Objectif** | Montrer le suivi : qui a terminé, qui n'a pas commencé, avec quelle note. C'est la « preuve » de la formation |
| **À faire apparaître** | Un cours assigné à plusieurs personnes avec des états variés (terminé, en cours, non commencé) et des notes |
| **Cadrage** | Contenu uniquement ; 2200 × 1400 px |
| **À masquer** | Rien si les noms sont fictifs ; sinon les masquer |

### `program-automation.jpg` (P1) : un programme de formation

| Champ | Contenu |
|---|---|
| **Page** | Académie, **Programmes de formation** (`/programs`) : la liste, ou le détail d'un programme actif |
| **Objectif** | Montrer que l'assignation « à intervalle régulier, selon les résultats de chacun » se règle une fois |
| **À faire apparaître** | La cadence, l'audience, l'état « actif » et ce que le programme assigne |
| **Cadrage** | Contenu uniquement ; 2200 × 1400 px |
| **Vérifier avant la capture** | **Que chaque étape visible existe réellement** : la page ne doit rien promettre que l'écran ne montre pas |

Autre capture utile, facultative (page produit) : l'étape d'un cours côté apprenant (`course-player.jpg`, voir `BRIEF_VISUELS.md`). Anomalie à vérifier au passage : l'aperçu plein écran d'un cours de la bibliothèque affichait « Vous n'avez pas les droits nécessaires pour cette action » pour un propriétaire d'organisation neuve ; si c'est un défaut produit, il se corrige avant toute capture du lecteur.

---

## Humely Risque humain

### `risk-overview.jpg` (P1) : la vue d'ensemble

| Champ | Contenu |
|---|---|
| **Page** | Risque humain, **Vue d'ensemble** (`/risk`), période 90 jours |
| **Objectif** | C'est la capture la plus importante du produit : elle doit montrer qu'on obtient une lecture et une priorité, pas un taux de clic |
| **À faire apparaître** | La maturité en trois bandes (Solide, À pratiquer, À renforcer), l'évolution sur la période, les quatre comportements et le bloc de couverture. **La capture publiée actuelle montre l'ancienne interface (sept compétences) : à refaire.** |
| **Cadrage** | Contenu uniquement, du titre jusqu'à la dernière carte ; 2200 × 1700 px |
| **Condition** | **Des données** : la page n'affiche aucun score sans simulations (« Pas assez de données pour le moment »). Il faut au moins 2 campagnes terminées et des formations suivies |
| **À masquer** | Noms de personnes (seuls les groupes doivent apparaître) |

### `risk-actions.jpg` (P1) : les actions prioritaires

| Champ | Contenu |
|---|---|
| **Page** | Risque humain, **Actions prioritaires** (`/risk/actions`) |
| **Objectif** | Illustrer « une priorité, pas dix recommandations » : chaque action indique les chiffres qui la déclenchent et pour combien de personnes |
| **Cadrage** | Contenu uniquement ; 2200 × 1500 px ; 2 ou 3 actions visibles |

### `risk-people.jpg` (P2) : l'accompagnement individuel

| Champ | Contenu |
|---|---|
| **Page** | Risque humain, **Accompagnement** (`/risk/employees`, titre « Accompagnement individuel ») |
| **Objectif** | Montrer le besoin d'accompagnement par personne (comportement à travailler, action proposée, fiabilité). **La capture publiée actuelle montre l'ancienne interface : à refaire.** |
| **À masquer** | **Tout nom réel.** Utilisez des noms fictifs évidents : cette capture est celle où la confidentialité est la plus sensible |
| **Format** | 2200 × 1400 px |

Facultatif (page produit) : **Risque par groupe** (`/risk/groups`), avec au moins 5 personnes mesurées par groupe pour que les scores s'affichent.

---

## Humely Sentinel

**Réserve importante.** D'après la documentation du projet, Sentinel n'a jamais été exécuté sur un vrai tenant, et le collecteur PowerShell n'a jamais tourné. Ne produisez ces captures que si vous disposez d'un environnement de test réel ou d'un jeu de données de démonstration que vous pouvez présenter honnêtement. Le projet contient un serveur Graph simulé (`api/test/mock-graph-server.mjs`) : des captures prises avec lui sont acceptables **à condition que la légende le dise** (elle indique « organisation de démonstration, données fictives »). **Sans ces captures, la section Sentinel reste avec son panneau « Dans l'application » : c'est la solution recommandée tant que le module n'est pas éprouvé.**

### `sentinel-overview.jpg` (P1) : la vue d'ensemble

| Champ | Contenu |
|---|---|
| **Page** | Sentinel, **Vue d'ensemble** (`/sentinel`), avec un environnement connecté |
| **Objectif** | Montrer « ce qui a été vérifié, ce qui ne peut pas l'être, et quoi faire en premier » |
| **À faire apparaître** | Les indicateurs, **y compris au moins un contrôle « non vérifiable »** (c'est un argument de crédibilité : le produit ne simule pas la certitude) |
| **Format** | 2200 × 1600 px |

### `sentinel-findings.jpg` (P1) : les constats

| Champ | Contenu |
|---|---|
| **Page** | Sentinel, **Constats** (`/sentinel/findings`), filtre « Ouverts » |
| **Objectif** | Des constats avec leur preuve, filtrables, exportables en CSV |
| **À faire apparaître** | La barre de filtres (statut, sévérité, catégorie, environnement), le bouton « Exporter en CSV », 3 à 5 constats de sévérités différentes |
| **Format** | 2200 × 1500 px |

### `sentinel-privileged.jpg` (P2) : les comptes privilégiés

| Champ | Contenu |
|---|---|
| **Page** | Sentinel, **Comptes privilégiés** (`/sentinel/privileged`) |
| **À masquer** | Tout nom de compte réel ; utilisez des identifiants de démonstration |
| **Format** | 2200 × 1400 px |

---

## À me confirmer ou fournir (hors captures)

- **Sentinel** : souhaitez-vous le présenter avec captures (jeu de démonstration) ou rester avec le panneau « Dans l'application » ?
- **Rattachement commercial de Sentinel** : il n'est dans aucune grille de prix ; la page n'affirme donc rien sur son inclusion.
- **Preuves** : clients référents, hébergeur, certifications (voir `BRIEF_VISUELS.md`).
