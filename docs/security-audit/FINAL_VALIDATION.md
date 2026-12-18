# Humely Sentinel — État de validation

**Mise à jour : 2026-12-16, fin des lots P0, P1 et P2 (hors laboratoire AD).** Le code est modifié dans l'arbre de travail : rien n'est commité, rien n'est déployé, la production (`api/dist`, services systemd) n'a pas été touchée.

Légende de vérification :
- **E-iso** : vérifié par exécution dans l'environnement isolé (API réelle + Postgres jetable + simulateur Microsoft, voir `TEST_COVERAGE.md` §1) ;
- **E** : vérifié par exécution de tests unitaires ou de sondes ;
- **C** : vérifié par lecture de code ;
- **NV** : non vérifiable ici (pas de Windows, pas d'AD, pas de tenant réel).

## Lots P0 et P1

| ID | Sév. | Titre | État | Vérification de la correction |
|---|---|---|---|---|
| SEC-01 | CRITICAL | Callback de consentement Entra forgeable | **Corrigé** | **E-iso**. Attaque reproduite avant (`evidence/sec01-forged-consent.mjs`, exit 1), refusée après (exit 0). Smoke : 6 cas négatifs (code inventé, autre tenant, nonce rejoué, PKCE faux, non-administrateur, annulation), rejeu des deux `state`. 16 + 7 + 7 tests unitaires. **Reste NV : parcours avec le vrai Microsoft** |
| SEC-08 | LOW | Oracle d'énumération des clients | **Corrigé** | **E-iso**. L'ouverture répond 201 pour un tenant relié ailleurs ; `TENANT_ALREADY_LINKED` n'est dit qu'à un administrateur prouvé |
| SEC-11 | INFO | Même défaut dans l'import d'annuaire | **Corrigé** | **E** (module partagé `microsoft-admin-proof.ts`, tests du client). **Pas de simulateur pour l'import : parcours non exécuté de bout en bout.** Nouvelle permission requise : `RoleManagement.Read.Directory` |
| SEC-02 | HIGH | API en root | **Corrigé, appliqué en production le 2026-12-16** | API sous l'utilisateur système `humely`, depuis `/opt/humely`, unité durcie (`systemd-analyze security` : 3.0 OK). Bac à sable : écriture limitée à `public/uploads`, `storage` et `backups` ; `/root` masqué. Santé 200 en direct et via HTTPS, statiques et images servis, `pg_dump` fonctionnel. Coupure : 1 min 17 s. Détail : `ops/SEC-02-RUNBOOK.md`. **Reste : `humely-web` tourne toujours en root depuis `/root/Humely/web`** |
| SEC-03 | MEDIUM | Secret d'agent symétrique | **Corrigé** (nouveaux agents) | **E-iso**. Enrôlement Ed25519, aucun secret renvoyé ni stocké. Enrôlement sans clé refusé, sans brûler le jeton. Signature par une autre clé refusée. Agent HMAC déjà enrôlé : toujours accepté (200), mauvais secret refusé (401). Les secrets HMAC existants restent en base jusqu'au réenrôlement |
| SEC-04 | MEDIUM | Déni de service par le volume | **Corrigé en partie** | **E-iso** : plafonds de 20 connexions AD par organisation et de 10 agents par connexion. **E** : plafonds d'octets (120 Mo par run, 250 Mo en attente par organisation), testés en unitaire seulement. Lecture des lots paginée. **Non fait : worker dans un processus séparé** (voir plus bas) |
| SEC-05 | MEDIUM | Secret unique de l'application Microsoft | **Corrigé** (option) | **E-iso** : avec un certificat et **aucun secret**, smoke 185/185, 40 assertions vérifiées cryptographiquement par le simulateur, 0 refusée, 0 secret reçu. Le secret reste accepté si aucun certificat n'est configuré : **le passage au certificat est une action d'exploitation** |
| SEC-06 | MEDIUM | Lots orphelins, conservation | **Corrigé** | **E-iso** : lots effacés à l'expiration et à la déconnexion (vérifié dans la base). **C** : purge nocturne (lots, runs, historiques d'événements), non déclenchable à la demande |
| FUN-01 | HIGH | Membres sensibles non résolus perdus | **Corrigé** (côté serveur) / **NV** (PowerShell) | **E-iso** : un ordinateur et un membre illisible dans Domain Admins font passer les groupes à PARTIAL, même si l'agent dit le contraire, et produisent le constat `AD_PRIV_NON_USER_MEMBERS`. **E** : normalisation de l'agent. **Collecteur PowerShell modifié mais jamais exécuté** |
| FUN-02 | HIGH | Posture verte sur un AD dangereux | **Corrigé** | **E** : la sonde `verify-posture.ts` donne `INCOMPLETE` (avant : `NO_MAJOR_RISK_DETECTED`), avec un test de non-régression. Interface : encadré « Périmètre Active Directory partiel ». Carte marketing AD précisée |
| FUN-03 | MEDIUM | UAC illisible lue comme « actif sans risque » | **Corrigé** | **E** : sondes A1 et A2 (avant : compte retenu, collecte complète ; après : compte ignoré, collecte incomplète). Défaut aussi trouvé côté Node : `Number(null)` vaut `0` (FUN-19). Toute UAC sans bit de type de compte est refusée |
| FUN-04 | MEDIUM | Plafond de 30 min, course avec le balayage | **Corrigé** | **E-iso** : run ouvert depuis 2 h mais actif → pas expiré ; silencieux depuis 2 h → expiré ; clôture tardive → 404, sans réécriture. **E** : l'agent collecte avant d'ouvrir le run, délai du collecteur réglable (5 à 240 min). Migration `0117` |
| FUN-12 | LOW | Déconnexion pendant une collecte | **Corrigé** | **E-iso** (run → `FAILED/CONNECTION_REVOKED`). **C** : verrou de la connexion dans la transaction de stockage, clôture unique |
| FUN-13 | LOW | Jeton consommé avant le contrôle du module | **Corrigé** | **E-iso** : une tentative refusée ne brûle pas le jeton |
| FUN-17 | LOW | Test sur une entrée impossible | **Corrigé** | **E** : le test couvre `null`, `0`, chaînes, négatifs et décimaux |

