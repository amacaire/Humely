# Humely Sentinel — Audit de la collecte Active Directory

**Avertissement :** aucune exécution sur un domaine n'a été possible. Tout ce qui suit sur le comportement LDAP réel est déduit du code et de la sémantique documentée d'ADSI et de .NET. Rien n'est observé.

## 1. Modèle de collecte

- **Exécution :** `Collect-AdSnapshot.ps1`, PowerShell 5.1, lancé par `cli.mjs run` sous l'identité de la tâche planifiée (gMSA recommandé).
- **Liaison :** `LDAP://RootDSE` sans nom de serveur. Le localisateur DNS du domaine de la machine choisit le DC. Authentification intégrée.
- **Moindre privilège :** l'architecture **fonctionne avec un compte non privilégié**, ce qui est conforme à l'attente : aucun Domain Admin. Les attributs lus sont lisibles par Authenticated Users dans une configuration par défaut. **Limite :** dans un AD durci, l'identité de collecte ne voit que ce qu'elle a le droit de lire, et le collecteur n'a aucun moyen de détecter ce qu'il ne voit pas (voir FUN-01).
- **Garanties de lecture seule :** aucun appel `CommitChanges`, `Put` ou `Set-AD*`. Seuls `FindAll`, `FindOne` et des lectures de propriétés.

## 2. Collecteurs

### 2.1 Domaine — `:44-64`

| Élément | Détail |
|---|---|
| Recherché | `defaultNamingContext`, `configurationNamingContext`, `rootDomainNamingContext`, SID du domaine, nom NetBIOS |
| Filtre | `(&(objectClass=crossRef)(nCName=<DN>))` sous `CN=Partitions` |
| Erreurs | RootDSE illisible : `AD_UNREACHABLE` |
| Limites | Nom DNS déduit en découpant le DN (correct pour des RDN `DC=`). Niveaux fonctionnels, sites, DC, relations de confiance : **non collectés** |

### 2.2 Comptes — `:66-101`

| Élément | Détail |
|---|---|
| Filtre | `(\|(&(objectCategory=person)(objectClass=user))(objectClass=msDS-GroupManagedServiceAccount)(objectClass=msDS-ManagedServiceAccount))` |
| Attributs | objectGUID, objectSid, sAMAccountName, userPrincipalName, displayName, userAccountControl, objectClass, whenCreated, lastLogonTimestamp, pwdLastSet, primaryGroupID, adminCount, servicePrincipalName (présence), msDS-AllowedToDelegateTo (présence), distinguishedName |
| Pagination | `PageSize = 1000`, `SizeLimit` par défaut (0). Avec la pagination, ADSI parcourt tous les résultats : **pas de troncature à 1 000** attendue |
| Timeouts | `ServerTimeLimit` et `ClientTimeout` par défaut. Le seul plafond est le délai de 30 min du processus (FUN-04) |
| Erreurs | `UnauthorizedAccessException` : `AD_ACCESS_DENIED` ; autre exception : `AD_READ_FAILED`. La collecte entière échoue, ce qui est correct |
| **Défauts** | `[int]$null` donne 0 pour l'UAC (FUN-03). `$completeUsers` est toujours vrai. Les objets non lisibles sont absents sans signal. `inetOrgPerson` est inclus, ce qui est correct. **Les comptes ordinateurs sont exclus** |
| Cas particuliers | krbtgt (désactivé, avec SPN) : exclu des règles « activé », ce qui est correct, mais aucune règle sur l'âge de son mot de passe. Guest et Administrator (RID 500) : traités comme des comptes ordinaires |

### 2.3 Groupes sensibles et imbrication — `:103-177`

| Élément | Détail |
|---|---|
| Recherché | Groupes par SID bien connu (512, 518, 519, 520, 526, 527, S-1-5-32-544/548/549/550/551) ; DnsAdmins **par nom** |
| Membres | Attribut `member` en **extraction par plages** (`member;range=a-b`), boucle jusqu'à `-*`. Logique correcte pour plus de 1 500 membres (non exécutée) |
| Imbrication | Parcours en largeur, `seen` empêche les cycles. Un membre inconnu donne une recherche `(&(objectClass=group)(distinguishedName=…))` avec un DN échappé selon la RFC 4515 |
| Membres étrangers | Hors du DN du domaine ou dans `ForeignSecurityPrincipals` : comptés, non résolus |
| **Défauts** | Membres non résolus, non comptés, avec `complete` maintenu (FUN-01). Catalogue incomplet (FUN-07). Une erreur en cours de parcours donne `completeGroups = false` mais **conserve les groupes déjà lus**, ce qui est correct : le run passe à `PARTIAL` |
| Groupe principal | Collecté (`primaryGroupID`) et résolu côté serveur, mais seulement pour les groupes racines (FUN-05) |

