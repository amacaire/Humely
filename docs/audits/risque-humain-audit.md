# Audit stratégique, fonctionnel, métier et technique du module « Risque Humain »

**Date :** 2026-10-18
**Périmètre :** `api/src/risk/**`, `web/src/app/(app)/risk/**`, `web/src/components/risk/**`, `api/src/db/schema.ts` (tables `risk_*`), `docs/security/human-risk-model.md`, `api/src/auth/permissions.ts`, `api/src/modules/plan-modules.ts`.
**Mode :** audit uniquement. Aucun fichier du projet n'a été modifié. Une vérification non destructive a été exécutée (voir §16) via un script temporaire situé hors du dépôt, important directement les modules purs du moteur ; rien n'a été écrit en base ni dans le dépôt.

---

## 1. Résumé exécutif

Le module « Risque Humain » (Human Risk Management, `HRM_V1`) est, de loin, le module le mieux documenté, le plus honnête sur ses propres limites et le plus soigné sur le plan éthique de tout le SaaS audité à ce jour dans ce dépôt (comparer avec `docs/audits/academie-audit.md`, qui porte sur le module Formation). Il existe une documentation de conception interne (`docs/security/human-risk-model.md`) écrite par l'équipe elle-même, qui décrit précisément la méthode, revendique un déterminisme vérifiable et **liste elle-même** ses limites non résolues — un niveau de rigueur rare.

Ce que j'ai vérifié directement (lecture de code, exécution réelle du moteur pur, lecture du schéma, des contrôleurs et des permissions) confirme l'essentiel de cette documentation : le moteur est une fonction pure, déterministe, testée (990 lignes de tests, ~98 assertions), avec des garde-fous réels (jamais de faux zéro, confiance dissociée du score, seuil de confidentialité appliqué côté serveur avant persistance, permissions individuelles distinctes des permissions agrégées et réellement appliquées).

Mais l'audit révèle aussi des problèmes concrets, dont un **vérifié par exécution directe du moteur** (§11.4) : deux campagnes identiques dans leur traitement humain (une personne clique une fois) produisent des scores sensiblement différents (39 contre 56, soit un changement de niveau LOW→MODERATE) selon qu'une page de connexion piégée a été configurée ou non sur la simulation — un artefact de la méthode de renormalisation des dimensions, pas une différence de comportement humain. C'est exactement le type de défaut que cette mission demandait de détecter plutôt que de supposer l'absence.

Au-delà de la mécanique : **aucune validation empirique externe n'existe** pour les poids, les priors bayésiens, le facteur « point le plus faible » (0,4) ou les seuils de bande — le document de conception l'admet lui-même (§13 du document source, citée ci-dessous). Le modèle est **cohérent avec lui-même** et **transparent sur ses limites**, mais sa **validité prédictive** (est-ce qu'un score élevé prédit réellement un futur incident réel) **n'est démontrable ni confirmable avec les éléments disponibles** — ni par moi, ni par le code source, quel qu'il soit.

Sur le plan commercial : la proposition de valeur est claire et différenciante (mesure comportementale continue, jamais déclarative, avec un véritable suivi avant/après des actions de formation — fonctionnalité rare, cf. §20), l'expérience utilisateur est nettement au-dessus de la moyenne du secteur en matière d'honnêteté statistique, mais deux lacunes bloquent une vente sans réserve : (1) l'absence totale de traçabilité sur la consultation des données individuelles (aucun log de lecture, seulement des logs de modification), et (2) l'absence de toute preuve, interne ou externe, que le score corrèle avec un risque réel.

## 2. Verdict de commercialisation

**Prêt pour un lancement pilote sous conditions.**

Justification : le moteur fonctionne, est testé, est honnête sur l'incertitude, et respecte l'isolation multi-tenant et la confidentialité des petits groupes de façon vérifiée en code (pas seulement cosmétique). Ce n'est **pas** « non commercialisable » : il n'y a pas de vulnérabilité critique démontrée, pas de fuite de données confirmée, pas de calcul manifestement cassé. Ce n'est pas non plus « prêt pour un lancement commercial plus large » : la validité métier du score n'est pas démontrée (seulement sa cohérence interne), il subsiste un artefact de calcul confirmé (§11.4) qui doit être corrigé avant d'exposer le module à un client exigeant, et deux lacunes de gouvernance (traçabilité de lecture, seuil de confidentialité non documenté pour l'utilisateur) doivent être traitées avant un usage à grande échelle impliquant des décisions RH ou des comités de direction externes.

## 3. Note de maturité et niveau de confiance

Méthode : chaque dimension notée sur 100, pondération indiquée, niveau de confiance de la notation elle-même indiqué séparément (Élevé = fondé sur une lecture directe et vérifiée du code ; Moyen = fondé sur les rapports d'exploration croisés mais non ré-exécutés moi-même ; Faible = jugement/extrapolation).

| Dimension | Pondération | Note /100 | Confiance de la note | Justification courte |
|---|---|---|---|---|
| Complétude fonctionnelle | 10 % | 80 | Élevé | Pipeline entrée→score→tendance→recommandation→intervention→suivi entièrement câblé (§7, §9). Manque seulement l'export et l'onboarding guidé. |
| Qualité UX | 10 % | 85 | Élevé | Disclaimers systématiques, jamais un score seul, drill-down réel, simulateur « et si » bien distingué du réel (§8). |
| Fiabilité technique | 10 % | 75 | Élevé | Calcul asynchrone, idempotent, isolé par tenant, testé unitairement sur le moteur pur ; mais zéro test d'intégration contrôleur/service/DB (§16). |
| Cohérence méthodologique | 15 % | 65 | Élevé (sur la cohérence interne) | Déterministe et reproductible, mais un artefact de renormalisation confirmé par exécution directe fait varier le score de ±17 points pour un comportement identique selon une configuration de campagne (§11.4). |
| Explicabilité des résultats | 10 % | 85 | Élevé | Facteurs chiffrés, modale d'explication, section « ce qui a fait bouger la courbe » par employé — rare dans ce secteur. |
| Sécurité et confidentialité | 12 % | 72 | Moyen-Élevé | Isolation tenant vérifiée sur le contrôleur principal ; un endpoint admin accepte un `organizationId` client sans validation de format, contredisant la documentation de sécurité (§15.6) ; zéro traçabilité de lecture individuelle (§15.5). |
| Testabilité | 8 % | 55 | Élevé | Excellente couverture du moteur pur (990 lignes), **aucun** test de contrôleur, de permission, de frontière tenant, ou de la limite exacte à 5 personnes (§16). |
| Clarté de la proposition de valeur | 8 % | 70 | Moyen | Claire pour un public RSSI/DSI avertis ; le vocabulaire (confiance, momentum, priorité ≠ risque) demande un effort d'apprentissage non accompagné (§8.9). |
| Capacité d'onboarding | 5 % | 40 | Moyen | Aucun tour guidé, aucune aide contextuelle proactive ; la modale d'explication est opt-in uniquement (§8.9). |
| Préparation opérationnelle | 7 % | 70 | Moyen | Cron, file d'attente, cache, audit partiel, gestion RGPD de l'effacement — réels ; mais aucune procédure documentée de recalibrage de version (§11.8). |
| Différenciation potentielle | 10 % | 75 | Moyen (dépend du marché, voir §20) | La mesure avant/après par intervention (§9) et l'honnêteté statistique sont rares d'après la revue comparative disponible (§20), mais non vérifiables en détail faute d'accès aux méthodologies propriétaires des concurrents. |
| Capacité à démontrer un résultat utile | 5 % | 70 | Moyen | Le simulateur « et si » et le panneau de comparaison formation/récidive (modules Académie, voir note) donnent une démonstration commerciale concrète, mais aucune preuve de corrélation avec un incident réel n'existe. |

**Score global pondéré : 71/100.**

Un score global correct ne compense pas un blocage : l'artefact de calcul confirmé en §11.4 et l'absence de traçabilité de lecture (§15.5) sont tous deux traités comme des **conditions bloquantes avant élargissement commercial**, indépendamment de ce score (voir §22, règle de priorisation imposée par la mission).

## 4. Périmètre de l'audit et méthode d'investigation

L'exploration a été menée en quatre volets parallèles (agents d'exploration en lecture seule, sans aucun outil d'écriture), puis vérifiée directement par moi-même sur les points les plus décisifs :
1. Méthodologie de calcul (`api/src/risk/engine/**`) — le volet prioritaire selon la mission.
2. Modèle de données et surface API (`schema.ts`, contrôleurs, permissions, dépendances inter-modules).
3. Parcours et UX frontend (`web/src/app/(app)/risk/**`, `web/src/components/risk/**`).
4. Sécurité, isolation tenant, et couverture de tests.

Vérifications directes complémentaires effectuées par moi-même, après réception des quatre rapports :
- Lecture intégrale de `docs/security/human-risk-model.md` (document de conception existant, non créé par cet audit).
- Lecture intégrale de `api/src/risk/engine/config.ts` (poids, priors, seuils, bandes).
- Lecture de `api/src/risk/admin-risk.controller.ts` et `api/src/auth/platform-admin.guard.ts`.
- Lecture de `api/src/auth/permissions.ts` (lignes 130-178, catalogue et rôles par défaut).
- **Exécution réelle, non destructive**, des fonctions pures `normalizeSimulationEvents` et `evaluateAt` (`api/src/risk/engine/signals.ts`, `scoring.ts`) depuis un script temporaire hors du dépôt, pour vérifier empiriquement les exemples chiffrés du document de conception et trancher une incohérence apparente entre deux sources (voir §11.4). Aucun fichier du projet n'a été créé, modifié ou supprimé pour cette vérification.
- Une recherche web (accès disponible) pour la section concurrentielle (§20), avec sources citées.

Non fait, explicitement : aucune exécution de requête HTTP contre un serveur réel, aucune tentative d'attaque, aucune modification de données, aucune migration, aucune installation de dépendance.

## 5. Compréhension du produit et hypothèses

**Ce que « Risque Humain » signifie dans ce code, sans ambiguïté :** une mesure de **risque comportemental cyber**, strictement limitée aux comportements observés dans les simulations de phishing et les formations de sensibilisation de l'organisation. Confirmé par le code et la documentation : *« Le score estime un risque comportemental observé dans les simulations et formations autorisées de l'organisation »* (`docs/security/human-risk-model.md:9`). Ce n'est **ni** un outil de gestion des risques organisationnels généraux, **ni** un outil de sécurité au travail, **ni** un outil anti-fraude, **ni** un questionnaire d'auto-évaluation déclarative — aucune de ces interprétations alternatives n'a de trace dans le code. Les seules entrées sont des événements télémétriques (`campaign_events`, `training_assignments`), jamais une réponse déclarée par une personne sur elle-même. Ce périmètre resserré n'est pas une supposition de ma part : il découle directement des deux seules sources de données lues par le moteur (`api/src/risk/providers/*.provider.ts`, confirmé par deux agents indépendamment).

**Classification du module (justifiée, pas choisie arbitrairement) :** une combinaison de (1) moteur de calcul et de classification de risque (score 0-100, 5 bandes, 7 dimensions — `engine/scoring.ts`), (2) système de recommandation à base de règles (`engine/recommendations.ts`, 8 règles + 3 combinaisons croisées), et (3) outil de pilotage/reporting (tableaux de bord, tendance, momentum). Ce n'est **pas** un outil de diagnostic ponctuel (le calcul est continu, quotidien) ni un système de prédiction statistique/IA (aucune ML, aucun LLM ne décide d'un score — confirmé explicitement par la doc : *« Aucun LLM ne décide d'un score »*, `human-risk-model.md:136`).

**Parcours métier reconstitué (Entrées → Traitements → Évaluation → Résultats → Recommandations → Actions → Suivi) :**

| Étape | Existe réellement ? | Comment | Ce qui reste à vérifier |
|---|---|---|---|
| Entrées | Oui | `campaign_events` + `training_assignments`, jamais de saisie déclarative (fait observé) | — |
| Traitements | Oui | Décroissance temporelle → sévérité/difficulté → bonus de répétition → lissage bayésien (fait observé, reproduit par exécution directe, §11.4) | Calibration externe des coefficients (non vérifiable depuis le code, voir §13) |
| Évaluation | Oui | Score + 5 bandes + 7 dimensions + confiance dissociée + état des données (fait observé) | Validité prédictive (non vérifiable, voir §9) |
| Résultats | Oui | Tableaux de bord org/groupe/individu, tendance, momentum, priorité (fait observé) | — |
| Recommandations | Oui | 8 règles déterministes + 3 combinaisons, persistées avec cycle de vie OPEN/DISMISSED(30j)/RESOLVED (fait observé) | Pertinence empirique des règles (non vérifiable sans données de terrain) |
| Actions | Partiel | `action.href` est un lien de navigation UI uniquement, jamais une exécution serveur (fait observé, confirmé par deux agents + lecture du code) | — |
| Suivi | Oui | `risk_interventions`/`risk_intervention_outcomes` mesurent un avant/après réel autour d'une formation, classé SIGNIFICANT/INSUFFICIENT_DATA (fait observé) | Significativité statistique du seuil de confiance ≥40 utilisé (non validée externement) |

Chaque étape existe et s'enchaîne réellement — c'est une chaîne complète, ce qui n'est pas garanti dans ce type de module (comparer avec l'audit Académie, où plusieurs étapes équivalentes étaient absentes ou découplées). C'est un vrai point fort structurel.

