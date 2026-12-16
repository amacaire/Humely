# Intégration Microsoft 365 / Microsoft Entra ID

Connecte l'annuaire Microsoft 365 d'une organisation cliente à Humely, pour importer et tenir à jour ses collaborateurs.
Seul le sous-ensemble utile au produit est lu : identité professionnelle et état du compte.

## 1. Architecture

```
Admin Humely (OWNER / ADMIN)
   │  POST /integrations/microsoft/connect {tenantId}  (JWT + organization.settings.manage)
   ▼
Entra admin consent  ── redirect ──►  GET /integrations/microsoft/callback   (state à usage unique)
                                              │
                                              ▼
                              microsoft_connections (1 par organisation, tenant unique parmi les actifs)
                                              │
   POST /integrations/microsoft/sync ─► verrou atomique ─► microsoft_sync_jobs ─► file BullMQ (ou inline)
                                              │
                                              ▼
                 MicrosoftGraphClient (jeton applicatif en mémoire, pagination, relances)
                                              │
                                              ▼
                     toDirectoryPerson  ─►  upsert idempotent  ─►  employees
```

Fichiers (`api/src/integrations/microsoft/`) :

| Fichier | Rôle |
|---|---|
| `microsoft.config.ts` | Configuration serveur, un seul client Entra pour toutes les organisations |
| `microsoft-oauth.ts` | États OAuth, hachage, validation du tenant (GUID), URL de consentement, liens de pagination |
| `microsoft-graph.client.ts` | Unique point d'accès à Microsoft (jeton, délais, relances, pagination) |
| `microsoft-user.mapper.ts` | Mapping Graph → personne Humely, champs minimaux seulement |
| `microsoft-integration.service.ts` | Connexion, aperçu, synchronisation, déconnexion |
| `microsoft-sync.queue.ts` | Exécution asynchrone (BullMQ, repli inline sans Redis) |
| `microsoft-integration.controller.ts` | Routes `/api/v1/integrations/microsoft` |

Interface : `web/src/components/integrations/MicrosoftIntegrationCard.tsx`, sur la page Organisation → Intégrations.

## 2. Configuration Microsoft Entra (une seule application pour tous les clients)

Dans le **Microsoft Entra admin center** :

1. **App registrations** → *New registration*.
2. **Supported account types** : *Accounts in any organizational directory (Any Microsoft Entra ID tenant – Multitenant)*.
   C'est la seule option compatible avec plusieurs organisations clientes.
3. **Redirect URI** (plateforme *Web*) : l'URL du callback de l'environnement
   (`http://localhost:3001/api/v1/integrations/microsoft/callback` en local,
   `https://api.<domaine>/api/v1/integrations/microsoft/callback` en production). Ne jamais utiliser un jeton ou un tenant fixe.
4. **API permissions** → *Microsoft Graph* → **Application permissions** (pas de permissions déléguées) :
   - `User.Read.All` — voir la section 4.
   - `RoleManagement.Read.Directory` — vérifier que la personne qui relie l'annuaire en est administrateur (correctif SEC-11).
   - Permissions **déléguées** `openid` et `profile` — connexion de cet administrateur après le consentement.
   - `Organization.Read.All` — nom d'affichage du tenant, pour identifier l'annuaire connecté.
