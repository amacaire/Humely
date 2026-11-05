# Bibliothèque de templates Humely

Dix expériences complètes de sensibilisation, prêtes à l'emploi : **contexte → e-mail → décision → simulation → comportement → révélation → indices → apprentissage → quiz → retest → Human Risk**.
Elles sont stockées avec le modèle **existant** (scénarios, versions immuables, pages de destination, tags) — aucune seconde architecture de templates.

## Les 10 templates

| # | Slug | Catégorie | Difficulté | Leviers | Indices (dont subtils) | Page de destination |
|---|---|---|---|---|---|---|
| 01 | `cloud-session-a-valider` | Identity | MEDIUM | compte, routine | domaine, reconnexion, urgence modérée, lien, procédure | connexion suite cloud (carte centrée) |
| 02 | `document-partage-collaboratif` | Collaboration | EASY | curiosité, collaboration | document inattendu, expéditeur, contexte, lien, langage | visionneuse de document floutée |
| 03 | `signature-electronique-avenant` | Documents | MEDIUM | document, routine | demande inattendue, demandeur, contexte, lien | signature électronique (aperçu + zone) |
| 04 | `dossier-partage-stockage-cloud` | Cloud | MEDIUM | document, curiosité | expéditeur externe, contexte, horaire, lien, intitulé | stockage documentaire (liste de fichiers) |
| 05 | `rh-document-disponible` | HR | HARD | autorité, routine | autorité RH, contexte, chemin habituel, domaine, lien — **sans urgence** | portail RH |
| 06 | `facture-fournisseur-portail` | Finance | HARD | financier, routine | expéditeur, commande sans référence, nouveau circuit, pièce jointe déguisée, confirmation | portail fournisseurs (facture, aucune coordonnée bancaire) |
| 07 | `colis-livraison-frais` | General | EASY | confort, financier | contexte, formule générique, petite somme, expéditeur, lien | suivi de colis (aucun paiement) |
| 08 | `it-verification-acces` | IT | HARD | autorité, compte | autorité, domaine, procédure, échéance, lien | portail IT en écran partagé |
| 09 | `reunion-visio-invitation` | Collaboration | HARD | collaboration, curiosité | organisateur, agenda, domaine, connexion pour rejoindre, lien | pré-connexion visio |
| 10 | `crm-notification-opportunite` | General | EXPERT | routine, financier, autorité | contexte, ré-authentification, confirmation hors outil, domaine, date, lien | application CRM avec fenêtre de reconnexion |

Diversité vérifiée par test : ≥ 12 codes d'indices différents, `URGENCY` dans 3 templates au plus, 4 niveaux de difficulté, ≥ 6 catégories, ≥ 8 leviers de manipulation. « Expert » signifie *plusieurs vérifications indépendantes nécessaires*, pas *indétectable*.

## Bibliothèque d'e-mails (page « E-mails »)

Dix templates d'e-mail autonomes, un par page de destination, dans la table `email_templates` (globaux, `organization_id` NULL, colonne `slug` `mail-<slug du scénario>`, migration 0018).
Ils reprennent la mise en page d'une notification classique : nom de marque en en-tête, filet de séparation, texte court, **un grand bouton centré**, pied de page gris.
Chacun partage avec sa page la **même marque de simulation, la même couleur et la même catégorie** (lues dans la définition du scénario : source unique, vérifiée par test).

| E-mail | Page de destination jumelle |
|---|---|
| Cloud Office — Validation de session | connexion suite cloud |
| Atelier Docs — Document partagé | visionneuse de document |
| SignaPro — Signature demandée | signature électronique |
| Coffre Partagé — Dossier partagé | stockage documentaire |
| Espace Collaborateur — Nouveau document RH | portail RH |
| Delmas Fournitures — Facture disponible | portail fournisseurs |
| Colis Express — Livraison impossible | suivi de colis |
| Support Informatique — Vérification d'accès | portail IT |
| MeetHub — Invitation à une réunion | pré-connexion visio |
| PipeCRM — Opportunité mise à jour | CRM |

