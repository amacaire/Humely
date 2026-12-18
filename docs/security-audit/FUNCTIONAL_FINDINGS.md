# Humely Sentinel — Constats fonctionnels

> **Mise à jour du 2026-12-16 (lots P0 et P1).**
> - Corrigés : FUN-01 (côté serveur ; collecteur modifié mais non exécuté), FUN-02, FUN-03, FUN-04, FUN-12, FUN-13 et FUN-17.
> - Nouveaux défauts trouvés et corrigés pendant la remédiation : FUN-19, FUN-20 et FUN-21 (voir `FINAL_VALIDATION.md`).
> - Lot P2 réalisé : FUN-05, FUN-07, FUN-08, FUN-09, FUN-10, FUN-14 et FUN-15 corrigés ; FUN-06 corrigé en partie.
> - Restent ouverts : FUN-11 et FUN-18 (P3), FUN-16 (laboratoire AD).

Statuts de vérification : voir `SECURITY_FINDINGS.md`. Les sondes rejouables sont dans `evidence/` (voir `TEST_COVERAGE.md`).

---

## FUN-01 — Membres de groupes sensibles non résolus ignorés silencieusement (HIGH)

- **Fichier :** `agents/ad-agent/collector/Collect-AdSnapshot.ps1:159-170`.
- **Description :** pour chaque `member` d'un groupe sensible, le collecteur procède ainsi :
  - DN connu parmi les comptes collectés : le membre est ajouté ;
  - DN hors du domaine, ou principal étranger : il est compté dans `foreignMembers` ;
  - **sinon :** le collecteur cherche un *groupe* ayant ce DN. S'il n'en trouve pas, le membre est **abandonné sans compteur**.
- **Objets abandonnés :**
  - comptes **ordinateurs** : serveur Exchange ou de sauvegarde placé dans Domain Admins ou Backup Operators, compte machine ajouté par un attaquant ;
  - **comptes utilisateurs que l'identité de collecte ne peut pas lister** : une OU Tier 0 dont la lecture est retirée aux Authenticated Users. Le `member` du groupe montre le DN, mais la recherche des comptes ne renvoie pas l'objet ;
  - contacts, objets d'autres classes.

  Dans tous ces cas, `complete.groups` reste `true`.
- **Conséquence :** le contrôle le plus important du produit, « qui est administrateur », peut omettre précisément les administrateurs les mieux cachés, et le signaler comme complet. Cela viole la règle « jamais de collecte partielle présentée comme complète ».
- **Correction :**
  - compter et remonter les membres non résolus, ventilés par classe ;
  - mettre `complete.groups = false` s'il en existe un seul hors classe connue ;
  - collecter les comptes ordinateurs *membres de groupes sensibles* (`objectClass=computer`) comme sujets privilégiés.
- **Statut :** Vérifié (code). Non exécuté : aucun domaine, aucun PowerShell.

## FUN-02 — Posture verte possible sur un AD dangereux (HIGH)

- **Fichiers :** `api/src/sentinel/engine/metrics.ts:121-130`, `engine/rules.ts` (9 règles AD), `web/src/lib/sentinel.ts` (`NO_MAJOR_RISK_DETECTED`), page marketing `produits/sentinel` (« jamais un faux "tout va bien" »).
- **Preuve :** voir `evidence/verify-posture.ts`. Domaine sur données complètes et fraîches : krbtgt avec mot de passe vieux de 10 ans, Domain Admin avec mot de passe vieux de 9 ans (sans l'indicateur « n'expire jamais »). Résultat :
  - **0 constat** ;
  - 12 contrôles `PASS` ;
  - posture `NO_MAJOR_RISK_DETECTED`.

  Aucune des expositions AD classiques n'entre en compte :

  | Exposition AD classique | Pris en compte ? |
  |---|---|
  | Droits DCSync | Non |
  | Délégation non contrainte sur ordinateur | Non |
  | GPO modifiables | Non |
  | Relations de confiance sans filtrage SID | Non |
  | Politique de mot de passe faible | Non |
  | ADCS | Non |
- **Cause racine :** la posture se calcule comme « aucun constat élevé ET tous les contrôles exécutés ont conclu ». Le périmètre AD couvert est étroit, et rien dans la posture ne le reflète.
- **Correction :**
  - pour toute connexion AD, plafonner la posture à `INCOMPLETE`, avec un libellé « Périmètre AD partiel : comptes et groupes uniquement », tant que les familles de contrôles manquantes (FUN-06) ne sont pas couvertes ;
  - lister ces familles dans l'interface, sur la vue d'ensemble ;
  - aligner la page marketing.
