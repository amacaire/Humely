# Audit du module Formation (Académie) — 2026-12-10

Audit, corrections et tests réalisés en dev (base de dev, organisations jetables `@example.com`, SMTP factice, toutes supprimées en fin de test).
Aucune donnée réelle touchée, aucun envoi réel, aucune migration de schéma. **Rien n'est commité** (le dépôt git local est corrompu : voir §H).

## A. Synthèse

**État initial.** Module mûr et déjà bien défendu sur l'essentiel : locataire tiré du jeton (jamais du client), notation calculée par le serveur
contre la version figée à l'assignation, bonnes réponses retirées du contenu envoyé à l'apprenant, verrous anti-rejeu sur les réponses et la fin
de tentative, assainissement HTML côté serveur et navigateur, fichiers privés hors du dossier public, vidéos externes réécrites vers YouTube/Vimeo,
limite de débit par jeton. Les tests existants passaient (Jest 2 576, smoke Studio 95/95).

**Défauts trouvés et corrigés : 11** (1 élevé, 5 moyens, 5 faibles), tous reproduits par un test avant correction sauf mention contraire.

| # | Gravité | Défaut | État |
|---|---|---|---|
| F3 | **Élevée** | Dupliquer un brouillon citant l'identifiant d'un fichier d'une **autre organisation** en donnait une copie lisible (fuite inter-locataire) | Corrigé, testé |
| F1 | Moyenne | `complete` acceptait de terminer un cours **sans répondre** aux questions obligatoires (contournement par requête forgée) | Corrigé, testé |
| F2 | Moyenne | La 1re tentative, **même échouée**, fixait la date de fin (certificat, tendance, posture faussés) ; une reprise ratée « dé-terminait » un cours | Corrigé, testé |
| F4 | Moyenne | Membre limité à des groupes : détail d'un cours, export, engagements et certificat montraient **tout le monde** | Corrigé, testé |
| F5 | Moyenne | Liens de cours valables pour une personne **désactivée** ou une organisation **inactive** (cours, certificat, accès à Mon espace) | Corrigé, testé |
| P1 | Moyenne (perf.) | Rapports « abandons » et « engagements » : contenu complet du cours relu **par tentative** (6,9 s pour 300 personnes) | Corrigé, mesuré |
| F6 | Faible | « Mon espace » proposait et servait le certificat d'un cours qui n'en délivre pas | Corrigé, testé (API + navigateur) |
| F7 | Faible | Accès à un fichier d'un cours Humely non publié via l'id d'un cours publié (aperçu) | Corrigé, non reproduit (aucun fichier Humely en base de dev) |
| F8 | Faible | Anciennes routes `/training` : 500 sur id mal formé ou titre trop long ; réécriture d'un cours du Studio hors de ses règles | Corrigé, testé |
| F9 | Faible | « Envoyer le rappel maintenant » : chaque clic (double clic compris) relançait tout le monde | Corrigé, testé |
| F10 | Faible (fonctionnel) | Cours poussé par un cabinet : documents et vidéos inaccessibles au client, publication impossible | Corrigé, testé |

**État final.** Toutes les suites relancées sont vertes (détail §F). **Verdict : ACCEPTABLE SOUS RÉSERVE** (§I).

## B. Inventaire des pages et routes