## Défauts trouvés pendant la remédiation (corrigés)

| ID | Sév. | Description | Vérification |
|---|---|---|---|
| FUN-19 | MEDIUM | `normalize.mjs` : `Number(null)` donne `0`, donc un `null` émis par un collecteur corrigé aurait **aussi** été lu comme « compte actif sans indicateur » | **E** (agent, 26/26) |
| FUN-20 | MEDIUM | Import d'annuaire : la consommation du `state` OAuth ne filtrait pas le fournisseur : un `state` Sentinel ou Google pouvait être consommé par ce callback | **C** + types |
| FUN-21 | MEDIUM | Import d'annuaire : le DTO du callback refusait `error_description` et `scope` (liste blanche stricte). Un refus réel de Microsoft aurait donné un 400 JSON au lieu d'un retour à l'application | **C** + types |

## Lot P2 — fiabilité des collectes et des détections

| ID | Sév. | Titre | État | Vérification |
|---|---|---|---|---|
| FUN-05 | MEDIUM | Signaux collectés non exploités | **Corrigé** | **E** : sondes P3 et P4 (avant : 0 constat ; après : `AD_NEVER_LOGGED_ON`, `AD_CONSTRAINED_DELEGATION`, `AD_ADMINCOUNT_ORPHAN`, `AD_PRIV_OLD_PASSWORD`, groupe principal imbriqué résolu). Tests positif, négatif, limite et donnée manquante |
| FUN-06 | MEDIUM | Données AD non collectées | **Corrigé en partie** | **E** : expiration des comptes (un compte expiré n'est plus « actif »), chiffrement réversible, DES, « ne peut pas être délégué », Protected Users, krbtgt (`AD_KRBTGT_PASSWORD_OLD`), politique de mots de passe du domaine, `ms-DS-MachineAccountQuota`. Un agent ancien donne « indéterminé », jamais « satisfaisant ». **Restent hors périmètre :** ordinateurs, ACL et DCSync, GPO, relations d'approbation, ADCS, LAPS, RC4, politiques à grain fin (affichés comme non couverts). **Collecteur : syntaxe validée par l'analyseur PowerShell officiel (0 erreur), jamais exécuté sur un domaine** |
| FUN-07 | MEDIUM | Catalogue de groupes incomplet | **Corrigé** | **E** : Domain Controllers, RODC, Cert Publishers, Replicator, groupes Exchange, Protected Users (lu pour ses membres, jamais comme privilège). Les ordinateurs dans les groupes de contrôleurs ne sont pas une anomalie. DnsAdmins et les groupes Exchange restent cherchés par nom (limite documentée) |
| FUN-08 | MEDIUM | Niveaux des rôles Entra | **Corrigé** | **E** : sonde P2. Application et Cloud Application Administrator en niveau 0, 8 rôles ajoutés (identifiants vérifiés sur la référence Microsoft le 2026-12-16), rôle limité à une unité administrative plafonné au niveau 1 et signalé |
| FUN-09 | MEDIUM | Conditions d'accès conditionnel ignorées | **Corrigé** | **E** : sonde P5 (avant : `ALL_USERS_ALL_APPS` ; après : `PARTIAL`). Toute condition inconnue rend la politique conditionnelle, y compris une condition future ; les valeurs vides de Graph ne comptent pas |
| FUN-10 | LOW | Constats hybrides bloqués | **Corrigé** | **E** : sonde P6 (avant : laissé ouvert ; après : non vérifiable) |
| FUN-14 | LOW | Faux « nouveau membre » | **Corrigé** | **E-iso** : un membre qui passe de direct à imbriqué n'est pas signalé |
| FUN-15 | LOW | Domaine identifié par le seul nom DNS | **Corrigé** | **E-iso** : même nom, autre SID → `DOMAIN_MISMATCH` |
| P2-9 | — | Confiance et exceptions | **Fait** | **E-iso** (`evidence/verify-exceptions.mjs`, 13/13) : confiance CONFIRMÉ / PROBABLE / À INVESTIGUER sur chaque constat ; exception justifiée (10 caractères au moins), datée (un an au plus), attribuée, auditée, réservée à `sentinel.admin`. Pendant l'exception, le constat reste visible mais ne compte plus (indicateurs, posture, recommandations) ; une autre organisation ne peut pas y toucher. Migration `0119` |
| P2-10 | — | Tests par règle | **Fait** | Toutes les règles ont au moins un test direct (avant : 4 n'en avaient aucun). Moteur : 184 tests |
| FUN-16 | INFO | Collecteur jamais exécuté | **Ouvert** | **NV**. Syntaxe validée ; exécution réelle en attente du laboratoire (P2-1) |

Version des règles relevée là où leur sens a changé : `AD_INACTIVE` v2, `AD_PRIV_INACTIVE` v2, `ENTRA_PRIV_CA_EXCLUDED` v2, `ENTRA_CA_NO_MFA_POLICY` v2.

## Lot P3 — performance, qualité, maintenabilité

| ID | Titre | État | Vérification |
|---|---|---|---|
| SEC-07 | Garde « lecture seule » par liste de refus | **Corrigé** | **E** : liste d'autorisation. Les 6 permissions d'écriture sans « Write » dans leur nom sont refusées, de même qu'une permission de lecture en trop (`UNEXPECTED_PERMISSION`). Un jeton illisible fait échouer la collecte au lieu de sauter le contrôle |
| FUN-11 | Ouverture et clôture de run non idempotentes | **Corrigé** | **E-iso** : réouverture par le même agent → l'ancien run devient `AGENT_RESTARTED`, son envoi est effacé, et un nouveau run s'ouvre aussitôt (avant : blocage de 30 à 90 min). Une clôture répétée après traitement est acquittée (`alreadyReceived`) au lieu d'un 404 |
| PERF-01 | Analyse ligne par ligne | **Corrigé** | **E-iso**, banc `evidence/bench-analysis.mjs` sur 20 000 comptes et 20 000 constats : réanalyse **19,2 s → 2,4 s** ; première ingestion et analyse **94 s → 16 s**. Deux causes, trouvées au profilage des requêtes : (1) une mise à jour par constat, désormais une par lot de 500 ; (2) statistiques périmées en cours de transaction, qui faisaient vérifier chaque clé étrangère par parcours complet de la table (2 ms par événement), corrigées par `ANALYZE` au-delà de 1 000 insertions. Les routes de réglage restent synchrones (2,4 s à ce volume) |
| PERF-02 / P1-5 | Worker dans le processus API | **Corrigé (option)** | **E-iso** : `SENTINEL_WORKER=external` + processus `dist/sentinel/sentinel-worker.main` (module réduit à Sentinel : aucune autre file, tâche planifiée ou initialisation). Smoke 189/189 dans ce mode. Preuve : worker arrêté → collecte restée `RUNNING/RECEIVED` ; worker relancé → `SUCCEEDED` en moins de 10 s. Mode par défaut inchangé |
| SEC-04 (complément) | Coût du contrôle de quota | **Corrigé** | Le quota introduit en P1 relisait et sérialisait tout l'inventaire en attente à chaque lot (coût quadratique, 6 s cumulées sur 20 000 comptes). La taille est maintenant stockée à l'écriture (migration `0120`) ; la requête a disparu des requêtes lentes |
| PERF-03 | Collecteur monolithique | **Corrigé** | **E** : le collecteur écrit une ligne JSON par objet au fil de la lecture, sans garder les comptes en mémoire ; l'agent accepte les deux formats et refuse une sortie interrompue (sans ligne de clôture). Script validé par l'analyseur PowerShell, **jamais exécuté sur un domaine** |
| P3-5 | Pas de CI | **Préparé** | `.github/workflows/ci.yml` : types, lint et tests API, web et agent ; analyse du collecteur ; smoke Sentinel et sondes dans l'environnement isolé, avec et sans worker ; gitleaks (historique propre avec `.gitleaks.toml`, vérifié localement) ; `npm audit` niveau élevé ; Semgrep (non bloquant au départ). **Jamais exécutée sur GitHub** : elle n'existe qu'en local tant que rien n'est commité. À prévoir : le job web échouera sur les deux échecs i18n et sur l'erreur de lint connue tant qu'ils ne sont pas corrigés |
| SEC-12 | Build de dev suivi par git | **Constat nouveau, LOW** | Voir `SECURITY_FINDINGS.md` |
| SEC-10 | Sauvegardes non chiffrées | **Prêt, non activé** | Chiffrement CMS AES-256-GCM pour un certificat dont la clé privée reste hors du serveur : script de sauvegarde (aucun fichier en clair, refus si chiffrement exigé sans certificat, aucun fichier partiel en cas d'échec) et script de chiffrement des sauvegardes existantes (contrôle du destinataire avant suppression, jamais de double chiffrement). Tous ces cas testés avec un certificat jetable, puis supprimé. Activation dès réception de votre certificat : `ops/SEC-10-BACKUP-ENCRYPTION.md`. Reste ensuite : une copie hors du serveur |
| P3-3, P3-4 | Idempotence et liste d'autorisation | Faits (FUN-11, SEC-07) | |

## Déploiement

**API déployée le 2026-12-16 à 20:35** (`ops/DEPLOY-P0-P3.md`) :
- migrations 0117 à 0120 appliquées ;
- nouveau build sous `humely` ;
- worker Sentinel séparé actif.

**Site web basculé le 2026-12-16 à 20:38** : nouveau build sous `humely`. **Plus aucun service Humely ne tourne en root.** Sauvegarde de la base prise avant : `/root/backups-prod/humely-before-sentinel-p3-20261216T201927.dump`. La production sert toujours le code du 16 décembre au matin, P0 à P3 non inclus ; seul SEC-02 (API hors de `root`) y est appliqué.

## Lot P4 — améliorations

| ID | Titre | État | Vérification |
|---|---|---|---|
| SEC-09 | Secret de l'agent en clair, PowerShell via le PATH | **Corrigé** (code) / **NV** (Windows) | PowerShell appelé par son chemin système absolu. Clé privée chiffrée par DPAPI (portée du compte de l'agent) dès l'enrôlement, **avant** de consommer le jeton ; elle passe par l'entrée standard, jamais en argument. L'agent refuse de démarrer si le fichier d'identifiants est lisible par Everyone, Users, Authenticated Users ou Domain Users (contrôle par SID, insensible à la langue), ou, hors Windows, s'il n'est pas en 600. **E** : 3 tests de l'agent, scripts PowerShell validés par l'analyseur officiel ; parcours réel de la ligne de commande (enrôlement, contact, collecte, refus d'un fichier en 644) exécuté sous Linux. **DPAPI elle-même n'a jamais tourné** : elle n'existe que sous Windows. Le paquet reçoit un `SHA256SUMS` (`npm run checksums`, 10 fichiers vérifiés) à publier à part. La signature Authenticode attend un certificat de signature de code |
| FUN-18 | Étape du run invisible | **Corrigé** | **E** : l'étape et l'heure de dernière activité d'un run en cours s'affichent. **E-iso** (`evidence/verify-lost-runs.mjs`, 4/4) : une alerte unique à la 3ᵉ collecte perdue d'affilée (« plus aucune collecte n'aboutit »), aucune à la 4ᵉ, plus une erreur dans les journaux pour l'exploitation |
| PERF-04 | Motifs quadratiques | **Corrigé** | Trois boucles en O(n²) ramenées en O(n) ; résultats identiques (moteur 197/197) |
| PERF-06 | Recherche sans index | **Corrigé** | **E-iso** sur 200 000 comptes : recherche **125 ms → 0,7 ms** (parcours de table → index trigramme). Migration `0121` ; `pg_trgm` déjà installé en production |
| Défaut nouveau | Collecteur : JSON multi-ligne lu comme du JSON Lines | **Corrigé** | Introduit par PERF-03 (P3), trouvé par l'exécution réelle de la ligne de commande : un jeu de données sur plusieurs lignes était refusé. Jamais en production, où seule l'API est déployée. Test ajouté |
| RLS | Row Level Security PostgreSQL | **Non fait, décision motivée** | Voir ci-dessous |

**Déployé en production le 2026-12-16 à 21:20** :
- migration 0121 appliquée ;
- API et worker sur le build P4, à 21:19 ;
- web reconstruit, à 21:20 ;
- vérifications en HTTPS : toutes les pages répondent 200.

Le paquet de l'agent n'est pas « déployé » au sens serveur : il sera installé chez les clients en 1.1.0.

### Pourquoi pas de RLS maintenant

Le RLS ne protège que si chaque requête porte l'organisation dans sa session. Or :
1. L'API se connecte avec le **propriétaire** des tables : le RLS ne s'applique pas sans `FORCE ROW LEVEL SECURITY`.
2. Une fois forcé, chaque requête Sentinel (environ 70, plus les tâches inter-organisations : balayage, collectes quotidiennes, conservation) doit tourner dans une transaction qui fixe `set_config('humely.organization_id', …, true)`. Avec un pool de connexions, une requête oubliée renverrait **zéro ligne sans erreur** : de fausses « absences de risque », précisément ce que Sentinel s'interdit.

La protection actuelle est vérifiée : filtre explicite sur chaque requête et clés étrangères composites. Le RLS mérite un chantier à lui :
- un rôle de base dédié, non propriétaire ;
- un utilitaire `withOrganization(orgId, tx => …)` ;
- des politiques `FORCE` ;
- des tests qui échouent si une requête sort de cet utilitaire.

Estimation : 3 à 5 jours, pour toute la plateforme plutôt que pour Sentinel seul.

## Écarts avec le plan validé

1. **SEC-02 appliqué le 2026-12-16** après l'accord du propriétaire (aucun utilisateur connecté). `humely-web` reste à migrer de la même façon.
2. **Worker séparé (P1-5) non fait** : l'API est un `AppModule` unique qui enregistre toutes les tâches planifiées. Un second processus les exécuterait en double (campagnes, conservation, collectes). Il faut d'abord rendre ces tâches conditionnelles par rôle de processus, ce qui sort du périmètre Sentinel. Reporté en P3, avec cette justification. Les quotas et la lecture paginée réduisent le risque immédiat, sans le supprimer.
3. **SEC-03 côté données existantes** : les secrets HMAC d'agents déjà enrôlés restent chiffrés en base jusqu'à leur réenrôlement. Une révocation suivie d'un réenrôlement par agent fait disparaître le dernier.

## Échecs de tests préexistants, hors périmètre

| Test | Cause | Preuve |
|---|---|---|
| `api/src/common/cors-origins.spec.ts` (1 test) | La config Jest charge `api/.env` (`setupFiles: dotenv/config`), qui définit `CORS_ORIGINS` en production ; le test suppose la variable absente | Passe (3/3) sans ce `.env` |
| `web/src/lib/i18n/coverage.test.ts` (2 tests) | 41 textes des pages d'authentification sans anglais, 10 entrées anglaises orphelines | Aucun ne vient de Sentinel ni de l'intégration Microsoft. Mes 11 textes ajoutés ou remplacés sont couverts |

## Ce qui reste non vérifiable sans infrastructure

- Collecteur PowerShell (FUN-01, FUN-03, FUN-16) : il faut un laboratoire AD (`AD_COLLECTION_AUDIT.md` §6).
- Parcours Microsoft réel : écran de connexion, `id_token` réel, `roleAssignments` réel, assertion par certificat acceptée par Entra. Il faut un tenant de développement Microsoft 365.
