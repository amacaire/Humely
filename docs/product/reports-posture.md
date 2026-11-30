# Page « Rapports » — posture de sécurité humaine

`/reports` répond à : où en est la sécurité humaine, pourquoi, comment elle évolue, la sensibilisation se voit-elle dans les comportements, quelles populations sont exposées, quels signaux surveiller, quoi faire en premier, et peut-on s'y fier. Les résultats détaillés des simulations sont dans Simulateur → Résultats de simulation (`/simulation/reports`).

## Sources (une par module, jamais recalculées)
| Bloc | Endpoint | Droit / module |
|---|---|---|
| Maturité, comportements, facteurs, courbe | `GET /risk/overview?period&groupId` | `risk.view`, RISK |
| Actions prioritaires, effets observés | `GET /risk/action-center` (organisation seule) | `risk.view` + `risk.detail` |
| Groupes | `GET /risk/groups` | idem |
| Simulation | `GET /reports/overview?period&groupId` | `reports.view` |
| Académie : couverture, activité, retards, par groupe | `GET /training-reports/posture?period&groupId` | `training.view`, TRAINING |
| Effet observé des formations | `GET /training-reports/impact` | idem |
| Identités | `GET /sentinel/overview` | `sentinel.view`, SENTINEL |

Période : 30 j, 90 j (défaut), 180 j, 1 an. Sentinel : état actuel, non filtré.

## Définitions
- **Maturité** : 100 − indice de risque HRM_V1 (Risque humain), bandes Solide ≥ 75, À pratiquer 50–74, À renforcer < 50 ; fiabilité fournie par le serveur.
- **Personnes ayant terminé un cours** : personnes actives ayant terminé ≥ 1 cours dans la période ÷ personnes actives du périmètre. La période précédente est rapportée à l'effectif d'aujourd'hui (approximation signalée).
- **Évolution significative** : intervalles de Wilson 95 % non recouvrants (taux) ; score : écart ≥ seuil serveur. Aucun échantillon sous le plancher serveur (`SAMPLE_POLICY`) n'est comparé.
- **Effet observé** : parmi les personnes ayant cliqué puis retestées, part n'ayant pas recliqué, formées vs non formées entre-temps ; comparé seulement si chaque côté ≥ plancher. Observationnel, jamais causal.
- **Mise en regard** : couverture de formation vs maturité / clic / signalement sur la même période → « même sens », « formation en hausse sans gain net », « comportements en hausse sans hausse de formation », « formation en baisse », « signaux contraires », « aucune conclusion ».
- **Groupe en retard de formation** : maturité « À renforcer » et couverture de formation inférieure à celle de l'organisation.

## Ce qui n'est pas fait
Score global ; corrélations statistiques entre groupes ; signaux Sentinel rapprochés des personnes (aucun lien individuel) ; rapport exécutif combiné en un seul PDF (les exports existants sont réutilisés) ; période personnalisée.

## Rapports périodiques (section de `/reports`, ex-page « Archives des rapports »)
Rapports figés mensuels/trimestriels (aperçu simulation figé à la création), génération automatique le 1er dès 4 h dans le fuseau de l'organisation si le rapport périodique est activé **et** a au moins un destinataire. Chaque envoi est enregistré par destinataire (`report_deliveries`) ; statuts : envoyé, partiel, échec, en cours, non envoyé. Nouvelles tentatives automatiques (3 max, 1 h d'écart, rapports de moins de 5 jours générés par le cron) ; « Renvoyer » ne relance que les destinataires qui n'ont pas reçu. Droits : `reports.view` (lecture), `reports.export` (créer, PDF, supprimer, renvoyer), `organization.settings.manage` (programmation, détail par destinataire) ; accès limité à des groupes : section masquée (rapports de toute l'organisation). Offre sans `reports.archive` : explication et lien vers les offres ; le rapport de campagne reste configurable.
