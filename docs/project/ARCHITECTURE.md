# Architecture

Vue d'orientation. Le détail est dans les documents cités, à lire seulement si la tâche le demande.

## Organisation

| Dossier | Rôle |
|---|---|
| `api/` | API NestJS (:3001). REST sous `/api/v1`, routes publiques `/t/:token` et `/p/:token` hors préfixe |
| `web/` | Next.js (:3000) : application, marketing, pages publiques des employés. Le build `NEXT_PUBLIC_APP_SURFACE=admin` donne la console de la plateforme (:3002) |
| `integrations/gmail-addon/` | Module Gmail du bouton de signalement |
| `agents/ad-agent/` | Agent Active Directory de Sentinel, installé chez le client (hors workspaces, sans dépendance) |
| `docs/` | Documentation détaillée par thème |
| `apps/` | Vide |

`node_modules` est partagé par les workspaces npm `api` et `web`. Postgres et Redis tournent en Docker.

## Domaines de `api/src/`

| Groupe | Dossiers |
|---|---|
| Socle | `auth`, `tenant`, `users`, `organizations`, `custom-roles`, `modules`, `billing`, `audit`, `notifications`, `common`, `db` |
| Personnes | `employees` (dont le portail Mon espace), `groups`, `imports`, `integrations/microsoft` |
| Simulation | `scenarios`, `email-templates`, `page-templates`, `library`, `smtp`, `campaigns`, `report-button`, `public` |
| Apprentissage | `learning` (page post-simulation, moteur dans `engine/`), `training` (cours), `awareness-programs`, `knowledge-base` |
| Mesure | `risk` (moteur dans `engine/`), `reports`, `dashboard`, `exposure`, `password-health`, `privacy` |
| Posture des identités | `sentinel` (moteur pur dans `engine/`, connecteur Graph dans `connectors/`) ; agent AD dans `agents/ad-agent/` |
| Engagement | `gamification` |
| Autres | `ai` (assistant, passe par OpenRouter), `onboarding`, `me`, `contact`, `marketing-events`, `backups`, `admin` |

Le code métier testable vit dans des modules purs (`engine/`, `interaction-filter.ts`, `awareness-score.ts`, `campaign-funnel.ts`…).

## Flux principaux

**Campagne :** création (destinataires dédupliqués) → lancement (jeton généré, seul son hash est stocké) → file BullMQ → e-mail → `campaign_events`.

**Interaction d'un destinataire :**

1. `GET /t/:token` ou la fausse page `/p/:token` passe par `TrackingService`.
2. `classifyInteraction` filtre les robots et les réactions tardives. Ce qui est écarté devient un événement `EXCLUDED_INTERACTION`.
3. Si l'interaction compte : événement, statut du destinataire, formation assignée éventuelle, recalcul du risque.
4. Redirection vers `/s/:token`.

**Page post-simulation :** `LearningService` construit le contenu au chargement, sans rien écrire, sauf l'assignation de formation. La session naît à « Commencer ».

**Mesure :** `campaign-funnel.ts` et `awareness-score.ts` calculent à partir des événements. Le moteur de risque ne lit que les comportements et les retests ; les quiz et parcours n'y entrent pas.

**Employés :** aucun compte. Accès par jetons hachés : destinataire de campagne, assignation de formation, portail.

**Permissions :** rôle `OWNER`/`ADMIN`/`ANALYST` ou rôle personnalisé, vérifiés par `PermissionsGuard` et `ModuleGuard` au niveau HTTP.

## Documents détaillés

| Sujet | Document |
|---|---|
| Multi-tenant | `docs/architecture/multi-tenancy.md` |
| Paramètres | `docs/architecture/settings.md`, `docs/security/settings.md` |
| Campagnes automatisées | `docs/architecture/campaign-automation.md` |
| Rendu des modèles | `docs/architecture/template-rendering.md`, `docs/security/template-rendering.md` |
| Risque humain | `docs/product/human-risk-management.md`, `docs/security/human-risk-model.md` |
| Page post-simulation | `docs/product/post-phishing-teachable-moment.md`, `docs/security/post-phishing-privacy.md` |
| Cours | `docs/training/course-studio.md`, `docs/training/course-scoring.md`, `docs/features/training-library.md` |
| Console d'administration | `docs/admin-console.md` |
| Permissions (audit) | `docs/audits/permissions-audit.md` |
| Microsoft Entra, bouton de signalement | `docs/integrations/` |
| Humely Sentinel | `docs/integrations/sentinel.md`, `docs/integrations/sentinel-ad-agent.md`, `docs/security/sentinel-data.md` |
| API, base de données, sécurité | `docs/api.md`, `docs/database.md`, `docs/security.md` |

**À lire avec prudence :** `README.md` et `docs/architecture.md` datent en partie de l'ère PhishAware et ne couvrent pas les domaines récents. En cas de doute, le code fait foi.
