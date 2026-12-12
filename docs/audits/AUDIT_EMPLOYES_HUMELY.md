# Audit du module Employés — sécurité, imports, protection des données, performance

**Date :** 2026-12-10 / 11
**Périmètre :**
- 7 pages ou vues et 5 dialogues ;
- 55 routes API : 30 pour les employés, 7 pour les groupes, 9 pour Microsoft 365, 9 pour Google Workspace ;
- l'import CSV, l'historique, l'effacement RGPD et les règles d'écriture de la synchronisation d'annuaire.

**Méthode :**
- Chaque défaut a d'abord été reproduit : un test qui échoue sur le code d'origine.
- Il a ensuite été corrigé à la racine, puis vérifié par le même test.
- Base de dev uniquement, organisations jetables, adresses `@example.com`, SMTP factice, organisations effacées à la fin de chaque test.
- Aucun annuaire réel n'a été contacté.

**Audits précédents :**
- `project-humely-employees-audit` (2026-11-13), suivi des lots 0 à 5 ;
- les refontes des pages (liste, fiche, import, ajout, groupes, annuaire) de fin novembre.

---

## A. Synthèse

**État initial.** Le socle est sérieux :
- l'isolation entre organisations tient sur les 18 routes essayées avec un identifiant d'une autre organisation ;
- le DTO refuse les champs non prévus (protection contre l'affectation en masse) ;
- l'export CSV neutralise les formules ;
- l'import est transactionnel et sans doublon, même sous double confirmation simultanée ;
- l'effacement RGPD est complet et peut être rejoué sans effet ;
- la suppression des photos est protégée contre la traversée de répertoires.

Les défauts se situaient à trois endroits :
- **le périmètre de groupe**, c'est-à-dire un administrateur limité à certains groupes. Il était appliqué à la lecture et aux opérations groupées, mais pas aux trois chemins qui désignent des personnes autrement : la création, qui restaure une personne archivée, l'import et la création d'un groupe ;
- **l'export RGPD d'une personne**, qui contournait les permissions des autres modules ;
- **la validation des paramètres d'URL**, qui produisait des erreurs 500.

À cela s'ajoute un vrai problème de performance sur l'import.

**État final.** Les 8 défauts confirmés sont corrigés et testés : les 7 de l'audit, et l'accès aux annuaires d'un administrateur restreint, trouvé le 2026-12-11. Les trois questions de règle métier sont tranchées (§J), avec une migration additive (liste d'opposition). Aucune donnée supprimée.

**Verdict : ACCEPTABLE SOUS RÉSERVE** (§K).

## B. Cartographie — 7 pages ou vues, 5 dialogues

| # | Page | Route | Fichier | Dans le menu | Audit | Navigateur |
|---|---|---|---|---|---|---|
| 1 | Liste des employés (actifs, en pause, archivés) | `/employees`, `?status=ARCHIVED`, `?segment=…` | `app/(app)/employees/page.tsx` | Oui | Complet | 1366 + 390, propriétaire et restreint |
| 2 | Fiche employé : 4 onglets | `/employees/[employeeId]?tab=trainings\|simulations\|history\|settings` | `app/(app)/employees/[employeeId]/page.tsx` → `components/employees/EmployeeProfile.tsx` | Depuis la liste | Complet | 1366 + 390, les 4 onglets |
| 3 | Importer des employés | `/employees/import` | `app/(app)/employees/import/page.tsx` | Depuis la liste | Complet | 1366 + 390 + import réel par la page + aperçu restreint |
| 4 | Groupes | `/employees/groups` | `app/(app)/employees/groups/page.tsx` | Oui | Complet | 1366 + 390 |
| 5 | Détail d'un groupe | `/employees/groups?g=<id>` | même fichier (vue paramétrée) | Hors menu | Complet | 1366 + 390 |
| 6 | Intégrations : annuaires | `/settings/organization/integrations` | `app/(app)/settings/organization/integrations/page.tsx` | Configuration | Lecture (aucun annuaire réel) | 1366 + 390 |
| 7 | Guide Microsoft 365 | `/settings/organization/integrations/microsoft-guide` | `…/microsoft-guide/page.tsx` | Hors menu | Lecture | 1366 + 390 |

