# Multi-tenance

Ce document décrit le modèle multi-tenant de Humely : comment un client (une organisation) est
isolé des autres à chaque couche — authentification, base de données, cache, files de travail,
administration plateforme — et comment cette isolation est vérifiée.

Stratégie retenue et validée par audit (voir `Décisions d'architecture` en fin de document) :
**base PostgreSQL partagée, schéma partagé, isolation par `organization_id` + vérifications
backend systématiques**, pas d'isolation au niveau base de données (pas de RLS), pas de
microservices. C'est un monolithe modulaire NestJS.

## Vue d'ensemble

```text
┌─────────────┐      Bearer JWT (org id résolu server-side, jamais envoyé par le client)
│  Frontend   │ ─────────────────────────────────────────────────────────────┐
│  (Next.js)  │                                                               │
└─────────────┘                                                               ▼
                                                               ┌───────────────────────────┐
                                                               │      JwtAuthGuard          │  vérifie signature + expiration,
                                                               │  (authentification)        │  peuple request.user depuis le JWT
                                                               └──────────────┬─────────────┘
                                                                              ▼
                                                               ┌───────────────────────────┐
                                                               │      PermissionsGuard      │  relit role/isActive/grants/revokes
                                                               │  (autorisation, RBAC)      │  FRAIS en base à CHAQUE requête
                                                               └──────────────┬─────────────┘
                                                                              ▼
                                                               ┌───────────────────────────┐
                                                               │  TenantService              │  requireTenantId(user) → organizationId
                                                               │  (contexte tenant)          │  (jamais un paramètre client)
                                                               └──────────────┬─────────────┘
                                                                              ▼
                                                               ┌───────────────────────────┐
                                                               │   Services applicatifs      │  chaque lookup : WHERE id=$1
                                                               │   (Campaigns, Employees, …)  │  AND organization_id=$2
                                                               └──────────────┬─────────────┘
                                                                              ▼
                                                               ┌───────────────────────────┐
                                                               │  PostgreSQL (Drizzle ORM)   │  organization_id sur chaque table
                                                               │  Redis (cache + BullMQ)     │  tenant-scoped
                                                               └───────────────────────────┘
```

Pas de microservices, pas de base de données séparée par tenant, pas de schéma Postgres séparé par
tenant. Un seul processus NestJS (`AppModule`), une seule base, isolation logique par colonne.

## 1. Modèle de tenant

Le tenant est l'**organisation** (`organizations` table). Un compte (`users`) peut appartenir à
**plusieurs** organisations, chacune par une ligne de `organization_members` (rôle, droits, périmètre
et statut `ACTIVE`/`REMOVED` propres à cette adhésion, voir §10). `users.organization_id` n'est plus
que l'organisation « d'origine » du compte. (Ce paragraphe disait « une seule organisation, pas de
table `memberships` » : périmé depuis les comptes revendeur, corrigé le 2026-11-04.)

**Quitter une organisation est une opération sur l'adhésion, jamais sur le compte** : `UsersService.remove`
passe `organization_members.status` à `REMOVED` (+ `removed_at`) ; `users.is_active` n'est plus touché par
un administrateur d'organisation. Une désactivation globale agissait sur toutes les organisations du
compte et contournait la protection du dernier propriétaire des autres.

Chaque ressource métier appartient à une organisation, directement (`organization_id` sur la table)
ou transitivement (via une FK vers une table qui elle-même porte `organization_id` — ex.
`campaign_recipients` n'a pas de colonne `organization_id` propre, mais hérite du scope via
`campaign_id → campaigns.organization_id`).

Deux catégories de tables :
- **Tenant-owned** : `organization_id NOT NULL` — `employees`, `campaigns`, `groups`,
  `campaign_events`, `awareness_programs`, `smtp_configs`, `email_domains`, `import_jobs`,
  `training_assignments`.
- **Globales / plateforme** : pas de `organization_id`, ou `organization_id NULL` autorisé —
  `tags` (vocabulaire partagé), et le catalogue "global vs. personnalisé" décrit en §2.

Il n'existe **aucune** table métier tenant-owned sans chemin (direct ou transitif) vers une
organisation — vérifié table par table sur les 22 tables du schéma pendant cet audit.

## 2. Contenu global vs. contenu tenant (`scenarios`, `page_templates`, `email_templates`, `training_modules`)

