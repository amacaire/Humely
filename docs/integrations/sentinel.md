# Humely Sentinel

Posture de sécurité des identités d'une organisation : Microsoft 365 / Entra ID, Active Directory local, environnements hybrides. **Lecture seule** : aucune remédiation automatique, aucune permission d'écriture, aucune commande vers un agent.

Voir aussi : [agent AD](sentinel-ad-agent.md), [données et conservation](../security/sentinel-data.md).

## État de validation

| Élément | État |
|---|---|
| Moteur, API, interface, isolation multi-tenant | Testés (Jest, smoke HTTP, navigateur) sur base de dev |
| Connecteur Microsoft | Testé contre `api/test/mock-graph-server.mjs` uniquement. **Jamais exécuté sur un vrai tenant.** Endpoints et permissions relevés dans la documentation Microsoft |
| Agent AD, cœur | Testé, y compris contre l'API réelle, avec un fichier de données synthétiques ; depuis 1.2.0, livré en exécutable Windows autonome (sans Node.js), dont la version Linux de test est vérifiée de bout en bout (`docs/integrations/sentinel-ad-agent.md`) |
| Agent AD, partie Windows | **Jamais exécutée sous Windows** : exécutable, DPAPI, ACL, tâche planifiée, `install.ps1`. Collecteur PowerShell validé par l'analyseur, jamais exécuté sur un domaine. À valider sur un domaine de test avant tout usage |

## Architecture

```
web /sentinel/*  ──►  SentinelController (JWT + permissions + module SENTINEL)
                              │
       SentinelQueryService (lectures)   SentinelConnectionsService (consentement, révocation)
                              │
agent ──HTTPS sortant, signé──► SentinelAgentController ─► SentinelAgentService ─┐
Microsoft Graph ◄── GET ── EntraGraphClient ◄── entra-collector ◄────────────────┤
                                                                                 ▼
                       SentinelSyncService (une collecte : stocker ce qui a été vu)
                                                                                 ▼
                       SentinelAnalysisService ─► engine/ (pur, sans base ni réseau)
                         correlation → rules + evaluate → lifecycle → metrics
```

File BullMQ `sentinel` (repli local sans Redis). Une tâche nomme son organisation, et la collecte est relue dans cette organisation avant de démarrer. Une seule collecte vivante par connexion, garantie par un index unique partiel. Une collecte perdue finit `RUN_TIMED_OUT` après 30 minutes. Tâches planifiées : collecte Microsoft quotidienne, reprise horaire, analyse et conservation quotidiennes.

| Fichier (`api/src/sentinel/`) | Rôle |
|---|---|
| `engine/rules.ts` | Catalogue des contrôles, versionnés |
| `engine/evaluate.ts` | Décide si un contrôle peut s'exécuter et conclure |
| `engine/lifecycle.ts` | Transitions des constats |
| `engine/metrics.ts` | Tous les indicateurs et leurs formules |
| `engine/correlation.ts` | Rapprochement cloud / local |
| `engine/ca-analysis.ts` | Lecture de l'accès conditionnel |
| `engine/ad-protocol.ts` | Protocole agent v1 : validation, signature, résolution des groupes imbriqués |
| `engine/recommendations.ts` | Catalogue des recommandations et ordre de traitement |
| `connectors/` | Client Graph et collecte Microsoft |

## Worker séparé (PERF-02)

Par défaut, les collectes et les analyses tournent dans le processus de l'API. Avec Redis, elles peuvent tourner dans un processus à part, qui charge Sentinel seul et a sa propre limite mémoire :
- API : `SENTINEL_WORKER=external` (elle ne fait plus que mettre en file) ;
- worker : `node dist/sentinel/sentinel-worker.main`, même environnement que l'API ; unité prête dans `docs/security-audit/ops/humely-sentinel-worker.service`.

Sans worker en marche, les collectes attendent en file et finissent par expirer (`RUN_TIMED_OUT`) : rien n'est perdu en silence.

## Statuts

| Statut d'un contrôle | Sens |
|---|---|
| `RISK` | Au moins un cas observé |
| `PASS` | Aucun cas sur des données complètes et récentes. Pas une preuve de sécurité |
| `NOT_VERIFIABLE` | Permission, licence ou source insuffisante |
| `INSUFFICIENT_DATA` | Collecte partielle, ou comptes indéterminés |
| `NOT_RUN` | Données jamais collectées |
| `STALE` | Données plus anciennes que le délai réglé |
| `COLLECTION_ERROR` | Dernière collecte en échec |