5. **Certificates & secrets** → de préférence *Certificates* → *Upload certificate* (certificat RSA ; clé privée lisible par l'API seule, chemins dans `MICROSOFT_CERTIFICATE_PATH` et `MICROSOFT_PRIVATE_KEY_PATH`). À défaut, *New client secret*. Stocker la valeur uniquement dans le gestionnaire de secrets
   de l'environnement, jamais dans le dépôt ni dans le frontend. Noter la date d'expiration et la renouveler avant.
6. Le consentement administrateur est demandé par Humely à chaque connexion d'une organisation (URL `adminconsent`).

Variables d'environnement (noms seulement, voir `api/.env.example`) :

| Variable | Obligatoire | Rôle |
|---|---|---|
| `MICROSOFT_CLIENT_ID` | oui | Identifiant de l'application Entra |
| `MICROSOFT_CLIENT_SECRET` | oui | Secret applicatif, côté serveur uniquement |
| `MICROSOFT_REDIRECT_URI` | non | Par défaut `${API_URL}/api/v1/integrations/microsoft/callback` |
| `API_URL`, `APP_URL` | déjà présentes | Redirection et retour vers l'interface |

Sans `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET`, l'intégration est désactivée (réponse `NOT_CONFIGURED`).

## 3. Flux de connexion

1. L'administrateur ouvre *Ajouter un annuaire*, saisit l'identifiant de son annuaire (tenant ID), puis clique sur *Se connecter avec Microsoft 365*.
2. L'API crée un **état** aléatoire de 256 bits, valable 10 minutes, lié à l'organisation et à l'administrateur.
   Seul son empreinte SHA-256 est stockée.
3. Le navigateur est envoyé vers `login.microsoftonline.com/{tenantId}/adminconsent`, pour le tenant saisi.
4. Au retour, le callback vérifie, dans cet ordre :
   - l'état existe, n'a pas été consommé et n'a pas expiré (consommation atomique : un rejeu échoue) ;
   - le consentement est explicite (`admin_consent=True`, pas de `error`) ;
   - le tenant est un GUID valide ;
   - l'administrateur d'origine conserve la permission `organization.settings.manage` ;
   - le consentement est réellement effectif : le nom du tenant est lu via Graph ;
   - le tenant n'est pas déjà relié à une autre organisation active.
5. La connexion est enregistrée, puis le navigateur revient sur la page Intégrations avec un code d'état, jamais avec le détail Microsoft.

**Aucun jeton utilisateur n'est demandé ni stocké.** Les synchronisations utilisent le flux *client credentials* (permissions
applicatives) : un jeton applicatif est gardé en mémoire le temps de sa validité, puis renouvelé. C'est le choix le plus restreint
en données persistées.

## 4. Permissions Microsoft Graph

| Permission | Type | Justification | Endpoint | Risque |
|---|---|---|---|---|
| `User.Read.All` | Application | Lister les utilisateurs du tenant pour l'aperçu et l'import | `GET /v1.0/users` (champs : `id`, `displayName`, `givenName`, `surname`, `mail`, `userPrincipalName`, `accountEnabled`) | Lecture de l'annuaire entier, sans filtre possible par groupe avec cette permission. Aucune écriture. |
| `Organization.Read.All` | Application | Afficher le nom de l'annuaire connecté | `GET /v1.0/organization?$select=displayName` | Lecture d'un seul champ |
| `RoleManagement.Read.Directory` | Application | Prouver, à la connexion, que la personne qui relie l'annuaire en est administrateur générale ou de rôle privilégié | `GET /v1.0/roleManagement/directory/roleAssignments?$expand=principal`, et `GET /v1.0/groups/{id}/transitiveMembers` pour un rôle attribué à un groupe | Lecture des attributions de rôles, aucune écriture. Sans elle, la connexion est refusée (`ADMIN_PROOF_UNAVAILABLE`) |

Volontairement **non demandées** : lecture des e-mails, des fichiers, de Teams, des calendriers, écriture sur les utilisateurs,
envoi de courriers, administration du tenant. Ajouter une permission exige une revue de cette page.

## 5. Mapping Microsoft → Humely

| Microsoft | Humely (`employees`) | Règle |
|---|---|---|
| `id` | `external_id` (+ `external_provider = MICROSOFT_ENTRA`) | Identité stable, clé de l'import |
| `mail`, sinon `userPrincipalName` si c'est une adresse | `email` | Normalisée (trim, minuscules) ; sans adresse exploitable, la personne est ignorée |
| `givenName` / `surname` | `first_name` / `last_name` | Sinon découpage de `displayName`, sinon « — » |
| `accountEnabled` | `status`, `directory_active` | Le statut ne suit l'annuaire que lorsque l'état du compte **change** dans Entra (désactivé → `INACTIVE`, réactivé → `ACTIVE`) ; entre deux changements, une désactivation décidée dans Humely est conservée. Un compte désactivé inconnu n'est pas importé |
| `department` | `department` | Nettoyé (espaces) ; alimente les groupes automatiques par département (section 14). Non modifiable dans Humely pour une personne liée |
| tenant | `external_tenant_id` | Traçabilité |
| horodatage | `last_synced_at` | Dernière mise à jour depuis Microsoft |

Règles d'import :

