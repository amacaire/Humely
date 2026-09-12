# PhishAware MVP

SaaS de sensibilisation au phishing, multi-tenant, avec dashboard, campagnes, onboarding et training.

## Stack
- Frontend: Next.js + TypeScript + Tailwind
- Backend: NestJS + TypeScript
- Database: PostgreSQL + Drizzle avec migration initiale
- Async: Redis + BullMQ (base scaffolding)

## Quick start

### 1) Install
```bash
cd /home/amacaire/phishing-awareness
npm install --prefix api --legacy-peer-deps
npm install --prefix web --legacy-peer-deps
```

### 2) Environment
```bash
cp api/.env.example api/.env
```

### 3) Services locaux
Lancer PostgreSQL et Redis avec Docker :
```bash
docker compose up -d postgres redis
```

Puis appliquer la migration PostgreSQL :
```bash
npm --prefix api run db:migrate
```

### 4) Run apps
```bash
npm --prefix api run start:dev
npm --prefix web run dev
```

Ou depuis un seul terminal :
```bash
npm run dev
```

Depuis une autre machine du même réseau, ouvrir :
```text
http://192.168.1.195:3000
```

Le port `3105` correspondait uniquement à un ancien test de l’API et ne sert pas à ouvrir l’interface.

L’API est disponible sur `http://192.168.1.195:3001/api/v1/health`.

## MVP included
- SaaS dashboard shell
- marketing landing page and login
- employee & campaign management screens
- NestJS API foundation with health route and dashboard endpoint
- KPI service with test coverage
- auth JWT, tenant scoping et RBAC pour les routes métier
- persistance PostgreSQL/Drizzle pour employés et campagnes

## Notes
The project is intentionally built as a strong MVP foundation with a production-minded structure and real API endpoints, while keeping the database and queue layer ready for the next implementation step.
