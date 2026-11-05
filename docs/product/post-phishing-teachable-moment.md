# Post-phishing « Teachable Moment » — guide produit et technique

## Objectif

Quand une personne ouvre le lien d'une simulation (ou signale le message), la page `/s/:token` devient un **parcours d'apprentissage de 60 à 120 secondes** :
non culpabilisant, construit sur les **vraies données du scénario**, mesurable, et relié à la boucle Human Risk Management
(*mesurer → comprendre → intervenir → retester*). C'est le premier maillon de la boucle « intervenir ».

Principes non négociables : ne jamais humilier (aucune formulation du type « vous vous êtes fait avoir » — vérifié par un test), ne jamais inventer un élément du
scénario ni une adresse de signalement, ne jamais conserver ni transmettre ce qu'une personne tape dans la page simulée.

## Parcours (5 étapes visibles)

| Étape | Contenu | Événements d'apprentissage |
|---|---|---|
| 1. Révélation | Titre factuel « C'était une simulation de phishing » (« Bien vu : … » si détecté), ce que la personne a fait, pourquoi ces messages fonctionnent, l'absence de danger réel, puis le vrai message (expéditeur, objet) et ses 3 premiers indices. « Ce qui s'est passé » et « Qu'est-ce que le phishing ? » sont repliés | `TEACHABLE_MOMENT_VIEWED` (serveur), `TEACHABLE_MOMENT_STARTED` |
| 2. Visite guidée | **Humely Mail** : barre d'application, volet des indices à gauche (un seul ouvert, avec son explication), vrai message à droite **rendu à l'identique** (HTML d'origine, dans un iframe isolé), encadré de la couleur de l'indice ; chaque indice se lit en quatre temps : où, pourquoi c'est suspect, le risque, ce qu'il fallait faire. Sur téléphone, le volet devient une feuille sous le message. Pas de fausse boîte de réception ; Répondre et Transférer sont désactivés et le disent | `RED_FLAG_VIEWED`, `RED_FLAG_EXPLORED`, `SPOT_COMPLETED` |
| 3. Les réflexes | Ce que l'attaquant voulait, anatomie, 5 questions (Qui/Pourquoi/Quoi/Où/Attendu), réflexe des 10 secondes (STOP/REGARDER/VÉRIFIER/AGIR) | — |
| 4. Quiz | 3 questions (premier contrôle, situationnelle, transfert à choix multiples), feedback immédiat, aucune note | `QUIZ_STARTED`, `QUIZ_ANSWERED`, `QUIZ_COMPLETED` |
| 5. Bilan | « Ce que vous retenez » (3 max), point d'attention personnalisé, carte d'action réelle, message de retest honnête | `LEARNING_COMPLETED` (serveur) |

Le module de formation associé à la campagne, le bouton « signaler » optionnel et le lien vers la bibliothèque sont conservés en fin de bilan (`LiveExtras`).

### Quatre parcours selon le comportement réel

Dérivé des `campaign_events` du destinataire (jamais deviné), avec la même priorité que le score de sensibilisation :

| Parcours | Condition | Ton |
|---|---|---|
| `DETECTED` | événement `REPORTED` | renforcement positif (« Bien joué ») |
| `CREDENTIAL` | `FORM_SUBMITTED` | « vous avez tenté de transmettre des informations » — **la valeur saisie n'existe nulle part, donc n'est jamais affichée** |
| `CLICKED` | `CLICKED` / `VISITED` | « vous avez ouvert le lien » |
| `VIEWED` | aucun des précédents | neutre |

## Contenu : calculé, jamais inventé

`api/src/learning/engine/` est un module **pur** (aucune dépendance Nest/DB, testé sous Jest). `buildTeachableMoment(input)` produit le `TeachableMoment` complet.

- **Analyseur** (`analyzer.ts`) : n'émet un indice que si l'élément est réellement présent dans le message — expéditeur, domaine (comparaison avec le domaine officiel
  **uniquement pour une marque reconnue** d'un catalogue), urgence, autorité, demande (connexion/paiement/document/validation), pièce jointe, salutation générique, lien,
  page de connexion simulée, contexte. Chaque `evidence` est une sous‑chaîne des données source (test automatisé, FR et EN, sur les 5 scénarios système).
- Les `redFlags` de l'auteur du scénario sont conservés **tels quels** (« Note de l'auteur »).
- Pas d'expéditeur (campagne basée sur un modèle d'e-mail) → aucun indice expéditeur/domaine. Pas de message → repli générique explicite (6 indices sans preuve).
- Le lien de la simulation est montré mais **jamais navigable** et aucune URL de destination n'est fabriquée.
- **Rendu fidèle, isolé** : le serveur rejoue le pipeline de l'envoi (modèle figé de la campagne, sinon modèle vivant, sinon scénario ; compilation CSS, variables, assainissement large), puis neutralise tous les liens (`#`, le lien de la simulation devient l'ancre `#lx-simulated-link`) et retire `<meta http-equiv>`. Le web l'affiche dans `<iframe sandbox="allow-same-origin" referrerPolicy="no-referrer">` avec une CSP propre (`default-src 'none'`, images `data:`/`https:`, styles en ligne, ni script, ni formulaire, ni frame). Sans `allow-scripts`, rien dans le message ne peut s'exécuter ; `allow-same-origin` sert uniquement à mesurer les indices. Le message est mis à l'échelle sur téléphone s'il est conçu pour une largeur fixe.
  `body.ts` reste la source des preuves (`evidence`) et le repli quand aucun HTML n'est disponible (texte en segments `text | link | mark`, sans `dangerouslySetInnerHTML`).
  Aucun jeton, aucune URL de suivi, aucune adresse de la personne dans le HTML rendu ; le chargement de la page ne crée aucun événement.
