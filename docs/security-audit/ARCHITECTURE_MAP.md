# Humely Sentinel — Cartographie réelle

Établie à partir du code au commit `0c24523` (et de l'arbre de travail du 2026-12-16), pas de la documentation.

## 1. Constat d'architecture principal

**Le SaaS ne se connecte jamais à un Active Directory.** Il n'existe ni connexion LDAP, ni bind, ni gestion de certificats de DC, ni identifiants AD côté serveur. Un **agent installé chez le client** collecte sous une identité intégrée Windows (gMSA recommandé), puis **pousse** le résultat en HTTPS sortant. Plusieurs rubriques du cahier d'audit (§4.2 identifiants AD stockés, §4.3 LDAPS/StartTLS côté SaaS, §4.4 SSRF via nom de DC) sont donc **sans objet côté SaaS**. Elles se reportent sur l'agent et sur le secret de l'agent (voir §4).

Deux sources de données :

| Source | Transport | Qui initie | Secret |
|---|---|---|---|
| Microsoft Entra ID | API Microsoft Graph, flux *client credentials* d'une application multi-tenant Humely | SaaS (tâche quotidienne, manuelle, ou au consentement) | `SENTINEL_MICROSOFT_CLIENT_SECRET` (un seul, pour tous les clients). **Non configuré en production** |
| Active Directory | Agent Node 20 + script PowerShell 5.1 → `POST /api/v1/sentinel/agent/*` | Agent (tâche planifiée Windows) | Secret HMAC propre à chaque agent, chiffré en base (AES-256-GCM) |

## 2. Flux de données

```
                 ┌──────────────────────── Réseau du client ─────────────────────────┐
                 │  DC ◄─LDAP (Kerberos intégré, signé/scellé par ADSI)─ Collect-AdSnapshot.ps1 │
                 │                                   │ stdout JSON                    │
                 │                     cli.mjs ─► normalize.mjs ─► client.mjs (HMAC) │
                 └───────────────────────────────────────────────┬───────────────────┘
                                                                 │ HTTPS sortant
Navigateur ─HTTPS─► nginx (app.humely.fr) ─► :3001 NestJS (même processus) ◄─────────┘
   │                                         │
   │  Bearer JWT                              ├─ SentinelController (JwtAuthGuard → PermissionsGuard → ModuleGuard)
   │                                         │     ├─ SentinelQueryService (lectures)
   │                                         │     ├─ SentinelConnectionsService (consentement, révocation, purge)
   │                                         │     └─ SentinelAgentService.issueEnrollment
   │                                         ├─ SentinelMicrosoftCallbackController (sans session, `state` à usage unique)
   │                                         ├─ SentinelAgentController (SentinelAgentGuard : HMAC + anti-rejeu)
   │                                         │     └─ chunks → table sentinel_agent_chunks (jsonb)
   │                                         ├─ SentinelQueueService (BullMQ « sentinel », worker DANS le processus API, concurrence 2)
   │                                         │     ├─ ENTRA_RUN → SentinelSyncService.runEntra → EntraGraphClient ─HTTPS─► graph.microsoft.com
   │                                         │     ├─ AGENT_RUN → SentinelSyncService.processAgentRun
   │                                         │     └─ ANALYSE   → SentinelAnalysisService.analyse
   │                                         └─ Crons : 03:25 collecte Entra · :05 balayage des runs perdus · 04:50 analyse + conservation
   │                                                         │
   │                                         PostgreSQL (localhost) : 14 tables sentinel_* · Redis (localhost)
   ▼
web/src/app/(app)/sentinel/* (React Query → apiFetch) : vue d'ensemble, constats, comptes, privilégiés, corrélations, recommandations, connexions
```

## 3. Composants

| Composant | Fichier(s) | Rôle | Entrées | Sorties | Données sensibles | Risques principaux |
|---|---|---|---|---|---|---|
| Collecteur AD | `agents/ad-agent/collector/Collect-AdSnapshot.ps1` | Requêtes LDAP en lecture seule (comptes, groupes sensibles, imbrication) | RootDSE, annuaire | JSON sur stdout | Inventaire nominatif, SID, appartenances privilégiées | **Jamais exécuté**. Membres non résolus ignorés (FUN-01). UAC `null` → `0` (FUN-03) |
| Cœur agent | `agents/ad-agent/src/*.mjs` | Normalise, découpe en lots, signe, envoie, signale l'échec | stdout du collecteur, `config.json`, `credential.json` | Requêtes HTTPS signées | Secret de l'agent (en clair sur disque) | SEC-09 |
| API agent | `sentinel-agent.controller.ts`, `sentinel-agent.service.ts`, `engine/ad-protocol.ts` | Enrôlement, authentification HMAC, réception des lots | Requêtes signées | Lignes `sentinel_agent_chunks`, runs | Secret chiffré, inventaire en attente | SEC-03, SEC-04, SEC-06 |
| Consentement Microsoft | `sentinel-connections.service.ts:58-113`, `sentinel.controller.ts:94-111` | Relier un tenant Entra à une organisation | `tenantId` saisi, callback navigateur | `sentinel_connections` | Identifiant de tenant | **SEC-01** |
| Client Graph | `connectors/entra-graph.client.ts`, `integrations/microsoft/microsoft-graph.client.ts` | Lecture Graph app-only | Jeton client credentials | Pages Graph | Jeton d'accès (en mémoire) | SEC-05, SEC-07 |
| Collecte Entra | `connectors/entra-collector.ts` | Lecture par jeu de données, statut par jeu | Graph | `EntraSnapshot` + couverture | Comptes, MFA, rôles, politiques d'accès conditionnel | FUN-08, FUN-09 |
| Synchronisation | `sentinel-sync.service.ts` | Cycle de vie d'un run, stockage « ce qui a été vu » | Snapshot / lots | `sentinel_identities`, `sentinel_privileges`, couverture | Inventaire | FUN-04, FUN-11, FUN-12 |
| Moteur | `engine/*.ts` (pur) | Corrélation → règles → portes de vérité → cycle de vie → indicateurs | Données de l'organisation | Constats, contrôles, indicateurs | — | FUN-02, FUN-05 à FUN-10 |
| Analyse | `sentinel-analysis.service.ts` | Exécute le moteur sous verrou consultatif, persiste | Toute l'organisation | Tables de résultats | — | PERF-01 |
| Lectures | `sentinel-query.service.ts` | Toutes les lectures de l'interface, export CSV | Session | JSON, CSV | Noms, UPN, privilèges | Isolation correcte |
| Frontend | `web/src/app/(app)/sentinel/**`, `components/sentinel/**`, `lib/sentinel.ts` | Affichage, aucun calcul de statut | API | — | Jeton d'enrôlement (affiché une fois) | FUN-18 |
| Authentification et autorisation | `auth/jwt-auth.guard.ts`, `auth/permissions.guard.ts`, `auth/permissions-guard-rules.ts`, `modules/module.guard.ts` | JWT Bearer, appartenance revérifiée, permissions `sentinel.*`, module verrouillable | En-tête `Authorization` | `req.user` | — | Le contournement `isPlatformAdmin` ne vaut que dans une organisation dont on est membre |
| Chiffrement | `common/crypto.ts` | AES-256-GCM, clé scrypt dérivée de `SMTP_ENCRYPTION_KEY` + but | — | — | Toutes les catégories de secrets | SEC-03 |

## 4. Secrets manipulés

| Secret | Où | Protection | Rotation |
|---|---|---|---|
| Secret HMAC d'un agent (côté SaaS) | `sentinel_agents.secret_encrypted` | AES-256-GCM. Clé dérivée de la racine unique `SMTP_ENCRYPTION_KEY` (`api/.env`, mode 600, root), sel statique par but | **Aucune** pour la racine. Celle d'un agent passe par un réenrôlement |
| Secret HMAC d'un agent (côté client) | `C:\ProgramData\HumelySentinel\credential.json` | Droits NTFS posés à la main. `mode: 0o600` est sans effet sous Windows | Réenrôlement |
| Jeton d'enrôlement | Haché SHA-256 en base, affiché une fois | 256 bits, 24 h, usage unique | — |
| Secret de l'application Microsoft | Variable d'environnement | Aucun coffre, pas de certificat | Manuelle (non outillée) |
| Identifiants AD | **Inexistants** : authentification intégrée de la tâche planifiée | — | Gérés par AD (gMSA) |

## 5. Composants absents ou superflus

- **Absents :**
  - laboratoire AD et tests du collecteur (Pester) ;
  - preuve d'administration du tenant au consentement ;
  - limitation du volume par organisation ;
  - purge des lots orphelins ;
  - surveillance et alertes sur les runs `RUN_TIMED_OUT` ;
  - signature et empreinte publiée du paquet agent : la doc demande « vérifiez l'empreinte », mais aucune empreinte n'est produite.
- **Inutilement complexes :** rien de significatif. Le moteur pur est bien découpé.
- **Mal placés :**
  - le worker BullMQ tourne dans le processus HTTP : une analyse lourde ou un lot massif pèse sur toutes les organisations ;
  - l'analyse complète s'exécute de façon synchrone dans quatre routes HTTP.
