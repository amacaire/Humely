# Base de données

PostgreSQL + Drizzle ORM. Schéma défini dans `api/src/db/schema.ts`, migrations versionnées dans `api/drizzle/`.

```bash
npm --prefix api run db:generate   # génère une migration à partir de schema.ts
npm --prefix api run db:migrate    # applique les migrations
npm --prefix api run db:studio     # (si configuré) explorateur visuel Drizzle
```

## Tables

| Table | Rôle |
|---|---|
| `organizations` | Tenants. `industry`/`company_size`/`country`/`timezone` pour l'onboarding, `onboarding_completed_at` nullable. |
| `users` | Comptes. `role` = enum `OWNER \| ADMIN \| ANALYST`. Un utilisateur appartient à une seule organisation. |
| `groups` | Groupes d'employés, uniques par `(organization_id, name)`. |
| `employees` | `status` = enum `ACTIVE \| INACTIVE`, `deleted_at` pour la suppression logique. Unique sur `(organization_id, email)`. |
| `employee_groups` | Table de jointure N-N employés ↔ groupes (clé composite). |
| `email_domains` | Un domaine par organisation. `verification_token_hash` — le token brut n'est jamais stocké, seulement son hash SHA-256 ; la vérification interroge un enregistrement DNS TXT réel et compare son hash. |
| `scenarios` | Bibliothèque de scénarios de phishing. `organization_id` nullable = scénario système partagé entre tous les tenants. `source` = enum `SYSTEM \| CUSTOM \| AI_GENERATED` (le troisième n'est pas encore alimenté). |
| `training_modules` | Modules de formation. Même convention `organization_id` nullable = système. `content`/`quiz` en JSONB. |
| `campaigns` | `status` = enum `DRAFT \| SCHEDULED \| QUEUED \| RUNNING \| PAUSED \| COMPLETED \| CANCELLED \| FAILED`. Référence `scenario_id` et `training_id` (nullable). |
| `campaign_recipients` | Un destinataire = un employé rattaché à une campagne. `tracking_token_hash` unique (hash SHA-256 d'un token à usage unique, régénéré à chaque lancement — voir `docs/architecture.md`). `status` = enum reprenant la progression individuelle (`PENDING → SENT → DELIVERED → OPENED → CLICKED → REPORTED`, ou `FAILED`). |
| `campaign_events` | Table **append-only** des événements comportementaux (`SENT`, `DELIVERED`, `OPENED`, `CLICKED`, `REPORTED`, `TRAINING_STARTED`, `TRAINING_COMPLETED`, `QUIZ_STARTED`, `QUIZ_COMPLETED`). Source de vérité pour les métriques du dashboard. |
| `training_assignments` | Formation assignée à un employé, éventuellement liée à une campagne. `score` 0–100. |
| `import_jobs` | Historique des imports CSV, avec compteurs de succès/échecs et détail des erreurs en JSONB. |
| `audit_logs` | Journal des actions sensibles (voir `docs/security.md`). |

## Contraintes et index notables

- `employees_org_email_idx` : unique `(organization_id, email)` — empêche les doublons par organisation sans bloquer le même email dans deux organisations différentes.
- `groups_org_name_idx` : unique `(organization_id, name)`.
- `campaign_recipients_campaign_employee_idx` : unique `(campaign_id, employee_id)` — un employé ne peut être destinataire qu'une fois par campagne.
- `campaign_recipients_token_idx` : unique sur le hash de token — condition nécessaire à la résolution O(1) d'un clic de tracking.
- Toutes les tables métier référencent `organizations.id` en clé étrangère ; la suppression en cascade est utilisée uniquement là où la relation est strictement possédée (ex. `employee_groups`, `campaign_recipients` → `campaigns`).

## Choix délibérément simplifiés pour le MVP

- Pas de table `organization_members` séparée : un utilisateur appartient à une seule organisation via `users.organization_id`. Suffisant pour la cible TPE/PME et évite la complexité d'une adhésion multi-organisations non demandée par le cahier des charges.
- Pas de table `dashboard_daily_metrics` pré-agrégée : les métriques sont calculées à la volée depuis `campaign_events` (mis en cache Redis 60s), ce qui reste largement suffisant au volume d'une TPE/PME et évite un pipeline d'agrégation à maintenir.


## Human Risk Management (migration 0015)

`risk_snapshots`, `risk_aggregate_snapshots`, `risk_recommendations`, `risk_interventions`, `risk_intervention_outcomes`, `risk_calculation_runs` — voir
[docs/security/human-risk-model.md](security/human-risk-model.md) §12. Toutes les tables portent `organization_id` (cascade). Snapshots et agrégats sont
idempotents (upsert sur `(org, [employé|groupe], jour, version)`), versionnés (`calculation_version`) et dérivés : `campaign_events` reste la source de vérité immuable.
Index ajoutés sur les tables existantes : `campaign_recipients(employee_id)`, `training_assignments(organization_id, employee_id)`.


## Apprentissage post-simulation (migration 0016)

`learning_sessions` (unique par `recipient_id`, `completed_at` posé une seule fois), `learning_events` (append‑only, `unique(recipient_id, dedupe_key)`, `metadata` en liste blanche),
`organizations.learning_settings jsonb`. Cascade depuis organisation/campagne/destinataire/employé. Volontairement séparé de `campaign_events`. Voir
[product/post-phishing-teachable-moment.md](product/post-phishing-teachable-moment.md).
