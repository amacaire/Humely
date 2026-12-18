# Agent Active Directory de Sentinel

Lit un domaine Active Directory en lecture seule et envoie le résultat à Humely en HTTPS sortant. Aucun port entrant, aucun contrôleur de domaine exposé, aucun droit Domain Admin. Humely ne peut envoyer aucune commande à l'agent : toute réponse est un accusé de réception.

Depuis la version **1.2.0**, l'agent est un **exécutable Windows autonome** (`HumelySentinelAgent.exe`) : Node.js n'est plus nécessaire sur les machines. Il se déploie par un **installateur à fichier unique généré dans Humely pour chaque organisation** (`HumelySentinelSetup-<version>.exe` : double-clic, ou `/quiet` pour une installation silencieuse) ou par un package `.zip`, avec GPO, Intune, Configuration Manager, PDQ Deploy, un script PowerShell ou à la main.

> **État :** le cœur de l'agent, l'exécutable (sa version Linux de test, construite de la même façon) et l'API sont testés de bout en bout, sans Node.js sur la machine de l'agent. **Rien de ce qui est propre à Windows n'a encore été exécuté sur Windows** : l'exécutable `.exe` lui-même, DPAPI, `icacls`, la tâche planifiée sous gMSA ou NETWORK SERVICE, `install.ps1` et `uninstall.ps1` en conditions réelles, le magasin de certificats Windows, et le collecteur `collector/Collect-AdSnapshot.ps1` contre un vrai domaine. Les scripts PowerShell sont validés par l'analyseur de PowerShell 7 et PSScriptAnalyzer, pas exécutés. Validez sur un domaine de test avant tout usage (voir *Validation sous Windows*).

## Architecture