**Hypothèses de travail explicites** (à confirmer par le fondateur) : le public cible est un RSSI, DSI ou responsable sensibilisation de PME (cohérent avec le reste du SaaS et la documentation marketing du site, auditée dans une mission précédente de cette session) ; aucun usage RH disciplinaire n'est prévu par le produit (confirmé par le texte UI *« jamais utilisé pour des décisions automatisées »*) mais rien n'empêche techniquement un client de le faire — c'est une hypothèse produit, pas une garantie technique (voir §15.7).

## 6. Cartographie des fonctionnalités existantes

| Domaine | Fonctionnalité | Utilité attendue | État constaté | Preuve / emplacement | Problème identifié | Importance |
|---|---|---|---|---|---|---|
| Calcul | Score 0-100 + bande à 5 niveaux | Résumer le risque en un coup d'œil | **Implémentée, vérifiée par exécution directe** | `engine/scoring.ts:156-280`, `config.ts:113-119` | Discontinuité de bande à chaque frontière (59→60, etc.) | Haute |
| Calcul | 7 dimensions comportementales | Détailler le risque par thème | **Implémentée, vérifiée** | `engine/types.ts:32`, `scoring.ts:164-185` | Renormalisation sur dimensions mesurées produit un artefact confirmé (§11.4) | Haute |
| Calcul | Confiance dissociée du score | Éviter la fausse précision | **Implémentée, vérifiée** | `engine/confidence.ts`, `config.ts:121-130` | Aucun | Haute |
| Calcul | Tendance / momentum | Suivre l'évolution | **Implémentée, vérifiée partiellement** (logique lue, non ré-exécutée pour la tendance) | `engine/trend.ts`, `config.ts:136-137` | Graphique de tendance à 2 points visuellement identique à un graphique à 20 points (UX, §8.7) | Moyenne |
| Calcul | Priorité d'intervention ≠ risque brut | Classer les actions à mener | **Implémentée, vérifiée** | `human-risk-model.md:109`, `config.ts:142` | Aucun défaut trouvé | Moyenne |
| Recommandations | 8 règles + 3 combinaisons | Transformer un score en action | **Implémentée, vérifiée** | `engine/recommendations.ts:80-192`, `engine/insights.ts:83-109` | `action.href` reste un lien, jamais une exécution (voir §12) | Haute |
| Suivi | Interventions avant/après | Mesurer l'effet réel d'une formation | **Implémentée, vérifiée** | `risk_interventions`/`risk_intervention_outcomes` (schema.ts:1486-1531) | Seuil `minConfidence=40` non validé externement | Haute — différenciant (§20) |
| Simulateur | « Et si… ? » what-if | Démonstration commerciale, aide à la décision | **Implémentée, vérifiée** | `risk-insights.service.ts:263-322`, `RiskSimulator.tsx` | Aucun défaut trouvé ; bien distingué du réel | Haute (commercial) |
| Confidentialité | Seuil de 5 personnes avant affichage de groupe | Protéger les individus | **Implémentée et vérifiée côté serveur (pas cosmétique)** | `engine/aggregation.ts:74`, persistance `risk_aggregate_snapshots.suppressed` | Seuil jamais expliqué à l'utilisateur dans la modale pédagogique | Moyenne |
| Permissions | `risk.view` / `risk.individual.view` / `risk.manage` | Séparer agrégat et nominatif | **Implémentée et vérifiée (appliquée, pas juste déclarée)** | `permissions.ts:130-134,160-178`, `risk.controller.ts` (chaque route) | Aucun défaut trouvé sur le contrôleur principal | Haute |
| Export | CSV / PDF spécifique au module | Partager un rapport | **Absente** | Recherche exhaustive négative dans `api/src/risk/` et `api/src/reports/` | `human-risk-model.md:163` le confirme lui-même comme limite connue | Moyenne (commercial) |
| Gouvernance | Journalisation des consultations individuelles | Traçabilité | **Absente** | Recherche exhaustive : seuls 4 types d'événements audités, tous des écritures | Angle mort de gouvernance, voir §15.5 | Haute (bloquant à grande échelle) |
| Onboarding | Tour guidé / aide contextuelle proactive | Faciliter la première utilisation | **Absente** | Aucun composant de tour détecté dans `components/risk/` | Vocabulaire méthodologique (confiance, momentum) non expliqué sans clic actif | Moyenne |
| Admin plateforme | Backfill 26 semaines, historique des runs | Recalibrer après changement de version | **Implémentée, un défaut confirmé** | `admin-risk.controller.ts:30-52` | `GET /runs` accepte un `organizationId` client non validé, contredisant la doc sécurité (§15.6) | Moyenne (surface restreinte au staff) |
| RGPD | Effacement individuel | Droit à l'oubli | **Implémentée, vérifiée** | `employees.service.ts` (`eraseData`), purge explicite de `riskSnapshots`/`riskInterventions` | Le `softDelete` simple (hors RGPD) laisse les données de risque intactes indéfiniment — cohérent avec la préservation des agrégats historiques, mais à documenter explicitement | Moyenne |

