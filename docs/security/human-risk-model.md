# Modèle de risque humain — HRM_V1

Ce document décrit le moteur de scoring **Human Risk Management** : ce qu'il mesure, comment il calcule, ses garanties
(déterminisme, explicabilité, confidentialité) et ses limites. Le code de référence est `api/src/risk/engine/`
(module pur, sans dépendance Nest/BDD, testé par `risk-engine.spec.ts`).

## 1. Définition

Le score estime un **risque comportemental observé** dans les simulations et formations autorisées de l'organisation.

- `0` = aucun comportement à risque observé (≠ « aucun risque »), `100` = risque comportemental observé élevé.
- Ce n'est **pas** un jugement sur une personne, pas un score de performance, et il n'est jamais utilisé pour une décision automatisée.
- **Sens inverse du « score de sensibilisation »** existant (`awareness-score.ts`, plus haut = mieux) : les deux coexistent, le libellé UI est explicite.
- Sans donnée comportementale, le score est `null` (état `NO_DATA`), jamais `0`.

## 2. Pipeline

```
campaign_events ⨝ campaign_recipients ⨝ campaigns ⨝ scenario_versions   training_assignments
            └───────────── providers (RiskSignalProvider) ─────────────┘
                              ↓ normalizeSimulationEvents / normalizeTrainingAssignments
                       BehavioralSignal[] (dédupliqués, sans donnée sensible)
                              ↓ evaluateAt(signals, asOf, config)   ← fonction pure
   expositions → décroissance → gravité → difficulté → répétition → lissage bayésien
   → dimensions → score global → confiance → facteurs → niveau
                              ↓ computeEmployeeRisk : + tendance + momentum + priorité
                              ↓ aggregateRisk (groupe / organisation)
                              ↓ generateRecommendations (règles pures)
                              ↓ persistance (snapshots upsert idempotents) → cache Redis → API → dashboard
```

**Déterminisme** : `evaluateAt` est une fonction pure de `(signaux, date, configuration)`. La tendance, le momentum, le backfill
et la mesure de réduction du risque **rejouent le même moteur à des dates passées** (T‑30, T‑60, T‑90…) ; rien n'est stocké pour
pouvoir les reproduire, donc rien ne dérive silencieusement.

## 3. Signaux et taxonomie

| Événement source | Signal | Poids de base |
|---|---|---|
| `SENT` | `EXPOSED` (une exposition) | 0 |
| `OPENED` | `OPENED` | 0 |
| `CLICKED`, `VISITED` | `CLICKED`, `LANDING_VISITED` | +25 |
| `FORM_SUBMITTED` | `CREDENTIAL_INTERACTION` | +45 |
| `REPORTED` | `REPORTED` | −20 |
| formation terminée | `TRAINING_COMPLETED` | −5 |
| 1ʳᵉ simulation après formation | `RETEST_SUCCESS` / `RETEST_FAILURE` (dérivés) | −20 / +20 |
| — | `ATTACHMENT_/QR_/SMISHING_/VISHING_INTERACTION` | +35 / +30 / +30 / +30 (**désactivés : aucun producteur en V1**) |

- **Aucun secret n'est stocké** : `FORM_SUBMITTED` n'enregistre que le fait d'une interaction (aucune valeur saisie n'est lue). Les métadonnées d'un signal sont réduites à des primitives plates (≤ 10 clés, chaînes ≤ 200 car.), jamais interprétées.
- **Anti‑rejeu / anti‑inflation** : un seul signal par (exposition, type) — la première occurrence. 50 rechargements d'un pixel ou 50 clics rejoués donnent exactement le même score qu'un seul.
- Événements inconnus (`QUEUED`, `FAILED`…) ignorés ; lignes malformées (id/date invalide) écartées et comptées, jamais bloquantes.
- Les événements `campaign_events` restent **immuables** ; toute correction se fait par nouvel événement, jamais par modification.
- Les poids sont une **configuration versionnée** (`config.ts`), non définitifs scientifiquement : les changer = publier `HRM_V2`.

## 4. Formules (HRM_V1)

**Exposition** = un destinataire ayant reçu une simulation. Pour chaque exposition :

