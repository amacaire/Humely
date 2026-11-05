# Humely Cyber League (gamification)

Une couche d'**engagement** au-dessus du Human Risk Management : récompenser les bons comportements, faire progresser, donner envie de recommencer — sans jamais transformer un score en jugement.

> **XP ≠ score de Risque humain.** L'XP mesure l'engagement et la progression. Elle est dérivée des mêmes faits bruts que le risque (signalements, formations, simulations) mais ne les copie pas, ne les remplace pas et ne les influence pas. Aucune donnée de la Cyber League n'entre dans `risk/engine`.

## Principes non négociables

| Règle | Où elle est appliquée |
|---|---|
| Le front ne décide jamais d'une XP, d'un badge ou d'un défi | Aucun endpoint n'accepte `xp`, `badge`, `employeeId` ou `organizationId` ; DTO `forbidNonWhitelisted` |
| Aucune erreur individuelle exposée | Réponses sans `clicked`, nombre de clics/erreurs, score de risque ; test smoke sur le JSON de la page personnelle |
| Non culpabilisant | Copie française positive ; badges jamais disciplinaires ; pas de classement « négatif » |
| Idempotence | Index unique `(organization_id, employee_id, event_type, source_type, source_id)` + `ON CONFLICT DO NOTHING` |
| Isolation par organisation | `organization_id` dans toutes les requêtes ; organisation issue de la session ou du jeton, jamais de l'entrée ; clés de cache préfixées par organisation |
| Confidentialité par défaut | Équipes ON, individuel **OFF**, affichage **anonyme** ; masquage appliqué **côté serveur**, y compris pour les administrateurs |

## Modèle de données (migration `0019`)