| Élément | Où | Rôle |
|---|---|---|
| `HumelySentinelAgent.exe` | `C:\Program Files\Humely\Sentinel Agent\` | L'agent : moteur Node.js 24 LTS intégré (Single Executable Application), code et collecteur embarqués |
| `Collect-AdSnapshot.ps1` | même dossier | Le collecteur, réécrit à chaque installation et **vérifié** (SHA-256 de la copie embarquée) avant chaque collecte |
| `C:\ProgramData\HumelySentinel\` | données | `config.json` (sans secret), `credential.json` (clé privée chiffrée par DPAPI), `state.json`, `logs\`. Droits : SYSTEM, Administrateurs, compte de l'agent ; héritage coupé |
| Tâche `\Humely\Sentinel Agent` | Planificateur de tâches | `HumelySentinelAgent.exe tick` toutes les heures (délai aléatoire de 20 min) et 5 min après le démarrage ; rattrapage si une exécution est manquée ; une seule instance ; 5 h au plus |

**Pourquoi une tâche planifiée et pas un service.** Un exécutable Node ne sait pas répondre au gestionnaire de services Windows sans un enrobage natif supplémentaire. La tâche donne ce qu'il faut ici : démarrage avec la machine, reprise après redémarrage ou coupure, compte d'exécution dédié (gMSA ou NETWORK SERVICE, jamais SYSTEM, sans privilèges élevés), et aucun processus résident entre deux exécutions.

**Ce que fait chaque `tick`** (sous l'identité de l'agent) : enrôlement en attente s'il y en a un → reprise d'une rotation de clé interrompue → signe de vie (avec la dernière erreur de collecte, répétée jusqu'à la prochaine réussite) → rotation de la clé si elle a plus de 90 jours → collecte si elle est due (une fois par jour par défaut, ou demandée par `collect`). Plusieurs agents d'un même domaine se coordonnent : le signe de vie rapporte la dernière collecte réussie de la connexion, ce qui ne peut que retarder une collecte, jamais en déclencher une.

## Enrôlement à deux niveaux

1. **Jeton de déploiement** (`hse_…`), créé dans Humely par un administrateur (*Sentinel → Connexions → Déployer un agent*) : rattaché à une organisation et à une connexion, valable 1 heure à 7 jours, pour 1 à 10 machines, révocable à tout moment. Humely n'en garde que l'empreinte SHA-256 et ne peut plus l'afficher. Il voyage dans `humely-deployment.json` ou à la fin de l'installateur à fichier unique, jamais dans une URL, un argument de ligne de commande ou un journal.
2. **Identité propre à chaque machine** : à l'enrôlement, la machine génère sa clé Ed25519 ; la clé privée ne quitte jamais la machine et est chiffrée par **DPAPI pour le compte de l'agent** (d'où l'enrôlement par la tâche elle-même, sous ce compte). Humely ne connaît que la clé publique. Le jeton est effacé du disque dès qu'il a servi. La clé est **renouvelée tous les 90 jours** (`/rotate-key`, signé par l'ancienne clé). Une identité se révoque seule, sans toucher aux autres agents.

Réinstaller la même machine (même `MachineGuid`, transmis sous forme d'empreinte) **remplace** son agent dans Humely au lieu d'en créer un second. Une connexion accepte **10 agents actifs** au plus.

Un jeton volé ne donne, pendant sa validité et dans la limite de ses usages restants, que la possibilité d'enrôler des agents de **cette** connexion ; ils apparaissent dans la flotte et se révoquent. Il ne donne accès à aucune donnée lue par les autres agents ni à aucune autre organisation. Après expiration ou épuisement, il ne vaut plus rien.

## Déployer

Prérequis des machines : Windows Server 2016 / Windows 10 (build 14393) ou plus récent, 64 bits, **membre du domaine**, PowerShell 5.1, HTTPS sortant (443) vers l'API Humely, LDAP vers un contrôleur de domaine. **Une ou deux machines par domaine** suffisent, poste ou serveur membre (l'agent lit tout l'annuaire depuis n'importe laquelle, sans RSAT) : pas les contrôleurs de domaine (avertissement dans le journal), pas tous les postes. Au-delà de 10 agents actifs, Humely refuse l'enrôlement ; une machine refusée lors de sa première installation est remise dans son état d'origine (programme, tâche, configuration et jeton supprimés, journaux gardés). Une machine hors domaine est refusée avant toute écriture (code 9).

1. *Sentinel → Connexions → Connecter un annuaire → Active Directory* (bouton direct *Connecter un Active Directory* tant qu'aucun annuaire n'existe ; une connexion par domaine).
2. L'assistant de déploiement s'ouvre à la création (ensuite : *Déployer un agent* sur la carte du domaine) : mode (manuel, GPO, Intune, Configuration Manager, PDQ, script), nombre de machines, validité, compte d'exécution, puis **téléchargement** de l'un des trois formats ci-dessous. L'assistant affiche les étapes et les commandes du mode et du format choisis, puis suit l'enrôlement en direct.

**Installateur à fichier unique (recommandé)** : `HumelySentinelSetup-<version>.exe` (`POST /sentinel/connections/:id/deployment-installer`) est l'exécutable vérifié de la version, suivi du fichier de déploiement et d'un bloc de fin de 24 octets (`[exe][JSON UTF-8][u32 LE longueur][u32 LE format=1]["HUMELY-SENTINEL1"]`, JSON de 64 Kio au plus ; `agents/ad-agent/src/installer.mjs`, `api/src/sentinel/engine/agent-installer.ts`).
- Double-clic : il demande l'élévation (UAC), installe dans une console qui suit l'enrôlement et attend Entrée à la fin.
- `/quiet` (ou `/q`, `/s`, `/silent`, `/qn`) : installation silencieuse pour GPO (script de démarrage), Intune (Win32, contexte Système, détection par la présence de `C:\Program Files\Humely\Sentinel Agent\HumelySentinelAgent.exe`), Configuration Manager et PDQ. Désinstallation : `"C:\Program Files\Humely\Sentinel Agent\HumelySentinelAgent.exe" uninstall`.
- Seuls les octets de l'exécutable sont copiés dans Program Files : le jeton n'y reste pas. `HumelySentinelSetup-<version>.exe info` affiche l'organisation, la connexion et la validité, jamais le jeton.
- Relancé sur une machine déjà installée, à jour et en contact depuis moins de 3 h, il ne fait rien (code 0).
- Ajouter des octets à un exécutable signé Authenticode casserait sa signature : l'API ne propose l'installateur que pour un exécutable **non signé** (sinon `409 AGENT_INSTALLER_UNAVAILABLE`, et l'assistant propose le package).

**Package** `HumelySentinel-Deployment-<version>.zip` : l'exécutable, `install.ps1`, `uninstall.ps1`, `detect.ps1`, le README et le fichier de déploiement. **Fichier de déploiement seul** : pour renouveler le jeton d'un emballage existant.

3. Avec le package, toutes les méthodes exécutent, en administrateur ou en SYSTEM, depuis le dossier du package :
   ```
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File install.ps1
   ```
   `install.ps1` vérifie les prérequis, l'empreinte (`SHA256SUMS`) et la signature Authenticode de l'exécutable, fait vérifier une nouvelle version par la version installée, installe, restreint les droits NTFS, crée la tâche, **attend que Humely confirme l'enrôlement et le premier signe de vie**, puis rend 0. Il est idempotent : le relancer ne crée ni seconde installation ni second agent. Journal : `C:\ProgramData\HumelySentinel\logs\install.log`.

Les instructions détaillées par outil (GPO, Intune, Configuration Manager, PDQ, PowerShell à distance), la préparation d'un gMSA et la table des codes de sortie sont dans le `README.md` du package (`agents/ad-agent/deploy/README.md`).

### Compte d'exécution et droits dans l'annuaire

| Choix | Préparation | Droits AD |
|---|---|---|
| **NETWORK SERVICE** (défaut) | Aucune | Le compte ordinateur de la machine, membre de *Domain Computers* : il lit les attributs collectés par défaut |
| **gMSA** `DOMAINE\nom$` | `New-ADServiceAccount`, machines autorisées à récupérer le mot de passe, droit « Ouvrir une session en tant que tâche » | Aucun groupe privilégié : un membre de *Domain Users* lit les attributs collectés |

Un compte utilisateur avec mot de passe est refusé exprès : il faudrait stocker ce mot de passe. SYSTEM n'est utilisé que par l'outil de déploiement pour installer, jamais pour faire tourner l'agent. Si vos ACL ont retiré la lecture de certains attributs ou objets aux utilisateurs authentifiés, la collecte devient partielle (et le dit), sans jamais demander plus de droits.

## Exploiter

Sur la machine, en administrateur :

```powershell
& "C:\Program Files\Humely\Sentinel Agent\HumelySentinelAgent.exe" status            # état (--json pour un outil)
& "C:\Program Files\Humely\Sentinel Agent\HumelySentinelAgent.exe" diagnose --output C:\Windows\Temp\humely-diagnostic.json
& "C:\Program Files\Humely\Sentinel Agent\HumelySentinelAgent.exe" collect           # collecte immédiate, par la tâche
```

`diagnose` contrôle l'installation (exécutable, collecteur, tâche et son dernier résultat), la configuration, l'identité, le DNS, le certificat TLS, l'accès à Humely, l'horloge, l'acceptation de l'identité par Humely, les journaux et la lecture de l'annuaire. Son rapport ne contient ni jeton, ni clé, ni nom de compte.

Journaux : `C:\ProgramData\HumelySentinel\logs\agent-AAAA-MM-JJ.log`, une ligne JSON par événement, conservés 14 jours ; jetons, clés, secrets et blocs encodés y sont masqués.

Dans Humely, la page *Connexions* montre pour chaque agent : machine, état (**en ligne** : signe de vie depuis moins de 2 h 30 ; **en erreur** : il répond mais sa dernière collecte a échoué ; **hors ligne** ; **en attente** ; **révoqué**, avec la raison), dernier contact, version et mise à jour disponible, date d'enrôlement et de renouvellement de clé, jeton de déploiement d'origine. Ces états viennent uniquement de ce que Humely a reçu. Les agents 1.1 (Node.js), qui ne se manifestent qu'une fois par jour, ne sont déclarés hors ligne qu'après 26 heures.

Réglages facultatifs, dans `config.json` (conservés par les réinstallations) :

| Clé | Défaut | Rôle |
|---|---|---|
| `schedule.intervalHours` | 24 | Intervalle entre deux collectes (4 à 168) |
| `schedule.window` | aucune | Plage horaire locale des collectes, par exemple `"01:00-05:00"` |
| `keyRotationDays` | 90 | Âge de la clé avant renouvellement (30 à 365 ; 0 désactive) |
| `collector.timeoutMinutes` | 30 | Durée maximale de lecture de l'annuaire (5 à 240) |

### Codes d'erreur dans Humely

| Code | Sens |
|---|---|
| `AD_UNREACHABLE` | Annuaire injoignable |
| `AD_ACCESS_DENIED` | L'identité n'a pas le droit de lire |
| `AD_READ_FAILED` | La lecture a échoué |
| `COLLECTOR_FAILED`, `COLLECTOR_INVALID_OUTPUT` | Le script a échoué ou produit un résultat illisible |
| `COLLECTOR_MISSING`, `COLLECTOR_TAMPERED` | Collecteur absent ou modifié : l'agent refuse de l'exécuter |
| `NETWORK`, `DNS_FAILURE`, `TLS_CERTIFICATE_INVALID`, `AGENT_CLOCK_SKEW` | Réseau, DNS, certificat (proxy d'inspection TLS sans son autorité dans le magasin Windows), horloge |
| `UPLOAD_REFUSED` | Humely a refusé une partie de l'envoi |
| `DOMAIN_MISMATCH` | Ce n'est pas le domaine de cette connexion |

Les codes de sortie de l'exécutable et de `install.ps1` (0 ; 3 ; 5 ; 7 à 9 ; 10 à 16 ; 20 à 24 ; 30 à 32 ; 40-41 ; 50 ; 60-61) sont décrits dans le README du package.

Une collecte échouée s'affiche comme telle. Les constats existants ne sont pas résolus pour autant.

**Durée.** L'agent lit l'annuaire **avant** d'ouvrir la collecte chez Humely : le délai de Humely (30 minutes sans signe de vie) ne porte que sur l'envoi.

**Format.** Le collecteur écrit une ligne JSON par objet, au fil de la lecture, et termine par une ligne de clôture. Une sortie interrompue (sans cette ligne) est refusée (`COLLECTOR_INVALID_OUTPUT`), jamais prise pour une collecte complète. Réouvrir une collecte alors que la précédente est encore ouverte l'abandonne (`AGENT_RESTARTED`) ; une clôture répétée est acquittée. Deux agents du même domaine qui collectent en même temps : le second s'efface (409), sans erreur.

**Volume.** Humely refuse un envoi au-delà de 120 Mo par collecte, ou de 250 Mo en attente pour l'organisation (`RUN_TOO_LARGE`, `ORGANIZATION_UPLOAD_QUOTA`). Il limite aussi le nombre de connexions AD (20 par organisation), d'agents actifs (10 par connexion) et de jetons de déploiement actifs (20 par connexion).

## Mettre à jour, révoquer, désinstaller

**Mettre à jour :** téléchargez le nouveau package dans Humely et redéployez-le avec le même outil. `install.ps1` confie la vérification à **la version déjà installée** : manifeste signé par la clé de publication Humely embarquée dans l'agent, empreinte SHA-256 de chaque fichier, version strictement plus récente (aucun retour arrière). L'ancien exécutable est gardé jusqu'au succès et restauré en cas d'échec. L'identité de la machine est conservée. Il n'y a **pas de mise à jour automatique**, volontairement : Humely ne peut pas pousser de code sur vos machines.

**Révoquer :** *Connexions → Révoquer* sur l'agent (effet immédiat, les autres agents ne sont pas touchés), ou sur le jeton de déploiement (le package ne peut plus enrôler ; les machines enrôlées gardent leur identité). Déconnecter l'annuaire révoque ses agents et ses jetons.

**Désinstaller :** `uninstall.ps1` (ou `HumelySentinelAgent.exe uninstall`). L'agent met fin lui-même à son identité dans Humely (`/deregister`, signé), puis la tâche, les données et le programme sont supprimés ; `-KeepData` garde `C:\ProgramData\HumelySentinel`. Machine hors ligne : la désinstallation se fait quand même, révoquez alors l'agent dans Humely.

### Agents installés avant 1.2.0 (Node.js)

Ils continuent de fonctionner sans rien changer (protocole 2 ou protocole 1 HMAC). Pour passer à l'exécutable, déployez un package 1.2.0 sur la même machine : si l'ancienne installation a utilisé `C:\ProgramData\HumelySentinel\config.json`, l'**identité existante est conservée** (aucun nouvel enrôlement), le gMSA de l'ancienne tâche `Humely Sentinel` est repris, et cette ancienne tâche est supprimée. Un agent protocole 1 passe au protocole 2 à la première rotation de clé (immédiate). Node.js et l'ancien dossier `C:\Program Files\HumelySentinel` peuvent ensuite être retirés.

## Protocole (version 2)

| Route (`/api/v1/sentinel/agent`) | Rôle |
|---|---|
| `POST /enroll` | Échange le jeton (jeton de déploiement `hse_…`, ou jeton individuel de l'ancienne méthode) contre un `agentId`, en enregistrant la **clé publique** Ed25519, le nom de la machine et l'empreinte de son `MachineGuid`. Aucun secret n'est renvoyé |
| `POST /heartbeat` | Version et dernière erreur ; la réponse donne la dernière collecte réussie de la connexion |
| `POST /rotate-key` | Remplace la clé publique (signé par l'ancienne clé) |
| `POST /deregister` | L'agent met fin à sa propre identité (désinstallation) |
| `POST /runs` | Ouvre une collecte |
| `POST /runs/:id/chunks` | Envoie un lot (500 objets au plus, corps de 200 ko au plus), idempotent par numéro |
| `POST /runs/:id/complete` | Clôt, avec les totaux |
| `POST /runs/:id/fail` | Signale un échec |

En-têtes : `x-humely-agent-id`, `x-humely-timestamp` (ms), `x-humely-signature` = signature **Ed25519** (base64url) de `METHODE\nCHEMIN\nHORODATAGE\nsha256(corps)`. Écart toléré : 5 minutes, horodatage strictement croissant. Un proxy devant l'API ne doit pas réécrire le chemin. L'organisation et la connexion sont fixées par le jeton : aucun champ ne permet de les nommer, et tout champ inconnu est refusé.

Les codes précis (`AGENT_REVOKED`, `AGENT_CLOCK_SKEW`, `ENROLLMENT_KEY_EXPIRED`, `…_EXHAUSTED`, `…_REVOKED`) ne sont donnés qu'à qui prouve détenir le jeton ou la clé : une requête inconnue ou mal signée reçoit `AGENT_UNAUTHORIZED`, sans rien apprendre.

L'API vérifie la complétude annoncée : des totaux qui ne correspondent pas donnent une collecte partielle.

## Ce qui est collecté

Comptes : `objectGUID`, `objectSid`, `sAMAccountName`, `userPrincipalName`, `displayName`, `userAccountControl`, `objectClass`, `whenCreated`, `lastLogonTimestamp`, `pwdLastSet`, `primaryGroupID`, `adminCount`, `accountExpires`, et seulement la présence de `servicePrincipalName` et `msDS-AllowedToDelegateTo`. Groupes sensibles et groupes imbriqués : identifiants, nom, membres.

Également :
- trois indicateurs de `userAccountControl` : chiffrement réversible, DES seul, « ne peut pas être délégué » ;
- sur l'objet domaine : longueur minimale, historique, durée maximale, seuil de verrouillage, complexité et stockage réversible des mots de passe, `ms-DS-MachineAccountQuota` ;
- groupes suivis en plus : Domain Controllers, RODC, Cert Publishers, Replicator, Exchange Windows Permissions, Organization Management, et Protected Users (lu pour savoir qui il protège) ;
- pour chaque groupe sensible, le **nombre** d'ordinateurs, d'autres objets et de membres illisibles (jamais leur nom).

Jamais : mot de passe, empreinte, LAPS, adresse, téléphone, inventaire des ordinateurs, GPO.

## Limites

- **Un seul domaine** par connexion, pas toute la forêt. Les membres venant d'un autre domaine sont comptés, pas résolus.
- **MFA : toujours « non vérifiable ».** Elle peut être imposée par un VPN, un RADIUS ou un fournisseur d'identité. Aucune conclusion n'est tirée des attributs AD.
- `lastLogonTimestamp` est répliqué avec jusqu'à 14 jours de retard : c'est un indice, et le seuil d'inactivité est élargi d'autant.
- Un SPN rend un compte de service *suspecté*, seuls les comptes gérés sont *certains*.
- Les ordinateurs ne sont pas collectés comme comptes, donc pas leur délégation. En revanche, un ordinateur, un autre objet ou un membre illisible dans un groupe sensible est **compté** et signalé (`AD_PRIV_NON_USER_MEMBERS`). Un membre illisible rend la collecte des groupes partielle.
- Les délégations de contrôle (ACL) ne sont pas analysées : un compte peut être très puissant sans être dans un groupe suivi.
- L'agent refuse de démarrer (`CREDENTIAL_FILE_EXPOSED`) si son fichier d'identité est lisible par Everyone, Users, Authenticated Users ou Domain Users. PowerShell et `reg.exe` sont appelés par leur chemin système, jamais via le `PATH`.
- TLS : le magasin de certificats Windows s'ajoute aux autorités intégrées (proxy d'inspection d'entreprise) ; `NODE_TLS_REJECT_UNAUTHORIZED=0` est refusé.
- L'exécutable n'est pas encore signé Authenticode (voir *Publier une version*) : son intégrité repose sur l'empreinte SHA-256 signée par Humely, contrôlée par `install.ps1`, par le navigateur au téléchargement et par le serveur avant de servir le package ou l'installateur. `install.ps1 -RequireSignature` refuse un exécutable non signé. Conséquence pour l'installateur : SmartScreen peut afficher « Windows a protégé votre ordinateur » au double-clic (`Unblock-File` avant de le déposer sur un partage).
- **Pas de MSI** : un MSI ne peut pas porter une configuration propre à chaque organisation sans être reconstruit (ou accompagné d'un `.mst`), et il exigerait WiX et un poste Windows pour la construction. L'installateur `.exe` couvre les mêmes outils (GPO, Intune Win32, Configuration Manager, PDQ). Un MSI fixe, avec le fichier de déploiement à côté, reste possible plus tard.
- Signer l'installateur Authenticode demandera de le signer **après** y avoir ajouté la configuration, côté serveur (certificat sur un HSM ou un service de signature), ou une configuration dans une zone non couverte par la signature (technique de Google Omaha). Non fait.

## Validation sous Windows

À faire une fois, sur un domaine de test, avant la mise en production (l'environnement de développement n'a pas de Windows : Wine ne fait pas tourner Node 24) :

1. Package avec NETWORK SERVICE sur un serveur membre : `install.ps1` rend 0, l'agent apparaît en ligne, une collecte réussit ; `icacls C:\ProgramData\HumelySentinel` ne montre que SYSTEM, Administrateurs et NETWORK SERVICE ; `credential.json` contient `privateKeyDpapi` et aucune clé en clair.
2. Même chose avec un gMSA (droit « Ouvrir une session en tant que tâche » accordé, puis retiré : code 60 attendu).
3. Redémarrage de la machine : signe de vie environ 5 minutes après le démarrage. Coupure réseau d'une heure : reprise seule.
4. Relance de `install.ps1` : rien ne change (même `agentId`). `install.ps1 -Reenroll` : nouvel agent, l'ancien « remplacé ».
5. Mise à jour vers une version suivante signée ; tentative avec un `manifest.json` modifié (code 50) et avec une version plus ancienne (code 50).
6. GPO de démarrage, application Intune avec `detect.ps1`, déploiement Configuration Manager : codes de retour et détection.
6 bis. Installateur `HumelySentinelSetup-<version>.exe` : double-clic (UAC, avertissement SmartScreen, console jusqu'au bout), `/quiet` en script de démarrage GPO et en application Intune Win32, relance sans effet, machine hors domaine (code 9), 11ᵉ machine (retour à l'état d'origine).
7. `uninstall.ps1` : agent « désinstallé » dans Humely, tâche, dossiers et programme supprimés.
8. Derrière un proxy d'inspection TLS dont l'autorité est dans le magasin Windows : connexion acceptée ; autorité retirée : code 22.
9. Collecteur sur un domaine réel : groupes imbriqués, groupes de plus de 1 500 membres, comptes gMSA.

Diagnostic d'un échec de lecture : `C:\ProgramData\HumelySentinel\logs` donne le code et, depuis 1.2.1, l'étape (`rootdse`, `domain_sid`, `partition`, `accounts`), le type d'exception et le HRESULT. Après correction, `HumelySentinelAgent.exe collect` (administrateur) relance la collecte sans attendre.

Le script du collecteur se vérifie sans Windows contre un faux annuaire (`test/collector-fake-directory.ps1`) ; cela prouve sa logique, ni LDAP, ni les droits, ni PowerShell 5.1.

## Publier une version (Humely)

```bash
cd agents/ad-agent
npm test
HUMELY_RELEASE_SIGNING_KEY=/chemin/hors-ligne/release-signing.pem \
AUTHENTICODE_PFX=/chemin/certificat.pfx AUTHENTICODE_PFX_PASSWORD_FILE=/chemin/mot-de-passe \
node scripts/build.mjs        # → dist/releases/<version>/
```

La construction télécharge le moteur Node.js fixé dans `runtime.lock.json` et refuse toute empreinte différente, assemble l'exécutable (esbuild, blob SEA, postject), le signe Authenticode si un certificat est fourni (osslsigncode), produit `SHA256SUMS`, `manifest.json`, `manifest.sig` (clé de publication Ed25519, gardée hors ligne ; sa clé publique est dans `release/release-keys.json` et embarquée dans l'agent) et l'archive de déploiement. Copier `dist/releases/<version>/` dans le dossier servi par l'API (`SENTINEL_AGENT_RELEASES_DIR`, par défaut `agents/ad-agent/dist/releases` à côté de l'API) : l'API vérifie la signature et chaque empreinte au chargement, et ne sert rien qui ne soit vérifié. `npm run release:keygen` crée une nouvelle clé de publication (ajouter la clé publique à `release/release-keys.json` avant de retirer l'ancienne).

`npm run checksums` liste les empreintes de la forme source de l'agent (agents 1.1 sous Node.js).
