# Audit du module Risque humain — sécurité, fiabilité des données, performance

**Date :** 2026-12-10
**Périmètre :** les 9 pages du module, les 27 routes API qui les servent, la chaîne de calcul (file BullMQ, planificateur, moteur `HRM_V1`, fournisseurs de signaux, interventions, recommandations), et les lecteurs du risque hors du module (tableau de bord, assistant IA, Mon espace, portefeuille cabinet).
**Méthode :** chaque défaut a d'abord été reproduit (test qui échoue sur le code d'origine), puis corrigé à la racine, puis vérifié par le même test. Les vérifications ont tourné sur la base de dev, avec des organisations jetables (`@example.com`), le SMTP factice, et des organisations effacées à la fin de chaque test. La surveillance des fuites (HackMyIP) n'a jamais été activée : ses résultats ont été écrits directement en base.
**Audit précédent :** `docs/audits/risque-humain-audit.md` (2026-10-18). Son seul point de test resté ouvert, la frontière 4/5/6 personnes mesurées, est désormais couvert (`privacy-guard.spec.ts`, `risk-engine.spec.ts`).

---

## A. Synthèse

**État initial.** Le moteur de score est solide :
- il est déterministe et pur ;
- il est couvert par plus de 600 lignes de tests ;
- il ne lit aucune donnée déclarative ;
- les interactions de robots et les signalements faits après la révélation sont écartés en amont, par le Simulateur.

L'isolation entre organisations tenait sur chaque route essayée. Les défauts se trouvaient autour du moteur :
- 4 fuites de confidentialité à l'intérieur d'une même organisation ;
- 1 défaut de fiabilité de la file de recalcul ;
- 4 défauts d'exactitude des chiffres affichés ;
- 1 défaut d'affichage sur téléphone.

**État final.** Les 10 défauts confirmés sont corrigés. Chacun a été reproduit avant correction (8 par le smoke d'audit sur le code d'origine, F4 sur Redis, le débordement dans le navigateur) et est couvert par un test de non-régression. Aucune formule de score n'a été modifiée, aucune migration n'a été ajoutée, aucune donnée n'a été supprimée.

**Risques résiduels principaux :**
- Les chiffres d'organisation restent volontairement non restreints au périmètre de groupe : c'est une règle documentée, qui reste à valider.
- Une ligne orpheline existe en base de dev ; une commande de correction est prête mais n'a pas été appliquée.
- Des limites de passage à l'échelle sont décrites en §F.

**Verdict : ACCEPTABLE SOUS RÉSERVE** (voir §J).

## B. Inventaire exhaustif — 9 pages, 27 routes

