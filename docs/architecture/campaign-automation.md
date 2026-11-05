# Campaign Automation Engine — audit, décisions, et ce qui a été ajouté

Ce document répond à une demande de construction d'un « Campaign Automation Engine » complet.
L'audit du dépôt a révélé qu'**un moteur d'automatisation de campagnes existe déjà**, sous le nom
« Programmes de sensibilisation » (`awareness-programs`), et couvre déjà la majorité de ce qui était
demandé. Ce document documente ce moteur existant, les vrais manques identifiés, et les trois
correctifs ciblés apportés dans cette itération — pas une reconstruction.

## 1. Ce qui existe déjà (`api/src/awareness-programs/`)

| Composant | Fichier | Rôle |
|---|---|---|
| Modèle de données | `db/schema.ts` (`awareness_programs`, `awareness_program_runs`) | Machine à états, cadence, audience, historique des exécutions |
| Moteur de décision | `program-decision.service.ts` | Pur, testé Jest, déterministe et explicable (aucun ML) |
| Calcul de planification | `scheduling.ts` | Dates suivantes tenant compte du fuseau horaire (DST inclus), pur, testé |
| Orchestrateur d'exécution | `program-execution.service.ts` | Résout l'audience, appelle le moteur de décision, crée/lance la campagne |
| Ordonnanceur | `program-scheduler.service.ts` | `@Cron(EVERY_MINUTE)`, sélectionne les programmes dus |
| API | `awareness-programs.controller.ts` | CRUD + activate/pause/resume/run-now/mode/analytics/runs/approve/dismiss |
| Frontend | `web/src/app/(app)/programs/**` | Liste, création, détail (déjà 3 pages, ~700 lignes) |

### Ce que le moteur fait déjà, section par section de la demande initiale

- **Machine à états explicite** (§6) : `DRAFT → ACTIVE ⇄ PAUSED → ARCHIVED`, aucune transition implicite,
  chaque transition vérifiée côté service (`ConflictException` sinon).
- **Orchestration bout en bout** (§7) : cible → scénario → planification → création → lancement,
  et **réutilise à l'identique** `CampaignsService.create()` + `CampaignQueueService.launchCampaign()`
  — les deux mêmes appels qu'un humain déclenche depuis `/campaigns`. Aucune duplication du moteur
  d'envoi.
- **Idempotence** (§11) : un index unique `(program_id, scheduled_at)` sur `awareness_program_runs`,
  réclamé par `INSERT ... ON CONFLICT DO NOTHING` — deux ticks concurrents (ou deux instances API) ne
  peuvent jamais créer deux campagnes pour le même créneau. C'est la solution minimale correcte
  (§60) : pas de verrou distribué nécessaire, Postgres suffit.
- **Difficulté adaptative** (§15/§16) : `EASY/MEDIUM/HARD/EXPERT`, ajustée sur l'historique réel
  (taux de clic, taux de signalement), avec un **garde-fou statistique** (§68) — échantillon < 5
  destinataires ⇒ la difficulté est gelée, jamais ajustée sur un coup isolé.
- **Anti-répétition** (§14) : `pickScenario` évite le scénario des deux derniers cycles.
- **Formation liée** (§20) : la formation est choisie par correspondance de catégorie avec le
  scénario retenu.
- **Mode manuel vs automatique avec approbation humaine par défaut** (§24/§32) : `MANUAL_APPROVAL`
  par défaut ; passer en `AUTOMATIC` exige à la fois la permission `programs.automate`
  (**réservée à OWNER**, ni ADMIN ni ANALYST par défaut) et une confirmation explicite
  (`acknowledgedAutomation: true`).
- **Explicabilité** (§74) : chaque décision porte un `reasonCode` + une phrase en français claire,
  affichée telle quelle dans l'interface (« Pourquoi cette campagne ? »). Jamais une boîte noire.
- **Multi-tenant et RBAC** (§47/§48) : `organizationId` toujours dérivé de la session, jamais du
  corps de la requête ; permissions dédiées `programs.view/create/edit/delete/activate/automate`.