Ces quatre tables partagent le même modèle : `organization_id` **nullable**.
- `organization_id IS NULL` → contenu plateforme (catalogue Humely, visible en lecture par tous
  les tenants, jamais modifiable par un tenant).
- `organization_id = X` → contenu propre au tenant X, invisible aux autres.

C'est un choix délibéré (pas un oubli) : toutes les organisations ne réinventent pas leurs propres
scénarios de phishing depuis zéro — elles utilisent le catalogue Humely, et peuvent le
**dupliquer** (`POST /scenarios/:id/duplicate`) pour obtenir une copie `organization_id`-scopée
qu'elles peuvent alors modifier librement, sans jamais toucher à l'original partagé. Un `PATCH`
direct sur un scénario global (`organization_id IS NULL`) est refusé — seule l'API
`/admin/scenarios/*` (`PlatformAdminGuard`) peut le faire.

Les campagnes ne lisent jamais le contenu "live" d'un scénario : `campaigns.scenario_version_id`
fige un instantané immuable (`scenario_versions`) au moment de la création. Publier une nouvelle
version, éditer ou même archiver le scénario original n'altère donc jamais une campagne déjà
créée — ni son contenu d'envoi (`launch()`), ni sa page de révélation publique
(`TrackingService.resolve()`), ni son rapport (`CampaignAnalyticsService.getReport()`).

## 3. RBAC — deux axes orthogonaux, jamais confondus

**Axe 1 — Rôle + permissions granulaires (intra-tenant).** Trois rôles (`OWNER > ADMIN > ANALYST`)
fournissent un jeu de permissions par défaut (`ROLE_DEFAULT_PERMISSIONS`), personnalisable par
utilisateur via `permissionGrants`/`permissionRevokes` (`effectivePermissions = (défauts du rôle ∪
grants) \ revokes`, une révocation gagne toujours). Chaque route déclare la permission qu'elle
requiert : `@RequirePermissions('campaigns.create')`. `PermissionsGuard` relit `isActive` /
`permissionGrants` / `permissionRevokes` sur `users` (globaux au compte) et le **rôle** sur
`organization_members`, scopé à l'organisation courante du JWT (`organization_members.role` pour
`(user_id, organization_id)`) — **en base, à chaque requête**, jamais depuis le JWT signé (valable
7 jours). Une désactivation, un changement de rôle, une permission révoquée, ou le retrait d'une
membership prennent donc effet dès la requête suivante, avec le **même** token encore valide, sans
reconnexion. Le rôle vit sur la membership, pas sur `users.role`, précisément parce qu'un compte
multi-organisation (§10) peut légitimement détenir un rôle différent dans chaque organisation qu'il
gère — `users.role` reste sur la table mais n'est plus qu'un instantané du rôle à la création du
compte, jamais relu pour une décision d'autorisation.

Catalogue actuel (`api/src/auth/permissions.ts`) : `users`, `campaigns`, `templates`, `reports`,
`programs`, `analytics`, `smtp`, `organization`, `employees`, `groups`, `training`,
`administration`. `administration.*` et `programs.automate` sont volontairement exclus des
défauts ADMIN (accordables explicitement, jamais implicites) — un ADMIN ne peut ni reconfigurer
le système de permissions, ni activer un programme 100% automatique sans un octroi explicite.

**Axe 2 — Tenant (inter-tenant).** Indépendant du rôle. Un OWNER de l'organisation A n'a **aucun**
droit sur l'organisation B, quel que soit son rôle. Ce n'est pas une permission qu'on pourrait lui
retirer ou accorder : la ressource de B n'existe simplement pas dans son espace de requêtes
(`WHERE organization_id = A`). Les deux axes ne se substituent jamais l'un à l'autre : avoir
`employees.manage` ne donne accès qu'aux employés de **sa propre** organisation.

**Axe 3 — Administration plateforme**, voir §7, complètement séparé des deux premiers.

## 4. Contexte tenant (TenantContext)

`TenantService.requireTenantId(user: AuthenticatedUser): string` est le point d'entrée unique.
`AuthenticatedUser` (`{ sub, email, role, tenantId, isPlatformAdmin? }`) est peuplé par
`JwtAuthGuard` depuis le JWT vérifié — jamais depuis un paramètre de requête, un header custom, ou
une valeur du corps de la requête. Le frontend n'envoie **jamais** d'`organizationId` explicite
(vérifié par audit : aucune occurrence dans `web/src`, ni en query param, ni en body, ni en
header) — l'organisation est implicite via le bearer token, point.