**Dialogues :**
- Ajouter un employé ;
- Nouveau groupe ;
- Connecter votre annuaire (`/employees?directory=1`, hors menu, vérifié dans le navigateur) ;
- Relancer ;
- Effacer les données.

**Hors périmètre, vérifié :** `/organizations/integrations` et `/organizations/team` appartiennent à la console cabinet (clés d'API, équipe), pas aux employés.

**Bilan : 7 pages sur 7 et le dialogue d'annuaire vérifiés dans le navigateur, 55 routes sur 55 inventoriées. Les intégrations n'ont pas été exercées contre un vrai Entra ID ou Workspace.**

## C. Résultats par page

- **1. Liste.**
  - E5 : `?groupId=abc` renvoyait une erreur 500 sur la liste, les compteurs, « sélectionner tous les N » et l'export.
  - `page=abc` renvoyait une page « null ».
  - Corrigés. À 10 000 personnes : entre 80 et 430 ms par lecture.
- **2. Fiche.**
  - E4 : l'export RGPD d'une personne contournait les permissions des autres modules. Corrigé.
  - Onglets, historique et paramètres : rien à signaler. Le profil d'une personne hors périmètre ou d'une autre organisation renvoie 404.
- **3. Import.**
  - E2 : le périmètre n'était pas appliqué. Corrigé, avec un nouveau motif de ligne `OUT_OF_SCOPE` et une ligne dédiée dans le récapitulatif.
  - P1 : 2 000 mises à jour prenaient 18,5 s. Corrigé : 2,4 s.
  - Libellé « géré par Microsoft Entra » affiché aussi pour une personne synchronisée depuis Google : corrigé.
- **4 et 5. Groupes.**
  - E3 : un groupe créé par un membre restreint pouvait inclure des personnes hors de son périmètre. Corrigé.
  - Renommer et supprimer un groupe d'une autre organisation renvoie 404 (vérifié).
- **6 et 7. Annuaires.**
  - Chaque connexion et chaque tâche est lue dans l'organisation du lecteur.
  - L'OAuth utilise un état à usage unique et expirant, avec PKCE pour Google.
  - Aucune anomalie trouvée à la lecture. Le smoke Google contre un faux Google (71/71 au 2026-11-19) n'a pas été rejoué : rien n'a changé dans ce code.
- **Dialogue « Ajouter un employé ».** E1 : il restaurait une personne archivée hors périmètre. Corrigé.

## D. Rapport spécifique sur les imports

**Formats testés (API et navigateur) :**
- virgule, point-virgule ;
- BOM UTF-8 ;
- accents ;
- colonne inconnue (ignorée et signalée) ;
- alias de colonnes (`mail`, `prénom`…) ;
- fichier vide (400) ;
- en-têtes seuls (0 ligne) ;
- sans colonne e-mail (400 avec la raison) ;
- 2 001 lignes (refusé en entier, 413, jamais tronqué) ;
- 2 000 lignes (aperçu en 0,3 s).

**Scénarios testés :**
- adresse invalide, doublon dans le fichier, nom de plus de 120 caractères : refusés ligne par ligne, sans bloquer les autres ;
- personne déjà présente : mise à jour de son département et de ses groupes seulement ;
- personne archivée : restaurée avec son historique ;
- même fichier réimporté : rien ne change ;
- **deux confirmations simultanées du même fichier : chaque personne n'est créée qu'une fois** ;
- formule dans un nom : neutralisée à l'export ;
- adresse d'une personne d'une autre organisation : crée une personne dans la sienne, l'autre organisation n'est pas touchée.

**Défauts corrigés :**
- **E2 (périmètre)** : chez un membre restreint, une ligne qui désigne une personne déjà présente ou archivée hors de ses groupes est ignorée, avec le motif `OUT_OF_SCOPE`. Le changement est fait dans la fonction pure `classifyImport`. Une nouvelle adresse reste ajoutée (voir J1).
- **P1 (performance)** : une requête par département cible au lieu d'une par ligne.

**Transactions :**
- toutes les écritures de l'import se font dans une seule transaction ;
- les invitations, l'historique et les groupes automatiques ne sont traités qu'après validation, et leur échec ne fait pas échouer l'import ;
- le plafond de l'abonnement est vérifié avant écriture, puis garanti par un déclencheur en base.

**Limites :**
- 2 000 lignes et 1 Mo par fichier ;
- cinq imports par minute et par membre ;
- les restaurations restent écrites une par une : rapide en pratique, non mesuré au-delà de quelques centaines.

## E. Rapport de cybersécurité

| ID | Référence | Criticité | Description | Cause racine | Correction | Vérification | État |
|---|---|---|---|---|---|---|---|
| E1 | CWE-639 / API1 | Élevé | Un membre limité à des groupes restaurait, via « Ajouter un employé » avec la même adresse, une personne archivée hors de ses groupes, en remplaçant au passage ses groupes. Le bouton « Restaurer » le lui refusait. | `create()` ne recevait pas le périmètre. | 409 avec explication si la personne archivée est hors périmètre. | `employees-audit-smoke` E1 (201 avant, refus après). | Corrigé |
| E2 | CWE-639 / API1 | Élevé | Par un import, ce même membre changeait le département et les groupes de personnes hors de ses groupes, ou restaurait des personnes archivées. | `classifyImport` recevait toute l'organisation. | Ligne ignorée `OUT_OF_SCOPE`, dans l'aperçu comme dans l'import. | Smoke E2 (3 contrôles), `import-plan.spec.ts` (+3), navigateur. | Corrigé |
| E3 | CWE-639 / API1 | Moyen | `POST /groups` avec `employeeIds` ajoutait au nouveau groupe des personnes hors du périmètre, avec une entrée dans leur historique. | La création ne filtrait que par organisation. | Personnes hors périmètre écartées, comme un identifiant d'une autre organisation. | Smoke E3. | Corrigé |
| E4 | CWE-285 / CWE-359 | Moyen | L'export RGPD d'une personne (`employees.export`) donnait ses résultats de simulation (« CLICKED ») et ses scores de formation à un rôle qui n'a ni `campaigns.results.view` ni `training.view`. L'onglet Historique, lui, les retenait. | Une seule permission vérifiée. | Même règle que l'historique ; ce qui est retenu est nommé (`withheld`) et journalisé. | Smoke E4 (le propriétaire garde l'export complet). | Corrigé |
| E5 | CWE-20 | Faible | Un identifiant mal formé dans `ids` ou `groupId` provoquait une erreur 500, sur cinq routes. `page` et `limit` illisibles produisaient une page « null ». | Valeurs envoyées telles quelles dans la requête. | `query-params.ts` (pur, testé) : 400 explicite, liste bornée à 5 000, repli sur les valeurs par défaut. | `query-params.spec.ts` (4), smoke E5 (7 contrôles). | Corrigé |

