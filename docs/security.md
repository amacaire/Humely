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

Rôles `OWNER > ADMIN > ANALYST`, mais le contrôle réel porte sur un catalogue de permissions granulaires (`api/src/auth/permissions.ts`), appliqué via `@RequirePermissions(...)` + `PermissionsGuard` **côté backend uniquement**, qui relit le rôle/statut/permissions en base à chaque requête (jamais depuis le JWT signé, qui peut vivre 7 jours) — une désactivation ou une révocation de permission prend donc effet immédiatement, avec le même token. Le frontend masque des boutons pour l'ergonomie, mais ce n'est jamais la protection réelle — un ANALYST qui appelle directement `POST /api/v1/campaigns` reçoit `403 FORBIDDEN`, vérifié par `api/test/smoke.mjs`. Détail complet : [docs/architecture/multi-tenancy.md](architecture/multi-tenancy.md).

### Refus par défaut, déclaré route par route (2026-11-14)

- **Le serveur refuse tout ce qui n'est pas déclaré.** Une route placée sous `PermissionsGuard` doit porter `@RequirePermissions(clé)`, ou une exemption explicite et justifiée : `@AnyMember('raison')` (lecture utile à tout membre : nom de l'organisation, ce que l'offre inclut) ou `@AuthorizedInHandler('raison')` (le contrôle dépend de la cible, par exemple « modifier son propre modèle ou n'importe lequel » ; le gestionnaire appelle alors `loadEffectivePermissions`). Sans l'un des trois, la requête reçoit 403 et l'erreur est journalisée. Seul le personnel Humely passe outre.
- **Un test statique le garantit** : `api/src/auth/route-authorization.spec.ts` lit tous les contrôleurs et échoue si une route authentifiée n'a aucune autorité déclarée, si une route publique n'est pas dans la liste `PUBLIC` (avec sa raison), si une clé n'existe pas dans le catalogue, ou si un `@RequirePermissions` est posé sur une route que le garde n'exécute pas. Les contrôleurs bornés par l'appelant et non par un droit (portefeuille cabinet, profil personnel…) sont listés `ACTOR_SCOPED`, avec leur raison.
- **Vérification sur le serveur réel** : `api/test/rbac-smoke.mjs` sonde chaque route protégée avec un rôle « Formation Only » (`training.view` seul) et exige un 403 pour toutes les autres, puis vérifie qu'un changement de droit, de rôle ou un retrait prend effet à la requête suivante avec le même jeton, que changer d'organisation donne les droits de cette organisation, et que deux organisations ne se voient pas.
- **Côté web, une seule règle** : `web/src/lib/route-access.ts` dérive des menus (`nav-groups.ts`, `settings-nav.ts`) ce que chaque adresse exige. Elle sert le menu, la recherche globale, les accès rapides (`useCanOpen`) et le garde de page du layout, qui affiche « Accès réservé » au lieu de charger une page interdite. `route-access.test.ts` liste toutes les pages de l'application et échoue si l'une n'a pas de règle. Les entrées interdites sont **masquées**, pas grisées ; seuls les modules absents de l'offre restent visibles avec un cadenas, car c'est un message commercial et non un droit.
- **Fraîcheur** : le web relit `/auth/me` à l'ouverture, quand l'onglet redevient visible, toutes les deux minutes et après toute réponse 403 (au plus une fois par 10 s). Le serveur, lui, relit tout à chaque requête : un droit retiré cesse de fonctionner immédiatement, le menu suit dans les secondes qui suivent.

## MFA (authentification à deux facteurs)

TOTP (RFC 6238, compatible Google/Microsoft Authenticator) + codes de secours, opt-in par
utilisateur (`api/src/auth/mfa.ts`, `AuthController` `/auth/mfa/*`) — voir aussi le bouton
« Signaler » qui a motivé cette passe de durcissement de l'auth
([docs/integrations/report-button.md](integrations/report-button.md)).

- Le secret TOTP est chiffré (AES-256-GCM) via le même helper que les mots de passe SMTP
  (`common/crypto.ts`, clé dérivée de `SMTP_ENCRYPTION_KEY`/`AUTH_SECRET` avec un sel distinct par
  usage) — jamais en clair en base, et jamais haché comme un mot de passe puisqu'il doit être relu
  pour calculer le code attendu. Les codes de secours, eux, sont hachés (bcrypt), à usage unique.
- Connexion en deux temps : `POST /auth/login` renvoie `{ mfaRequired, mfaToken }` (compte avec MFA
  activée) ou `{ mfaSetupRequired, mfaToken }` (organisation l'exigeant, compte pas encore
  configuré) au lieu d'une session directe. `mfaToken` est un JWT à part, signé 5 minutes,
  structurellement distinct d'un vrai token de session (`mfaPending: true`) — `JwtAuthGuard` le
  rejette explicitement sur **toute** route protégée normale ; seuls `/auth/mfa/verify` et
  `/auth/mfa/setup`/`enable` (via `MfaSetupGuard`, dédié à ces deux routes) l'acceptent.
