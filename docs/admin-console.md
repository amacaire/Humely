# Console d’administration séparée

La console d’administration de la plateforme (`/admin`) n’est plus servie par le SaaS. C’est une **seconde build du même
code `web/`**, exécutée dans son **propre container et sur sa propre origine**. Elle n’accepte que sa **propre session**,
délivrée par une connexion dédiée.

La barrière de sécurité est l’**API** : une route `/api/v1/admin/*` refuse toute session qui n’est pas une session de console,
y compris la session SaaS du compte administrateur lui-même. Le reste (origines séparées, `proxy.ts`, menus) relève du
cloisonnement et du confort : ce ne sont pas des contrôles de sécurité.

## Architecture

```
 Navigateur SaaS ── http://localhost:3000 ──▶ web (surface saas)  ─ /admin → 404
        │ session SaaS (7 j)
        ▼
     API NestJS :3001 ──▶ Postgres / Redis (127.0.0.1)
        ▲ session console (claim `adm`, 4 h)        /api/v1/admin/* : session console obligatoire
        │
 Navigateur admin ─ http://127.0.0.1:3002 ──▶ container admin-web (surface admin) ─ seul /admin/* est servi
```

| Élément | Où | Rôle |
|---|---|---|
| `web/src/lib/app-surface.ts` | web | `NEXT_PUBLIC_APP_SURFACE` (`saas` par défaut, `admin`) : ce que sert une build, et sa page de connexion. |
| `web/src/proxy.ts` | web | Surface SaaS : `/admin/*` répond 404. Surface admin : toute autre page redirige vers `/admin`. |
| `web/src/app/(admin-auth)/admin/login` | web | Connexion de la console (`POST /auth/admin/login`, puis second facteur si la MFA est active). |
| `web/src/app/(app)/layout.tsx`, `components/nav/*` | web | Surface admin : barre latérale réduite aux sections de la console, sans les éléments propres au SaaS. Surface SaaS : plus de lien « Administration ». |
| `api/src/auth/admin-session.ts` | API | Règles pures : décision de connexion, durée de session, MFA requise, reconnaissance du claim `adm`. |
| `AuthService.adminLogin`, `POST /api/v1/auth/admin/login` | API | Seul moyen d’obtenir une session console. Comptes `isPlatformAdmin` actifs uniquement ; réponse 401 générique ; limité à 5 essais par minute ; journalisé. |
| `PlatformAdminGuard` | API | Exige le claim `adm` **et** relit `users.is_platform_admin` en base à chaque appel. Refus journalisés (`PLATFORM_ADMIN_SESSION_REQUIRED`, `PLATFORM_ADMIN_ACCESS_DENIED`). |
| `web/Dockerfile`, service `admin-web` | Docker | Image Next.js autonome (`output: standalone`), utilisateur non privilégié, système de fichiers en lecture seule, aucune capacité Linux, port `127.0.0.1:3002`. |

La session console reste valable sur les routes ordinaires dont la console a besoin (`/auth/me`, `/training`,
`/templates/preview`). Changer d’organisation depuis une session console conserve une session console. Depuis une session
SaaS, ce changement ne produit jamais de session console.

## Commandes

Toutes depuis la racine du dépôt.

| Besoin | Commande |
|---|---|
| Base et cache | `docker compose up -d postgres redis` |
| API | `cd api && npm run start:dev` |
| SaaS | `cd web && npm run dev` → http://localhost:3000 |
| Console (construire et démarrer) | `docker compose --profile admin up -d --build admin-web` → http://127.0.0.1:3002/admin |
| Tout le stack Docker | `docker compose --profile admin up -d` |
| Journaux de la console | `docker compose --profile admin logs -f admin-web` |
| Reconstruire la console | `docker compose --profile admin build admin-web` (prévoir environ 2,5 Go libres pendant la construction, puis `docker builder prune -f`) |
| Redémarrer la console seule | `docker compose --profile admin restart admin-web` |
| Arrêter sans perdre de données | `docker compose --profile admin stop` (ne jamais utiliser `down -v`, qui supprime les volumes) |
| État et santé | `docker compose --profile admin ps` · `docker inspect --format '{{.State.Health.Status}}' humely-admin-web` |
| Tests API | `cd api && npx jest` · smoke : `cd api && SMOKE_ADMIN_EMAIL=… SMOKE_ADMIN_PASSWORD=… npm run test:smoke` |
| Tests web | `cd web && npx vitest run` · `npx tsc --noEmit -p .` |

