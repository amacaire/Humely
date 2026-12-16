# Humely Sentinel — Constats de sécurité

> **Mise à jour du 2026-12-16 (lots P0 et P1).**
> - Corrigés : SEC-01, SEC-03, SEC-05 (option certificat), SEC-06, SEC-08 et SEC-11.
> - Corrigé en partie : SEC-04.
> - Préparé mais non appliqué : SEC-02.
> - Corrigé en P3 : SEC-07 (liste d'autorisation). SEC-02 appliqué pour l'API.
> - Nouveau constat : SEC-12 (build de développement suivi par git), voir en fin de document.
> - Corrigé en P4 : SEC-09 (DPAPI, contrôle des droits, chemin absolu de PowerShell, empreintes du paquet ; jamais exécuté sous Windows).
> - SEC-10 : chiffrement prêt et testé, activé dès réception de votre certificat (`ops/SEC-10-BACKUP-ENCRYPTION.md`). Une destination hors du serveur reste à choisir.
>
> Le détail des preuves est dans `FINAL_VALIDATION.md`. Les constats ci-dessous sont l'état **avant** correction, conservés pour la traçabilité.

Échelle : CRITICAL, HIGH, MEDIUM, LOW, INFO (définitions du cahier d'audit).

Statuts de vérification :
- **Vérifié (exécution)** : démontré par exécution du code réel.
- **Vérifié (code)** : chemin complet tracé dans le code, sans exécution.
- **Plausible** : raisonnement solide, avec une hypothèse externe non confirmée.
- **Non vérifiable** : impossible à vérifier dans cet environnement.

Les vecteurs CVSS 4.0 sont donnés à titre indicatif. **Le score numérique n'a pas été calculé avec l'outil officiel du FIRST** et doit l'être avant toute communication externe.

---

## SEC-01 — Rattachement d'un tenant Entra d'un tiers par callback de consentement forgé

- **Sévérité :** CRITICAL. Latent : `SENTINEL_MICROSOFT_CLIENT_ID` est absent de `api/.env` en production, donc le connecteur répond `NOT_CONFIGURED`.
- **Catégorie :** contrôle d'accès inter-tenant (OWASP API1/API5, ASVS V4).
- **Fichiers :**
  - `api/src/sentinel/sentinel.controller.ts:98-110` ;
  - `api/src/sentinel/sentinel-connections.service.ts:58-75` et `78-113` ;
  - `api/src/integrations/microsoft/microsoft-oauth.ts:23-26` ;
  - `api/drizzle/0091_sentinel.sql:245`.
- **Description :** `beginMicrosoftConnect` crée un `state` lié à l'organisation de l'appelant et au `tenantId` que **celui-ci a saisi**. Le callback `GET /sentinel/connections/microsoft/callback` n'exige rien d'autre que ce `state`, `admin_consent=true` et `tenant` égal au tenant saisi. Ces trois valeurs sont **fournies par le navigateur** et l'attaquant les connaît toutes. Le serveur « prouve » ensuite le consentement en obtenant un jeton *client credentials* pour ce tenant (`:95`). Or ce jeton s'obtient pour **tout** tenant où le principal de service de l'application Sentinel existe, quel que soit l'utilisateur Humely qui le demande.
- **Cause racine :** le flux `adminconsent` de Microsoft ne renvoie aucune preuve signée. Le code traite le retour du navigateur comme une preuve d'administration du tenant.
- **Scénario :**
  1. L'entreprise X a utilisé Sentinel, puis a cliqué « Déconnecter ». La connexion passe en `REVOKED`, mais la doc dit seulement « retirez aussi l'application dans Entra », ce qui reste facultatif. L'unicité ne porte que sur les connexions `ACTIVE` (`0091:245`).
  2. L'attaquant crée une organisation d'essai : le module SENTINEL est inclus dans l'essai, et l'OWNER détient `sentinel.connections.manage`.
  3. Il saisit le tenant ID de X. Cet identifiant est public : il se lit dans `/.well-known/openid-configuration` du domaine.
  4. Il appelle directement `/callback?state=<le sien>&tenant=<X>&admin_consent=True`.
  5. Résultat : connexion créée dans son organisation, première collecte lancée, puis collecte quotidienne de la liste des comptes de X, de leur état MFA, des détenteurs de rôles de niveau 0 et des exclusions d'accès conditionnel. C'est une carte de ciblage complète.
- **Variante :** un tenant actuellement connecté à une autre organisation devient vulnérable dès que celle-ci se déconnecte.
- **Oracle annexe :** voir SEC-08.
- **Impact :** confidentialité forte, inter-clients. Le client victime ne voit rien de nouveau dans son tenant : l'application y est déjà consentie.
- **Vecteur CVSS 4.0 (indicatif) :** `AV:N/AC:L/AT:P/PR:L/UI:N/VC:H/VI:N/VA:N/SC:N/SI:N/SA:N`. `AT:P` parce qu'il faut un consentement préexistant.
- **Correction proposée :**
  1. Remplacer `adminconsent` par un flux *authorization code* OpenID Connect (`prompt=consent`, `response_type=code`) avec PKCE.
  2. Valider l'`id_token` : signature, `aud`, `iss`, `nonce`. Exiger `tid == expectedTenantId`, et vérifier que l'utilisateur détient Global Administrator ou Privileged Role Administrator dans ce tenant, via la revendication `wids` ou une requête Graph déléguée.
  3. Refuser tout rattachement d'un tenant déjà relié, même en `REVOKED`, à une **autre** organisation, sans nouvelle preuve fraîche.
  4. Rendre le message d'erreur générique.
- **Statut :** Vérifié (code), puis **exploité dans l'environnement isolé** avec le simulateur Microsoft (`evidence/sec01-forged-consent.mjs` : tenant tiers relié, exit 1). **Corrigé** : preuve d'administration par OIDC, PKCE et lecture des rôles ; même script après correction : refus, exit 0.

## SEC-02 — Processus API exécuté en `root`, sans confinement

- **Sévérité :** HIGH. **Catégorie :** infrastructure, moindre privilège.
- **Preuve :** `/etc/systemd/system/humely-api.service` ne contient ni `User=`, ni `NoNewPrivileges`, `ProtectSystem`, `ProtectHome`, `PrivateTmp` ou `CapabilityBoundingSet`. `WorkingDirectory=/root/Humely/api` : la production tourne depuis le dépôt git. Le même hôte contient `api/.env` (clé racine), `/root/humely-*.sql.gz`, `/root/backups-prod/*.dump` et `/etc/letsencrypt`.
- **Impact :** toute exécution de code dans l'API devient root. Le serveur expose une grande surface (Course Studio, imports, modèles). Root donne accès à toutes les données Sentinel de tous les clients, à la clé `SMTP_ENCRYPTION_KEY`, donc à tous les secrets d'agent (SEC-03), puis à la falsification des inventaires AD de tous les clients.
- **Correction :** compte système dédié, déploiement hors de `/root` (`/opt/humely`), `.env` lisible par ce seul compte, options systemd de durcissement, dumps chiffrés et hors de l'hôte applicatif.
- **Statut :** Vérifié (configuration lue).

## SEC-03 — Secret d'agent symétrique, déchiffrable par le serveur, clé racine unique sans versionnement

- **Sévérité :** MEDIUM. **Catégorie :** gestion des clés.
- **Fichiers :**
  - `api/src/common/crypto.ts:18-27` (clé = scrypt(`SMTP_ENCRYPTION_KEY` ou `AUTH_SECRET`, sel statique `phishaware-<but>-secrets`)) ;
  - `sentinel-agent.service.ts:54` et `:87`.
- **Description :** pour vérifier le HMAC, le serveur doit connaître le secret en clair, donc le stocker de façon réversible. Une seule racine sert à toutes les catégories de secrets (SMTP, TOTP, agents). Le format `iv:tag:ciphertext` ne porte aucun identifiant de clé.
- **Impact :**
  - Fuite de la base et de `.env` : il devient possible de se faire passer pour **tous les agents de tous les clients** et d'injecter des inventaires falsifiés, par exemple pour masquer un administrateur.
  - Rotation de la racine : `decryptSecret` lève une exception et toutes les requêtes d'agents tombent en 500. Rotation impossible sans réenrôler chaque agent.
- **Correction :**
  - **Recommandé :** passer à une paire de clés par agent (Ed25519). L'agent génère la clé privée et ne transmet que la clé publique à l'enrôlement ; le serveur ne stocke plus aucun secret d'agent.
  - **À défaut :** gestionnaire de clés externe (KMS), identifiant de clé dans le format, procédure de re-chiffrement.
- **Statut :** Vérifié (code).

## SEC-04 — Déni de service multi-tenant par le volume d'un agent

- **Sévérité :** MEDIUM. **Catégorie :** API4 (consommation de ressources).
- **Fichiers :**
  - `engine/ad-protocol.ts:12` (`MAX_CHUNKS_PER_RUN = 2000`) ;
  - `main.ts:46` (corps limité à 200 ko) ;
  - `sentinel-agent.controller.ts` : 600 lots/min ;
  - `sentinel-sync.service.ts:274-281` : tous les lots chargés en mémoire ;
  - `sentinel-queue.service.ts:37` : worker dans le processus API.
- **Description :** un run peut stocker environ 2000 × 200 ko ≈ **400 Mo** de jsonb. `processAgentRun` les relit tous, puis les convertit en objets JS (plusieurs fois leur taille), dans le **même processus** que l'API HTTP de tous les clients. Rien ne limite le nombre de connexions AD ou d'agents par organisation.
- **Scénario :** un serveur membre compromis chez un client (le secret de l'agent est sur son disque), ou un client malveillant, envoie des lots maximaux. L'API sature en mémoire, puis s'arrête ou redémarre pour tous les clients.
- **Vecteur CVSS 4.0 (indicatif) :** `AV:N/AC:L/AT:N/PR:H/UI:N/VC:N/VI:N/VA:H/SC:N/SI:N/SA:H`.
- **Correction :**
  - quota d'objets par run, calibré sur la taille déclarée du domaine, et quota d'octets par organisation ;
  - traitement en flux, lot par lot, avec des insertions incrémentales ;
  - worker dans un processus séparé, mémoire bornée ;
  - limites sur le nombre de connexions et d'agents par organisation.
- **Statut :** Vérifié (code). Charge non mesurée.

## SEC-05 — Secret unique de l'application multi-tenant Microsoft

- **Sévérité :** MEDIUM. Latent : non configuré en production.
- **Fichiers :** `sentinel.config.ts:107-118`, `microsoft-graph.client.ts:106-115`.
- **Description :** une seule valeur `SENTINEL_MICROSOFT_CLIENT_SECRET`, en variable d'environnement, permet de lire **chaque** tenant client consenti. Il n'y a ni certificat, ni coffre, ni rotation outillée, ni alerte d'expiration. Le contrôle « pas de permission d'écriture » (SEC-07) ne réduit en rien ce risque : quiconque détient le secret obtient le jeton, avec toutes les permissions accordées, sans passer par Humely.
- **Correction :** identifiant par certificat (clé dans un HSM ou Key Vault), rotation planifiée avec chevauchement, supervision des connexions de l'application dans Entra.
- **Statut :** Vérifié (code).

## SEC-06 — Conservation : lots d'inventaire AD orphelins et tables sans purge

- **Sévérité :** MEDIUM. **Catégorie :** minimisation des données (RGPD art. 5-1-c et 5-1-e), écart avec la documentation.
- **Fichiers :** `sentinel-sync.service.ts:94-104`, `:265-272`, `:301-304` ; `sentinel-connections.service.ts:149` ; `sentinel-analysis.service.ts:405-413`.
- **Description :** `docs/security/sentinel-data.md` affirme « Lots d'agent en attente : effacés à la fin de la collecte ». En réalité, `sentinel_agent_chunks` (l'inventaire AD complet, en jsonb) n'est effacé que dans trois cas : succès, `DOMAIN_MISMATCH` et `failAgentRun`.
- **Ce qui laisse des lots en place :**
  - `RUN_TIMED_OUT` (balayage) ;
  - `INGESTION_FAILED` ;
  - `CONNECTION_NOT_FOUND` et `NO_COMPLETION` ;
  - la déconnexion (`revoke`), qui met les runs en échec sans passer par `failAgentRun`.
- **Ce qui n'est jamais purgé :** `sentinel_sync_runs`, `sentinel_finding_events` (des constats ouverts), `sentinel_reco_events`.
- **Correction :** suppression des lots dans `finish()` pour tout statut terminal, et purge nocturne des lots dont le run est terminé ou a plus de 24 h. Durées de conservation pour les tables d'historique.
- **Statut :** Vérifié (code, énumération des chemins).

## SEC-07 — Garde « lecture seule » par liste de refus, et ignorée en cas d'erreur

- **Sévérité :** LOW.
- **Fichiers :** `engine/entra-normalize.ts:128-130`, `sentinel-sync.service.ts:170`.
- **Description :** `writePermissions` filtre par expression régulière (`.ReadWrite`, `.Write`, `.Manage\b`, `.Send`). Elle **laisse passer** les permissions suivantes (vérifié par exécution, `evidence/verify-engine.ts` P1) :
  - `User.EnableDisableAccount.All` ;
  - `User.RevokeSessions.All` ;
  - `User.Invite.All` ;
  - `User.DeleteRestore.All` ;
  - `User.ManageIdentities.All` ;
  - `Group.Create` ;
  - `Sites.FullControl.All`.

  De plus, dans `runEntra`, un échec de lecture des permissions (`.catch(() => null)`) **saute** le contrôle.
- **Correction :** liste d'autorisation : les rôles du jeton doivent être inclus dans l'ensemble attendu. En cas d'échec de lecture, refuser.
- **Statut :** Vérifié (exécution).

## SEC-08 — Oracle d'énumération des clients Sentinel

- **Sévérité :** LOW. **Fichier :** `sentinel-connections.service.ts:70-75`.
- **Description :** `POST /sentinel/connections/microsoft` renvoie `TENANT_ALREADY_LINKED` (« déjà relié à une autre organisation Humely ») pour tout tenant ID saisi. N'importe quel compte d'essai apprend ainsi si une entreprise donnée est cliente de Sentinel, et quand elle s'en déconnecte (moment exploitable pour SEC-01).
- **Correction :** message identique dans tous les cas. Ne contrôler l'unicité qu'après la preuve d'administration (SEC-01).
- **Statut :** Vérifié (code).

## SEC-09 — Secret de l'agent en clair sur disque ; `powershell.exe` résolu par le PATH

- **Sévérité :** LOW.
- **Fichiers :** `agents/ad-agent/src/cli.mjs:41-42`, `src/collector.mjs:26`.
- **Description :**
  - `writeFile(..., { mode: 0o600 })` et `chmod` n'ont **aucun effet** sur les ACL NTFS. La protection repose entièrement sur l'`icacls` manuel de la documentation.
  - Le collecteur est lancé par `execFile('powershell.exe', …)` sans chemin absolu.
- **Correction :** DPAPI (`ProtectedData`, portée utilisateur de la gMSA) ou Credential Manager ; vérification des ACL au démarrage, avec refus si le fichier est lisible par d'autres ; chemin `%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`.
- **Statut :** Vérifié (code). Comportement Windows non exécuté ici.

## SEC-10 — Sauvegardes non chiffrées sur l'hôte qui porte la clé

- **Sévérité :** LOW (accès root requis).
- **Preuve :** `/root/humely-20261213T145444Z.sql.gz` (mode 644, dans `/root` en 700) et `/root/backups-prod/*.dump`.
- **Description :** ces fichiers contiennent les tables `sentinel_*` dont `secret_encrypted`, et la clé de déchiffrement est sur la même machine.
- **Correction :** chiffrement des sauvegardes (age ou GPG, clé hors hôte), stockage déporté, durée de conservation.
- **Statut :** Vérifié (lecture des métadonnées uniquement, contenu non ouvert).

## SEC-11 — Hors périmètre, même défaut : intégration Microsoft « import d'annuaire »

- **Sévérité :** INFO ici. À traiter comme SEC-01 avant activation (non configurée en production).
- **Fichier :** `api/src/integrations/microsoft/microsoft-integration.service.ts:180-195`.
- **Description :** même confiance dans `admin_consent` et `tenant` venus du navigateur. Exposition : l'annuaire des employés (noms, adresses) d'un tenant tiers.
- **Statut :** Vérifié (code), non audité en profondeur.

---

## Contrôles vérifiés sans défaut (sur les points examinés)

| Point du cahier | Résultat |
|---|---|
| IDOR/BOLA sur les 28 routes authentifiées, le callback et les 6 routes agent | Aucun constat. Chaque requête et chaque sous-requête filtre sur l'organisation de la session (voir `TENANT_ISOLATION_AUDIT.md`) |
| `tenant_id` fourni par le client | Jamais lu : l'organisation vient du JWT ou de l'agent authentifié. Un champ `organizationId` dans le corps est refusé (400) |
| Injection SQL | Drizzle paramétré partout. Les `sql\`\`` bruts n'interpolent que des paramètres liés ; `sql.raw` uniquement pour des noms de colonnes constants. Recherche `ilike` échappée |
| Injection LDAP | Le seul filtre construit à partir de données (DN d'un membre) est échappé selon la RFC 4515 (`Collect-AdSnapshot.ps1:164`). Les autres viennent de RootDSE ou de constantes |
| Injection de commande, côté agent | `execFile` avec un tableau d'arguments constant, sans shell. Aucune donnée de Humely n'atteint l'agent |
| SSRF | Aucun hôte saisi par l'utilisateur n'est contacté. `tenantId` est validé comme GUID. Les `nextLink` sont restreints à l'origine et aux chemins Graph |
| XSS | React échappe tout ; pas de `dangerouslySetInnerHTML` dans Sentinel |
| CSRF | Authentification par en-tête `Bearer`, pas de cookie |
| Injection de formules CSV | Neutralisée par `csvCell` |
| TLS de l'agent | `https` imposé (sauf boucle locale) ; Node vérifie le certificat par défaut. Aucune option permissive dans le code |
| LDAP agent → DC | ADSI avec authentification intégrée (`DirectoryEntry` sans identifiants, donc `AuthenticationTypes.Secure` par défaut). Le script **ne fixe pas** explicitement `Signing` ni `Sealing` : la protection d'intégrité dépend du comportement par défaut d'ADSI et de la stratégie « LDAP server signing requirements » du DC. **Non vérifiable sans domaine**, et à fixer explicitement (voir FUN-16). Aucun nom de DC n'est saisi : `LDAP://RootDSE` passe par le localisateur DNS du domaine de la machine, sans risque de connexion à un serveur choisi par Humely |
| Rejeu des requêtes d'agent | Horodatage strictement croissant, mis à jour atomiquement ; fenêtre de ±5 min |
| Fuite dans les logs | Les journaux Sentinel ne portent que des codes, des identifiants d'organisation ou de run, et des noms d'erreur. Aucun secret ni nom de compte observé |
| CORS | `CORS_ORIGINS` est défini en production (nom de variable vérifié, valeur non lue) |

---

## SEC-12 — Un build Next.js de développement est suivi par git et publié

- **Sévérité :** LOW. **Trouvé :** 2026-12-16, par le scan de secrets (gitleaks, hors ligne) mis en place pour la CI.
- **Description :** `web/.next-broken-1790528798/` (158 fichiers) est suivi par git depuis le premier commit (`f03a23b`), donc publié sur GitHub. Ses manifestes contiennent les clés générées à ce build : chiffrement des Server Actions (`encryptionKey`) et mode aperçu (`previewModeSigningKey`, `previewModeEncryptionKey`).
- **Impact vérifié :** **aucun sur la production**. Les clés du build servi sont différentes ; comparaison faite par empreinte SHA-256, sans afficher de valeur. `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` n'est fixée nulle part : chaque build tire ses propres clés.
- **Fait :** `web/.next*` ajouté au `.gitignore` ; le chemin est écarté du scan de secrets après examen (`.gitleaks.toml`).
- **Reste, au prochain commit :** `git rm -r --cached web/.next-broken-1790528798`. Réécrire l'historique n'est pas nécessaire, puisque ces clés ne protègent rien en production.
- **Statut :** Vérifié (exécution).
