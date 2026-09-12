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