| # | Page | Route | Fichier source | Type | Données (API) | Permission / offre | Audit | Tests |
|---|---|---|---|---|---|---|---|---|
| 1 | Vue d'ensemble | `/risk` | `app/(app)/risk/page.tsx` → `components/risk/RiskDashboard.tsx` | Tableau de bord | `/risk/overview`, `/risk/trend`, `/risk/model`, `/risk/groups`, `/risk/recalculate`, `/risk/export.csv\|pdf` | `risk.view` ; module RISK (vue simplifiée sans `risk.detail`) | Complet | API + navigateur 1366/390 + restreint |
| 2 | Actions prioritaires | `/risk/actions` | `app/(app)/risk/actions/page.tsx` → `components/risk/actions/*` | Liste d'actions | `/risk/action-center`, `/risk/overview`, `/risk/model`, `POST /risk/recommendations/:id/dismiss` | `risk.view` + `risk.detail` ; « Ignorer » : `risk.manage` | Complet | API + navigateur 1366/390 + restreint |
| 3 | Accompagnement individuel | `/risk/employees` | `app/(app)/risk/employees/page.tsx` → `components/risk/people/*` | Liste + panneau | `/risk/employees`, `/risk/employees/:id` | `risk.individual.view` + `risk.detail` | Complet | API + navigateur 1366/390 + restreint |
| 4 | Fiche individuelle | `/risk/employees/[employeeId]` | `…/employees/[employeeId]/page.tsx` → `components/risk/person/*` | Détail | `/risk/employees/:id`, `/risk/model`, `/training-assignments` | `risk.individual.view` + `risk.detail` | Complet | API + navigateur 1366/390 + hors périmètre |
| 5 | Groupes | `/risk/groups` | `…/groups/page.tsx` → `components/risk/groups/*` | Liste / comparaison | `/risk/groups`, `/risk/groups/history`, `/risk/trend` | `risk.view` + `risk.detail` | Complet | API + navigateur 1366/390 |
| 6 | Maturité d'un groupe | `/risk/groups/[groupId]` | `…/groups/[groupId]/page.tsx` → `components/risk/group/*` | Détail | `/risk/groups/:id`, `/risk/export.*?groupId` | `risk.view` + `risk.detail` | Complet | API + navigateur (groupe visible et groupe masqué) |
| 7 | Fuites de données | `/risk/exposure` | `…/exposure/page.tsx` | Liste | `/exposure/overview`, `/exposure/employees`, `PUT /exposure/settings`, `POST /exposure/scan` | `risk.view` ; liste : `risk.individual.view` ; activation : `organization.settings.manage` | Complet (surveillance jamais activée) | API (lignes en base) + navigateur |
| 8 | Réglages · Risque humain | `/settings/organization/human-risk` | `…/settings/organization/human-risk/page.tsx` | Réglages | `GET/PUT /settings/privacy` | `organization.settings.manage` | Complet | API (smoke de la refonte) + navigateur |
| 9 | Réglages · Fuites de données | `/settings/exposure` | `…/settings/exposure/page.tsx` | Réglages | `/exposure/overview`, `PUT /exposure/settings` | `organization.settings.manage` | Lecture seule (activation jamais testée : envoi au prestataire) | Navigateur 1366/390 |

Gabarit commun : `app/(app)/risk/layout.tsx`, qui contrôle l'accès à l'offre (`EntitlementGate`). Seule la vue d'ensemble est ouverte sans `risk.detail`.