`gamification_xp_events` (journal append-only, source de vérité) · `gamification_profiles` (cache reconstructible : XP, niveau, série) · `gamification_badges` (catalogue seedé) · `employee_badges` · `gamification_challenges` (`organization_id` NULL = global) · `challenge_progress` (`definition` figée : prépare les missions adaptatives) · `gamification_activity_events` (analytics d'usage) · `organizations.gamification_settings`.
Pas de table pour les niveaux (config versionnée `GAMIFICATION_V1`), les classements (agrégation SQL + cache) ni les missions (calculées).

## Moteur pur — `api/src/gamification/engine/`

Testable sans Nest/DB (Jest) : `config` (règles XP), `levels`, `awards` (dérivation des récompenses, retests, plafonds), `facts`, `badges` (critères extensibles `FACT`, `CATEGORY_MASTERY`, `ALL`, paliers Bronze/Argent/Or/Platine), `streak`, `progress` (périodes, progression, record personnel), `leaderboard` (masquage, « Vous », équipes normalisées), `challenges`, `missions` (« prochaine étape »), `settings`.

### Règles d'XP (`GAMIFICATION_V1`)

| Événement | XP | Garde-fous |
|---|---|---|
| Phishing signalé | 20 / 30 / 40 / 50 (facile / moyen / difficile / expert) | ×0,5 si la personne avait aussi interagi : la reprise compte, moins que le premier réflexe |
| Simulation sans clic (campagne terminée **et 7 jours écoulés depuis l'envoi**, la même fenêtre d'observation que l'e-mail de fin de campagne — e-mail ouvert ou non, spam compris) | +5 | plafond 3 par semaine ISO ; ne compte **jamais** dans la « participation » (équipes, pilotage, objectif collectif), qui ne retient que les actions : signalement, formation, quiz |
| Formation terminée | +10 | un module récompensé une fois / 90 jours |
| Apprentissage post-phishing terminé | +15 | idem |
| Quiz réussi (≥ 70 %) | +15 | lié à la formation récompensée |
| Vrai phishing signalé (bouton « Signaler », e-mail réel **qualifié « Phishing confirmé »** par l'équipe sécurité sur `/phishing-reports`) | +30, à la date de qualification | plafond 2 par semaine ISO (tenu contre le journal, `capWeeklyAgainstJournal`) ; un même message (Message-ID, sinon expéditeur + objet) une seule fois par personne ; spam / légitime : 0, jamais de pénalité ; requalifier un signalement confirmé retire ses points (`withdrawRealReport`) |
| Retour en force (signalement juste après une exposition ratée) | +50 | fenêtre 120 jours |
| Apprentissage appliqué (retest réussi) | +50 | même règle de retest que le moteur HRM (test de parité) |
| Défi relevé / badge débloqué | récompense du catalogue | une fois par (défi, période) / (badge, palier) |

Jamais d'XP pour une simple ouverture de page ; jamais d'XP négative.

### Niveaux
Initié (0) → Vigilant (100) → Détecteur (300) → Sentinelle (600) → Gardien (1000) → Défenseur (1600) → Cyber Guardian (2400).

### Badges (26)
Vigilance (Œil de lynx, Radar activé à 4 paliers, Détecteur expert, Série de 5) · Progression (Retour en force, Deuxième chance, En progression) · Formation (Élève assidu, Curieux, Esprit critique, Formation express) · Constance (Série de 3, Série de 7, Engagé sur la durée) · Difficulté (Chasseur de pièges, Caméléon, Expert Social Engineering) · Spécialisations (Email, Identity, Finance, HR, Cloud, Document Guardian) · Rares/secrets (Cyber Guardian, Human Firewall, Vigilance absolue).
Anti-farming structurel : la maîtrise d'une famille exige des scénarios de difficulté ≥ moyenne, les badges « difficile » comptent des simulations distinctes, aucun critère ne peut être rempli par la simple consultation.

### Séries
N'évoluent que sur une exposition éligible (campagne terminée ou signalée). Une période sans campagne ne change rien ; une interaction remet la série à zéro (le meilleur score est conservé).

### Défis
`vigilance-de-la-semaine` (hebdomadaire, automatique), `phishing-hunter` (3 signalements ≥ moyen), `retour-en-force` (appliquer une formation). Progression **toujours recalculée** depuis les faits enregistrés (jamais envoyée par le client).

## Classements
Général, **progression** (plus fortes hausses vs période précédente), **vigilance** (nombre de bonnes actions), **équipes** (participation 40 % + taux de signalement 40 % + complétion des formations 20 %, ratios : la taille n'avantage pas ; groupes < 5 personnes masqués). Périodes : semaine, mois, trimestre, depuis le début. La ligne **« Vous »** est toujours renvoyée ; le record personnel compare la semaine courante à la meilleure semaine passée. Modes d'affichage : Anonyme (`Sentinelle #3`), Initiales, Prénom + initiale.
Cache Redis : `leaderboard:organization:{id}:{période}:{scope|teams}` (TTL 5 min) — ne contient que des libellés masqués et une référence opaque salée par organisation ; invalidé par toute attribution et par tout changement de réglage.

## Saisons mensuelles, podium et « Employé Cyber du Mois » (migration `0032`)

L'XP reste la **progression permanente** (niveaux). La **compétition** est mensuelle et repart de zéro chaque mois : les **points de saison**, calculés par le moteur pur `engine/season.ts` (`SEASON_V1`) à partir du journal d'XP — jamais envoyés par le client, toujours recalculables.

**Pourquoi un score distinct de l'XP brute.** L'XP additionnée mesurait l'exposition (plus de simulations reçues = plus d'occasions de signaler) et laissait les bonus de badges gonfler un classement. Les points de saison mesurent le comportement :

| Règle | Détail |
|---|---|
| Plafond hebdomadaire par type d'action | 1ʳᵉ–3ᵉ action d'un même type dans la semaine ISO à plein tarif, 4ᵉ–6ᵉ à moitié, ensuite **0** (plafond dur). Concerne signalement, simulation évitée, formation, apprentissage, quiz. Retour en force, apprentissage appliqué et défis (rares, déjà conditionnés) ne sont pas dégradés |
| Badges | **Exclus** : ils récompensent, ne classent pas (ils dérivent de comportements déjà payés) |
| Bonus de régularité | +5 % par semaine active supplémentaire, max +15 % |
| Bonus de variété | +10 % (2 familles) / +20 % (3 familles : réflexes, formation, défis) |
| Multiplicateur | Additif, plafonné à **×1,35** |

Le test `season.spec.ts` (« cannot be farmed by volume ») vérifie qu'un volume de 5 000 signalements dans la semaine vaut exactement 135 points.

**Départage déterministe** : points, puis nombre de semaines actives, puis **premier arrivé** (date du dernier point marquant), puis id technique. Rangs ordinaux (1, 2, 3…), l'ex æquo est signalé dans l'interface.

**Titre « Employé Cyber du Mois »** : le n°1 d'un mois **clôturé**, avec ≥ 3 participants et ≥ 60 points. Sinon le podium est affiché mais aucun titre n'est décerné. Un mois en cours affiche « En tête pour l'instant ». Le titre se gagne plusieurs fois (compteur ×N).
Identité visuelle : écu (cybersécurité) couronné d'une étoile (le lauréat du mois) tenu par un laurier (reconnaissance) ; face indigo nuit, liseré **or** — l'or est réservé à ce titre. Composant `CyberMonthMedal` (SVG pur, un seul reflet à l'apparition, jamais de boucle). Affiché : podium (1ʳᵉ place), « Ma position », page badges (carte « Titre exclusif »), palmarès, tableau Employés et fiche employé.

**Clôture** : `finalizeSeason` écrit une seule fois (index unique) `league_seasons` (marqueur, participants, titre décerné, version du barème) et `league_season_results` (podium 1–3 et « plus belle progression »). Un backfill ultérieur du journal ne peut donc **jamais réécrire un titre déjà décerné**. Déclenchée à la consultation d'un mois clos et par le job `reconcile` (nuit) qui clôt tous les mois terminés ayant de l'activité (12 mois max) : l'historique d'une organisation qui active la Cyber League apparaît dans le palmarès. Un mois sans participant n'est pas enregistré.

**Reconnaissances secondaires** (uniquement celles qui ouvrent une porte à tout le monde) : « Plus belle progression » (plus grand gain de points vs le mois précédent, **hors podium**, base ≥ 30 pts les deux mois) et **objectif collectif** (part des collaborateurs actifs ayant marqué des points, cible 50 %). Le classement « vigilance » n'est plus proposé dans l'interface (l'API est conservée).

**Confidentialité** : réglage **`recognition`** (défaut ON, dépend de `leaderboard`) distinct de `leaderboardIndividual` (défaut OFF). Podium ON + liste OFF : seuls les 3 premiers sont visibles ; chacun voit sa propre position ; la personne à dépasser n'est nommée que si elle est déjà visible (podium ou liste complète). « Top 10/25/50 % » : jamais de tranche basse. Le masquage (anonyme / initiales / prénom + initiale) s'applique côté serveur ; le cache (`leaderboard:organization:{id}:season:{YYYY-MM}`) ne contient que des libellés masqués et des références opaques. L'effacement RGPD purge `league_season_results` et invalide les caches de classement.

**Ma position** (côté employé et côté SaaS) : points, évolution vs mois précédent, rang, tranche, écart à la place suivante et au podium, record, décomposition du score (base, plafond, régularité, variété), historique 6 mois, prochains objectifs. Un manager dont l'e-mail correspond à un collaborateur voit aussi cette partie dans l'application.

**Attribution immédiate depuis l'Académie** : `CourseLearningService.complete` appelle `awardXP('TRAINING_COMPLETED')` (+ bonus de quiz sur une meilleure note) et renvoie un bloc `reward` affiché sur l'écran de fin de cours.

## Attribution : deux chemins, une seule clé
1. **Synchrone** — `GamificationService.awardXP({ organizationId, employeeId, eventType, sourceId })` aux points d'accroche : `TrackingService.reportSuspicious`, `TrackingService.submitQuiz`, `LearningService.tryComplete`. L'appelant dit *ce qui s'est passé* ; le serveur **re-dérive** la récompense depuis les faits de cette personne dans cette organisation : un `sourceId` usurpé, l'identifiant d'un autre locataire ou un comportement qui n'a pas eu lieu ne donne rien. Réponse : bloc `reward` (`xp`, `levelUp`, `badges`, `challenges`), `null` en cas de rejeu. Ne lève jamais d'exception (n'interrompt pas le flux métier).
2. **Asynchrone** — file BullMQ `gamification` (`process-gamification-event` par personne, `reconcile` par organisation ; jobId de debounce, repli inline sans Redis, cron 03:45 échelonné). `reconcile` dérive tout ce qui est calculable (simulations évitées, retours en force, apprentissage appliqué, badges, défis, séries) et sert de **rattrapage historique avec les dates d'origine**. Rejouable à volonté : aucun doublon.

## API (`/api/v1`)
Admin (JWT, organisation = session) : `GET gamification/league?season=YYYY-MM` (hub : saison, podium, palmarès, ma position ; la partie personnelle est renvoyée si l'e-mail de l'utilisateur correspond à un collaborateur), `GET gamification/overview|leaderboard|leaderboard/teams|badges|challenges|recognition`, `GET gamification/employees/:id/progress`, `POST gamification/activity`, `POST gamification/reconcile` (`gamification.manage`), `GET|PUT settings/gamification` (`organization.settings.manage`, audit `GAMIFICATION_SETTINGS_CHANGED`).
Employé (jeton du destinataire, throttlé) : `GET public/league/:token?season=YYYY-MM` (bloc `hub` = même saison, vue de la personne), `POST public/league/:token/challenges/:slug/start`, `POST public/league/:token/activity` (types whitelistés).
Permissions : `gamification.view` (ANALYST, ADMIN, OWNER), `gamification.manage` (ADMIN, OWNER).
Abonnement : comme les modules produit, la Ligue suit `hasProductAccess` (`modules/subscription-access.ts`). Essai terminé sans abonnement actif → toutes les routes admin ci-dessus (réglages compris) répondent **402 `SUBSCRIPTION_REQUIRED`** (`SubscriptionGuard`), et `settingsInForce` renvoie `enabled: false` : aucun XP crédité, page employé et bloc Ligue de « Mon espace » fermés. L'historique est conservé ; dès l'abonnement actif tout revient, et la reconstruction nocturne crédite la période d'interruption.

## Interfaces
Employé : `/league/[token]` (mobile d'abord ; **même composant hub** que l'application, avec accueil « Votre objectif n'est pas d'être parfait », équipes, activité récente) ; retour immédiat sur la page post-phishing (`RewardBanner`).
Admin : **`/gamification`** = le hub de la Cyber League, **entrée principale du menu** (indépendante de l'Académie) : bandeau de saison + objectif collectif → podium du mois → ma position → ma progression → prochains objectifs → défis → badges et titres → classement / plus belle progression / palmarès → règles, puis section « Pilotage de l'engagement » (participation, signalements, formations, XP, niveaux, badges, équipes, défis — agrégats seulement). `/achievements` (catalogue et taux de déblocage agrégés), `/settings/gamification`, section « Cyber Culture » du tableau de bord, bloc « Progression » de la fiche employé.
Animations en CSS pur (compteur d'XP par `requestAnimationFrame`, barres, « pop ») ; toutes coupées sous `prefers-reduced-motion`.

## Outils de l'acheteur et du manager (migration `0080`)

- **Impact de la Cyber League** (`engine/impact.ts`, `GET gamification/impact?launch=YYYY-MM-DD`, carte en tête du « Pilotage ») : taux de signalement, délai médian de signalement, taux de clic et vrais e-mails signalés, **avant vs après** le lancement, sur deux fenêtres de même durée (au plus 90 j, au moins 14 j ; « provisoire » sous 30 j). Un signalement ou un clic compte s'il a lieu dans les 7 jours suivant l'envoi, des deux côtés, et les fenêtres s'arrêtent à `maintenant − 7 j`. Date de lancement : celle choisie, sinon `enabledAt`, sinon les premiers points crédités (estimée, signalée comme telle). Moins de 20 envois sur une fenêtre → « peu fiable » ; écart de difficulté moyenne > 0,5 → signalé ; rappel qu'un avant/après n'établit pas une cause. Manager limité à des groupes : ses groupes seulement, rien sous le seuil de confidentialité.
- **Défis d'équipe** (`engine/team-challenges.ts`, table `league_team_challenges`, `GET|POST gamification/team-challenges`, `DELETE …/:id`) : un objectif mensuel (mois en cours ou suivant) sur un ratio **déjà calculé** par le classement par équipes (`LeaderboardService.teamInputs`, même chiffre) — signalements, participation, formations. Équipes ≥ seuil de confidentialité uniquement ; offre Pro + classement par équipes ; reconnaissance collective, **aucun point individuel**. Affichés dans le hub (managers : toutes les équipes de leur périmètre) et sur la page employé (ses équipes seulement).
- **Récap mensuel** (`league-recap.service.ts`, `league-recap-email.ts`, table `league_recap_emails`, `GET gamification/recap`, `GET …/preview`, `POST …/test`, `POST …/send`, page `/gamification/recap`) : e-mail de fin de saison envoyé **à la main** pour un mois terminé (3 derniers) — points de la saison, actions qui ont compté, rang (seulement pour qui participe, privé), podium / titre, objectif collectif, défis d'équipe. Une ligne par personne et mois : un deuxième envoi n'e-maile personne deux fois. Audience : personnes qui ont marqué (défaut) ou tous les actifs ; jamais les désabonnés (`employees.league_recap_opt_out`). Mesure d'ouverture **optionnelle, désactivée par défaut** (image annoncée dans le pied de l'e-mail, chiffres agrégés seulement) ; les clics sur « Voir mon espace » sont toujours comptés (au bouton de la page `/recap/:token`, en POST : le GET de l'e-mail ne fait que rediriger, car les filtres de messagerie suivent les liens). Liens publics `api/v1/public/league-recap/:token/{open.gif,go}`, page `/recap/:token` (un GET ne modifie rien : se désabonner est un bouton).
- **Conformité France** (`engine/compliance.ts`, `GET|PUT gamification/compliance`, page `/gamification/conformite`, `GET public/league/:token/notice`) : points de contrôle (volontariat, visibilité managers déclarée, minimisation, absence de sanction, droits ; information des salariés art. L1222-4 C. trav. ; information-consultation du CSE art. L2312-38), dates déclarées par l'organisation (`organizations.league_compliance`, colonne séparée des réglages), notes d'information **salariés** et **CSE** générées à partir des réglages en vigueur (téléchargeables en Word). La version lue par l'employé sur sa page ne contient aucun champ « [à compléter] ». Modèles indicatifs, à faire valider par le DPO.

## RGPD
`EmployeesService.eraseData` supprime XP, profil, badges, progrès de défis et événements d'usage de la personne ; les classements excluent les personnes effacées ; son lien personnel répond 410.

## Analytics d'usage
`GAMIFICATION_VIEWED`, `LEADERBOARD_VIEWED`, `LEADERBOARD_FILTER_CHANGED`, `BADGE_VIEWED` (client, whitelistés) ; `XP_EARNED`, `BADGE_UNLOCKED`, `LEVEL_UP`, `CHALLENGE_STARTED`, `CHALLENGE_COMPLETED` (serveur). `organizations.gamification_settings.enabledAt` permet une future comparaison avant/après.

## Exploitation
`npm run db:seed:gamification` (badges + défis, idempotent ; exécuté aussi au démarrage). `POST gamification/reconcile` reconstruit une organisation.

## Tests
- `api/src/gamification/engine/gamification-engine.spec.ts` : règles d'XP, plafonds, rejeu, parité des retests avec le moteur HRM, niveaux, séries, badges, classements/masquage/équipes, progression, défis, réglages.
- `api/test/smoke.mjs` → `testCyberLeague` : idempotence (rejeu = 0 XP), montant serveur (corps usurpé ignoré), réponse à moitié après clic, défis non forçables, DTO refusant `xp`/`employeeId`, modes de confidentialité + invalidation du cache, réconciliation rejouée sans XP en plus, **isolation locataire A→B** (classement, aperçu, progression, badges, réglages), authentification requise, effacement RGPD.
- `api/src/gamification/engine/season.spec.ts` : clés de saison, barème (plafond dur, quotas par semaine et par type, bonus, plafond du multiplicateur, anti-volume, déterminisme), classement et départage, éligibilité du titre, écarts, tranches, « plus belle progression », objectif collectif, réglage `recognition`.
- `smoke.mjs` → saison : podium/hub par défaut, titre jamais décerné sur un mois ouvert, aucun nom/id/ref dans la réponse, points 30/15, écart ≥ 1, saison invalide/future/ancienne, bascules `recognition` / `leaderboard` / liste, isolation A→B, clôture idempotente, effacement RGPD immédiat (cache inclus) ; récompense immédiate à la fin d'un cours Studio.
- `web/src/lib/league-format.test.ts`, `nav-groups.test.ts` (Cyber League = entrée principale).
- `web/e2e/gamification.spec.ts` : parcours signalement → XP → page personnelle → badges (Playwright, à exécuter avec l'API en mode non-production).

## Limites et suite
- Non construit volontairement : missions et séries **quotidiennes** (les employés n'ont pas de compte, ils n'arrivent que par un lien d'e-mail : le rythme réel est hebdomadaire), événements temporaires, saisons trimestrielles (le trimestre reste un filtre du classement historique).
- Les jours, semaines (plafonds, défis hebdomadaires, record personnel) et mois (saisons, titre) sont ceux du **fuseau de l'organisation** (`organizations.timezone`, `common/zoned-time.ts`) : une action le 1er à 0 h 30, heure de Paris, compte pour le nouveau mois ; le lundi à 0 h 30, pour la nouvelle semaine. UTC si le fuseau est invalide.
- V2 préparée, non construite : arbre de compétences (les compétences par catégorie sont déjà calculées), défis d'équipe (les ratios existent), missions adaptatives (`challenge_progress.definition`), reconnaissance avancée. V3 (IA) : abstractions seulement.
- `HRM_V1.difficulty.mapping` ne connaît pas `EXPERT` (retombe sur un niveau existant) : non modifié pour ne pas changer les scores ; la Cyber League gère `EXPERT` nativement.
- Une personne qui n'a jamais reçu de campagne n'a pas de lien personnel (l'accès repose sur les jetons destinataires).
- Le job `reconcile` couvre `evaluate-badges`, `update-challenges` et `update-leaderboard` (pas de files séparées).