- Un OWNER peut rendre la MFA obligatoire pour toute l'organisation (`organizations.require_mfa`,
  `PATCH /organizations/me`) — un membre sans MFA personnelle est alors redirigé vers l'enrôlement
  à sa prochaine connexion, avant d'obtenir une session.
- Désactiver la MFA ou régénérer les codes de secours exige de reprouver le mot de passe **et** un
  code valide — pas seulement une session active, pour limiter ce qu'une session détournée peut
  faire.

## Validation et surface d'attaque

- `class-validator`/`class-transformer` avec `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` global : tout champ non déclaré dans un DTO est rejeté, pas simplement ignoré.
- `helmet()` sur toutes les réponses.
- Rate limiting global (`@nestjs/throttler`, 120 req/min/IP par défaut) avec des limites plus strictes sur les routes sensibles : login (10/min), signup (5/min), import CSV (5/min), tracking public (30/min).
- Filtre d'exception global (`HttpExceptionFilter`) : jamais de stack trace, de détail SQL ou de secret dans une réponse d'erreur en production — uniquement `{ statusCode, code, message, requestId }`.

- **Articles (centre d'aide et bibliothèque employés)** : leur HTML est rendu tel quel. Il passe donc par un sanitiseur dédié (`api/src/knowledge-base/article-html.ts`), plus strict que celui des modèles de phishing : ni formulaire, ni champ, ni image distante, ni lien `javascript:`/`data:`. Ce sanitiseur s'applique à l'écriture et à la lecture. Voir `docs/features/help-center.md`.

## Audit

Actions journalisées dans `audit_logs` (organisation, acteur, action, ressource, métadonnées) : création d'organisation, CRUD employés (création/modification/suppression/import/export/effacement RGPD), CRUD groupes, cycle de vie complet des campagnes (création/lancement — y compris automatique/pause/annulation), création/modification de formation, changement de rôle d'un membre, modification des paramètres d'organisation, changement de mot de passe, complétion de l'onboarding.

## RGPD / vie privée

- Minimisation des données employé : email, prénom, nom, groupe. Rien d'autre n'est collecté.
- `GET /employees/:id/export` : export complet et lisible de toutes les données détenues sur un employé (portabilité).
- `POST /employees/:id/erase` : anonymise les identifiants personnels (email/nom remplacés, ligne conservée pour ne pas fausser les métriques agrégées historiques de l'organisation) — droit à l'effacement sans casser l'intégrité référentielle des campagnes passées.
- Le module Risque mesure collectivement ET individuellement : les évaluations par personne (`/risk/employees`, fiche) sont réservées aux utilisateurs titulaires de `risk.individual.view`, chaque consultation nominative (liste, fiche, export) est journalisée, le vocabulaire est celui de l'accompagnement (aucun palmarès, aucune stigmatisation). Les chiffres collectifs (organisation comprise) sont masqués sous le seuil de personnes mesurées et protégés contre la déduction par différence (`api/src/risk/privacy-guard.ts`).

## Limites connues de ce MVP

- **CORS** : `origin: true` (reflète l'origine de la requête) en développement. À restreindre à une liste blanche explicite avant toute mise en production.
- **Pas de CSRF dédié** : l'authentification est un bearer JWT en `Authorization` header (pas de cookie de session), ce qui élimine la classe d'attaque CSRF classique liée aux cookies — mais aucune protection supplémentaire n'est en place au-delà de ça.
- **Pas de rotation/refresh token** : le JWT est valide 7 jours sans mécanisme de révocation ; un changement de mot de passe — ou l'activation/désactivation de la MFA — n'invalide pas les JWT déjà émis.
- **Rate limiting en mémoire** : `@nestjs/throttler` sans store Redis partagé — dans un déploiement multi-instance, chaque instance a son propre compteur.
- **Import CSV synchrone** : adapté à la taille cible (1–50 employés), mais pas isolé dans un worker dédié — un très gros fichier bloquerait la requête HTTP le temps du traitement (plafonné à 2000 lignes).

## Mot de passe oublié et fin des sessions

- `POST /auth/forgot-password { email }` répond toujours la même chose, que le compte existe ou non (et avant de préparer le lien :
  le temps de réponse ne le trahit pas non plus). Limité à 5 demandes par minute.
- Le lien (`/reset-password?token=…`) fonctionne **une fois**, pendant **30 minutes** ; seule l'empreinte SHA-256 du jeton est
  stockée (`password_reset_tokens`) ; une nouvelle demande annule les liens précédents. La page retire le jeton de l'URL dès qu'elle
  l'a lu.
- `POST /auth/reset-password { token, password }` (8 caractères minimum) : le lien est consommé atomiquement, le mot de passe changé,
  **toutes les sessions ouvertes fermées**, un e-mail de confirmation envoyé et la réinitialisation journalisée (`PASSWORD_RESET`).
  La double authentification n'est jamais contournée : la connexion qui suit demande toujours le code.
- Fin des sessions : `users.sessions_valid_after`. Tout jeton émis avant cet instant est refusé par `JwtAuthGuard` (401
  `SESSION_REVOKED`). Posé par la réinitialisation du mot de passe et par la correction de l'adresse de connexion.

