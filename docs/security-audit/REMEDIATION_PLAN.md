# Humely Sentinel — Plan de remédiation

**Statut :** validé le 2026-12-16. **Lots P0 et P1 réalisés**, sauf SEC-02 (préparé, en attente d'une fenêtre de maintenance) et la séparation du worker (reportée en P3, voir `FINAL_VALIDATION.md`). P2 à P4 restent à faire.

| Lot | Avancement |
|---|---|
| P0-1, P0-2 | Faits, validés dans l'environnement isolé (P0-2 au niveau unitaire) |
| P0-3 | Préparé : `ops/humely-api.service`, `ops/SEC-02-RUNBOOK.md` |
| P1-1 à P1-4, P1-6 à P1-8 | Faits |
| P1-5 | Quotas et lecture paginée faits ; worker séparé reporté |
| P0-3 | **Appliqué** en production le 2026-12-16 (API ; `humely-web` reste en root) |
| P2-2 à P2-10 | Faits (P2-3 en partie : voir `FINAL_VALIDATION.md`) |
| P2-1 | En attente d'un laboratoire AD |
| P3-1 à P3-5 | Faits (P3-5 : CI écrite, jamais exécutée sur GitHub) ; worker séparé fait (option) |
| P3-6 (SEC-10) | Décision requise : clé publique et destination hors hôte |
| Déploiement | Préparé (`ops/DEPLOY-P0-P3.md`), en attente d'accord |
| P4 | Fait, sauf le RLS (décision motivée dans `FINAL_VALIDATION.md`) et la signature Authenticode (certificat requis) |

Les efforts sont des estimations en jours de développement pour une personne qui connaît le code, tests compris. Ce ne sont pas des engagements.

Chaque correction suit le même déroulé : cause racine → correctif → test de non-régression (à partir de la sonde `evidence/` correspondante, avec l'assertion inversée) → suites existantes relancées → résultat consigné dans `FINAL_VALIDATION.md`.

## P0 — Risques critiques et immédiats

| # | Constat | Correctif | Dépend de | Effort | Test de non-régression |
|---|---|---|---|---|---|
| P0-1 | SEC-01, SEC-08 | Remplacer `adminconsent` par authorization code + OIDC (PKCE, `nonce`). Valider l'`id_token` (signature JWKS, `iss`, `aud`, `tid == expectedTenantId`) et le rôle d'administrateur de l'utilisateur dans ce tenant (`wids`). Refuser de relier un tenant déjà relié, même révoqué, à une autre organisation sans cette preuve. Message d'erreur unique | — | 3 j | Service avec Graph et JWKS simulés : callback sans `code` → refus ; `id_token` d'un autre `tid` → refus ; utilisateur non administrateur → refus ; état rejoué → refus |
| P0-2 | SEC-11 | Même correctif dans `microsoft-integration.service.ts` (factoriser le validateur OIDC) | P0-1 | 1 j | Idem |
| P0-3 | SEC-02 | Compte système `humely`, déploiement dans `/opt/humely`, `.env` 600 appartenant à `humely`. Unité systemd : `User=humely`, `NoNewPrivileges=yes`, `ProtectSystem=strict`, `ProtectHome=yes`, `PrivateTmp=yes`, `ReadWritePaths=` (uploads), `CapabilityBoundingSet=` | Fenêtre de maintenance | 1 j (opérations) | Vérification `systemd-analyze security humely-api` ; test fonctionnel du smoke en préproduction |

**Règle de mise en production :** ne pas configurer `SENTINEL_MICROSOFT_CLIENT_ID` ni `MICROSOFT_CLIENT_ID` en production avant P0-1 et P0-2.

## P1 — Vulnérabilités importantes et dysfonctionnements majeurs

| # | Constat | Correctif | Effort |
|---|---|---|---|
| P1-1 | FUN-01 | Collecteur : compter les membres non résolus par classe ; inclure les ordinateurs membres de groupes sensibles ; `complete.groups=false` si un seul membre est non résolu. Protocole : champ `unresolvedMembers` (v1 → v1.1, ajouter la clé autorisée). Interface : l'afficher | 2 j + lab |
| P1-2 | FUN-03 | `$null` explicite pour les attributs absents ; `complete.users` calculé (attributs obligatoires manquants ⇒ `false`) ; corriger le test FUN-17 pour la valeur réelle | 0,5 j |
| P1-3 | FUN-02 | Posture plafonnée à `INCOMPLETE` en présence d'une connexion AD, avec « périmètre AD partiel ». Liste des familles non couvertes sur la vue d'ensemble. Page marketing alignée | 1 j |
| P1-4 | SEC-06 | Effacer les lots dans `finish()` pour tout statut terminal et dans `revoke`. Purge nocturne des lots dont le run est terminé ou a plus de 24 h. Durées de conservation pour `sentinel_sync_runs`, `finding_events` et `reco_events`. Mettre à jour `docs/security/sentinel-data.md` | 1 j |
| P1-5 | SEC-04, PERF-02 | Quotas par run (objets, octets) et par organisation (connexions AD, agents). Traitement des lots en flux. Worker dans un processus séparé | 3 j |
| P1-6 | FUN-04, FUN-12 | `finish()` conditionnel (ne réécrit pas un état terminal). Expiration calculée sur `last_activity_at` du run, mise à jour à chaque lot. Contrôle de l'état de la connexion dans la transaction de stockage. Délai du collecteur configurable | 1,5 j |
| P1-7 | SEC-03 | Enrôlement par paire de clés Ed25519 : l'agent génère la clé privée, le serveur ne stocke que la clé publique, et les requêtes sont signées en Ed25519. Migration : les agents v1 restent acceptés jusqu'à leur réenrôlement | 3 j |
| P1-8 | SEC-05 | Identifiant par certificat pour l'application Microsoft, rotation documentée, alerte d'expiration (avant activation du connecteur) | 1 j |

## P2 — Fiabilité des collectes et des détections

| # | Constat | Correctif | Effort |
|---|---|---|---|
| P2-1 | FUN-16 | **Laboratoire AD** (voir `AD_COLLECTION_AUDIT.md` §6). Tests Pester du collecteur. `AuthenticationTypes = Secure, Signing, Sealing` explicites. Validation de `whenCreated` (UTC). Rapprochement avec un export de référence | 5 j + infra |
| P2-2 | FUN-05 | Règles sans nouvelle collecte : comptes jamais connectés (`whenCreated`), âge du mot de passe des privilégiés, délégation contrainte avec transition de protocole, `adminCount` orphelin, groupe principal imbriqué | 2 j |
| P2-3 | FUN-06 | Collecte et règles : `accountExpires` (et correction de « activé »), chiffrement réversible, DES, « ne peut pas être délégué », krbtgt, Protected Users, politique de mot de passe du domaine, `ms-DS-MachineAccountQuota` | 3 j |
| P2-4 | FUN-07 | Ajouter les groupes 516, 521, 498, 552 et 517 ; DnsAdmins par recherche du groupe portant l'ACL du conteneur `MicrosoftDNS`, ou signaler « non trouvé » ; groupes Exchange | 1 j |
| P2-5 | FUN-08 | Application et Cloud Application Admin en niveau 0 ; ajouter Directory Synchronization Accounts, Partner Tier2, Authentication Policy Admin, etc. ; respecter `directoryScopeId` | 1 j |
| P2-6 | FUN-09 | Toute condition d'accès conditionnel inconnue ou non vide rend la politique `conditional` | 0,5 j |
| P2-7 | FUN-10 | À la révocation, passer en `NOT_VERIFIABLE` les constats hybrides concernant ses identités | 0,5 j |
| P2-8 | FUN-14, FUN-15 | Clé de privilège indépendante de `assignment` pour la notion de nouveauté ; comparer le SID du domaine | 1 j |
| P2-9 | Transverse | Champ `confidence` homogène (CONFIRMED / PROBABLE / TO_INVESTIGATE) sur chaque constat ; exceptions par constat (compte de secours), datées et justifiées | 2 j |
| P2-10 | Tests | Matrice positif / négatif / limite / manquant / incohérent pour les 30 règles (`DETECTION_ENGINE_AUDIT.md` §4) | 3 j |

**Phases AD ultérieures**, à décider produit : ordinateurs, ACL et DCSync, GPO, relations de confiance, ADCS. C'est un changement de périmètre, pas une correction. Chaque famille demande une collecte, des permissions à documenter et un passage en laboratoire.

## P3 — Performance, qualité et maintenabilité

| # | Constat | Correctif | Effort |
|---|---|---|---|
| P3-1 | PERF-01 | Mises à jour par lots ; routes HTTP en 202 avec analyse en file ; banc de charge sur 10 000 et 100 000 identités synthétiques | 2 j |
| P3-2 | PERF-03 | Collecteur en JSON Lines, lecture en flux côté Node | 1,5 j |
| P3-3 | FUN-11, FUN-13 | Idempotence d'ouverture et de clôture ; module vérifié avant de consommer le jeton | 1 j |
| P3-4 | SEC-07 | Liste d'autorisation des permissions Graph ; refus si la lecture échoue | 0,5 j |
| P3-5 | CI | `npm audit` / OSV, Semgrep, détection de secrets (gitleaks), smoke Sentinel en CI sur une base jetable | 1,5 j |
| P3-6 | SEC-10 | Sauvegardes chiffrées et déportées | 0,5 j (opérations) |

## P4 — Améliorations

- SEC-09 : DPAPI pour le secret de l'agent ; chemin absolu de PowerShell ; paquet agent signé avec empreinte publiée.
- FUN-18 : étape du run visible ; alerte en cas de `RUN_TIMED_OUT` répété.
- PERF-04 et PERF-06 : petites optimisations ; `pg_trgm`.
- RLS PostgreSQL sur les tables `sentinel_*`, en défense en profondeur.

## Ordre conseillé

1. P0-3 (indépendant, opérations).
2. P0-1 et P0-2.
3. P1-2, P1-1 et P1-3 : la vérité des résultats.
4. P1-4 et P1-6.
5. P1-5.
6. P1-7 et P1-8.
7. P2-1 (laboratoire), **avant** toute levée de l'étiquette « Bêta » sur la partie AD.
8. Le reste du P2.
9. P3, puis P4.

**Estimation totale :** P0 + P1 ≈ 18 jours ; P2 ≈ 19 jours, hors mise en place du laboratoire.