Chaque contrôleur récupère l'id de tenant via `this.tenantService.requireTenantId(req.user)` puis
le passe explicitement à la couche service — il n'y a pas de context global implicite (pas
d'AsyncLocalStorage), ce qui rend le flux traçable dans chaque signature de méthode
(`create(organizationId, ...)`, `list(organizationId, ...)`, etc.) plutôt que magique.

**Le frontend peut connaître l'organisation courante pour l'UX** (nom affiché dans la sidebar via
`GET /organizations/me`, résolu côté backend depuis le JWT) mais ce n'est **jamais** une preuve
d'autorisation : chaque appel API est réévalué côté serveur, indépendamment de ce que le client
affiche ou a en cache.

## 5. Isolation en base de données

**Pattern de lookup** : chaque accès à une ressource tenant-owned est `WHERE id = $1 AND
organization_id = $2` — jamais "charger par id, puis vérifier l'ownership après coup". Un id
correct appartenant à une autre organisation retourne **404**, comme un id inexistant — jamais
403, pour ne pas confirmer l'existence de la ressource chez un autre tenant (choix cohérent avec
le reste du produit, vérifié pour campagnes, employés, rapports, scénarios, templates,
utilisateurs, programmes).

**Contraintes uniques** — auditées une à une sur les 22 tables :
- Correctement scopées par organisation : `groups(organization_id, name)`,
  `employees(organization_id, email)`, `scenario_versions(scenario_id, version_number)`,
  `awareness_program_runs(program_id, scheduled_at)`, `smtp_configs(organization_id)` (relation
  1:1), et désormais `email_domains(organization_id)` (voir Phase 6 ci-dessous).
- Correctement globales (pas de bug) : `organizations.slug`, `users.email` (l'authentification est
  globale, pas par tenant), `tags.name` (vocabulaire partagé), `campaign_recipients.tracking_token_hash`
  (secret aléatoire résolu sans contexte tenant — doit être unique globalement par construction).

**Cohérence inter-ressources** (ex. `campaign.organization_id == employee.organization_id` avant
d'assigner un destinataire) : vérifiée dans la couche service, pas au niveau base — `CampaignsService.create()`
résout les destinataires via `EmployeesService.listActiveByIds(organizationId, …)`, qui filtre par
organisation ; un id d'employé d'une autre organisation est donc silencieusement exclu de la
résolution (jamais assigné). Même logique pour `groupId` (vérifié via `GroupsService.assertOwnership`,
appelé par `EmployeesController`, `AwarenessProgramsService`) et pour `scenarioId` /
`emailTemplateId` / `landingPageTemplateId` (vérifié via un contrôle d'ownership inline + `assertTemplateAccessible`
dans `CampaignsService.create()`). Ce choix — validation applicative plutôt que contrainte SQL — est
délibéré : `employee_groups` et `awareness_programs.group_id` n'ont pas de moyen simple d'exprimer
« ces deux FK doivent pointer vers la même organisation » comme une contrainte SQL native sans
trigger, et un trigger ajouterait de la complexité pour un invariant déjà garanti à chaque point
d'entrée applicatif identifié pendant l'audit.

## 6. Isolation du cache (Redis)

Deux — et seulement deux — patterns de clé existent dans tout le code :

| Clé | Scope | Statut |
|---|---|---|
| `dashboard:{organizationId}:{period}` | Par organisation, TTL 60s, invalidée à chaque événement qui change les métriques (clic, ouverture, soumission, complétion de campagne) | ✅ correct |
| `scenarios:catalog:published` | Globale, délibérément — c'est le catalogue plateforme public, identique pour tous les tenants | ✅ correct, pas un bug |

Le catalogue d'un tenant (ses propres scénarios personnalisés) n'entre **jamais** dans la clé
globale : `ScenariosService.list()` fusionne le résultat caché (global) avec une requête toujours
fraîche, filtrée par organisation, jamais mise en cache. Invalider le cache de l'organisation A
n'affecte jamais l'organisation B — testé (`Multi-tenant security matrix`, `api/test/smoke.mjs`).

## 7. Isolation des files de travail (BullMQ)

Deux systèmes de jobs asynchrones, tous deux auditrés :

**Livraison de campagne** (`CampaignQueueService`, file `campaign-delivery`) : chaque job
(`CampaignDeliveryJob`) porte `organizationId` explicitement. Le worker l'utilise pour écrire
`campaign_events` et pour résoudre l'identité SMTP d'envoi (`SmtpConfigService.resolveForSending(organizationId)`,
elle-même filtrée par organisation) — un job altéré ne peut jamais faire envoyer un email par la
configuration SMTP d'un autre tenant, puisque cette configuration est re-résolue côté serveur à
partir de `job.organizationId`, jamais transportée pré-résolue dans le job. Les trois producteurs
de jobs (lancement manuel, cron de campagnes planifiées, exécution de programme automatisé)
dérivent tous `organizationId` d'une source déjà authentifiée/déjà scopée (JWT ou ligne DB) — il
n'existe aucun chemin permettant à un tenant d'injecter un job adressé à un autre tenant.

**Scheduler de programmes de sensibilisation** (`ProgramSchedulerService` + `ProgramExecutionService`,
`@Cron` chaque minute) : chaque exécution (`awareness_program_runs`) porte `organization_id`,
dénormalisé depuis le programme parent. L'idempotence de la réclamation (« un seul run par
créneau ») repose sur une contrainte unique réelle en base, `(program_id, scheduled_at)` — comme
`program_id` détermine une organisation unique, cette contrainte est intrinsèquement tenant-safe :
deux organisations ne peuvent jamais entrer en collision sur cette clé.