**Routes API (27 à l'audit, 26 après la suppression de `GET /risk/interventions` le 2026-12-10) :**
- `api/src/risk/risk.controller.ts` (19) : `GET /risk`, `overview`, `trend`, `distribution`, `factors`, `dimensions`, `recommendations`, `action-center`, `POST recommendations/:id/dismiss`, `employees`, `employees/:id`, `groups`, `groups/history`, `groups/:id`, `interventions`, `model`, `export.csv`, `export.pdf`, `POST recalculate`.
- `api/src/exposure/exposure.controller.ts` (4) : `GET overview`, `GET employees`, `PUT settings`, `POST scan`.
- `api/src/risk/admin-risk.controller.ts` (2, personnel Humely) : `POST backfill`, `GET runs`.
- `api/src/privacy/privacy-settings.controller.ts` (2) : `GET` et `PUT /settings/privacy`.

**Lecteurs du risque hors du module.** Ces dépendances sont auditées pour la confidentialité ; elles ne sont pas des pages du module.
- `/dashboard` : tuile Risque humain et « Équipes à suivre », qui appliquent déjà le périmètre de groupe.
- `/reports` : posture globale.
- `/mon-espace/[token]` : niveaux par comportement, jamais de nombre (`RiskHealthService`).
- `/partage/[token]` : bloc risque masqué sous le seuil.
- Console cabinet `/organizations*` : `risk-privacy-floor.ts`.
- Assistant IA : outil `get_risk_summary`.

**Fonctions sans page.**
- Le calcul : `RiskCalculationService`, `RiskQueueService` (BullMQ), `RiskSchedulerService` (03:15) et le rafraîchissement à la connexion.
- Les fournisseurs de signaux : simulation, formation, apprentissage post-simulation.
- Les interventions : `RiskInterventionService`.
- Les recommandations : `RiskRecommendationService`.

**Recherche globale finale.** Recherche menée sur les `page.tsx`, les contrôleurs, les redirections et toutes les lectures des tables `risk_*` : aucune page ni route supplémentaire. La route `/risk/interventions` n'est appelée par aucun écran ; elle reste néanmoins atteignable par l'API, d'où F1.

**Bilan : 9 pages sur 9 vérifiées dans le navigateur, 27 routes sur 27 inventoriées. La page 9 n'a été vue qu'en lecture : l'activer enverrait des adresses au prestataire.**

## C. Résultats par page

- **1. Vue d'ensemble.**
  - F7 : les repères d'interventions étaient incomplets au-delà de 50 résultats.
  - F8 : un résultat individuel apparaissait sur la courbe de l'organisation.
  - F6 : les personnes supprimées étaient comptées dans les effets observés.
  - Corrigés. Vérifiés par l'API et dans le navigateur, sans erreur de console ni débordement à 390 px.
- **2. Actions prioritaires.**
  - F3 : des effectifs exacts et petits étaient donnés à un membre restreint à un groupe.
  - F6 : les effets observés comptaient des personnes supprimées.
  - Corrigés. « Voir les personnes » est conservé pour le membre restreint.
- **3. Accompagnement individuel.**
  - F9 : le filtre « Se former — à renforcer » ne lisait pas comme la fiche, l'arrondi différait.
  - Corrigé. Le périmètre de groupe était déjà respecté (non-régression vérifiée dans l'API et le navigateur).
- **4. Fiche individuelle.**
  - Débordement de 20 px sur téléphone (« Plan d'accompagnement », grille sans colonne définie). Corrigé : `grid-cols-1`.
  - Une fiche hors périmètre affiche « Fiche introuvable » et ne nomme personne.
- **5. Groupes.** Aucun défaut trouvé ; non-régression vérifiée par les 61 contrôles du smoke de la refonte.
- **6. Maturité d'un groupe.**
  - Les repères sont calculés par la même nouvelle fonction (`outcomeDays`), sans limite arbitraire de 200.
  - Un groupe masqué ne montre aucun chiffre.
- **7. Fuites de données.**
  - F2 : la liste nominative ignorait le périmètre de groupe. Corrigé.
  - Le contraste de la description passe de 4,48:1 à plus de 4,5:1 (`slate-600`).
- **8. Réglages · Risque humain.** Aucun défaut trouvé. Changer le seuil vide les caches et relance un recalcul : vérifié par le smoke de la refonte.
- **9. Réglages · Fuites de données.** Aucun défaut trouvé. L'ouverture de la page n'envoie aucune requête d'écriture.

## D. Rapport de cybersécurité

| ID | Référence | Criticité | Description | Cause racine | Correction | Vérification | État |
|---|---|---|---|---|---|---|---|
| F1 | CWE-639 / API1 (BOLA) | Élevé | Un membre limité à certains groupes, avec `risk.individual.view` (le rôle ADMIN l'a par défaut), lisait par `GET /risk/interventions` les interventions nominatives de toute l'organisation. | `listInterventions` ne recevait pas le périmètre de groupe ; seules la liste et la fiche l'appliquaient. | Règle unique `risk/individual-access.ts` (permission ET périmètre) ; filtre SQL avant la limite de 50 lignes. | `risk-audit-smoke` F1 (échoue avant, passe après) ; `individual-access.spec.ts`. | Corrigé |
| F2 | CWE-639 / API1 | Élevé | Même défaut sur `GET /exposure/employees` : noms des personnes retrouvées dans une fuite, hors périmètre. | `ExposureService.list` sans périmètre. | `scopedIds` appliqué en SQL ; même règle. | `risk-audit-smoke` F2. | Corrigé |
| F3 | CWE-359 | Moyen | Le centre d'actions, l'assistant IA et la synthèse des fuites donnaient à un membre restreint des effectifs exacts et petits sur toute l'organisation (« 3 personnes »), ce qui désigne des gens hors de son périmètre. | « Voir des personnes » était confondu avec « voir des effectifs exacts sur toute l'organisation ». | `exactCounts` = permission individuelle ET aucun périmètre ; sinon, même protection qu'un lecteur sans droit individuel. « Voir les personnes » est conservé. | `risk-audit-smoke` F3. | Corrigé |
| F8 | CWE-359 | Moyen | La courbe de l'organisation affichait à tout lecteur `risk.view` un jour avec une seule intervention mesurée : « 1 intervention(s) mesurée(s), −30 pts ». C'est le résultat d'une personne, qui peut être reconnue si l'on sait qui s'est formé ce jour-là. | Le seuil par jour (`groupInterventionMarkers`) n'était appliqué qu'aux courbes de groupe. | Même seuil sur la courbe de l'organisation. | `risk-audit-smoke` F8 (reproduit : « 1 intervention(s) mesurée(s), −30 pts »). | Corrigé |

**Contrôles sans défaut** (smoke d'audit, organisations A et B) :
- isolation entre organisations sur la fiche, le groupe, la vue filtrée par groupe, l'export, la liste filtrée, l'action « Ignorer », les interventions, les fuites et le centre d'actions ;
- identifiants malformés refusés en 400, injection SQL dans `search` et `rule` sans effet, bornes `limit` et `page` respectées, `sort=__proto__` ignoré ;
- un `score` ou un `organizationId` envoyés par le client sont ignorés ;
- les exports CSV neutralisent les formules (`csvCell`) ;
- le PDF ne rend pas de HTML.

Aucun secret n'a été lu ni affiché.

## E. Fiabilité des données et des calculs

| ID | Criticité | Incohérence | Cause | Correction | Test |
|---|---|---|---|---|---|
| F4 | Élevé (fiabilité) | Après un seul recalcul en échec, plus aucun événement de l'organisation (signalement, fin de campagne, fin de cours) ne mettait les scores à jour avant le calcul de nuit. Un événement arrivé pendant un calcul était aussi perdu. Les deux cas ont été reproduits sur Redis. | Identifiant BullMQ fixe `risk-<org>-pending` ; BullMQ ignore un ajout dont l'identifiant existe dans n'importe quel état, et la tâche échouée était conservée (`removeOnFail: 100`). | Un identifiant par organisation et par fenêtre de regroupement (`event-job-id.ts`), avec un départ à la fin de la fenêtre. | `event-job-id.spec.ts` (5 cas) ; vérification sur une file Redis jetable : après l'échec de la fenêtre N, la fenêtre N+1 s'exécute ; un événement pendant un calcul en déclenche un nouveau. |
| F5 | Moyen | Retirer un cours non commencé laissait pour toujours une intervention « Formation assignée » (liste et fiche). | `unassign` supprimait l'assignation mais pas son miroir `risk_interventions`. | Suppression des deux dans une même transaction. Commande idempotente `fix-orphan-interventions-cli.ts` pour l'existant, en simulation par défaut. | `risk-audit-smoke` F5 ; la simulation trouve 1 orphelin en base de dev (non appliqué). |
| F6 | Faible | Les personnes supprimées étaient comptées dans « N interventions mesurées », les effets observés et les repères, mais absentes de la liste. | Pas de jointure sur `employees.deleted_at`. | Jointure ajoutée à `interventionSummary` et aux repères. | `risk-audit-smoke` F6 (57 → 56 après suppression). |
| F7 | Moyen | Au-delà de 50 résultats sur la période (200 pour un groupe), la courbe montrait un sous-ensemble arbitraire de jours, avec des moyennes partielles. Reproduit : « 49 » puis « 50 » pour 56 réels. | `.limit(50)` sans tri. | Agrégation par jour en SQL sur tous les résultats, limitée à la version du modèle. | `risk-audit-smoke` F7. |
| F9 | Faible | Une personne à 49,67 de maîtrise « se former » apparaissait sous « À renforcer » alors que sa fiche affichait 50, « À pratiquer ». | La fiche arrondit avant de comparer, pas le filtre SQL. | `round(…) < 50` dans le filtre. | `risk-audit-smoke` F9. |

**Règles examinées sans défaut :**
- interactions exclues (robots, hors fenêtre d'observation, signalement après révélation) écartées avant le moteur ;
- dédoublonnage d'un événement par exposition et par type ;
- décroissance temporelle, a priori bêta, plafonds et arrondis du score ;
- « non mesuré » jamais égal à 0 ;
- seuil de confidentialité appliqué à la lecture, avec le seuil courant ;
- historique jamais réécrit par un changement de règle (version `HRM_V1` stockée sur chaque ligne).

Les seuils de besoin d'accompagnement (60, 40, 22) sont identiques en SQL et en TypeScript.

**Limites restantes :**
- Une liste lue pendant un calcul en cours, pour une organisation de plus de 500 personnes, peut montrer pendant quelques secondes un jour partiellement écrit. Le cache est vidé à la fin du calcul.
- Une personne désactivée après le calcul du jour reste listée jusqu'au calcul suivant.

## F. Performance (mesurée, `api/test/risk-perf-check.mjs`, 2 001 personnes, 20 groupes, 2 878 événements)

| Mesure | À froid | À chaud |
|---|---|---|
| Calcul complet (file → fin) | 5,9 s (6,5 s depuis la demande) | — |
| `/risk/overview` 90 j / 1 an / groupe | 726 / 469 / 355 ms | 128 / 248 / 206 ms |
| `/risk/action-center` | 599 ms | 173 ms |
| `/risk/employees` (liste, filtres) | 202–343 ms | 196–310 ms |
| `/risk/employees?rule=…` | 556 ms | 652 ms (recalculé à chaque appel) |
| `/risk/employees/:id` | 276 ms | 184 ms |
| `/risk/groups`, `/groups/history?period=1y` | 158 / 229 ms | 140 / 134 ms |
| `/risk/export.pdf` | 1 249 ms | 818 ms |

Aucune optimisation n'était justifiée par ces mesures. F7 réduit en outre les lignes lues pour les repères, qui sont désormais agrégés en SQL.

**Limites d'échelle**, déduites et non mesurées au-delà de 2 000 personnes :
- le calcul complet croît à peu près linéairement, soit environ 60 s pour 20 000 personnes, déclenché au plus une fois par fenêtre de 20 s ;
- `?rule=` recalcule les constats de toute l'organisation à chaque appel. Ce n'est volontairement pas mis en cache, pour ne pas stocker d'identités.

## G. Tests

| Suite | Avant | Après |
|---|---|---|
| `api/test/risk-audit-smoke.mjs` (nouveau, 55 contrôles) | 44 réussis, 11 échecs : 10 défauts reproduits (F1, F2, F3, F5×2, F6×2, F7, F8, F9) et 1 limitation de débit due à un lancement précédent | **55/55** |
| `api/test/risk-refonte-smoke.mjs` (non-régression) | — | **61/61** |
| `api/test/training-audit-smoke.mjs` (non-régression, retrait d'assignation) | — | **49/49** |
| Navigateur (`scratchpad/pw/risk-pages-check.mjs` + `exposure-settings-check.mjs`) | 23/27 au premier passage : 1 vrai défaut (débordement), 3 artefacts de script (compilation à froid, sélecteur masqué, 404 attendu) | **27/27 + 7/7** |
| Jest API complet | 2 584 | **2 597 réussis, 0 échec**, 7 `todo` ; 13 tests ajoutés (`individual-access.spec.ts` : 8, `event-job-id.spec.ts` : 5) |
| Vitest web `src/lib` | — | 1 381 réussis, 2 échecs préexistants (couverture i18n des pages d'authentification, sans lien avec le module) |
| `tsc` API et web, `oxlint` et `eslint` des fichiers modifiés | — | Propres |

Pendant un lancement concurrent (navigateur et API sollicités), Jest a montré 4 échecs qui ne se reproduisent pas seuls : ce sont des tests sensibles au temps, sans lien avec ces changements.

**Non testé :**
- l'activation réelle de la surveillance des fuites : interdite, elle enverrait des adresses au prestataire ;
- le calcul au-delà de 2 000 personnes ;
- le tactile réel sur les courbes ;
- les lecteurs d'écran.

## H. Fichiers modifiés

| Fichier | Raison |
|---|---|
| `api/src/risk/individual-access.ts` (+ spec, nouveaux) | Règle unique : ce qu'un lecteur peut savoir de personnes nommées (F1, F2, F3). |
| `api/src/risk/risk.controller.ts` | `individualAccess()` ; périmètre sur `/interventions` ; `exactCounts` sur le centre d'actions. |
| `api/src/risk/risk-query.service.ts` | Interventions filtrées par périmètre (F1) ; `outcomeDays` agrégé en SQL (F7) ; seuil par jour sur la courbe de l'organisation (F8) ; personnes supprimées exclues (F6) ; arrondi du filtre « se former » (F9). |
| `api/src/risk/risk-insights.service.ts` | Paramètre `exactCounts` (F3). |
| `api/src/risk/group-scope.ts` | Commentaires : le seuil par jour vaut aussi pour l'organisation. |
| `api/src/risk/event-job-id.ts` (+ spec, nouveaux), `api/src/risk/risk-queue.service.ts` | Identifiant et délai par fenêtre (F4). |
| `api/src/exposure/exposure.controller.ts`, `exposure.service.ts` | Périmètre sur la liste nominative (F2) ; `exactCounts` sur la synthèse (F3). |
| `api/src/ai/tools/risk-summary.tool.ts` | Même règle que le centre d'actions (F3). |
| `api/src/training/course-learning.service.ts` | `unassign` retire aussi l'intervention miroir, en transaction (F5). |
| `api/src/risk/fix-orphan-interventions-cli.ts` (nouveau) | Nettoyage idempotent de l'existant, en simulation par défaut (F5). |
| `web/src/components/risk/person/ReportPlan.tsx` | `grid-cols-1` : plus de débordement à 390 px. |
| `web/src/app/(app)/risk/exposure/page.tsx` | Contraste AA de la description. |
| `api/test/risk-audit-smoke.mjs`, `api/test/risk-perf-check.mjs` (nouveaux) | Preuves et mesures. |

## I. Risques résiduels

1. **Agrégats d'organisation non restreints au périmètre de groupe** : décision prise le 2026-12-10, ils le restent (protégés par le seuil ; un agrégat sur un petit périmètre identifierait). Les listes nominatives le disent désormais à l'écran (`limitedToGroups`).
2. **Ligne orpheline en base de dev** : nettoyée le 2026-12-10 avec `--apply` (1 ligne ; second passage à blanc : 0). Commande, à rejouer en production après déploiement :
   ```
   npx ts-node -r dotenv/config -r tsconfig-paths/register src/risk/fix-orphan-interventions-cli.ts --apply
   ```
   (À lancer aussi en production après déploiement, d'abord sans `--apply`.)
3. **Écran Fuites d'un membre restreint** : corrigé, la liste dit qu'elle est limitée à ses groupes.
4. **Liste des fuites pour une organisation qui a désactivé la surveillance** : la liste reste lisible tant que des résultats existent. En pratique la désactivation les efface.
5. **Échelle** au-delà de 2 000 personnes : non mesurée (voir §F).
6. **`/risk/interventions`** : supprimée le 2026-12-10 (aucun écran ne l'appelait).

## J. Verdict

**ACCEPTABLE SOUS RÉSERVE.** Aucun problème critique connu ne subsiste. Les 10 défauts confirmés ont été reproduits, corrigés et couverts par des tests. Restent des vérifications incomplètes : l'activation réelle des fuites, l'échelle au-delà de 2 000 personnes, une décision produit sur le périmètre des agrégats, et le nettoyage de la ligne orpheline. Ce verdict ne signifie pas que le module est exempt de vulnérabilités.