- **Audit** (§49) : `PROGRAM_CREATED/UPDATED/ACTIVATED/PAUSED/RESUMED/ARCHIVED/MODE_CHANGED`,
  `PROGRAM_RUN_APPROVED/DISMISSED`, et des événements système (`AutomaticCampaignScheduled/Skipped`,
  `PROGRAM_RUN_FAILED`) horodatés avec le contexte de décision.
- **Aperçu sans effet de bord** (§51) : `GET /:id/next-run` fait tourner le moteur de décision en
  lecture seule pour afficher « ce qui se passerait maintenant », sans jamais écrire en base.
- **Reporting sans duplication** (§67) : `GET /:id/analytics` réutilise `CampaignAnalyticsService`
  telle quelle — pas de deuxième moteur de métriques.

### Décision d'architecture déjà en place, et pourquoi elle est correcte

Le programme utilise un simple `@Cron(EVERY_MINUTE)` + contrainte unique en base, **pas** de queue
BullMQ (contrairement à `risk`, `gamification`, `exposure`). C'est cohérent avec le reste du dépôt
(`CampaignSchedulerService` fait exactement pareil) et **volontairement plus simple** qu'une queue :
la cadence la plus fine possible ici est hebdomadaire, l'idempotence est déjà garantie par
l'index unique, et une queue n'apporterait aucune garantie supplémentaire pour ce volume — seulement
de la complexité. Ne pas « corriger » ce choix vers BullMQ : ce serait de la sur-ingénierie (§79).

## 2. Manques réels identifiés (audit, pas supposition)

| Manque | Section demandée | Gravité | Décision |
|---|---|---|---|
| `EXPERT` absent de l'échelle de difficulté du moteur de décision | §15 | Réel, silencieux | **Corrigé** dans cette itération |
| `recommendRetest` était calculé et affiché, mais **n'accélérait jamais** le cycle suivant — un simple label sans effet | §18 (Retest Engine) | Réel, le plus gros écart entre l'explication et l'action | **Corrigé** dans cette itération |
| Pas de coupe-circuit global (« suspendre tous les programmes ») — seulement pause programme par programme | §53 | Réel, faible coût, forte valeur en cas d'incident | **Corrigé** dans cette itération |
| Pas de ciblage comportemental (« n'a pas cliqué la dernière fois », « formation non terminée ») — seulement Tous / un groupe statique | §12/§13 (Smart Targeting) | Réel, confirmé par trois audits indépendants | **Non fait** — voir §4, P1 |
| Pas de taxonomie de signaux de compétence (`URGENCY_RESISTANCE`, etc.) reliant scénario → compétence → formation → retest | §19 | Partiellement couvert par les 7 dimensions du moteur Human Risk (`phishing/credential/reporting/attachment/socialEngineering/trainingEngagement/improvement`), mais pas au niveau scénario | **Non fait** — voir §4, P2 |
| `HRM_V1.difficulty.mapping` (moteur de risque humain, indépendant de ce module) n'a pas `EXPERT` | Pré-existant, hors périmètre initial | Réel mais touche des scores de risque historiques | **Non touché** — décision à prendre consciemment, voir §5 |
| Pas de fenêtres d'envoi aléatoires, d'horaires ouvrés, de périodes de blackout | §27/§29/§30 | Faible valeur pour ce produit (voir §3) | Écarté volontairement |
| Pas de constructeur de workflow visuel | §23 | La demande elle-même invite à évaluer sa pertinence | Correctement absent — prématuré pour un moteur qui a moins de 10 leviers de configuration |
| Pas de quotas/plan SaaS | §54 | Aucun système de facturation n'existe dans tout le dépôt | Hors périmètre de cette tâche |

## 3. Avis critique demandé explicitement

**Ce qui est réellement différenciant** : l'explicabilité systématique (`reasonCode` + phrase en
français) et le garde-fou anti-décision-sur-échantillon-faible. C'est rare dans ce type de produit
et directement vendable (« pourquoi cette campagne a été envoyée » face à un client RSSI).

