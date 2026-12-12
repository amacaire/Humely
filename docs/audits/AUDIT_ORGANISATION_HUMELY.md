# Audit du module Organisation (console multi-organisations) — sécurité, isolation, cohérence, performance

**Date :** 2026-12-11

**Périmètre.** L'URL donnée, `/organization`, répond 404 : cette route n'existe pas dans le code. Le module réel le plus proche est `/organizations`, « Mes organisations ». C'est la console d'un cabinet ou d'un compte présent dans plusieurs organisations : clients, équipe du cabinet, bibliothèque, rapport consolidé, alertes, marque, intégrations, offre partenaire.

La partie « Organisation » des Paramètres (`/settings/organization/*`) a été auditée le même jour dans `AUDIT_CONFIGURATION_HUMELY.md` ; elle n'est pas refaite ici.

Le périmètre audité comprend :
- **14 routes web** : 9 pages et 5 redirections ;
- **les panneaux et dialogues métier** : actions en masse (invitation, retrait, statut, marque, réglages), départ d'un collaborateur, partage public d'un client, poussée de bibliothèque, clés d'API et webhooks, facturation de gros ;
- **71 routes API** :
  - `portfolio.controller.ts` (41) ;
  - `partner-integrations.controller.ts` (11) ;
  - `partner-billing.controller.ts` (6) ;
  - l'API partenaire par clé, `partner-api.controller.ts` (5) ;
  - `public-client-share.controller.ts` (1) ;
  - `admin-partner-offer.controller.ts` (4, console de la plateforme) ;
  - `GET /organizations/mine`, `POST /organizations`, `POST /auth/switch-organization`.

**Méthode :**
- Lecture complète des contrôleurs et des services : `portfolio/*` et `partner/*`.
- Un test d'attaque sur le serveur réel, avec 4 comptes et 6 organisations jetables.
- Un passage navigateur et une mesure de performance.
- Base de dev uniquement, adresses `@example.com`, SMTP factice. Aucune invitation réelle, aucune synchronisation externe, aucune offre partenaire publiée.
- Toutes les organisations de test ont été effacées ; à la fin, la base n'en contient plus aucune créée pendant l'audit (vérifié par requête).

---

## A. Synthèse globale

**État initial.** L'architecture est saine. Toutes les routes partent des appartenances ACTIVES du compte. Un identifiant étranger donne un 404, et chaque information ou action est soumise aux permissions effectives du compte dans l'organisation visée, relues en base.

Les actions en masse sont le point fort du module : elles réutilisent les services unitaires et donnent un verdict par organisation. Elles prévoient un aperçu par défaut, une écriture au journal de chaque organisation et le respect de la politique MFA du client. Ont aussi été vérifiés sains :
- les jetons des partages publics, hachés et révocables ;
- les clés d'API, hachées, révocables, réservées aux revendeurs ;
- la neutralisation des formules dans l'export CSV du rapport ;
- l'absence de suivi des redirections par les webhooks.

**Défauts trouvés et corrigés :**