L’URL de l’API vue par le navigateur de la console est intégrée à la build : `ADMIN_PUBLIC_API_URL`, qui vaut par défaut
`http://localhost:3001/api/v1`. **Définie mais vide**, la console appelle l’API sur la même machine que sa page, port 3001.
Toute modification impose de reconstruire l’image.

### Accès depuis le réseau local (configuration actuelle de ce poste)

Le fichier `.env` à la racine du dépôt (ignoré par Git) contient :

```
ADMIN_BIND_ADDRESS=0.0.0.0   # la console écoute sur toutes les interfaces : http://192.168.1.195:3002/admin
ADMIN_PUBLIC_API_URL=        # vide : API sur le même hôte que la page (localhost ou adresse réseau)
```

Sans ce fichier, la console n’écoute que sur `127.0.0.1`, ce qui reste le défaut du dépôt. Pour revenir à un accès local
uniquement : supprimer les deux lignes, puis `docker compose --profile admin up -d --build admin-web`. L’accès depuis le
réseau ne change rien aux protections de l’API : connexion dédiée, session console obligatoire.

## Variables d’environnement (API — `api/.env`, voir `.env.example`)

Côté Docker Compose (`.env` à la racine, jamais commité) : `ADMIN_BIND_ADDRESS` (défaut `127.0.0.1`) et
`ADMIN_PUBLIC_API_URL` (voir ci-dessus).

| Variable | Défaut | Rôle |
|---|---|---|
| `SEED_DEMO_DATA` | `false` | `true` uniquement en local : crée l’organisation de démonstration et son compte administrateur de plateforme, dont le mot de passe est dans le code. **Jamais en production.** |
| `ADMIN_SESSION_TTL` | `4h` | Durée de la session console (`30m`, `4h`… entre 5 min et 12 h). |
| `ADMIN_REQUIRE_MFA` | `false` | `true` en production : aucune session console sans second facteur. |
| `CORS_ORIGINS` | non définie (toute origine) | Production : liste des origines du SaaS et de la console, séparées par des virgules. |

Côté build web : `NEXT_PUBLIC_APP_SURFACE` (`admin` pour la console), `NEXT_PUBLIC_API_URL`, `API_INTERNAL_ORIGIN` (adresse de
l’API vue depuis le container) et `NEXT_OUTPUT=standalone`, positionnés par le `Dockerfile`. Aucun secret n’entre dans l’image.

## Compte administrateur

- Le seul compte administrateur de plateforme est `clara@humely.io` (`users.is_platform_admin`). Aucune route ne permet de
  créer un administrateur ni de modifier ce drapeau : l’API refuse le champ.
- **Action requise avant toute mise en production** : changer le mot de passe de ce compte (SaaS → Mon compte → Sécurité).
  Son mot de passe actuel est celui du seed de démonstration, visible dans le code. Les tests smoke liront ensuite le nouveau
  mot de passe dans `SMOKE_ADMIN_PASSWORD`.
- Révocation : passer `is_platform_admin` à `false` en base. Le refus est immédiat, car le garde relit la base à chaque requête.

## MFA (à activer en production)

La MFA TOTP existe déjà : application d’authentification et codes de secours chiffrés. Procédure :

1. Dans le SaaS, se connecter avec le compte administrateur, puis aller dans **Mon compte → Sécurité**
   (`/settings/account/security`) et activer la double authentification. Conserver les codes de secours hors ligne.
2. Vérifier que la connexion à la console demande bien le code.
3. Définir ensuite `ADMIN_REQUIRE_MFA=true` dans l’environnement de production de l’API, puis redémarrer l’API. Une session
   console sans MFA devient impossible ; la connexion répond `MFA_SETUP_REQUIRED` et n’enrôle jamais depuis la console.
4. Perte du téléphone : utiliser un code de secours. En dernier recours, un opérateur ayant accès à la base désactive
   `mfa_enabled` pour ce compte, puis l’administrateur réenrôle immédiatement.

## Limites connues

- **Session SaaS du compte administrateur.** Dans le SaaS, ce compte garde toutes les permissions dans les organisations dont
  il est membre (choix conservé). La MFA en production réduit ce risque.