**Contrôles sans défaut** (smoke, organisations A et B) :
- 18 routes refusées en 403 ou 404 avec un identifiant de l'autre organisation : lecture, modification, suppression, historique, événements, export, effacement, restauration, photo, liens Mon espace, opérations groupées, groupes ;
- la personne et le groupe de B sont inchangés ensuite ;
- 6 recherches et filtres croisés ne renvoient rien de B ;
- la lecture d'une tâche d'import de B renvoie 404 ;
- affectation en masse refusée (`organizationId`, `externalId`, `deletedAt`) ;
- adresse invalide refusée par le serveur ;
- doublon : 409 ;
- XSS : un nom est stocké tel quel et affiché échappé par React, jamais rendu en HTML ;
- injection CSV neutralisée.

Aucun secret n'a été lu ni affiché.

## F. Protection des données (RGPD)

**Données traitées :**
- identité : nom, prénom, adresse professionnelle ;
- département et groupes ;
- statut ;
- issues du Microsoft 365 ou du Google Workspace de l'organisation : poste, entreprise, unité organisationnelle ;
- résultats de simulation et de formation, qui relèvent de leurs modules ;
- photo facultative ;
- historique des modifications.

**Points vérifiés :**
- l'effacement anonymise la ligne (adresse en `@deleted.invalid`), efface photo, liens et identifiants d'annuaire, et rend les jetons de simulation inutilisables ;
- l'archivage, lui, garde l'historique ;
- l'export d'une personne respecte maintenant les permissions de chaque module ;
- les journaux d'audit ne contiennent que des identifiants, jamais de nom ;
- un fichier importé n'est jamais conservé : la page le garde en mémoire, le serveur ne stocke que les numéros de ligne et les motifs.