| ID | Criticité | Défaut |
|---|---|---|
| O1 | **Élevée** | La console **contournait la double authentification exigée par un client**. Un compte sans MFA, membre d'une organisation qui l'exige, pouvait, depuis une autre organisation : lire la fiche du client (équipe avec adresses e-mail, journal, campagnes), le **suspendre ou l'archiver** s'il en était propriétaire, créer un lien public de ses chiffres, lire sa bibliothèque et s'en servir comme modèle de réglages. Or la session elle-même lui était refusée. |
| O7 | **Élevée** | **L'import d'employés par l'API partenaire ignorait le périmètre de groupes du compte de la clé.** Un administrateur limité à un groupe pouvait renommer, modifier ou restaurer n'importe quel employé de l'organisation : c'est le contournement que l'audit Employés avait fermé pour l'interface. Cause racine : le périmètre était optionnel et valait par défaut « toute l'organisation ». |
| O6 | Moyenne | **SSRF des webhooks partenaires** (en production). `https://[::ffff:169.254.169.254]/` (métadonnées du cloud) ou `https://[::ffff:127.0.0.1]/` étaient acceptés : le parseur d'URL réécrit ces adresses en hexadécimal, forme que le filtre ne reconnaissait pas. De plus, le nom était vérifié puis résolu une seconde fois par `fetch` (fenêtre de *DNS rebinding*). |
| O2 | Moyenne | Appliquer les réglages Cyber League d'un modèle, ou créer un client à partir d'un modèle, **copiait la date d'activation de la Ligue du modèle**. Cette date sert de référence à la mesure d'impact « avant / après » : celle du client était faussée. Le cache des classements n'était pas non plus vidé après l'application en masse. |
| O4 | Faible | **Injection de formules** dans l'export CSV de facturation de gros : le nom du client, choisi par le client, n'était que mis entre guillemets. |
| O3 | Faible | Le nom d'expéditeur du cabinet ne demandait que le rôle OWNER ou ADMIN, pas le droit « Gérer les paramètres » qu'annonce le code. |
| O5 | Faible | La clôture mensuelle de facturation de gros acceptait un **mois futur**. Elle aurait figé des chiffres trop tôt et bloqué la clôture automatique de ce mois. Fonction dormante : aucune offre n'est publiée. |
| O8 | Faible (affichage) | Fiche client à 390 px : débordement horizontal de 57 px quand un membre a une adresse longue. |

**Améliorations annexes :**
- La fiche client lit le risque avec le même modèle de calcul que la liste.
- Quatre imports inutilisés retirés du module.

**Qualité technique : bonne.** Après correction : 61/61 attaques et contrôles, 30/30 contrôles navigateur, lectures sous la seconde avec 30 clients.

**Verdict : ACCEPTABLE SOUS RÉSERVE** (§I).

## B. Inventaire exhaustif — 14 routes web, toutes auditées

