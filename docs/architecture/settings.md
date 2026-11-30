# Architecture des paramètres — Compte personnel ≠ Organisation ≠ Plateforme

> **Refonte de l'espace Configuration (2026-11-29).** La navigation décrite plus bas (section « Navigation : deux entrées
> distinctes ») est remplacée par celle de la section suivante ; le reste (règle de scope, API `/me`, base de données) reste valable.

## Espace « Configuration » — organisation en 9 entrées (2026-11-29)

**Source de vérité : `web/src/components/settings/settings-nav.ts`.** Le menu, les onglets, la recherche, la vue d'ensemble et les règles
d'accès par route (`web/src/lib/route-access.ts`, dérivées de `CONFIGURATION_PAGES`) lisent tous ce même modèle `sections → pages`.
Chaque page conserve **sa route d'origine** (aucune redirection nécessaire) : un onglet est une route existante.

| Entrée | Onglets (route) |
|---|---|
| Vue d'ensemble | `/settings/organization/overview` — diagnostic réel, derniers changements, « où trouver quoi » |
| Organisation | `/settings/organization/general` |
| Membres & accès | Membres `/settings/organization/users` · Rôles `/custom-roles` · Authentification `/security` · Journal d'audit `/audit-log` |
| Abonnement | `/settings/organization/subscription` |
| Simulations | Serveur d'envoi `/settings/smtp` · Domaine d'envoi `/domains` · Bouton « Signaler » `/settings/report-button` · Après une simulation `/settings/learning` |
| Formation | Règles de formation `/settings/training` · E-mails de formation `/settings/training/emails` |
| Intégrations | `/settings/organization/integrations` (annuaires Microsoft/Google, Sentinel) |
| Données & confidentialité | Données & droits `/data` · Risque humain `/human-risk` · Fuites de données `/settings/exposure` · Password Health `/settings/password-health` |
| Modules | Cyber League `/settings/gamification` · Assistant IA `/settings/ai-assistant` |

« Mon compte » (`/settings/account/*`) reste une zone séparée, ouverte depuis le menu utilisateur.

**Partie « Membres & accès » (refaite le 2026-11-30)** — quatre pages d'un même espace (onglets de la section), mêmes conventions : une ligne de synthèse réelle + l'action principale, un panneau de
liste aux lignes aérées, états en mots (pastille discrète), filtres actifs en puces retirables, confirmations proportionnées. Kit commun : `components/access/kit/` (champs de recherche/sélection, puces,
marques, icônes de modules) et `components/ui/button-styles.ts`.
- **Membres** (`users/page.tsx`, `components/access/members/`) : membres et invitations dans une seule liste (rôle et périmètre en une colonne, ajustements en clair), filtres statut / rôle / droit (le filtre rôle
  est aussi une adresse : `?role=custom:<id>`, utilisée par la page Rôles). Fiche de droits (`users/[userId]`) : « Ce qui va changer » ligne à ligne (`lib/access-diff.ts`), barre d'enregistrement commune, confirmation
  des droits élevés inchangée ; un changement de rôle dit qu'il réinitialise les ajustements individuels.
- **Rôles** (`custom-roles/page.tsx`, `components/access/roles/`) : rôles prédéfinis (panneau grisé, lecture seule) / rôles de l'organisation, **grille de comparaison** module par module construite depuis le catalogue
  réel (`compareRoles`), détail d'un rôle prédéfini avec « créer un rôle à partir de celui-ci », éditeur avec résumé en direct, avertissements sur les droits sensibles (`newlySensitive`) et confirmation chiffrée quand
  le rôle a des membres.
- **Authentification** (`security/page.tsx`) : la règle MFA en deux choix (obligatoire / facultative), conséquences structurées, dernière modification lue dans le journal ; les deux sens restent confirmés.
- **Journal d'audit** (`audit-log/page.tsx`, `components/access/audit/`, `lib/audit-view.ts`) : lignes Date / Acteur (personne ou plateforme) / Action (+ « Sensible ») / Cible lisible, panneau de détail d'un événement
  (date locale et UTC, code, identifiant copiable, données enregistrées, JSON brut), période par préréglages ou dates, puces de filtres. **Backend (additif)** : la recherche couvre aussi le type et l'identifiant de la
  cible et le nom/e-mail d'un membre ciblé ; `GET /audit-log/export.csv` accepte les mêmes filtres que la liste (sans paramètre : tout le journal, comme avant) et l'événement `AUDIT_LOG_EXPORTED` note `filtered`.