- Les deux liens de chaque e-mail (bouton et « centre d'assistance ») sont `{{link}}` (lien de suivi Humely) ; aucun lien, image ou ressource externe ; variables `{{first_name}}` et `{{company_name}}` uniquement.
- Le **nom** du template est utilisé comme nom d'expéditeur affiché lors d'un envoi (comportement existant) : les noms se lisent donc comme des expéditeurs.
- Seed idempotent par `slug` (même service que la bibliothèque de scénarios) : créé si absent, mis à jour **sur place** seulement si le contenu change (les e-mails n'ont pas d'historique de versions), jamais dupliqué. Les clients ne peuvent ni les modifier ni les supprimer ; « Dupliquer » crée une copie du tenant.
- Un e-mail se combine librement avec n'importe quelle page (campagne « e-mail + page »).
- Tests : `api/src/library/email-library.spec.ts` (cohérence marque/couleur/catégorie, structure, sécurité, tonalité) et `testTemplateLibrary` (smoke : dix templates, pas de doublon, jumeaux, aperçu, isolation, campagne e-mail + page qui se lance).

## Modèle de données

- `scenarios` (global si `organization_id` est NULL) + `scenario_versions` (snapshot immuable) : ajout de `slug` (unique parmi les globaux), `landing_page_template_id` et `library jsonb` (contenu curé et métadonnées).
- `page_templates.slug` : `<slug>-v<n>`. **Une nouvelle version = une nouvelle ligne de page** : les campagnes déjà lancées gardent exactement la page et l'e-mail d'origine.
- `library` : catégorie, leviers, public, durée, objectifs (clés + textes), préheader, `replyTo`, texte brut, indices structurés (`code`, `where`, `severity`, `subtle`, `label`, `description`, `explanation`, `recommendedAction`, `target`), teachable moment (`title`, `intro`, `whatHappened`, `correctBehavior`, `takeaways`, `recommendation`), quiz avec clé de réponse, `riskSignals`, `retest`, `qualityScore` (interne), `contentHash`.
- Tags : table `tags` / `scenario_tags` existante (`identity`, `credential`, `finance`, `hr`, `document`, `cloud`, `social-engineering`, `link`, `sender`, …).

Les clients ne reçoivent **jamais** la clé de réponse ni le texte des indices : `GET /scenarios` et `GET /library/templates` n'exposent que les métadonnées de carte (`publicLibrary`).

## Domaine de simulation (configurable)

`SIMULATION_DOMAIN` (défaut `humely-simulation.example`, domaine réservé RFC 2606, jamais résolvable). Les adresses d'expédition affichées sont `<local>@<sous-domaine>.<domaine>`.
Une valeur invalide ou appartenant à un service réel (Microsoft, Google, DocuSign, Dropbox, Salesforce, …) est ignorée et remplacée par le défaut. Changer le domaine puis relancer le seed publie une **nouvelle version** de chaque template.
Rappel : l'expéditeur *technique* d'un envoi reste l'identité SMTP vérifiée de l'organisation (jamais usurpée) ; l'adresse « simulation » est celle affichée, analysée et expliquée dans le parcours d'apprentissage.

## Seed, versions, publication

- `LibrarySeedService` s'exécute au démarrage ; à la demande : `npm run db:seed:library` (imprime `CREATED / UPDATED / UNCHANGED / SKIPPED`).
- **Idempotent** : même contenu (hash) → rien ne change ; contenu modifié → nouvelle version `PUBLISHED`, précédente `ARCHIVED`, nouvelle page de destination, tags resynchronisés.
- Un template que l'administrateur a archivé/dépublié est **laissé tel quel** (`SKIPPED`).
- Statuts : `DRAFT` / `PUBLISHED` / `ARCHIVED` (gérés par les endpoints d'administration existants `/admin/scenarios/*`). Les clients ne voient que `PUBLISHED`.
- Ajouter un template : créer `api/src/library/templates/NN-nom.ts` (fabrique `TemplateFactory`), l'enregistrer dans `registry.ts`, lancer `npx jest src/library`.

## Sécurité et vie privée

- Aucun mot de passe n'est transmis, stocké ni journalisé : les champs des pages n'ont **pas** d'attribut `name` (un navigateur ne sérialise que les champs nommés), CSP sans script, redirection 303 — voir [security/post-phishing-privacy.md](../security/post-phishing-privacy.md). La soumission n'enregistre que l'événement anonymisé (`FORM_SUBMITTED` = `CREDENTIAL_INTERACTION` du moteur de risque).
- Tous les liens des e-mails sont `{{link}}` (remplacé par le lien de suivi Humely) ; les pages n'ont aucun lien ni ressource externe ; aucune variable `{{password}}`/token n'existe.
- Le HTML des e-mails et des pages passe par le sanitizer de la plateforme **sans aucune perte** (vérifié sur les 20 pièces) ; les pages « Humely » (`.hx-page`) reçoivent une feuille de style de confiance injectée au service, sans effet sur les autres templates.
- Marques de simulation inventées (« Cloud Office », « SignaPro », « Coffre Partagé »…), logos dessinés en CSS : aucun asset propriétaire, aucun domaine réel.

## Variables

`{{first_name}}`, `{{last_name}}`, `{{company_name}}`, `{{campaign_name}}`, `{{campaign_date}}` (date longue en français), `{{email}}`, `{{link}}`. Les variables inconnues sont laissées telles quelles.

## Aperçu, « Utiliser ce modèle », personnalisation

- `GET /library/templates` (cartes) et `GET /library/templates/:id/preview` (e-mail rendu, texte, page de destination inerte, indices, objectifs, signaux, retest) ; l'aperçu « après le clic » réutilise `GET /scenarios/:id/learning-preview`.
- Interface : **Campagnes → Bibliothèque de modèles** (`/campaigns/library`) : onglets Recommandés / Identité / Finance / RH / Collaboration / Cloud / IT / Documents / Général, filtres difficulté et recherche, aperçu à trois onglets avec bascule ordinateur/tablette/mobile.
- « Utiliser ce modèle » ouvre `/campaigns/new?template=…&landing=…` : scénario et page de destination préconfigurés, tout reste modifiable. Seuls des identifiants publics de template circulent dans l'URL.
- Le template global n'est jamais modifiable par un client : « Dupliquer » crée une copie du tenant (contenu curé et page conservés). Si le texte de la copie est modifié, les indices qui ne correspondent plus ne sont simplement plus ancrés.

## Signaux Human Risk et rapports

`riskSignals` utilise les noms du moteur : `EXPOSED`, `OPENED`, `CLICKED`, `LANDING_VISITED`, `CREDENTIAL_INTERACTION`, `ATTACHMENT_INTERACTION` (facture), `REPORTED`. Correspondance avec les libellés du cahier des charges : `LANDING_VIEWED` = `LANDING_VISITED`, `CREDENTIAL_INTERACTION` = soumission du formulaire simulé ; `DOCUMENT_OPENED` est mesuré comme `LANDING_VISITED` (aucun événement dédié n'a été ajouté au moteur). Le retest (`afterDays`, difficulté conseillée, axes) est déclaré et affiché ; le retest effectif reste dérivé par le moteur HRM (première simulation suivant l'apprentissage).

## Tests

- Jest `api/src/library/library-templates.spec.ts` (96 tests) : domaine, 10 templates distincts, diversité, e-mails (sans lien externe, variables autorisées, alternative texte, pas de « URGENT !!! »), pages (simulateur autonome, sans `name`, sans script/ressource externe), 3–6 indices ancrés (validateur du moteur), quiz 2–3 questions à clé valide, signaux compatibles.
- Smoke `api/test/smoke.mjs` → `testTemplateLibrary` : catalogue, 10 aperçus, 10 designs distincts, pas de fuite de la clé de réponse, multi-tenant (modification/suppression refusées, copie invisible pour l'autre tenant), campagne complète jusqu'au rapport « Identifiants compromis » et au parcours post-phishing curé.
- Audit `api/test/audit-no-secret.sh '<marqueur>'` : aucune occurrence dans le dump de la base ni dans les journaux.
- Playwright `web/e2e/template-library.spec.ts` (écrit, **non exécuté** dans l'environnement de développement).

## Limites connues

Contenu pédagogique curé en français (l'anglais retombe sur l'analyse automatique) ; pas de mode sombre dans les e-mails (le sanitizer n'admet pas `@media`) ; « pixel-perfect » d'un logiciel réel volontairement non fait (marques et interfaces inspirées des conventions, pas de reproduction de marques) ; retest et rapport « par scénario / audience » non enrichis au-delà de l'existant.