Un constat passe à `RESOLVED` seulement si le contrôle a conclu sur des données complètes et a pu décider pour ce sujet. Une limite durable le rend `NOT_VERIFIABLE`. Une erreur, une donnée obsolète ou une collecte partielle le laissent tel quel.

La liste des contrôles et leurs limites sont exposées par `GET /sentinel/rules` et affichées dans chaque constat.

## Indicateurs

Formules et populations dans `METRIC_DEFINITIONS` (`engine/metrics.ts`), affichées sur la vue d'ensemble. Le taux MFA a pour dénominateur les comptes cloud actifs dont l'état est connu ; il vaut `null` si le rapport est illisible, et les comptes AD n'y entrent pas. L'ordre des recommandations est une heuristique documentée, pas un score de risque validé.

## Permissions Humely

| Permission | Accès | Par défaut |
|---|---|---|
| `sentinel.view` | Lecture | OWNER, ADMIN |
| `sentinel.export` | Export CSV | OWNER, ADMIN |
| `sentinel.recommendations.manage` | Statut des recommandations | OWNER, ADMIN |
| `sentinel.connections.manage` | Connecter, collecter, enrôler, révoquer | OWNER, ADMIN |
| `sentinel.admin` | Réglages, décisions de corrélation, effacement | OWNER |

Un ANALYST n'a rien par défaut. Le module `SENTINEL` est verrouillable par organisation depuis la console d'administration ; les offres `essentiel` et `pro` et l'essai l'incluent, pas `academie`. **Ce rattachement commercial reste à confirmer.**

## Configuration Microsoft (action manuelle)

Dans le centre d'administration Entra du compte Humely :

1. *App registrations* → *New registration*, nom « Humely Sentinel », *Multitenant*. Application distincte de celle de l'import d'annuaire.
2. *Redirect URI* (Web) : `https://<api>/api/v1/sentinel/connections/microsoft/callback`.
3. *API permissions* → *Microsoft Graph* → **Application permissions** :

| Permission | Pour |
|---|---|
| `User.Read.All` | Inventaire, attributs de synchronisation |
| `AuditLog.Read.All` | `userRegistrationDetails`, `signInActivity` |
| `RoleManagement.Read.Directory` | Rôles attribués, planifiés et éligibles |
| `Policy.Read.All` | Accès conditionnel, sécurité par défaut |
| `GroupMember.ReadBasic.All` | Membres des groupes cités par une politique ou portant un rôle |
| `Organization.Read.All` | Nom de l'annuaire |