### 2.4 Normalisation (Node) — `normalize.mjs`

- La liste fermée de champs est appliquée.
- Les dates FILETIME traitent `0` et la valeur maximale comme « aucune date », ce qui est correct.
- Un compte sans GUID ou sans `sAMAccountName` est ignoré et compté, et la complétude tombe : correct.
- Membres d'un groupe : tronqués à 4 000, avec la complétude qui tombe : correct.
- L'UAC `0` passe (FUN-03).

### 2.5 Transfert et contrôle de complétude côté serveur — `sentinel-sync.service.ts:283-289`

La complétude est confirmée seulement si le nombre de lots reçus égale le total annoncé, que chaque `seq` est inférieur à ce total, et que les comptes et groupes distincts égalent les totaux. **Bon mécanisme.** Mais il ne vérifie que la cohérence entre l'agent et l'API, pas entre l'annuaire et l'agent.

## 3. Distinction des états de collecte

| État exigé par le cahier | Représentation | Fiable ? |
|---|---|---|
| Collecte complète | `COMPLETE` par jeu de données | **Non**, à cause de FUN-01 et FUN-03 |
| Collecte partielle | `PARTIAL` | Oui quand l'agent le sait |
| Collecte échouée | `ERROR` / run `FAILED` + code | Oui |
| Non applicable | Absente (pas de connexion de ce type) | Oui |
| Données indisponibles (droits) | `AD_ACCESS_DENIED` (run entier) ; pas de granularité par attribut | Partiel |
| Données insuffisantes pour conclure | `INSUFFICIENT_DATA` (contrôle) | Oui |

## 4. Couverture fonctionnelle demandée par le cahier

Légende : ✅ implémenté · ⚠️ partiel · ❌ absent

| Thème | Élément | État | Remarque |
|---|---|---|---|
| Général | Domaine, forêt (nom) | ⚠️ | Nom seulement |
| | DC, sites, OU, niveaux fonctionnels, relations de confiance | ❌ | |
| Utilisateurs | Actifs / désactivés | ⚠️ | Faux pour une UAC illisible (FUN-03) |
| | Verrouillés | ❌ | `lockoutTime` non collecté |
| | Inactifs | ⚠️ | Jamais connectés non signalés ; décalage de réplication géré (+14 j) |
| | Expirés | ❌ | `accountExpires` non collecté, comptes expirés vus comme actifs |
| | Privilégiés | ⚠️ | FUN-01, FUN-07 |
| | Comptes de service | ⚠️ | SPN = « suspecté » ; gMSA et MSA = certain |
| | Mot de passe sans expiration | ⚠️ | Seulement pour les privilégiés |
| | Attributs de sécurité anormaux | ⚠️ | PASSWD_NOTREQD, DONT_REQ_PREAUTH, délégation non contrainte. Absents : réversible, DES, RC4, `adminCount` orphelin |
| Groupes | Groupes privilégiés, imbrication, héritage | ⚠️ | Parcours correct, catalogue incomplet |
| | Permissions et délégations (ACL) | ❌ | |
| Ordinateurs | Toutes les rubriques | ❌ | Hors périmètre déclaré |
| Politiques | GPO, politique de mot de passe et de verrouillage, LDAP, Kerberos, NTLM, DNS | ❌ | |
| Relations et permissions | Délégation contrainte | ⚠️ | Collectée, non analysée |
| | RBCD, ACL, AdminSDHolder, DCSync | ❌ | |

## 5. Charge sur l'annuaire

- Un balayage paginé des comptes, plus une requête par groupe sensible, plus une requête par membre non résolu (N+1, borné aux groupes sensibles).
- Charge faible pour un DC moderne.
- Pas de throttling explicite, ni de choix de DC, ni d'un DC de site éloigné à éviter.

## 6. Plan de validation sur laboratoire (proposé)

Prérequis : domaine Windows Server 2022 d'évaluation, isolé, peuplé de données synthétiques (BadBlood ou équivalent).

Cas obligatoires :
1. Groupe de plus de 1 500 membres.
2. Imbrication à 3 niveaux avec un cycle.
3. Groupe principal non standard.
4. Ordinateur dans Domain Admins.
5. Administrateur dans une OU à lecture restreinte.
6. Compte sans `displayName` ni UPN.
7. Noms Unicode.
8. gMSA.
9. Domaine enfant avec membre de la racine.
10. DnsAdmins renommé.
11. 100 000 comptes, pour la durée et la mémoire.

Rapprocher chaque résultat d'un export de référence (`Get-ADGroupMember -Recursive`, `Get-ADUser -Filter * -Properties *`) exécuté sous un compte Domain Admin **du laboratoire uniquement**.
