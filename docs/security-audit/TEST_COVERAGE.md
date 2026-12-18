# Humely Sentinel — Tests : état, exécution, couverture des risques

**Mise à jour : 2026-12-16, après les lots P0 à P3.**

## 1. Environnement isolé de validation (`docs/security-audit/env/`)

L'hôte qui porte le dépôt est **la production**. Aucune vérification n'a visé son API, sa base, son Redis ou `api/dist`. Les validations de bout en bout tournent dans un environnement jetable :

| Élément | Isolation |
|---|---|
| Postgres 16 | Conteneur sur un réseau Docker dédié, sans port publié. Base vierge, les 119 migrations appliquées une à une |
| API | Code compilé hors du dépôt (`tsc --outDir <dossier>`, jamais `api/dist`). Conteneur `node:22`, publié sur `127.0.0.1:3901` uniquement |
| Configuration | Dépôt monté en lecture seule. `.env` de production masqué par un fichier vide, plus `DOTENV_CONFIG_PATH=/dev/null`. Redis désactivé (aucun accès aux files de production). Secrets factices propres à l'environnement |
| Services externes | SMTP factice (`smtp-sink.mjs`). Microsoft simulé (`api/test/mock-graph-server.mjs`) |

```bash
cd api && npx tsc -p tsconfig.build.json --outDir /tmp/humely-audit-dist --incremental false
bash docs/security-audit/env/up.sh /tmp/humely-audit-dist            # CERT_MODE=1 : application Microsoft par certificat, sans secret
bash docs/security-audit/env/run-smoke.sh                            # deux inscriptions + testSentinel, jamais testBreachMonitoring
API_URL=http://127.0.0.1:3901/api/v1 node docs/security-audit/evidence/verify-run-lifecycle.mjs
bash docs/security-audit/env/down.sh
```

## 2. Résultats exécutés le 2026-12-16

