# 01 · Architecture et frontières

Source : `docs/project/ARCHITECTURE.md` [D] recoupé avec l'arborescence du code [V].

## Stack [V]

| Couche | Technologie |
|---|---|
| Web | Next.js 16 (App Router), React 19, Tailwind 4, lucide-react, TanStack Query, dnd-kit, zxcvbn-ts |
| API | NestJS, Drizzle ORM, Postgres, Redis + BullMQ, `@nestjs/schedule` (≈ 20 tâches cron) |
| Paiement | Stripe (Checkout, Portal, webhooks) : répond 503 sans clé |
| IA | Assistant et génération de modèles via OpenRouter |
| Tests | API : Jest, 123 fichiers `*.spec.ts`. Web : Vitest (51 fichiers, 514 tests : **réussis** pendant cette mission), Playwright e2e (5 specs, `@playwright/test` non installé dans le dépôt) |
| Déploiement | `docker-compose.yml` (Postgres, Redis, profil `admin` pour `admin-web`). Aucune preuve de mise en production dans le dépôt |

Chiffres comptés dans le code [V] : 78 contrôleurs, environ 600 routes HTTP déclarées, 97 tables Drizzle, migrations jusqu'à `0097`, 159 pages Next.js, 10 scénarios de bibliothèque de base.

**Avertissement Next 16** : `web/AGENTS.md` impose de lire `web/node_modules/next/dist/docs/` avant d'utiliser une API de framework. Toute modification de composants serveur, de métadonnées ou de routes doit le respecter.

## Les six zones demandées

| Zone | Contenu | Où | Modifiable pour le marketing ? |
|---|---|---|---|
| **A. Site vitrine public** | `/`, `/produits/*` (4), `/fonctionnalites`, `/tarification`, `/partenaire`, `/faq`, `/contact`, pages légales | `web/src/app/(marketing)/`, `web/src/components/marketing/`, `web/src/lib/faq.ts`, `web/src/lib/pricing.ts` | **Oui**, c'est le périmètre de la mission |
| **B. Application SaaS** | Dashboard, campagnes, formations, risque, Sentinel, paramètres, portail employé (`/mon-espace`, `/cours`, `/league`, `/s`, `/recap`, `/r`, `/partage`) | `web/src/app/(app)/`, pages à jeton, `api/src/*` | **Non** (lecture seule pour l'audit) |
| **C. Authentification et onboarding** | `/login`, `/signup`, `/invitation`, `/forgot-password`, onboarding, visite guidée | `web/src/app/(auth)/`, `api/src/auth`, `onboarding`, `me` | Non. Seuls les **liens entrants** vers `/signup?plan=…` peuvent être ajustés côté vitrine |
| **D. Abonnement et paiement** | Plans, essai 14 jours, Stripe | `api/src/billing`, `api/src/modules/*` | **Non** sans approbation. Les prix affichés (`web/src/lib/pricing.ts`) doivent rester synchronisés à la main avec `api/src/billing/pricing.ts` |
| **E. Infrastructure partagée** | Multi-tenant (`organization_id` issu du JWT), audit, notifications, `marketing-events` | `api/src/tenant`, `common`, `audit`, `marketing-events` | Non |
| **F. Administration interne** | Console plateforme (`NEXT_PUBLIC_APP_SURFACE=admin`, :3002), `/admin/*` | `web/src/app/(app)/admin`, `api/src/admin` | Non |

## Interactions à connaître

1. **Les pages vitrine sont autonomes** : chacune recompose son en-tête/pied de page en ligne (`ProductsNavMenu`, `FeaturesNavMenu`, `MarketingFooter`). Le layout `(marketing)/layout.tsx` ne monte que le suivi de pages vues (`MarketingPageView`). Conséquence : toute évolution de navigation doit être répercutée dans 14 pages, ou extraite dans un composant partagé (voir 16).
2. **Mesure d'audience maison** : `marketing-events` (API) + `marketing-analytics.ts` (web). Événements : `page_view`, `pricing_cta_clicked`, `pricing_advisor_completed`, `signup_submitted`, `signup_succeeded`, `signup_failed`, `contact_submitted`. `sessionId` en `sessionStorage` uniquement, pas de cookie, pas d'IP. Il n'y a donc **pas de données de conversion lues dans cette mission** (la base de dev ne reflète pas un trafic réel) [V pour le mécanisme, aucune mesure].
3. **Tarifs** : source unique web `web/src/lib/pricing.ts`, miroir serveur manuel `api/src/billing/pricing.ts`. Un test `pricing.test.ts` existe côté web, `pricing.spec.ts` côté API.
4. **Droits par offre** (`api/src/modules/plan-modules.ts`, `billing/plan-features.ts`) : voir l'écart majeur documenté en 03.
5. **Essai** : 14 jours (`TRIAL_PERIOD_DAYS = 14`, `api/src/modules/subscription-access.ts`) [V]. Pas de carte bancaire requise à l'inscription d'après la FAQ ; à confirmer dans le parcours `/signup` avant de le promettre en gros titre [C].
6. **Surfaces employés** : liens à jeton haché, sans compte. Règle du dépôt : aucune adresse e-mail ni identifiant interne dans les réponses de ces pages.

## Ce qui peut être modifié sans risque

- Contenu et mise en page des 14 pages `(marketing)`, composants `components/marketing/`, `lib/faq.ts`.
- Métadonnées, `sitemap`, `robots`, JSON-LD, images Open Graph.
- Nouveaux composants de démonstration (autonomes, sans appel API).
- `lib/pricing.ts` : **uniquement** les textes (`tagline`, `includes`, `cta.label`) et seulement si l'écart de droits (03) est tranché ; jamais `perEmployee`, `minimum`, `ANNUAL_MONTHS_OFFERED`.

## Ce qui ne doit pas être touché

`api/src/billing/*`, `api/src/modules/*`, `api/src/auth/*`, `api/src/db/*`, moteur de campagnes/tracking, pages à jeton employés, `web/src/app/(app)/*`, console admin, fichiers `.env`.
