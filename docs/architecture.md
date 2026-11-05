# Architecture

## Vue d'ensemble

```text
Next.js (web/)
    |
    | HTTPS / REST (/api/v1)          HTTPS (public, no auth)
    ↓                                  ↓
NestJS API (api/) ───────────────── /t/:token (tracking pixel + click)
    |
    ├── PostgreSQL (Drizzle ORM)
    ├── Redis (BullMQ queue + dashboard cache)
    └── SMTP (nodemailer, ou log en mode développement)
```

L'API est un **monolithe modulaire** : un seul `AppModule` NestJS déclare tous les controllers/providers (pas de découpage en sous-modules Nest). Chaque domaine métier vit dans son propre dossier sous `api/src/` (`employees/`, `campaigns/`, `training/`, …) avec un service, un controller, et un DTO pour la validation. C'est un choix délibéré pour un projet de cette taille — pas de microservices, pas de CQRS, pas d'event sourcing.

## Multi-tenance

Chaque table métier porte un `organization_id`. Le frontend n'envoie jamais cet identifiant : il est résolu côté backend à partir du JWT (`TenantService.requireTenantId(req.user)`), lui-même émis uniquement au login/signup avec l'`organization_id` réel de l'utilisateur authentifié. Toute requête de lecture/écriture est filtrée par cet identifiant (`WHERE organization_id = :tenantId AND id = :resourceId`), de sorte qu'un ID deviné ou volé d'une autre organisation retourne 404, jamais les données. Vérifié par des tests HTTP réels dans `api/test/smoke.mjs`.

## RBAC

Trois rôles : `OWNER`, `ADMIN`, `ANALYST`, stockés sur `users.role` (enum Postgres) et embarqués dans le JWT — mais le contrôle d'accès réel ne porte jamais sur ce rôle brut. Chaque route déclare les permissions granulaires qu'elle requiert (`@RequirePermissions('campaigns.create')`, catalogue complet dans `api/src/auth/permissions.ts`) et `PermissionsGuard` relit `role`/`isActive`/`permissionGrants`/`permissionRevokes` **fraîchement en base à chaque requête** — jamais depuis le JWT, qui peut vivre 7 jours. Un changement de rôle, une permission révoquée ou une désactivation prennent donc effet sur la requête suivante, avec le même token, sans attendre une reconnexion. Appliqué exclusivement côté backend, jamais par du masquage frontend : le frontend adapte l'UI (boutons cachés) uniquement pour l'ergonomie. Détail complet dans [docs/architecture/multi-tenancy.md](architecture/multi-tenancy.md).

## Cycle de vie d'une campagne

```text
DRAFT ──(scheduledAt futur)──> SCHEDULED ──(cron chaque minute)──┐
  │                                                                │
  └──(lancement manuel)──────────────────────────────────────────┼──> QUEUED ──> RUNNING ──> COMPLETED
                                                                   │
                                                    PAUSED <───────┘ (pause manuelle depuis RUNNING)
                                                      │
                                                      └──> RUNNING (reprise)

Toute étape sauf COMPLETED/CANCELLED ──(annulation manuelle)──> CANCELLED
```

- La création d'une campagne résout les destinataires (employés + membres des groupes sélectionnés, dédupliqués) et crée une ligne `campaign_recipients` par destinataire, avec un hash de token placeholder.
- Au lancement (`CampaignQueueService.launchCampaign`), un token brut est généré **à ce moment précis** pour chaque destinataire, son hash remplace le placeholder en base, et le token brut (jamais persisté) part dans le job BullMQ pour construire les liens de l'email. Une fois le job traité, le token brut n'existe plus nulle part sauf dans l'email déjà envoyé.
- `CampaignSchedulerService` (cron `@nestjs/schedule`, toutes les minutes) lance automatiquement les campagnes `SCHEDULED` dont l'heure est passée, en réutilisant exactement le même chemin que le lancement manuel.
- Le worker BullMQ (`CampaignQueueService`) envoie les emails de simulation, enregistre les événements `SENT`, puis marque la campagne `COMPLETED`. Si Redis est indisponible, le traitement retombe en mode synchrone dans la requête HTTP (pas de perte de fonctionnalité en dev sans Redis).

## Tracking et page pédagogique

Le tracking public est **séparé** de l'API authentifiée :

- `GET /t/:token` et `GET /t/:token/pixel` (hors `/api/v1`, aucune auth) : résolvent le token en le hachant et en cherchant la correspondance en base, enregistrent l'événement (`CLICKED`/`OPENED`), et redirigent vers la page pédagogique du frontend (`/s/:token`) — sans jamais exposer d'ID interne (organisation, employé, campagne) dans l'URL ou la réponse.
- `GET/POST /api/v1/public/simulation/:token` (public, non authentifié) : sert le contenu de la page `/s/:token` (nom du scénario, signaux à repérer, quiz éventuel) et reçoit le signalement / les réponses au quiz.

## Analytics

`DashboardRepository` calcule les métriques directement depuis `campaign_events` et `training_assignments` (agrégations SQL, pas de table de métriques journalières pré-calculée — jugé inutile à l'échelle TPE/PME visée). `DashboardController` met le résultat en cache Redis 60 secondes par organisation et par période (`dashboard:{organizationId}:{period}`) pour éviter de recalculer à chaque clic.

## Pourquoi pas de tests Jest classiques pour les services ?

Voir la section "Limitations connues" du README : les paquets `@nestjs/*` installés sont en ESM pur et cassent le runtime CommonJS de Jest dès qu'une classe décorée est importée. Les règles de sécurité critiques sont donc vérifiées par des requêtes HTTP réelles (`api/test/smoke.mjs`) plutôt que par des unit tests mockés.
