# Bibliothèque de formations (fondation)

Première brique de la partie Formation : une **bibliothèque**, la gestion des formations d'une organisation
(création de brouillons, métadonnées, archivage) et les routes qui accueilleront le futur **Course Studio**
et les **rapports**. Ni le studio, ni les quiz, ni la progression, ni le reporting ne sont construits ici.

## Décision d'architecture : on fait évoluer l'existant

Le dépôt possédait déjà l'entité *Formation* : la table `training_modules` (lue par les campagnes, les scénarios,
les programmes, les affectations et le parcours post-simulation). **Aucune table `trainings` n'a été créée**
(elle aurait dupliqué le concept) : `training_modules` a été étendue.

| Ajout (migration `0027`) | Rôle |
|---|---|
| `scope` (`PLATFORM` \| `ORGANIZATION`) | Formation Humely (partagée, non modifiable par un client) ou d'une organisation |
| `status` (`DRAFT` \| `PUBLISHED` \| `ARCHIVED`) | Cycle de vie compatible avec le futur studio |
| `slug`, `description`, `thumbnail_url`, `difficulty`, `published_at`, `updated_at`, `created_by` | Métadonnées de bibliothèque |
| `duration_minutes` devient nullable | Un brouillon n'a pas de durée inventée |
| table `training_versions` | Socle du studio (version brouillon éditable / versions publiées immuables). **Aucun code ne la lit ni ne l'écrit encore.** |

Contraintes en base : `CHECK ((organization_id IS NULL) = (scope = 'PLATFORM'))` ; unicité `(organization_id, slug)`
pour une organisation et `slug` seul pour les formations Humely (index partiels) ; index `(organization_id, status)`,
`(scope, status)`, `(created_at)`. Les lignes existantes sont migrées : sans propriétaire → `PLATFORM`, toutes
`PUBLISHED` (elles alimentent déjà des campagnes), avec un slug stable.

`content` et `quiz` (jsonb) restent le contenu **jouable actuel**, lu par le parcours post-simulation. Le studio les
alimentera plus tard via `training_versions`.

## API (`/api/v1/trainings`)

Permissions **existantes** : `training.view` (lecture, y compris l'ANALYST) et `training.manage` (écriture, ADMIN/OWNER).

| Route | Comportement |
|---|---|
| `GET /trainings?search&category&status&scope&page&limit` | `{ data, pagination: { page, limit, total, totalPages } }`. Filtrage, recherche (LIKE échappé) et pagination **côté serveur** ; `limit` ≤ 50. Colonnes de carte uniquement (jamais le contenu). Les archivées sont masquées sauf `status=ARCHIVED`. |
| `POST /trainings` | Crée un **brouillon** d'organisation. `organizationId`, `scope`, `status`, `createdBy`, `slug` sont décidés par le serveur ; les envoyer donne un **400** (rejet explicite plutôt qu'un silence). |
| `GET /trainings/:id` | Formation Humely publiée **ou** de l'organisation courante, sinon 404 (jamais 403 : on ne révèle pas l'existence chez un autre client). Renvoie aussi `canEdit` et un résumé du contenu (comptes uniquement). |
| `PATCH /trainings/:id` | Métadonnées d'une formation **de l'organisation** uniquement. Formation Humely → 403, autre client → 404, archivée → 409. Pas de champ `status` : publier n'est pas possible tant que le studio n'existe pas. |
| `DELETE /trainings/:id` | **Archivage logique** (idempotent). Les campagnes et affectations existantes continuent de fonctionner. |

Audit : `TRAINING_CREATED`, `TRAINING_UPDATED`, `TRAINING_ARCHIVED` (jamais le contenu).

