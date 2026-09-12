# Architecture

## Layers
- Frontend: Next.js SaaS shell using route groups for marketing, auth, onboarding, and application views
- API: NestJS modular monolith exposing REST routes under `/api/v1`
- Persistence: PostgreSQL + Drizzle planned for the next stage, with schema foundations designed for multi-tenancy
- Queue: Redis + BullMQ prepared for async campaign and import jobs
- Security: tenant-aware validation, RBAC, audit foundations and secure configuration patterns

## Multi-tenancy
The business logic is designed to enforce `organization_id` scoping at the service/repository layer, even though the initial MVP ships with in-memory demo data.

## Observability
The API includes health endpoints and structured service outputs ready for logs, metrics, and future job instrumentation.
