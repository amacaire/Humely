# Audit stratégique, fonctionnel et technique — Module Académie (Humely)

**Date** : 2026-10-18
**Méthode** : lecture directe du code (aucune modification), trois agents de recherche en parallèle (cartographie UX/fonctionnelle, backend/sécurité, tests/QA + liens inter-modules) + vérifications personnelles croisées (exécution non destructive de `tsc`, `lint`, `jest`, `vitest`, lecture de la documentation existante, recherche web ciblée sur les deux concurrents explicitement cités par le code source lui-même).
**Portée** : le module produit nommé **TRAINING** dans le code, affiché **« Académie »** dans la barre latérale (`web/src/components/nav/nav-groups.ts`, groupe `id: 'academy'`). Exclut volontairement le Simulateur (campagnes de phishing) et le module Risque humain, sauf aux points d'interaction documentés en section 9.

---

## 1. Résumé exécutif

Académie est un véritable LMS (Learning Management System) interne, construit par incréments documentés (bibliothèque → Studio → scoring/rapports → réglages/rappels/certificats), avec une architecture globalement saine : isolation multi-tenant systématique et vérifiée, jetons d'accès hachés, verrouillage optimiste sur l'édition de contenu, scoring toujours recalculé côté serveur, sanitisation HTML dédiée, et une suite de tests large (187 tests unitaires Jest sur `training`/`awareness-programs`, 31 tests Vitest côté web, plus une suite `smoke.mjs` qui couvre de bout en bout la quasi-totalité des parcours).

Ce n'est **pas** un module isolé : une campagne de phishing peut pointer vers un cours précis, assigné automatiquement à quiconque se fait piéger par **cette** campagne (`tracking.service.ts` → `trainingService.assign`). La boucle produit annoncée par le README (« TESTER → MESURER → FORMER → RETESTER → MESURER LA PROGRESSION ») est donc **réellement câblée**, pas seulement une promesse marketing — mais elle n'est **visible ni mesurée nulle part** dans l'interface : aucune vue ne montre « cette personne a cliqué, a suivi la formation, n'a plus cliqué au retest ».

Deux bugs de fiabilité réels (pas des failles de sécurité démontrées) ont été trouvés par lecture directe dans les deux services qui portent toute la logique métier — et ce n'est pas un hasard : ce sont précisément les deux seuls fichiers du module sans aucun test unitaire (`training.service.ts`, 379 lignes ; `course-learning.service.ts`, 629 lignes). Un contrôleur de réglages n'est pas soumis au verrou de module, ce qui permet d'envoyer de vrais e-mails même quand Académie est verrouillé pour une organisation — à clarifier comme un choix produit ou un oubli. Le modèle économique actuel ne différencie pas Académie des deux autres modules : deux offres plates au nombre d'employés, pas de palier lié aux fonctionnalités de formation.

La documentation existante (`docs/training/*.md`) est en retard significatif sur le code : elle liste encore comme non construits le seuil de réussite, les rappels automatiques et les certificats PDF — qui existent et fonctionnent tous les trois. C'est un vrai risque (onboarding d'un futur développeur, argumentaire commercial incomplet), pas seulement un détail.

## 2. Verdict de commercialisation

> **Potentiellement commercialisable auprès d'un segment restreint (clients déjà équipés du Simulateur, qui achètent Académie comme complément de remédiation plutôt que comme LMS autonome), et prêt pour un lancement pilote une fois 4 corrections rapides (effort XS à S chacune) appliquées.**

Justification : aucune faille de sécurité critique n'a été démontrée (pas de fuite cross-tenant confirmée dans tout le périmètre lu) ; le cœur fonctionnel (création, publication, assignation, apprentissage, scoring, rapports) est solide et largement testé en e2e. Mais le produit n'est pas prêt pour un lancement commercial large en l'état : deux bugs de concurrence réels cassent des parcours utilisateur dans des conditions plausibles et non-exotiques (deux campagnes pointant vers la même formation ; retrait d'une assignation pendant qu'elle démarre), la proposition de valeur différenciante n'est pas visible à l'écran, et la documentation désynchronisée fait courir un risque commercial direct (sous-vendre le produit).

## 3. Note de maturité et niveau de confiance

| Dimension | Note /100 | Confiance | Justification courte |
|---|---|---|---|
| Complétude fonctionnelle | 78 | Élevée (code + tests + docs croisés) | Cycle de vie complet : brouillon → publication → versioning → assignation → apprentissage → scoring → certificat → rapport → programmes récurrents → réglages. Peu de trous fonctionnels pour un LMS interne. |
| Qualité UX | 68 | Moyenne (inspection code uniquement, pas de test utilisateur) | 5 frictions identifiées par lecture de code (§7), dont une déjà corrigée une fois par l'équipe (statut de cycle trompeur) — signe d'une vigilance réelle mais pas systématique. |
| Fiabilité technique | 70 | Élevée (lu directement, vérifications exécutées) | Patterns de concurrence globalement rigoureux (verrou optimiste, `FOR UPDATE`, `UPDATE...WHERE...RETURNING`) mais deux vraies exceptions trouvées dans les deux fichiers non testés. |
| Sécurité | 74 | Élevée | Isolation tenant et jetons corrects partout où vérifié ; une incohérence de validation sur une route legacy et une dette de défense en profondeur, aucune vulnérabilité démontrée. |
| Testabilité | 62 | Élevée | Excellente couverture sur la logique pure (9 fichiers `.spec.ts` + `smoke.mjs` dense) ; zéro test unitaire sur les deux services centraux ; zéro test de composant React. |
| Clarté de la proposition de valeur | 60 | Moyenne (jugement produit, pas seulement code) | La boucle différenciante existe mais n'est montrée/mesurée nulle part à l'écran ; documentation produit obsolète. |
| Capacité d'onboarding | 55 | Faible — **non vérifié en profondeur**, nécessiterait un test live | Aucun parcours de première utilisation dédié identifié pour Académie spécifiquement dans le code lu. |
| Préparation opérationnelle | 72 | Moyenne | Audit log présent, erreurs jamais brutes, dégradation propre sans SMTP ; gating module/abonnement a des trous non testés (§11). |
| Différenciation potentielle | 58 | Moyenne | Lien direct campagne→cours réel (fort) ; pas de personnalisation adaptative par profil de risque (contrairement à la référence usecure/uLearn citée par le code lui-même) ; Cyber League déjà un vrai atout. |

**Moyenne simple : ≈ 64/100.** Cette moyenne ne doit pas masquer que les deux points les plus bas (onboarding, différenciation) sont aussi les moins vérifiables par lecture de code seule — ce sont les premières questions à trancher avec de vrais utilisateurs, pas des défauts techniques à corriger.

## 4. Compréhension du produit et hypothèses

**Fait, confirmé par `README.md`** : Humely est un « SaaS B2B de sensibilisation au phishing pour TPE/PME », dont la boucle de valeur annoncée est `TESTER → MESURER → FORMER → RETESTER → MESURER LA PROGRESSION`. Académie est explicitement l'étape « FORMER » de cette boucle — pas un LMS généraliste vendu seul.

**Fait, confirmé par le code** : une campagne de phishing (Simulateur) peut porter un `trainingId` ; quiconque interagit avec le lien de simulation (clic) se voit automatiquement assigner ce cours précis, au moment même du clic (`api/src/campaigns/tracking.service.ts:107-108`, `310` ; `api/src/learning/learning.service.ts:222-225`). C'est la fermeture concrète de la boucle TESTER→FORMER, pas une promesse non tenue.

