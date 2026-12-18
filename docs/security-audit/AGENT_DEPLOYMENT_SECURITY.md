# Agent AD 1.2.0 : revue de sécurité du déploiement et de l'enrôlement

**2026-12-17.** Périmètre : exécutable `HumelySentinelAgent.exe`, package de déploiement (`install.ps1`, `uninstall.ps1`, `detect.ps1`, `humely-deployment.json`), jetons de déploiement, identité par machine, distribution des versions, assistant et flotte de `/sentinel/connections`. Code modifié dans l'arbre de travail : rien n'est commité ni déployé.

Légende : **E-iso** exécuté contre l'API réelle dans l'environnement isolé (`env/`) ; **E** tests unitaires ou sondes ; **C** lecture de code ; **NV** non vérifiable ici (pas de Windows : Wine ne lance pas Node 24).

## Ce qui était en place avant

| Constat | Risque |
|---|---|
| Node.js requis sur chaque machine, installation manuelle en 6 étapes (copie, `config.json`, `icacls`, enrôlement, tâche planifiée à la main) | Déploiement de masse impossible ; erreurs de droits NTFS probables ; Node à maintenir |
| Un jeton par agent, saisi à la main sous l'identité de l'agent | Impraticable en GPO ou Intune ; incite à réutiliser ou à partager un jeton |
| Paquet non signé, empreintes publiées à part, aucune vérification de mise à jour | Mise à jour par simple remplacement de fichiers |
| Aucune désinstallation côté Humely, aucun état de flotte | Identités orphelines actives ; « dernier contact » seul indicateur |
| Battement de cœur seulement lors d'une collecte | Un agent arrêté ne se voit qu'au bout d'un jour |

## Menaces et parades

### Le jeton de déploiement (`hse_…`)

| Exigence | Mise en œuvre | Vérif. |
|---|---|---|
| Courte durée, configurable | 1 h à 7 j (défaut 24 h, 72 h pour les modes de masse) | E-iso |
| Portée limitée | Rattaché à une organisation **et** une connexion, fixées à l'émission ; aucun champ de la requête ne peut les nommer | E-iso (`an enrollment cannot name an organisation`) |
| Usage limité | 1 à 10 machines ; consommation sous `SELECT … FOR UPDATE` : pas de dépassement en concurrence | E-iso (enrôlements simultanés au-delà du quota) |
| Révocable | Bouton dans la flotte ; la déconnexion de l'annuaire révoque ses jetons | E-iso, navigateur |
| Stocké haché | SHA-256 seul en base ; affiché nulle part après l'émission ; réponses `Cache-Control: no-store` | E-iso, C |
| Jamais dans une URL, un argument, l'historique ou un journal | Corps de requête uniquement ; fichier `humely-deployment.json` ; aucune option CLI ne l'accepte (`--token` refusé en `USAGE`) ; saisie masquée ou variable d'environnement en dernier recours ; filtrage `hse_…` dans les journaux de l'agent et d'`install.ps1` ; absent du journal d'audit et du journal de l'API | E-iso (`no token in the audit trail`, `no token in the API log`), E |
| Jamais un secret permanent | Il n'authentifie que l'enrôlement ; chaque machine reçoit ensuite sa propre clé ; il est effacé du disque après usage (ou dès qu'il est refusé définitivement) | E-iso (exécutable : `the token is deleted after use`) |
| Pas d'oracle | Un jeton inconnu reçoit `AGENT_UNAUTHORIZED` ; « expiré », « épuisé », « révoqué » ne sont dits qu'à qui présente le bon jeton ; limite de 10 enrôlements par minute et par adresse | E-iso |

**Compromission du compte ou de l'outil de déploiement.** Celui qui contrôle la GPO, Intune ou le partage exécute déjà du code en SYSTEM sur les machines ciblées : le package n'élargit pas ce pouvoir. Côté Humely, le jeton ne permet, pendant sa validité et dans la limite des usages restants, que d'enrôler des agents de **cette** connexion. Ils apparaissent dans la flotte (nom de machine, date, jeton d'origine) et se révoquent un par un. Il ne donne accès à aucune donnée déjà collectée, à aucun autre agent ni à aucune autre organisation.