- **Nouveau** : `id` inconnu, adresse libre → création (`source = MICROSOFT_ENTRA`).
- **Existant** : `id` connu → mise à jour du nom, de l'adresse et de l'état. Si l'adresse change et qu'une autre personne la porte déjà, l'entrée est comptée en erreur, sans écrasement.
- **Lié à une saisie manuelle ou CSV** : même adresse, sans identité externe → rattachement (pas de doublon).
- **Supprimé dans Humely** (suppression normale) : recréé automatiquement à la prochaine synchronisation, tant qu'il figure dans Microsoft 365. Supprimer quelqu'un dans Humely ne l'exclut donc pas durablement : pour l'exclure, il faut le retirer de l'annuaire Microsoft ou désactiver son compte.
- **Effacé dans Humely** (effacement RGPD) : l'adresse et le lien à l'annuaire sont effacés. Une synchronisation ne le fait jamais revenir ; si un administrateur le sélectionne de nouveau dans un import, il revient comme une nouvelle personne.
- **Désactivé dans Microsoft** : la personne passe `INACTIVE`, son historique (campagnes, formations, scores) est conservé.
- **Absent de Microsoft** (compte supprimé) : la personne passe `INACTIVE` à la synchronisation. Garde-fou : si une part anormale des personnes disparaît d'un coup (tout l'annuaire, ou au moins 10 personnes et plus de 20 %), personne n'est désactivé et les administrateurs sont prévenus (section 14).

## 6. Synchronisation

- **Verrou** : une seule synchronisation par organisation, pris de façon atomique en base. Un verrou resté actif plus de 30 minutes
  (crash du worker) est libéré automatiquement.
- **Asynchrone** : `POST /sync` répond immédiatement avec un `jobId` ; le travail est fait par la file (BullMQ si Redis est configuré,
  sinon exécution inline hors requête). Progression : `GET /sync/:jobId`.
- **Pagination** : `@odata.nextLink`, uniquement vers `https://graph.microsoft.com/v1.0/users`. Tout autre lien arrête la pagination.
- **Lots** : 200 utilisateurs par lot ; la progression est enregistrée à chaque lot.
- **Idempotence** : un second passage ne crée aucun doublon. Les contraintes uniques (`organization_id, email`) et
  (`organization_id, external_provider, external_id`) protègent contre les courses entre deux exécutions.
- **Relances** : 429 (avec `Retry-After`), 5xx et délais dépassés sont retentés jusqu'à 4 fois avec backoff exponentiel et gigue.
  Un jeton refusé est renouvelé une fois.

## 7. Erreurs

Les codes métier sont stables et traduits côté Humely (`api/src/integrations/microsoft/microsoft-errors.ts`) :
`NOT_CONFIGURED`, `NOT_CONNECTED`, `CONSENT_DENIED`, `CONSENT_REQUIRED`, `INVALID_STATE`, `STATE_EXPIRED`, `INVALID_TENANT`,
`TENANT_ALREADY_LINKED`, `ALREADY_CONNECTED`, `TENANT_UNAVAILABLE`, `PERMISSION_DENIED`, `RATE_LIMITED`, `GRAPH_UNAVAILABLE`,
`TIMEOUT`, `SYNC_IN_PROGRESS`, `SYNC_FAILED`.

Le frontend ne reçoit jamais de code ou de message Microsoft (`AADSTS…`, erreurs Graph). Les journaux contiennent le statut HTTP
et l'identifiant de requête Microsoft (`request-id`), jamais de jeton, de secret, de code d'autorisation ni de donnée personnelle.

## 8. Sécurité multi-tenant

- L'organisation vient toujours du contexte authentifié (membership), jamais du corps de la requête.
- Le callback est public par nécessité (redirection du navigateur) : il n'est autorisé que par un état à usage unique, lié à une organisation et à un administrateur.
- Une organisation a au plus une connexion active ; un tenant ne peut être relié qu'à une organisation active (index unique partiel).
- Toute ressource (job, connexion) est lue avec `organization_id` dans la clause : un identifiant d'une autre organisation renvoie `404`.
- Secrets : `MICROSOFT_CLIENT_SECRET` reste côté serveur. Les états OAuth sont stockés hachés. Aucun jeton n'est persisté.

## 9. RGPD

| Donnée | Pourquoi | Durée | Qui la voit |
|---|---|---|---|
| Nom, prénom, adresse e-mail professionnelle | Sensibilisation et formation | Tant que la personne est active dans Humely | Administrateurs et analystes de l'organisation |
| État du compte (actif / désactivé) | Ne pas tenir compte des comptes fermés | Tant que la connexion existe | Administrateurs |
| Identifiant Microsoft (`id`) | Identifier la personne sans se fier à l'adresse | Tant que la personne existe | Système |
| Fonction, entreprise, département | Fiche et groupes automatiques par département (ciblage et résultats par service) | Tant que la personne existe ; effacés avec elle | Administrateurs et analystes de l'organisation |
| Identifiant de tenant, nom de l'annuaire | Identifier la connexion | Tant que la connexion existe | Administrateurs |
| Compteurs de synchronisation, code d'erreur | Diagnostic | Historique des jobs | Administrateurs |