- `contentVersion` : `PHISHING_<M365|INVOICE|HR|IT|GENERIC>_V1`, stocké sur la session (reproductibilité ; seul point d'entrée d'un futur A/B).
- **Adaptatif léger** : un type d'indice dominant sur ≥ 2 sessions précédentes de la personne passe en tête et alimente « Votre point d'attention » (formulation non jugeante).
- **Quiz corrigé côté serveur** : les bonnes réponses ne quittent l'API qu'après réponse (`gradeAnswer`, `QuizAnswerKey`).

### Ajouter un archétype ou une langue

1. Langue : ajouter un `Catalog` dans `content.ts` (`CATALOGS`) + `web/src/lib/learning-i18n.ts` ; `Locale` dans `types.ts`.
2. Archétype : étendre `archetypeFor` et les entrées `archetype`-dépendantes du catalogue (question situationnelle, objectifs, glossaire).
3. Lancer `npx jest src/learning` : la suite vérifie qualité de contenu, absence d'invention et ton pour tous les scénarios/langues.

## Complétion = apprentissage, pas « page chargée »

`isLearningComplete` : révélation vue **et** au moins `min(2, nb indices)` indices explorés **et** quiz entièrement répondu. `completed_at` est posé **une seule fois**
(`UPDATE … WHERE completed_at IS NULL`). Un indice est « exploré » quand son explication est restée ouverte ~1,5 s — rien d'autre n'est exigé (pas de dark pattern).
Le navigateur ne peut pas déclarer une complétion : `LEARNING_COMPLETED` n'est pas un type d'événement acceptable côté client.

## Modèle de données (migration 0016)