**Page « Vue d'ensemble » (refaite le 2026-11-30)** — `components/settings/ConfigurationOverview.tsx` compose `components/settings/overview/` dans l'ordre de lecture :
*état de la configuration* (`ConfigurationStatus` : une phrase, une barre à un segment par réglage vérifié, trois chiffres À traiter / Recommandé / En place qui mènent à leur bloc —
**aucun score, aucun pourcentage**), *À traiter* et *Recommandé* (`ActionList` : situation, pourquoi, rubrique, **un bouton qui mène au champ exact**, `page#ancre`), *En place*
(`InPlaceList` : la valeur réelle, toujours visible), *Dernières activités* (`ActivityTimeline` : chronologie par jour, icône par famille d'action, auteur ≠ personne concernée, lien vers le vrai
journal) et *Accéder à un réglage* (`SettingsMap` : familles avec leur état réel et leurs pages ; recherche de paramètres affichée sur téléphone).
Les règles restent dans `lib/settings-diagnostic.ts` (états inchangés) ; ce qui s'y ajoute : `action` (libellé du bouton) et `anchor` (champ visé, vérifié par test), des explications « pourquoi »,
et une lecture honnête des annuaires (relié sans collaborateur importé = à traiter ; même règle que la page Intégrations via `directoryState`). `lib/activity-timeline.ts` : famille d'une action d'audit
et regroupement par jour (testés). Chaque réglage modifié depuis sa page met à jour le cache partagé : la ligne change d'état sans rechargement.

**Page « Intégrations » (refaite le 2026-11-29)** — `components/integrations/hub/`, composée par `IntegrationsHub` (la page n'est qu'une enveloppe) :
une synthèse chiffrée (affichée seulement si quelque chose est connecté), puis trois sections par finalité — *Annuaires des collaborateurs*,
*Sécurité des identités* (Sentinel, lecture seule) et *Messagerie* (bouton « Signaler »). Sans annuaire connecté : une invitation (pourquoi, ce qui
reste sous contrôle, un seul bouton « Ajouter un annuaire ») ; avec des connexions : un bloc par fournisseur et une ligne de gestion par annuaire
(état en une phrase, collaborateurs importés, dernière synchronisation, « Choisir/Importer des collaborateurs », « Synchroniser maintenant », « Réglages »
→ synchronisation automatique et déconnexion confirmée). Les états viennent de `lib/integrations-status.ts` (fonctions pures + tests) et reposent
uniquement sur les champs réels de l'API : annuaire = en cours / reconnexion requise (Google) / dernière synchronisation échouée / import à finaliser /
jamais synchronisé / synchronisé ; environnement Sentinel = santé de `connectionHealth` + jeux de données incomplets (`coverage`) + permissions manquantes.
Aucune route, aucun scope OAuth ni aucun appel API n'a changé (`use-directory-provider.ts` reprend ceux de l'ancienne carte). La messagerie n'affiche que
des chiffres réels (`GET /report-button/reports`, si `reports.view`) et une illustration explicitement non contractuelle.
Ancres de recherche : `integ-directories`, `integ-security`, `integ-mail` (le garde-fou de `settings-search.test.ts` lit les composants du dossier `hub/`).

**Composants** (`web/src/components/settings/`) : `SettingsSidebar` (menu, filtré par permissions, pastilles « à traiter »),
`SettingsSectionTabs`, `SettingsSearch` + `settings-search-index.ts` (recherche de paramètres, résultat = `page#ancre`),
`use-settings-deep-link` (défilement + surbrillance `.settings-flash`, événement `settings:reveal` pour les onglets internes masqués),
`ConfigurationOverview` + `use-configuration-diagnostic` (faits réels uniquement, via `web/src/lib/settings-diagnostic.ts` : un fait
inconnu ne produit aucune ligne), `SettingsForm` (sections, interrupteurs avec « conséquence », faits), `SaveBar` (enregistrement
groupé, garde de sortie), `CopyField`, `LearnerPreview`.

**Règles d'enregistrement** : toute page à plusieurs champs met ses changements en attente (`SaveBar` : « Modifications non enregistrées »,
Annuler / Enregistrer, avertissement à la sortie). Les actions sensibles passent par `ConfirmDialog` (ton warning) avec leurs conséquences
réelles : réduction de la durée de conservation, MFA obligatoire (activation **et** désactivation), enregistrement d'un serveur d'envoi
existant (repasse à « jamais testé »), Cyber League (noms visibles des managers), Password Health (identification des personnes),
remplacement/renouvellement du domaine d'envoi.

