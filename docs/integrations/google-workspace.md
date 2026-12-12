# Intégration Google Workspace (annuaire)

Connecte l'annuaire Google Workspace d'une organisation cliente à Humely pour importer et tenir à jour ses collaborateurs. Même produit que
l'intégration Microsoft 365 (`microsoft-entra-id.md`) : plusieurs annuaires par organisation, import d'une sélection, mise à jour des personnes
déjà liées, synchronisation automatique, départs avec garde-fou.

**Ce n'est pas une connexion à Humely.** Personne ne se connecte à Humely avec un compte Google : l'autorisation sert uniquement à lire l'annuaire.
Le système d'authentification de Humely n'est pas modifié.

## 1. Architecture

```
Admin Humely (organization.settings.manage, offre avec directory.sync)
   │  POST /integrations/google-workspace/connect {domain}
   ▼
Consentement Google (super administrateur Workspace)  ── redirect ──►  GET /integrations/google-workspace/callback
   (état à usage unique + PKCE S256, accès hors ligne)                       │  échange du code, contrôles, sonde de l'annuaire
                                                                             ▼
                                      google_workspace_connections (jeton de rafraîchissement CHIFFRÉ, client Workspace unique parmi les actifs)
                                                                             │
   POST …/import | …/sync ─► verrou atomique ─► google_workspace_sync_jobs ─► file BullMQ (ou inline)
                                                                             │
                                  GoogleDirectoryClient (jeton d'accès en mémoire, relances, Directory API)
                                                                             │
                                  toDirectoryPerson ─► DirectoryPeopleService (mêmes règles que Microsoft) ─► employees
```

| Fichier (`api/src/integrations/`) | Rôle |
|---|---|
| `google/google.config.ts` | Configuration serveur, points d'accès Google, champ d'application unique |
| `google/google-oauth.ts` | Domaine, URL de consentement, PKCE, lecture du jeton d'identité, requête de recherche (pur, testé) |
| `google/google-directory.client.ts` | Seul point de contact avec Google : jetons, révocation, Directory API, relances |
| `google/google-user.mapper.ts` | Utilisateur Google → personne Humely, champs minimaux |
| `google/google-workspace.service.ts` | Connexion, renouvellement, sélecteur, import, synchronisation, déconnexion |
| `google/google-sync.queue.ts`, `google/google-auto-sync.service.ts` | Exécution en arrière-plan, synchronisation automatique |
| `google/google-workspace.controller.ts` | Routes `/api/v1/integrations/google-workspace` |
| `directory/directory-people.service.ts` | Écriture des collaborateurs, commune aux annuaires (règles de Microsoft) |

Interface : carte « Google Workspace » de *Organisation → Intégrations* (`DirectoryIntegrationCard`, partagée avec Microsoft), fenêtre de connexion
`DirectorySyncDialog` (onglet Google Workspace), sélecteur `DirectorySelectionPanel`, bouton d'import de la page Employés, démarrage rapide.

**Fenêtre « Connecter votre annuaire » (refonte 2026-11-28)** : `DirectorySyncDialog` orchestre `DirectoryProviderChoice` (deux cartes avec les logos
officiels, disponibilité visible), `ConnectJourney` (3 étapes), `DirectoryIdentifierField` (règles pures dans `web/src/lib/directory-connect.ts`),
`DirectoryTrustPanel` (données lues / jamais lues / sécurité / retrait, contenu dans `directory-trust.ts`) et, selon l'état, `ProviderUnavailable`
(client) ou `ServerSetupChecklist` (**équipe Humely seulement**, `isPlatformAdmin` de la session). Le consentement lancé depuis la page Employés
revient sur `/employees?directory=1` (cible de retour ajoutée aux deux services) : le résultat s'affiche dans la même fenêtre
(`DirectoryConnectResult`). `GET …/integrations/<fournisseur>` renvoie `setup` (URI de redirection réellement envoyée + NOMS des variables absentes,
jamais de valeur) uniquement à un administrateur de la plateforme.