- **Statut :** **Vérifié (exécution).**

## FUN-03 — UAC illisible traitée comme « compte activé sans risque » ; complétude des comptes codée en dur (MEDIUM)

- **Fichiers :** `Collect-AdSnapshot.ps1:54`, `:84` ; `agents/ad-agent/src/normalize.mjs:41-43`.
- **Description :**
  - `[int](Get-Value $p 'userAccountControl')` vaut `0` si l'attribut est absent, car en PowerShell `[int]$null` donne `0`. Le garde-fou de `normalizeUser` (« sans indicateurs, le compte est ignoré ») ne se déclenche donc **jamais** : il ne voit qu'un `0` valide.
  - `$completeUsers` est initialisé à `$true` et **jamais** modifié.
- **Preuve :** `evidence/verify-agent.mjs`, sondes A1 et A2. Avec UAC = 0, le compte n'est pas ignoré : il est `enabled: true`, sans indicateur, et le snapshot reste `{ users: true, groups: true }`.
- **Correction :**
  - émettre `$null` quand l'attribut est absent ;
  - compter les attributs obligatoires manquants ;
  - fixer `complete.users = false` en conséquence.
- **Statut :** Vérifié (exécution côté Node, sémantique PowerShell documentée).

## FUN-04 — Délais de collecte : plafond de 30 min et course avec le balayage (MEDIUM)

- **Fichiers :** `agents/ad-agent/src/collector.mjs:26` (`timeout: 30 min`) ; `src/agent.mjs:12-15` (le run est ouvert **avant** la collecte) ; `api/src/sentinel/sentinel-sync.service.ts:19`, `:94-104` (`createdAt` + 30 min, sans regarder `stage`) ; `sentinel-queue.service.ts:75` (balayage à `:05` chaque heure).
- **Description :**
  1. **Plafond de collecte.** Un domaine dont la collecte PowerShell dépasse 30 min échoue toujours (`COLLECTOR_FAILED`), sans réglage possible. C'est plausible sur les grands domaines : `ConvertTo-Json` de PowerShell 5.1 est lent et gourmand en mémoire (non mesuré).
  2. **Délai effectif d'un run.** Il est compris entre 30 et 90 min selon l'heure de départ par rapport au balayage. Le traitement serveur (`RECEIVED` puis `PROCESSING`, `STORING`, analyse) entre dans ce délai.
  3. **Course.** Le balayage peut appeler `finish(FAILED, RUN_TIMED_OUT)` pendant que `processAgentRun` stocke encore. Celui-ci appelle ensuite `finish(SUCCEEDED)`. Conséquences : deux analyses, une notification d'échec envoyée à tort, un statut de run réécrit, et des lots non supprimés dans la branche du balayage (SEC-06).
- **Correction :**
  - délai d'expiration fondé sur la dernière activité du run (dernier lot reçu, étape) plutôt que sur `createdAt` ;
  - mise à jour conditionnelle dans `finish` (`WHERE status IN ('QUEUED','RUNNING')`), qui n'écrase pas un état terminal ;
  - délai du collecteur configurable ;
  - sérialisation du JSON en flux.
- **Statut :** Vérifié (code). Durées non mesurées.

## FUN-05 — Signaux collectés mais jamais exploités (MEDIUM)

**Preuve :** `evidence/verify-engine.ts`, sondes P3 et P4.

| Signal | Collecté | Utilisé | Conséquence |
|---|---|---|---|
| `constrainedDelegation` (TRUSTED_TO_AUTH_FOR_DELEGATION, `msDS-AllowedToDelegateTo`) | Oui | **Non** (aucune règle) | Transition de protocole non signalée (P3 : 0 constat) |
| `adminCount` | Oui | Non | Comptes « orphelins » d'AdminSDHolder (ACL figées) non signalés |
| `pwdLastSet` | Oui | Seulement comme preuve | Âge des mots de passe privilégiés jamais évalué (P3 : DA à 9 ans, 0 constat) |
| `whenCreated` | Oui | Non | Un compte activé qui ne s'est **jamais connecté** reste « indéterminé » pour toujours (P3), jamais signalé |
| `primaryGroupRid` | Oui | Seulement pour les groupes racines | Groupe principal = groupe imbriqué dans un groupe sensible : privilège non détecté (P4 : `[]`) |

**Statut :** Vérifié (exécution).

## FUN-06 — Données AD non collectées, absence non signalée contrôle par contrôle (MEDIUM)

Voir le tableau détaillé dans `AD_COLLECTION_AUDIT.md` §4.