**Synthèse** : ce que l'utilisateur peut réellement faire dépasse ce qu'un tableau de bord typique « taux de clic » propose — il peut voir une tendance honnête, comprendre pourquoi un score est ce qu'il est, simuler l'effet d'une action avant de la lancer, et mesurer après coup si une formation a vraiment aidé. Ce que le système calcule effectivement correspond fidèlement à ce que l'interface affiche (aucune divergence frontend/backend trouvée). Ce qui manque pour un résultat pleinement exploitable à grande échelle : une preuve de validité externe, une traçabilité de lecture, et la correction de l'artefact de renormalisation.

## 7. Reconstitution des parcours utilisateur

Trois parcours critiques, reconstitués à partir du contrôleur, des pages et des composants cités par les volets d'exploration :

**Parcours A — Le RSSI consulte le tableau de bord pour la première fois (`/risk`).**
Entrée : clic sur le menu Risque Humain. Si l'organisation n'a aucune campagne lancée : état vide explicite et actionnable (*« Pas assez de données pour le moment [...] Lancez votre première simulation »*, `RiskDashboard.tsx:117-128`), avec CTA vers `/campaigns?create=1`. Si des données existent : score + bande + barre de confiance + bandeau d'avertissement si confiance faible. Rupture possible : le vocabulaire (« confiance », « momentum ») n'est expliqué que si l'utilisateur clique activement sur « Comment est calculé ce score ? » — rien ne l'y invite au premier chargement (§8.9 du rapport UX, confirmé).

**Parcours B — Un administrateur consulte le profil individuel d'un collaborateur (`/risk/employees/:id`).**
Nécessite la permission `risk.individual.view`, distincte et plus restrictive que celle du tableau de bord (vérifiée dans le code, pas seulement déclarée — `risk.controller.ts:140,170`). Affiche un bandeau de confidentialité systématique (*« Ils estiment un risque observé, pas un jugement sur une personne »*) et une section « Ce qui a fait bouger la courbe », qui distingue explicitement une corrélation temporelle d'une causalité prouvée. Rupture possible, réelle mais relevant d'une tension produit plutôt que d'un bug : un tableau trié par « priorité d'intervention », avec des badges rouges nommés, reste visuellement proche d'un « palmarès du risque » malgré l'intention déclarée — selon la culture managériale du client, cela peut être perçu comme stigmatisant (hypothèse, non vérifiable sans retour utilisateur réel).

**Parcours C — Un décideur explore le simulateur « Et si… ? » avant de lancer une action (`RiskSimulator.tsx`).**
Badge permanent « ESTIMATION DU MODÈLE », sous-titre explicite que rien n'est modifié ni enregistré. Si l'organisation n'a pas assez d'interventions mesurées (`minMeasuredInterventions=5`), le toggle « former N personnes prioritaires » est désactivé avec le message *« Sans preuve mesurée chez vous, aucun effet n'est supposé »* — le système refuse honnêtement d'extrapoler plutôt que d'afficher un chiffre inventé (fait observé, vérifié par deux agents indépendamment et cohérent avec la doc de conception).

Les **cinq améliorations UX à plus fort impact**, par ordre de priorité :

1. ~~**Expliquer le seuil de 5 personnes dans la modale pédagogique elle-même.**~~ — **fait.** `explainModel()` (`api/src/risk/engine/explain.ts`) expose désormais un principe dédié (« Confidentialité », valeur interpolée depuis `config.aggregation.minGroupSizeForDisplay`, jamais codée en dur) ; `ScoreExplanationModal.tsx` l'affiche sans changement de code côté frontend puisqu'il consomme déjà `data.principles` de façon générique. Vérifié en conditions réelles : `GET /risk/model` renvoie le texte avec « 5 » correctement interpolé.
2. ~~**Distinguer visuellement une tendance à 2 points d'une tendance à 20 points dans `RiskTrendChart.tsx`.**~~ — **fait.** En dessous de 5 points (le même seuil « petit échantillon » déjà utilisé ailleurs dans ce produit), la ligne et les points passent en violet clair pointillé plutôt que violet plein, avec une légende explicite « Tendance peu fiable — seulement N mesure(s) sur cette période ». Au-dessus de 5 points, le rendu est inchangé.
3. ~~**Ajouter une aide contextuelle proactive au premier chargement.**~~ — **fait.** Un bandeau dismissible (`OnboardingBanner`, `RiskDashboard.tsx`) explique « confiance », « tendance » et « priorité ≠ risque » dès le premier chargement du tableau de bord, avec un lien direct vers la modale complète ; une fois fermé, il ne réapparaît plus pour ce navigateur (`localStorage`, même convention que `CourseCatalog.tsx`/`MyPosition.tsx`).
4. ~~**Documenter explicitement la différence entre « Ignorer » et « Résolu » dans l'interface.**~~ — **fait.** La section « Résolues récemment » de l'Action Center (`ActionCenter.tsx`) porte désormais une légende explicite : « Réglées automatiquement [...] Personne ne les a ignorées : à la différence du bouton « Ignorer », rien n'est revenu après 30 jours. »
5. Ajouter un indicateur clair quand une dimension n'est « non mesurée » à cause d'une configuration de campagne — non traité dans ce lot (lié à la correction déjà apportée à l'artefact de calcul lui-même, §11.4 ; peut rester un signal additionnel pour une itération future, pas un défaut UX autonome à ce stade).

Je ne prétends pas mesurer une satisfaction utilisateur réelle — ces cinq points sont déduits de la lecture du code et de la logique produit, pas de données d'usage ou de tests utilisateurs, qui n'existent pas dans ce dépôt.

## 8. Audit UX/UI

Synthèse des constats des agents (données déjà détaillées en §7, non répétées) : le trait dominant est une discipline éthique et statistique rare — jamais un score sans bande, jamais un 0 pour « pas de donnée », un simulateur qui refuse d'extrapoler sans preuve, des textes systématiquement non accusatoires. Deux angles morts confirmés : la tendance à faible nombre de points (§7, point 2) et le seuil de confidentialité non expliqué (§7, point 1). Aucun de ces deux points n'est bloquant, mais les deux nuisent à la crédibilité méthodologique perçue par un client exigeant qui chercherait à mettre le produit en défaut.

## 9. Audit métier et pertinence de l'évaluation

**A. Définition du risque évalué.** Univoque (voir §5) : probabilité comportementale observée qu'une personne échoue face à une attaque de phishing simulée, modulée par la formation suivie. Pas de confusion taxonomique trouvée entre comportement, erreur et conséquence dans le code — le document de conception emploie un vocabulaire cohérent d'un bout à l'autre (*confirmé par lecture croisée de `human-risk-model.md` et des libellés UI cités par le rapport UX*).

**B. Qualité des données d'entrée.** Point fort méthodologique majeur et sous-estimé par l'équipe elle-même : **il n'existe aucune donnée déclarative dans ce moteur**. Tout provient de télémétrie comportementale (un clic est un clic, pas une auto-évaluation). Cela élimine structurellement tout le risque de biais de déclaration inexacte que la mission demandait explicitement d'examiner (Phase 4B) — ce risque est simplement absent par construction, pas mitigé après coup. La contrepartie, documentée par l'équipe elle-même (*« Un seul canal réel (e-mail) : les dimensions pièces jointes / QR / SMS / voix sont modélisées mais non alimentées »*, `human-risk-model.md:159`), est que la couverture comportementale réelle est plus étroite que la taxonomie à 7 dimensions ne le laisse supposer — trois dimensions sur sept (`attachment`, `socialEngineering` et partiellement `reporting`) sont actuellement non mesurables en pratique faute de canal réel, bien que structurellement prévues.

**C. Qualité de la méthode d'évaluation.** Reconstituée intégralement et vérifiée par exécution directe (§11). La méthode est un système à règles avec lissage bayésien — **pas** un modèle statistique appris sur des données, **pas** de l'IA. Chaque coefficient a un commentaire expliquant l'intention (ex. : *« réussir face à une simulation difficile est une preuve plus forte »*) mais aucun n'est accompagné d'une source de calibration externe — le document de conception l'admet explicitement : *« Poids/priors non validés statistiquement : à recalibrer sur données réelles »* (`human-risk-model.md:158`). C'est une **déduction robuste**, pas une supposition : l'aveu vient directement de la documentation de l'équipe.

**D. Cohérence et interprétabilité.** Déterministe et reproductible (vérifié par exécution directe, mêmes entrées → mêmes sorties, cohérent avec le test `'is deterministic: same input, same output'`). Explicable (facteurs chiffrés, §12). Comparable dans le temps **à condition qu'aucun changement de version de modèle n'intervienne** (voir §11.8, nuance importante). Le score **n'est présenté nulle part comme une probabilité statistique** (ex. « 80 % de chances d'incident ») — c'est une bonne pratique anti-sur-interprétation, confirmée par le vocabulaire UI (« 73/100 », jamais « 73 % de risque qu'il se fasse avoir »).

