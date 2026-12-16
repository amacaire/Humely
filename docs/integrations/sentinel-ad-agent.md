# Agent Active Directory de Sentinel

Lit un domaine Active Directory en lecture seule et envoie le résultat à Humely en HTTPS sortant. Aucun port entrant, aucun contrôleur de domaine exposé, aucun droit Domain Admin. Humely ne peut envoyer aucune commande à l'agent : toute réponse est un accusé de réception.

> **État :** le cœur Node (`src/`) est testé, y compris contre l'API, avec des données synthétiques. Le collecteur `collector/Collect-AdSnapshot.ps1` **n'a jamais été exécuté**. Validez-le sur un domaine de test avant tout usage, et comparez son résultat à ce que vous attendez (groupes imbriqués, groupes de plus de 1 500 membres, comptes gMSA).

## Prérequis

- Une machine Windows membre du domaine, avec PowerShell 5.1 ou plus et Node.js 20 ou plus. Pas un contrôleur de domaine.
- HTTPS sortant vers l'API Humely, LDAP vers un contrôleur de domaine.
- Un compte de lecture : un gMSA de préférence, sans aucun groupe privilégié. Un membre de *Domain Users* peut en général lire les attributs collectés.

## Ce qui est collecté

Comptes : `objectGUID`, `objectSid`, `sAMAccountName`, `userPrincipalName`, `displayName`, `userAccountControl`, `objectClass`, `whenCreated`, `lastLogonTimestamp`, `pwdLastSet`, `primaryGroupID`, `adminCount`, et seulement la présence de `servicePrincipalName` et `msDS-AllowedToDelegateTo`. Groupes sensibles et groupes imbriqués : identifiants, nom, membres.

Depuis la version 1.1.0, également :
- `accountExpires` (un compte expiré n'est plus compté comme actif) ;
- trois indicateurs de `userAccountControl` : chiffrement réversible, DES seul, « ne peut pas être délégué » ;
- sur l'objet domaine : longueur minimale, historique, durée maximale, seuil de verrouillage, complexité et stockage réversible des mots de passe, `ms-DS-MachineAccountQuota` ;
- groupes suivis en plus : Domain Controllers, RODC, Cert Publishers, Replicator, Exchange Windows Permissions, Organization Management, et Protected Users (lu pour savoir qui il protège) ;
- pour chaque groupe sensible, le **nombre** d'ordinateurs, d'autres objets et de membres illisibles (jamais leur nom).

Jamais : mot de passe, empreinte, LAPS, adresse, téléphone, inventaire des ordinateurs, GPO.

## Installation

1. Dans Humely : *Sentinel* → *Connexions* → *Connecter un Active Directory*, puis *Enrôler un agent*. Copiez le jeton (usage unique, 24 heures).
2. Vérifiez l'empreinte du paquet reçu, copiez `agents/ad-agent` dans `C:\Program Files\HumelySentinel`. Signez le script selon votre politique (`RemoteSigned` est utilisé).
3. Créez `C:\ProgramData\HumelySentinel\config.json` d'après `config.example.json`.
4. Restreignez le dossier à l'identité de l'agent et aux administrateurs :
   ```powershell
   icacls C:\ProgramData\HumelySentinel /inheritance:r /grant "CORP\svc-humely$:(OI)(CI)M" "Administrators:(OI)(CI)F"
   ```
5. Sous l'identité de l'agent, enrôlez. Le jeton passe par une variable, jamais par la ligne de commande :
   ```powershell
   $env:HUMELY_ENROLLMENT_TOKEN = "<jeton>"
   node "C:\Program Files\HumelySentinel\src\cli.mjs" enroll --config C:\ProgramData\HumelySentinel\config.json
   Remove-Item Env:\HUMELY_ENROLLMENT_TOKEN
   ```
6. Planifiez une collecte quotidienne sous cette identité :
   ```powershell
   $action = New-ScheduledTaskAction -Execute node -Argument '"C:\Program Files\HumelySentinel\src\cli.mjs" run --config C:\ProgramData\HumelySentinel\config.json'
   $trigger = New-ScheduledTaskTrigger -Daily -At 2am
   $principal = New-ScheduledTaskPrincipal -UserId 'CORP\svc-humely$' -LogonType Password
   Register-ScheduledTask -TaskName 'Humely Sentinel' -Action $action -Trigger $trigger -Principal $principal
   ```

## Vérifier

```powershell
node src\cli.mjs heartbeat --config C:\ProgramData\HumelySentinel\config.json
node src\cli.mjs run --config C:\ProgramData\HumelySentinel\config.json
```

La page *Connexions* montre le dernier contact, la version, chaque collecte et ce qu'elle a lu. Les journaux portent des nombres et des codes : ni nom de compte, ni secret.

| Code | Sens |
|---|---|
| `AD_UNREACHABLE` | Annuaire injoignable |
| `AD_ACCESS_DENIED` | L'identité n'a pas le droit de lire |
| `AD_READ_FAILED` | La lecture a échoué |
| `COLLECTOR_FAILED`, `COLLECTOR_INVALID_OUTPUT` | Le script a échoué ou produit un résultat illisible |
| `UPLOAD_REFUSED` | Humely a refusé une partie de l'envoi |
| `DOMAIN_MISMATCH` | Ce n'est pas le domaine de cette connexion |

Une collecte échouée s'affiche comme telle. Les constats existants ne sont pas résolus pour autant.

**Durée.** L'agent lit l'annuaire **avant** d'ouvrir la collecte chez Humely : le délai de Humely (30 minutes sans signe de vie) ne porte que sur l'envoi. La lecture elle-même est limitée à 30 minutes par défaut, réglable pour un grand domaine dans `config.json` : `"collector": { "mode": "powershell", "timeoutMinutes": 120 }` (5 à 240).

**Format.** Depuis la version 1.1.0, le collecteur écrit une ligne JSON par objet, au fil de la lecture, et termine par une ligne de clôture. Une sortie interrompue (sans cette ligne) est refusée (`COLLECTOR_INVALID_OUTPUT`), jamais prise pour une collecte complète. Réouvrir une collecte alors que la précédente est encore ouverte l'abandonne (`AGENT_RESTARTED`) ; une clôture répétée est acquittée.

**Volume.** Humely refuse un envoi au-delà de 120 Mo par collecte, ou de 250 Mo en attente pour l'organisation (`RUN_TOO_LARGE`, `ORGANIZATION_UPLOAD_QUOTA`). Il limite aussi le nombre de connexions AD (20 par organisation) et d'agents actifs ou en attente (10 par connexion).

## Protocole (version 1)

| Route (`/api/v1/sentinel/agent`) | Rôle |
|---|---|
| `POST /enroll` | Échange le jeton contre un `agentId`, en enregistrant la **clé publique** Ed25519 de l'agent. Aucun secret n'est renvoyé |
| `POST /heartbeat` | Version et dernière erreur |
| `POST /runs` | Ouvre une collecte |
| `POST /runs/:id/chunks` | Envoie un lot (500 objets au plus, corps de 200 ko au plus), idempotent par numéro |
| `POST /runs/:id/complete` | Clôt, avec les totaux |
| `POST /runs/:id/fail` | Signale un échec |

En-têtes : `x-humely-agent-id`, `x-humely-timestamp` (ms), `x-humely-signature` = signature **Ed25519** (base64url), par la clé privée de l'agent, de `METHODE\nCHEMIN\nHORODATAGE\nsha256(corps)` (protocole 2, agent 1.1.0). La clé privée est générée sur la machine à l'enrôlement et ne la quitte jamais : Humely ne conserve que la clé publique. Les agents enrôlés avant 1.1.0 (HMAC avec un secret partagé, protocole 1) restent acceptés jusqu'à leur réenrôlement ; tout **nouvel** enrôlement exige une clé publique. Écart toléré : 5 minutes, horodatage strictement croissant (l'horloge de la machine doit être juste). Un proxy devant l'API ne doit pas réécrire le chemin. L'organisation et la connexion sont fixées à l'émission du jeton : aucun champ ne permet de les nommer, et tout champ inconnu est refusé.