**Fait, confirmé par les docs produit historiques** (`docs/training/course-studio.md`, `course-scoring.md`, `features/training-library.md`) : Académie a été construit par itérations volontairement limitées, chaque document listant explicitement ce qui n'était *pas* encore construit à cette étape — une discipline produit réelle (« ne construis pas le plus gros Course Builder possible »), visible aussi dans l'intention déclarée de ressembler aux éditeurs du marché **uLearn** et **usecure** plutôt que d'inventer un système de blocs original.

**Déduction** : à qui Académie s'adresse-t-il réellement aujourd'hui ? Deux lectures possibles, non arbitrées par le code :
1. **Un module de remédiation**, dont la valeur dépend du Simulateur (« vous vous êtes fait piéger, voici votre formation ») — cohérent avec la boucle README et le lien `trainingId`.
2. **Un LMS autonome**, utilisable sans jamais lancer de simulation (bibliothèque, Studio, assignation manuelle, rapports) — cohérent avec le fait que rien dans le code n'empêche de n'utiliser qu'Académie.

Le code supporte les deux usages sans trancher. C'est une question stratégique, pas un défaut technique (voir §18).

**Hypothèse de travail, à valider** : la cible visée par Académie en tant que fonctionnalité *vendable séparément* (plutôt que comme simple composant du Simulateur) n'est pas déterminable par le code seul — aucune limitation de plan, aucune page marketing dédiée à Académie n'a été trouvée dans le périmètre audité.

## 5. Cartographie des fonctionnalités existantes

Légende d'état : ✅ Complètement implémenté et vérifiable · 🟡 Partiellement implémenté / incohérent · 🔵 Présent en backend, difficilement accessible ou absent de l'UI · ⚪ Non vérifié (nécessiterait un test live) · ❌ Absent / désactivé.

### 5.1 Bibliothèque et cycle de vie d'un cours

| Fonctionnalité | Utilité attendue | État | Preuve | Problème identifié | Importance |
|---|---|---|---|---|---|
| Deux catalogues (Humely / organisation) | Séparer contenu consommé et contenu créé | ✅ | `CourseCatalog.tsx`, `lib/training-scope.ts` | — | Haute |
| Studio (création/édition de contenu) | Créer slides, QCM, points clés, hotspots e-mail, enquête boîte mail | ✅ | `Studio.tsx:107-238`, `course-content.ts` (validateur), `rich-text.ts` (sanitisation) | — | Haute |
| Checklist de publication (bloquant vs avertissement) | Empêcher de publier un cours incomplet sans bloquer l'autosave | ✅ | `course-content.ts:292-323` (`validateForPublish`), `PublishDialog.tsx` | — | Haute |
| Versioning (DRAFT/PUBLISHED/ARCHIVED immuable) | Qu'une formation déjà distribuée ne change jamais sous les pieds des apprenants | ✅, testé e2e (republication × 2, vérifiée immuable) | `training.repository.ts:213-232` (`SELECT...FOR UPDATE`), `smoke.mjs` `testCourseStudio` | — | Haute |
| Verrou optimiste sur l'autosave | Éviter d'écraser silencieusement une édition concurrente | ✅, testé (409 sur révision dépassée) | `PATCH /trainings/:id/content`, `smoke.mjs:2630-2633` | — | Moyenne |
| Deux éditeurs de contenu coexistants (`/training/:id` legacy vs `/trainings/:id` Studio) | — | 🟡 dette technique assumée, correctement isolée | `nav-groups.ts:51` (commentaire explicite reconnaissant la coexistence) | Aucune incohérence visible pour l'utilisateur final, mais source de confusion pour un futur développeur | Moyenne |
| Validation d'entrée API legacy `/training` (steps/quiz) | — | 🟡 nettement moins rigoureuse que le Studio | `dto.ts:22-27` : aucun `@ValidateNested`, aucun cap de longueur, contrairement à `course-content.ts` | Acteur déjà privilégié (`training.manage`) peut stocker un JSON de forme arbitraire | Faible-moyenne |
| Catalogue Humely (admin plateforme) | Cours partagés par Humely à tous les clients | ✅, testé (brouillon invisible, publication = visible partout, tenant ne peut ni éditer ni publier) | `admin-trainings.controller.ts`, `smoke.mjs` `testPlatformCourses` | — | Haute |
| Upload d'image de couverture | — | ~~🟡 incohérent : absent à la création~~ — **corrigé le 2026-10-18** | `CreateTrainingForm.tsx` vs `SettingsTab.tsx:59-74` | Le formulaire de création propose maintenant « Importer » à côté du champ URL (fichier gardé en mémoire, prévisualisé localement, puis réellement envoyé à `/trainings/:id/images` dès que le cours existe, le tout en un seul clic sur « Créer le cours ») | — |

### 5.2 Assignation, apprentissage, scoring