Résumé :
- **pas collectés :** `accountExpires`, verrouillage, ordinateurs, krbtgt (collecté comme compte mais sans règle dédiée), GPO, politique de mots de passe, ACL et DCSync, AdminSDHolder, relations de confiance, Protected Users, `msDS-SupportedEncryptionTypes`, LAPS, ADCS, `ms-DS-MachineAccountQuota`, niveaux fonctionnels ;
- **dans l'UAC collectée mais jamais dérivés** (sonde A3) : chiffrement réversible (`0x80`), DES seul (`0x200000`), « ne peut pas être délégué » (`0x100000`), carte à puce requise.

**Effet concret :** un compte **expiré** est traité comme activé. Il peut donc être signalé « inactif » à tort (faux positif) et compter comme actif.

**Statut :** Vérifié (code et exécution A3).

## FUN-07 — Catalogue des groupes sensibles incomplet ; DnsAdmins cherché par nom (MEDIUM)

- **Fichiers :** `Collect-AdSnapshot.ps1:104-108`, `:152`.
- **Groupes absents :**
  - Domain Controllers (516) ;
  - Read-only Domain Controllers (521) ;
  - Enterprise Read-only DCs (498) ;
  - Replicator (552) ;
  - Cert Publishers (517) ;
  - groupes Exchange historiquement porteurs de WriteDACL sur le domaine (Exchange Windows Permissions, Organization Management).
- **DnsAdmins :** son RID n'est pas fixe, et il est cherché par `sAMAccountName=DnsAdmins`. Renommé ou absent, il disparaît sans signal.
- **Enterprise Admins, Schema Admins, Enterprise Key Admins :** ils n'existent que dans le domaine racine. Dans un domaine enfant, l'appartenance d'un compte local à ces groupes (via la racine) n'est pas vue (documenté).
- **Statut :** Vérifié (code).

## FUN-08 — Rôles Entra : niveaux et couverture (MEDIUM)

- **Fichier :** `engine/entra-normalize.ts:95-111`.
- **Niveaux sous-estimés :** Application Administrator et Cloud Application Administrator sont classés niveau 1. Ils permettent pourtant d'ajouter des identifiants à un principal de service privilégié, donc d'escalader vers Global Administrator, et Microsoft les marque « privilégiés ». Conséquence : `ENTRA_PRIV_WEAK_METHODS` ne les évalue pas (sonde P2).
- **Rôles non suivis :**
  - Directory Synchronization Accounts (`d29b2b05…`, sonde P2 : `false`) ;
  - Partner Tier2 Support ;
  - Authentication Policy Administrator ;
  - Domain Name Administrator ;
  - External Identity Provider Administrator ;
  - Groups Administrator ;
  - et d'autres.
- **Portée :** une attribution limitée à une unité administrative compte comme une attribution sur tout le tenant (faux positif).
- **Statut :** Vérifié (exécution P2). Identifiants des modèles de rôles vérifiés, mais non confrontés à un vrai tenant.

## FUN-09 — Accès conditionnel : conditions récentes ignorées, d'où un faux « satisfaisant » (MEDIUM)

- **Fichier :** `engine/ca-analysis.ts:43`.
- **Description :** `insiderRiskLevels`, `authenticationFlows` et `servicePrincipalRiskLevels` ne sont pas modélisés. Une politique « tous utilisateurs, toutes applications » limitée par l'une de ces conditions est donc lue comme inconditionnelle.
- **Preuve :** sonde P5 : `conditional: false`, posture `ALL_USERS_ALL_APPS`, donc `ENTRA_CA_NO_MFA_POLICY` = PASS.
- **Correction :** traiter toute clé de `conditions` inconnue ou non vide (hors utilisateurs et applications) comme conditionnelle, en liste d'autorisation inversée.
- **Statut :** Vérifié (exécution).

## FUN-10 — Constats hybrides bloqués « ouverts » après déconnexion d'un côté (LOW)

- **Fichiers :** `sentinel-connections.service.ts:145-157`, `engine/evaluate.ts:262-264`, `engine/lifecycle.ts:336-337`.
- **Description :** la révocation ne passe en `NOT_VERIFIABLE` que les constats portant le `connectionId` révoqué. Les constats hybrides ont `connectionId = null`, et les règles hybrides ne tournent plus faute de la seconde source. Ces constats restent `OPEN` indéfiniment et continuent de compter.
- **Preuve :** sonde P6 : `untouched: 1`.
- **Statut :** Vérifié (exécution).

## FUN-11 — Ouverture et clôture de run non idempotentes (LOW)