| ID | Page | URL | Fonctions | Backend | Couverture | Tests | Résultat |
|---|---|---|---|---|---|---|---|
| P1 | Clients | `/organizations` | liste triée par priorité, filtres (statut, abonnement, étiquettes, risque), sélection, actions en masse | `GET /portfolio`, `/portfolio/ids`, `/bulk/*` | Complète | isolation, MFA (élément sans faits), navigateur 1366 + 390 | OK (O1) |
| P2 | Fiche client | `/organizations/[id]` | situation, risque, équipe, campagnes, activité, note privée, partage, statut, quitter | `GET /portfolio/:id`, `/private`, `/status`, `/shares*`, `/leave` | Complète | isolation (404), MFA, validation, partage public, navigateur | OK (O1, O8) |
| P3 | Équipe du cabinet | `/organizations/team` | qui a accès à quel client, départ d'un collaborateur | `/portfolio/team*`, `/team/:id/offboard` | Complète | isolation, MFA (client exclu), navigateur | OK |
| P4 | Bibliothèque | `/organizations/library` | contenus d'une organisation source, poussée vers des clients | `/portfolio/library*`, `/library/push` | Complète | isolation, MFA (source refusée), navigateur | OK (O1) |
| P5 | Rapport consolidé | `/organizations/report` | chiffres agrégés, export CSV / PDF | `/portfolio/report*` | Complète | isolation (rien d'un étranger), MFA (exclu), CSV neutralisé, navigateur | OK |
| P6 | Alertes | `/organizations/alerts` | règles, alertes ouvertes, résumé quotidien | `/portfolio/alerts*`, `/digest*` | Complète (lecture et code) | navigateur ; pas d'envoi réel du résumé | OK |
| P7 | Marque du cabinet | `/organizations/brand` | cabinet par défaut, nom d'expéditeur, application aux clients | `/portfolio/brand*`, `/bulk/brand` | Complète | isolation, droit « Gérer les paramètres », navigateur | OK (O3) |
| P8 | Intégrations | `/organizations/integrations` | clés d'API, webhooks, livraisons | `/portfolio/integrations/*` | Complète | clé créée et utilisée, tests unitaires SSRF, navigateur | OK (O6) |
| P9 | Offre et facturation de gros | `/organizations/offer` (`?vue=facturation`) | offre partenaire, activation, relevé, clôture | `/portfolio/offer*`, `/partner-billing*` | Partielle | clôture d'un mois futur, CSV (unitaire), navigateur | OK (O4, O5). **Limite** : aucune offre publiée en dev, l'affectation d'un client n'est pas testée de bout en bout |
| R1 | Ancienne Activité | `/organizations/activity` | redirection | — | — | navigateur | → `/organizations` |
| R2 | Ancienne Distribution | `/organizations/distribution` | redirection | — | — | navigateur | → `/organizations` |
| R3 | Ancienne Analyse | `/organizations/insights` | redirection | — | — | navigateur | → `/organizations` |
| R4 | Ancienne Facturation | `/organizations/billing` | redirection | — | — | navigateur | → `/organizations/offer?vue=facturation` |
| R5 | Ancienne Abonnements | `/organizations/subscriptions` | redirection | — | — | navigateur | → `/organizations` |

**Garde d'accès du module** (`organizations/layout.tsx`) : un compte à organisation unique, sans droit de revendeur, est renvoyé vers son accueil. Vérifié dans le navigateur (arrivée sur `/dashboard`).

**Routes publiques et sans session :**
- `/partage/[token]` : la page d'un client vue par sa direction, via `GET /public/client-share/:token` ; testée (ouverte, aucune adresse, inaccessible après retrait) ;
- l'API partenaire `/api/v1/partner/*`, appelée avec une clé : testée.

**Total : 14 routes découvertes, 14 auditées.**

**Vérification croisée :**
- les fichiers `page.tsx` sous `app/(app)/organizations` (14) ;
- la recherche de la barre du haut (`TopbarSearch`, 7 entrées, toutes couvertes) ;
- tous les appels `apiFetch` des pages et de `components/portfolio`, tous rattachés à une ligne ci-dessus ;
- les 4 contrôleurs côté API.

## C. Résultats par page

- **P1 Clients.** Pour un client qui exige la MFA, l'élément ne donne plus que le nom et le statut : pas d'abonnement, d'effectif, d'activité, de signaux ni de risque, avec le drapeau `mfaRequired` (O1). Une sélection de 300 identifiants ne fait jamais tomber l'API. Les actions en masse d'un étranger sont refusées organisation par organisation, sans aucune écriture.
- **P2 Fiche client.**
  - O1 : rien de l'organisation n'est lu sans la MFA qu'elle exige. Une note explique pourquoi et renvoie vers l'activation de la double authentification.
  - O8 : la grille laisse rétrécir ses colonnes, et les adresses longues sont tronquées au lieu de faire déborder la page.
  - Contrôles en place : champs inconnus (affectation de masse) refusés, note de 20 000 caractères refusée, statut inconnu refusé, partage de 10 000 jours refusé ; impossible de quitter l'organisation de la session courante ou un client dont on est le seul propriétaire.
- **P3 Équipe.** Un client qui exige la MFA n'apparaît plus dans la matrice. Le départ d'un collaborateur passe par le moteur en masse, qui vérifie la MFA, les droits, la hiérarchie et la règle S1 de l'audit Configuration.
- **P4 Bibliothèque.** Une source qui exige la MFA est refusée (403). Les droits de création sont vérifiés sur chaque cible.
- **P5 Rapport.** Un client sans droit de lecture du risque ou soumis à la MFA est exclu et compté à part. Les cellules du CSV sont neutralisées.
- **P7 Marque.** O3 corrigé. Un client peut toujours retirer la marque du cabinet depuis ses propres paramètres (code relu, non modifié).
- **P8 Intégrations.** O6 : forme canonique des adresses IPv6, et résolution unique faite par la connexion elle-même. En développement, un récepteur local reste accepté.
- **P9 Offre.** O4 et O5 corrigés. La construction du CSV a été déplacée dans un module pur et testé.
- **Création d'un client** (dialogue de la console, `POST /organizations`). Un modèle qui exige la MFA ne prête plus ses réglages à un compte sans MFA (O1). La Ligue d'un nouveau client démarre le jour de sa création (O2).

**Reste à améliorer :**
- Un lien de partage public reste actif si son créateur quitte le client, ou si le client est archivé ou en cours de suppression. Il est révocable par les autres responsables et expire en 180 jours au plus. À trancher côté produit.
- Le résumé quotidien et le récapitulatif mensuel ne sont pas envoyés réellement.

## D. Rapport de cybersécurité

| ID | Référence | Criticité | Cause racine | Impact | Correction | Vérification | État |
|---|---|---|---|---|---|---|---|
| O1 | CWE-308 / CWE-863, OWASP A07 et A01 | Élevée | La politique MFA n'était appliquée qu'à la session (`JwtAuthGuard` pour l'organisation du jeton, `switchOrganization`). Le portefeuille atteint d'autres organisations **sans session**, et seul le moteur en masse la revérifiait. | Lecture de données personnelles (équipe, journal) et suspension d'un client par un compte qui ne pourrait pas y entrer. | Correction centrale dans `loadAccess` : `mfaBlocked`, permissions vidées. Également dans `PortfolioService.authority` (fiche, statut), les partages, la marque, la source de bibliothèque, le modèle de réglages et `OrganizationsService.loadTemplate`. | Smoke : 13 contrôles (fiche, statut, partages, liste, équipe, rapport, bibliothèque, modèles), plus la référence « la session est refusée » | Corrigé |
| O7 | CWE-639 / CWE-863, OWASP API1 et API5 | Élevée | `importCsv(…, options = {})` : sans périmètre, l'import valait « toute l'organisation ». L'API partenaire l'appelait sans périmètre. | Un compte limité à un groupe modifie des employés hors de son périmètre via une clé d'API. | Le périmètre est **obligatoire** dans la signature (`importCsv` et `previewImport`), ce qui rend l'oubli impossible à la compilation. L'API partenaire calcule le périmètre comme l'interface. | Smoke : l'employé hors groupe garde son prénom, la nouvelle personne arrive dans le groupe | Corrigé |
| O6 | CWE-918 (SSRF), CWE-367 | Moyenne | Filtre d'adresses limité à la forme pointée, résolution DNS en deux temps. | Appels du serveur vers les métadonnées du cloud ou vers le réseau interne (production). | `isPrivateAddress` délègue à `isNonPublicAddress` (garde SMTP). La livraison passe par `postWebhook` avec `publicOnlyLookup`, qui résout une seule fois au moment de la connexion. | Jest : **4 formes d'URL acceptées avant la correction**, refusées après ; résolveur simulé (public, privé, mélange) ; livraison réelle vers un récepteur local ; redirection non suivie | Corrigé |
| O4 | CWE-1236 (CSV injection) | Faible | Cellule mise entre guillemets sans neutralisation. | Formule exécutée dans le tableur du revendeur. | `statementCsv` (pur) utilise `csvCell`. | Jest : `=HYPERLINK(…)` devient du texte | Corrigé |
| O3 | CWE-285 | Faible | Contrôle sur le rôle seul. | Un ADMIN privé de « Gérer les paramètres » change le nom d'expéditeur des e-mails des clients. | `managedCabinet(…, 'organization.settings.manage')`. | Smoke : 403 pour cet ADMIN, 200 pour le propriétaire | Corrigé |

**Isolation multi-tenant (résultats séparés).** Un compte étranger a été lancé contre chaque route d'un client. Résultat :
- **9 routes unitaires** → 404 : fiche, note privée, statut, partages (liste et création), départ, bibliothèque, marque du cabinet, équipe ;
- **3 actions en masse** → refus par organisation, sans aucune écriture ;
- **portefeuille et rapport** (JSON et CSV) : aucun élément du client ;
- **retrait d'un partage par l'étranger** → 404.

Aucune route ne fait confiance à un identifiant d'organisation fourni par le client sans le chercher parmi les appartenances du compte. L'affectation de masse est refusée.

**Vérifié sain sans modification :**
- partages publics (jeton haché, expiration bornée à 180 jours, retrait, aucune donnée personnelle) ;
- clés d'API (réservées aux revendeurs, hachées, 10 au plus, expirent) ;
- signature HMAC horodatée des webhooks, réponse jamais lue, désactivation après échecs ;
- copie de bibliothèque (contenu vérifié dans la source, droits de création sur chaque cible, fichiers copiés dans le dossier du client) ;
- limites de débit propres aux actions en masse et aux exports.

## E. Performance

Mesure réelle (`api/test/organization-perf-check.mjs`) : un cabinet, 30 clients dont 3 de 300 employés, 5 appels par route.

| Route | Médiane | Max |
|---|---|---|
| `GET /portfolio` | 253 ms | 323 ms |
| `GET /portfolio/:id` | 189 ms | 343 ms |
| `GET /portfolio/team` | 81 ms | 89 ms |
| `POST /portfolio/report` | 124 ms | 160 ms |
| `POST /portfolio/report/csv` | 663 ms | 894 ms |
| `GET /partner-billing` | 123 ms | 200 ms |
| Aperçu d'action en masse sur 30 clients | 66 ms | 102 ms |

Les 8 autres routes ont toutes une médiane inférieure à 60 ms.

Aucune lenteur constatée, donc aucune optimisation n'a été faite. Le coût de la correction O1 est d'une requête de plus par liste : la liste charge maintenant les accès avant les faits, sans requête supplémentaire par organisation.

**Non mesuré :** un cabinet de plusieurs centaines de clients. Les requêtes sont ensemblistes et la limite de sécurité est de 1 000 appartenances.

## F. Tests

| Suite | Résultat |
|---|---|
| `api/test/organization-audit-smoke.mjs` (nouveau) | **61/61** sur le code corrigé |
| Navigateur `scratchpad/pw/org-pages-check.mjs` : 9 pages × 1366 et 390 px, note MFA, 5 redirections, compte à organisation unique | Premier passage 28/30 : O8 réel, plus 1 délai trop court dans mon script (la redirection fonctionne, vérifié à part). Après correction : **30/30** |
| Jest API | **2 652 réussis, 0 échec** (2 637 avant ; +15 : SSRF ×9, Ligue ×4, facturation ×2) |
| Web | `tsc` OK ; Vitest portefeuille **103/103** ; eslint OK |
| `organization-perf-check.mjs` (nouveau) | 0 lent, 0 erreur |
| Smoke principal (copie sans HackMyIP) | 1 085 réussis / 22 échecs, contre 1 086 / 21 pour la référence. Les 21 échecs connus sont identiques. Le 22e, « l'entrée de journal d'un import dit combien ont été créés, restaurés et mis à jour (undefined) », **n'a pas été reproduit** : rejoué isolément, il donne exactement les chiffres attendus (1 créé, 1 restauré, 0 mis à jour). Le smoke ne lit pas le statut de cet appel ; un refus pour débit sur l'import (5 par minute) en est la cause probable. À surveiller au prochain passage. 3 organisations laissées par l'arrêt connu du smoke ont été effacées. |
| Non-régression, sur le code final | `settings-audit-smoke` **92/92**, `rbac-smoke` **62/62**, `league-audit-smoke` **46/46**, `employees-audit-smoke` 84/91 lancé à la suite des autres (connexions limitées par le débit, 429 → 401), puis **91/91** lancé seul |

**Bloqués :** l'affectation d'un client en facturation de gros (pas d'offre publiée en dev ; la publier modifierait un état partagé de la plateforme) et l'envoi réel des résumés.

**Couverture :** non mesurée.

**Avant / après :**
- **O6** : défaut reproduit par un test (4 échecs) avant la correction.
- **O1 et O7** : établis par lecture du code, puis prouvés corrigés par le smoke. L'ancien code n'a pas été rejoué. Pour O1, la référence montre que la même organisation refuse la session.

## G. Fichiers modifiés

| Fichier | Raison | Impact |
|---|---|---|
| `api/src/portfolio/portfolio-access.ts` | O1 : `mfaBlocked`, `mfaBlocks`, `MFA_REQUIRED_MESSAGE` | Tous les lecteurs de `loadAccess` voient un accès vide pour un client dont la MFA n'est pas satisfaite |
| `api/src/portfolio/portfolio.service.ts` | O1 (liste, fiche, statut), modèle de risque aligné, imports inutilisés | Nouveau champ `mfaRequired` |
| `api/src/portfolio/portfolio-rules.ts` | Type `mfaRequired` | — |
| `api/src/portfolio/client-share.service.ts`, `brand.service.ts`, `portfolio-library.service.ts`, `portfolio-bulk.service.ts` | O1, O3, O2 (vidage du cache) | 403 explicites |
| `api/src/organizations/organizations.service.ts` | O1 (modèle d'un nouveau client) | — |
| `api/src/organizations/organization-template.ts` (+ spec) | O2 | La Ligue est comparée par ses interrupteurs ; un modèle `{enabled:true}` et un client sur les valeurs par défaut ne sont plus jugés différents |
| `api/src/gamification/engine/settings.ts` (+ spec) | O2 : `copyLeagueSwitches`, `leagueSwitchesOf` | Pur |
| `api/src/employees/employees.service.ts`, `api/src/partner/partner-api.service.ts` | O7 | Signature de `importCsv` et `previewImport` modifiée (périmètre obligatoire) |
| `api/src/partner/partner-webhooks.ts` (+ spec), `partner-webhooks.service.ts` | O6 | `fetch` remplacé par `http(s).request` à résolution vérifiée |
| `api/src/portfolio/wholesale.ts` (+ spec), `partner-billing.service.ts` | O4, O5 | Construction du CSV déplacée dans le module pur |
| `api/src/portfolio/dto.ts` | Import inutilisé | — |
| `web/src/app/(app)/organizations/[id]/page.tsx`, `web/src/lib/portfolio-view.ts` | Note MFA, O8, types | — |
| `api/test/organization-audit-smoke.mjs`, `api/test/organization-perf-check.mjs` (nouveaux) | Preuves | — |

**Aucune migration.**

## H. Risques résiduels

1. **O1 et O7 non rejoués sur l'ancien code** (voir §F).
2. **Partages publics** : ils survivent au départ de leur créateur et à l'archivage du client (§C). Décision produit.
3. **Délégation implicite** : un compte présent dans un client avec le rôle ADMIN y agit depuis la console comme depuis l'intérieur. C'est voulu ; les règles d'accès de l'audit Configuration s'appliquent.
4. **Facturation de gros** non testée de bout en bout (aucune offre publiée). Clôturer le mois **en cours** reste possible, comme le permet l'interface : c'est peut-être voulu, à confirmer.
5. **Non vérifié :** envoi réel des résumés et récapitulatifs, webhook vers un vrai récepteur public, organisations de plusieurs centaines de clients, lecteur d'écran.
6. **La règle MFA côté interface** ne s'affiche que sur la fiche : la liste n'explique pas encore pourquoi un client n'a pas de chiffres.

## I. Verdict final

**ACCEPTABLE SOUS RÉSERVE.**

Aucun problème critique connu. Les 2 défauts de criticité élevée (O1, O7) et les 6 autres sont corrigés et couverts par des tests automatisés, et l'isolation entre organisations a été vérifiée route par route. Restent incomplets : la facturation de gros de bout en bout, les envois réels et les très grands portefeuilles.

Ce verdict ne signifie pas que le module est exempt de vulnérabilités.