Non collectés : boîte mail, fichiers, messages, calendriers, Teams, photos, numéros de téléphone, responsable hiérarchique, site.
Déconnexion : la connexion est désactivée et la synchronisation arrêtée. Les personnes déjà importées restent dans Humely ;
leur suppression se fait séparément, selon la procédure d'effacement existante.

## 10. Limites actuelles

- **Aperçu limité à 50 personnes**, la recherche est une recherche par préfixe (`startswith`).
- **Permission `User.Read.All` tenant-wide** : Microsoft n'offre pas de permission applicative restreinte à un groupe pour cette lecture.
- **Import par ligne** : chaque personne est écrite individuellement. Un upsert groupé viendra si les volumes l'exigent.
- **Groupes Microsoft (groupes de sécurité Entra), SSO, SCIM** : non implémentés. **Google Workspace** : voir `google-workspace.md` (mêmes règles d'import, via `DirectoryPeopleService`). Les groupes automatiques suivent
  le **département** (section 14) ; reprendre les groupes Entra eux-mêmes demanderait une permission supplémentaire
  (`GroupMember.Read.All`) et donc un nouveau consentement de chaque client.

## 11. Développement local et tests

- Sans configuration, l'intégration répond `NOT_CONFIGURED` : le reste de l'application fonctionne.
- Tests unitaires : `npx jest src/integrations` (OAuth, mapping, client Graph avec faux `fetch`, sans tenant Microsoft réel).
- Un tenant de développement est nécessaire pour un test de bout en bout : créer l'application, renseigner les variables, consentir sur le tenant de test.
- Un callback forgé (état inconnu) doit toujours revenir avec `microsoft_error=INVALID_STATE` et rien n'est écrit.

## 12. Dépannage

| Symptôme | Cause probable |
|---|---|
| *Non activée sur ce serveur* | Variables `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` absentes |
| `CONSENT_REQUIRED` | Le consentement administrateur n'a pas été accordé, ou l'application n'existe pas dans ce tenant |
| `NOT_CONFIGURED` au retour | Secret expiré ou incorrect (Entra : Certificates & secrets) |
| `INVALID_STATE` | Callback rejoué, état expiré, ou URL de redirection différente de celle enregistrée dans Entra |
| `PERMISSION_DENIED` | Permissions applicatives non accordées, ou consentement à renouveler après ajout d'une permission |
| `RATE_LIMITED` / `GRAPH_UNAVAILABLE` | Réessayer plus tard ; la relance automatique est déjà appliquée |
| `TENANT_ALREADY_LINKED` | Le tenant est relié à une autre organisation Humely active |
| Synchronisation bloquée *en cours* | Verrou de 30 minutes en attente d'expiration, ou worker arrêté : vérifier les journaux |

## 13. Modèle courant : sélection par annuaire (remplace les sections 5 et 6 sur ce point)

- **Plusieurs annuaires par organisation.** Un tenant ne peut être relié qu'à une seule organisation active à la fois.
- **Import sélectif.** Le sélecteur (`DirectorySelectionDialog`) liste les utilisateurs de l'annuaire par pages, avec recherche
  (nom, prénom, adresse). Seules les personnes cochées sont importées (`POST /integrations/microsoft/connections/:id/import`,
  500 au maximum par import). Les autres restent dans Microsoft.
- **Statut par personne** : *Nouveau*, *Déjà dans Humely*, *Sera recréé* (supprimée dans Humely), *Adresse déjà présente*
  (un collaborateur existant a la même adresse), *Compte désactivé*, *Pas d'adresse exploitable*.
- **Mise à jour** (`POST …/sync`) : met à jour uniquement les personnes déjà liées à Humely. Elle ne crée personne.
- **Attributs** : `jobTitle` (fonction) et `companyName` (entreprise, stocké dans `company`) sont récupérés et conservés pour chaque
  personne, avec le tenant d'origine (`external_tenant_id`).
- **Effacement RGPD** : une personne effacée n'est jamais ramenée par une synchronisation (voir section 5).
- **Routes** : `GET /integrations/microsoft` (annuaires et compteurs), `POST /connect`, `GET /callback`,
  `GET /connections/:id/users`, `POST /connections/:id/import`, `POST /connections/:id/sync`, `GET /jobs/:jobId`,
  `DELETE /connections/:id`.
- **Lecture par lots** : les personnes sélectionnées sont lues par identifiants, par lots de 15 (limite Graph), avec
  validation stricte des identifiants.

## 14. Synchronisation automatique et groupes par département

- **Planification** (`MicrosoftAutoSyncService`) : toutes les 10 minutes, chaque annuaire actif dont la dernière synchronisation
  (manuelle ou automatique) date de plus que sa fréquence reçoit le même job `SYNC` que le bouton *Mettre à jour* : même verrou,
  même journal d'audit (`metadata.automatic = true`). Avec plusieurs instances, le verrou n'en laisse démarrer qu'une. Un annuaire
  où personne n'est encore importé est ignoré.
- **Réglage par annuaire** (`PATCH /connections/:id/auto-sync`, `organization.settings.manage`) : activée par défaut, toutes les
  6 heures ; fréquences proposées : 1 h, 6 h, 24 h. Désactivable ; chaque changement est audité (`MICROSOFT_AUTO_SYNC_CHANGED`).
- **Départs** : un compte désactivé ou supprimé dans Entra devient `INACTIVE` (exclu des campagnes), avec le garde-fou décrit en
  section 5. Règles pures : `microsoft-sync-rules.ts`.
- **Alertes** (notification `DIRECTORY_SYNC_ATTENTION`, administrateurs) : quand une synchronisation automatique commence à
  échouer (une seule fois, pas à chaque essai) et quand des départs ont été retenus par précaution.
- **Département** : lu dans le champ Graph `department` (couvert par `User.Read.All`, aucun nouveau consentement). Il peut aussi
  venir de la colonne `department` de l'import CSV ou de la fiche (personnes non liées à un annuaire).
- **Groupes automatiques** (`groups.department_rule`) : un groupe peut réunir « tout le département X » (comparaison sans tenir
  compte de la casse, un seul groupe par département). Ses membres sont recalculés dans `employee_groups` après chaque changement
  de département (fiche, import, synchronisation) — le ciblage des campagnes, les rapports, l'accès par groupe et les classements
  fonctionnent donc sans changement. On ne les modifie pas à la main (`400`). Routes : `GET /groups/departments`,
  `POST /groups` avec `departmentRule`, `POST /groups/from-departments`. Règles pures : `groups/department-rules.ts`.

## Décisions du 2026-12-11

- **Personnes effacées (RGPD)** : l'effacement laisse sur la ligne anonymisée deux empreintes non réversibles, salées par l'organisation, de l'adresse et de l'identité dans l'annuaire (`api/src/employees/erasure-keys.ts`). Le sélecteur affiche ces personnes « Données effacées à sa demande » (`ERASED`, non importable), et un import les ignore même si elles sont cochées. La synchronisation ne les ramenait déjà pas. L'ajout à la main reste possible si la personne revient.
- **Accès** : connecter, importer, synchroniser et déconnecter l'annuaire exigent un accès à toute l'organisation (`WholeOrganizationGuard`). Un membre limité à certains groupes ne peut pas agir par l'annuaire sur des personnes hors de ses groupes. Il peut toujours lire l'état de la connexion.


## Preuve d'administration (correctif SEC-11, 2026-12-16)

Le retour du consentement administrateur ne prouve rien : ses paramètres `tenant` et `admin_consent` viennent du navigateur. La connexion se fait donc en trois temps, sur la même *Redirect URI* :
1. le consentement ;
2. la connexion de l'administrateur au tenant saisi (code d'autorisation, PKCE, nonce) ;
3. la vérification de l'`id_token` (`tid`, émetteur, audience, nonce, validité), puis de son rôle d'administrateur général ou de rôle privilégié, actif et sur tout le tenant.

Le tenant n'est relié qu'après ces trois étapes. Le mécanisme est commun avec Sentinel : `api/src/integrations/microsoft/microsoft-admin-proof.ts`, documenté dans `docs/integrations/sentinel.md`. **Validé au niveau unitaire seulement** : le client d'import n'a pas d'hôte de test, et le parcours réel reste à exercer sur un tenant de développement.