- `learning_sessions` — une par destinataire (`unique(recipient_id)`) : `content_version`, `locale`, `path`, `state` (jsonb : ids d'indices explorés, correct/incorrect par question, score « repérer » — jamais de texte libre), `dominant_flag_type`, `started_at`, `completed_at`.
- `learning_events` — append‑only, **séparée de `campaign_events`** (aucune pollution des dashboards ni de `lastInteractionAt`), idempotente (`unique(recipient_id, dedupe_key)`), `metadata` limité par liste blanche (identifiants sûrs, booléens, petits entiers).
- `organizations.learning_settings` (jsonb) — `{ reportingMethod, securityTeamContact, reportInstructions, primaryColor }`.
- Suppression RGPD d'un employé (`EmployeesService.eraseData`) : sessions et événements supprimés.

## Sécurité et vie privée

Voir [security/post-phishing-privacy.md](../security/post-phishing-privacy.md). En résumé : aucune saisie ne peut partir du navigateur (champs sans `name`), token secret unique identifiant,
expiration, throttling, DTO strictement whitelistés, aucun e-mail/nom/id dans l'URL ni la réponse, pas de bonnes réponses exposées.

## Intégration Human Risk Management

- Une session **terminée** est exposée au moteur comme un enregistrement de formation (`TRAINING_COMPLETED`, source `LEARNING`) par `LearningSignalProvider`.
  Elle nourrit la dimension « formation », le **retest dérivé** (première simulation après l'apprentissage) et les interventions (`type = TEACHABLE_MOMENT`, mesurées comme les autres).
- Une session ouverte mais non terminée **ne produit aucun signal** : ni récompense, ni pénalité (pas de sur‑pénalisation).
- Le comportement initial n'est **pas effacé** : c'est le retest qui tranche. Le score « 3 indices sur 4 » **n'entre jamais** dans le score de risque.
- Le moteur de score (`risk/engine`) n'est pas modifié ; déclencheur : `requestRecalculation('TRAINING_COMPLETED')` à la complétion.

## Réglages de l'organisation

`/settings/learning` (permission `organization.settings.manage`, audité `LEARNING_SETTINGS_CHANGED`) : méthode de signalement, contact et consignes (texte libre, 300 car. max, balisage retiré),
couleur d'accent **refusée si le contraste avec le texte blanc est < 4,5:1**. Sans réglage : message générique — **jamais d'adresse inventée**. Pas de logo (aucune infrastructure d'upload).

## Aperçu administrateur

`/learning-preview` (`GET /scenarios/:id/learning-preview?lang=&path=&landingPage=`, permission `templates.view`) : même composant que celui des destinataires, mode lecture seule (aucune session ni événement),
avec **rapport de validation** du contenu (`validateTeachableMoment` : objectifs, actions, quiz, ancrage des indices, preuves).

## Rapports et KPIs

- `GET /campaigns/:id/report/learning` (`reports.view`) et bloc `learning` de `/risk/overview` : parcours ouverts/commencés/terminés, taux de complétion, durée moyenne (approximée : `completed_at − started_at`),
  réussite au quiz, répartition par comportement et par type d'indice dominant. Comptages uniquement, aucun identifiant personnel.

## Accessibilité

Boutons natifs pour chaque hotspot (`aria-expanded`, `aria-controls`, focus visible), **liste alternative** de tous les indices, statut jamais porté par la seule couleur (icône ✓ + texte),
zones tactiles ≥ 44 px, focus déplacé à chaque étape, régions `aria-live` pour le feedback, animations CSS uniquement et **désactivées** sous `prefers-reduced-motion`. Mobile d'abord (pas de survol requis).

## Tests

- Jest (`npx jest src/learning`) : 47 tests du moteur pur.
- `api/test/smoke.mjs` → `testTeachableMoment` : confidentialité de la saisie, contenu réel, parcours, idempotence, complétion unique, HRM, rapports, isolation, aperçu, réglages.
- Playwright : `web/e2e/post-phishing.spec.ts` + `web/playwright.config.ts`. **Écrits mais non exécutés dans l'environnement de développement** (bibliothèques système du navigateur absentes) :
  `npm i -D @playwright/test && npx playwright install --with-deps chromium && npm --prefix web run test:e2e`.

## Limites connues

Pas de logo d'organisation ; le message est rejoué en texte + hotspots (choix de sécurité : pas de fidélité au pixel) ; A/B testing = uniquement `contentVersion` ;
retest « réussi » par campagne non calculé (disponible au niveau organisation via HRM) ; approfondissements = courts textes statiques ; reprise d'un quiz partiel : les questions déjà répondues renvoient leur feedback à la nouvelle réponse.