**Points métier tranchés le 2026-12-11 (voir §J) :**
- La synchronisation ne restaure jamais une personne archivée dans Humely, et c'était déjà le cas : seule une sélection explicite dans le sélecteur de l'annuaire la réimporte. Mon premier rapport affirmait le contraire, à tort.
- Une personne effacée est désormais inscrite sur une **liste d'opposition** : deux empreintes non réversibles, salées par l'organisation, de son adresse et de son identité dans l'annuaire, gardées sur la ligne anonymisée. Le sélecteur la montre comme « Données effacées à sa demande », non importable, et l'import l'ignore même si elle est cochée. L'ajout à la main reste possible si elle revient. Les personnes effacées avant cette version n'ont pas d'empreinte : leurs données sont déjà parties.

**Reste à traiter :**
- La lecture d'une tâche d'import (`GET /employees/import/:id`) n'applique pas le périmètre de groupe. Ses messages peuvent contenir les adresses de lignes refusées. L'identifiant est aléatoire et aucune liste des tâches n'est exposée : risque faible.

Ce rapport n'est pas une certification RGPD.

## G. Performance (mesurée, `api/test/employees-perf-check.mjs`, 10 000 personnes, 50 groupes)

| Lecture | À froid | À chaud |
|---|---|---|
| Liste (page 1, page 200, recherche, tri, groupe, formation, segment) | 80–333 ms | 73–402 ms |
| Compteurs `/segments`, `/stats`, `/departments` | 427 / 83 / 109 ms | 110 / 155 / 97 ms |
| `/employees/ids` (« sélectionner les 10 000 », 390 ko) | 112 ms | 226 ms |
| Fiche, historique | 100 / 198 ms | 52 / 81 ms |
| Export CSV (10 000 lignes, 1 Mo) | 1 944 ms | 1 206 ms |
| `GET /employees` sans pagination (ancien format, 6,3 Mo) | 1 319 ms | 813 ms |
| Aperçu d'un import de 2 000 lignes | 479 ms | — |
| **Import de 2 000 changements de département** | **18 521 ms avant** | **2 387 ms après** |

**Limite d'échelle :** `GET /employees` sans pagination envoie toute l'organisation, soit 6,3 Mo pour 10 000 personnes. C'est l'ancien format, encore utilisé par le sélecteur de destinataires des campagnes et l'outil RGPD des paramètres. Il convient jusqu'à quelques milliers de personnes, à paginer au-delà.

## H. Tests