**Nice-to-have, pas maintenant** : fenêtres d'envoi aléatoires (§27) — utile contre un attaquant
qui observerait le calendrier, mais ici la cible est l'employé, pas un adversaire ; le risque
qu'un salarié devine « il y a une simulation ce mois-ci » n'est pas le problème que ce produit
résout. Constructeur de workflow visuel (§23) — avec moins de 10 paramètres réels
(fréquence, audience, formation, mode), un formulaire structuré reste plus lisible qu'un canevas.

**Le plus petit moteur à haute valeur** : celui qui existe déjà. La bonne prochaine étape n'est pas
d'ajouter des couches, c'est de fermer l'écart entre « la décision est expliquée » et « la décision
change réellement le comportement du programme » — exactement ce que le correctif retest (§18)
apporte.

**Dette technique à surveiller** : la divergence croissante entre l'échelle de difficulté du moteur
de décision (`EASY/MEDIUM/HARD/EXPERT`, string libre) et celle du moteur de formation
(`BEGINNER/INTERMEDIATE/ADVANCED`, enum Postgres) — deux vocabulaires différents pour un concept
voisin, déjà présents avant cette tâche. Pas bloquant, mais une prochaine refonte du modèle de
formation devrait unifier ces échelles plutôt qu'en ajouter une troisième.

## 4. Roadmap

### P0 — déjà en production (ce document en atteste)
Programme récurrent, décision de difficulté explicable, approbation humaine par défaut, audit,
RBAC, isolation tenant, aperçu sans effet de bord, reporting réutilisé.

### P1 — apporté dans cette itération
- `EXPERT` dans l'échelle de difficulté du moteur de décision.
- Cycle de retest réellement actionné (planification accélérée à 14 jours au lieu d'attendre la
  cadence normale, quand `recommendRetest` est vrai).
- Coupe-circuit global (`POST /awareness-programs/pause-all`) + bouton « Tout suspendre » sur `/programs`.

### P1 — recommandé, non fait ici (nécessite une conception UX propre, pas un ajout mécanique)
- Ciblage comportemental à l'audience (« n'a pas cliqué la dernière fois », « formation non
  terminée ») — le plus gros écart restant avec la demande initiale, mais qui touche un enum
  Postgres en production (`programAudienceTypeEnum`) et l'UX du formulaire de création : mérite sa
  propre itération, pas un ajout improvisé en fin de tâche.
- Historique/versioning explicite d'un programme modifié pendant qu'un cycle est déjà planifié
  (§50) — aujourd'hui, modifier la cadence/l'audience d'un programme `ACTIVE` est bloqué (il faut le
  mettre en pause d'abord), ce qui *évite* le problème plutôt que de le résoudre proprement ; correct
  pour l'instant, mais une vraie fonctionnalité de versioning serait plus flexible.

### P2 — plus tard, si la valeur se confirme
- Taxonomie de signaux de compétence par scénario (§19), au-delà des 7 dimensions déjà calculées
  par le moteur Human Risk.
- Décision reliée directement aux signaux du moteur Human Risk plutôt qu'au seul taux de clic/
  signalement de la campagne — actuellement volontairement indépendant et plus simple à auditer.

### P3 — non pertinent pour l'instant
Constructeur de workflow visuel, planification IA de programme annuel, mode MSSP multi-client,
quotas/facturation (aucun système de facturation n'existe dans le produit à ce jour).

## 5. Point ouvert nécessitant une décision consciente (pas traité silencieusement)

`api/src/risk/engine/config.ts` (`HRM_V1.difficulty.mapping`) ne connaît que `EASY/MEDIUM/HARD` —
un scénario `EXPERT` retombe sur le poids par défaut (`unknown: 3`), sous-évaluant son poids
probatoire dans le score de risque humain. Ce n'est **pas** corrigé dans cette itération : modifier
`HRM_V1` change potentiellement les scores de risque historiques de toute organisation ayant déjà
des expositions `EXPERT`, ce qui doit être une décision produit assumée (et communiquée), pas un
effet de bord d'un ticket sur l'automatisation des campagnes.
