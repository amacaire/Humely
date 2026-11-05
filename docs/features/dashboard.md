# Tableau de bord (`/dashboard`)

Une seule source de chiffres de campagne : `ReportsService.getOverview`, le calcul de la page Reports pour la même période. Le dashboard n'ajoute que ce qui lui est propre (couverture, formation, Human Risk, dernières campagnes, onboarding). API : `GET /api/v1/dashboard?period=7d|30d|90d` (`analytics.view`), cache de 60 s par organisation et par période, masqué ensuite lecteur par lecteur.

## Règles de calcul

- **Période** : les « N derniers jours » valent N × 24 h, jusqu'à maintenant, quel que soit le fuseau du serveur (`report-period.ts#rollingPeriod`). La même fenêtre sert à tous les blocs.
- **Une campagne appartient à la période par sa date d'envoi** (`started_at`). Une campagne jamais lancée est placée à sa date prévue, sinon à sa date de création.
- **Résultats définitifs** (`reports/measurement.ts`) : une campagne `COMPLETED` (dernier e-mail envoyé) n'est mesurée que 7 jours après ce dernier envoi. C'est la même fenêtre d'observation que l'e-mail de rapport. Avant ce délai, chaque destinataire qui n'a pas encore réagi compterait comme « ignoré » (90 points), et le score paraîtrait meilleur qu'il ne l'est.
  - Sans filtre (le dashboard, la page Reports à l'ouverture, son PDF), tous les chiffres portent sur les campagnes mesurées : score, taux, réactions, courbes, tableaux.
  - Les autres campagnes envoyées sont listées dans `measurement.pending` et annoncées comme « en cours de mesure ». Elles ne disparaissent jamais en silence.
  - Un filtre (statut, campagne) est une question explicite : il renvoie les campagnes telles qu'elles sont.
  - Les archives mensuelles gardent toutes les campagnes de la période.
- **Score et courbe** couvrent les mêmes campagnes, à savoir les campagnes `COMPLETED` mesurées. Les campagnes annulées ou en échec n'ont pas de résultat définitif.
- **Faits du verdict** (« X % ont saisi leur mot de passe ») : ce sont les taux de la page Reports, non exclusifs, avec leur évolution en points par rapport à la période précédente quand celle-ci existe. Le graphique des réactions compte chaque envoi une seule fois, selon sa réaction finale : une personne qui a saisi son mot de passe puis signalé le message y figure dans « Ont signalé ». Une note sous le graphique rappelle le taux de saisie réel.
- **Couverture** : part des collaborateurs actifs qui ont reçu au moins une simulation envoyée **sur les 90 derniers jours**, quelle que soit la période affichée (une semaine ne dit rien de la couverture de l'entreprise), mesurée ou non.
- **Formations** : assignations créées dans la période et part terminée. Pas d'évolution affichée quand la période précédente n'en avait aucune. **En retard** : échéance (`due_at`) dépassée et formation non terminée, pour les collaborateurs actifs. C'est un état actuel, indépendant de la période, avec la même définition que sur le portail employé.
- **Human Risk** : le score et les équipes viennent du moteur de risque tels quels (`RiskQueryService.getOverview`, 90 jours, plus bas = mieux). Ils ne sont jamais recalculés ici.
  - Le bloc est absent sans `risk.view` ou quand le module RISK est verrouillé.
  - Une adhésion limitée à certains groupes ne voit que ses équipes, jamais le score de l'organisation.
  - Une équipe sous le seuil de confidentialité n'apparaît jamais.
- **À traiter** : les signalements réels encore à qualifier (`verdict = PENDING`), quelle que soit leur ancienneté. Un signalement déjà qualifié n'y figure plus.
- **Confidentialité** : quand moins de personnes que le seuil de l'organisation ont été testées, un lecteur sans `reports.individual.view` ne reçoit ni score, ni taux, ni réactions, ni courbe. Le masquage se fait côté serveur (`privacy.smallPopulation`).

- **Export pour la direction** : le bouton « Exporter (PDF) » (`reports.export`) télécharge le PDF de la page Reports pour la même période et sans filtre, c'est-à-dire les mêmes chiffres que le dashboard (`web/src/lib/report-pdf.ts`, partagé avec la page Reports).

## Lecture de la page

- **Ordre** :
  - en-tête « Tableau de bord », dont le sous-titre dit la période en toutes lettres (« sur les 30 jours écoulés ») et, le cas échéant, les groupes auxquels les résultats sont limités ;
  - score de vigilance ;
  - « À faire maintenant » (et les équipes à suivre), juste après l'état dont ces actions découlent ;
  - tuiles Couverture, Formations et Risque humain ;
  - réactions et progression ;
  - dernières campagnes.
- **Réactions** : chaque envoi est compté dans un seul groupe, selon sa réaction finale. Les libellés disent où chaque groupe s'arrête : « Ont cliqué, sans saisir » (*sans saisir de mot de passe ni signaler*), « Ont saisi leur mot de passe » (*sans signaler ensuite*). Sans cela, « Ont cliqué 9 % » semblait contredire « 13 % ont cliqué » dans le bloc du score, qui compte chaque étape atteinte. Les deux chiffres sont justes, et les calculs sont inchangés.
- **Mesure en cours** : une seule phrase (« 22 campagnes en cours de mesure, hors score : premiers résultats définitifs le 29 octobre »). La raison de l'attente est repliée sous « Pourquoi attendre ? ». Dans « Dernières campagnes », une campagne en mesure affiche « Provisoire » et sa date de résultats définitifs.
- **Progression** : sur téléphone, la vue tableau, affichée par défaut, garde les 8 campagnes les plus récentes et renvoie vers Rapports pour les autres.
- **Organisation qui n'a rien lancé** : une seule carte « Lancez votre première campagne », avec un seul bouton. Le bouton « Nouvelle campagne » de l'en-tête et l'état vide ne la doublent pas.
- **Démarrage rapide** : il ne s'ouvre de lui-même que pour une organisation qui n'a encore rien lancé (et dont l'onboarding n'est pas terminé). Il ne s'ouvre plus pour une organisation active dont le domaine n'est pas vérifié, et le bouton fusée l'ouvre à tout moment.

## Charge et cache

- **Payload limité à ce que la page affiche.** Ni courbe par jour d'envoi, ni taux d'ouverture, ni répartition par statut, ni taux de formation en double. Les 5 dernières campagnes **programmées ou envoyées** sont lues directement (`DashboardRepository.recentCampaigns`), jamais la liste complète. Les brouillons n'y figurent pas : ils n'ont aucun résultat et « À faire maintenant » les compte déjà.
- **« À faire maintenant » est compté par l'API** (`attentionFacts`, `realReportsToQualify`) : comptes par statut, au plus 2 campagnes nommées par type, la prochaine campagne planifiée, la file des signalements réels à qualifier.
  - Le calcul est fait à chaque requête, hors cache : un nouveau signalement apparaît tout de suite.
  - Il est filtré par lecteur : les faits de campagnes demandent `campaigns.view`, la file de signalements `reports.view`.
  - La page ne télécharge plus les listes de campagnes, de formations, de signalements, ni `/risk`.
- **Cache** (`dashboard:{org}:{période}`, 60 s) : il est vidé quand une campagne change d'état (lancement, fin d'envoi, suppression) ou quand l'onboarding se termine. Il ne l'est plus à chaque ouverture ou clic suivi : ces événements vidaient le cache au pic de charge, alors qu'un clic frais ne change aucun chiffre mesuré. La durée de 60 s borne le reste.

Tests : `api/src/reports/measurement.spec.ts`, `api/src/reports/report-period.spec.ts`, `api/src/dashboard/dashboard.service.spec.ts`, `web/src/components/dashboard/dashboard-utils.test.ts`, et les blocs Reports et dashboard de `api/test/smoke.mjs`.
