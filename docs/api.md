# API

Base authentifiée : `/api/v1`. Tracking public (aucune authentification) : `/t`.

Toutes les routes authentifiées attendent `Authorization: Bearer <jwt>`. Les routes marquées **OWNER/ADMIN** rejettent les autres rôles avec `403 FORBIDDEN`.

Format d'erreur standard :

```json
{ "statusCode": 400, "code": "EMPLOYEE_ALREADY_EXISTS", "message": "...", "requestId": "..." }
```

## Health

- `GET /api/v1/health`

## Auth

- `POST /api/v1/auth/signup` `{ email, password, name, organizationName }` — crée l'organisation et son premier utilisateur (OWNER)
- `POST /api/v1/auth/login` `{ email, password }`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/change-password` `{ currentPassword, newPassword }`

## Organisation

- `GET /api/v1/organizations/me`
- `PATCH /api/v1/organizations/me` **OWNER/ADMIN** `{ name?, industry?, companySize?, country?, timezone? }`
- `GET /api/v1/organizations/members`
- `PATCH /api/v1/organizations/members/:id/role` **OWNER** `{ role }`

## Onboarding

- `GET /api/v1/onboarding` — statut des étapes (`organization`, `employees`, `emailDomain`, `firstCampaign`) + `completed`
- `PATCH /api/v1/onboarding/organization` **OWNER/ADMIN**
- `GET /api/v1/onboarding/email-domain`
- `POST /api/v1/onboarding/email-domain` **OWNER/ADMIN** `{ domain }` → renvoie l'enregistrement DNS TXT à créer (token affiché une seule fois)
- `POST /api/v1/onboarding/email-domain/verify` **OWNER/ADMIN** — résout le TXT réel et compare son hash
- `POST /api/v1/onboarding/complete` **OWNER/ADMIN**

## Employés

- `GET /api/v1/employees` → `{ data: Employee[], meta: { page, limit, total } }`
- `POST /api/v1/employees` **OWNER/ADMIN** `{ email, firstName, lastName, groupIds? }`
- `POST /api/v1/employees/import` **OWNER/ADMIN** `{ csv: string }` — traitement synchrone, retourne l'`ImportJob` avec compteurs et erreurs par ligne
- `GET /api/v1/employees/import/:jobId`
- `GET /api/v1/employees/:id`
- `GET /api/v1/employees/:id/history` — campagnes reçues + formations suivies
- `PATCH /api/v1/employees/:id` **OWNER/ADMIN**
- `DELETE /api/v1/employees/:id` **OWNER/ADMIN** — suppression logique
- `GET /api/v1/employees/:id/export` **OWNER/ADMIN** — export RGPD (portabilité)
- `POST /api/v1/employees/:id/erase` **OWNER/ADMIN** — anonymisation RGPD (droit à l'effacement ; la ligne est conservée anonymisée pour ne pas fausser les agrégats historiques)

## Groupes

- `GET /api/v1/groups`
- `POST /api/v1/groups` **OWNER/ADMIN** `{ name }`
- `DELETE /api/v1/groups/:id` **OWNER/ADMIN**

## Scénarios

- `GET /api/v1/scenarios` — bibliothèque système + scénarios personnalisés de l'organisation
- `GET /api/v1/scenarios/:id`
- `POST /api/v1/scenarios` **OWNER/ADMIN** — crée un scénario `CUSTOM`

## Formation

- `GET /api/v1/training` — modules système + personnalisés, avec statistiques d'assignation
- `GET /api/v1/training/:id`
- `POST /api/v1/training` **OWNER/ADMIN** `{ title, category, durationMinutes?, steps?, questions? }`
- `PATCH /api/v1/training/:id` **OWNER/ADMIN** — refusé sur un module système (403)
- `DELETE /api/v1/training/:id` **OWNER/ADMIN** — refusé sur un module système (403)

## Campagnes

- `GET /api/v1/campaigns` — avec métriques agrégées par campagne
- `POST /api/v1/campaigns` **OWNER/ADMIN** `{ name, objective, scenarioId, trainingId?, employeeIds?, groupIds?, scheduledAt? }` — au moins un destinataire requis (employé ou groupe non vide)
- `GET /api/v1/campaigns/:id`
- `GET /api/v1/campaigns/:id/report` — détail par destinataire
- `POST /api/v1/campaigns/:id/launch` **OWNER/ADMIN** — valide DRAFT/SCHEDULED, scénario présent, destinataires non vides
- `POST /api/v1/campaigns/:id/pause` **OWNER/ADMIN** — seulement depuis RUNNING
- `POST /api/v1/campaigns/:id/resume` **OWNER/ADMIN** — seulement depuis PAUSED
- `POST /api/v1/campaigns/:id/cancel` **OWNER/ADMIN** — refusé si déjà COMPLETED/CANCELLED

Les campagnes planifiées (`scheduledAt` futur) sont auto-lancées par un cron interne (voir `docs/architecture.md`), sans appel API nécessaire.

- `DELETE /campaigns/:id` — suppression définitive (permission `campaigns.delete`, audit `CAMPAIGN_DELETED`). Refusée (`409`) si la campagne est en cours d'envoi (`RUNNING`/`QUEUED`) : la mettre en pause ou l'annuler d'abord. Supprime en cascade destinataires, événements de suivi, sessions et événements d'apprentissage ; retire les interventions de risque humain liées ; recalcule les scores ; invalide les liens de suivi déjà envoyés (`410`).

## Dashboard

- `GET /api/v1/dashboard?period=7d|30d|90d` — KPI réels (taux de clic, de signalement, complétion formation, nombre de campagnes), tendance quotidienne, campagnes récentes, recommandations, statut d'onboarding. Mis en cache Redis 60s par organisation/période.

## Tracking public (hors `/api/v1`, aucune authentification)

- `GET /t/:token` — enregistre `CLICKED`, redirige (302) vers `/s/:token` côté frontend
- `GET /t/:token/pixel` — enregistre `OPENED`, renvoie un pixel transparent 1×1

## Simulation publique (`/api/v1/public/simulation`, aucune authentification)

- `GET /api/v1/public/simulation/:token` — contenu pédagogique (nom du scénario, signaux à repérer, quiz éventuel), sans exposer d'ID interne
- `POST /api/v1/public/simulation/:token/report` — enregistre `REPORTED`
- `POST /api/v1/public/simulation/:token/quiz` `{ answers: number[] }` — calcule le score, enregistre `QUIZ_COMPLETED`/`TRAINING_COMPLETED`

Un token inconnu ou expiré renvoie `410 Gone` sur ces routes, et une redirection gracieuse vers `/s/invalid` sur `/t/:token`.
`POST /p/:token/submit` (page de connexion simulée) répond `303` ; les champs du formulaire n'ont pas d'attribut `name`, aucune valeur saisie n'est transmise.

## Apprentissage post-simulation (`/api/v1/public/learning`, aucune authentification)

Détails : [product/post-phishing-teachable-moment.md](product/post-phishing-teachable-moment.md). Le token est le seul identifiant ; erreurs `410 { code: 'INVALID' | 'EXPIRED' }`.

- `GET /public/learning/:token?lang=fr|en` — `TeachableMoment` construit depuis les données réelles du scénario + progression ; quiz **sans** bonnes réponses
- `POST /public/learning/:token/events` `{ type, flagId?, found?, total? }` — `TEACHABLE_MOMENT_STARTED | RED_FLAG_VIEWED | RED_FLAG_EXPLORED | SPOT_COMPLETED | QUIZ_STARTED` (idempotent)
- `POST /public/learning/:token/quiz/answer` `{ questionId, answers[] }` — correction serveur, feedback immédiat
- `POST /public/learning/:token/complete` — pose `completed_at` une seule fois si révélation + indices + quiz sont faits

Authentifié : `GET /scenarios/:id/learning-preview` (`templates.view`), `GET|PUT /settings/learning` (`organization.settings.manage`, audité),
`GET /campaigns/:id/report/learning` (`reports.view`) ; `GET /risk/overview` porte un bloc `learning`.


## Risque humain (HRM) — `/api/v1/risk`

Tous les endpoints sont tenant‑scopés (organisation issue de la session) et n'acceptent jamais de score. Détails : [security/human-risk-model.md](security/human-risk-model.md).

| Route | Permission | Rôle |
|---|---|---|
| `GET /risk` , `/risk/overview?period=30d\|90d\|180d\|1y&groupId=` | `risk.view` | payload agrégé v2 (`schema: 2`) : `maturity`, `behaviors` (4), `coverage`, `series`, `groups` ; **aucune donnée individuelle** ; `suppressed: true` (et rien d'autre de chiffré) sous le seuil de personnes mesurées, organisation comprise |
| `GET /risk/trend`, `/distribution`, `/factors`, `/dimensions`, `/model` | `risk.view` | vues partielles (**dépréciées** : l'interface n'utilise plus que `/model` ; conservées pour compatibilité, soumises au même seuil) / explication du modèle (maturité, 4 comportements, niveaux) |
| `GET /risk/action-center`, `/risk/export.csv`, `/risk/export.pdf` | `risk.view` (+ `risk.detail`) | Action Center v2 (cinq questions, `effects`, `dataQuality`) ; « Rapport direction » agrégé, jamais nominatif, audité `RISK_REPORT_EXPORTED`. Les routes `/risk/simulator` et `/risk/simulate` ont été **supprimées** |
| `GET /risk/groups`, `/risk/groups/:groupId` | `risk.view` | groupes (masqués si < seuil mesurés) — `GET /risk/interventions` a été supprimée le 2026-12-10 (les interventions d'une personne sont sur sa fiche) ; `/risk/groups/:groupId` = l'aperçu du groupe + `group:{id,name}` : ses repères sous la courbe sont les campagnes reçues par ≥ seuil de ses membres et les jours d'interventions mesurées sur ≥ seuil personnes, et une recommandation qui cite un comportement mesuré sur < seuil personnes n'est pas renvoyée (`group-scope.ts`) |
| `GET /risk/groups/history?period=` | `risk.view` + offre `risk.detail` | maturité de chaque groupe affichable aujourd'hui dans le temps (`{groupId, points:[{date, maturity}]}`) ; un groupe masqué n'y figure pas, un jour mesuré sur moins de personnes que le seuil n'est pas un point |
| `GET /risk/recommendations`, `POST /risk/recommendations/:id/dismiss` | `risk.view` / `risk.manage` | recommandations explicables |
| `GET /risk/employees`, `/risk/employees/:employeeId` | `risk.individual.view` | accompagnement individuel : table filtrable (besoin d'accompagnement, comportement, groupe, recherche, tri) et fiche ; **chaque consultation est journalisée** (`RISK_INDIVIDUAL_LIST_VIEWED`, `RISK_INDIVIDUAL_SCORE_VIEWED`) |
| `POST /risk/recalculate` | `risk.manage` | recalcul asynchrone (3/min, audité) |
| `POST /admin/risk/backfill`, `GET /admin/risk/runs` | admin plateforme | backfill idempotent, journal des runs |