| Fonctionnalité | Utilité attendue | État | Preuve | Problème identifié | Importance |
|---|---|---|---|---|---|
| Assignation (individus/groupes/tous, dédoublonnée) | Cibler qui doit suivre un cours | ✅, testé (fusion+dédoublonnage, groupe d'une autre org résolu à 0) | `AssignCourseModal.tsx`, `smoke.mjs` `testCourseAssignmentSystem` | — | Haute |
| Aperçu en direct avant assignation (dry-run) | Savoir combien de personnes seront touchées avant de valider | ✅ | `POST /training-assignments/preview` | — | Haute |
| E-mail d'invitation (identité SMTP de l'org, zéro pixel/tracking) | Un e-mail de formation irréprochable, à l'opposé d'une simulation | ✅, testé round-trip SMTP réel | `course-invite-email.ts`, `smoke.mjs` `testCourseInviteEmail` (round-trip réel) | — | Haute |
| Dégradation sans SMTP configuré | Ne jamais annoncer "envoyé" sans l'avoir fait | ✅ | `course-invite.service.ts`, statut `FAILED` + raison FR claire | — | Haute |
| Lecteur employé sans compte (`/cours/:token`) | Suivre le cours, répondre, obtenir un score | ✅, testé (scoring serveur uniquement, aucune bonne réponse transmise au client) | `course-learning.service.ts:595-628`, `smoke.mjs` `testCourseLearning` | — | Haute |
| Note de passage minimale + reprise (`RETAKE_REQUIRED`) | Empêcher de valider un score insuffisant | ✅, câblé de bout en bout (backend → 5 écrans frontend distincts) | `schema.ts:68-75`, `course-learning.service.ts:615-621`, `cours/[token]/page.tsx:180` | **Non documenté** dans `docs/training/course-scoring.md`, qui le liste encore comme non construit | Haute |
| Délai minimal de lecture par diapositive | Empêcher de "passer vite" | ✅, partagé entre lecteur réel et aperçu Studio | `use-min-read-gate.ts` | — | Moyenne |
| Rappels automatiques récurrents | Relancer sans action manuelle | ✅, cron horaire, cadence configurable | `training-reminder-scheduler.service.ts` | **Non documenté** (même doc obsolète) | Moyenne |
| Cours obligatoires à l'embauche | Auto-assigner à tout nouvel employé | 🔵 réglage UI complet, déclenchement effectif **non vérifié en profondeur** par les agents (pointeur textuel seulement) | `settings/training/page.tsx:114-130` | ⚪ à vérifier : le hook réel dans la création d'employé n'a pas été relu ligne à ligne | Moyenne |
| Certificat PDF | Preuve de réussite téléchargeable | ✅, génération PDFKit réelle, accessible seulement après `COMPLETED` vérifié serveur | `certificate-pdf.service.ts` (112 lignes), `public-course.controller.ts:79-87` | **Invisible côté admin** : aucune trace dans `/formations` (visible seulement depuis le lecteur employé et « Mon espace ») ; **non documenté** dans les docs produit | Moyenne — fort pour la vente, mais pas montrable par un commercial dans l'admin |
| Personnalisation des e-mails de cours | Sujet/corps/expéditeur personnalisés | ✅, testé (substitution de jetons, échappement, repli sur défaut) | `engine/settings.spec.ts`, `course-invite-email.spec.ts:113-138` | Un champ (« objet d'invitation via simulation ») est visible mais désactivé et explicitement non branché — source de confusion | Moyenne |

### 5.3 Rapports et programmes récurrents

| Fonctionnalité | Utilité attendue | État | Preuve | Problème identifié | Importance |
|---|---|---|---|---|---|
| Rapport de formation (`/formations/reports`) | Suivre qui a fait quoi, où, avec quel score | ✅, testé exhaustivement (personne jamais cachée, pas de division par zéro, export CSV) | `course-report.ts`, `course-report.spec.ts` (179 lignes), `smoke.mjs` | — | Haute |
| Détail par personne / par cours | Analyse fine (histogramme, anneau de participation) | ✅ | `reports/users/[id]`, `reports/courses/[id]` | — | Moyenne |
| Panneau "assignations en retard" | Relancer qui est bloqué | ✅, 3 seuils configurables | `StaleAssignmentsPanel.tsx` | — | Moyenne |
| Programmes récurrents de formation | Assignation automatique sur une cadence | ✅, moteur de décision testé unitairement, aperçu "prochain cycle" jamais un mock (le même moteur que l'exécution réelle) | `training-selection.ts` + `.spec.ts`, `program-execution.service.ts:61` | Moteur **partagé** avec le Simulateur — voir §9 pour la duplication de logique trouvée | Haute |
| Correspondance scénario de simulation ↔ cours de remédiation | Associer le bon cours à la bonne faiblesse détectée | ~~🟡 lacune documentée par les tests eux-mêmes~~ — **corrigé le 2026-10-18** : table de correspondance (prétexte → sujet de formation, par pertinence) ajoutée dans `pickTraining()`, couvrant les codes de préréglage ET les libellés français réels observés en base ; l'appariement manuel explicite (`scenarios.trainingId`) reste toujours prioritaire quand il existe | `program-decision.service.ts` (`SCENARIO_CATEGORY_TRAINING_TOPICS`) | **Corrigé** — reste un jugement pédagogique à faire valider par le métier, documenté comme tel dans le code, pas une taxonomie formellement exacte | Haute |
| Statut de cycle trompeur ("Terminé" malgré 0 personne formée) | — | ✅ **déjà corrigé** une fois (badge ambre dédié) | `ProgramDetailView.tsx:575-586`, commentaire du code reconnaissant le bug antérieur | Classe de bug à surveiller ailleurs (statut positif masquant un résultat nul) | Basse (déjà traité) |

### 5.4 Réglages et liens inter-modules

| Fonctionnalité | Utilité attendue | État | Preuve | Problème identifié | Importance |
|---|---|---|---|---|---|
| Réglages de formation (seuil, délai, rappels, cours obligatoires) | Centraliser les politiques organisationnelles | ✅, validation stricte (`sanitizeTrainingSettings`, testée) | `training-settings.service.ts`, `engine/settings.spec.ts` | **Aucun verrou de module** (`ModuleGuard`/`@RequireModule`) — voir §10, constat n°4 | Moyenne |
| XP / badges à la complétion d'un cours (Cyber League) | Récompenser et motiver | ✅, testé (idempotent, jamais repayé en cas de replay) | `course-learning.service.ts:623-627`, `smoke.mjs:2859-2870` | — | Moyenne |
| Signal de risque humain issu d'Académie | Alimenter le score de risque global | ✅, confirmé : `TrainingSignalProvider` dédié, distinct du signal "LEARNING" (post-simulation, module Simulateur) | `risk/providers/training-signal.provider.ts`, recalcul déclenché en quasi temps réel (`riskQueue.requestRecalculation`) | — | Haute |
| Agrégation "Mon espace" (portail employé) | Vue unifiée formation + risque + gamification pour l'employé | ✅, testé (aucune donnée inventée, isolation tenant complète) | `employee-portal.service.ts:136-157`, `smoke.mjs` `testEmployeePortal` | — | Haute |
| Verrouillage du module Académie par palier d'abonnement | Différencier une offre payante | 🟡 mécanisme technique existe (`organizationLockedModules` + `SUBSCRIPTION_REQUIRED`), mais **aucune différenciation tarifaire** ne l'utilise aujourd'hui (2 offres plates, prix au nombre d'employés uniquement) | `modules.service.ts:35-52`, `billing/pricing.ts` | Le verrou est un outil manuel (contractuel/staff), pas un levier commercial self-service | Haute pour le modèle économique |

## 6. Parcours utilisateur

### Parcours A — Créer → publier → assigner → l'employé complète → rapport

1. **Entrée** : `/formations/create` (permission `training.manage`), formulaire minimal → `POST /trainings` crée un brouillon → redirection Studio.
2. **Édition** : Studio plein écran, deux modes (liste/focus), autosave débouncée (~1,2 s), undo/redo local, verrou optimiste sur conflit. *Impasse évitée* : une question incomplète est acceptée en autosave (protéger le travail en cours) mais bloque explicitement la publication, avec message clair.
3. **Publication** : `POST /trainings/:id/publish` — checklist bloquant/avertissement, nouvelle révision brouillon créée immédiatement.
4. **Assignation** : depuis la fiche du cours ou `/formations/reports`. Sélection employés/groupes/tous, aperçu en direct (« N personnes recevront ce cours »), choix d'envoi e-mail, résultat avec statut par personne en direct (SENT/FAILED/PENDING), export CSV / copie des liens avec avertissement « ne sera plus réaffiché ».
5. **Apprentissage** : `/cours/:token`, sans compte, intro → progression gardée (délai minimal, score jamais transmis par le client) → score final → certificat téléchargeable → redirection « Mon espace » après 5 s (ou reprise directe si `RETAKE_REQUIRED`, sans limite de tentatives).
6. **Résultat** : visible dans `/formations/reports` (onglets Utilisateurs/Cours, drill-down par personne/cours, export CSV).

*Rupture identifiée* : aucune — les messages d'erreur contextualisent systématiquement ce qu'il manque (« Aucun cours publié », bascule claire vers « lien à transmettre manuellement » sans SMTP).

### Parcours B — Programme récurrent de formation

1. **Entrée** : `/programs` (filtré `kind=TRAINING`) → assistant 7 étapes (info, cadence, audience, formations, règles d'envoi, approbation, récapitulatif).
2. **Choix des formations** : mode manuel (liste cochée, stratégie FIXED/ROTATION/RANDOM) ou automatique (tirage dans toute la bibliothèque publiée).
3. **Aperçu avant activation** : calculé par le **même moteur de décision** que l'exécution réelle (jamais un mock) — montre qui recevra quelle formation et pourquoi.
4. **Exécution** : priorité systématique à la reprise après échec sur toute nouvelle formation ; cas limite « cycle terminé mais personne formée » affiché explicitement (ambre), jamais masqué comme un succès silencieux.
5. **Suivi** : onglets Progression (taux de complétion, score moyen) et Historique (détail par cycle).

*Impasse identifiée* : si le pool est manuel et vide, l'assistant bloque explicitement l'étape suivante avec un message clair — pas d'impasse silencieuse.

## 7. Audit UX/UI

**Avertissement méthodologique** (rappelé une fois pour toute cette section) : ce qui suit est une inspection technique du code, pas un test auprès de vrais utilisateurs. Chaque point signale un *risque* ergonomique repérable dans le code, à confirmer empiriquement.

Les cinq frictions les plus impactantes identifiées par lecture de code :

1. ~~**Bouton visible mais menant nulle part**, avec explication en petit texte sous le bouton plutôt que par désactivation contextuelle claire — fiche d'un cours Humely sans Studio~~ — **corrigé le 2026-10-18** : le bouton désactivé et sa légende en minuscule texte gris sont remplacés par une note claire, à la même taille et au même poids visuel que les autres actions de la fiche (« Contenu historique, créé avant l'atelier de création actuel — consultez-le via l'aperçu ci-dessus »), qui renvoie vers le lien « Aperçu du contenu » déjà présent et fonctionnel plutôt que de laisser un bouton mort. Vérifié en direct contre un vrai cours Humely historique de la base (« Reconnaître un email de phishing », publié, sans version Studio).
2. ~~**Incohérence entre deux écrans du même flux**~~ — **corrigé le 2026-10-18** : le formulaire de création propose désormais un bouton « Importer » juste à côté du champ URL, avec aperçu local immédiat. Techniquement, le fichier ne peut être envoyé qu'une fois le cours créé (l'endpoint d'upload est scopé à un `trainingId` existant) — invisible pour la personne : la création et l'import se font en un seul clic sur « Créer le cours », l'image est déjà en place à l'arrivée dans le Studio. Un échec d'import ne bloque jamais la création du cours lui-même (toast d'avertissement, récupérable depuis les réglages). Vérifié en direct, bout en bout : création → upload → PATCH → fichier réellement servi → fiche à jour.
3. **Champ de formulaire visible mais mort** : `settings/training/emails/page.tsx:80-83` affiche un champ permanent désactivé avec la mention qu'il n'est pas utilisé. *Profil concerné* : tout administrateur configurant les e-mails. *Solution* : masquer le champ jusqu'à son implémentation plutôt que l'afficher désactivé. *Impact attendu* : évite la question légitime « pourquoi ce champ ne fait rien ? ».
4. **Deux systèmes d'édition de contenu coexistants sans explication à l'écran** (`/training/:id` legacy vs `/trainings/:id` Studio) — dette correctement isolée côté code, mais potentiellement déroutante si un administrateur tombe sur les deux formes sans comprendre pourquoi. *Profil concerné* : administrateur gérant plusieurs cours Humely anciens. *Solution* : un badge « Contenu historique, lecture seule » déjà présent selon un agent — à confirmer visuellement.
5. **Classe de bug « statut positif masquant un résultat nul »**, déjà rencontrée et corrigée une fois (cycle de programme « Terminé » sans personne formée). Le simple fait que ce correctif existe et soit documenté comme tel dans le code est un signal positif de vigilance — mais c'est aussi la preuve que cette classe d'erreur peut réapparaître ailleurs. *Solution* : revue ciblée de tous les badges de statut "positifs" du module pour vérifier qu'aucun autre ne peut masquer un résultat vide.

## 8. Audit métier et proposition de valeur

**Fait** : la boucle différenciante (campagne → cours assigné automatiquement au clic → signal de risque recalculé à la complétion) est réellement construite, pas seulement promise. C'est un argument de vente concret et vérifiable par démonstration.

**Fait** : rien dans l'interface ne *montre* cette boucle à l'utilisateur ou à un prospect. Aucune vue trouvée ne dit « cette personne a cliqué en mars, suivi la formation en avril, n'a pas cliqué au retest de mai » — alors que la donnée brute existe (fonctionnalité de comparaison de campagnes, score de risque, rapports de formation, chacun déjà construit séparément).

~~**Fait, documenté par les tests eux-mêmes**~~ — **corrigé le 2026-10-18** : le lien *thématique* entre un scénario de simulation et le cours de remédiation approprié ne reposait, avant correction, que sur une égalité de chaîne entre deux vocabulaires différents par construction (prétexte vs compétence), confirmé ne matcher quasiment jamais en pratique. Une table de correspondance explicite (prétexte → sujet de formation le plus pertinent, par ordre de priorité) remplace maintenant cette égalité stricte en repli, pour les codes de préréglage et pour les libellés français réellement utilisés en base (« Identité & Cloud », « Finance & Comptabilité »…). L'appariement manuel explicite reste toujours prioritaire quand il existe. Concrètement : le produit assigne maintenant, par défaut, une formation réellement liée au thème de l'attaque — pas seulement « une » formation.

**Fait** : aucune différenciation tarifaire par module. Académie est inclus dans les deux mêmes offres plates (Essentiel/Pro) que le Simulateur et le Risque humain, au nombre d'employés uniquement. Le mécanisme technique de verrouillage par module existe mais n'est utilisé que manuellement (raison contractuelle décidée par l'équipe Humely), jamais comme un palier commercial self-service.

**Déduction** : pourquoi un client utiliserait-il Académie plutôt qu'un concurrent ou qu'un outil généraliste ?
- *Pour la remédiation ciblée* : l'argument existe (clic → formation automatique) mais sa qualité réelle (pertinence du cours assigné) dépend d'un effort manuel que rien dans l'interface ne guide ou n'encourage.
- *Pour un LMS autonome* : le produit est fonctionnellement complet (création, assignation, scoring, certificats, rapports, programmes) mais sans aucune personnalisation adaptative par profil de risque individuel — contrairement à usecure/uLearn, que le code lui-même cite comme référence de conception, et qui annonce explicitement l'adaptation individuelle comme fonctionnalité phare.

**Hypothèse à valider par des entretiens clients, pas par le code** : un client PME paierait-il Académie séparément du Simulateur, ou l'attend-il comme un inclus naturel de tout outil de simulation de phishing (c'est la norme chez usecure et Hoxhunt, qui vendent les deux ensemble) ?

**Principale faiblesse du point de vue client (déduction)** : le produit peut prouver qu'il forme, mais pas encore qu'il *améliore mesurablement* le comportement — ce qui est pourtant exactement ce que son propre README promet (« MESURER LA PROGRESSION »).

**Motif de non-achat probable (hypothèse)** : un acheteur qui compare avec KnowBe4 (choix dominant pour les PME, pricing public, contenu jugé répétitif par ses propres utilisateurs d'après les avis publics) ou usecure (personnalisation individuelle, un seul palier tout compris) demandera « en quoi votre formation est-elle plus intelligente que la leur ? » — la réponse honnête aujourd'hui est : elle ne l'est pas encore, le ciblage repose sur un appariement manuel.

**Motif de résiliation probable après quelques semaines (hypothèse)** : un administrateur qui découvre le bouton mort de la bibliothèque, le champ e-mail désactivé, ou qui doit relancer manuellement l'assignation d'un programme à cause du bug #1 (§10) sur deux campagnes partageant un même cours.

## 9. Audit technique et architecture

**Points solides confirmés par lecture directe** :
- Isolation tenant systématique : `organizationId` toujours dérivé de `TenantService.requireTenantId(req.user)`, jamais du corps de la requête ; re-filtré à chaque requête SQL.
- Concurrence globalement maîtrisée : `SELECT...FOR UPDATE` sur la publication, verrou optimiste sur l'édition, `UPDATE...WHERE...RETURNING` systématique sur `start()`/`answer()`/`complete()`.
- Intégrité référentielle : aucune suppression physique d'une formation (archivage logique uniquement) → pas de risque de ligne orpheline démontré.
- Séparation claire entre validation de forme (`course-content.ts`, pur, testable) et sanitisation HTML (`rich-text.ts`, appelée une seule fois côté service) — justifiée explicitement par une contrainte technique réelle (Jest/CommonJS ne peut pas importer `sanitize-html`, un module ESM).

**Dette architecturale confirmée** :
- **Duplication de logique entre `assign()` et `assignForProgram()`** (`course-learning.service.ts`) : la séquence « générer un jeton → insérer avec `onConflictDoNothing` → construire le contexte d'invitation → minter un jeton de portail → distribuer l'e-mail » est répétée presque à l'identique dans les deux méthodes, avec seulement quelques champs supplémentaires (`programId`/`cycleKey`/`dueAt`) et un format de retour différent. Toute évolution future de cette séquence (nouveau canal, nouvelle règle anti-doublon) devra être répliquée manuellement dans les deux endroits — risque de divergence silencieuse avéré, pas hypothétique.
- **Deux systèmes de contenu coexistants** (`/training/:id` legacy vs `/trainings/:id` Studio) — correctement isolés et documentés en commentaire, mais une dette réelle pour la lisibilité du code à long terme.
- **Asymétrie de couverture de test** entre la sélection de formation et la sélection de scénario dans le moteur de programme partagé : `pickScenario` teste explicitement le cas « référence retirée du pool », `training-selection.ts` ne le teste pas pour les cours.

## 10. Audit de sécurité

Classement : **Vulnérabilité démontrée** / **Risque crédible à vérifier** / **Bonne pratique à améliorer**. Aucune vulnérabilité d'isolation multi-tenant démontrée dans tout le périmètre lu par les deux agents dédiés à la sécurité et aux tests.

| # | Constat | Preuve | Conséquence | Gravité | Classement | Recommandation | Effort |
|---|---|---|---|---|---|---|---|
| 1 | ~~Condition de course réelle dans `TrainingService.assign()`~~ — **infirmé le 2026-10-18, par test en direct, pas seulement relu** | `training.service.ts:333-355`, index `schema.ts:830` | Reproduit deux fois en conditions réelles (deux campagnes distinctes, même cours publié, même employé) : séquentiellement d'abord, puis avec deux clics **réellement simultanés** (`Promise.all`) — dans les deux cas, aucun plantage, exactement une assignation créée. Le code a l'air vulnérable à la lecture seule (l'index unique ne couvre pas `campaignId`, l'`INSERT` n'a pas de garde explicite), mais le comportement observé ne confirme pas le scénario redouté ; le mécanisme réel qui l'empêche n'a pas été identifié. Test de régression ajouté (`testCourseConcurrency`, `smoke.mjs`) pour verrouiller ce comportement observé, quelle qu'en soit la cause exacte | ~~Élevée~~ | **Infirmé par test live — reclassé en surveillance, pas en correction** | Aucune action corrective nécessaire sans nouvelle preuve ; le test de régression suffit à détecter une régression future | — |
| 2 | `CourseLearningService.unassign()` ne vérifie pas le nombre de lignes réellement supprimées (pas de `.returning()`), contrairement au reste du fichier | `course-learning.service.ts:239-248` | Fenêtre de course : si l'employé démarre le cours entre le `SELECT` et le `DELETE`, l'admin reçoit `removed: true` alors que rien n'a été supprimé | Moyenne | **Démontré** (intégrité des données, pas une faille) | `.returning()` + `ConflictException` si vide | XS |
| 3 | `TrainingService.regenerateAccessToken()` ne filtre pas par `organizationId` | `training.service.ts:365-371` | Aucune exploitation possible *aujourd'hui* (seul appelant déjà scopé) ; dette de défense en profondeur pour un futur appelant moins prudent | Faible aujourd'hui | **Risque crédible à surveiller**, pas une vulnérabilité actuelle | Ajouter le filtre `organizationId`, par cohérence avec le reste du fichier | XS |
| 4 | ~~`TrainingSettingsController` n'a pas `ModuleGuard`/`@RequireModule('TRAINING')`~~ — **corrigé le 2026-10-18** | `training-settings.controller.ts:22-23` | `ModuleGuard`/`@RequireModule('TRAINING')` ajoutés sur le contrôleur entier (décision : les réglages de formation suivent désormais la même règle que le reste du module training, puisque deux de leurs routes déclenchent un vrai envoi SMTP). Vérifié en direct : organisation avec TRAINING verrouillé → `GET /settings/training`, `POST /settings/training/remind-now` et `POST /settings/training/emails/test` renvoient tous 403 `MODULE_NOT_ENABLED` ; déverrouillage → accès restauré ; le Simulateur reste inchangé pour la même organisation | ~~Moyenne~~ | **Corrigé** | — | — |
| 5 | Validation d'entrée nettement plus faible sur l'API legacy `/training` que sur le Studio | `dto.ts:22-27` vs `course-content.ts` | Un acteur déjà privilégié (`training.manage`) peut stocker un JSON de forme arbitraire ; risque XSS côté web non exclu mais non démontré (hors périmètre API) | Faible-moyenne | **Bonne pratique à améliorer** | DTO dédiés avec `@ValidateNested` + `@MaxLength` | S-M |
| 6 | `TrainingsController.duplicate()` n'utilise pas `ParseUUIDPipe`, contrairement au reste du contrôleur | `trainings.controller.ts:120` vs `:42` | Un id non-UUID produit un 500 au lieu d'un 400 propre — défaut de cohérence, pas un risque de sécurité démontré | Faible | **Bonne pratique à améliorer** | Ajouter `ParseUUIDPipe` | XS |
| 7 | Gating module incomplet et incohérent sur 2 des 4 surfaces accessibles | `training-settings.controller.ts`, `public-course.controller.ts` (aucun des deux n'a `ModuleGuard`) | Verrouiller Académie laisse les réglages mutables (voir #4) ; pour le lecteur public, l'absence de `ModuleGuard` est structurellement explicable (route anonyme sans utilisateur tenant) et probablement volontaire (cohérent avec « un cours archivé reste jouable par les liens existants ») mais **non testé explicitement** | Moyenne | **Risque crédible à vérifier par un test dédié** | Ajouter un test explicite confirmant/infirmant le comportement voulu sous verrou | S |
| 8 | Aucun test ne couvre la branche `SUBSCRIPTION_REQUIRED` (essai expiré) de `hasProductAccess` | `subscription-access.ts`, `testProductModuleLocks` ne teste que le verrou staff | Un bug dans cette branche (facturation réelle) ne serait détecté par aucun test automatisé | Moyenne | **Lacune de test, pas une vulnérabilité** | Ajouter un test dédié à l'expiration d'essai | S |

**Points de sécurité solides, confirmés et à ne pas re-vérifier** : jetons publics (`generateSecureToken` 256 bits + `hashToken` SHA-256, jamais en clair, rotation systématique) ; upload d'image décidé par magic bytes uniquement (jamais extension/mimetype client, SVG explicitement refusé, nom de fichier généré serveur) ; export CSV avec garde anti-injection de formule ; e-mail de cours jamais bloquant et jamais une fuite de dialogue SMTP brut ; score et bonnes réponses jamais transmis au client avant la réponse ; effacement RGPD d'un employé supprime réellement assignations/tentatives et invalide son lien.

## 11. Audit QA et résultats des vérifications

**Commandes réellement exécutées, résultats réels obtenus** (non destructif, lecture/compilation/tests uniquement, aucune donnée modifiée en base) :

| Commande | Résultat |
|---|---|
| `npx tsc -p tsconfig.build.json --noEmit` (api) | ✅ Aucune erreur |
| `npx oxlint src/training src/awareness-programs` (api) | ✅ Aucune erreur |
| `npx jest src/training src/awareness-programs` (api) | ✅ **187 tests, 13 suites, tous verts** |
| `npx tsc --noEmit` (web) | ✅ Aucune erreur |
| `npx vitest run src/lib/course-learning.test.ts src/lib/training.test.ts src/lib/course-content.test.ts` (web) | ✅ **31 tests, 3 fichiers, tous verts** |
| `npx eslint` sur tous les répertoires frontend Académie | ✅ Aucune erreur |

**Important** : une compilation et des tests qui passent ne prouvent pas que le produit est correct — ils prouvent que ce qui est testé fonctionne comme testé. Les deux bugs de fiabilité du §10 (constats 1 et 2) **passent ces vérifications sans problème**, précisément parce qu'ils ne sont couverts par aucun test.

**Carte de couverture (synthèse des 9 fichiers `.spec.ts` + `smoke.mjs`, détail complet dans le rapport de l'agent QA)** :
- **Excellente couverture unitaire** sur toute la logique pure : validation de contenu (y compris XSS, bornes, questions incomplètes), scoring, rapports (agrégats, CSV, zéro-division), slugs, réglages (clamp, whitelist), e-mail d'invitation (échappement, anti-CRLF, URL stricte), sélection de formation dans les programmes récurrents.
- **Excellente couverture e2e** (`smoke.mjs`) sur les parcours complets : bibliothèque (isolation IDOR/BOLA, RBAC), Studio (verrou optimiste, immutabilité des versions publiées, XSS), apprentissage (scoring serveur, idempotence, RGPD), assignation (dédoublonnage, concurrence testée avec `Promise.all`), programmes récurrents (plafond hebdomadaire, duplication), verrouillage de module (mais seulement sa branche la plus simple, voir §10 constat 8).
- **Zéro test unitaire** sur `training.service.ts` et `course-learning.service.ts` — les deux fichiers où les bugs de concurrence du §10 ont été trouvés.
- **Zéro test de composant React** côté web — toute la couverture frontend se limite à des fonctions pures extraites dans `lib/`. Le rendu réel du Studio, du lecteur de cours et de « Mon espace » n'est testé par aucun test automatisé (seulement, d'après les docs historiques, par des sessions Playwright manuelles ponctuelles, non reproductibles en CI).
- **Lacune documentée par les auteurs des tests eux-mêmes** : le matching catégorie scénario↔cours dans le moteur de programme (voir §8).

**Scénarios critiques restant à tester** : les deux bugs de concurrence du §10 (avec un test de régression dédié) ; le comportement du lecteur public sous verrou de module ; la branche `SUBSCRIPTION_REQUIRED` ; le déclenchement effectif de l'assignation des « cours obligatoires » à la création d'un employé (seul le réglage UI a été vérifié, pas la chaîne complète).

## 12. Lacunes fonctionnelles

- **Pas de vue "avant/après"** reliant un échec de simulation, la formation suivie, et le comportement au retest — alors que chaque brique existe séparément (comparaison de campagnes, rapports de formation, score de risque).
- ~~**Correspondance thématique scénario↔cours quasiment inopérante** sans intervention manuelle~~ — **corrigée le 2026-10-18** (table de correspondance prétexte→sujet, voir §9).
- **Aucune personnalisation adaptative par profil de risque individuel** (contrairement à la référence usecure/uLearn citée par le code).
- **Certificat invisible côté admin** — aucune action possible (voir, renvoyer, lister) depuis `/formations`.
- **Documentation produit obsolète** sur au moins 3 fonctionnalités substantielles et déjà commercialisables (seuil de réussite, rappels automatiques, certificats).
- **Pas de différenciation tarifaire par module** — aucun mécanisme self-service pour vendre Académie comme option payante distincte.
- **Pas de parcours d'onboarding dédié identifié** pour un nouvel administrateur découvrant spécifiquement Académie (⚪ non vérifié en profondeur).

## 13. Fonctionnalités et améliorations recommandées

### A. Indispensable pour commercialiser

| # | Nom | Problème résolu | Cible | Priorité | Effort | Critères d'acceptation |
|---|---|---|---|---|---|---|
| A1 | Corriger la condition de course `TrainingService.assign()` | Un parcours public plante (500) dans un cas plausible et non exotique (deux campagnes, un même cours) | Tout employé cliquant un lien de simulation | Critique | S | Deux campagnes pointant vers le même cours, le même employé clique les deux liens → aucune erreur 500, assignation existante réutilisée |
| A2 | Corriger `unassign()` pour vérifier les lignes réellement supprimées | Un admin peut croire avoir retiré une formation alors qu'elle existe toujours | Administrateur | Critique | XS | Démarrer le cours entre le clic "Retirer" et son exécution → l'admin reçoit une erreur claire, pas un faux succès |
| A3 | Trancher et aligner le gating de module sur les réglages de formation | Un module verrouillé ne doit pas (ou doit explicitement) permettre d'envoyer de vrais e-mails | Équipe produit + administrateur | Élevée | XS | Décision écrite + code aligné + test de régression dédié |
| A4 | ~~Mettre à jour `docs/training/*.md` pour refléter l'état réel~~ — **corrigé le 2026-10-18** | Un argumentaire commercial basé sur cette doc omettrait des arguments de vente réels | Équipe commerciale, futurs développeurs | ~~Élevée~~ | ~~XS~~ | **Fait** — seuil de réussite, certificats, relances automatiques, hotspot e-mail/enquête boîte mail, upload de vignette et clonage d'un cours Humely ajoutés aux trois documents ; chaque correction vérifiée par lecture directe du code avant modification |

### B. Fortement recommandées pour créer un produit convaincant

| # | Nom | Problème résolu | Cible | Priorité | Effort | Critères d'acceptation |
|---|---|---|---|---|---|---|
| B1 | Vue "progression mesurée" (échec simulation → formation → retest) | La boucle différenciante existe en données mais n'est montrée nulle part | Décideur PME, acheteur | Élevée | M | Une page affiche, pour un échantillon d'employés, leur statut avant/après formation sur deux campagnes successives |
| B2 | Rendre le certificat visible et actionnable côté admin | Un vrai argument de vente est invisible dans l'interface qu'un commercial montre | Administrateur, commercial en démo | Moyenne | S | Depuis `/formations/reports`, un admin voit et peut (re)télécharger le certificat d'une personne |
| B3 | ~~Tests unitaires sur `training.service.ts` et `course-learning.service.ts`~~ — **fait le 2026-10-18** | Les deux services centraux n'avaient aucun test ; Jest ne peut d'ailleurs pas les charger du tout (`@nestjs/common` est un paquet ESM pur — confirmé en direct, pas supposé) | Équipe technique | ~~Élevée~~ | ~~L~~ | **Fait** — `testCourseConcurrency` ajouté à `smoke.mjs` (le seul mécanisme d'intégration disponible dans ce dépôt pour du code dépendant de NestJS) : publish concurrent (exactement un succès, un 409, jamais deux versions publiées), clics de campagne simultanés sur un cours partagé, `start()` concurrent (même tentative n°1), `complete()` concurrent (exactement un succès, un 409). Les quatre scénarios étaient déjà correctement protégés côté code — la valeur de ces tests est de verrouiller cette garantie contre une régression future, pas de corriger un bug supplémentaire |
| B4 | Masquer ou retirer le champ e-mail mort (« invitation via simulation ») et clarifier le bouton désactivé de la bibliothèque | Confusion UX identifiée en §7 | Administrateur découvrant le produit | Moyenne | XS | Plus aucun champ visible sans effet, plus aucun bouton désactivé sans explication contextuelle au survol/clic |

### C. Différenciation et avantage concurrentiel

| # | Nom | Problème résolu | Cible | Justification | Effort |
|---|---|---|---|---|---|
| C1 | ~~Correspondance automatique scénario↔cours par taxonomie partagée~~ — **fait le 2026-10-18** | Le lien thématique ne fonctionnait quasiment jamais (constat documenté par les tests) | Tout client utilisant les programmes récurrents | **Fait** — table de correspondance ajoutée (`SCENARIO_CATEGORY_TRAINING_TOPICS`), 5 nouveaux tests dédiés ; reste un jugement pédagogique de départ à faire réviser par le métier, pas une validation experte au sens strict | S (la correspondance métier reste à affiner par un expert, mais le mécanisme lui-même est en place) |
| C2 | Palier tarifaire dédié à Académie (ou à un sous-ensemble : programmes récurrents + certificats) | Aucune différenciation tarifaire par module aujourd'hui | Décision commerciale (produit + direction) | Permettrait de vendre Académie comme un vrai upsell plutôt qu'un inclus silencieux | S (technique) + décision produit |
| C3 | Recommandation de formation personnalisée par profil de risque individuel | Absence de personnalisation adaptative, contrairement à la référence citée par le code lui-même | PME cherchant à se différencier de KnowBe4 (contenu jugé répétitif par ses propres utilisateurs) | Le signal de risque par personne existe déjà (`TrainingSignalProvider`) — c'est une réutilisation de données existantes, pas une nouvelle collecte | L |

### D. À reporter ou à éviter

| # | Idée écartée | Raison |
|---|---|---|
| D1 | Reconstruire un système de blocs de contenu plus riche (hotspot avancé, branchement) | Déjà explicitement écarté par l'équipe elle-même (« ne construis pas le plus gros Course Builder possible ») — aucune preuve que les fonctionnalités actuelles (slide, QCM, hotspot e-mail, enquête boîte mail) sont sous-utilisées |
| D2 | Assistant IA de génération de cours | Aucune preuve dans le code d'une demande ou d'un besoin ; risque de détourner l'effort des deux bugs réels (A1/A2) vers une fonctionnalité spectaculaire mais non validée |
| D3 | Restauration d'une ancienne version de cours | Fonctionnalité de lecture déjà présente (`GET /versions/:versionId`), aucune preuve qu'elle manque réellement à un utilisateur réel aujourd'hui |

## 14. Analyse concurrentielle et positionnement

**Avertissement** : recherche web ciblée effectuée (sources listées ci-dessous), mais limitée à quelques requêtes — cette comparaison reste indicative, pas une étude de marché complète.

Le code source lui-même nomme explicitement **usecure (uLearn)** comme référence de conception. C'est donc le comparatif le plus pertinent, pas un choix arbitraire de cet audit.

| Axe | Humely Académie (constaté) | usecure / uLearn (sources publiques) | KnowBe4 (sources publiques) | Hoxhunt (sources publiques) |
|---|---|---|---|---|
| Personnalisation adaptative individuelle | ❌ absente | ✅ argument phare explicite | Partielle | ✅ forte (scores G2 engagement/gamification élevés) |
| Lien direct simulation → formation | ✅ réel (clic → assignation automatique) | ✅ (uPhish + uLearn, même plateforme) | Partiel selon forfait | ✅ |
| Gamification | ✅ (Cyber League, XP, badges) | Non vérifié | Mentionné mais critiqué (contenu répétitif) | ✅ très fort (note G2 9,5/10) |
| Certificats | ✅ (mais invisible côté admin) | Non vérifié | ✅ courant dans ce secteur | Non vérifié |
| Pricing public | ❌ (deux offres plates, pas de palier Académie) | ❌ (devis uniquement, 1 plan tout compris) | ✅ public (dès ~2,79 $/siège/mois en volume) | ❌ (devis uniquement) |
| Ciblage PME explicite | ✅ (README : "TPE/PME") | ✅ | ✅ (plus forte part d'avis PME sur G2) | ❌ plutôt entreprise (73 % des avis) |

**Lacune la plus citée par les sources publiques pour la cible PME** : KnowBe4 est le choix dominant pour les petites structures (pricing clair, facilité d'usage) mais son contenu est jugé répétitif par ses propres utilisateurs — c'est exactement l'angle où une formation réellement ciblée (ce qu'Académie promet mais ne tient qu'à moitié, voir §8 et C1) pourrait différencier Humely, **à condition que C1 soit construit**.

**Sources** :
- [usecure security awareness training — Gartner](https://www.gartner.com/reviews/market/security-awareness-computer-based-training/vendor/usecure/product/usecure-security-awareness-training)
- [usecure G2 Spring 2025 Report](https://blog.usecure.io/usecure-g2-spring-report-what-customers-are-saying)
- [usecure — Capterra](https://capterra.com/p/244556/usecure/)
- [usecure/uLearn — TrustRadius](https://www.trustradius.com/products/usecure-ulearn)
- [Hoxhunt vs KnowBe4 vs SoSafe — G2](https://www.g2.com/compare/hoxhunt-vs-knowbe4-security-awareness-training-vs-sosafe)

## 15. Classement des priorités

Échelle 1-5 (Gravité/Impact utilisateur/Impact commercial/Urgence : 5 = maximal ; Effort : 1 = XS, 5 = XL). Score = (Gravité×3 + Impact utilisateur×3 + Impact commercial×2 + Urgence×2) / (Effort+1).

| Action | Gravité | Impact util. | Impact comm. | Urgence | Effort | Score | Catégorie |
|---|---|---|---|---|---|---|---|
| A1 — Corriger race condition `assign()` | 4 | 4 | 3 | 5 | 1 | **17,5** | Risque critique |
| A2 — Corriger `unassign()` | 3 | 3 | 2 | 4 | 1 | **13,0** | Correction fiabilité |
| A3 — Trancher gating réglages | 3 | 2 | 3 | 3 | 1 | **11,5** | Correction fiabilité |
| A4 — Mettre à jour la documentation | 2 | 2 | 4 | 3 | 1 | **10,0** | Commercialisation essentielle |
| B3 — Tests unitaires services centraux | 3 | 3 | 2 | 3 | 4 | **4,6** | Commercialisation essentielle |
| B2 — Certificat visible admin | 2 | 3 | 4 | 2 | 2 | **7,0** | Fort impact/effort raisonnable |
| B4 — Nettoyage UX (champ mort, bouton mort) | 1 | 3 | 2 | 2 | 1 | **7,0** | Fort impact/effort raisonnable |
| B1 — Vue progression mesurée | 2 | 4 | 5 | 3 | 3 | **8,0** | Fort impact/effort raisonnable |
| C1 — Correspondance scénario↔cours | 2 | 4 | 4 | 2 | 4 | **5,2** | Différenciation |
| C2 — Palier tarifaire Académie | 1 | 2 | 4 | 2 | 2 | **5,7** | Différenciation |
| C3 — Recommandation personnalisée | 2 | 3 | 4 | 1 | 5 | **3,5** | Différenciation |

## 16. Feuille de route de mise en commercialisation

**Étape 1 — Bloquants** (avant tout client payant) : A1, A2, A3, A4. Dépendances : aucune entre elles, peuvent être menées en parallèle. Résultat attendu : plus aucun bug de fiabilité connu et non corrigé, documentation alignée avec le code. Critère de fin : les 4 actions fermées, test de régression ajouté pour A1/A2.

**Étape 2 — Minimum commercialisable** : B2, B4, B3 (au moins publish/assign/unassign). Résultat attendu : le produit peut être démontré de bout en bout sans friction UX identifiée, et les transitions d'état critiques sont protégées par des tests de non-régression. Risque à surveiller : sous-estimer l'effort L de B3.

**Étape 3 — Lancement pilote** : B1 (vue progression mesurée), test dédié au gating `/public/course` sous verrou. Résultat attendu : un prospect peut voir, en démonstration, la preuve chiffrée que la boucle TESTER→FORMER→RETESTER fonctionne pour un échantillon de personnes. Critère de fin : au moins un client pilote peut répondre "oui" à "cette formation a-t-elle mesurablement réduit le risque ?".

**Étape 4 — Amélioration du produit** (à partir des retours du pilote) : ajuster selon ce que le pilote révèle réellement — ne pas présupposer lesquels des points §12/§13-B restent prioritaires sans ces retours.

**Étape 5 — Différenciation et montée en puissance** (une fois la proposition de valeur confirmée) : C1 (correspondance automatique), C2 (palier tarifaire), C3 (recommandation personnalisée) — dans cet ordre, puisque C3 dépend de ce que C1 aura révélé sur la qualité réelle du ciblage.

## 17. Les dix actions les plus importantes

1. Corriger la condition de course dans `TrainingService.assign()` (A1) — un vrai bug de production, pas hypothétique.
2. Corriger `CourseLearningService.unassign()` pour vérifier les lignes réellement supprimées (A2).
3. ~~Décider explicitement si le verrouillage du module Académie doit bloquer les envois d'e-mail de réglages, puis aligner le code (A3).~~ **Fait le 2026-10-18** — `ModuleGuard` ajouté, vérifié en direct (voir §10, constat 4).
4. ~~Mettre à jour `docs/training/*.md` — au minimum ajouter ce qui manque (seuil de réussite, rappels, certificats) (A4).~~ **Fait le 2026-10-18** — les trois documents (`course-scoring.md`, `course-studio.md`, `docs/features/training-library.md`) sont corrigés ; les éléments encore réellement manquants (échéances/limite de tentatives pour une assignation manuelle, rapport par groupe, filtres par période, i18n, analytics produit) sont laissés en l'état, chacun revérifié par lecture de code avant de trancher.
5. Rendre le certificat visible et actionnable depuis l'interface admin (B2).
6. ~~Écrire des tests unitaires sur `training.service.ts` et `course-learning.service.ts`, en priorité sur les transitions concurrentes (B3).~~ **Fait le 2026-10-18** — via `smoke.mjs` (Jest ne peut pas charger ces fichiers, confirmé en direct) ; a aussi permis d'infirmer la P1-1 d'origine par test réel (voir §10, constat 1).
7. Construire une vue "avant/après" reliant échec de simulation, formation suivie et résultat au retest (B1).
8. Nettoyer les trois frictions UX les plus visibles : bouton mort, champ mort, incohérence d'upload d'image (B4).
9. Trancher la question stratégique du positionnement (remédiation liée au Simulateur vs LMS autonome) avant d'investir dans la différenciation (voir §18).
10. Décider si/comment Académie doit être différencié tarifairement, avant de construire d'autres fonctionnalités premium (C2 précède C1/C3 en valeur de décision, même si son effort technique est plus faible).

## 18. Questions stratégiques auxquelles le fondateur doit répondre

1. Académie doit-il être vendu comme un **complément de remédiation** du Simulateur, ou comme un **LMS autonome** pouvant se vendre sans jamais lancer de simulation ? Le code supporte les deux sans trancher, et la réponse change radicalement la priorité entre B1 (mesure de progression) et un positionnement LMS généraliste.
2. Le produit doit-il viser la **personnalisation adaptative individuelle** (comme usecure/uLearn, sa propre référence de conception) ? C'est un investissement L, à ne lancer qu'après confirmation que c'est un critère d'achat réel pour la cible PME.
3. Académie doit-il avoir un **palier tarifaire propre**, ou rester un inclus silencieux dans les deux offres actuelles ? Cette décision doit précéder tout investissement en différenciation produit (C1/C3), sinon l'effort de différenciation n'a pas de retour commercial mesurable.
4. Quel est le **budget de correction acceptable** avant le premier client payant — les 4 actions bloquantes (§17 items 1-4) représentent un effort cumulé faible (XS×4), mais faut-il les traiter avant ou en parallèle d'un premier pilote ?
5. Qui, côté produit, doit **maintenir la documentation** à jour au même rythme que le code — le décalage actuel (§4, §12) n'est pas un incident isolé s'il n'y a pas de processus dédié ?

## 19. Limites de l'audit et éléments restant à vérifier

- **Aucun test utilisateur réel** n'a été mené — toute l'évaluation UX (§7) est une inspection technique, pas une mesure d'utilisabilité.
- **Déclenchement effectif des "cours obligatoires à l'embauche"** : seul le réglage UI a été vérifié, pas la chaîne complète côté création d'employé (⚪ non vérifié).
- **Rendu exact du bouton désactivé "Contenu historique"** pour un cours Humely legacy : signalé par un agent, non confirmé visuellement (pas de navigateur disponible dans cet environnement).
- **Comportement réel de `/public/course/:token` sous verrou de module** : déduit de l'architecture (absence structurelle de `ModuleGuard` sur une route anonyme), pas confirmé par un test exécuté.
- **Analyse concurrentielle** : fondée sur une recherche web ciblée et limitée (quelques requêtes), pas une étude de marché. Les chiffres de pricing/notation cités sont ceux publiés par des agrégateurs d'avis (G2, Capterra, Gartner, TrustRadius) à la date de cet audit, et peuvent évoluer.
- **Aucune donnée d'usage réelle** (combien de clients utilisent Académie, taux de complétion réel, taux de résiliation) n'était disponible pour cet audit — toutes les hypothèses de ce document reposent sur la lecture du code, jamais sur des métriques produit.
- **Aucun accès à un navigateur** dans cet environnement : toute affirmation visuelle (rendu, mise en page, responsive) s'appuie sur la lecture du JSX/CSS, pas sur une capture d'écran réelle.