## 2. Configuration (une seule fois, par l'équipe qui exploite Humely)

Dans la **console Google Cloud** du projet de Humely :

1. **API et services → Bibliothèque** : activer **Admin SDK API**.
2. **Écran de consentement OAuth** : type **Externe** ; champs d'application `openid`, `email` et
   `https://www.googleapis.com/auth/admin.directory.user.readonly`.
   Ce dernier est un champ **sensible** : tant que l'application n'est pas **publiée et validée par Google**, les administrateurs voient un
   avertissement « application non validée » et le nombre d'utilisateurs est plafonné. À faire **avant** l'ouverture aux clients.
   En attendant, un client peut marquer l'application comme approuvée dans sa console d'administration Google (*Sécurité → Accès et contrôle
   des données → Contrôles des API → Accès des applications tierces*).
3. **Identifiants → Créer un ID client OAuth → Application Web**, URI de redirection autorisée :
   `https://api.<domaine>/api/v1/integrations/google-workspace/callback` (local : `http://localhost:3001/api/v1/integrations/google-workspace/callback`).

| Variable | Obligatoire | Rôle |
|---|---|---|
| `GOOGLE_WORKSPACE_CLIENT_ID` | oui | ID client OAuth |
| `GOOGLE_WORKSPACE_CLIENT_SECRET` | oui | Secret client, côté serveur uniquement |
| `GOOGLE_WORKSPACE_REDIRECT_URI` | non | Par défaut `${API_URL}/api/v1/integrations/google-workspace/callback` |
| `SMTP_ENCRYPTION_KEY` (ou `AUTH_SECRET`) | déjà présente | Racine de la clé de chiffrement des jetons (dérivation dédiée `google-workspace`) |
| `GOOGLE_WORKSPACE_TEST_BASE_URL` | tests seulement | Faux Google local ; ignorée en production et pour tout hôte non local |

Sans ID ni secret, l'intégration est désactivée (`NOT_CONFIGURED`) et le reste de l'application fonctionne. Une instance sans configuration Google
ne consomme pas la file des tâches Google (utile pendant un déploiement progressif).

**Aucune configuration côté client dans Google Cloud** : le client saisit son domaine, un administrateur Workspace autorise, c'est tout.

## 3. Pourquoi OAuth « administrateur » et pas la délégation au niveau du domaine

| Option | Verdict |
|---|---|
| **OAuth 2.0, consentement d'un administrateur Workspace, accès hors ligne** | **Retenue.** L'administrateur prouve lui-même son identité et son Workspace ; le client n'a rien à configurer ; l'accès est révocable par le client à tout moment (console Google ou bouton « Déconnecter »). |
| Compte de service + délégation au niveau du domaine | Écartée. Une clé maîtresse unique pour tous les clients, et un risque d'accès croisé : un client pourrait saisir le domaine d'un autre client ayant aussi délégué l'accès. Configuration manuelle et fragile chez le client. |

Contrepartie assumée : l'accès dépend du compte administrateur qui a autorisé. S'il perd ses droits, quitte l'entreprise ou retire l'accès, la
connexion passe en **« Reconnexion requise »** (voir section 7) : rien n'est perdu, un administrateur reconnecte en un clic.

## 4. Flux de connexion

1. L'administrateur Humely choisit *Google Workspace*, saisit le **domaine principal** (normalisé : `@Entreprise.fr` → `entreprise.fr`).
2. L'API crée un **état** aléatoire (256 bits, 10 minutes, usage unique, seule son empreinte est stockée, lié à l'organisation, à l'administrateur
   et au domaine). Le **vérificateur PKCE** est dérivé de l'état et d'un secret serveur : rien de plus à stocker.