4. *Certificates & secrets* : **de préférence un certificat** (RSA). Déposer le certificat dans Entra ; donner à l'API les chemins du certificat et de sa clé privée dans `SENTINEL_MICROSOFT_CERTIFICATE_PATH` et `SENTINEL_MICROSOFT_PRIVATE_KEY_PATH` (fichiers lisibles par l'API seule). Humely signe alors une assertion valable 5 minutes par demande de jeton (SEC-05). Un certificat et une clé qui ne vont pas ensemble sont refusés au démarrage. À défaut, un secret dans `SENTINEL_MICROSOFT_CLIENT_SECRET`. Prévoir le renouvellement dans les deux cas.
5. *API permissions* → *Microsoft Graph* → **Delegated permissions** : `openid` et `profile` (connexion de l'administrateur, voir ci-dessous). Aucune autre permission déléguée.
6. Renseigner `SENTINEL_MICROSOFT_CLIENT_ID`, et `SENTINEL_MICROSOFT_REDIRECT_URI` si besoin (`api/.env.example`).

Aucune permission ne doit contenir `Write` : Sentinel refuse un jeton qui en porte une. Les permissions réellement accordées sont lues dans le jeton, pas supposées.

### Preuve d'administration (correctif SEC-01)

Le retour du consentement ne prouve rien : ses paramètres `tenant` et `admin_consent` viennent du navigateur, et un jeton applicatif s'obtient pour tout tenant ayant un jour consenti. La connexion se fait donc en trois temps, tous sur la même *Redirect URI* :

1. **Consentement administrateur** (`/adminconsent`), comme avant.
2. **Connexion de l'administrateur** au tenant saisi : code d'autorisation, PKCE S256, `nonce`. Le vérificateur PKCE et le `nonce` sont dérivés du `state` à usage unique par HMAC avec `AUTH_SECRET` : rien de plus n'est stocké, et intercepter la redirection ne suffit pas à les recalculer.
3. **Vérification** :
   - L'`id_token` reçu directement du point de jeton doit porter `tid` égal au tenant saisi, l'émetteur `https://login.microsoftonline.com/<tid>/v2.0`, `aud` égal à l'application, le bon `nonce`, et être en cours de validité. La signature n'est pas vérifiée : OIDC Core §3.1.3.7 l'autorise pour un jeton reçu directement en TLS en échange du code.
   - Avec le jeton applicatif, l'annuaire doit montrer cette personne **administrateur général ou administrateur de rôle privilégié**, actif et sur tout le tenant, directement ou par un groupe. Ce sont les seuls rôles qui peuvent accorder ces permissions.
   - Ensuite seulement, le tenant est relié. Un tenant déjà relié à une autre organisation n'est signalé qu'à ce moment, et seulement à un administrateur prouvé de ce tenant : la saisie d'un identifiant ne révèle plus qui utilise Sentinel (SEC-08).

**Conséquence :** sans `RoleManagement.Read.Directory`, personne ne peut être prouvé administrateur, et la connexion est refusée (`ADMIN_PROOF_UNAVAILABLE`). Elle n'est jamais présumée. Chaque refus est journalisé avec sa raison (`TENANT`, `NONCE`, `NOT_TENANT_ADMIN`, etc.), sans jeton.

**Validation :** simulateur uniquement (`api/test/mock-graph-server.mjs` et smoke `testSentinel`). Le parcours réel (écran de connexion Microsoft, émission de l'`id_token`, `roleAssignments` sur un vrai tenant) est **à valider sur un tenant de développement Microsoft 365 avant l'activation en production**.

### Limites Microsoft à vérifier sur un vrai tenant

- Licences : l'accès conditionnel et `signInActivity` demandent généralement Entra ID P1, les rôles éligibles P2. Le code reconnaît le refus de licence à ses codes et messages d'erreur ; **cette détection n'a été exercée que sur le simulateur** et sera peut-être à ajuster. Un refus non reconnu reste lisible comme `DENIED`, jamais comme un succès.
- Le rapport `userRegistrationDetails` ne couvre pas les comptes désactivés : ils sont `UNKNOWN`.
- Les rôles personnalisés et la MFA « par utilisateur » héritée ne sont pas évalués.
- Accès conditionnel : c'est une lecture de configuration. Elle ne dit pas ce qui se passe à chaque connexion. Seuls les rôles, utilisateurs et groupes sont résolus ; les autres conditions marquent la politique comme partielle.
- Les groupes à membres masqués (`Member.Read.Hidden`) peuvent être lus incomplètement.

### Déconnecter

« Déconnecter » arrête toute collecte. Le consentement vit chez le client : il le retire dans Entra (*Enterprise applications* → Humely Sentinel → *Delete*). Après cela, une collecte éventuelle échoue et le dit.

## Corrélation hybride

| Statut | Quand | Effet |
|---|---|---|
| Confirmée | Ancre de synchronisation (`onPremisesImmutableId` = `objectGUID`) ou SID, ou décision d'un administrateur | Une seule personne dans les compteurs ; même risque compté une fois, les deux constats restent |
| Probable | Même UPN sur un compte synchronisé | Deux comptes séparés |
| Ambiguë | Identifiants contradictoires, plusieurs candidats, UPN identique sur un compte non synchronisé | Deux comptes séparés, un constat |
| Non corrélée | Compte synchronisé depuis un domaine collecté, sans correspondant | Un constat. Domaine non collecté : hors périmètre, aucun constat |

Une ancre personnalisée (`ms-DS-ConsistencyGuid` autre que l'`objectGUID`, numéro d'employé) ne se décode pas en GUID : seul le SID peut alors confirmer. Un nom d'affichage n'est jamais utilisé. Les décisions d'un administrateur sont réversibles et auditées.

## Tests

```bash
npm --prefix api test -- src/sentinel                 # moteur
(cd agents/ad-agent && npm test)                      # agent
node api/test/mock-graph-server.mjs &                 # Graph simulé, données synthétiques
# API lancée avec SENTINEL_MICROSOFT_CLIENT_ID/SECRET factices, SENTINEL_GRAPH_TEST_HOST=http://127.0.0.1:4611 et REDIS_ENABLED=false
SENTINEL_GRAPH_MOCK_URL=http://127.0.0.1:4611 node api/test/smoke.mjs   # testSentinel
```

## Migration et retour arrière

Migration `0091_sentinel` : ajoute 14 tables et la valeur d'enum `SENTINEL`, ne touche à aucune table existante. Retour arrière : `DROP TABLE` des tables `sentinel_*`. PostgreSQL ne sait pas retirer une valeur d'enum ; elle reste, inutilisée. Les permissions `sentinel.*` éventuellement accordées restent stockées et sont ignorées.