- **Fichiers :** `sentinel-agent.service.ts` (`startRun`, `completeRun`), `agents/ad-agent/src/client.mjs:53-80`.
- **Cas 1 :** la réponse à `POST /runs` se perd, l'agent réessaie et reçoit un 409 `SYNC_IN_PROGRESS`. La collecte est bloquée jusqu'au balayage, de 30 à 90 min.
- **Cas 2 :** la réponse à `complete` se perd, l'agent réessaie et reçoit un 404. Il signale alors `UPLOAD_REFUSED` (heartbeat `lastError`), alors que la collecte a réussi : la page Connexions affiche une erreur fausse.
- **Correction :** clé d'idempotence côté client (`Idempotency-Key`) ; `complete` doit répondre 200 si le run est déjà à l'étape `RECEIVED` ou au-delà.
- **Statut :** Vérifié (code).

## FUN-12 — Déconnexion pendant une collecte Entra en cours (LOW)

- **Fichiers :** `sentinel-connections.service.ts:145-150`, `sentinel-sync.service.ts:159-187`, `:190-249`.
- **Description :** `revoke` passe les runs en `FAILED` par une mise à jour directe. Le worker déjà en cours continue pourtant : il stocke dans la connexion révoquée, puis `finish()` réécrit le run en `SUCCEEDED` et met à jour `lastRunStatus` et `lastSuccessAt`.
- **Correction :** vérifier le statut de la connexion dans la transaction de stockage ; garder la mise à jour conditionnelle de `finish` (FUN-04).
- **Statut :** Vérifié (code).

## FUN-13 — Enrôlement : jeton consommé avant la vérification du module (LOW)

- **Fichier :** `sentinel-agent.service.ts:54-57`.
- **Description :** le jeton est consommé et l'agent passe `ACTIVE`, avec un secret chiffré, **avant** `assertEnabled`. Si le module est verrouillé, l'appel échoue, le secret n'est jamais remis, et une ligne d'agent « active » inutilisable reste en place. Par ailleurs, l'état de la connexion n'est pas vérifié à l'enrôlement (il l'est ensuite, à l'authentification).
- **Statut :** Vérifié (code).

## FUN-14 — « Nouveau membre » signalé quand le chemin d'appartenance change (LOW)

- **Fichiers :** `sentinel-sync.service.ts:253-257` (clé unique incluant `assignment`), `engine/rules.ts` (`AD_PRIV_NEW_MEMBER`).
- **Description :** un compte qui passe de membre direct à membre imbriqué du même groupe crée une nouvelle ligne de privilège (`firstSeenAt = now`). Il est alors signalé comme « membre inattendu ».
- **Statut :** Plausible (raisonnement sur l'index unique, non exécuté).

## FUN-15 — Identité du domaine vérifiée par le seul nom DNS (LOW)

- **Fichier :** `sentinel-sync.service.ts:291`.
- **Description :** deux forêts distinctes nommées `corp.local`, cas fréquent, sont indiscernables. Il faudrait comparer le SID du domaine, que l'agent envoie déjà.
- **Statut :** Vérifié (code).

## FUN-16 — Collecteur PowerShell jamais exécuté (INFO, bloquant pour la mise en production AD)

- **Constat :** déclaré par l'équipe et confirmé : aucun test Pester, pas d'interpréteur sur l'hôte. Tout comportement LDAP réel est donc **non vérifié** :
  - pagination ;
  - extraction par plages au-delà de 1 500 membres ;
  - conversion des `objectGUID` ;
  - sémantique de `[datetime]...ToUniversalTime()` pour `whenCreated` : un `Kind` non spécifié peut décaler l'heure, à confirmer ;
  - encodage UTF-8 de la sortie ;
  - signature et scellement LDAP (`AuthenticationTypes` non fixé).
- **Correction :** laboratoire, voir `REMEDIATION_PLAN.md` P2-1.

## FUN-17 — Test qui valide une entrée impossible (LOW)

- **Fichier :** `agents/ad-agent/test/agent.test.mjs`, test « an account without its flags is skipped ».
- **Description :** le test passe `userAccountControl: undefined`, alors que le collecteur réel émet `0` (FUN-03). Le test donne une fausse assurance.

## FUN-18 — Étape d'un run d'agent invisible dans l'interface (INFO)

- **Fichier :** `web/src/app/(app)/sentinel/connections/page.tsx:92-110`.
- **Description :** `stage` (`RECEIVED`, `PROCESSING`, `STORING`) n'est pas affiché. Un run bloqué n'apparaît que comme « en cours ».