**API (additif)** : `GET /audit` accepte `actor`, `actions`, `q`, `qActions`, `from`, `to`, `automatic` (`false` exclut les acteurs
`system@%`) et renvoie `facets` (`actions[{action,count}]`, `actors[{actor,count,automatic}]`) — `api/src/audit/audit-filters.ts` (+ spec).
Piège : `/settings/smtp` et `/onboarding/email-domain` répondent **200 avec un corps vide** quand rien n'est configuré :
`apiFetchNullable` (`web/src/lib/api-nullable.ts`) traite ce cas comme `null`.

**Tests** : `settings-nav.test.ts`, `settings-search.test.ts` (chaque ancre existe dans la source de la page), `settings-diagnostic.test.ts`,
`league-settings.test.ts`, `audit-labels.test.ts`, `route-access.test.ts`, `help-links.test.ts`, couverture i18n (`coverage.test.ts`).

## Règle fondamentale

> Un paramètre qui décrit l'utilisateur appartient au **User**. Un paramètre qui contrôle le
> comportement de l'entreprise appartient à l'**Organization**. Un paramètre qui contrôle Humely
> lui-même appartient à la **Platform**. Le frontend n'est jamais responsable de la sécurité du
> scope — le backend dérive et vérifie systématiquement l'utilisateur authentifié, son
> appartenance (membership) et ses permissions dans l'organisation courante.

```mermaid
flowchart TD
    U[Utilisateur authentifié]
    U --> P[Compte personnel — /me]
    P --> PP[Profil]
    P --> PREF[Préférences]
    P --> NOTIF[Notifications]
    P --> SEC[Sécurité — mot de passe, MFA]

    U --> M[Membership]
    M --> O[Organisation — /organizations/me]
    O --> OG[Général]
    O --> ODATA[Données & confidentialité]
    O --> OM[Membres & rôles — /users]
    O --> OS[Sécurité — politique MFA]
    O --> OD[Domaines]
    O --> OE[E-mail — SMTP]
    O --> OI[Intégrations *]
    O --> OT[Après une simulation · Paramètres et e-mails de formation]
    O --> HR[Human Risk *]
    O --> SUB[Abonnement *]
    O --> BILL[Facturation *]

    PA[Administrateur plateforme Humely] --> PLATFORM[Paramètres plateforme — /admin/*]
    PLATFORM --> TEMPLATES[Bibliothèque globale de templates]
    PLATFORM --> USERS[Comptes / entitlement multi-org]

    U -. jamais .-> PLATFORM
```

`*` = section réservée dans la navigation mais sans fonctionnalité réelle derrière aujourd'hui — voir
« Ce qui n'existe pas encore ».

## Ce qui existait déjà et a été réutilisé tel quel

L'audit (avant toute modification) a confirmé une base solide, qu'il ne fallait pas reconstruire :

- **Auth** : JWT maison (`AuthService`, `JwtAuthGuard`) — pas de Better Auth dans ce projet.
- **Multi-tenancy** : `TenantService.requireTenantId(user)` dérive toujours l'organisation courante
  du token signé, jamais d'un `organizationId` envoyé par le client. `organization_members`
  (une ligne par appartenance) permet à un compte d'appartenir à plusieurs organisations.
- **RBAC** : `role` (OWNER/ADMIN/ANALYST) + `permissionGrants`/`permissionRevokes` sur `users`,
  résolus par `effectivePermissions()` et vérifiés par `PermissionsGuard`/`@RequirePermissions`.
  Aucun nouveau rôle n'a été créé.
- **`/organizations/me`** (nom, logo, et — déjà supportés côté DTO mais jamais exposés dans
  l'interface avant cette refonte — secteur, taille, pays, fuseau horaire par défaut).
- **`/auth/mfa/*`, `/auth/change-password`** — déjà correctement scopés à l'utilisateur ; seule
  l'interface les affichait mélangés à la politique d'organisation (voir plus bas).
- **`/users`** — déjà l'implémentation complète de « Membres & rôles » (invitation, rôle, statut,
  permissions personnalisées). Réutilisée telle quelle plutôt que dupliquée sous `/settings`.
- **`/settings/smtp`, `/settings/learning`, `/settings/password-health`, `/settings/gamification`,
  `/settings/report-button`** — déjà des réglages d'organisation, déjà correctement scopés côté
  API. Repris tels quels, simplement re-rattachés à la navigation « Organisation ».