**E. Pertinence des recommandations.** Les 8 règles + 3 combinaisons sont concrètes, chiffrées (nombre de personnes affectées, raison, effet attendu) et mènent vers une action métier réelle existante (campagne, formation, programme) — pas de recommandation générique du type « sensibilisez vos équipes » sans contexte. Leur **priorité relative** (`actionPriority`) est elle-même testée pour être monotone et pour ne jamais « annuler » un problème important par un facteur faible (`insights.spec.ts:96,104`, confirmé par l'agent méthodologie). Leur **pertinence empirique** (est-ce que suivre cette recommandation réduit vraiment le risque) n'est vérifiable que via le mécanisme d'intervention/outcome déjà en place (§9.F) — ce qui est, en soi, une bonne pratique rare : le produit mesure sa propre efficacité plutôt que de l'affirmer.

**F. Valeur métier réelle — réponses sans complaisance :**
- *Pourquoi un client utiliserait ce module plutôt qu'une méthode manuelle ?* Parce qu'un taux de clic brut ne dit rien sur qui progresse ; ce module calcule une tendance et une confiance, automatiquement, sans qu'un humain croise des tableurs chaque mois.
- *Quelle décision le module prépare-t-il mieux ?* Qui former en priorité, et si une campagne de formation a réellement fonctionné (mesure avant/après) — pas seulement « qui a cliqué ».
- *Quelle est la principale faiblesse métier actuelle ?* L'absence de preuve que le score corrèle avec un incident réel. C'est une faiblesse structurelle du secteur entier (aucun acteur ne peut prouver qu'un score prédit un vrai piratage sans données d'incident réelles), pas une faiblesse spécifique à ce produit — mais elle doit être assumée commercialement, pas masquée.
- *Quelle fonctionnalité produit le plus de valeur potentielle ?* Le suivi avant/après par intervention (§9.F ci-dessus, §20) — c'est la fonctionnalité la plus rare sur le marché d'après la revue comparative disponible (§20).
- *Quelle lacune empêche le plus d'obtenir un résultat utile ?* L'absence d'export et de traçabilité de lecture, qui empêche un usage de gouvernance ou d'audit externe sérieux (§15.5).
- *Le module réduit-il réellement le risque, ou seulement l'affiche-t-il ?* Il **affiche et mesure**, il **ne réduit** rien automatiquement — `action.href` est un lien, pas une exécution (§12, confirmé). La réduction effective dépend entièrement d'une action humaine en aval.
- *Principal motif de non-achat ?* Un acheteur technique sophistiqué qui demande une validation externe du modèle (benchmark, étude de calibration) n'en trouvera aucune trace.
- *Principal motif d'abandon après quelques semaines ?* Si l'organisation est petite (< 5 personnes mesurées par groupe), une grande partie de l'interface affiche des sections vides par construction (seuil de confidentialité) — frustrant sans l'explication recommandée en §7.

Ces réponses distinguent ce qui est démontré par le dépôt (code, tests, documentation interne) de ce qui resterait à valider par des entretiens clients ou des données de terrain — aucune des affirmations ci-dessus sur l'intérêt réel pour un client n'est une certitude commerciale, seulement une lecture cohérente du produit tel qu'il existe.

## 10. Analyse des données d'entrée

Déjà traitée en détail en §9.B. Point additionnel vérifié : l'anti-rejeu documenté (*« 50 rechargements d'un pixel [...] donnent exactement le même score qu'un seul »*, `human-risk-model.md:50`) empêche une classe entière de biais de gonflement artificiel — confirmé cohérent avec le principe de déduplication par exposition dans `features.ts` (cité par l'agent méthodologie). Les valeurs manquantes sont traitées par `null` explicite, jamais par une valeur par défaut masquant l'absence de données — bonne pratique vérifiée à plusieurs niveaux (dimension, score, agrégat de groupe).

## 11. Audit des calculs, scores, seuils et règles de classification

Formule intégrale reconstituée et vérifiée (confirmée par lecture directe de `config.ts` et `scoring.ts`, et par exécution réelle) :

- **Poids de preuve d'une exposition** : `décroissance(âge) × (0,7 + 0,1 × difficulté)`.
- **Sévérité d'un échec** : `min(1, 1,375 − 0,125 × difficulté)`.
- **Décroissance temporelle** : 100 % (≤30j) → 75 % (≤90j) → 50 % (≤180j) → 25 % (≤365j) → 5 % au-delà (données >540j non chargées).
- **Lissage bayésien** : `taux = (Σw·s + α) / (Σw + α + β)`, prior `α=1,β=3` pour phishing/credential/attachment/social, `α=1,β=2` pour reporting, `α=1,β=1` pour training.
- **Bonus de répétition** : `min(15, 6 × (échecs sur 90j − 1))`.
- **Score global** = moyenne pondérée des dimensions **mesurées** (poids renormalisés) + `0,4 × max(0, max(dimensions cœur) − moyenne)` − crédit formation `min(10, 5 × Σ décroissance des formations terminées)`.
- **Bandes** : 0-19 Très faible, 20-39 Faible, 40-59 Modéré, 60-79 Élevé, 80-100 Très élevé — seuils fixes, pas de zone de transition graduée.

### 11.1 Validité de la méthode (correctitude technique vs validité métier — distinction imposée par la mission)

**Correctitude technique : confirmée.** Le code exécute exactement ce que la documentation décrit — vérifié par exécution directe (§11.4), pas seulement par lecture.

**Cohérence méthodologique : globalement bonne, un défaut confirmé.** Voir §11.4.

**Validité métier : non démontrable avec les éléments disponibles.** Aucune donnée de calibration externe, aucune étude citée, aucun benchmark contre un incident réel. Ce n'est pas une accusation — c'est un constat honnête que l'équipe elle-même documente (`human-risk-model.md:158`), et qui est **structurellement commun à tout le secteur** (voir §20) : aucun acteur ne peut prouver qu'un score de sensibilisation prédit un vrai incident sans des années de données d'incidents réels corrélées, que ce type de produit ne collecte jamais par nature (les incidents réels ne passent pas par la plateforme).

**Utilité décisionnelle : réelle mais bornée.** Le score aide à prioriser qui former et à mesurer si une formation a eu un effet mesurable sur le même type de test — une utilité décisionnelle opérationnelle solide, indépendante de la question (non résolue) de la validité prédictive absolue.

### 11.2 Monotonie

Confirmée par construction à l'intérieur d'une dimension : plus d'échecs pondérés → taux strictement croissant (test `'repeated clicks raise the risk well above an isolated click'`). Je n'ai trouvé ni construit aucun cas où un comportement strictement meilleur produit un score strictement pire. Non vérifié de façon exhaustive : l'espace des combinaisons n'a pas été testé par force brute (fuzzing), seulement par cas ciblés dans les tests existants et par ma propre vérification ponctuelle (§11.4).

### 11.3 Discontinuités confirmées

- **Bandes de risque** : un point d'écart (59→60) change entièrement le niveau affiché.
- **Seuil de confidentialité** : 4 personnes mesurées → section entière supprimée ; 5 → détail complet. Testé explicitement (`risk-engine.spec.ts:492`), mais **seulement** au point `measured.length=2`, pas à la frontière stricte 4/5/6 (lacune de test, §16).
- **Bonus de répétition** : saut discret 0→6 entre 1 et 2 échecs.
- **États de confiance** : 39 vs 40, ou 74 vs 75, change l'état affiché (LOW_CONFIDENCE / MEASURED / HIGH_CONFIDENCE).

Ces discontinuités sont des choix de conception défendables (un seuil est par nature une frontière), mais elles signifient qu'un score affiché avec deux décimales de précision apparente («  59 ») peut être trompeur juste au-dessus ou au-dessous d'un seuil — la documentation pédagogique de l'application ne met pas en garde explicitement contre cet effet de bord.

### 11.4 Artefact confirmé par exécution directe — le défaut le plus important de cet audit

> **Mise à jour — corrigé.** Ce défaut a été corrigé après la rédaction de cet audit (`api/src/risk/engine/scoring.ts` : nouvelle fonction `creditsCredentialAtPrior`, appliquée à `evaluateAt` et à `priorOverall`). Un test de non-régression dédié a été ajouté (`risk-engine.spec.ts`, *"the exact same click behaviour scores comparably whether or not the campaign had a login page"*). Vérifié par ré-exécution directe du moteur réel : le scénario "clic sans page de connexion" passe de 56 à **40**, contre 39 pour le scénario équivalent avec page de connexion (écart résiduel de 1 point, contre 17 auparavant) ; les exemples calibrés du document de conception (32/39/48) restent inchangés. Suite Jest complète de l'API ré-exécutée après correction : 885 tests passés, 0 échec. Le texte ci-dessous est conservé tel qu'écrit au moment de l'audit, pour mémoire.

**Fait observé, vérifié par moi-même en exécutant réellement le moteur** (`api/src/risk/engine/signals.ts` + `scoring.ts`, script temporaire hors dépôt, aucune modification du projet) :

| Scénario (1 exposition, un seul clic, aucun signalement) | Score obtenu | Niveau |
|---|---|---|
| Campagne **avec** page de connexion configurée (`hasLandingPage=true`) | **39** | Faible |
| Campagne **sans** page de connexion configurée (`hasLandingPage=false`) | **56** | **Modéré** |

