# PhishAware

SaaS B2B de sensibilisation au phishing pour TPE/PME : simulations de phishing pédagogiques et autorisées, mesure du risque humain, formation, et suivi de la progression dans le temps.

```text
TESTER → MESURER → FORMER → RETESTER → MESURER LA PROGRESSION
```

## Stack

- **Frontend** : Next.js 16 (App Router) + TypeScript + Tailwind CSS
- **Backend** : NestJS 12 + TypeScript, API REST sous `/api/v1`
- **Base de données** : PostgreSQL + Drizzle ORM (migrations versionnées)
- **Async** : Redis + BullMQ (envoi de campagnes, cache dashboard)
- **Auth** : JWT (7 jours), rôles OWNER / ADMIN / ANALYST

## Démarrage rapide

### 1) Installer les dépendances

```bash
cd /home/amacaire/phishing-awareness
npm install --prefix api --legacy-peer-deps
npm install --prefix web --legacy-peer-deps
```

> Si une installation a été interrompue en cours de route, vérifiez l'intégrité du cache npm (`npm cache verify`) avant de réinstaller — un cache corrompu peut produire des binaires natifs tronqués (voir "Limitations connues" plus bas).

### 2) Configurer l'environnement

```bash
cp api/.env.example api/.env
cp web/.env.example web/.env.local
```

### 3) Lancer PostgreSQL et Redis

```bash
docker compose up -d postgres redis
npm --prefix api run db:migrate
```

Au premier démarrage, l'API seed automatiquement :
- une bibliothèque de 5 scénarios système et 2 modules de formation système
- une organisation de démo (« PhishAware Demo ») avec 10 employés, 3 groupes, et une campagne terminée avec des métriques réelles

Comptes de démo (mot de passe `password`) :

| Email | Rôle |
|---|---|
| `clara@phishaware.fr` | OWNER |
| `admin@phishaware.fr` | ADMIN |
| `analyst@phishaware.fr` | ANALYST |

### 4) Lancer les applications

```bash
npm --prefix api run start:dev   # API sur :3001
npm --prefix web run dev         # Web sur :3000
```

Ou depuis un seul terminal : `npm run dev` (à la racine).

L'API expose un healthcheck sur `GET /api/v1/health`.

### 5) Tests

```bash
npm --prefix api run test         # tests unitaires (logique pure, sans dépendance NestJS)
npm --prefix api run test:smoke   # tests HTTP de bout en bout contre une instance en cours d'exécution
```

Le test smoke nécessite que l'API tourne (`start:dev`) et vérifie l'isolation multi-tenant, le RBAC, la machine à états des campagnes et la validation des tokens de tracking sur de vraies requêtes HTTP. Voir `docs/security.md` pour le détail, et « Limitations connues » ci-dessous pour l'explication de ce choix plutôt que des specs Jest classiques.

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — modules, flux de données, choix structurants
- [`docs/database.md`](docs/database.md) — schéma, tables, contraintes
- [`docs/api.md`](docs/api.md) — endpoints REST disponibles
- [`docs/security.md`](docs/security.md) — mesures de sécurité et limites du MVP
- [`docs/architecture/multi-tenancy.md`](docs/architecture/multi-tenancy.md) — isolation multi-tenant en détail (RBAC, DB, cache, files de travail, admin plateforme, décisions d'architecture)
- [`docs/integrations/report-button.md`](docs/integrations/report-button.md) — bouton « Signaler » Outlook/Gmail : principe, déploiement, limites

## Fonctionnalités du MVP

- **Auth & organisations** : signup (crée l'organisation + l'utilisateur OWNER), login JWT, changement de mot de passe, gestion des membres et de leur rôle
- **Employés** : CRUD, groupes, import CSV, export et suppression RGPD des données personnelles
- **Campagnes** : bibliothèque de scénarios, assistant de création (audience par employé/groupe, scénario, formation associée, planification), machine à états (DRAFT → SCHEDULED → QUEUED → RUNNING → COMPLETED / PAUSED / CANCELLED), lancement automatique des campagnes planifiées
- **Tracking** : lien de suivi et pixel par destinataire (token à usage individuel, haché en base — jamais stocké en clair), page pédagogique publique après un clic (`/s/:token`), signalement et mini quiz
- **Formation** : modules système et personnalisés, éditeur d'étapes et de quiz, suivi des assignations
- **Dashboard** : KPI calculés sur données réelles (taux de clic, de signalement, complétion formation), tendance, recommandations, cache Redis
- **Onboarding** : suivi de progression, configuration de l'organisation, vérification de domaine d'envoi par enregistrement DNS TXT
- **Sécurité** : isolation multi-tenant au niveau service, RBAC appliqué côté backend, rate limiting, logs d'audit, tokens hachés

## Limitations connues

- **Jest et NestJS 12 (ESM)** : les paquets `@nestjs/*` installés sont publiés en ESM pur, que le runtime CommonJS de Jest ne peut pas `require()`. Tout fichier de test qui importe une classe décorée Nest fait planter la suite entière. Plutôt que de contourner indéfiniment ce problème d'outillage, les règles métier critiques (isolation multi-tenant, RBAC, machine à états des campagnes, validité des tokens de tracking) sont vérifiées par `api/test/smoke.mjs`, un script qui exécute de vraies requêtes HTTP contre une instance de l'API en cours d'exécution. Les tests Jest restants (`api/src/**/*.spec.ts`) couvrent la logique pure (calcul des KPI, parsing CSV) qui n'importe aucune classe Nest.
- **Cache npm** : cet environnement a connu plusieurs interruptions d'installation, laissant des binaires natifs tronqués dans le cache npm local (`@next/swc`, `lightningcss`, `@types/node`…), provoquant des erreurs `Bus error` ou des échecs de compilation TypeScript. Si une installation se comporte anormalement, lancez `npm cache verify` avant de réinstaller.
- **Import CSV** : traitement synchrone (adapté à la taille cible de 1 à 50 employés), pas encore raccordé à une file BullMQ dédiée.
- Fonctionnalités volontairement hors périmètre du MVP (voir le cahier des charges) : génération de scénarios par IA, import Microsoft 365, facturation/abonnement, SSO/SCIM, vishing/smishing.
