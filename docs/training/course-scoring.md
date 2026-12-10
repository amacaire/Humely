# Scoring des cours et rapport de formation

Complète [`course-studio.md`](./course-studio.md). Un cours publié dans le studio peut maintenant être **assigné**, **suivi par un
employé** (qui n'a pas de compte : un lien personnel suffit), **noté**, et ses résultats sont lisibles dans `/formations/reports`.

## Parcours

1. **Assigner** (carte de la **bibliothèque**, fiche du cours, page Rapport « Assigner un cours » avec choix du cours, ou page d'une
   personne). Le dialogue est une **liste à cocher de tous les employés actifs** (une seule requête) : recherche, filtre par groupe
   (filtrer un groupe puis « Tout sélectionner » = cocher tout le groupe), « Tout sélectionner » / « Tout désélectionner » (la case
   d'en-tête est à trois états et ne concerne que les lignes affichées), sélection par plage avec Maj+clic, « Voir la sélection » pour
   vérifier, et collage d'une liste d'e-mails qui coche exactement ces personnes (adresses introuvables signalées). Les personnes qui ont
   **déjà** le cours restent visibles, cochées et désactivées : on voit qui reste, et « Tout sélectionner » ne les touche jamais. Écran de
   résultat : copier tous les liens ou **exporter en CSV** (nom, e-mail, lien) pour un publipostage. Concrètement : n'importe quelle
   **combinaison** de « tous les employés actifs », de **groupes** et de **personnes** choisies une à une. Le serveur fusionne et
   **dédoublonne** (une personne dans deux groupes, ou choisie ET dans un groupe, compte une fois) et ne garde que les personnes actives
   de l'organisation (un identifiant d'une autre organisation est ignoré). Un **aperçu en direct** (`POST /training-assignments/preview`)
   annonce « N personnes recevront ce cours · M l'ont déjà » avant toute création. Les groupes sont résolus **à l'instant T** : quelqu'un
   qui rejoint le groupe plus tard n'est pas assigné automatiquement. Le cours doit être publié. Chaque personne reçoit **un lien
   secret** (`/cours/<jeton>`) ; seul son **hash** est stocké. Les liens ne s'affichent qu'à la création (copier un lien / tous les
   liens). Un index unique (cours, personne) rend un double clic ou une requête concurrente sans effet : jamais de doublon.
   **E-mail d'invitation** : à l'assignation, chaque nouvelle personne reçoit son lien **par e-mail** (case cochée par défaut, décochable),
   depuis l'identité d'envoi SMTP de l'organisation (`Paramètres → SMTP`) — jamais une identité usurpée. Voir la section « E-mail
   d'invitation » plus bas.
   **Gérer ensuite** (fiche du cours, panneau « Personnes assignées ») : `POST /training-assignments/:id/link` génère un nouveau lien
   (l'ancien cesse de fonctionner) ; `DELETE /training-assignments/:id` retire le cours à quelqu'un qui **n'a pas commencé** — dès qu'il
   existe une tentative, le serveur refuse (409) : une note n'est jamais détruite par un retrait.
2. **Suivre le cours** (`/cours/[jeton]`, public, plein écran, même cadre que l'aperçu du studio) : chaque question est validée par le
   **serveur** ; la bonne réponse et l'explication n'arrivent qu'**après** la réponse. Une question ne peut plus être modifiée une fois
   répondue (la première réponse compte). « Terminer » calcule la note. « Recommencer » ouvre une **nouvelle tentative**.
3. **Consulter** (`/formations/reports`, permission `training.view`) : onglets **Utilisateurs** / **Cours**, colonnes triables, recherche
   par nom, « Voir » (détail par cours ou par personne, tentative par tentative), export CSV.

## Règles de score (dans `api/src/training/course-scoring.ts`, testées)

- Note d'une tentative = bonnes réponses / nombre de questions, en %, arrondie. Une question **facultative** sans réponse compte comme fausse.
- **Terminer exige d'avoir répondu à toutes les questions obligatoires** (audit 2026-12-10, `unansweredRequired`) : le lecteur l'imposait déjà,
  le serveur refuse désormais aussi (`409 QUESTIONS_UNANSWERED`). Avant, une requête forgée terminait un cours sans y répondre.
- **Date de fin** (`completionTransition`) : posée seulement quand la tentative réussit. Une tentative sous le seuil laisse l'assignation
  « à recommencer » **sans** date de fin ; un cours déjà terminé le reste, avec sa première date, quel que soit le score d'une tentative
  volontaire ultérieure. Avant, la première tentative (même échouée) fixait la date (certificat, tendance mensuelle, posture faussés) ;
  CLI de reprise : `src/training/fix-training-completion-dates-cli.ts` (à blanc par défaut).
- Un lien de cours ne fonctionne que pour une personne **active** d'une organisation **active** (même règle que « Mon espace ») ; la
  réactiver rend le même lien utilisable.
  Un cours sans question n'a pas de note (« — »).
- Une réponse est juste si l'ensemble des options cochées est **exactement** l'ensemble des bonnes réponses.
- La note du cours d'une personne = sa **meilleure** tentative : refaire le cours ne peut qu'améliorer la note, jamais l'effacer.
- La version jouée est celle **publiée au moment de l'assignation** (`training_assignments.version_id`) : republier ensuite ne change pas
  un cours déjà distribué.

## Colonnes du rapport (`course-report.ts`, testé)

Le tableau s'affiche **toujours**, même sans résultat : onglet Utilisateurs = tous les employés actifs (à zéro tant que rien n'est
assigné), onglet Cours = tous les cours publiés de l'organisation. C'est une liste de suivi : une ligne à zéro est une information.

Colonnes : nom · cours assignés · débutés · terminés (des **nombres**) · **progression** (barre terminés/assignés — un « 2 » seul ne dit
pas « sur 5 ») · note moyenne (moyenne des meilleures notes) · **dernière activité** (dernière tentative/début/fin — repère qui est
bloqué ou à relancer) · action. Filtre de statut (rien d'assigné / pas débuté / en cours / tout terminé), recherche par nom, tri.
Les durées moyennes et les nouvelles tentatives ne sont plus dans le tableau (peu actionnables) mais restent dans le détail « Voir »
(tentative par tentative) et dans l'export CSV.

## Pages de détail (« Voir »)

« Voir » ouvre une **page** (pas un tiroir) : `/formations/reports/users/[id]` pour une personne, `/formations/reports/courses/[id]` pour un
cours (même mise en page). En-tête : nom, e-mail, une ligne de synthèse. Puis :

- **Histogramme « nombre de cours terminés vs score »** : dix tranches de 10 points, comptées sur la meilleure note de chaque cours terminé.
- **Anneau « participation »** : terminé / incomplet / pas encore commencé, avec le taux de complétion au centre. « Pas commencé » est
  un **gris neutre**, volontairement : ce n'est pas une faute, le produit ne culpabilise pas.
- **Tableau** : nom, catégorie (page personne), statut, score, nouvelles tentatives, dates d'inscription / début / fin, les deux durées,
  action « Voir » (historique tentative par tentative). Tri, recherche, filtre de statut, export CSV de la page.

Choix critiques par rapport à la maquette : pas de « Télécharger tous les certificats » (les certificats n'existent pas dans le produit) ;
colonne **Statut** ajoutée (mêmes couleurs que l'anneau, pour lire graphique et tableau ensemble) ; pas de filtre de catégorie (peu de
valeurs) ; une ligne de synthèse plutôt que des cartes de KPI redondantes avec l'anneau.

Graphiques en SVG maison (aucune bibliothèque de graphiques dans le dépôt), selon le guide dataviz : marques fines (barres ≤ 24 px, bout
arrondi de 4 px, base droite), grille hairline, un seul hue pour la série unique de l'histogramme (violet Humely, validé), texte en
jetons d'encre jamais en couleur de série, infobulle sur chaque marque (souris **et** clavier), zone de survol bien plus grande que la
barre, et alternative textuelle (`aria-label` du graphique + tableau). Couleurs de l'anneau (émeraude / ambre foncé / gris) passées au
validateur de palette : contraste, luminosité et chroma OK ; la séparation daltonisme (protan) de la paire émeraude/ambre est dans la bande
« légale » 6–8, d'où l'encodage secondaire obligatoire (légende avec effectifs, écarts de 2 px, infobulles, tableau).

## E-mail d'invitation (`course-invite-email.ts`, `course-invite.service.ts`)

Un produit qui apprend à se méfier des e-mails à lien doit envoyer un e-mail **irréprochable**, à l'opposé d'une simulation :
expéditeur = l'identité SMTP de l'organisation ; **aucun pixel de suivi, aucune image distante, aucun script** (la marque est un
wordmark texte : les images sont bloquées par défaut par beaucoup de clients) ; le lien est **toujours imprimé en clair** sous le
bouton ; ton calme (aucune urgence) ; encadré « Comment savoir que cet e-mail est légitime ? » avec « Un doute ? Ne cliquez pas » ;
version texte brut ; en-têtes `Auto-Submitted`. Mise en page : une table de 600 px, styles en ligne, polices système (rendu identique
Gmail / Outlook / Apple Mail), adaptée au mobile. Toute valeur insérée (titre du cours, nom de l'organisation, prénom) est **échappée**,
le sujet ne peut pas contenir de saut de ligne, et un lien qui n'est pas du http(s) simple est refusé (tests unitaires).

Envoi **asynchrone et honnête** : la requête d'assignation répond aussitôt, chaque personne passe de `PENDING` à `SENT` ou `FAILED` (avec
une raison courte en français : adresse refusée, authentification, serveur injoignable… jamais le dialogue SMTP brut). Rien n'est jamais
annoncé « envoyé » sans l'avoir été : sans serveur d'envoi configuré, l'assignation réussit, le statut est `FAILED` (« Aucun serveur
d'envoi configuré ») et la boîte de dialogue le dit d'avance, propose l'aperçu du mail, et garde « copier les liens » / CSV en secours.
Concurrence limitée (4) pour ne pas se faire couper par le fournisseur SMTP. Le lien n'étant stocké que sous forme de hash,
« Renvoyer l'e-mail » **régénère** le lien (l'ancien cesse de fonctionner) puis renvoie. Une personne désactivée n'est jamais
e-mailée. Le lien est construit sur `APP_URL` : il doit valoir l'URL publique de l'application en production.

## Sécurité

- Le cours envoyé à l'apprenant ne contient **aucune** bonne réponse ni explication (testé). Le client n'envoie jamais un score : le DTO
  refuse tout champ inconnu, seuls des identifiants d'options sont acceptés.
- Jeton inconnu ou régénéré → 404 ; routes publiques limitées en débit ; aucune donnée personnelle dans les réponses publiques.
- Isolation par organisation sur l'assignation, les rapports, le détail et la régénération de lien (testée A↔B) ; un identifiant d'employé
  d'une autre organisation est ignoré. RBAC : `training.manage` assigne, `training.view` lit.
- Effacement RGPD d'un employé : assignations (et tentatives, en cascade) supprimées, lien invalidé, sorti des rapports.

## Modèle de données (migration `0029_course_scoring`)

`training_assignments` gagne `version_id` et `access_token_hash` (index unique) ; nouvelle table `training_attempts` (une ligne par
tentative : réponses `{questionId: {optionIds, correct}}`, `question_count`, `correct_count`, `score`, dates).
Les anciennes assignations (post-phishing, sans `version_id`) ne sont pas comptées dans ce rapport.

## Pas construit (volontairement)

Échéances et limite de tentatives pour une assignation **manuelle** (ces deux-là existent déjà, mais seulement côté programme récurrent —
`training_assignments.dueAt`/`cycleKey` et `MAX_ATTEMPTS_PER_COURSE`, voir `api/src/awareness-programs/training-selection.ts` et
`CourseLearningService.assignForProgram()` — jamais pour une assignation créée directement depuis la bibliothèque ou la fiche d'un cours),
rapport par groupe, filtres par période dans `/formations/reports`.

**Construit depuis ce document, non mis à jour jusqu'ici** — à ne plus lister comme manquant :
- **Seuil de réussite minimal et reprise obligatoire** (`training_assignment_status` gagne `RETAKE_REQUIRED` ; réglage organisation dans
  `/settings/training`, moteur dans `api/src/training/engine/settings.ts`, appliqué dans `CourseLearningService.complete()`).
- **Certificat de réussite**, PDF généré à la volée (`api/src/training/certificate-pdf.service.ts`), téléchargeable depuis `/cours/:token`
  à la fin d'un cours réussi et depuis « Mon espace » — jamais depuis l'interface admin (`/formations`), à garder en tête si une
  démonstration commerciale doit le montrer.
- **Relances automatiques récurrentes** (pas seulement l'invitation et le renvoi manuel d'alors) : cadence configurable dans
  `/settings/training`, exécutée par un cron horaire (`api/src/training/training-reminder-scheduler.service.ts`) ; un bouton « Envoyer un
  rappel unique maintenant » existe aussi pour une relance ponctuelle hors cadence.
- **Lien avec la gamification** : un cours terminé déclenche bien de l'XP (`+10 XP TRAINING_COMPLETED`, puis `+15 XP QUIZ_PASSED` à la
  première réussite du quiz, jamais republiée en cas de reprise) — voir `CourseLearningService.complete()`.
- **Lien avec le score Human Risk** : une complétion réussie déclenche un recalcul du score de risque quasi en temps réel
  (`riskQueue.requestRecalculation(organizationId, 'TRAINING_COMPLETED')`), lu par un provider de signal dédié
  (`api/src/risk/providers/training-signal.provider.ts`) — distinct du signal « LEARNING » (post-simulation, module Simulateur).