- **`employees/:id/export|erase`** — déjà le mécanisme RGPD par employé, scopé à l'organisation.

## Le problème réel trouvé (et corrigé)

Une seule et même page mélangeait deux scopes sur le même écran :

- `settings/page.tsx` (racine) : nom/logo d'organisation, SMTP, domaine d'envoi, confidentialité
  RGPD des employés (tout **organisationnel**) au même endroit que le changement de mot de passe
  (**personnel**).
- `settings/security/page.tsx` : la carte MFA du compte (`users.mfaEnabled`, **personnel**) et le
  bouton « Exiger la MFA pour tous les membres » (`organizations.requireMfa`, **organisationnel**)
  sur la **même carte**.

C'est exactement l'anti-pattern que cette refonte corrige : ces deux réglages ne partagent ni la
même table, ni la même permission, ni le même effet — seule l'interface les confondait.

## Général et Données & confidentialité (refonte du livrable 3 de l'audit)

**Général** (`/settings/organization/general`) ne contient plus que ce qui décrit l'organisation et a un effet réel :

| Paramètre | Validation (API, `organizations/dto.ts`) | Effet |
|---|---|---|
| Nom | 2–120 caractères, espaces normalisés, messages en français | E-mails aux collaborateurs, pages employés, rapports, certificats |
| Logo | PNG/JPEG/WebP ≤ 100 Ko ; préparé sans recadrage (480 × 160) en PNG/JPEG ; enregistré dès qu'il est choisi | App, pages employés (`GET /public/branding/:orgId/logo`), e-mails de formation et récap League (pièce jointe `cid:`, jamais d'image distante), PDF de rapport et certificats. WebP : pas dans les e-mails ni les PDF (nom à la place) |
| Pays | Code ISO 3166-1 alpha-2 (`common/geo.ts`) | Fuseau proposé ; France → kit « Conformité France » |
| Fuseau horaire | Identifiant IANA (`Intl`) | Découpage des rapports et des saisons, heure des campagnes programmées et des automatisations (défaut des nouveaux programmes) |
| Effectif | — (lecture seule) | Calculé à partir des employés actifs |
| Contact sécurité | Texte 3–200 caractères, `null`/vide = supprimé (`organizations.contacts`) | Page après une simulation (« en cas de doute… ») ; remplace le champ de la page Formation (valeur reprise par la migration `0082`) |
| Contact RGPD (DPO) | Adresse e-mail, `null`/vide = supprimé | Notes d'information de la Cyber League (salariés, CSE) |
| Heures d'envoi | Jours ISO 1–7 (≥ 1) + heures pleines, plage ≥ 2 h (`common/sending-window.ts`, `organizations.sending_hours`, défaut lun–ven 9 h–18 h) | Les rappels de formation automatiques (manuels et de programme) ne partent que sur ces créneaux, heure locale de l'organisation ; un envoi déclenché à la main part tout de suite |

`PATCH /organizations/me` n'applique que les champs modifiés et journalise `SETTINGS_CHANGED` avec `{champ: {from, to}}`.
La **politique MFA** a son propre endpoint, `PUT /organizations/me/security-policy` (`SecurityPolicyDto`) : **OWNER** uniquement
(rôle relu en base), action d'audit `MFA_POLICY_CHANGED` ; `PATCH /organizations/me` la refuse (400). Les **autres
propriétaires** sont alertés (notification `SECURITY_POLICY_CHANGED` et e-mail `[Sécurité]`, `organizations/security-alerts.service.ts`).

**Application de la politique MFA** — pas seulement à la connexion :
- `JwtAuthGuard` refuse toute requête d'une session ouverte dans une organisation qui exige la MFA si le compte ne l'a pas
  (401 `MFA_SETUP_REQUIRED`) : un jeton de 7 jours émis avant l'activation ne passe plus ; le web renvoie vers la connexion
  avec un message, et la connexion lance l'enrôlement ;
