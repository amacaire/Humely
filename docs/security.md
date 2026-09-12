# Sécurité

## Principe fondateur

Ce produit sert exclusivement des simulations de phishing **autorisées et pédagogiques**. Aucune fonctionnalité ne doit permettre de collecter de vrais identifiants, de contourner une authentification, ou de masquer une infrastructure malveillante. En particulier :

- Les tokens de tracking ne sont **jamais stockés en clair** — seul leur hash SHA-256 est persisté (`campaign_recipients.tracking_token_hash`). Un token brut est généré à la volée au moment de l'envoi d'un email et n'existe plus nulle part côté serveur une fois l'email envoyé.
- La page publique après un clic (`/s/:token`) est strictement pédagogique : elle explique la simulation et les signaux à repérer, ne demande jamais de mot de passe, et n'expose aucun identifiant interne (organisation, employé, campagne) dans l'URL ou la réponse JSON.
- Le token de vérification de domaine email est haché de la même façon (`email_domains.verification_token_hash`), comparé au résultat d'une vraie résolution DNS TXT.

## Isolation multi-tenant

- Toute table métier porte `organization_id`.
- Le frontend ne peut jamais imposer un `organizationId` : il est résolu côté backend depuis le JWT (`TenantService.requireTenantId`), lui-même signé au login/signup avec l'organisation réelle de l'utilisateur.
- Chaque requête de lecture/écriture filtre explicitement par `organization_id`, donc un ID d'une autre organisation renvoie `404 NOT_FOUND` — jamais les données, jamais un `403` qui confirmerait l'existence de la ressource.
- Vérifié par des requêtes HTTP réelles dans `api/test/smoke.mjs` (section "Tenant isolation").

## RBAC

Rôles `OWNER > ADMIN > ANALYST`, appliqués via `@Roles(...)` + `RolesGuard` **côté backend uniquement**. Le frontend masque des boutons pour l'ergonomie, mais ce n'est jamais la protection réelle — un ANALYST qui appelle directement `POST /api/v1/campaigns` reçoit `403 FORBIDDEN`, vérifié par `api/test/smoke.mjs`.

## Validation et surface d'attaque

- `class-validator`/`class-transformer` avec `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` global : tout champ non déclaré dans un DTO est rejeté, pas simplement ignoré.
- `helmet()` sur toutes les réponses.
- Rate limiting global (`@nestjs/throttler`, 120 req/min/IP par défaut) avec des limites plus strictes sur les routes sensibles : login (10/min), signup (5/min), import CSV (5/min), tracking public (30/min).
- Filtre d'exception global (`HttpExceptionFilter`) : jamais de stack trace, de détail SQL ou de secret dans une réponse d'erreur en production — uniquement `{ statusCode, code, message, requestId }`.

## Audit

Actions journalisées dans `audit_logs` (organisation, acteur, action, ressource, métadonnées) : création d'organisation, CRUD employés (création/modification/suppression/import/export/effacement RGPD), CRUD groupes, cycle de vie complet des campagnes (création/lancement — y compris automatique/pause/annulation), création/modification de formation, changement de rôle d'un membre, modification des paramètres d'organisation, changement de mot de passe, complétion de l'onboarding.

## RGPD / vie privée

- Minimisation des données employé : email, prénom, nom, groupe. Rien d'autre n'est collecté.
- `GET /employees/:id/export` : export complet et lisible de toutes les données détenues sur un employé (portabilité).
- `POST /employees/:id/erase` : anonymise les identifiants personnels (email/nom remplacés, ligne conservée pour ne pas fausser les métriques agrégées historiques de l'organisation) — droit à l'effacement sans casser l'intégrité référentielle des campagnes passées.
- Le dashboard privilégie systématiquement la progression collective ; aucun classement individuel humiliant des employés n'est exposé.

## Limites connues de ce MVP

- **CORS** : `origin: true` (reflète l'origine de la requête) en développement. À restreindre à une liste blanche explicite avant toute mise en production.
- **Pas de CSRF dédié** : l'authentification est un bearer JWT en `Authorization` header (pas de cookie de session), ce qui élimine la classe d'attaque CSRF classique liée aux cookies — mais aucune protection supplémentaire n'est en place au-delà de ça.
- **Pas de rotation/refresh token** : le JWT est valide 7 jours sans mécanisme de révocation ; un changement de mot de passe ne invalide pas les JWT déjà émis.
- **Rate limiting en mémoire** : `@nestjs/throttler` sans store Redis partagé — dans un déploiement multi-instance, chaque instance a son propre compteur.
- **Import CSV synchrone** : adapté à la taille cible (1–50 employés), mais pas isolé dans un worker dédié — un très gros fichier bloquerait la requête HTTP le temps du traitement (plafonné à 2000 lignes).