- Poids de preuve : `w = décroissance(âge) × (0,7 + 0,1 × difficulté)` — réussir face à une simulation difficile est une preuve plus forte.
- Sévérité d'un échec : `min(1, 1,375 − 0,125 × difficulté)` — échouer sur du très difficile pèse moins. Difficulté : `EASY=2, MEDIUM=3, HARD=4`, inconnue=3 (1 et 5 réservés).

**Décroissance (`RiskDecayPolicy`)** : 0–30 j = 100 %, ≤ 90 j = 75 %, ≤ 180 j = 50 %, ≤ 365 j = 25 %, au‑delà 5 % (données > 540 j non chargées).

**Lissage bayésien (petits échantillons)** : `taux = (Σ w·s + α) / (Σ w + α + β)` avec prior `α=1, β=3` (moyenne 25 %, force 4 pseudo‑expositions).
Conséquence : 1 clic sur 1 simulation ≈ 40/100 sur la dimension phishing, jamais 100. Prior de signalement `α=1, β=2` ; formation `α=1, β=1`.

**Répétition** : bonus additif plafonné `min(15, 6 × (échecs sur 90 j − 1))`, à partir de 2 échecs.

**Dimensions** (0–100, `null` si non mesurée ; les poids sont renormalisés sur les dimensions mesurées). Les dimensions `attachment` et `socialEngineering` (aucun producteur de signal) ont été **retirées** : les notes sont identiques avant/après (comparaison sur 400 profils et 5 agrégats), la version du moteur reste `HRM_V1`.