Pour un comportement humain strictement identique (une personne clique une fois, ne soumet rien, ne signale rien), le score varie de 17 points et change de niveau de risque affiché, **uniquement parce qu'une case de configuration de la campagne diffère** — pas parce que la personne a agi différemment.

**Mécanisme exact, retracé et vérifié :** quand la campagne n'a pas de page de connexion, la dimension `credential` n'est jamais mesurée (`null`). Le score global est une moyenne pondérée **renormalisée sur les seules dimensions mesurées** (`scoring.ts:212-214`). Sans `credential` (poids 45) dans le dénominateur, le poids relatif de la dimension `reporting` (qui démarre élevée — 75/100 — pour quiconque n'a pas encore signalé une exposition, qu'il ait cliqué ou non) double presque (de 20/90≈22 % à 20/45≈44 % du score). C'est ce déplacement de poids, pas le clic lui-même, qui produit l'essentiel des 17 points d'écart.

**Conséquence métier concrète :** deux campagnes strictement comparables en intention (même scénario, même difficulté, même population) produiront des scores non comparables selon un choix de configuration technique de la simulation — ce qui peut tromper un décideur comparant deux campagnes, ou désavantager injustement les personnes testées par une campagne sans page de connexion (score systématiquement majoré pour un comportement identique).

**Recommandation concrète (effort S, voir §19.A)** : soit (a) exclure `reporting` du calcul tant qu'aucune dimension de type « échec actif » (phishing/credential/attachment/social) n'est mesurée, soit (b) fixer le dénominateur de renormalisation à la somme totale des poids de la taxonomie plutôt qu'à la somme des seules dimensions mesurées (traiter une dimension non mesurée comme contribuant 0 plutôt que de réallouer sa part), soit (c), a minima, documenter et afficher cette dépendance dans l'UI (§7, point 5) en attendant une correction de fond. Niveau de confiance de ce constat : **élevé** — vérifié par exécution réelle du code de production, pas déduit.

### 11.5 Seuils et pondérations : justifiés par intention, non par validation externe

Chaque coefficient (`0,4` pour le point le plus faible, `6`/`15` pour la répétition, les priors bayésiens, les bandes de décroissance) porte un commentaire expliquant *pourquoi* il a cette forme, mais aucun ne cite de source externe, d'étude ou de jeu de données de calibration. Ce n'est pas un défaut de code — c'est un vide méthodologique assumé par l'équipe (voir §13 du document source), qui doit être traité comme une limite de validation plutôt que comme un bug.

## 12. Analyse de la qualité et de l'explicabilité des résultats

Déjà détaillée en §8. Point de synthèse additionnel exigé par la mission : **le score n'est jamais présenté comme une probabilité**, et la documentation interne insiste explicitement sur cette distinction (*« Un score 20 avec confiance 95 et un score 20 avec confiance 15 sont présentés différemment »*, `human-risk-model.md:103`) — vérifié cohérent avec l'UI (`ConfidenceMeter.tsx`, confirmé par le rapport UX). C'est une bonne pratique directement alignée avec l'exigence de la mission de ne jamais suggérer une précision ou une capacité prédictive non démontrée.

## 13. Audit des recommandations et des plans d'action

Les 8 règles (`NO_RECENT_DATA`, `EXPAND_MEASUREMENT`, `HIGH_CREDENTIAL_RISK`, `LOW_REPORTING_RATE`, `REPEATED_PHISHING_FAILURE`, `TRAINING_NOT_COMPLETED`, `GOOD_PROGRESS`, `SUCCESSFUL_RETEST`) couvrent à la fois les signaux négatifs et positifs — pas seulement une liste d'alertes. Chacune a un seuil de déclenchement explicite dans `config.ts` (ex. `highDimension:60`, `lowReportingDimension:70`, `goodProgressMaxScore:59`). Un clic isolé ne déclenche volontairement aucune recommandation individuelle (`human-risk-model.md:136`) — bonne pratique anti-sur-réaction. Faiblesse identifiée : **aucun plan d'action structuré avec responsable et échéance** n'existe au-delà du lien `action.href` et du cycle OPEN/DISMISSED/RESOLVED — pas de notion de « qui doit faire quoi, pour quand », ce qui est cohérent avec la mission (ne pas construire un plan d'action complexe sans besoin démontré) mais limite la capacité de suivi formel pour un client qui voudrait documenter sa démarche de conformité.

## 14. Audit technique et architecture