L'API vérifie la complétude annoncée : des totaux qui ne correspondent pas donnent une collecte partielle.

## Limites

- **Un seul domaine** par connexion, pas toute la forêt. Les membres venant d'un autre domaine sont comptés, pas résolus.
- **MFA : toujours « non vérifiable ».** Elle peut être imposée par un VPN, un RADIUS ou un fournisseur d'identité. Aucune conclusion n'est tirée des attributs AD.
- `lastLogonTimestamp` est répliqué avec jusqu'à 14 jours de retard : c'est un indice, et le seuil d'inactivité est élargi d'autant.
- Un SPN rend un compte de service *suspecté*, seuls les comptes gérés sont *certains*.
- Les ordinateurs ne sont pas collectés comme comptes, donc pas leur délégation. En revanche, un ordinateur, un autre objet ou un membre illisible dans un groupe sensible est **compté** et signalé (`AD_PRIV_NON_USER_MEMBERS`, agent 1.1.0). Un membre illisible rend la collecte des groupes partielle.
- Sous Windows, la clé privée de l'agent est chiffrée par DPAPI pour le compte qui a fait l'enrôlement : **enrôlez sous l'identité qui fera tourner l'agent**, sinon il ne pourra pas la lire. Pour stocker la clé sans DPAPI (déconseillé), mettre `"credentialProtection": "file"` dans `config.json`. **Le chiffrement DPAPI n'a pas encore été exécuté sur une vraie machine Windows.**
- L'agent refuse de démarrer (`CREDENTIAL_FILE_EXPOSED`) si `credential.json` est lisible par Everyone, Users, Authenticated Users ou Domain Users. Restreignez-le comme indiqué à l'installation.
- PowerShell est appelé par son chemin système (`%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe`), jamais via le `PATH`.
- Empreintes du paquet : `npm run checksums` produit la liste SHA-256, publiée par Humely à part. Comparez-la avec `Get-FileHash -Algorithm SHA256` avant d'installer.
- Les délégations de contrôle (ACL) ne sont pas analysées : un compte peut être très puissant sans être dans un groupe suivi.

## Révoquer, mettre à jour, désinstaller

**Révoquer :** *Connexions* → *Révoquer*. Effet immédiat : ses requêtes sont refusées. Pour changer de clé (ou passer un agent 1.0.0 au protocole 2), enrôlez un nouvel agent, puis révoquez l'ancien.

**Mettre à jour :** il n'y a pas de mise à jour automatique, volontairement. Remplacez les fichiers après vérification de l'empreinte ; le fichier d'identifiants est conservé.

**Désinstaller :**
```powershell
Unregister-ScheduledTask -TaskName 'Humely Sentinel' -Confirm:$false
Remove-Item -Recurse "C:\Program Files\HumelySentinel", "C:\ProgramData\HumelySentinel"
```