- `POST /auth/switch-organization` vers une telle organisation : 403 `MFA_SETUP_REQUIRED`, aucun jeton émis (la connexion
  suivante atterrit dans cette organisation et lance l'enrôlement) ;
- `POST /auth/mfa/disable` est refusé (409) tant qu'une organisation du compte l'exige.

**Suppression de l'organisation** : demande et annulation sont annoncées à **tous ceux qui gèrent l'organisation**
(propriétaires et administrateurs) par notification et par e-mail ; le statut n'est lisible qu'avec `organization.settings.manage`.

`GET /organizations/me` renvoie le **profil** de l'organisation (`OrganizationsService.toProfile`) à tout membre : `id`, `name`,
`slug`, `logoUrl`, `country`, `timezone`, `sendingHours`, `contacts`, `requireMfa`, `aiAssistant` — jamais la ligne entière
(identifiants Stripe, réglages des autres modules, demandeur de suppression…). `getCurrent` reste interne aux services. Le logo
n'est plus jamais renvoyé en data URL (profil, liste `GET /organizations/mine`, `PUT …/logo`) : seulement son URL publique
versionnée, mise en cache par le navigateur.

Les listes pays/fuseaux existent des deux côtés (`api/src/common/geo.ts`, `web/src/lib/geo.ts`) ; un test web
(`geo-parity.test.ts`) échoue si elles divergent. La langue et le fuseau **personnels** ont été
supprimés (colonnes retirées par la migration `0085`) : rien ne les lisait, l'interface est en français et les dates suivent le fuseau de
l'organisation. Supprimés : **secteur** et **taille** (sans effet ; colonnes conservées, plus
acceptées par l'API), la route non auditée `PATCH /onboarding/organization`, l'étape d'onboarding « secteur + taille ». À
l'inscription, le fuseau du navigateur (et le pays qu'il implique) remplace Paris par défaut.

**Erreurs par champ** : toute requête refusée par un DTO renvoie, en plus du `message` habituel, `fields: { propriété: message }`
(`common/validation-errors.ts`) ; le formulaire Général affiche chaque erreur sous son champ (`aria-invalid`, `role="alert"`).

**Confirmations** : plus de `confirm()` natif dans la configuration — `components/ui/ConfirmDialog.tsx` liste les conséquences
et, pour l'irréversible, demande de saisir un texte (nom de l'organisation pour son exécution par Humely, e-mail de la personne
pour l'effacement RGPD).

**Journal d'audit** (ex-« Historique des droits ») : libellés français de toutes les actions (`web/src/lib/audit-labels.ts`) et
détail « avant → après » des réglages modifiés.