**Risque résiduel** : un agent illégitime enrôlé avec un jeton volé peut envoyer une collecte fabriquée pour ce domaine (la vérification `DOMAIN_MISMATCH` ne porte que sur le nom de domaine). Parades : durée et usages courts, révocation, flotte visible. Recommandation : générer un package par vague de déploiement et révoquer le jeton dès les agents apparus (l'assistant le dit).

### L'identité de chaque agent

| Exigence | Mise en œuvre | Vérif. |
|---|---|---|
| Unique par machine | Clé Ed25519 générée sur la machine ; empreinte du `MachineGuid` : une réinstallation **remplace** l'agent (`REPLACED`) au lieu d'en ajouter un | E-iso |
| Protégée localement | Clé privée chiffrée par DPAPI (CurrentUser) **sous le compte de l'agent**, d'où l'enrôlement fait par la tâche planifiée, pas par l'installateur ; fichier refusé s'il est lisible par Everyone, Users, Authenticated Users ou Domain Users | E (simulé), **NV** (DPAPI réel) |
| Jamais transmise | Humely ne reçoit que la clé publique ; une clé publique déjà utilisée par un autre agent est refusée | E-iso |
| Renouvelable | Rotation automatique à 90 jours, signée par l'ancienne clé ; reprise après interruption (`credential.json.next`) ; les agents HMAC (protocole 1) passent ainsi au protocole 2 | E-iso, E |
| Révocable | Par l'administrateur, par la déconnexion, par la désinstallation (`/deregister`, signé) ; raison enregistrée et affichée | E-iso, navigateur |
| Isolation | `organization_id` et `connection_id` lus depuis l'agent authentifié, jamais depuis le client ; un agent de A ne voit ni n'écrit rien de B | E-iso |
| Anti-rejeu, horloge | Horodatage strictement croissant, ±5 min ; `AGENT_CLOCK_SKEW` n'est révélé qu'après une signature valide | E-iso (`a forged request learns nothing about the clock or the agent`) |

### Installation sur la machine

| Exigence | Mise en œuvre | Vérif. |
|---|---|---|
| Moindre privilège à l'exécution | Tâche sous gMSA ou NETWORK SERVICE, `RunLevel Limited`. Un compte utilisateur avec mot de passe est refusé. SYSTEM n'est que le contexte d'installation de l'outil de déploiement | E (commandes générées), **NV** |
| Droits NTFS stricts | `C:\ProgramData\HumelySentinel` : héritage coupé, SYSTEM et Administrateurs en contrôle total, compte de l'agent en modification, rien d'autre ; enfants réinitialisés | E (commandes `icacls` générées), **NV** |
| Le jeton ne traverse que des zones restreintes | `install.ps1` → `HumelySentinelAgent.exe install` (lecture du fichier, pas d'argument) → `enrollment.token` écrit **après** la restriction du dossier → lu par la tâche → effacé | E, **NV** |
| Pas d'injection dans les scripts | Les scripts PowerShell générés sont fixes ; les valeurs (compte, chemins) passent par des variables d'environnement `HSA_*`, jamais concaténées | C, E |
| Collecteur intègre | Copie embarquée dans l'exécutable, réécrite à l'installation, empreinte vérifiée avant chaque collecte (`COLLECTOR_TAMPERED`) | E-iso (Linux), E |
| Binaires système par chemin absolu | `powershell.exe`, `reg.exe`, `icacls.exe`, `whoami.exe` par leur chemin `%SystemRoot%\System32` ; la tâche passe par les cmdlets ScheduledTasks | C |
| TLS | Vérification non désactivable (`NODE_TLS_REJECT_UNAUTHORIZED=0` refusé) ; magasin Windows ajouté pour les proxys d'inspection d'entreprise ; échec de certificat distingué (`TLS_CERTIFICATE_INVALID`, non réessayé) | E, **NV** (magasin Windows) |
| Journaux sans secret | JSON par ligne ; jetons, clés PEM, champs nommés secret/token/key/authorization et blocs de plus de 120 caractères masqués ; 14 jours | E, E-iso (`logs and report … hold neither token nor key`) |

### Distribution et mises à jour

| Exigence | Mise en œuvre | Vérif. |
|---|---|---|
| Version explicite | `manifest.json` : version, date, moteur, plateforme, empreinte de chaque fichier | E-iso |
| Authenticité | Manifeste signé par une clé Ed25519 de publication **hors ligne** ; clé publique embarquée dans l'agent et lue par l'API | E-iso, E |
| Le serveur ne sert que du vérifié | Au chargement : signature, empreinte de chaque fichier et de chaque entrée du zip ; taille revérifiée avant de servir ; liste blanche des fichiers ; pas de traversée de chemin | E-iso |
| Package personnalisé sans réécriture | `humely-deployment.json` ajouté en fin de zip, en flux ; zip relu et testé | E-iso, navigateur (`testzip`) |
| Intégrité côté administrateur | Empreintes affichées dans Humely ; chaque fichier téléchargé seul est **vérifié par le navigateur** (WebCrypto) avant d'être enregistré ; `install.ps1` contrôle `SHA256SUMS` et Authenticode | navigateur, **NV** (`install.ps1`) |
| Pas de retour arrière | `update` exige une version strictement plus récente, signée, aux empreintes exactes, **vérifiée par la version installée** ; ancien exécutable restauré en cas d'échec | E |
| Pas de mise à jour poussée | Aucune mise à jour automatique, aucune voie de commande : un serveur Humely compromis ne peut pas faire exécuter de code aux agents installés | C |
| Authenticode | Pris en charge par la construction (`osslsigncode`) ; **aucun certificat aujourd'hui**, l'exécutable est livré non signé et l'interface le dit | E (signature retirée de `node.exe` avant injection) |

**Risque résiduel, nouvelles installations** : `SHA256SUMS` est dans le même package que l'exécutable, il détecte une corruption, pas une substitution. Sans Authenticode, un serveur Humely compromis (ou un partage de déploiement modifiable par un tiers) pourrait faire installer un exécutable piégé sur une **nouvelle** machine. Les machines déjà installées sont protégées par la vérification de la signature hors ligne. Parades : certificat Authenticode (signé hors du serveur) puis `install.ps1 -RequireSignature` ; en attendant, comparer l'empreinte de l'exécutable affichée dans Humely avec une source indépendante (notes de version).

### Installateur à fichier unique (`HumelySentinelSetup-<version>.exe`, 2026-12-18)

| Menace | Parade | Preuve |
|---|---|---|
| Le jeton voyage dans un `.exe` diffusé | Même exposition que le zip : jeton limité en machines et en durée, révocable ; l'assistant avertit (partage restreint, pas d'e-mail). Route `deployment-installer` : permission `sentinel.connections.manage`, 10/min, `Cache-Control: no-store`, `nosniff`, en pièce jointe. Organisation et connexion prises dans le JWT, jamais dans la requête (404 pour une autre organisation). | E-iso |
| Le jeton reste sur la machine | Seuls les octets de l'exécutable (longueur du bloc de fin) sont copiés dans Program Files ; le jeton passe dans `enrollment.token`, effacé après usage comme avec le zip. `info` n'affiche jamais le jeton. | E, E-iso |
| Un installateur altéré | L'API concatène l'exécutable **vérifié** (manifeste signé, empreinte) relu sur disque, taille recontrôlée ; bloc de fin à format et longueur bornés (64 Kio), refusé sinon (`DEPLOYMENT_INVALID`). L'installateur lui-même n'est pas signé (voir plus bas). | E, E-iso |
| Signature Authenticode cassée par l'ajout | L'API détecte la table de sécurité PE et refuse de construire l'installateur pour un exécutable signé (`409 AGENT_INSTALLER_UNAVAILABLE`) : le zip reste proposé. | E |
| Installation sur la mauvaise machine | Hors domaine : refus avant toute écriture (code 9). Machine refusée par Humely (limite, jeton épuisé, révoqué, module coupé) lors d'une première installation : programme, tâche, configuration et jeton supprimés. | E |
| Élévation | Double-clic sans droits : relance par UAC (`Start-Process -Verb RunAs`), refus explicite si l'utilisateur décline ; aucun service ni droit permanent ajouté. | E (simulé), NV |

### Interface (`/sentinel/connections`)

- Créer un jeton, télécharger un package, révoquer : `sentinel.connections.manage`. Voir la flotte et la version : `sentinel.view`. Le jeton n'est jamais affiché dans la page : il n'existe que dans le fichier téléchargé.
- Aucun état n'est inventé : en ligne / en erreur / hors ligne / en attente / révoqué viennent des dates et codes reçus par Humely. Le succès de l'assistant n'est annoncé qu'une fois le fichier reçu par le navigateur, et l'enrôlement n'est compté qu'une fois accepté par Humely.
- Aucune action à distance prétendue : « mettre à jour », « désinstaller », « diagnostiquer » sont des commandes à exécuter sur la machine, présentées comme telles.

## Ce qui reste à faire avant la production

1. **Clé de publication** : celle de développement (`/root/.config/humely-release/release-signing-2026-12.pem`) a été générée sur ce serveur. La sortir du serveur, ou en générer une neuve hors ligne (`npm run release:keygen`), remplacer la clé publique dans `release/release-keys.json`, reconstruire.
2. **Certificat Authenticode** (EV ou OV) et signature à la construction ; puis `-RequireSignature` recommandé dans les déploiements.
3. **Validation sous Windows** : liste dans `docs/integrations/sentinel-ad-agent.md` (*Validation sous Windows*). Points de sécurité à observer en priorité : ACL réelles du dossier de données, chiffrement DPAPI effectif sous gMSA et NETWORK SERVICE, effacement d'`enrollment.token`, refus d'une mise à jour altérée ou plus ancienne.
4. Migration 0122 (ajouts seulement ; retour arrière `api/drizzle/rollback/0122_sentinel_agent_deployment.down.sql`).
5. **Signer l'installateur** : il faudra signer chaque `HumelySentinelSetup.exe` après y avoir ajouté la configuration (signature côté serveur, clé sur HSM ou service de signature) ou placer la configuration hors de la zone signée (technique « tagging » de Google Omaha). D'ici là, SmartScreen avertit au double-clic.

**Publié en production le 2026-12-18 (10:24 UTC)** : version 1.2.0 (clé de développement, voir point 1), API et interface. nginx ouvre à tout Internet `/api/v1/sentinel/agent/` et `/api/v1/health` seulement ; le reste d'`app.humely.fr` garde sa liste d'adresses autorisées (vérifié depuis une adresse non autorisée ; voir `ops/DEPLOY-P0-P3.md`).

## Preuves

- `evidence/verify-agent-deployment.mjs` : 57 contrôles contre l'API (jetons, concurrence, expiration, révocation, remplacement, limite, isolation, rotation, désinstallation, codes, package, installateur à fichier unique, téléchargements, audit et journaux sans jeton). Dernière exécution (2026-12-18) : 57/57.
- `evidence/verify-agent-executable.mjs` : l'exécutable (version Linux de la même construction) dans un conteneur **sans Node.js**, sous un compte non privilégié : enrôlement par la tâche, effacement du jeton, droits du fichier d'identité, collecte, second agent coordonné, jeton épuisé (12), `status`, `diagnose`, rotation, révocation (14), réseau coupé (20), configuration illisible (3) ; installateur produit par l'API ajouté au binaire : il s'exécute encore, `info` lit la configuration sans montrer le jeton, double-clic et `/quiet` hors Windows s'arrêtent (8). Dernière exécution (2026-12-18) : 26/26.
- `agents/ad-agent/test/deployment.test.mjs` : 29 tests (codes, journaux, planification, versions, identité, commandes Windows générées, installation, mise à jour, désinstallation, diagnostic) ; avec les tests existants, 67/67 (2026-12-18 : bloc de fin, interrupteurs silencieux, installation depuis la configuration intégrée sans jeton dans Program Files, relance sans effet, refus hors domaine, retour à l'état d'origine).
- Scripts PowerShell : analyseur de PowerShell 7 et PSScriptAnalyzer sans erreur ni avertissement (`install.ps1`, `uninstall.ps1`, `detect.ps1`, collecteur, scripts embarqués).
- Interface : parcours navigateur (Playwright) sur l'environnement isolé, 20/20 : flotte réelle, détails, assistant Intune avec gMSA, téléchargement et contenu du package, enrôlement suivi en direct, téléchargement d'un fichier vérifié par empreinte, révocation d'un jeton, aucune erreur de console. 2026-12-18 : assistant GPO avec l'installateur, 9/9 (choix par défaut, téléchargement de `HumelySentinelSetup-1.2.0.exe`, bloc de fin et configuration conformes, étapes `/quiet` sans `install.ps1`).