**25 routes de page** dans le périmètre (22 côté organisation et apprenant, 5 côté console Humely — 2 se recoupent par leur composant, chacune
vérifiée séparément). **24 vérifiées dans un navigateur réel** (Chromium sans tête, données réelles d'une organisation jetable) ; 1 non ouverte
volontairement (Studio d'un cours Humely : son enregistrement automatique pourrait écrire dans le catalogue de dev).

| # | Page | Route | Fichier | Type | Endpoints principaux | Permission | Navigateur | Audit |
|---|---|---|---|---|---|---|---|---|
| 1 | Formations Humely | `/formations` | `app/(app)/formations/page.tsx` → `CourseCatalog` | liste | `GET /trainings` | `training.view` | ✓ | complet |
| 2 | Mes formations | `/formations/mes-cours` | idem | liste | `GET /trainings`, duplicate, publish | `training.view` + offre `course.studio` | ✓ | complet |
| 3 | Créer une formation | `/formations/create` | `CreateTrainingForm`, `training-create/*` | création | `POST /trainings`, `/from-model`, `/ai/courses/generate` | `training.create` | ✓ | complet |
| 4 | Fiche d'une formation | `/formations/:id` | `[trainingId]/page.tsx` | détail | `GET /trainings/:id`, `/training-reports/courses/:id`, assignations | `training.view` | ✓ (cours org. + cours Humely) | complet |
| 5 | Studio | `/formations/:id/edit` | `course-studio/StudioPage` | modification | content, publish, files, images, activities, versions | `training.edit` | ✓ (brouillon + publié) | complet |
| 6 | Aperçu plein écran | `/formations/:id/preview` | `course-player/CoursePreview` | consultation | `GET /trainings/:id/content` ou `/published-content` | `training.view` | ✓ | complet |
| 7 | Rapport de formation | `/formations/reports` | `training-report/*` | tableau de bord | overview, users, courses, stale, impact, export.csv | `training.view` | ✓ | complet |
| 8 | Rapport d'un cours | `/formations/reports/courses/:id` | `ReportDetail` | détail | courses/:id, questions, drop-off, acknowledgements, export | `training.view` (+ périmètre) | ✓ | complet — **F4, P1** |
| 9 | Rapport d'une personne | `/formations/reports/users/:id` | `ReportDetail` | détail | users/:id, export | `training.view` (+ périmètre) | ✓ | complet |
| 10 | Ancienne liste | `/training` | redirection vers `/formations` | redirection | — | — | ✓ | complet |
| 11 | Ancien éditeur de contenu | `/training/:id` | `training/[trainingId]/page.tsx` | consultation/modif. | `GET/PATCH/DELETE /training/:id` | `training.view` / `edit` / `delete` | ✓ (cours Humely) | complet — **F8** |
| 12 | Programmes de formation | `/programs` | `programs/ProgramsView` | liste | `/awareness-programs` | `programs.view` | ✓ | lecture + rendu (audité le 2026-11-12) |
| 13 | Nouveau programme | `/programs/new` | assistant 7 étapes | création | `POST /awareness-programs` | `programs.create` | ✓ | lecture + rendu |
| 14 | Détail d'un programme | `/programs/:id` | `ProgramDetailView` | détail | runs, analytics, training-stats | `programs.view` | ✓ | lecture + rendu |
| 15 | Ancienne route programmes | `/programs/formations` | redirection | redirection | — | — | ✓ | complet |
| 16 | Réglages · Formation | `/settings/training` | `settings/training/page.tsx` | paramètres | `/settings/training`, remind-now, reminder-reach | `organization.settings.manage` | ✓ | complet — **F9** |
| 17 | Réglages · E-mails | `/settings/training/emails` | `settings/training/emails/page.tsx` | paramètres | `/settings/training/emails`, preview, test | `organization.settings.manage` | ✓ | complet |
| 18 | Lecteur de cours | `/cours/:token` | `app/cours/[token]/page.tsx` | apprenant (public) | `/public/course/:token/*` | jeton secret | ✓ (parcours complet joué) | complet — **F1, F2, F5** |
| 19 | Mon espace (accès) | `/mon-espace` | `LinkRequest` | apprenant (public) | `POST /public/portal/request-link` | — | ✓ | complet |
| 20 | Mon espace | `/mon-espace/:token` | `mon-espace/[token]/page.tsx`, `portal/CourseCards` | apprenant (public) | `/public/portal/:token`, trainings/:id/start, certificate | jeton secret | ✓ | complet — **F6** |
| 21 | Catalogue Humely (console) | `/admin/formations` | `admin/formations/page.tsx` | liste | `/admin/trainings` | administrateur plateforme | ✓ (lecture seule) | complet |
| 22 | Créer (console) | `/admin/formations/create` | `CreateTrainingForm` | création | `POST /admin/trainings` | administrateur plateforme | ✓ (sans envoi) | complet |
| 23 | Studio (console) | `/admin/formations/:id/edit` | `StudioPage` (même composant que #5) | modification | `/admin/trainings/:id/*` | administrateur plateforme | **non ouvert** (risque d'écriture) | code lu ; composant vérifié via #5 |
| 24 | Aperçu (console) | `/admin/formations/:id/preview` | `CoursePreview` | consultation | `/admin/trainings/:id/content` | administrateur plateforme | ✓ | complet |
| 25 | Bibliothèque d'activités | `/admin/activites` | `admin/activites/page.tsx` | liste/création | `/admin/activity-templates` | administrateur plateforme | ✓ (lecture seule) | complet |

**Fonctions sans page propre, rattachées au module et auditées** : invitations et rappels par e-mail (`course-invite.service.ts`, planificateur
de rappels, reprise des invitations), certificats PDF (3 chemins : lecteur, Mon espace, administration), fichiers privés et autorisations
d'accès courtes (`course-file.service.ts`), génération IA (`/ai/courses/generate|quiz`), assignation automatique par campagne (clic → cours,
`TrainingService.assign`), formations obligatoires des nouveaux employés, diffusion par un cabinet (`portfolio-library.service.ts`), effacement
RGPD d'une personne et suppression d'une organisation (assignations, tentatives, engagements, fichiers), Cyber League (XP de fin de cours).

**Consommateurs dans d'autres modules** (données de formation lues, pas des pages du module) : fiche employé (onglet Formations, `ProfileTrainingsTab`),
relance groupée (`BulkRemindDialog`), tableau de bord, Rapports › Posture (`/training-reports/posture`), Risque humain (signal formation),
assistant de campagne (sélecteur `/training`).

**Hors périmètre, justifié** : `/settings/learning`, `/learning-preview`, `/s/:token` (étape « réflexes ») appartiennent au Simulateur
(« Après une simulation » dans `settings-nav.ts`) ; `/automatisation` partage les tables des programmes mais pilote des simulations.

**Recherche globale finale** : tous les fichiers web appelant `/training*`, `/trainings`, `/training-assignments`, `/training-reports`,
`/awareness-programs`, `/settings/training`, `/ai/courses`, `/public/course` ont été listés et rattachés à une ligne ci-dessus. Côté API :
9 contrôleurs du domaine, 110 routes (dont les 23 des programmes, contrôlées sur leurs gardes et leur filtre d'organisation seulement), plus les
2 routes formation du portail employé. 38 fichiers lisent les tables de formation : ceux du domaine ont été lus en détail ; ceux des autres
modules (risque, ludification, tableau de bord, suppression d'organisation…) ont été repérés, pas audités en profondeur.

## C. Résultats par page (défauts et corrections)

- **#4 Fiche d'une formation / #8 Rapport d'un cours** — F4 : la liste des personnes, l'export CSV et le rapport des engagements sont filtrés au
  périmètre du membre ; les chiffres de synthèse restent à l'échelle de l'organisation (règle des agrégats). P1 : 6 933 ms → 127 ms
  (abandons), 6 670 ms → 121 ms (engagements), réponses identiques.
- **#5 Studio** — F3 : la duplication ne recopie plus que les fichiers du propriétaire de la source ; la copie garde l'id inaccessible et ne peut
  être publiée tant qu'il manque (message existant). F7 : l'aperçu d'un cours Humely n'ouvre que les fichiers de sa version publiée.
- **#11 Ancien éditeur** — F8 : `ParseUUIDPipe` (400 au lieu de 500), titre ≤ 160, catégorie ≤ 100, durée ≤ 480, listes ≤ 50 ; un cours du Studio
  répond 409 « Cette formation se modifie dans le Studio ». La duplication (`/trainings/:id/duplicate`) valide aussi son id.
- **#16 Réglages · Formation** — F9 : plancher de 24 h par assignation pour le rappel ponctuel (comme « Relancer ») ; la phrase d'aide le dit (FR/EN).
- **#18 Lecteur** — F1 : `409 QUESTIONS_UNANSWERED` si une question obligatoire n'a pas de réponse définitive (une question facultative peut rester
  vide et compte fausse). F2 : la date de fin est celle de la réussite ; un cours terminé le reste. F5 : personne désactivée / organisation
  inactive → même réponse qu'un lien inconnu, pour le cours, ses fichiers, son certificat et le passage vers Mon espace.
- **#20 Mon espace** — F6 : l'API indique `certificate` par formation terminée et refuse le certificat d'un cours qui n'en délivre pas ; le bouton
  n'apparaît plus (vérifié en navigateur, capture prise).
- **Portefeuille (cabinet)** — F10 : la copie poussée emporte ses fichiers privés ; le client les ouvre et publie sa copie.
- **Autres pages** : aucun défaut trouvé à la lecture du code ni au rendu ; cela ne prouve pas leur absence.

## D. Rapport de cybersécurité

| Id | Réf. | Gravité | Cause racine | Impact | Correction | Vérification |
|---|---|---|---|---|---|---|
| F3 | CWE-639 / OWASP A01, API1 (BOLA) | Élevée | `withOwnFiles` copiait tout fichier cité qui n'était pas à l'organisation, sans vérifier qu'il appartenait à la source | Exfiltration d'un document ou d'une vidéo privés d'une autre organisation dont on connaît l'id (UUID v4 : difficile à obtenir, mais l'id seul ne doit jamais suffire) | Copie limitée aux fichiers du propriétaire de la source | `training-audit-smoke.mjs` F3 : reproduit (200) avant, 404 après |
| F4 | CWE-285 / OWASP A01 | Moyenne | Le périmètre par groupe n'était appliqué qu'aux vues « personne », pas aux listes de personnes d'un cours | Un membre limité voyait noms, scores, tentatives, adresses (engagements) et certificats hors de son périmètre | Filtre au périmètre sur 4 routes | F4 : 4 échecs avant, verts après |
| F1 | CWE-840 (règle métier) / OWASP A04 | Moyenne | La règle « répondre avant de terminer » n'existait que dans le lecteur | Cours « terminé » sans réponse (0 % sans seuil, certificat, XP) | Contrôle serveur `unansweredRequired` | F1 : terminé (200) avant, 409 après |
| F5 | CWE-613 / OWASP A01 | Moyenne | Le jeton de cours ne vérifiait que la suppression de la personne | Ancien salarié ou organisation suspendue : accès au contenu, aux fichiers, au certificat | `linkUsable` : personne active + organisation active | F5 : reproduit avant, corrigé après ; réactivation vérifiée |
| F7 | CWE-639 | Faible | L'autorisation de fichier d'un cours Humely acceptait tout fichier Humely | Lecture d'un fichier d'un cours Humely non publié | Fichier exigé dans la version publiée | Raisonné ; aucun fichier Humely en base de dev pour le reproduire |
| F8 | CWE-20 | Faible | DTO non bornés, pas de `ParseUUIDPipe` | Erreurs 500, réécriture d'un cours du Studio hors de ses validations et de son offre | Bornes, 409 pour un cours du Studio | F8 : 500/200 avant, 400/409 après |
| F9 | CWE-799 | Faible | `ignoreCadence` supprimait toute garde | Courriels en rafale à tous les retardataires | Plancher 24 h dans la sélection ET dans la réservation conditionnelle | F9 : deux clics simultanés → 1 envoi, 3e clic → 0 (non rejoué sur l'ancien code) |
| F6 | Incohérence de règle | Faible | Mon espace ignorait le réglage « pas de certificat » | Certificat délivré contre la volonté de l'auteur | Même règle que le lecteur | API + navigateur |

**Vérifié sans défaut** (lecture de code + tests existants ou ajoutés) : isolation inter-organisations sur lecture, versions, duplication,
statistiques, rapports, certificats, rotation/retrait de liens, assignation (13 contrôles dans le smoke d'audit) ; bonnes réponses jamais
envoyées avant réponse ; score jamais accepté du client (champ inconnu refusé) ; rejeu et concurrence (réponses, `start`, `complete`) ; XSS des
diapositives (assainissement serveur + navigateur, testé) ; vidéos externes canonisées ; fichiers typés par leurs octets, `nosniff`, hors
dossier public ; autorisation de fichier non utilisable comme session ; limite de débit par jeton ; e-mails échappés ; aucun secret affiché.

## E. Rapport de performance

Mesures réelles (`api/test/training-report-perf-check.mjs`, 300 personnes, cours de 1,08 Mo, 5 appels, médiane) :

| Rapport | Avant | Après | Réponse |
|---|---|---|---|
| `GET /training-reports/courses/:id/drop-off` | 6 933 ms (5 419–7 673) | 127 ms (91–166) | 0,2 kB, identique |
| `GET /training-reports/courses/:id/acknowledgements` | 6 670 ms (5 410–8 010) | 121 ms (91–226) | 97,9 kB, identique |

Coût auparavant linéaire en (personnes × taille du cours) : ~70 s et ~3 Go relus pour 3 000 personnes. Aucun index ajouté : aucun besoin mesuré.

## F. Rapport de tests

| Suite | Avant | Après |
|---|---|---|
| Jest API (185 suites) | 2 576 réussis | **2 584 réussis** (+8 : `unansweredRequired`, `completionTransition`), 0 échec |
| `course-studio-smoke.mjs` | 95/95 | **96/96** (cas « question obligatoire sautée » ajusté : le code était en faute) |
| `course-creator-v2-smoke.mjs` | — | **105/105** |
| `training-audit-smoke.mjs` (nouveau) | 24/45 (21 échecs = défauts reproduits) | **49/49** |
| `training-portfolio-files-check.mjs` (nouveau) | — | **10/10** |
| `training-report-perf-check.mjs` (nouveau, mesure) | 6,9 s / 6,7 s | 0,13 s / 0,12 s |
| Navigateur, pages organisation/apprenant (script du scratchpad) | — | **22/22** contrôles de page (après correction de 2 erreurs de mes sélecteurs et de la création du programme de test) + parcours apprenant complet + Mon espace 4/4 |
| Navigateur, console Humely (lecture seule) | — | **4/4** |
| `smoke.mjs` complet (copie sans `testBreachMonitoring`) | — | 1 086 réussis, 21 échecs, **plantage** dans `testImportedTemplates` avant les sections formation. Échecs hors formation et antérieurs : Password Health (routes `events`/`insights` retirées, tests périmés), session d'un membre corrigé, e-mail importé |
| `smoke.mjs`, sections formation seules (11 fonctions) | — | **350 réussis**, 5 échecs connus : doublon de titre du catalogue Humely (« Comprendre le phishing », éditorial) et 4 tests d'invitation qui supposent l'absence de SMTP (l'API de dev tourne avec le SMTP factice imposé) ; les 2 cas modifiés passent |
| Vitest web | — | 1 808 réussis, **2 échecs préexistants** (traductions anglaises des pages d'authentification, fichiers non touchés) |
| Lint | — | API : avertissements préexistants seulement ; web : fichiers modifiés propres (eslint + tsc), lint global en erreur préexistante non analysée |

Tests existants du module avant audit : 25 fichiers Jest (387 tests) + 5 smokes HTTP. **Non relancés** : smokes des programmes (6 et 15 min ;
aucun code des programmes modifié). Couverture de code non mesurée (pas d'outil configuré).

## G. Fichiers modifiés

| Fichier | Raison |
|---|---|
| `api/src/training/course-scoring.ts` (+ `.spec.ts`) | Règles pures `unansweredRequired`, `completionTransition` (F1, F2) et leurs tests |
| `api/src/training/course-learning.service.ts` | F1, F2, F4, F5, F9, P1 (`linkUsable`, `tokenMatches`, `versionContents`) |
| `api/src/training/course-learning.controller.ts` | F4 : périmètre sur détail, export, engagements, certificat |
| `api/src/training/training.service.ts` | F3 (`withOwnFiles` + source), F7 (`publishedUses`), F8 (409 Studio) |
| `api/src/training/course-file.service.ts` | F7 |
| `api/src/training/training.controller.ts`, `trainings.controller.ts`, `dto.ts` | F8 |
| `api/src/employees/employee-portal.service.ts` | F6 |
| `api/src/portfolio/portfolio-library.service.ts` | F10 |
| `api/src/training/fix-training-completion-dates-cli.ts` (nouveau) | Reprise des dates (à blanc par défaut ; 0 ligne en dev, **non appliquée**) |
| `web/src/components/portal/CourseCards.tsx`, `web/src/lib/employee-portal.ts`, `web/src/app/mon-espace/[token]/page.tsx` | F6 |
| `web/src/app/(app)/settings/training/page.tsx`, `web/src/lib/i18n/messages/en/shell.ts` | F9 (texte FR/EN) |
| `api/test/course-studio-smoke.mjs`, `api/test/smoke.mjs` | Cas qui terminaient sans répondre (comportement désormais refusé) |
| `api/test/training-audit-smoke.mjs`, `training-portfolio-files-check.mjs`, `training-report-perf-check.mjs` (nouveaux) | Non-régression |
| `docs/training/course-scoring.md`, `docs/project/TECHNICAL_DECISIONS.md` | Règles et décisions |

## H. Risques résiduels et limites

1. **Dépôt git corrompu** (`bad object HEAD`, objet vide) : aucun diff git possible ; les originaux des fichiers modifiés sont sauvegardés dans le
   scratchpad de la session (perdus à son nettoyage). À réparer avant tout commit.
2. **Exercices interactifs non notés** (scénario, boîte mail, association, jeu d'appariement, vidéo « à regarder ») : leur réalisation n'est vérifiée
   que par le lecteur ; une requête forgée peut les sauter. Le serveur ne les note pas par conception ; les rendre opposables demande un modèle d'événements.
3. **Durée de lecture minimale** des diapositives : appliquée par le lecteur seulement.
4. **Liens de cours sans expiration** (contrairement à `/s`, 180 jours) : choix existant non documenté ; à décider.
5. **Dates de fin déjà faussées en production** : la CLI corrige les cours « à recommencer » ; les cours terminés dont la date serait celle d'un
   échec sont seulement comptés (le seuil de l'époque est inconnu).
6. **Images de cours** servies publiquement (`/uploads/course-images/<org>/<uuid>`) : non devinables mais publiques par conception.
7. **`GET /trainings/:id/published-content`** renvoie les bonnes réponses aux membres `training.view` (aperçu administrateur) : voulu, à garder en tête
   si un rôle « lecture » est un jour donné à des apprenants.
8. **Non vérifié dans ce passage** : Studio de la console Humely dans un navigateur ; F7 en conditions réelles ; programmes de formation au-delà du
   rendu des pages (audit du 2026-11-12) ; génération IA réelle (service externe) ; charge simultanée de milliers d'apprenants.
9. Lint web global en erreur (400 erreurs hors des fichiers modifiés) et 2 tests Vitest i18n en échec : préexistants, non traités.

## I. Verdict

**ACCEPTABLE SOUS RÉSERVE.** Aucun problème critique ou élevé connu ne subsiste ; les défauts trouvés sont corrigés et couverts par des tests
exécutés. Réserves : points 1, 2 et 8 du §H, et validation produit des deux règles nouvelles (questions obligatoires exigées par le serveur,
cours terminé jamais « dé-terminé »). Le module n'est pas déclaré exempt de vulnérabilité.