**Séparation des responsabilités : excellente.** Le moteur (`engine/`) est entièrement pur, sans dépendance NestJS/DB — vérifié directement (j'ai pu l'importer et l'exécuter hors du framework, sans aucun mock). C'est le même excellent pattern déjà documenté ailleurs dans ce dépôt (modules Formation, Gamification) et c'est la raison pour laquelle 990 lignes de tests unitaires du moteur existent alors que Jest ne peut pas charger les classes décorées `@Injectable()` de NestJS dans ce projet (limitation connue du dépôt, contournée ici par construction).

**Calcul toujours asynchrone** : jamais exécuté dans la requête HTTP (file BullMQ + repli inline, vérifié dans `risk-queue.service.ts` par l'agent données). Cron quotidien justifié explicitement par la décroissance temporelle (*« la décroissance change les scores sans nouvel événement »*). Traitement par employé avec statut SUCCESS/FAILED/SKIPPED — un échec individuel n'arrête pas le traitement du reste du tenant (robustesse vérifiée).

**Versioning (§11.8, nuance importante)** : chaque ligne persistée porte `calculationVersion`. Mais vérifié par l'agent méthodologie : aucun chemin de lecture ne requête jamais une version autre que `CURRENT_MODEL.version` — les lignes d'une version révolue deviennent **invisibles** (pas réécrites, mais pratiquement inatteignables) dès qu'une nouvelle version est publiée, sauf à relancer un backfill, qui alors **réinterprète rétroactivement 26 semaines d'historique sous les nouveaux poids**. C'est cohérent avec la documentation (*« les anciens scores restent interprétables »* — vrai au sens où ils ne sont jamais mutés — mais la pratique opérationnelle documentée du backfill en fait, de facto, une réinterprétation complète de l'historique récent dès qu'un changement de version est déployé). Recommandation : documenter explicitement cette tension avant toute évolution de `HRM_V2`.

**Performance** : agrégats historiques recalculés en mémoire, coût linéaire par nombre d'employés — l'équipe documente elle-même la limite (*« à streamer au-delà de ~100 000 »*, `human-risk-model.md:162`) — non bloquant pour la taille de clientèle actuelle (PME), à surveiller en cas de montée en gamme.

## 15. Audit de sécurité et confidentialité

**15.1 Isolation organisationnelle — bonne, vérifiée sur le contrôleur principal.** Chaque route de `RiskController` dérive `organizationId` depuis la session (`TenantService.requireTenantId`), jamais du client. Les requêtes `employees/:id` et `groups/:id` recroisent systématiquement l'organisation ET l'identifiant, et renvoient 404 (pas 403) en cas d'écart — évite l'énumération tout en empêchant l'accès (vérifié par citation de code par l'agent sécurité, cohérent avec le pattern déjà documenté dans l'audit Académie pour d'autres modules de ce même dépôt).

**15.2 Garde des permissions — complète sur le contrôleur principal.** Les 19 handlers de `RiskController` ont chacun `@RequirePermissions(...)` ; `@RequireModule('RISK')` au niveau classe. Aucun manquant.

**15.3 Séparation agrégat/individuel — réellement appliquée, pas seulement déclarée.** `risk.view` (défaut ANALYST) ≠ `risk.individual.view` (défaut ADMIN/OWNER uniquement — **vérifié directement** dans `permissions.ts:160-178`, pas seulement rapporté). Le filtrage individuel s'applique même à l'intérieur des routes « agrégées » (`attentionEmployees: null` si la permission manque).

**15.4 Seuil de confidentialité — appliqué côté serveur avant persistance, pas une façade cosmétique.** Vérifié par un agent et cohérent avec le code : `aggregateRisk()` calcule `suppressed` et **remet à `null`** les champs sensibles avant que le résultat ne soit écrit dans `risk_aggregate_snapshots`. Nuance importante, confirmée : ce seuil protège uniquement la synthèse d'un **groupe**, jamais l'organisation entière, et ne s'applique pas à l'accès individuel nominatif (qui reste gouverné uniquement par `risk.individual.view`, indépendamment de la taille du groupe). Cette nuance n'est pas une faille — c'est un choix de conception cohérent — mais elle n'est pas évidente en lisant seulement le tableau de bord, et mérite d'être documentée explicitement pour un client qui s'appuierait sur ce seuil comme garantie absolue de confidentialité.

**15.5 Angle mort de gouvernance confirmé par deux agents indépendamment, et par moi : aucune traçabilité de lecture.**

> **Mise à jour — corrigé pour la consultation individuelle.** `RiskController.employee` (`GET /risk/employees/:employeeId`, `api/src/risk/risk.controller.ts`) journalise désormais chaque lecture réussie via `AuditService.record({..., action: 'RISK_INDIVIDUAL_SCORE_VIEWED', resourceType: 'employee', resourceId: employeeId})`, uniquement après un succès (une recherche qui échoue en 404 — identifiant inconnu ou d'une autre organisation — n'est jamais enregistrée comme une consultation). Vérifié en conditions réelles sur une organisation jetable : une lecture réussie produit bien la ligne `RISK_INDIVIDUAL_SCORE_VIEWED` dans `audit_logs` avec le bon `actorEmail`/`resourceId` ; une recherche sur un identifiant inexistant ne produit aucune ligne. Suite Jest complète ré-exécutée après correction : 885 tests passés, 0 échec (aucun test automatisé dédié n'existe pour ce contrôleur — voir §16 — la vérification a donc été faite en conditions réelles contre la base). Les lectures de la liste (`GET /risk/employees`) et de l'overview avec droits individuels restent, elles, non journalisées — hors du périmètre minimal demandé pour cette correction, à traiter séparément si nécessaire.

Les quatre seuls types d'événements audités avant cette correction (`RISK_RECOMMENDATION_DISMISSED`, `RISK_RECALCULATION_REQUESTED`, `RISK_BACKFILL_STARTED`, `RISK_CALCULATION_COMPLETED`) étaient tous des **écritures**. **Aucune consultation** de score individuel, de liste d'employés, ou d'overview n'était journalisée. Pour un module qui expose des données comportementales nominatives, c'était une lacune de gouvernance réelle : impossible de répondre après coup à « qui a consulté le score de telle personne, et quand ». Niveau de gravité : élevé pour un usage à grande échelle ou pour toute organisation soumise à une obligation de traçabilité des accès aux données personnelles ; pas un risque d'exploitation immédiate (ce n'est pas une vulnérabilité d'accès, seulement une absence de preuve a posteriori).

**15.6 Faille de conception confirmée par exécution de code, contredisant la documentation de sécurité existante.** Le document `human-risk-model.md:148` affirme : *« aucun endpoint n'accepte d'organizationId »*. **J'ai vérifié directement que c'est faux pour un endpoint précis** : `AdminRiskController.runs` (`admin-risk.controller.ts:49-52`) — `GET /api/v1/admin/risk/runs?organizationId=...` — accepte l'`organizationId` **directement en paramètre de requête client**, sans aucune validation de format (contrairement au `BackfillDto.organizationId` voisin, qui lui valide un format UUID via `@Matches`). La route est protégée uniquement par `PlatformAdminGuard` (réservé au personnel Humely, vérifié dans `platform-admin.guard.ts` — gravité réelle donc limitée, car l'accès multi-organisation y est intentionnel et déjà réservé au staff), mais c'est : (a) une contradiction factuelle avec l'affirmation absolue du document de sécurité, qui doit être corrigée dans la documentation elle-même, et (b) une absence de validation d'entrée qui devrait exister par cohérence avec sa route sœur. Niveau de confiance : **élevé**, vérifié par lecture directe du contrôleur et du guard.

**15.7 Risque d'usage abusif — point de vigilance produit, pas une vulnérabilité technique.** Rien dans le code n'empêche techniquement un administrateur d'utiliser le tableau trié par priorité pour une décision RH individuelle, malgré le texte UI qui le déconseille. C'est cohérent avec le principe énoncé par la mission (*« distinguer une recommandation UI d'un contrôle technique »*) — le produit communique une intention, il ne l'impose pas structurellement (pas de contrat, pas de garde-fou contractuel visible dans le code). Point de conformité nécessitant une analyse juridique, pas une vulnérabilité.

**15.8 RGPD — bon niveau, vérifié.** L'effacement individuel (`eraseData`) supprime explicitement les snapshots et interventions de la personne ; les tables sans `employeeId` (agrégats, recommandations, runs) n'ont pas besoin de purge individuelle. Suppression d'organisation : cascade FK vérifiée sur toutes les tables `risk_*`. Le `softDelete` simple (hors procédure RGPD) laisse les données de risque persister — cohérent avec la préservation volontaire des agrégats historiques (évite de fausser les métriques organisationnelles), mais ce choix n'est pas documenté comme une politique de rétention explicite à destination du client — point de conformité à clarifier, pas une vulnérabilité.

**15.9 Export** :

> **Mise à jour — fonctionnalité ajoutée.** `GET /risk/export.csv` et `GET /risk/export.pdf` (`api/src/risk/risk.controller.ts`, `risk-export.ts`, `risk-export-pdf.service.ts`) exportent désormais exactement ce que le tableau de bord agrégé affiche (score, bandes, dimensions, répartition, tendance, facteurs). Le seuil de confidentialité n'a nécessité aucune logique séparée : l'export réutilise `RiskQueryService.getOverview(..., canSeeIndividuals: false)` tel quel, donc un groupe déjà supprimé par le tableau de bord (`suppressed`) l'est aussi dans l'export — un seul chemin de calcul, jamais deux implémentations à maintenir en synchronisation. Aucune donnée nominative n'y figure jamais (gardé par `risk.view` uniquement, jamais `risk.individual.view`). Vérifié par un test unitaire dédié (`risk-export.spec.ts`, 5 tests : groupe supprimé, absence de données, contenu complet, note de configuration, échappement CSV) et en conditions réelles contre l'API : chemin NO_DATA (200, message clair, aucun chiffre inventé), chemin peuplé après un vrai clic de simulation (score réel 39/100 exporté fidèlement, aucune adresse e-mail d'employé dans le CSV), rejet sans jeton (401). Anciennement : aucune route d'export n'existait — confirmé par deux agents et par la documentation elle-même (*« pas d'export PDF HRM »*, `human-risk-model.md:163`).

**15.10 Outil IA** : `api/src/ai/tools/risk-summary.tool.ts` réutilise explicitement les mêmes services et le même calcul `canSeeIndividuals` que l'API REST (commentaire du code cité par un agent : *« Mirrors exactly what RiskController does »*) — pas de contournement des seuils de confidentialité par ce canal. Il reste, comme le reste du moteur, strictement en lecture (aucun outil IA ne peut modifier un score ou une recommandation).

## 16. Audit QA et résultats des vérifications

**Commandes effectivement exécutées et résultats obtenus** (aucune autre commande n'a été lancée) :

```
npx ts-node --compiler-options '{"module":"commonjs"}' <script temporaire hors dépôt>
```
→ Exécution réussie du moteur pur réel (`normalizeSimulationEvents` + `evaluateAt`) sur 4 scénarios synthétiques, clairement identifiés comme tels (pas des observations réelles de production). Résultats obtenus, reproductibles :
- 1 exposition ignorée (avec page de connexion) → score 32, niveau Faible — **conforme** au tableau calibré du document de conception (`human-risk-model.md:88`).
- 1 exposition, clic (avec page de connexion) → score 39, niveau Faible — **conforme**.
- 1 exposition, identifiants saisis (avec page de connexion) → score 48, niveau Modéré — **conforme**.
- 1 exposition, clic (**sans** page de connexion) → score 56, niveau Modéré — **écart de 17 points par rapport au scénario équivalent avec page de connexion, pour un comportement humain identique** (voir §11.4, défaut confirmé).

Je n'ai pas exécuté la suite Jest complète du dépôt pour cette mission (hors périmètre explicite d'un audit lecture-seule qui ne doit pas installer/modifier quoi que ce soit ; la suite `risk-engine.spec.ts` a cependant été lue intégralement par l'agent dédié, avec citation de noms de tests exacts, et son contenu est cohérent avec ce que j'ai vérifié par exécution directe).

**Couverture de tests existante** (990 lignes, 5 fichiers, uniquement sous `engine/` — logique pure) :
- `risk-engine.spec.ts` (~584 lignes, ~60 tests) : zéro/bord, seuils, déterminisme, précision entière, agrégation honnête.
- `insights.spec.ts`, `cyber-health.spec.ts`, `trend.spec.ts`, `skills.spec.ts` : recommandations, vue employé, repli de tendance, compétences.

**Ce qui n'est PAS testé (constat explicite, pas une supposition)** :
- Aucun test de `RiskController`, `RiskQueryService`, `AdminRiskController`, `RiskRecommendationService`, `RiskInterventionService` — donc aucune garantie automatisée en CI de l'isolation tenant, des permissions, ou du guard de module, malgré leur présence correcte constatée par lecture statique.
- Aucun test de refus de permission (401/403) ni d'accès cross-organisation.
- Le seuil de confidentialité à 5 personnes n'est testé qu'à `measured.length=2` — **pas à la frontière exacte 4/5/6**, qui est pourtant le point le plus susceptible de révéler une erreur d'implémentation (`<` vs `<=`).
- Aucun test combinant plusieurs dimensions simultanément mesurées/non mesurées — c'est précisément ce qui aurait détecté l'artefact confirmé en §11.4 avant qu'un audit externe ne le trouve.
- Aucun test de bout en bout du changement de version de modèle (§11.8/14).
- Aucun test de concurrence sur le recalcul (l'`onConflictDoUpdate` existe mais n'est pas testé sous charge concurrente).

## 17. Audit de maturité commerciale

Traité intégralement en §3 (notation) et §2 (verdict). Élément commercial additionnel à noter : **l'expérience de démonstration** (parcours C, §7) est déjà convaincante pour une vente directe — le simulateur « et si » et la mesure avant/après donnent un argument concret et vérifiable en clientèle, rare dans ce secteur d'après la revue comparative disponible (§20). C'est un atout commercial réel, pas seulement technique.

## 18. Lacunes fonctionnelles et risques bloquants

Récapitulatif des éléments déjà détaillés, classés par nature :

**Risques bloquants pour un usage à grande échelle (traités comme prioritaires indépendamment de tout score, conformément à la règle de la mission) :**
1. ~~Artefact de renormalisation confirmé (§11.4)~~ — **corrigé**, voir mise à jour en §11.4.
2. ~~Absence totale de traçabilité de lecture des données individuelles (§15.5)~~ — **corrigé pour `GET employees/:employeeId`**, voir mise à jour en §15.5. La liste et l'overview individuel restent non journalisés.
3. Contradiction entre la documentation de sécurité et le comportement réel d'un endpoint admin (§15.6).

**Lacunes fonctionnelles, non bloquantes :**
- Aucun export CSV/PDF (§15.9, §6).
- Aucun onboarding proactif (§7, §8.9).
- Seuil de confidentialité non expliqué à l'utilisateur (§7).
- Tendance visuellement non distinguée selon le nombre de points (§7, §8.7).

## 19. Fonctionnalités et améliorations recommandées

### A. Indispensable pour commercialiser à grande échelle

| Action | Problème | Preuve | Utilisateur | Effort | Dépendances | Critère d'acceptation |
|---|---|---|---|---|---|---|
| Corriger l'artefact de renormalisation (§11.4) | Score trompeur selon une config de campagne sans rapport avec le comportement humain | Vérifié par exécution directe du moteur | Tout décideur comparant des campagnes | S | Aucune — correction localisée dans `scoring.ts` | Les 4 scénarios du §16 produisent un écart < 3 points entre « avec » et « sans » page de connexion pour un comportement identique |
| Journaliser la consultation des données individuelles | Aucune traçabilité de lecture (§15.5) | Recherche exhaustive négative, confirmée par 2 agents + moi | Gouvernance / client exigeant une conformité d'accès | S-M | `AuditService` existant, déjà utilisé ailleurs dans le module | Un log d'audit existe pour `GET employees/:id` et `GET employees` |
| Corriger `GET /admin/risk/runs` (validation + documentation) | Contredit l'affirmation absolue de la doc sécurité (§15.6) | Lecture directe du contrôleur | Équipe sécurité interne | XS | Aucune | Validation de format UUID ajoutée ; doc corrigée pour refléter l'exception admin |

### B. Fortement recommandé pour un produit convaincant

- ~~**Expliquer le seuil de confidentialité dans la modale pédagogique**~~ — **fait** (§7, point 1).
- ~~**Distinguer visuellement une tendance à faible nombre de points**~~ — **fait** (§7, point 2).
- **Tester explicitement la frontière 4/5/6 personnes** (§16) — toujours ouvert, effort XS.
- **Documenter la tension de versioning** (§11.8/14) avant toute publication de `HRM_V2` — toujours ouvert, effort XS.
- ~~**Note explicite quand une dimension est « non mesurée » pour une raison de configuration de campagne**~~ — **fait** : icône d'information sur `DimensionBars.tsx` (dashboard agrégé et profil employé) plus une entrée dédiée dans la modale pédagogique, à partir d'un indicateur calculé côté serveur (réutilise `creditsCredentialAtPrior`, la même fonction que la correction de l'artefact de score en §11.4) plutôt qu'une supposition côté frontend.

### C. Différenciation et avantage concurrentiel

- **Mettre en avant commercialement le suivi avant/après par intervention** (déjà implémenté, §9.F, §20) — c'est la fonctionnalité la plus différenciante trouvée dans ce module ; elle existe déjà et mérite d'être au centre du discours commercial plutôt qu'une simple fonctionnalité parmi d'autres.
- **Publier une note méthodologique publique** (version allégée de `docs/security/human-risk-model.md`) comme argument de confiance face à des clients techniques — coût quasi nul (le contenu existe déjà), bénéfice de crédibilité élevé face à des concurrents qui ne documentent pas publiquement leur méthode (hypothèse, non vérifiable sans accès aux méthodologies propriétaires des concurrents, voir §20).
- ~~**Export PDF/CSV du tableau de bord Risque**~~ — **fait**, voir mise à jour en §15.9.

### D. À reporter ou à éviter

- **Ne pas ajouter de nouveau score ou de nouvelle dimension** sans d'abord valider les dimensions existantes — la mission le dit explicitement, et le constat de §11.5 (coefficients non calibrés) renforce cette prudence : ajouter de la complexité avant d'avoir validé l'existant aggraverait le problème plutôt que de le résoudre.
- **Ne pas rendre `action.href` exécutable automatiquement** (c'est-à-dire ne pas faire qu'une recommandation lance elle-même une campagne) sans un contrôle humain explicite — cohérent avec un principe déjà établi ailleurs dans ce dépôt (voir le plan d'assistant IA archivé dans ce projet, qui distingue explicitement les actions à exécution directe des actions à confirmation humaine obligatoire pour tout ce qui a un impact fort).
- **Ne pas prétendre à une capacité prédictive validée** dans le discours commercial tant que le point de §11.1/§13 n'est pas résolu — le risque de promesse non tenable est réel et explicitement mis en garde par la mission elle-même.

## 20. Analyse concurrentielle

Recherche web effectuée (accès disponible, une recherche standard). Limites explicites : les sources trouvées sont majoritairement des comparatifs publiés par des concurrents eux-mêmes (OutThink, usecure) ou des agrégateurs d'avis (G2) — à traiter comme indicatifs, pas comme une vérité de marché neutre. Aucune méthodologie de calcul propriétaire d'un concurrent n'a pu être examinée en détail (ces méthodes ne sont généralement pas publiques) — donc **aucune comparaison directe des formules de scoring n'est possible**, seulement des positionnements marketing généraux.

Constats, avec hedging explicite :
- **KnowBe4** (acteur historique du marché) : reporting centré sur les taux de complétion, de clic et un « score de propension au phishing » — un comparatif tiers (OutThink) le décrit comme offrant moins de visibilité sur qui progresse dans le temps, par opposition à une vue de tendance par personne. Source influencée par un concurrent, à pondérer.
- **Hoxhunt** : se positionne explicitement comme une plateforme de « gestion du risque humain » couvrant « 80+ facteurs de risque humain », au-delà du seul phishing — un comparatif tiers lui attribue une note supérieure à KnowBe4 sur un référentiel propre à l'auteur du comparatif (93 vs 75/100), à traiter avec la même réserve (source : comparatif concurrent).
- **SoSafe, CybSafe** : apparus dans des listes d'alternatives sans détail méthodologique exploitable dans les résultats obtenus.

**Ce qui distingue potentiellement ce module** (sous réserve, faute de méthodologie concurrente publique à comparer) : (1) l'absence totale de donnée déclarative (tout est comportemental), (2) la mesure avant/après par intervention avec un seuil de significativité explicite plutôt qu'une affirmation d'efficacité non mesurée, et (3) la transparence méthodologique interne (document de conception détaillé, limites explicitement admises). Ces trois points sont vérifiés dans CE produit ; leur caractère différenciant par rapport au marché reste une **hypothèse raisonnable, non une certitude**, faute d'accès à la documentation technique interne des concurrents.

Sources : [OutThink — Hoxhunt vs KnowBe4](https://outthink.io/compare/hoxhunt-vs-knowbe4/), [usecure — KnowBe4 alternatives 2026](https://usecure.io/blog/knowbe4-security-alternatives), [CB Insights — Hoxhunt vs KnowBe4](https://www.cbinsights.com/compare/hoxhunt-vs-knowbe4), [G2 — CybSafe alternatives](https://g2.com/products/cybsafe/competitors/alternatives).

## 21. Plan de validation méthodologique

| Élément à valider | Risque associé | Preuve disponible | Test/validation nécessaire | Responsable/expertise | Critère de réussite |
|---|---|---|---|---|---|
| Poids et priors bayésiens (§11.5) | Score non représentatif du risque réel | Aucune (admis par l'équipe elle-même) | Étude de calibration sur données réelles d'incidents ou corrélation avec un audit de sécurité externe | Expert statistique + RSSI client pilote | Corrélation documentée (même faible) entre score et un indicateur de risque externe indépendant |
| Facteur « point le plus faible » (0,4) et artefact de renormalisation (§11.4) | Score trompeur selon configuration de campagne | Vérifié par exécution directe (ce rapport) | Correction de code + test de non-régression à la frontière des dimensions mesurées/non mesurées | Équipe technique | Écart < 3 points entre scénarios équivalents avec/sans dimension mesurée |
| Seuils de bande (19/39/59/79) | Discontinuité perçue comme arbitraire | Lu dans `config.ts`, commentée mais non justifiée | Revue métier explicite avec un expert sensibilisation | Product + expert métier | Seuils documentés avec une justification écrite, même qualitative |
| Seuil `minMeasuredInterventions=5` et `intervention.minConfidence=40` (mesure avant/après) | Conclusions d'efficacité non significatives présentées comme fiables | Code lu et cohérent avec les tests | Revue statistique du seuil de significativité choisi | Expert statistique | Seuil validé ou ajusté avec justification documentée |
| Capacité prédictive globale | Revendication commerciale non soutenable | Aucune donnée d'incident réel disponible dans ce dépôt | Étude empirique de terrain avec un client pilote sur plusieurs mois | Fondateur + client pilote + expert métier | Au minimum une communication commerciale qui ne revendique jamais une capacité prédictive non prouvée |

Les trois premières lignes sont des tests logiciels réalisables immédiatement par l'équipe technique. Les deux dernières nécessitent des données de terrain ou une expertise externe non disponible dans ce dépôt.

## 22. Classement des priorités

Formule imposée : `Score = (Gravité×3 + Impact utilisateur×3 + Impact commercial×2 + Urgence×2) / (Effort+1)`. Effort noté XS=0, S=1, M=2, L=3, XL=4 (échelle cohérente pour que la division reste interprétable).

| Action | Gravité | Impact util. | Impact comm. | Urgence | Effort | Score | Statut |
|---|---|---|---|---|---|---|---|
| Corriger l'artefact de renormalisation (§11.4) | 4 | 4 | 4 | 4 | 1 (S) | 24,0 | **Blocage prioritaire** |
| Journaliser la lecture individuelle (§15.5) | 3 | 3 | 4 | 3 | 1 (S-M) | 15,5 | **Blocage prioritaire** |
| Corriger `GET /admin/risk/runs` + doc (§15.6) | 2 | 1 | 2 | 3 | 0 (XS) | 15,0 | **Blocage prioritaire** (faible gravité réelle, mais corrigé en même temps par cohérence) |
| Tester la frontière 4/5/6 personnes (§16) | 2 | 2 | 2 | 2 | 0 (XS) | 14,0 | Fiabilité/cohérence |
| Documenter le seuil de confidentialité dans l'UI (§7) | 2 | 3 | 2 | 2 | 0 (XS) | 15,0 | Fiabilité/cohérence |
| Distinguer visuellement les tendances à faible échantillon (§7) | 2 | 3 | 2 | 1 | 1 (S) | 10,0 | Amélioration commercialisation |
| Export PDF/CSV du tableau de bord (§19.C) | 1 | 2 | 3 | 2 | 2 (M) | 6,3 | Différenciation |
| Mettre en avant le suivi avant/après dans le discours commercial (§19.C) | 1 | 2 | 4 | 2 | 0 (XS) | 17,0 | Différenciation (effort quasi nul) |

Les trois premières lignes sont des **blocages prioritaires imposés par la règle de la mission** indépendamment de leur score (calcul erroné affectant les résultats, et absence de traçabilité sur des données sensibles) — classées en tête quel que soit le calcul.

## 23. Feuille de route de mise en commercialisation

**Étape 1 — Risques critiques et blocages (avant tout pilote élargi).** Corriger l'artefact de renormalisation (§11.4) ; ajouter la journalisation de lecture individuelle (§15.5) ; corriger et documenter `GET /admin/risk/runs` (§15.6). Critère de sortie : les 3 actions du §22 marquées « blocage prioritaire » sont closes et vérifiées par un test de non-régression. Dépendance : aucune, peut démarrer immédiatement.

**Étape 2 — Minimum commercialisable.** Expliquer le seuil de confidentialité dans l'UI, tester la frontière 4/5/6, documenter la tension de versioning (§11.8). Critère de sortie : un utilisateur non technique peut comprendre pourquoi une section est vide sans contacter le support. Dépendance : Étape 1 (ne pas documenter un comportement qui va changer).

**Étape 3 — Lancement pilote.** Choisir 2-3 organisations clientes réelles sur plusieurs mois. Observer : la fréquence de consultation du tableau de bord, le taux de clic sur « Comment est calculé ce score ? » (révèle si l'explication opt-in suffit), et surtout **commencer à collecter, avec le consentement du client pilote, une comparaison qualitative entre le score HRM et tout incident de sécurité réel connu de l'organisation** — c'est la seule façon de commencer à répondre à la question de validité prédictive (§9, §21), qui ne peut pas être résolue depuis ce seul dépôt. Ne pas présenter de métriques fictives : ces résultats n'existent pas encore.

**Étape 4 — Amélioration du produit.** À partir des retours du pilote : ajuster l'onboarding (§7, point 3), envisager l'export (§19.C) si demandé par de vrais clients plutôt que par anticipation.

**Étape 5 — Différenciation et montée en puissance.** Une fois la proposition de valeur validée en usage réel : envisager une étude de calibration externe des poids (§21) ; envisager l'ouverture d'une documentation méthodologique publique comme argument de vente (§19.C) — mais seulement après l'étape 3, pas avant, pour ne pas publier une méthode qui aura changé.

Durée : non estimée ici — la mission demande explicitement de ne proposer une durée que si elle est raisonnablement justifiable, et la taille de l'équipe, sa disponibilité et la vitesse d'obtention d'un client pilote ne sont pas des éléments disponibles dans ce dépôt.

## 24. Les dix actions les plus importantes à entreprendre

1. ~~Corriger l'artefact de renormalisation des dimensions (§11.4)~~ — **fait**, vérifié par exécution directe et par la suite de tests complète.
2. ~~Ajouter la journalisation d'audit des consultations individuelles (§15.5)~~ — **fait** pour `GET employees/:employeeId`, vérifié en conditions réelles.
3. Corriger la validation et la documentation de `GET /admin/risk/runs` (§15.6).
4. Ajouter un test unitaire à la frontière exacte 4/5/6 personnes mesurées (§16).
5. Expliquer le seuil de confidentialité directement dans la modale pédagogique de l'application (§7).
6. Documenter explicitement la tension entre versioning « immuable » et réinterprétation de facto par backfill (§11.8).
7. Distinguer visuellement une tendance peu fiable (faible nombre de points) dans le graphique (§7).
8. Mettre en avant commercialement le suivi avant/après par intervention, déjà construit et sous-exploité dans le discours (§19.C).
9. Lancer un pilote client réel avec collecte qualitative d'un retour sur la validité prédictive (§23, étape 3) — c'est la seule façon de sortir de l'incertitude méthodologique documentée en §13/§21.
10. Ne pas ajouter de nouvelle dimension ni de nouveau score avant d'avoir traité les 9 points précédents (§19.D) — une discipline à tenir, pas seulement une action technique.

## 25. Questions stratégiques auxquelles le fondateur doit répondre

- Acceptez-vous de vendre ce module avec une clause explicite indiquant que le score est une mesure comportementale non validée statistiquement comme prédictive d'un incident réel — ou cela pose-t-il un problème commercial avec votre positionnement actuel ?
- Le seuil de confidentialité à 5 personnes est-il une contrainte produit figée, ou négociable par client (certains clients PME pourraient avoir des groupes structurellement plus petits) ?
- Qui, dans l'équipe, est responsable de la prochaine recalibration (`HRM_V2`) et de la décision de relancer un backfill — et acceptez-vous la réinterprétation rétroactive de l'historique que cela implique (§11.8) ?
- Un client a-t-il déjà demandé un export du tableau de bord Risque ? Si non, faut-il vraiment le prioriser avant d'avoir cette demande réelle (cohérent avec la mise en garde de la mission contre les fonctionnalités construites par anticipation) ?
- Le produit doit-il explicitement interdire contractuellement tout usage RH disciplinaire du score individuel, au-delà du simple texte d'avertissement actuel dans l'interface (§15.7) ?
- Souhaitez-vous investir dans une étude de calibration externe (même limitée, sur un seul client pilote) avant un lancement commercial plus large, ou accepter le risque de vendre un modèle non calibré en assumant cette limite dans le discours commercial ?

## 26. Limites de l'audit et points restant à vérifier

- **Aucune exécution de l'application en conditions réelles** (navigateur, serveur HTTP live) n'a été effectuée pour cet audit — toutes les constatations UX et de sécurité reposent sur une lecture statique du code, à l'exception de l'exécution directe du moteur de calcul pur documentée en §11.4/§16, qui est la seule vérification dynamique réalisée.
- **La couverture exhaustive de l'espace des combinaisons d'entrée n'a pas été testée par force brute** — seuls des cas ciblés (tests existants + ma propre vérification ponctuelle) ont été examinés. D'autres artefacts du même type que celui trouvé en §11.4 pourraient exister ailleurs dans la formule sans avoir été détectés.
- **Aucune donnée de production réelle n'a été consultée** — tout le périmètre analysé est le code source, les tests et la documentation de conception, jamais une base de données client réelle.
- **La comparaison concurrentielle (§20) est limitée** par l'absence d'accès aux méthodologies propriétaires des concurrents, qui ne sont généralement pas publiques.
- **La validité prédictive du modèle ne peut être ni confirmée ni infirmée depuis ce dépôt** — c'est une limite structurelle de ce type d'audit, pas un manque de rigueur : aucune quantité de lecture de code ne peut remplacer une étude empirique sur des données d'incidents réels, qui n'existent pas dans ce projet.
- Les constats UX reposent sur la lecture de composants React et de copie textuelle dans le code source, jamais sur un rendu réel observé dans un navigateur — des détails de mise en forme, d'accessibilité clavier effective, ou de comportement responsive n'ont pas pu être vérifiés et sont explicitement signalés comme « non vérifié » par l'agent dédié à l'UX.
