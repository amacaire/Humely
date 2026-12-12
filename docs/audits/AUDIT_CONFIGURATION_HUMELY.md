# Audit de la Configuration de l'organisation : sécurité, permissions, persistance, expérience

**Date :** 2026-12-11
**Point d'entrée :** `/settings`
**Périmètre :**
- 34 routes web : 27 pages réelles et 7 redirections ;
- 3 dialogues sensibles : invitation, suppression de l'organisation, changement d'adresse d'un membre ;
- les routes API qu'elles appellent : environ 90 routes dans 19 contrôleurs (§B).

**Méthode :**
- Chaque défaut a été établi par un test sur la base de dev, ou à défaut par lecture du code (c'est précisé à chaque fois), puis corrigé et vérifié par un test.
- Uniquement des organisations jetables (`@example.com`), le SMTP factice et la base de dev. Chacune est effacée par la procédure officielle dans un `finally`.
- Aucune organisation réelle, aucun accès réel, aucune opération financière, aucune surveillance d'exposition activée.

**Audits liés (non refaits) :**
- les refontes de novembre (`project-humely-settings-refonte`, `-members-access`, `-privacy-settings`, `-simulations-settings`, `-training-settings`, `-integrations-page`) ;
- l'audit des permissions (`docs/audits/permissions-audit.md`) ;
- les audits Employés et Cyber League du même jour.

---

## A. Synthèse globale

**État initial.** Le socle est d'un bon niveau :
- permissions relues en base à chaque requête (jamais celles du jeton) ;
- refus par défaut sur chaque route ;
- protection du dernier propriétaire sous verrou ;
- délégation limitée aux clés que l'on détient ;
- politique MFA réservée aux propriétaires ;
- logo validé par signature binaire ;
- mot de passe SMTP chiffré et jamais renvoyé ;
- isolation stricte entre organisations ;
- journal des refus.

Les défauts trouvés touchent la **persistance**, la **délégation indirecte** et **l'usage des envois de test**, pas le contrôle d'accès de base.

**Défauts trouvés et corrigés :**

| ID | Criticité | Défaut | Établi par |
|---|---|---|---|
| S4 | **Élevé** | Enregistrer un seul réglage remettait les autres champs du même objet à leur valeur par défaut. Cas mesuré : changer le seuil de groupe sous *Risque humain* effaçait la durée de conservation des résultats (24 mois → « jusqu'à effacement »). La cause est globale (compilation ES2023 des DTO). | Test avant/après |
| S6 | **Élevé** | Un ADMIN sans « Gérer les rôles » pouvait changer l'adresse de connexion d'un autre ADMIN qui détient cette clé, puis réinitialiser le mot de passe vers sa boîte et hériter de la clé. | Lecture du code ; test après correctif |
| S3 | **Élevé** | L'e-mail de test des formations partait vers **n'importe quelle adresse**, avec un objet et un texte libres. Sans SMTP propre, il passait par le serveur de Humely, jusqu'à 120 par minute : un relais de spam ou d'hameçonnage pour toute organisation d'essai. | Lecture du code ; test après correctif |
| S5 | Moyen | Masquer la bulle de l'assistant IA **réactivait l'assistant** s'il était désactivé (le service relisait le corps reçu seul, sans fusion). | Test avant/après |
| S2 | Faible | Un nom de rôle personnalisé de plus de 120 caractères provoquait une erreur 500, et un nom fait uniquement d'espaces devenait un nom vide. Les champs SMTP de plus de 255 caractères dépassaient aussi la taille de colonne. | 500 reproduite (rôle) ; SMTP déduit du schéma |

**Amélioration de traçabilité :** les changements de l'assistant IA sont journalisés avec l'avant/après, et seulement s'il y a eu un changement.

**Règle métier tranchée et appliquée (S1, décision du 2026-12-11) :** rétrograder ou retirer un ADMIN ou un propriétaire exige désormais « Gérer les rôles », comme le fait de conférer ce rôle. Voir §E.

**Niveau de qualité technique :** bon. Après correction : 92/92 attaques refusées, aucune réponse 500 sur les corps invalides, 27 pages sans erreur à 1366 et 390 px, temps de lecture sous 100 ms.

**Verdict : ACCEPTABLE SOUS RÉSERVE** (§K).

## B. Cartographie exhaustive : 34 routes

**Légende :**
- Accès `MANAGE` = `organization.settings.manage` ; toute page sans le droit affiche « Accès réservé », sans appel API ni donnée.
- Contrôles navigateur : « N » = propriétaire, 1366 et 390 px, sans erreur, sans débordement ni appel en échec ; « A » = analyste, état réservé vérifié.
- Fichiers : `web/src/app/(app)/settings/…/page.tsx`.

### Pages réelles (27)

| # | Page | Route | Fonctions | API principales | Accès | Tests | Défauts / corrections |
|---|---|---|---|---|---|---|---|
| 1 | Vue d'ensemble | `/settings/organization/overview` | sujets vérifiés, liens vers le champ exact | lectures agrégées | `MANAGE` | N, A | — |
| 2 | Général | `organization/general` | nom, pays, fuseau, contacts, logo, marque | `PATCH /organizations/me`, `PUT/DELETE me/logo`, `GET/DELETE me/brand` | `MANAGE` | N, A ; attaque : champs interdits (`isActive`, `plan`), nom trop long, fuseau inconnu, SVG, faux PNG | — |
| 3 | Authentification | `organization/security` | MFA obligatoire | `PUT me/security-policy` | `MANAGE` + propriétaire en base | N, A ; attaque : ADMIN → 403 | — |
| 4 | Membres | `organization/users` | liste, invitations, renvoi, retrait | `/users`, `/users/invitations*` | `users.view` (+ create/delete) | N, A ; attaque : escalade, rétrogradation du propriétaire, dernier propriétaire, révocation immédiate, isolation | S1 (question) |
| 5 | Inviter | `organization/users/new` | adresses multiples, rôle, droits, périmètre | `POST /users/invitations` | `users.create` | N, A ; attaque : ADMIN qui invite OWNER ou ADMIN → 403 | — |
| 6 | Fiche membre | `organization/users/[userId]` | rôle, droits, périmètre, adresse, retrait | `PATCH /users/:id`, `PATCH :id/email`, `DELETE` | `users.view` / `users.edit` | N, A ; attaque S6 | **S6 corrigé** |
| 7 | Rôles | `organization/custom-roles` | rôles personnalisés | `/custom-roles` | lecture `users.view`, écriture `administration.permissions.manage` | N, A ; attaque : nom de 5 000 caractères, nom vide, clé inconnue, rôle d'une autre organisation | **S2 corrigé** |
| 8 | Journal d'audit | `organization/audit-log` | filtres, détail, export | `/audit-log` | `administration.audit.view` | N, A ; attaque : ADMIN et ANALYST → 403, rien de l'organisation B | — |
| 9 | Abonnement | `organization/subscription` | offre, sièges, devis, résiliation | `/billing/*` | `MANAGE` | N, A ; ANALYST → 403 sur la résiliation. **Aucun appel Stripe.** | — |
| 10 | Intégrations | `organization/integrations` | annuaires, Sentinel, messagerie | `/integrations/*` | `MANAGE` | N, A | — (audit Employés) |
| 11 | Guide Microsoft | `organization/integrations/microsoft-guide` | pas-à-pas | — | `MANAGE` | N, A | — |
| 12 | Domaine d'envoi | `organization/domains` | domaine, vérification DNS | `/onboarding/email-domain*` | `MANAGE` | N, A ; ANALYST → 403 | — |
| 13 | Risque humain | `organization/human-risk` | seuil de groupe, observation, conservation | `PUT /settings/privacy` | `MANAGE` | N, A ; enregistrement réel dans l'interface | **S4 corrigé** |
| 14 | Données & droits | `organization/data` | export complet, suppression de l'organisation | `GET me/export`, `me/deletion-request` | `MANAGE` (+ `employees.export`) ; suppression : propriétaire + mot de passe | N, A ; attaque : ADMIN → 403, mauvais mot de passe → refus et rien de programmé | — |
| 15 | Serveur d'envoi | `/settings/smtp` | SMTP, test de connexion, e-mail de test | `/settings/smtp*` | `smtp.view` / `edit` / `test` / `send_test` | N, A ; mot de passe jamais renvoyé ; champs de 3 000 caractères | **S2 corrigé** (+ `maxLength` côté formulaire et démarrage rapide) |
| 16 | Bouton « Signaler » | `/settings/report-button` | installation, rotation de clé | `/report-button/installation*` | `MANAGE` | N, A | — |
| 17 | Règles de formation | `/settings/training` | seuils, rappels, cours obligatoires | `PUT /settings/training` | `MANAGE` + module Formation | N, A ; corps invalides | — |
| 18 | E-mails de formation | `/settings/training/emails` | thème, textes, aperçu, test | `/settings/training/emails*` | `MANAGE` + module | N, A ; test vers une adresse extérieure | **S3 corrigé** |
| 19 | Après une simulation | `/settings/learning` | méthode de signalement, contact, textes | `PUT /settings/learning` | `MANAGE` | N, A ; corps invalides | — |
| 20 | Cyber League | `/settings/gamification` | réglages de la Ligue | `PUT /settings/gamification` | `MANAGE` | N, A | — (L1, audit du jour) |
| 21 | Password Health | `/settings/password-health` | mesure de solidité | `PUT /settings/password-health` | `MANAGE` | N, A ; corps invalides | — |
| 22 | Assistant IA | `/settings/ai-assistant` | activation, bulle | `PUT /settings/ai-assistant` | `MANAGE` | N, A ; enregistrement réel dans l'interface | **S5 corrigé** + journal avant/après |
| 23 | Fuites de données | `/settings/exposure` | surveillance d'exposition | `/exposure/settings` | `MANAGE` | N, A (affichage seul) | Non testé en écriture (règle : ne jamais activer HackMyIP) |
| 24 | Mon profil | `account/profile` | nom, photo | `PUT /me`, `/me/avatar` | tout membre | N, analyste | — |
| 25 | Ma sécurité | `account/security` | mot de passe, 2FA, sessions | `/auth/*` | tout membre | N, analyste | — (audit du 2026-12-05) |
| 26 | Mes préférences | `account/preferences` | thème, langue | `PUT /me/preferences` | tout membre | N, analyste ; corps invalides | — |
| 27 | Mes notifications | `account/notifications` | abonnements | `PUT /me/notifications` | tout membre | N, analyste ; corps invalides | — |

### Redirections (7, toutes vérifiées dans le navigateur)

| Route | Destination |
|---|---|
| `/settings` | première section autorisée (`overview`) |
| `/settings/account` | `account/profile` |
| `/settings/organization` | première section autorisée |
| `organization/billing` | `organization/subscription` |
| `organization/campaigns` | section autorisée |
| `organization/email` | `/settings/smtp` |
| `/settings/security` | `account/security` |

**Total : 34 routes = 27 pages + 7 redirections.**

**Vérification croisée :**
- les 34 `page.tsx` trouvés par `find web/src/app/(app)/settings -name page.tsx` ;
- les entrées de `settings-nav.ts` (19 entrées d'organisation et 4 de compte, toutes présentes ci-dessus) ;
- les appels `apiFetch` de ces pages, de `web/src/lib` et des composants `settings` et `access` : tous les chemins trouvés sont rattachés à une ligne ci-dessus.

Aucune route trouvée n'est absente du tableau.

**Routes API hors des pages, mais du même domaine, vérifiées :**
- `POST /auth/switch-organization` vers une organisation dont on n'est pas membre : refusé ;
- `POST /email-templates/send-test` : la même règle de destinataire, toujours appliquée.

## C. Résultats par page

Seules les pages où il y a quelque chose à dire ; les autres sont saines (§B).

- **Risque humain (S4).** Mesure avant correctif :
  - réglages initiaux : seuil 8, observation 14 j, conservation 24 mois ;
  - envoi de `{minGroupSize: 6}` ;
  - résultat : seuil 6, conservation `null`, observation 7 j.

  Après correctif, dans le navigateur : seul le champ modifié change, la conservation reste à 24 mois. `null` (« jusqu'à effacement ») reste un choix possible.
- **Assistant IA (S5).**
  - Avant correctif, un corps vide (`{}`) remettait `enabled` à vrai.
  - Après correctif : seule la clé envoyée change, une valeur de mauvais type est refusée (400), et le journal dit quel interrupteur a changé.
  - L'interface désactive l'interrupteur de la bulle quand l'assistant est coupé.
- **E-mails de formation (S3).**
  - Le test ne part plus que vers soi-même ou vers un membre actif de l'organisation (sans tenir compte des majuscules).
  - Plafond de 20 tests par heure pour l'organisation.
  - Chaque envoi est journalisé (`COURSE_EMAIL_TEST_SENT`).
  - La page l'indique sous le champ.
- **Fiche membre (S6).** Changer l'adresse de connexion d'un autre compte exige de détenir toutes ses clés et au moins son périmètre. Le cas légitime (corriger l'adresse d'un analyste) fonctionne toujours. Un refus est journalisé (`SENSITIVE_PERMISSION_DENIED`).
- **Rôles, Serveur d'envoi (S2).** Les noms et champs trop longs donnent maintenant une erreur 400 lisible, plus une erreur 500. Les formulaires bornent déjà la saisie.
- **Corps invalides, sur les 12 routes d'écriture des réglages.** Ont été envoyés :
  - des types faux ;
  - des chaînes de 20 000 caractères ;
  - `__proto__`, `constructor` et des clés inconnues ;
  - un tableau, une chaîne, `null` et du JSON tronqué.

  Résultat : aucune réponse 500, rien d'étranger enregistré, aucune pollution de prototype.

**Reste à améliorer (non corrigé, faible) :** Password Health, Rapports et E-mails de formation acceptent un type faux en le remplaçant par la valeur par défaut (200 au lieu de 400). L'interface n'envoie jamais de tels corps, et seul un détenteur de `MANAGE` peut le faire.

## D. Rapport de cybersécurité

| ID | CWE / OWASP | Criticité | Cause racine | Impact | Correction | Vérification | État |
|---|---|---|---|---|---|---|---|
| S6 | CWE-269 (gestion des privilèges incorrecte), CWE-640 ; OWASP A01 | Élevé | `changeEmail` ne comparait que les rangs (des pairs du même rang peuvent agir l'un sur l'autre), pas les droits détenus. | Un ADMIN hérite d'une clé qu'il ne peut pas s'accorder (« Gérer les rôles »), puis peut créer un propriétaire. Il faut son propre mot de passe ; l'ancienne adresse est alertée. | `accountTakeoverViolation` (règle pure) : détenir toutes les clés et tout le périmètre du compte visé. | 3 tests Jest ; smoke : 403, adresse inchangée, cas légitime en 200 | Corrigé |
| S3 | CWE-441 (relais involontaire), CWE-799 ; OWASP A04 | Élevé | La route de test ne vérifiait que le format de l'adresse. | Spam ou hameçonnage avec un texte libre, depuis le serveur de Humely, nuisant à la réputation de son domaine d'envoi. | Destinataires autorisés partagés avec le studio e-mail (`common/test-recipients.ts`), plafond horaire, journal. | Smoke : adresse extérieure → 400, soi-même et un membre → envoyé, entrée de journal, studio inchangé | Corrigé |
| S4 | CWE-1287 / intégrité des données | Élevé | La cible ES2023 fait de chaque champ optionnel d'un DTO une propriété propre valant `undefined`, et `{...actuel, ...dto}` l'écrase. | Perte silencieuse de réglages, dont la durée de conservation RGPD. | `DtoValidationPipe` (`main.ts`) : retire les clés `undefined` des corps et des paramètres de requête (`common/drop-undefined.ts`). | 5 tests Jest, dont la reproduction ; smoke ; enregistrement réel dans l'interface | Corrigé pour toutes les routes |
| S5 | CWE-1287 | Moyen | Le service remplaçait tout l'objet par le corps reçu. | Assistant IA réactivé contre la décision de l'organisation. | `mergeAiAssistantSettings` + erreurs de type. | 4 tests Jest, smoke | Corrigé |
| S2 | CWE-20 (validation d'entrée) | Faible | Aucune `MaxLength` sur des colonnes `varchar`. | Erreur 500, donnée vide. | `MaxLength`, `Matches(/\S/)`, `ArrayMaxSize`. | Smoke : 400 | Corrigé |

**Vérifié sain (attaques du smoke, toutes refusées) :**
- escalade de rôle (soi-même, propriétaire, invitation OWNER ou ADMIN, clés non détenues) ;
- dernier propriétaire (rétrogradation et retrait) ;
- isolation multi-tenant (8 routes, plus la liste des membres, le journal et le changement d'organisation) ;
- affectation de masse ;
- logo SVG et faux PNG ;
- mot de passe SMTP jamais renvoyé ;
- suppression réservée au propriétaire avec son mot de passe ;
- révocation immédiate.

## E. Gestion des accès et permissions

- **Rôles et permissions :**
  - relus en base à chaque requête ;
  - un membre retiré n'ouvre plus rien, pas même le nom de l'organisation ;
  - un ADMIN rétrogradé est refusé dès sa requête suivante.
- **Multi-tenant :** l'organisation vient toujours du jeton ; aucune route testée ne lit ni ne modifie une autre organisation (404).
- **Propriétaires :**
  - la politique MFA, la suppression et son annulation leur sont réservées (relu en base) ;
  - le dernier propriétaire ne peut ni se rétrograder ni se retirer ;
  - deux rétrogradations simultanées sont sérialisées par verrou.
- **Administrateurs :**
  - ils n'accordent jamais OWNER ou ADMIN sans « Gérer les rôles » ;
  - ils ne délèguent que des clés qu'ils détiennent ;
  - ils ne prennent plus le contrôle d'un compte mieux doté (S6).
- **Délégation de « Gérer les rôles » :** un détenteur peut nommer un propriétaire. C'est voulu : la documentation des permissions le dit, et l'interface prévient avant l'octroi (« Pourra elle-même attribuer les rôles Propriétaire et Administrateur »).
- **Sessions :** un changement d'adresse ou de mot de passe ferme les sessions ouvertes (`sessionsValidAfter`) ; un 403 « mot de passe incorrect » ne déconnecte pas.
- **Retrait du statut ADMIN ou OWNER (S1), règle du 2026-12-11 :**
  - Avant, un ADMIN pouvait rétrograder ou retirer un autre ADMIN sans « Gérer les rôles » (« les pairs peuvent agir l'un sur l'autre »), et donc écarter ses pairs.
  - Désormais, rétrograder (`roleChangeViolation` avec le rôle actuel) ou retirer (`elevatedRemovalViolation`) un ADMIN ou un OWNER exige la clé. La règle couvre la fiche membre, la liste et les actions en masse du portefeuille, via `previewRemove`. Un refus est journalisé (`ROLE_ASSIGNMENT_DENIED`).
  - Les pairs peuvent toujours agir l'un sur l'autre pour le reste : nom, droits qu'ils détiennent, périmètre.
  - Interface : sur la fiche d'un ADMIN, les autres rôles sont désactivés avec l'explication, et le bouton de retrait est remplacé par une note ; dans la liste, plus d'action de retrait sur ces lignes.
- **Limite architecturale :** la hiérarchie repose sur 3 rangs fixes plus des droits ; les règles de délégation sont réparties entre `user-authorization-rules.ts` (pur, testé) et les services.

## F. Configuration et intégrations

- **Persistance :**
  - après S4 et S5, un enregistrement partiel ne touche plus qu'aux champs envoyés, sur toutes les routes à DTO et sur l'assistant IA ;
  - Formation continue (`/settings/learning`) et E-mails de formation envoient volontairement le formulaire complet, validé côté serveur ;
  - Cyber League fusionne déjà (L1).
- **Cohérence entre pages :**
  - `/settings/privacy` est lu par 3 pages (Risque humain, Données, Password Health), et seule Risque humain l'écrit ;
  - le défaut S4 touchait précisément la donnée affichée par les deux autres.
- **Secrets :**
  - mot de passe SMTP chiffré, jamais renvoyé (vérifié) ;
  - clé du bouton « Signaler » renouvelable et réservée à `MANAGE` ;
  - les intégrations (Google, Microsoft) ont été vérifiées dans l'audit Employés du jour : jetons chiffrés, garde « toute l'organisation ».
- **Synchronisations :** non refaites ici (audit Employés).
- **Limites :**
  - pas de test d'une vraie connexion OAuth ni d'un vrai SMTP externe ;
  - Fuites de données non testé en écriture, par règle.

## G. Performance

Mesures réelles (`api/test/settings-perf-check.mjs`) : organisation de 300 employés et 9 membres, chaque route appelée 5 fois.

- Médianes de 20 à 94 ms, maximum 171 ms, pour les 27 lectures des pages, export complet compris.
- Aucune route au-dessus de 800 ms.
- Aucune optimisation n'a été faite, faute de lenteur mesurée.
- Le coût du nouveau pipe (parcours des clés du corps) est négligeable : il n'a pas été mesuré séparément.

## H. Tests

| Suite | Avant | Après |
|---|---|---|
| `api/test/settings-audit-smoke.mjs` (nouveau) | 48/51 au premier passage. S2 reproduit ; S1 constaté (question métier) ; 1 échec en cascade. | **92/92** après S1 (S3, S4, S5, S6, corps invalides, facturation et domaine ajoutés) |
| Navigateur `scratchpad/pw/settings-pages-check.mjs` : 27 pages × 2 tailles, 7 redirections, 27 pages en analyste, 2 enregistrements réels | — | **90/91 puis 7/7** : le seul échec était mon script (il visait le mauvais champ), corrigé et rejoué |
| Jest API | 2 623 | **2 637 réussis, 0 échec** (+5 `drop-undefined`, +4 assistant IA, +3 changement d'adresse, +2 S1) |
| S1 : `rbac-smoke.mjs` ; navigateur `pw/s1-ui-check.mjs` | — | **62/62** ; **13/13** (fiche d'un ADMIN et d'un analyste, 1366 et 390 px) |
| Smoke principal (copie sans HackMyIP) | référence : 1 086 réussis / 21 échecs puis arrêt | **1 086 / 21, liste d'échecs identique** (les écarts connus, aucun dans la Configuration) ; 3 organisations laissées par son arrêt effacées |
| `settings-perf-check.mjs` (nouveau) | — | 0 lent, 0 en erreur |
| Web : `tsc` | — | OK |
| Web : Vitest (lib, settings, access) | — | 1 426 / 1 428 : les 2 échecs sont préexistants, textes non traduits des pages de connexion du 2026-12-08, hors périmètre |
| Smokes voisins, sur le code final | — | `employees-audit-smoke` **91/91**, `league-audit-smoke` **46/46**, `risk-audit-smoke` **53/53** |

- **Bloqués :** aucun.
- **Couverture :** non mesurée.
- **Reste à tester :**
  - un vrai SMTP externe et un vrai e-mail de test reçu ;
  - l'OAuth réel ;
  - l'écriture de Fuites de données (interdite) ;
  - le paiement (aucune opération financière) ;
  - le lecteur d'écran ;
  - des organisations de plusieurs milliers de membres.

## I. Fichiers modifiés

| Fichier | Raison | Impact |
|---|---|---|
| `api/src/main.ts` | `DtoValidationPipe` (S4) | **Toutes** les routes à DTO : un champ non envoyé est absent au lieu de valoir `undefined`. Le code qui testait `!== undefined` est inchangé, les fusions par `...` deviennent correctes. Les décorateurs personnalisés ne sont pas touchés. |
| `api/src/common/drop-undefined.ts` (+ spec, nouveaux) | S4 | Règle pure et testée |
| `api/src/common/test-recipients.ts` (nouveau) | S3 : destinataires autorisés, partagés | Le studio e-mail l'utilise aussi, comportement inchangé |
| `api/src/email-templates/email-templates.service.ts` | Utilise la fonction partagée | Aucun |
| `api/src/training/training-settings.{service,controller}.ts` | S3 : destinataire, plafond, journal | La réponse contient `to` (normalisé) |
| `api/src/ai/ai-assistant-settings{.ts,.service.ts,.controller.ts,.spec.ts}` | S5 + journal avant/après | Une valeur de mauvais type donne 400 |
| `api/src/users/user-authorization-rules{.ts,.spec.ts}`, `users.service.ts` | S6, S1 | Changer l'adresse d'un compte mieux doté est refusé ; rétrograder ou retirer un ADMIN ou un OWNER exige « Gérer les rôles » (y compris pour le portefeuille) |
| `web/src/components/access/AccessEditor.tsx`, `web/src/lib/members{.ts,.test.ts}`, `web/src/app/(app)/settings/organization/users/{page,[userId]/page}.tsx`, `web/src/lib/i18n/messages/en/settingsOrgA.ts` | S1 dans l'interface | Choix et bouton désactivés avec explication |
| `api/src/custom-roles/dto.ts`, `api/src/smtp/dto.ts` | S2 | 400 au lieu de 500 |
| `web/src/app/(app)/settings/training/emails/page.tsx` | Mention du destinataire autorisé | Texte |
| `web/src/app/(app)/settings/smtp/page.tsx`, `web/src/components/quickstart/SmtpStep.tsx` | `maxLength` de 255 | Saisie bornée |
| `web/src/lib/audit-labels.ts`, `web/src/lib/i18n/messages/en/shell.ts` | Libellé du nouvel événement, traductions | Texte |
| `api/test/settings-audit-smoke.mjs`, `api/test/settings-perf-check.mjs` (nouveaux) | Preuves | — |

**Aucune migration.**

## J. Risques résiduels

1. **S1** : la règle est appliquée. La ligne « retirer » de la liste des membres n'a été vérifiée que par un test unitaire (`mayEndElevated`) ; la fiche, elle, l'a été dans le navigateur.
2. **S3 et S6 n'ont pas été rejoués sur l'ancien code** : ils ont été établis par lecture du code, puis prouvés corrigés par test.
3. **Types faux acceptés en silence** sur 3 routes de réglages (§C) : faible, non corrigé.
4. **Tentatives de mot de passe** sur la demande de suppression et le changement d'adresse : limitées seulement par le plafond global (120 requêtes par minute et par utilisateur), et il faut déjà une session de propriétaire ou d'administrateur.
5. **Destinataires des rapports périodiques libres** : c'est un choix produit (comité de direction, DPO externe). Le contenu est généré et non libre, mais part par le serveur de Humely sans SMTP propre.
6. **Changement global du pipe** : les smokes (principal et d'audit) et Jest n'ont rien montré, mais une route rarement testée qui comptait sur la présence d'une clé `undefined` serait affectée. Aucune n'a été trouvée à la recherche (`in`, `Object.keys`, `hasOwnProperty`).
7. **Non vérifié :** vrais SMTP, OAuth et paiement ; grands volumes ; accessibilité réelle.

## K. Verdict final

**ACCEPTABLE SOUS RÉSERVE.**

Aucun problème critique connu. Les 5 défauts confirmés et la règle S1 sont corrigés et couverts par des tests automatisés, et les protections d'accès ont été vérifiées par 92 attaques réelles. Restent :
- des vérifications impossibles en dev : SMTP, OAuth, paiement réels ;
- deux défauts prouvés corrigés mais non rejoués sur l'ancien code.

Ce verdict ne signifie pas que la Configuration est exempte de vulnérabilités.