### Endpoints historiques `/api/v1/training`
Conservés car ils alimentent les sélecteurs (assistant de campagne, scénarios, programmes) et l'éditeur de contenu
actuel. Changements : la liste ne renvoie que les formations **publiées** (un brouillon n'a pas de contenu jouable) ;
`DELETE` archive au lieu de supprimer (les clés étrangères empêchaient de toute façon la suppression d'une formation
utilisée) ; `POST` est retiré (la création passe par `/trainings`).

### Durcissement associé
Rattacher une formation à une campagne n'était **pas validé** : un identifiant d'un autre client, ou d'un brouillon,
était accepté. `CampaignsService.create` exige désormais une formation visible **et publiée** (404 sinon) ; les
scénarios (`assertTrainingVisible` / `assertTrainingExists`) aussi.

## Interface (`/formations`)

| Route | Contenu |
|---|---|
| `/formations` | Bibliothèque : recherche, catégorie, statut ; sections « Formations Humely » et « Mes formations », chacune paginée (9), avec squelettes, états vides et erreurs. |
| `/formations/create` | Formulaire minimal (nom, description, catégorie, durée, difficulté) → `POST /trainings` → `/formations/:id/edit`. |
| `/formations/:id` | Métadonnées. « Commencer la formation » est volontairement **désactivé** (la lecture depuis la bibliothèque n'existe pas encore). |
| `/formations/:id/edit` | **Placeholder** du futur Course Studio (accès contrôlé). |
| `/formations/reports` | **Placeholder** vide (route, navigation, accès). |
| `/training` | Redirige vers `/formations`. `/training/:id` (ancien éditeur d'étapes/quiz) reste accessible depuis le détail, pour ne pas faire perdre l'édition du contenu existant. |

Navigation : section **Académie** de la barre latérale (Formations Humely = cours Humely · Mes formations = cours de l'organisation · Rapport de formation · Password Health ; la Cyber League a désormais son entrée principale) — voir `docs/features/navigation.md`.
Les messages d'erreur sont déduits du statut HTTP (`friendlyError`) : le texte du backend n'est jamais affiché.

## Sécurité

- Tenant toujours dérivé de la session (`TenantService`), jamais du corps ni des paramètres ; `forbidNonWhitelisted`
  rejette tout champ inattendu (corps et requête).
- Lecture : `PLATFORM` publié + formations de l'organisation. Écriture : uniquement l'organisation propriétaire.
  Règle écrite une fois de façon pure (`library-query.ts` : `isVisibleTo` / `isEditableBy`, testée) et reprise en SQL.
- `thumbnailUrl` : `https` uniquement (affiché dans un `<img>` chez tous les membres). Aucun upload n'est construit.
- Le titre et la description sont rendus par React (échappés) ; aucun HTML n'est accepté.

## Seed
Six formations Humely publiées (2 existantes + *Comprendre le phishing*, *Sécuriser ses mots de passe*, *Comprendre le MFA*,
*Les risques de l'ingénierie sociale*), avec du **vrai contenu** (étapes + quiz) puisqu'elles peuvent être attachées à
une campagne. Idempotent : rapprochement par titre, jamais de doublon, une formation déjà présente est seulement complétée.

## Cours Humely créés avec le studio
Les administrateurs du SaaS créent et publient des cours Humely depuis `/admin/formations` (même studio que les organisations, voir `docs/training/course-studio.md`). Publiés, ils apparaissent dans la bibliothèque de **toutes** les organisations, qui peuvent les **assigner** et les prévisualiser ; les cours historiques (sans version studio) restent en lecture seule.

## Volontairement non développé
i18n (le projet n'a pas de catalogue : les textes sont regroupés dans `web/src/lib/training.ts`), analytics produit
(PostHog n'est pas présent).

**Construit depuis ce document (fondation de la toute première itération), non mis à jour jusqu'ici** — ne plus lire
cette section comme l'état actuel du module : Course Studio, publication, affectation depuis la bibliothèque,
lecture/progression et rapports/analytics sont documentés dans [`course-studio.md`](../training/course-studio.md) et
[`course-scoring.md`](../training/course-scoring.md) ; l'upload de vignettes existe (`api/src/training/course-image.ts`,
onglet Réglages du Studio) ; le clonage d'une formation Humely dans la bibliothèque de l'organisation existe aussi
(`POST /trainings/:id/duplicate`, `trainings.controller.ts`) — la copie est toujours éditable séparément, jamais la
formation Humely elle-même.

## Tests
- `api/src/training/*.spec.ts` (Jest) : slug, pagination, échappement LIKE, règles de visibilité/édition.
- `api/test/smoke.mjs` → `testTrainingLibrary` : création, refus des champs forgés, IDOR/BOLA entre deux organisations,
  formations Humely lisibles mais non modifiables, RBAC (ANALYST), filtres/recherche/pagination, sélecteurs et campagnes,
  archivage.
- `web/src/lib/training.test.ts` et `web/src/components/nav/sections.test.ts` (vitest).