**Cron de campagnes planifiées** (`CampaignSchedulerService`) : corrigé pendant cet audit (voir
Phase 6) pour utiliser la même technique de réclamation atomique — un `UPDATE ... WHERE status =
'SCHEDULED' ... RETURNING` au lieu d'un `SELECT` suivi d'un `UPDATE` séparé, ce qui fermait une
fenêtre de double-envoi sous excution concurrente (même tenant, pas de fuite inter-tenant, mais un
vrai risque de doublon d'envoi).

## 8. Stockage de fichiers

**Non applicable.** Ce produit ne dispose d'aucun système d'upload de fichiers ni de stockage
objet (pas de S3, pas de stockage local de fichiers utilisateurs) — confirmé par audit. Si cette
fonctionnalité est ajoutée un jour (ex. logos d'organisation, pièces jointes de templates), le
même principe de scoping devra s'appliquer : chemin `organizations/{organizationId}/...`, jamais
un chemin plat, et une vérification d'autorisation côté backend avant toute génération d'URL
signée.

## 9. Administration plateforme (Platform Admin)

Axe complètement séparé du RBAC intra-tenant : `users.is_platform_admin` (booléen), vérifié par
`PlatformAdminGuard` (`request.user?.isPlatformAdmin`), utilisé seul (jamais combiné à
`PermissionsGuard`) sur les contrôleurs `Admin*Controller` (`/admin/scenarios`,
`/admin/page-templates`, `/admin/email-templates`). Un OWNER d'une organisation cliente, même avec
toutes les permissions de son organisation, reçoit `403` sur ces routes — vérifié
(`api/test/smoke.mjs`, section "Multi-tenant security matrix").

`isPlatformAdmin` n'est **jamais** utilisé comme bypass silencieux dans les services applicatifs
tenant-scopés — il ne sert que pour la surface `/admin/*`, dédiée au contenu plateforme global
(scénarios, templates). Il n'existe aujourd'hui aucune fonctionnalité d'impersonation / accès
support permettant à un membre de l'équipe Humely d'agir "en tant que" un utilisateur d'un tenant —
si une telle fonctionnalité est ajoutée plus tard, elle devra être explicite, autorisée, journalisée,
temporaire, et visible dans l'UI pour l'organisation concernée (jamais un bypass implicite d'un
`isPlatformAdmin === true` dans une vérification d'ownership).

## 10. Modèle utilisateur ↔ organisation : memberships multi-organisation (revu depuis l'audit initial)

**Historique** : l'audit multi-tenant initial avait délibérément gardé le modèle
`users.organization_id NOT NULL` (un compte = une organisation), documenté explicitement ici comme
« aucun besoin produit identifié » — avec la réserve explicite que ce choix serait « à réévaluer si
un besoin produit concret apparaît (ex. agences gérant plusieurs organisations clientes) ».

**Ce besoin est apparu** : une offre commerciale « multi-tenant » permet à un client (typiquement
une agence/MSSP) de créer et gérer plusieurs organisations clientes depuis un seul compte. Le
modèle a donc évolué, de façon strictement additive comme anticipé :

- Nouvelle table `organization_members(id, organization_id, user_id, role, status, created_at,
  UNIQUE(organization_id, user_id))`. Chaque compte a une ligne ACTIVE par organisation à laquelle
  il appartient — un compte single-org (l'immense majorité) en a exactement une, backfillée pour
  tous les comptes existants sans aucune perte/changement de comportement. C'est désormais cette
  table, pas `users.role`, qui fait autorité sur le rôle d'un utilisateur (§3) — un compte
  multi-organisation peut légitimement détenir un rôle différent dans chaque organisation.
- `users.organization_id` est conservé (organisation « historique »/par défaut, utilisée par
  défaut à la connexion) ; `users.can_create_organizations` (nouveau, `false` par défaut) porte
  l'entitlement commercial — jamais accordable par le client lui-même, uniquement par un platform
  admin (`AdminUsersController`, `PATCH /admin/users/:id/multi-tenant-access`).
- `POST /organizations` crée une organisation supplémentaire pour un compte déjà existant (distinct
  de `POST /auth/signup`, qui crée un compte + sa première organisation) ; gated sur
  `canCreateOrganizations`, revérifié frais en base à chaque appel — jamais depuis le JWT.
- `POST /auth/switch-organization` ré-émet une session (nouveau JWT) scopée à une autre
  organisation dont le compte est membre ACTIVE — l'`organizationId` demandé n'est jamais une
  preuve d'autorisation en soi, c'est une requête revérifiée contre une vraie ligne de membership
  avant d'être honorée (même principe que §4 : 404, jamais 403, en cas d'absence de membership).
  `GET /organizations/mine` liste les organisations accessibles pour alimenter le sélecteur.

**Ce qui reste volontairement simplifié** : `permissionGrants`/`permissionRevokes` restent globaux
au compte (`users`), pas par organisation — un compte multi-organisation est presque toujours
OWNER (donc toutes les permissions) dans chaque organisation qu'il gère, donc la nuance par
organisation n'a pas été un besoin réel jusqu'ici. Déplacer ces deux colonnes vers
`organization_members` resterait une migration additive si ce besoin apparaît. De même, retirer un
membre d'**une seule** organisation (sans désactiver tout son compte) n'est pas construit —
`organization_members.status` existe pour ça mais rien n'écrit encore `REMOVED` ; `UsersController`
`DELETE /:id` reste volontairement un kill-switch global (`users.isActive`), comportement
inchangé — documenté comme limite connue plutôt que construit sans besoin exprimé.

**Mise à jour 2026-11-05 (revendeur).** Le retrait par adhésion existe (`REMOVED`, voir `TECHNICAL_DECISIONS.md`). S'y ajoutent : le verrou d'onglet (`X-Expected-Tenant` → 409 `TENANT_MISMATCH` si le jeton pointe ailleurs : l'en-tête ne peut que refuser, il n'établit jamais l'organisation), le portefeuille serveur `GET /portfolio` (permissions relues par organisation, étrangère = 404), le statut d'organisation ACTIVE / SUSPENDED / ARCHIVED (403 `ORGANIZATION_SUSPENDED` sur les modules) et la création depuis un modèle (liste blanche, aucun secret copié).

**Mise à jour 2026-11-05 (revendeur, priorité 2).** Une action qui touche N organisations (invitations, retraits, état, réglages, export, poussée de contenu) est N actions ordinaires : pour chaque organisation, l'adhésion et les droits effectifs de l'appelant sont relus, les mêmes services unitaires décident, et chacune a son verdict et son entrée d'audit (identifiant de lot). Une organisation absente des adhésions de l'appelant est « introuvable » (jamais « interdit », jamais nommée, jamais auditée). Le contenu poussé est **copié**, jamais partagé : propre identifiant, propre propriétaire, aucun lien vers une autre organisation.

**Mise à jour 2026-11-05 (revendeur, priorités 3 et 4).** Trois nouveaux liens entre organisations ou comptes, tous **sans droit nouveau sur les données d'un client** : (1) la *marque* — un client peut porter l'identité d'un cabinet, qu'il peut toujours retirer ; (2) la *distribution* — un distributeur voit des compteurs agrégés d'un revendeur après acceptation, jamais un client ; (3) l'*espace client partagé* — un lien public en lecture seule, agrégats seulement, journalisé chez le client. Une clé d'API agit comme son compte : ses droits dans chaque organisation sont relus à chaque appel.

## 11. Row-Level Security (RLS) PostgreSQL : évaluée, non retenue à ce stade

**Option A (retenue) : isolation applicative pure** — `organization_id` + vérifications
systématiques dans la couche service (`WHERE id = $1 AND organization_id = $2`), sans RLS.
**Option B (écartée) : applicative + RLS** — policies Postgres additionnelles, défense en
profondeur au niveau moteur de base de données.

**Pourquoi Option A suffit à ce stade** :
- L'audit de ce document (schéma table par table, code de chaque service tenant-owned) n'a trouvé
  **aucun accès à une ressource métier qui contourne le filtre `organization_id`** — le pattern est
  appliqué de façon uniforme et vérifié par des tests HTTP réels bout-en-bout (`api/test/smoke.mjs`),
  pas seulement par relecture de code.
- Une seule connexion applicative (le pool Drizzle/`postgres`) sert tous les tenants — RLS
  nécessiterait soit `SET app.current_organization_id` à chaque requête (risque d'oubli identique
  à celui que RLS est censé prévenir, avec en plus la complexité de le maintenir juste), soit un
  rôle Postgres par tenant (ingérable à l'échelle visée).
- Le produit est un monolithe modulaire à faible nombre de développeurs, sans clients
  "enterprise" à isolation renforcée contractuelle aujourd'hui.

**Contrôles compensatoires déjà en place**, qui rendent la marge de sécurité additionnelle de RLS
faible par rapport à son coût de maintenance actuel : pattern de repository uniforme
(`findXxxForOrganization`), suite de tests IDOR exécutée à chaque changement, 404 systématique (pas
de fuite d'existence), audit log des actions sensibles.

**À réévaluer si** : un client contractuellement exigeant une isolation au niveau moteur de base
apparaît, ou si l'équipe grandit au point où la discipline "chaque nouveau endpoint doit filtrer
par organization_id" devient difficile à garantir par revue de code seule. Dans ce cas, RLS
s'ajouterait en profondeur, sans remplacer les vérifications applicatives existantes.

## 12. Tests de sécurité multi-tenant

`api/test/smoke.mjs` est le mécanisme unique de test d'intégration/sécurité de ce projet (voir son
en-tête pour la raison : les paquets `@nestjs/*` en ESM pur cassent le runtime Jest dès qu'une
classe décorée est importée — donc pas de specs Jest pour cette surface, des requêtes HTTP réelles
contre un serveur qui tourne). La section `testMultiTenantSecurityMatrix` couvre :

1. Lecture d'une ressource d'un autre tenant par ID → 404.
2. Lecture d'un employé d'un autre tenant → 404 (`testTenantIsolation`).
3. Lecture d'un rapport d'un autre tenant → 404 (`testTrackingFunnelAndAnalytics`).
4. Modification (annulation) d'une campagne d'un autre tenant → 404.
5. Suppression d'un employé d'un autre tenant → 404 (`testTenantIsolation`).
6. Création d'une campagne ciblant un employé d'un autre tenant → 400 `NO_RECIPIENTS`, jamais
   d'assignation croisée silencieuse.
7. Lancement d'une campagne d'un autre tenant → 404 (même vérification que celle qui protège le
   worker de livraison contre la construction d'un job cross-tenant).
8. Cache : le dashboard de l'organisation B ne contient jamais les campagnes de l'organisation A.
9. Template plateforme : un tenant peut le lire, jamais le modifier (`testTemplateCatalog`).
10. Un OWNER de tenant ne peut jamais atteindre une route `/admin/*`.

Plus, spécifiquement ajouté pendant cet audit comme test de non-régression pour le correctif
RolesGuard → PermissionsGuard (§3) : un utilisateur désactivé conserve un JWT valide mais reçoit
**403 immédiatement**, avec le même token, sur `/groups`, `/training`, `/employees` — sans
reconnexion, preuve que la désactivation prend effet à la requête suivante et pas seulement au
prochain login.

Et pour le modèle multi-organisation (§10, `testMultiOrganizationReseller`) : un compte sans
l'entitlement reçoit 403 sur `POST /organizations` ; un compte flaggé en crée une et en devient
OWNER ; `GET /organizations/mine` la liste ; basculer vers une organisation sans membership réelle
→ 404 dans les deux sens (le reseller vers l'org d'un tiers, et un tiers vers celle du reseller) ;
après bascule, le token confère bien le rôle détenu **dans cette organisation précise** et le
reseller apparaît correctement dans la liste des membres de l'organisation qu'il vient de créer ;
l'entitlement accordé/révoqué par un platform admin prend effet **immédiatement, même token** (même
principe de fraîcheur que le reste du RBAC) ; un compte single-org classique n'est en rien affecté.

## Décisions d'architecture (résumé)

| Question | Décision | Justification résumée |
|---|---|---|
| RLS PostgreSQL ? | Non, à ce stade | Isolation applicative déjà vérifiée exhaustivement ; RLS ajouterait une complexité de connexion (rôle par tenant ou `SET` par requête) disproportionnée au risque résiduel actuel |
| Memberships multi-organisation ? | **Oui, désormais** | Besoin produit réel apparu (offre reseller/multi-tenant) ; implémenté de façon additive (§10), exactement comme anticipé lors de la décision initiale |
| Permissions par organisation (pas seulement par compte) ? | Non, à ce stade | Un compte multi-organisation est quasi toujours OWNER partout qu'il gère ; simplification documentée en §10, migration additive si un vrai besoin apparaît |
| Retrait d'un membre d'une seule organisation (sans désactiver tout son compte) ? | Non construit | `organization_members.status` prévu pour ça mais aucune action n'écrit encore `REMOVED` ; `DELETE /users/:id` reste un kill-switch global inchangé — limite connue, pas un oubli |
| Microservices ? | Non | Monolithe modulaire, taille d'équipe et de produit ne justifient pas la complexité opérationnelle |
| Stockage objet / fichiers ? | N/A | Fonctionnalité inexistante dans le produit actuel |
| Impersonation / accès support ? | N/A | Fonctionnalité inexistante ; si ajoutée, devra être explicite/auditée/temporaire/visible |
| Contrainte DB composite pour `employee_groups`/`awareness_programs.group_id` ? | Non | Invariant déjà garanti à chaque point d'entrée applicatif identifié ; un trigger ajouterait de la complexité pour une garantie déjà effective |


## Addendum — Human Risk Management

- **Cache (§6)** : clés `risk:organization:{org}:overview:{période}:{groupe|all}`, `risk:employee:{org}:{id}`, `risk:group:{org}:{id}` (TTL 300 s). Invalidation par préfixe tenant (`CacheService.delByPrefix`, `SCAN`), jamais de clé sans organisation.
- **Files (§7)** : file BullMQ `risk-calculation` ; le job ne porte que `organizationId` + déclencheur ; le worker relit tout depuis la base, chaque requête est filtrée par organisation. `jobId` = `risk-{org}-pending` (rafales regroupées) ou `risk-{org}-daily-{date}`.
- Les endpoints `/risk/*` n'acceptent jamais d'`organizationId` : il vient de la session. Un identifiant d'une autre organisation renvoie 404.

## Bibliothèque du cabinet (refonte 2026-12-01)

Cinq pages partagent un cadre (`PortfolioShell`, `PortfolioNav`, `ScopeBar`, `components/portfolio/kit.tsx`) et un périmètre porté par l'adresse (`?tag=` / `?clients=`) : un filtre d'affichage qui n'ouvre aucun client, ne modifie rien et n'accorde rien (l'API l'intersecte avec les clients dont la personne est membre). Les chiffres commerciaux ne sont communiqués qu'aux propriétaires/administrateurs du client ; le risque exige `risk.view` chez le client, les exports `reports.export`. Vérifié avec un analyste limité à 5 clients : aucun nom ni lien étranger dans les listes, les rapports, l'équipe, la bibliothèque, ni dans le CSV.

## Navigation du Cabinet (2026-12-01)

La visibilité d'un onglet dans `lib/portfolio-nav.ts` (`reseller: true`) est une aide d'affichage, jamais une autorisation : les routes et l'API refusent ou expliquent comme avant, et l'`organization_id` vient toujours du JWT. Le périmètre (`?tag=` / `?clients=`) ne suit que les pages qui regardent des clients (`scoped: true`).