- **Stockage de la session.** Elle est dans le `localStorage` de l’origine concernée. Une faille XSS sur l’origine de la
  console exposerait la session console ; c’est limité par sa durée de 4 h, l’origine séparée et, en production,
  l’allowlist IP.
- **Code de la console dans le bundle SaaS.** Les pages `/admin` restent compilées dans la build SaaS, mais elles ne sont
  plus servies (404) et ne contiennent aucun secret.
- **Écoute réseau en local.** L’API (`0.0.0.0:3001`), `next dev` (`--hostname 0.0.0.0`) et, sur ce poste, la console
  (`ADMIN_BIND_ADDRESS=0.0.0.0`) sont joignables depuis le réseau local. Tout appareil du réseau peut donc afficher la page
  de connexion de la console ; les données restent protégées par l’API. Postgres et Redis n’écoutent que sur `127.0.0.1`.
- **Données ouvertes par une session console.** Elle donne accès aux sauvegardes complètes de la base
  (`/admin/backups/:file/download`). C’est l’endpoint le plus sensible.

## Préparation du futur VPS (rien n’est déployé)

À définir le moment venu, sans changement de code :

- **Noms de domaine distincts.** Par exemple `app.` pour le SaaS et `admin.` pour la console. Construire la console avec
  `ADMIN_PUBLIC_API_URL=https://api.…/api/v1` ; renseigner `CORS_ORIGINS` avec les deux origines.
- **Reverse proxy** (au choix) :
  - TLS sur les trois noms ;
  - sur le nom de la console, **allowlist IP ou accès via VPN** : une passerelle privée est préférable à une liste d’IP fixe ;
  - sur le nom public de l’API, **bloquer `/api/v1/admin/*` et `/api/v1/auth/admin/*`**, et ne les exposer que derrière le nom
    restreint de la console ;
  - ne jamais faire confiance à `X-Forwarded-For` hors du proxy.
- **API en production** : `ADMIN_REQUIRE_MFA=true`, `SEED_DEMO_DATA` absent, secrets hors du dépôt (gestionnaire de secrets
  ou fichiers d’environnement en mode 600).
- **Postgres et Redis** : jamais publiés ; réseau Docker interne uniquement. Sauvegardes chiffrées hors de la machine et
  restauration testée.
- **Surveillance** : alerter sur les événements d’audit `ADMIN_LOGIN_FAILED`, `PLATFORM_ADMIN_SESSION_REQUIRED` et
  `PLATFORM_ADMIN_ACCESS_DENIED`.

## Dépannage

| Symptôme | Cause probable |
|---|---|
| La console renvoie vers sa page de connexion | Session expirée (4 h) ou absente : se reconnecter. |
| « Connectez-vous à la console d’administration » (403) | Appel de `/api/v1/admin/*` avec une session SaaS. |
| La connexion console refuse avec `MFA_SETUP_REQUIRED` | `ADMIN_REQUIRE_MFA=true` sans MFA enrôlée : enrôler depuis le SaaS (voir MFA). |
| Les images des modèles importés ne s’affichent pas dans la console | L’API n’est pas joignable depuis le container (`host.docker.internal:3001`) : vérifier qu’elle tourne. |
| La construction de l’image échoue (`No space left on device`) | Disque plein : libérer environ 2,5 Go ; `docker builder prune -f` après chaque construction. |

## Retour arrière

1. `docker compose --profile admin stop admin-web` ; retirer le service `admin-web` de `docker-compose.yml`.
2. Revenir sur les fichiers suivants :
   - API : `auth/admin-session.ts` et son test, `auth.service.ts`, `auth.controller.ts`, `platform-admin.guard.ts`,
     `common/cors-origins.ts`, `main.ts`, `db/database-seed.service.ts`, `test/smoke.mjs`, `.env.example` ;
   - web : `proxy.ts`, `lib/app-surface.ts`, `lib/api.ts`, `lib/auth-context.tsx`, `(admin-auth)/admin/login`,
     `(app)/layout.tsx`, `components/nav/*`, `(auth)/login/page.tsx`, `next.config.ts`, `tsconfig.image.json` ;
   - Docker : `web/Dockerfile`, `.dockerignore`.

Aucune donnée n’a été migrée ni supprimée : il n’y a rien à restaurer en base.