**Données & confidentialité** (`/settings/organization/data`) : export complet (`organization.settings.manage` **et**
`employees.export`, accès à toute l'organisation, `ORGANIZATION_EXPORTED` au journal) ; suppression de l'organisation (OWNER,
nom saisi + mot de passe, notification `ORGANIZATION_DELETION` à tous ceux qui gèrent l'organisation, à la demande et à
l'annulation) ; liens vers le seuil de confidentialité, les droits d'un collaborateur (sa fiche) et le kit Conformité France.
L'outil RGPD par employé a quitté Général : il existe sur la fiche employé.

## Ce qui n'existe pas encore (et n'a pas été simulé)

Conformément au principe « ne jamais déclarer une fonctionnalité terminée si elle ne fonctionne pas
réellement », ces sections existent dans la navigation (place réservée, architecture cohérente)
mais affichent un état honnête plutôt qu'un formulaire qui ne ferait rien :

| Section | État réel |
|---|---|
| Sessions actives / appareils | Le backend est un JWT pur sans table de session ni refresh token — aucune révocation par appareil n'est possible aujourd'hui. Nécessite un nouveau sous-système. Non ajouté à la navigation. |
| Thème sombre | La préférence est stockée et appliquée en attribut `data-theme` (`(app)/layout.tsx`), mais aucun CSS sombre n'existe dans le produit — pas d'effet visuel avant qu'il soit écrit. |
| Langue de l'interface | Stockée par utilisateur, mais l'interface est 100 % française en dur (aucune couche i18n) — sans effet aujourd'hui. |
| Intégrations (M365, Entra, Google Workspace) | Aucune intégration n'existe dans le code. Page « Bientôt disponible ». |
| Human Risk configurable | Le scoring HRM fonctionne déjà, mais sans seuils/agrégation paramétrables par organisation. Page « Bientôt disponible ». |
| Abonnement / Facturation | Aucune intégration Stripe n'existe. Pages « Bientôt disponible », avec la garantie de conception que l'abonnement appartiendra à l'organisation, jamais à la personne qui l'aura configuré. |
| Suppression de compte / d'organisation / transfert de propriété | Aucun endpoint n'existe. Non ajouté (pas de bouton qui échouerait silencieusement). |

## Base de données (migration additive `0024`)

```text
user_preferences               user_notification_preferences
 ├── id                         ├── id
 ├── user_id UNIQUE (FK users)  ├── user_id UNIQUE (FK users)
 ├── theme (SYSTEM|LIGHT|DARK)  ├── campaign_completed (bool, def. true)
 │                              ├── real_phishing_report (bool, def. true)
 │                              ├── program_approval_needed (bool, def. true)
 ├── created_at / updated_at    ├── created_at / updated_at
```

Aucune des deux tables ne porte de colonne `organization_id` : une préférence personnelle suit le
compte, jamais l'organisation actuellement sélectionnée (§30 du principe). Les organisationnels
restent dans `organizations` (jsonb existants : `learningSettings`, `gamificationSettings`,
`passwordHealthSettings`, colonnes `requireMfa`, `industry`, `companySize`, `country`, `timezone`).

## Backend — nouveau module `me/`

`api/src/me/{me.controller.ts, me.service.ts, dto.ts}` — chaque méthode est scopée exclusivement
par `req.user.sub` (l'id issu du JWT signé), sans aucun paramètre `:id` dans les routes :
structurellement, il n'existe aucune façon de nommer le compte de quelqu'un d'autre.

```text
GET  /api/v1/me                  → profil (identique à /auth/me, conservé pour compatibilité)
PUT  /api/v1/me                  → { firstName?, lastName? }  (e-mail non modifiable ici, voir ci-dessous)
GET  /api/v1/me/preferences      → { theme }
PUT  /api/v1/me/preferences
GET  /api/v1/me/notifications    → { campaignCompleted, realPhishingReport, programApprovalNeeded }
PUT  /api/v1/me/notifications
```

`forbidNonWhitelisted` (déjà actif globalement) rejette tout champ inconnu (`role`,
`organizationId`, `userId`, `isPlatformAdmin`…) avec un 400 — pas d'ignorance silencieuse.

**Nom** : `users.first_name` et `users.last_name` (120 caractères chacun) sont la source de vérité, enregistrés tels que saisis
(espaces nettoyés, `users/person-name.ts`) ; `users.name`, lu partout, est recomposé à chaque écriture. Prénom obligatoire, nom
facultatif. L'inscription garde un seul champ, découpé une fois (premier mot / reste), corrigeable ensuite dans le profil.

**Photo** : visible par les membres des organisations du titulaire — `GET /organizations/me/member-avatars` (tout membre, carte
`{ id: dataUrl }` des membres actifs de l'organisation courante), affichée dans la liste et la fiche des membres et dans le menu du
haut. Jamais stockée telle qu'envoyée : après les contrôles habituels (format, signature, 100 Ko), elle est décodée et réencodée en
WebP 256 × 256 par `sharp` (`common/avatar-image.ts`) — un fichier qui ne fait que commencer comme une image est refusé, ce qui
est ajouté après l'image et les métadonnées disparaissent. Elle n'est plus dans la session (`/auth/me`, connexion) : mesuré, elle
rendait chaque chargement 20 à 40 fois plus lourd (1,4 Ko → 29–60 Ko) ; seul `GET /me` (la page Profil) la renvoie.

**Journal** : un changement de son propre nom ou de sa photo est inscrit (`PROFILE_UPDATED`, ancien → nouveau ; pour la photo,
seulement le fait qu'elle a changé) dans le journal de chaque organisation dont le compte est membre actif.

**Adresse e-mail** : corrigée par une personne qui peut modifier les membres (`users.edit`), depuis la fiche du membre —
`PATCH /users/:id/email { email, password }`, le mot de passe étant celui de l'auteur (403 s'il est faux, jamais 401). Refusée pour
un compte partagé avec une autre organisation (409), un propriétaire par un non-propriétaire, un compte Humely, une adresse déjà prise.
L'ancienne et la nouvelle adresse sont prévenues par e-mail, la correction est journalisée (`USER_EMAIL_CHANGED`), et toutes les
sessions ouvertes du compte sont fermées (`users.sessions_valid_after` : `JwtAuthGuard` refuse tout jeton émis avant, 401
`SESSION_REVOKED`, et l'app renvoie vers la connexion en disant pourquoi).

### Notifications réellement branchées, pas décoratives

`NotificationsService.notifyUser`/`notifyUsersWithPermission` interrogent désormais
`user_notification_preferences` avant d'insérer une notification : un membre qui désactive
« Campagne terminée » ne reçoit plus cet événement, sans que cela affecte qui que ce soit d'autre
ni les e-mails de l'organisation. Vérifié par un test smoke de bout en bout (campagne réelle
lancée, complétée, notification absente pour le membre désinscrit, présente pour les autres).

## Frontend

```text
web/src/app/(app)/settings/
├── layout.tsx                   ← un seul espace à la fois (Mon compte OU Configuration, selon l'URL) + refus d'accès
├── page.tsx                     ← redirection : Configuration si l'on y a droit, sinon Mon compte
├── security/page.tsx            ← redirection vers account/security (bookmarks préservés)
├── account/
│   ├── page.tsx                 ← redirige vers profile
│   ├── profile/page.tsx
│   ├── preferences/page.tsx
│   ├── notifications/page.tsx
│   └── security/page.tsx        ← mot de passe + MFA personnelle uniquement
└── organization/
    ├── page.tsx                 ← redirige vers general
    ├── general/page.tsx         ← Identité (nom, logo, effectif) · Heure locale (pays, fuseau, heures d’envoi des rappels) · Contacts
    ├── members/page.tsx         ← redirige vers /users (source unique, non dupliquée)
    ├── security/page.tsx        ← politique MFA de l'organisation uniquement
    ├── domains/page.tsx
    ├── email/page.tsx           ← redirige vers /settings/smtp
    ├── integrations/page.tsx    ← honnête, « bientôt disponible »
    ├── campaigns/page.tsx       ← redirige vers /settings/organization (entrée retirée du menu : aucun réglage de campagne n’existe au niveau de l’organisation)
    ├── human-risk/page.tsx      ← honnête, « bientôt disponible »
    ├── subscription/page.tsx    ← honnête, « bientôt disponible »
    └── billing/page.tsx         ← honnête, « bientôt disponible »
```

### Navigation : deux entrées distinctes, jamais mélangées (historique — remplacé par la section « Espace Configuration » ci-dessus)

- **Configuration** (paramètres de l'organisation) : entrée du menu latéral (`nav-config.ts`,
  `FOOTER_ITEMS`), **visible seulement** pour un membre qui détient au moins une des permissions
  qui ouvrent une de ses sections (`CONFIGURATION_ACCESS` : `organization.settings.manage`,
  `users.view`, `smtp.view`). Ses sections sont regroupées (Organisation · Sécurité & accès ·
  Simulations & formation · Modules) et chacune n'apparaît que si sa propre permission est détenue.
  Un lien direct vers une section non autorisée affiche « Accès réservé » au lieu du formulaire.
  Un ANALYST (par défaut) ne voit donc pas « Configuration ».
- **Mon compte** (paramètres personnels) : menu utilisateur (`UserMenu.tsx`) sur la carte en bas de
  la barre latérale — « Paramètres du compte » et « Se déconnecter ». Jamais conditionné à une
  permission : chacun gère son propre compte.
- Le masquage côté interface est une commodité : le backend re-vérifie chaque permission à chaque
  requête (`PermissionsGuard`), inchangé.
- Les URL ne changent pas (`/settings/account/*` pour le compte, `/settings/organization/*`,
  `/settings/learning`, `/settings/smtp`… pour la configuration).
- **Où « Configuration » s'ouvre** : `/settings` et `/settings/organization` redirigent vers la première section que le
  membre peut ouvrir (`firstConfigurationHref`), pas toujours vers « Général ». Sinon, un membre qui ne peut voir que les
  membres, ou le SMTP, arrivait sur « Accès réservé ».
- **Entrée active** : une seule, la plus spécifique (`activeSettingsItem`). Sur `/settings/training/emails`, seule
  « E-mails de formation » est allumée, et plus aussi « Paramètres de formation ». « E-mail (SMTP) » reste allumée
  sur `/settings/smtp`, vers laquelle elle redirige (`alsoActiveOn`).
- **Mobile** : le bouton du menu nomme la section en cours (« Configuration · Général »). Le tiroir se ferme avec
  Échap et à toute navigation.
- **Modifications non enregistrées** (`SaveBar`) : quitter la page par un lien de l'application (menu, barre latérale)
  demande confirmation (« Quitter sans enregistrer ? »). Fermer l'onglet ou suivre un lien externe passe par
  `beforeunload`. Ce n'est pas couvert : le bouton Retour du navigateur.
- **Page « Général »** : les champs texte sont préparés puis enregistrés ensemble (« Enregistrer » n'envoie que ce qui
  a changé). Le logo est enregistré dès qu'il est choisi, et la page le dit. Une erreur s'affiche quand on quitte le
  champ, ou à l'enregistrement (le focus va alors au champ à corriger), jamais pendant la frappe.

`components/settings/{settings-nav.ts, SettingsSidebar.tsx, SettingsPageHeader.tsx,
SettingsDangerZone.tsx, ComingSoonSection.tsx}` — chaque page organisationnelle affiche un badge
« Organisation · {nom} », chaque page personnelle un badge « Mon compte » : la distinction reste
visible en permanence (§36/§72 du principe).

## Section Simulations (refonte 2026-11-30)

Le layout (`settings/layout.tsx`) affiche `components/simulations/SimulationTabs` quand la section est `simulations` : une ligne d'état réelle par page (`lib/simulations-status.ts`, null si le fait est inconnu). Les pages réutilisent le kit `components/simulations/` ; ancres conservées pour la vue d'ensemble et la recherche : `smtp-host`, `smtp-test`, `domain-form` (aussi sur « Changer de domaine » quand un domaine existe), `report-outlook`, `report-gmail`, `report-key`, `lx-*`.

## Section Formation (refonte 2026-11-30)

Deux pages, mêmes briques (`components/training-settings/`). Ancres conservées : `training-validation`, `training-pass-mark`, `training-slide-delay`, `training-reminders`, `training-remind-now`, `training-mandatory`, `emails-theme`, `emails-sender`, `emails-invitation`, `emails-reminder`, `emails-test`. La page E-mails accepte `?tab=reminder` ou `#emails-reminder` et l'événement `settings:reveal` (recherche) pour ouvrir l'onglet Rappel. Aucune règle métier n'est recopiée côté écran : limites et variables sont celles de `api/src/training/engine/settings.ts`.

## Section Données & confidentialité (refonte 2026-11-30)

Quatre pages : Données & droits, Risque humain, Fuites de données (`/settings/exposure`), Password Health (`/settings/password-health`, derrière `EntitlementGate`). Briques : `components/privacy/` + `components/settings/{SectionHead,rule-controls}`. Ancres conservées : `data-rules`, `data-export`, `data-danger`, `data-rights` (ex-`data-rules` pour les droits), `hr-observation`, `hr-threshold`, `hr-retention`, `exposure-state`, `ph-enabled`, `ph-identified`, `ph-transparency`.

## Matrice des paramètres

| Paramètre | Ancien emplacement | Nouveau scope | Stockage | Permission |
|---|---|---|---|---|
| Prénom, nom, photo | `/settings` (mélangé) | User | `users.first_name/last_name/avatar_data_url` | Le titulaire uniquement (photo visible des membres) |
| Adresse e-mail | Non modifiable | User | `users.email` | `users.edit` dans une organisation dont le compte est seul membre |
| Thème | Inexistant | User | `user_preferences` | Le titulaire uniquement |
| Notifications personnelles | Inexistant (décoratif nulle part) | User | `user_notification_preferences` | Le titulaire uniquement |
| Mot de passe, MFA personnelle | `/settings` + `/settings/security` (mélangé) | User | `users.passwordHash/mfa*` | Le titulaire uniquement |
| Nom, logo, secteur, taille, pays, fuseau | `/settings` (partiel) | Organization | `organizations.*` | `organization.settings.manage` |
| Politique MFA obligatoire | `/settings/security` (mélangé) | Organization | `organizations.requireMfa` | `organization.settings.manage` |
| Membres & rôles | `/users` (déjà correct) | Organization | `users`, `organization_members` | `users.view`/`users.create`/… |
| Domaine d'envoi | `/settings` (partiel) | Organization | `email_domains` | `organization.settings.manage` |
| SMTP | `/settings/smtp` (déjà correct) | Organization | `smtp_configs` | `smtp.view`/`smtp.edit` |
| RGPD employés (export/effacement) | `/settings` (mélangé) | Organization | `employees` | `employees.manage` |
| Formation, Password Health, Cyber League, Bouton Signaler | Déjà organisationnels | Organization | jsonb `organizations.*` | `organization.settings.manage` |
| Bibliothèque globale de templates | `/admin/*` (déjà correct) | Platform | `page_templates`/`email_templates` (`organization_id IS NULL`) | Admin plateforme uniquement |

## Migration

Additive uniquement : `0024_...sql` crée deux tables, ne modifie ni ne supprime aucune colonne
existante. Aucune donnée personnelle n'était auparavant stockée dans une table d'organisation
(l'audit initial ne l'a pas trouvé) : il n'y avait donc rien à migrer, seulement à créer. Réversible
par un simple `DROP TABLE` si nécessaire (aucune autre table n'en dépend).

## Rétrocompatibilité

`/settings/security` reste une route valide : elle redirige vers `/settings/account/security`
plutôt que de casser un signet existant (§69 du principe).
