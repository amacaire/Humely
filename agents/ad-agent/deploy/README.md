# Humely Sentinel : agent Active Directory, package de déploiement

Ce package installe l'agent qui lit votre Active Directory **en lecture seule** et envoie le résultat à Humely en **HTTPS sortant**. Aucun port entrant, aucun droit d'administrateur du domaine, **aucun Node.js ni autre logiciel à installer** : `HumelySentinelAgent.exe` contient tout.

| Fichier | Rôle |
|---|---|
| `HumelySentinelAgent.exe` | L'agent (exécutable autonome, 64 bits) |
| `install.ps1` | Installation, mise à niveau et réparation silencieuses (point d'entrée de tous les outils) |
| `uninstall.ps1` | Désinstallation propre |
| `detect.ps1` | Règle de détection pour Intune et Configuration Manager |
| `humely-deployment.json` | **Propre à votre organisation** : adresse de Humely, jeton d'enrôlement temporaire, compte d'exécution |
| `manifest.json`, `manifest.sig`, `SHA256SUMS` | Version, empreintes et signature Humely |

## Avant de déployer

1. **Où installer.** L'agent lit tout le domaine : **un ou deux serveurs membres par domaine suffisent** (le second prend le relais si le premier est éteint ; ils se coordonnent pour ne pas lire l'annuaire deux fois). Ne le déployez pas sur tous les postes : chaque agent consomme une place (10 au plus par connexion) et Humely refuse les suivants.
2. **Prérequis** : Windows Server 2016 / Windows 10 (build 14393) ou plus récent, 64 bits, membre du domaine, PowerShell 5.1 (inclus dans Windows), HTTPS sortant (443) vers l'adresse de Humely indiquée dans `humely-deployment.json`, LDAP vers un contrôleur de domaine. Un contrôleur de domaine fonctionne mais n'est pas recommandé.
3. **Compte d'exécution** (choisi dans Humely, écrit dans `humely-deployment.json`) :
   - **Compte ordinateur** (`NETWORK SERVICE`) : rien à préparer. L'agent lit l'annuaire avec le compte ordinateur de la machine, qui en a le droit par défaut.
   - **gMSA** (recommandé sur un serveur partagé avec d'autres services) : un compte de service géré dédié, sans mot de passe à gérer. À préparer une fois :
     ```powershell
     # Une fois par forêt, si ce n'est pas déjà fait : Add-KdsRootKey -EffectiveImmediately
     New-ADServiceAccount -Name svc-humely -DNSHostName svc-humely.corp.example -PrincipalsAllowedToRetrieveManagedPassword "Serveurs Humely Sentinel"
     ```
     Mettez les serveurs de l'agent dans le groupe autorisé (et redémarrez-les), et donnez au gMSA le droit **« Ouvrir une session en tant que tâche »** (GPO : *Configuration ordinateur > Stratégies > Paramètres Windows > Paramètres de sécurité > Stratégies locales > Attribution des droits utilisateur*). Aucun groupe privilégié n'est nécessaire : un membre de *Domain Users* lit les attributs collectés.
4. **Protégez `humely-deployment.json`** pendant sa durée de validité : il contient un jeton qui permet d'enrôler un nombre limité de machines. Ce n'est pas un secret permanent : il expire (date affichée dans Humely), ne sert qu'au nombre de machines prévu, se révoque en un clic, et chaque machine reçoit ensuite sa propre identité. Sur un partage réseau, n'en donnez la lecture qu'aux ordinateurs ciblés.

## Installer

Toutes les méthodes exécutent la même commande, en administrateur ou en SYSTEM, depuis le dossier du package :

```
powershell.exe -NoProfile -ExecutionPolicy Bypass -File install.ps1
```

Le script vérifie les prérequis et l'intégrité du package, installe l'agent dans `C:\Program Files\Humely\Sentinel Agent`, crée `C:\ProgramData\HumelySentinel` (lisible seulement par SYSTEM, les administrateurs et le compte de l'agent), crée la tâche planifiée `\Humely\Sentinel Agent`, enrôle la machine et **attend la confirmation de Humely** avant de rendre 0. Il est **idempotent** : le relancer ne crée ni seconde installation ni second agent.

### Manuellement (une machine)
Copiez le dossier, ouvrez PowerShell **en administrateur** dans ce dossier, lancez la commande ci-dessus. Sans `humely-deployment.json`, `HumelySentinelAgent.exe install` demande le jeton en saisie masquée.

### Stratégie de groupe (GPO)
1. Copiez le dossier sur un partage lisible par les **comptes ordinateurs** des serveurs ciblés (`\\fichiers\deploiement$\HumelySentinel`), pas par tous les utilisateurs.
2. GPO liée à l'OU (ou filtrée sur le groupe) des serveurs de l'agent : *Configuration ordinateur > Stratégies > Paramètres Windows > Scripts > Démarrage*, onglet **Scripts PowerShell** : `\\fichiers\deploiement$\HumelySentinel\install.ps1`.
3. Au redémarrage suivant, le script s'exécute en SYSTEM. Les démarrages suivants ne changent rien (idempotent).

### Microsoft Intune (application Win32)
1. Emballez le dossier : `IntuneWinAppUtil.exe -c <dossier> -s install.ps1 -o <sortie>`.
2. Commande d'installation : `powershell.exe -NoProfile -ExecutionPolicy Bypass -File install.ps1` ; désinstallation : `powershell.exe -NoProfile -ExecutionPolicy Bypass -File uninstall.ps1` ; comportement : **Système**.
3. Détection : *Utiliser un script de détection personnalisé* → `detect.ps1`.
4. Codes de retour : `0` succès ; tout autre code est un échec (voir la table ci-dessous). Ciblez un groupe d'appareils contenant les serveurs de l'agent.

### Configuration Manager (SCCM / MECM)
Application, type de déploiement *Programme d'installation par script* : mêmes commandes qu'Intune, *Installer pour le système*, *Que l'utilisateur soit connecté ou non*, méthode de détection *Script personnalisé* (PowerShell) → `detect.ps1`. Codes de retour : 0 = succès.

### PDQ Deploy
Étape **PowerShell** (ou *Install* avec `install.ps1`), cochez *Copier le dossier entier* (*Include Entire Directory*), exécution en *Deploy User* administrateur ou *Local System*, code de succès `0`. Désinstallation : un second package avec `uninstall.ps1`.

### PowerShell à distance
```powershell
$servers = 'SRV-GEST-01', 'SRV-GEST-02'
foreach ($s in $servers) {
  $session = New-PSSession -ComputerName $s
  Copy-Item -Path .\HumelySentinel-Deployment -Destination 'C:\Windows\Temp\' -Recurse -ToSession $session -Force
  Invoke-Command -Session $session { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File C:\Windows\Temp\HumelySentinel-Deployment\install.ps1; "exit $LASTEXITCODE" }
  Invoke-Command -Session $session { Remove-Item C:\Windows\Temp\HumelySentinel-Deployment -Recurse -Force }
  Remove-PSSession $session
}
```

## Ensuite

- La page **Sentinel > Connexions** de Humely montre chaque agent (machine, version, dernier signe de vie, dernière erreur) dès sa première minute.
- La tâche planifiée s'exécute **toutes les heures et au démarrage** : signe de vie à chaque fois, lecture de l'annuaire **une fois par jour** (configurable), reprise automatique après un redémarrage ou une coupure.
- Sur la machine : `"C:\Program Files\Humely\Sentinel Agent\HumelySentinelAgent.exe" status` (état), `diagnose` (contrôles réseau, DNS, certificat, horloge, identité, annuaire, sans aucune donnée secrète ; `--output rapport.json` pour le support), `collect` (collecte immédiate).
- Journaux : `C:\ProgramData\HumelySentinel\logs` (JSON, 14 jours, sans jeton, sans clé, sans nom de compte).

## Mettre à jour, désinstaller

- **Mise à jour** : téléchargez le nouveau package dans Humely et redéployez-le avec le même outil. `install.ps1` fait vérifier la nouvelle version **par la version installée** (signature Humely, empreinte, version strictement plus récente : pas de retour arrière) avant de la remplacer. Il n'y a pas de mise à jour automatique : Humely ne peut pas pousser de code sur vos machines.
- **Désinstallation** : `uninstall.ps1` (révoque l'agent dans Humely, supprime la tâche, les données et le programme ; `-KeepData` garde `C:\ProgramData\HumelySentinel`).

## Codes de sortie

| Code | Signification | Que faire |
|---|---|---|
| 0 | Succès | — |
| 3 | Fichier de déploiement ou configuration invalide | Retéléchargez le package |
| 5 | Pas encore enrôlé | Voir `status` |
| 7 | Droits administrateur requis | Exécutez en administrateur ou SYSTEM |
| 8 | Système non pris en charge | Windows Server 2016 / Windows 10 64 bits ou plus récent |
| 9 | Machine hors domaine | Installez sur un membre du domaine |
| 10 | Jeton inconnu ou déjà utilisé | Nouveau package |
| 11 | Jeton expiré | Nouveau package |
| 12 | Jeton épuisé (nombre de machines atteint) | Nouveau package |
| 13 | Jeton révoqué | Nouveau package |
| 14 | Agent révoqué dans Humely | `install.ps1 -Reenroll` avec un nouveau package |
| 15 | Trop d'agents sur cette connexion | Révoquez un agent inutile |
| 16 | Module Sentinel inactif ou organisation suspendue | Contactez votre administrateur Humely |
| 20 | Humely injoignable | Accès HTTPS sortant, proxy |
| 21 | DNS | Résolution du nom de Humely |
| 22 | Certificat non reconnu | Proxy d'inspection TLS : installez son autorité racine dans le magasin Windows de la machine |
| 23 | Horloge décalée | `w32tm /resync` |
| 24 | Erreur côté Humely | Réessayez ; support avec `diagnose --output` |
| 30, 31 | Annuaire illisible ou injoignable | Compte d'exécution, contrôleur de domaine, DNS |
| 32 | Collecteur absent, modifié ou en échec | Réinstallez |
| 40, 41 | Identité locale illisible ou exposée | Réinstallez (`-Reenroll`) |
| 50 | Package non vérifié (empreinte, signature, version plus ancienne) | Retéléchargez depuis Humely |
| 60 | Tâche planifiée impossible à créer ou en échec | Compte d'exécution, droit « Ouvrir une session en tant que tâche » |
| 61 | Confirmation de Humely non reçue dans le délai | `status`, `diagnose` |

## Sécurité, en bref

- Chaque machine génère sa **propre clé** (Ed25519) à l'enrôlement ; la clé privée ne quitte jamais la machine et est **chiffrée par DPAPI** pour le compte de l'agent. Humely ne connaît que la clé publique. La clé est **renouvelée tous les 90 jours**, automatiquement.
- Une identité compromise se révoque seule dans Humely, sans toucher aux autres agents.
- Toutes les requêtes sont **signées, horodatées et non rejouables**, en TLS vérifié (le magasin de certificats Windows est pris en compte ; la vérification ne peut pas être désactivée).
- L'agent n'exécute que son collecteur, embarqué et vérifié à chaque collecte ; **aucune réponse de Humely n'est interprétée comme une commande**.