3. Google affiche le consentement (`hd` = domaine, `access_type=offline`, `prompt=consent select_account`, `include_granted_scopes=false`).
4. Au retour, dans cet ordre, **avant toute écriture** :
   - état connu, non consommé, créé **pour Google** (un état Microsoft est refusé), non expiré ;
   - pas de refus (`error`) ; échange du code avec le vérificateur PKCE ;
   - le champ d'annuaire a bien été **coché** (consentement granulaire) ;
   - le compte appartient à un **Workspace** (`hd` présent) et au **domaine saisi** (domaine principal, ou domaine vérifié de l'adresse de l'administrateur) ;
   - l'administrateur Humely d'origine a toujours la permission `organization.settings.manage` ;
   - **sonde** : lecture d'un utilisateur de l'annuaire (un compte non administrateur échoue ici) et lecture de l'identifiant client Workspace ;
   - ce Workspace n'est pas relié à **une autre** organisation active.
   Tout refus après l'échange **révoque immédiatement** l'autorisation que Google vient d'accorder.
5. Même Workspace déjà relié à **cette** organisation : c'est un **renouvellement** (même connexion, ancienne autorisation révoquée, erreur
   « autorisation perdue » effacée). Sinon, création. Retour sur l'interface avec `google=connected|renewed` ou `google_error=CODE`.

Le rappel lit sa requête à la main : Google ajoute ses propres paramètres (`authuser`, `hd`, `prompt`, `iss`…) que la validation globale refuserait.

## 5. Données lues (Admin SDK Directory API)

| Champ d'application | Type | Utilisation |
|---|---|---|
| `admin.directory.user.readonly` | Sensible, lecture seule | `GET /admin/directory/v1/users?customer=my_customer` (sélecteur, synchronisation de gros annuaires) et `GET …/users/{id}` |
| `openid`, `email` | Non sensibles | Qui a consenti et à quel Workspace (`hd`) ; aucune donnée d'annuaire |

Réponse partielle (`fields`) : `id, primaryEmail, name(givenName, familyName, fullName), suspended, archived, orgUnitPath, customerId,
organizations(title, department, name, primary)`. **Jamais** : Gmail, Drive, Agenda, Chat, groupes, appareils, téléphones, adresses, photo,
adresse de récupération, attributs personnalisés, dates de connexion, état de la validation en deux étapes. Aucune écriture.

| Google | Humely (`employees`) | Règle |
|---|---|---|
| `id` | `external_id` (`external_provider = GOOGLE_WORKSPACE`) | Identité stable, clé de l'import |
| `customerId` | `external_tenant_id` | Rattache la personne à **ce** Workspace |
| `primaryEmail` | `email` | Normalisée ; sans adresse valide, la personne est ignorée. Les alias ne sont pas lus |
| `name.givenName` / `familyName` | `first_name` / `last_name` | Sinon découpage de `fullName`, sinon « — » |
| `suspended`, `archived` | `status`, `directory_active` | Compte suspendu ou archivé = inactif (mêmes règles que Microsoft) |
| `organizations[primary].title / department / name` | `job_title` / `department` / `company` | Le département alimente les groupes automatiques |
| `orgUnitPath` | `org_unit_path` (nouvelle colonne) | Affiché sur la fiche et dans le sélecteur ; effacé avec la personne |

## 6. Import et synchronisation

Mêmes règles que Microsoft (`microsoft-entra-id.md` §5, 13, 14), appliquées par `DirectoryPeopleService` :

- **Import sélectif** (500 au plus) : nouveau → créé ; même adresse saisie à la main ou par CSV → **rattaché**, jamais dupliqué ; supprimé
  dans Humely → restauré ; effacé (RGPD) → jamais ramené ; compte suspendu inconnu → non importé.
- **Mise à jour** : uniquement les personnes déjà liées ; elle ne crée personne.
- **Lecture** : jusqu'à 200 personnes, une lecture par personne (4 en parallèle ; un 404 est une suppression certaine) ; au-delà, l'annuaire
  entier est parcouru par pages de 500 et filtré. **Une erreur interrompt toute la lecture** : une réponse partielle n'est jamais prise pour des départs.