| Suite | Avant | Après |
|---|---|---|
| `api/test/employees-audit-smoke.mjs` (nouveau, 70 contrôles) | 56/70 : 13 défauts reproduits, 1 erreur de mon test corrigée | **70/70** |
| `employees-workqueue-smoke.mjs`, `employees-learning-smoke.mjs` (non-régression) | — | **56/56, 91/91** |
| Navigateur (scratchpad `pw/emp-pages-check.mjs`) | — | **27/27** (13 vues × 2 tailles + nettoyage) **et 5/5 parcours** : import réel par la page, liste et aperçu restreints |
| Jest API complet | 2 597 | **2 604 réussis, 0 échec** ; +7 tests (`query-params.spec.ts` : 4, `import-plan.spec.ts` : 3) |
| Vitest web complet | — | 1 808 réussis ; 2 échecs préexistants (couverture i18n des pages d'authentification), sans aucun texte de ce module |
| `tsc` API et web, `eslint` des fichiers web modifiés | — | Propres |

**Non testé :**
- un vrai Entra ID ou Google Workspace ;
- l'import de plus de 2 000 restaurations ;
- un lecteur d'écran réel ;
- le tactile réel.

## I. Fichiers modifiés

| Fichier | Raison |
|---|---|
| `api/src/employees/query-params.ts` (+ spec, nouveaux) | Validation des `ids`, `groupId`, `page` et `limit` (E5). |
| `api/src/employees/employees.controller.ts` | Paramètres validés ; périmètre transmis à la création, à l'aperçu et à l'import ; export RGPD selon les permissions (E1, E2, E4, E5). |
| `api/src/employees/employees.service.ts` | Refus de restaurer hors périmètre (E1) ; `exportData` avec `withheld` (E4) ; mises à jour de département groupées (P1) ; vérifications de périmètre en `Set`. |
| `api/src/employees/import-plan.ts` (+ spec) | `OUT_OF_SCOPE` (E2) ; libellé « annuaire connecté ». |
| `api/src/groups/groups.controller.ts`, `groups.service.ts` | Périmètre sur `employeeIds` (E3). |
| `web/src/lib/employee-import-flow.ts`, `employee-import-report.ts`, `components/employees/import/ImportPreview.tsx`, `lib/i18n/messages/en/employees.ts` | Affichage du motif « Hors de vos groupes », ligne dédiée du récapitulatif, libellé d'annuaire, traductions EN. |
| `api/test/employees-audit-smoke.mjs`, `api/test/employees-perf-check.mjs` (nouveaux) | Preuves et mesures. |

## J. Règles métier tranchées le 2026-12-11

1. **Nouvelles personnes d'un administrateur restreint** (validé par le fondateur) : elles rejoignent toujours l'un de ses groupes (`employees/scope-placement.ts`, testé).
   - S'il n'a qu'un groupe manuel, la personne y est placée automatiquement. Le dialogue le dit avant le clic, et la notification ensuite.
   - S'il en a plusieurs et n'en choisit aucun, la création est refusée (400 `SCOPE_GROUP_REQUIRED`, avec ses groupes). Une ligne d'import est refusée de la même façon (`NO_GROUP_IN_SCOPE`).
   - Un département qui remplit l'un de ses groupes automatiques suffit.
   - Nouvelle route `GET /employees/placement`.
2. **Archivage et annuaire** : aucun changement nécessaire et aucun paramètre ajouté. Le comportement souhaitable, c'est-à-dire un archivage fait dans Humely respecté par la synchronisation, était déjà en place (`refreshLinked` ignore les personnes archivées). Le retour d'une personne archivée passe par un choix explicite (« Sera recréé » dans le sélecteur), ce qu'un client attend. Un paramètre n'ajouterait qu'une façon de se tromper.
3. **Effacement et annuaire** : liste d'opposition (§F), sans paramètre. Le cas légitime, une personne qui revient dans l'organisation, se traite par un ajout à la main : c'est un acte délibéré, qu'un import en masse depuis l'annuaire ne doit pas pouvoir faire sans le voir.
   - Migration additive `0116_erasure_opposition_list` : deux colonnes facultatives et deux index partiels, appliquée en dev.
4. **Défaut découvert en tranchant le point 1** : un ADMIN restreint possède `organization.settings.manage`. Il pouvait donc connecter, importer, synchroniser ou déconnecter l'annuaire, et ainsi ajouter ou restaurer des personnes hors de ses groupes (CWE-639). Ces 12 routes, 6 par annuaire, exigent désormais un accès à toute l'organisation (`WholeOrganizationGuard`) ; la lecture de l'état reste permise.

**Vérifications de ces règles :**
- `employees-audit-smoke.mjs` : 91/91, dont 21 nouveaux contrôles (placement, refus, import, route `placement`, 6 routes d'annuaire refusées, empreintes à l'effacement) ;
- `google-workspace-smoke.mjs` contre le faux Google : 73/73, dont 2 nouveaux (sélecteur « effacée », import forcé sans effet) ;
- navigateur : 33/33, dont le dialogue d'ajout de l'administrateur restreint ;
- Jest : 2 618 (+13 : `scope-placement.spec.ts` 5, `erasure-keys.spec.ts` 4, `directory-person.spec.ts` 3, `import-plan.spec.ts` +1).

## K. Verdict

**ACCEPTABLE SOUS RÉSERVE.** Aucun problème critique connu ne subsiste. Les défauts confirmés ont été reproduits, corrigés et testés, et les règles métier sont tranchées.

Restent incomplets :
- l'essai sur un vrai Entra ID ou Google Workspace (seulement contre le faux Google) ;
- la copie Microsoft des règles d'annuaire, vérifiée par lecture et par les tests unitaires, mais sans faux Graph de bout en bout ;
- le passage à l'échelle de l'ancienne liste sans pagination.

Ce verdict ne signifie pas que le module est exempt de vulnérabilités.