| Suite | Avant correction | Après P0 et P1 |
|---|---|---|
| Smoke `testSentinel` (environnement isolé) | 166/166 | **185/185** après P1 (avec secret et par certificat) ; **189/189** après P2 |
| `evidence/verify-exceptions.mjs` | — | **13/13** |
| Smoke avec worker séparé (`WORKER_MODE=1`) | — | **189/189** |
| `evidence/verify-run-lifecycle.mjs` après P3 (FUN-11) | — | **13/13**, réécrit à deux agents |
| `evidence/bench-analysis.mjs` (20 000 comptes) | réanalyse 19,2 s | **2,4 s** |
| `evidence/verify-lost-runs.mjs` (P4) | — | **4/4** |
| Recherche sur 200 000 comptes (P4, `EXPLAIN ANALYZE`) | 125 ms | **0,7 ms** |
| Ligne de commande de l'agent, de bout en bout sous Linux (P4) | jamais exécutée | enrôlement, contact, collecte et refus d'un fichier exposé : OK après correction d'un défaut |
| Jest API complet après P4 | — | **2 753** passés, 1 échec préexistant |
| Agent après P4 | — | **33/33** |
| Jest API complet après P3 | — | **2 751** passés, 1 échec préexistant |
| Agent après P3 | — | **30/30** |
| gitleaks, historique (config `.gitleaks.toml`) | 12 détections | **0** (toutes examinées : tests, exemples, build de dev SEC-12) |
| `evidence/sec01-forged-consent.mjs` | **exit 1 (vulnérable)** | exit 0 (refusé) |
| `evidence/verify-run-lifecycle.mjs` | — | **13/13** |
| Agent HMAC déjà enrôlé (compatibilité) | — | 200 avec son secret, 401 sans |
| Jest moteur Sentinel + intégration Microsoft | 138 + 65 | 254 après P1 ; moteur seul **184** après P2 |
| Jest API complet | — | **2 734** passés, 1 échec préexistant (`cors-origins.spec`) |
| Agent AD (`node --test`) | 19/19 | **29/29** |
| Collecteur PowerShell | jamais analysé | **0 erreur** à l'analyseur officiel (`pwsh` en conteneur, sans réseau) ; **jamais exécuté** sur un domaine |
| Vitest web complet | — | 1 826 passés, **2 échecs préexistants** (couverture i18n des pages d'authentification) ; libellés d'audit des exceptions ajoutés |
| `tsc` API et web, ESLint et oxlint sur les fichiers touchés | — | OK (un avertissement oxlint préexistant dans le simulateur) |

## 3. Tests ajoutés

| Fichier | Couvre |
|---|---|
| `api/src/integrations/microsoft/microsoft-oidc.spec.ts` | PKCE et nonce dérivés et non recalculables ; URL de connexion ; validation de l'`id_token` (tenant, émetteur, audience, nonce, expiration, sujet, tolérance d'horloge, jeton malformé) ; détenteurs des rôles capables de consentir |
| `.../microsoft-admin-proof.spec.ts` | Preuve d'administration : succès, annulation, code inventé, autre tenant, rejeu sous un autre `state`, non-administrateur, lecture des rôles refusée (jamais lue comme « non ») |
| `.../microsoft-graph.client.spec.ts` (+9) | Échange du code (PKCE, sans secret en mode certificat) ; rôle direct, rôle par groupe, rôle non habilité, portée d'unité administrative ; `nextLink` hostile ; assertion envoyée en mode certificat |
| `.../microsoft-client-assertion.spec.ts` | Assertion RS256 (empreintes, audience, durée, signature vérifiée avec le certificat), clé non assortie, clé non RSA. Certificat jetable généré par `openssl` pendant le test, aucune clé dans le dépôt |
| `.../microsoft.config.spec.ts` (+2) | Certificat à la place du secret ; fichiers illisibles : pas de configuration à moitié valide |
| `api/src/sentinel/engine/ad-protocol.spec.ts` (+14) | Compteurs de membres (protocole), écarts par groupe sensible (imbrication, cycles), quotas d'envoi, signatures Ed25519 (valide, autre clé, corps ou chemin modifié, expirée, malformée, clé non Ed25519) |
| `.../rules.spec.ts`, `.../metrics.spec.ts` (+2) | Règle `AD_PRIV_NON_USER_MEMBERS` ; posture jamais verte avec un AD (FUN-02) |
| `agents/ad-agent/test/agent.test.mjs` (+7) | UAC illisible (`null`, `0`, etc.) ; complétude retirée ; compteurs de membres ; collecte avant ouverture du run ; échec avant envoi visible comme run échoué ; délai réglable ; signature Ed25519 vérifiable avec la seule clé publique, clé privée jamais envoyée |
| `api/test/smoke.mjs` (+19 assertions) | SEC-01 et SEC-08 de bout en bout ; FUN-01 ; enrôlement Ed25519 ; respect des limiteurs de débit (attente de la fenêtre suivante plutôt qu'un faux échec) |
| `api/test/mock-graph-server.mjs` | Flux par code d'autorisation avec vérification PKCE ; scénario `…0005` ; vérification des assertions par certificat (`MOCK_CLIENT_CERT`) |

## 4. Ce qui n'est toujours pas couvert

| Risque | Pourquoi | Méthode proposée |
|---|---|---|
| Collecteur PowerShell réel | Pas de Windows ni d'AD | Laboratoire et Pester (P2-1) |
| Parcours Microsoft réel | Pas de tenant | Tenant de développeur Microsoft 365, avant activation |
| Import d'annuaire de bout en bout | Le client d'import n'a pas d'hôte de test | Ajouter le même mécanisme que Sentinel (`*_GRAPH_TEST_HOST`) |
| Plafond d'octets par envoi | 120 Mo ne s'atteignent pas raisonnablement dans un test d'API | Test unitaire de la décision ; banc de charge (P3-1) |
| Purge nocturne | Tâche planifiée, sans déclenchement à la demande | Code relu ; à tester par un appel direct du service dans un futur test d'intégration |
| `npm audit`, SAST, secrets | Non lancés (registre externe ; outils absents) | CI (P3-5) |

## 5. Sondes `evidence/`

| Sonde | Avant | Après |
|---|---|---|
| `verify-posture.ts` (FUN-02) | `NO_MAJOR_RISK_DETECTED` | `INCOMPLETE` |
| `verify-agent.mjs` A1, A2 (FUN-03) | compte retenu, collecte complète | compte ignoré, collecte incomplète |
| `verify-engine.ts` P2 (FUN-08), P3 et P4 (FUN-05), P5 (FUN-09), P6 (FUN-10) | défauts présents | **corrigés** |
| `verify-engine.ts` P1 (SEC-07) | défaut présent | inchangé : lot P3 |
| `sec01-forged-consent.mjs` | vulnérable | refusé |