- **Départs** : compte supprimé (404) ou suspendu → `INACTIVE`. Disparition massive (tout l'annuaire, ou ≥ 10 personnes et > 20 %) : personne
  n'est désactivé, les administrateurs sont prévenus.
- **Automatique** : toutes les 10 minutes, selon la fréquence de l'annuaire (1 h, 6 h, 24 h ; 6 h par défaut), si l'offre inclut encore
  `directory.sync`, si l'organisation est active, si quelqu'un est déjà importé, et **jamais** pour un annuaire en « Reconnexion requise ».
- **Verrou** : une tâche par annuaire (libéré après 30 minutes en cas de panne). **Plafond d'effectif** de l'abonnement respecté.
- **Recherche** du sélecteur : `name:<mot>*` pour chaque mot (tous requis) ou `email:<début>*` ; les caractères spéciaux sont retirés.

## 7. Erreurs

Codes stables (`google/google-errors.ts`) : `NOT_CONFIGURED`, `API_DISABLED`, `CONSENT_DENIED`, `SCOPE_MISSING`, `INVALID_STATE`,
`STATE_EXPIRED`, `INVALID_DOMAIN`, `WORKSPACE_REQUIRED`, `DOMAIN_MISMATCH`, `CUSTOMER_ALREADY_LINKED`, `ALREADY_CONNECTED`, `PERMISSION_DENIED`,
`NOT_ALLOWED`, `TOKEN_REVOKED`, `REAUTH_REQUIRED`, `RATE_LIMITED`, `GOOGLE_UNAVAILABLE`, `TIMEOUT`, `INVALID_SEARCH`, `SYNC_IN_PROGRESS`,
`SYNC_FAILED`, `INVALID_CURSOR`, `NO_SELECTION`, `TOO_MANY_SELECTED`, `INVALID_INTERVAL`, `CONNECTION_NOT_FOUND`.

- **Jeton refusé par Google** (`invalid_grant` : autorisation retirée, administrateur supprimé, accès révoqué) → la connexion passe en
  `REAUTH_REQUIRED`, la tâche échoue avec ce code, les administrateurs sont prévenus, **personne n'est désactivé**. Bouton « Reconnecter ».
- **Quotas** : 429, ou 403 `rateLimitExceeded`/`userRateLimitExceeded` → attente (`Retry-After` respecté) et jusqu'à 4 essais.
- **403 `accessNotConfigured`** (Admin SDK non activée dans le projet de Humely) → `API_DISABLED`, problème côté Humely, pas côté client.
- Le navigateur ne reçoit jamais de message Google ; les journaux ne contiennent que le statut HTTP et le motif Google, jamais de jeton, de
  code, de secret ni de donnée personnelle.

## 8. Sécurité multi-tenant

- L'organisation vient toujours de la session ou de l'état à usage unique, jamais de la requête. Toute ressource (connexion, tâche) est lue avec
  `organization_id` : un identifiant d'une autre organisation renvoie `404`.
- Un Workspace (`customerId`) ne peut être relié qu'à une organisation active à la fois (index unique partiel).
- Défense en profondeur : un utilisateur d'un **autre** Workspace renvoyé par Google arrête l'opération (`PERMISSION_DENIED`).
- **Jeton de rafraîchissement** : seul secret stocké, chiffré AES-256-GCM avec une clé dérivée dédiée. **Jeton d'accès** : en mémoire seulement.
  À la déconnexion : jeton effacé en base **puis** révoqué chez Google.
- Rappel public protégé par l'état à usage unique et PKCE ; limite de débit.
- Déconnexion toujours possible, même si l'offre n'inclut plus la fonction.

## 9. RGPD

| Donnée | Pourquoi | Durée | Qui la voit |
|---|---|---|---|
| Nom, prénom, adresse professionnelle | Sensibilisation et formation | Tant que la personne est dans Humely | Administrateurs et analystes |
| État du compte (suspendu, archivé) | Ne pas cibler les comptes fermés | Idem | Administrateurs |
| Identifiant Google, identifiant client Workspace | Identifier sans se fier à l'adresse | Idem | Système |
| Fonction, service, entreprise, unité organisationnelle | Fiche, groupes automatiques par département | Idem ; effacés avec la personne | Administrateurs et analystes |
| Domaine, adresse de l'administrateur qui a autorisé | Identifier la connexion et son autorisation | Tant que la connexion existe | Administrateurs |
| Jeton de rafraîchissement (chiffré) | Lire l'annuaire sans session | Jusqu'à la déconnexion (effacé et révoqué) | Personne (système) |

L'effacement RGPD d'une personne retire aussi son unité organisationnelle et son identifiant Google des tâches d'import passées.

## 10. Limites

- **Validation de l'application par Google** à obtenir avant la commercialisation (champ sensible), voir section 2.
- **Groupes Google** non lus (il faudrait `admin.directory.group.readonly` et un nouveau consentement). Les groupes automatiques suivent le département.
- **Unité organisationnelle** stockée et affichée, pas encore utilisée pour cibler.
- Recherche du sélecteur : préfixe de mot du nom, ou début d'adresse ; pas de recherche « contient ».
- Un administrateur **délégué** dont le rôle ne couvre qu'une partie des unités voit une partie de l'annuaire ; une lecture refusée sur une personne
  arrête la synchronisation (aucun départ appliqué à tort). Recommandation : autoriser avec un super administrateur.
- `DirectoryPeopleService` reprend les règles du service Microsoft ; le service Microsoft garde sa propre copie (à unifier quand ses flux pourront
  être testés de bout en bout contre un faux Graph).

## 11. Tests

- Unitaires : `npx jest src/integrations/google` (OAuth, PKCE avec le vecteur de la RFC 7636, domaines, recherche, mapping, client HTTP avec faux `fetch`).
- De bout en bout : faux Google `api/test/mock-google-server.mjs` (consentement, PKCE, jetons, révocation, Directory API) et
  `api/test/google-workspace-smoke.mjs` (voir l'en-tête pour le lancement) : 70+ vérifications, organisations jetables supprimées à la fin.
- **Pas encore fait** : un essai avec un vrai Google Workspace de test et un vrai projet Google Cloud.

## 12. Dépannage

| Symptôme | Cause probable |
|---|---|
| *Non activée sur ce serveur* | `GOOGLE_WORKSPACE_CLIENT_ID` / `_SECRET` absents |
| `API_DISABLED` | Admin SDK API non activée dans le projet Google Cloud de Humely |
| `redirect_uri_mismatch` chez Google | URI de redirection différente de celle de l'ID client |
| « Application non validée » | Écran de consentement non publié ou non validé (section 2) |
| `SCOPE_MISSING` | La case « Afficher les utilisateurs de votre domaine » a été décochée |
| `WORKSPACE_REQUIRED` / `DOMAIN_MISMATCH` | Compte personnel, ou administrateur d'un autre domaine |
| `PERMISSION_DENIED` | Le compte n'est pas administrateur, ou son rôle ne permet pas de lire les utilisateurs |
| `REAUTH_REQUIRED` | Autorisation retirée chez Google ou administrateur parti : « Reconnecter » |
| `CUSTOMER_ALREADY_LINKED` | Le Workspace est relié à une autre organisation Humely |
| `NOT_CONFIGURED` au retour | Secret client incorrect ou supprimé |

## Décisions du 2026-12-11

- **Personnes effacées (RGPD)** : l'effacement laisse sur la ligne anonymisée deux empreintes non réversibles, salées par l'organisation, de l'adresse et de l'identité dans l'annuaire (`api/src/employees/erasure-keys.ts`). Le sélecteur affiche ces personnes « Données effacées à sa demande » (`ERASED`, non importable), et un import les ignore même si elles sont cochées. La synchronisation ne les ramenait déjà pas. L'ajout à la main reste possible si la personne revient.
- **Accès** : connecter, importer, synchroniser et déconnecter l'annuaire exigent un accès à toute l'organisation (`WholeOrganizationGuard`). Un membre limité à certains groupes ne peut pas agir par l'annuaire sur des personnes hors de ses groupes. Il peut toujours lire l'état de la connexion.
