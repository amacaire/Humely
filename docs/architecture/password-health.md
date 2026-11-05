# Password Health — architecture

## Vue d'ensemble
Fonctionnalité **côté navigateur**. Le backend ne sert qu'aux drapeaux par organisation, à des compteurs d'usage anonymes et à leur agrégat — jamais à l'analyse.

```mermaid
flowchart TD
    A[Password input - champ non contrôlé] --> B[Analyse de robustesse locale - zxcvbn-ts]
    A --> C[SHA-1 local - Web Crypto]
    C --> D[5 premiers caractères]
    D --> E[HIBP Pwned Passwords /range/prefix]
    E --> F[Suffixes + compteurs]
    C --> G[Suffixe local]
    F --> H[Comparaison locale]
    G --> H
    B --> I[PasswordHealthResult sans mot de passe]
    H --> I
    I --> J[Verdict + recommandations]
    I -. compteurs anonymes: niveau + statut .-> K[(API Humely: password_health_events)]
```

## Modules (`web/src/lib/password-health/`)
| Module | Rôle |
|---|---|
| `hashing/sha1.service.ts` | SHA-1 hexadécimal majuscule (Web Crypto), aucun état |
| `hibp/hibp-password.service.ts` (+ types, constantes) | Requête k-anonymity, analyse de la réponse, erreurs typées (`NETWORK_ERROR`, `HIBP_UNAVAILABLE`, `INVALID_RESPONSE`, `TIMEOUT`, `ABORTED`, `PARSER_ERROR`), timeout 8 s, `AbortController` |
| `strength/password-strength.service.ts` | zxcvbn-ts chargé à la demande (dictionnaires commun + FR + EN), plancher de longueur (< 8 → très faible, < 12 → moyenne max), caractéristiques |
| `recommendations/` | `resolveVerdict` (matrice, la compromission l'emporte) et `getPasswordRecommendations` |
| `password-health.service.ts` | Orchestration : `analyzeLocal`, `analyzePassword`, `buildResult`. Une erreur HIBP devient `UNAVAILABLE`, sauf `ABORTED` |
| `password-health-analytics.ts` | Charge d'événement fermée, envoi « fire and forget » |
| `security-signal.ts` | Abstraction `SecuritySignal` (non persistée) pour le futur lien Human Risk |
| `i18n.ts` | Chaînes FR/EN |
| `use-password-health.ts` | Machine d'état (`idle`, `analyzing`, `checking`, `success`, `hibp_unavailable`, `error`), une analyse active, délai de repos |

Composants (`web/src/components/password-health/`) : `PasswordHealthPage`, `PasswordInput`, `PasswordStrengthMeter`, `PasswordHealthResultCard`, `CompromisedPasswordCard`, `PasswordRecommendations`, `SecurityCheckList`, `PrivacyExplanation`, `AnalysisStatus`, `PasswordHealthEmptyState`, `PasswordHealthDashboardCard` (nommage PascalCase, comme le reste du dépôt). UI, hachage, HIBP, recommandations et analytics sont séparés : aucun composant ne fait de requête.

## Backend (`api/src/password-health/`)
`settings.ts` (pur, testé : drapeaux, vocabulaire d'événements, agrégat avec seuil), `password-health.service.ts`, `password-health.controller.ts`, `dto.ts`. Routes : `GET password-health/config`, `POST password-health/events` (204), `GET password-health/insights`, `GET|PUT settings/password-health`. Organisation toujours issue de la session. Pas de cache, pas de file, pas de worker, pas de route d'analyse.

## Décisions
- **Appel direct navigateur → HIBP** (pas de proxy) : Humely ne voit même pas le préfixe.
- **Champ non contrôlé** : le mot de passe n'entre pas dans l'état React.
- **Table sans `user_id`** : l'anonymat est structurel.
- **Vitest ajouté côté web** : le dépôt web n'avait pas de lanceur de tests unitaires ; Jest ne convient pas aux modules ESM Nest, mais ces modules front sont purs.
- **Pas de i18n globale** dans le dépôt : dictionnaire FR/EN dédié (comme `learning-i18n`).
- **Pas de design system partagé** (pas de shadcn) : composants Tailwind cohérents avec le reste de l'application.

## Erreurs et performance
Toutes les erreurs HIBP → état « vérification indisponible » ; l'analyse locale reste disponible. Analyse de robustesse locale en quelques millisecondes après chargement des dictionnaires (chargés une fois, uniquement sur cette page) ; entrée tronquée à 128 caractères pour l'estimation.

## Extensions
Générateur (`crypto.getRandomValues`), indicateurs organisationnels agrégés, signaux Entra ID / Microsoft 365, corrélation Human Risk via `SecuritySignal`.

## Extension : mesure sur les pages de simulation
```mermaid
flowchart LR
    P[Page de simulation /p/token + champ mot de passe] --> S[landing-strength.js - zxcvbn lite]
    S -->|estimation locale| L[niveau 1 parmi 5]
    L -->|POST /p/token/strength { level }| A[API Humely]
    A --> C[(campaign_password_strength : compteur par campagne)]
    A --> M[(campaign_recipients : strength_recorded_at ; password_strength_level seulement en mode identifié)]
    C --> R[Rapport de campagne : répartition dès 5 mesures ; qui a quel niveau en mode identifié]
```
Sources : `web/src/lib/password-health/landing/` (logique testable + entrée), `web/scripts/build-landing-strength.mjs` (génère `api/assets/landing-strength.js`), `api/src/campaigns/{landing-strength-asset.ts,tracking.controller.ts,tracking.service.ts}`, `api/src/password-health/`. Moteur partagé avec la page Password Health via `analyzeStrength(password, 'lite' | 'full')`. Le profil `lite` réduit les dictionnaires (mots de passe courants + mots courants FR/EN) pour rester léger ; il peut estimer un peu plus haut qu'une analyse `full` sur des mots de passe fondés sur des prénoms ou noms.