| Dimension | Définition | Poids |
|---|---|---|
| Phishing | taux lissé de clics sur les simulations e‑mail (+ répétition) | 25 |
| Credential | taux lissé de saisies sur les simulations **avec page de connexion** (+ répétition) | 45 |
| Reporting | `100 × (1 − taux de signalement lissé)` | 20 |
| Training engagement | complétion pondérée récence (une formation < 7 j n'est pas comptée en retard) | 10 |
| Improvement | `50 + 60 × (échecs récents − échecs précédents) + retests`, affichée seulement si quelque chose a bougé | 20 |

**Score global** = moyenne pondérée des dimensions mesurées, + **point le plus faible** `0,4 × max(0, max(dim. cœur) − moyenne)` (un comportement très exposé n'est pas dilué), − **crédit formation** `min(10, 5 × Σ décroissance des formations terminées)` (« complétée » ≠ « faible risque »).

**Quatre comportements affichés** (couche de présentation `api/src/risk/engine/behaviors.ts`, ne modifie aucune note) : *Reconnaître les leurres* ← phishing · *Protéger ses identifiants* ← credential · *Signaler les menaces* ← reporting · *Se former et progresser* ← trainingEngagement + improvement (moyenne pondérée sur les dimensions mesurées). Maîtrise = 100 − risque. **Maturité** = 100 − indice de risque ; bandes **Solide** ≥ 75, **À pratiquer** 50–74, **À renforcer** < 50, les mêmes pour l'organisation, un comportement et une personne. Un comportement non mesuré est « Pas encore mesuré », jamais « mauvais ». Parts affichées des comportements : 21 / 37 / 17 / 25 % (arrondi au plus grand reste, somme 100).

**Niveaux** (configurables) : 0–19 Très faible · 20–39 Faible · 40–59 Modéré · 60–79 Élevé · 80–100 Très élevé.

### Exemples calibrés (simulations de difficulté moyenne espacées de 5 à 150 jours, e‑mail avec page de connexion ; valeurs produites par le moteur, à titre d'illustration)

| Situation | Score | Niveau | Confiance |
|---|---|---|---|
| 1 exposition, ignorée | 32 | Faible | 32 (faible) |
| 1 exposition, clic | 39 | Faible | 32 (faible) |
| 1 exposition, saisie | 48 | Modéré | 32 (faible) |
| 6 expositions, toutes signalées | 15 | Très faible | 84 |
| 6 expositions, toutes ignorées | 28 | Faible | 84 |
| 6 expositions, tous clics | 60 | Élevé | 84 |
| 6 expositions, toutes saisies | 81 | Très élevé | 84 |

## 5. Confiance et qualité des données

`confiance = 100 × (0,4·volume + 0,2·diversité + 0,2·étendue + 0,2·fraîcheur)` avec
volume `1 − e^(−n/5)` (saturant), diversité `min(1, campagnes distinctes/4)`, étendue `min(1, jours entre 1ʳᵉ et dernière exposition/180)`,
fraîcheur 1 jusqu'à 30 j puis décroissance linéaire jusqu'à 365 j.

- États : `NO_DATA` · `LOW_CONFIDENCE` (< 40) · `MEASURED` · `HIGH_CONFIDENCE` (≥ 75). Qualité : Low / Medium / High.
- Le **volume de tests n'est pas du risque** : il ne nourrit que la confiance. Un score 20 avec confiance 95 et un score 20 avec confiance 15 sont présentés différemment.

## 6. Tendance, momentum, priorité

- **Tendance** : score(T) − score(T‑30). |Δ| < 5 → `STABLE` ; sinon `IMPROVING` (baisse) / `DETERIORATING`. Refusée (`INSUFFICIENT_DATA`) si l'un des deux scores est nul ou de confiance < 30.
- **Momentum** : forme sur T‑90/‑60/‑30/T : `IMPROVING_CONSISTENTLY`, `DETERIORATING_RAPIDLY`, `VOLATILE`, `STABLE`, `UNKNOWN`.
- **Priorité d'intervention** ≠ risque : `risque × (0,35 + 0,65 × confiance) + répétition (≤10) + récence du dernier échec (≤10) − intervention récente réussie (≤20)`. Un 68 fiable passe devant un 80 peu fiable.

## 7. Facteurs explicatifs

Chaque score est accompagné de `RiskFactor {type, impact ± points, direction, sévérité, nombre d'observations, période}`. L'impact d'une dimension est
`poids normalisé × (valeur − prior)` : la **somme des impacts reconstitue l'écart entre le score et le score neutre du prior** (testé). Le bonus de
répétition, le « point le plus faible » et le crédit formation sont des facteurs à part entière.

## 8. Agrégation groupe / organisation

- Score = moyenne des employés **mesurés** pondérée par leur confiance + terme de queue `min(10, 0,25 × % d'employés ≥ 60)` (une minorité à risque reste visible).
- Confiance = confiance moyenne × √couverture ; plafonnée sous le seuil « fiable » si moins de 5 personnes sont mesurées.
- **Confidentialité des chiffres collectifs** (`api/src/risk/privacy-guard.ts`) : sous le seuil de personnes mesurées (3–50, 5 par défaut) **ni l'organisation ni un groupe** n'est affiché (« Données insuffisantes pour établir une mesure fiable »). Suppression complémentaire : un groupe est aussi masqué si, par différence avec un autre chiffre affiché (groupe emboîté, deux groupes qui reconstituent un troisième), il permettrait de retrouver moins de personnes que le seuil. Appliqué à la lecture, pour toutes les sorties (écrans, exports, assistant, tableau de bord, portefeuille partenaire). Limite : plusieurs chiffres sans lien entre eux, combinés à une connaissance externe de l'appartenance aux groupes, ne sont pas couverts.
- Distribution sur 5 niveaux (+ « non mesurés » séparés, jamais notés 0), dimensions agrégées, principaux moteurs de risque (impact moyen par personne mesurée).
- **Confidentialité** : un **groupe de moins de 5 employés mesurés n'est pas détaillé** (`suppressed`) — aucun score, distribution ni moteur.
- Pas de « département » en base : les **groupes** en tiennent lieu.

## 9. Interventions et réduction du risque

Une intervention est **dérivée** d'une affectation de formation (`risk_interventions`, synchronisée par le job ; le flux de formation n'est pas modifié).
Résultat = score « avant » (moteur rejoué à la date d'affectation) − score « après » (moteur rejoué à la fin + 30 j). Il n'est déclaré `SIGNIFICANT`
que si les deux confiances sont ≥ 40 **et** qu'au moins une simulation a été reçue après la formation ; sinon `INSUFFICIENT_DATA` (exclu du KPI).

## 10. Recommandations

Règles pures et explicables (`recommendations.ts`) : `NO_RECENT_DATA`, `EXPAND_MEASUREMENT`, `HIGH_CREDENTIAL_RISK`, `LOW_REPORTING_RATE`,
`REPEATED_PHISHING_FAILURE`, `TRAINING_NOT_COMPLETED`, `GOOD_PROGRESS`, `SUCCESSFUL_RETEST`. Chacune porte titre, description, **raison chiffrée**, priorité, action
et résultat attendu. Persistées au niveau org/groupe avec cycle de vie `OPEN → DISMISSED / RESOLVED` (une règle ignorée n'est pas re‑proposée avant 30 j).
Un seul clic isolé ne déclenche volontairement aucune recommandation individuelle. **Aucun LLM ne décide d'un score** ; l'IA pourra expliquer/recommander plus tard.

## 11. Versioning

Chaque snapshot, agrégat, recommandation et résultat porte `calculation_version` (`HRM_V1`). Les configurations sont immuables une fois publiées : modifier un poids,
un seuil ou une formule = nouvelle version (`HRM_V2`), les anciens scores restent interprétables. Le moteur n'a pas d'interface de configuration en V1.

## 12. Données, sécurité, exploitation

- **Tables** (`0015`) : `risk_snapshots` (1 ligne/employé/jour/version, upsert idempotent ; dimensions/facteurs en jsonb), `risk_aggregate_snapshots` (org ou groupe via FK nullable),
  `risk_recommendations`, `risk_interventions`, `risk_intervention_outcomes`, `risk_calculation_runs`. Toutes portent `organization_id`. Index ajoutés : `campaign_recipients(employee_id)`,
  `training_assignments(organization_id, employee_id)`, plus les index de lecture du HRM.
- **Multi‑tenant** : le tenant vient toujours de la session ; aucun endpoint n'accepte d'`organizationId` ni de score ; chaque requête est filtrée par organisation (IDOR → 404).
- **RBAC** : `risk.view` (agrégats ; ANALYST), `risk.individual.view` (individuels ; ADMIN/OWNER), `risk.manage` (recalcul, recommandations). Le payload agrégé est mis en cache complet puis **redacté côté serveur**.
- **Périmètre de groupe** (audit 2026-12-10, `api/src/risk/individual-access.ts`) : un membre limité à des groupes ne lit des lignes nominatives (liste, fiche, interventions, fuites) que pour ces groupes, et n'obtient jamais d'effectif exact et petit calculé sur toute l'organisation. Les repères d'interventions d'une courbe (organisation comme groupe) ne sont affichés que pour un jour porté par au moins le seuil de confidentialité de personnes.
- **Asynchrone** : jamais de calcul dans une requête HTTP. Files BullMQ `risk-calculation` (repli inline sans Redis), déclencheurs debouncés (campagne terminée, signalement, quiz), cron quotidien 03:15 (nécessaire : la décroissance change les scores sans nouvel événement), backfill hebdomadaire sur 26 semaines (`POST /admin/risk/backfill`).
- **Robustesse** : traitement par employé (`SUCCESS/FAILED/SKIPPED`), un échec n'arrête pas le tenant ; upserts idempotents ; runs concurrents inoffensifs.
- **Cache** : `risk:organization:{org}:…`, `risk:employee:{org}:{id}`, `risk:group:{org}:{id}` (TTL 300 s), toujours préfixés tenant, invalidés par préfixe (`SCAN`) en fin de calcul.
- **Audit** : `RISK_CALCULATION_COMPLETED`, `RISK_RECALCULATION_REQUESTED`, `RISK_BACKFILL_STARTED`, `RISK_RECOMMENDATION_DISMISSED`.
- **RGPD** : l'effacement d'un employé supprime ses snapshots et interventions (outcomes en cascade) ; les employés supprimés sont exclus des agrégats.

## 13. Limites connues

- Poids/priors non validés statistiquement : à recalibrer sur données réelles (nouvelle version).
- Un seul canal réel (e‑mail) : les dimensions pièces jointes / QR / SMS / voix sont modélisées mais non alimentées.
- La difficulté est déduite de `scenario_versions.difficulty` (EASY/MEDIUM/HARD) ; inconnue pour les campagnes sans scénario.
- Le retest est **dérivé** (première simulation après formation, ≤ 120 j) faute d'événement dédié.
- Les agrégats historiques (T‑30/T‑90) sont recalculés en mémoire : coût linéaire en nombre d'employés (à streamer au‑delà de ~100 000).
- Pas de benchmark externe (aucune base représentative) ; pas d'export PDF HRM ; le filtre « campagne » du dashboard n'est pas proposé (il nécessiterait un recalcul).
