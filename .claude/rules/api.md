---
paths:
  - "api/**"
---

# Règles API

- **Jest :** il ne peut importer ni `@nestjs/core` ni `sanitize-html`. Mettre la logique testable dans un module pur avec son `.spec.ts` ; le reste se vérifie avec `api/test/smoke.mjs`.
- **Migrations :** `drizzle-kit migrate` exécute celles en attente dans une seule transaction. Une migration ne peut donc pas utiliser une valeur d'enum ajoutée dans la même exécution. Pour une correction de données, écrire une CLI idempotente avec un mode à blanc (modèle : `src/campaigns/reclassify-post-reveal-reports-cli.ts`), lancée par `npx ts-node -r dotenv/config -r tsconfig-paths/register src/...`.
- **SQL brut :** passer une date dans une expression `sql` avec `.toISOString()` (postgres-js refuse l'objet `Date`).
- **Limite de débit :** ne jamais ajouter `@UseGuards(ThrottlerGuard)` : le garde est global et chaque requête compterait double.
- **Providers :** tout s'enregistre dans `app.module.ts`, il n'y a pas de modules Nest imbriqués.
- **Services :** ils ne vérifient pas les permissions, seul le guard HTTP le fait. Un appel hors HTTP doit utiliser `loadEffectivePermissions` et `ModulesService.assertEnabled`.
- **Smoke :**
  - L'API doit tourner, et `api/.env` doit contenir `TRACKING_MIN_HUMAN_CLICK_SECONDS=0`.
  - Lancer une copie sans `testBreachMonitoring`, jamais le fichier complet tel quel.
  - Le code de sortie compte : ne pas le masquer par un `| tail`.
  - Échec connu : `organisation recommendations are explainable` (voir `docs/project/CURRENT_STATE.md`).
- **Nettoyage d'une organisation de test :**
  1. `POST /organizations/me/deletion-request` avec `{confirmName, password}`, en tant que propriétaire ;
  2. `POST /auth/admin/login` avec clara@humely.io ;
  3. `POST /admin/organizations/deletion-requests/:orgId/execute`.
- **Tests de campagne :** le lancement renvoie `_devTrackingUrls`. L'agent utilisateur de `fetch` sous Node (`node`) n'est pas traité comme un robot.
