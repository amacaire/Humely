# Human Risk Management — guide produit

## Objectif

Passer de « qui a cliqué ? » à : **où en est le risque comportemental, pourquoi, comment il évolue, sur quoi agir et si l'action a fonctionné.**

```
Mesurer → Comprendre → Intervenir → Retester → Mesurer à nouveau → Réduire le risque
```

## Personas

- **Responsable sécurité / RSSI (OWNER, ADMIN)** : pilote le programme, décide des interventions, rend compte à la direction. Accède aux scores individuels.
- **Analyste (ANALYST)** : suit les tendances et les groupes. Ne voit **pas** les scores individuels (permission `risk.individual.view`).
- **Direction** : lit le résumé exécutif, la tendance et la réduction du risque.

## Le tableau de bord « Risque humain » (`/risk`) et ses pages

La section a **son propre groupe dans le menu**, découpé par question pour qu'aucune page ne porte tout : **Vue d'ensemble** (`/risk`, ci-dessous), **Actions prioritaires** (`/risk/actions`), **Personnes à suivre** (`/risk/employees`, permission individuelle), **Groupes** (`/risk/groups`) et **Fuites de données** (`/risk/exposure`). La vue d'ensemble garde un résumé des actions (comptes par priorité et les trois premières) avec un lien vers la page complète.

Il répond en cinq secondes aux cinq questions, dans cet ordre de lecture :

1. **Où en sommes‑nous ?** — score /100, niveau (icône + texte + couleur), confiance.
2. **Ça monte ou ça baisse ?** — écart sur la période et sur 30 jours, tendance, momentum.
3. **Pourquoi ?** — « Ce qui pèse sur le risque » et « Ce qui s'améliore » (contributions en points).
4. **Qui / quels groupes ?** — distribution (cliquable), tableau des groupes, « employés nécessitant une attention » (classés par priorité d'intervention, pas par risque brut).
5. **Que faire ?** — actions recommandées, chacune avec sa raison chiffrée et le résultat attendu.

Filtres : période (30 j / 90 j / 180 j / 1 an) et groupe. Ils agissent sur des **agrégats précalculés** : aucun recalcul à la volée.
Le bouton « Comment est calculé ce score ? » ouvre le détail du modèle, généré depuis la configuration réelle.

## Lire correctement un score

- **Plus bas = mieux.** (Le « score de sensibilisation » historique, lui, est plus haut = mieux.)
- **Un score n'a de sens qu'avec sa confiance.** Un 68 avec 21 % de confiance signifie « élevé, mais données insuffisantes ».
- **0 ne veut pas dire « aucun risque »** : aucun comportement à risque *observé*.
- **« Pas assez de données » ≠ 0** : sans simulation, aucun score n'est affiché.
- Un seul clic n'est jamais interprété comme un risque élevé (lissage statistique + confiance faible).
- **Non stigmatisant** : le vocabulaire est « risque observé », « à renforcer », « en amélioration » ; l'interface ne propose ni classement des « pires » employés ni gamification côté admin.

## Confidentialité

Les scores reposent sur les comportements observés dans les simulations et formations autorisées. Les groupes de moins de 5 personnes mesurées ne sont pas détaillés. Les données d'un employé effacé (RGPD) sont supprimées, y compris ses scores.
L'accès aux données individuelles est une permission distincte, désactivable par utilisateur.

## Interventions et retest

Une formation assignée devient une **intervention**. Une fois terminée, le produit attend 30 jours et compare le risque avant/après. Le résultat n'est publié comme « réduction mesurée » que si les données sont suffisantes
(confiance ≥ 40 des deux côtés et au moins une simulation reçue après la formation). Le retest est déduit de la première simulation reçue après la formation.

## Recommandations

Générées par des règles déterministes (aucune IA en V1). Chaque recommandation indique son **pourquoi** (chiffres réels) et son **résultat attendu**, avec un bouton d'action (créer une formation, lancer une campagne…).
Une recommandation ignorée n'est pas re‑proposée avant 30 jours ; une règle qui ne se déclenche plus est marquée « résolue ».

## Exploitation

- Mise à jour automatique : campagne terminée, signalement, quiz terminé (avec regroupement des rafales), et **recalcul quotidien** à 03:15 (la décroissance temporelle fait évoluer les scores même sans nouvel événement).
- Recalcul manuel : bouton « Recalculer » (permission `risk.manage`, limité à 3/minute, audité).
- Backfill historique : `POST /api/v1/admin/risk/backfill` (équipe Humely) — hebdomadaire sur 26 semaines, idempotent.
- Suivi : `GET /api/v1/admin/risk/runs?organizationId=…` (durée, employés traités / en échec / sans donnée).

## Action Center, combinaisons, simulateur, « Mon Cyber Health » (extension de HRM_V1)

Tout ce qui suit **se lit sur les sorties du modèle** : aucun score, aucune migration, aucune version de modèle nouvelle. `HRM_V1` et l'historique des snapshots restent strictement comparables. Le code est dans `api/src/risk/engine/insights.ts` et `cyber-health.ts` (moteur pur, testé), la configuration dans `RISK_INSIGHTS_V1`.

### Action Center (`GET /risk/action-center`)
Les recommandations existantes, regroupées par **constat** avec le **nombre de personnes** concernées (règles employé évaluées sur les derniers snapshots), une **bande de priorité** (Critique / Élevée / Moyenne / Faible), la raison chiffrée, l'effet attendu (jamais promis), la date de détection, le statut (ignorer / « résolues récemment ») et un lien « Voir les personnes » (`/risk/employees?rule=CODE`, résolu **côté serveur** ; la permission `risk.individual.view` est requise).

Priorité = `100 × gravité × (plancher + (1−plancher)·impact) × (… confiance) × (… portée)`, chaque facteur borné entre 0 et 1. Gravité : faible 0,25 · moyenne 0,5 · élevée 0,75 · critique 1. Impact : valeur de la dimension concernée chez les personnes touchées. Confiance : moyenne des confiances (aucune pénalité quand le constat est une absence de données). Portée : `ln(1+concernés) / ln(1+population)`. Les planchers (0,4 / 0,5 / 0,3) empêchent un facteur faible d'annuler les autres. Bandes : ≥ 60 critique, ≥ 40 élevée, ≥ 22 moyenne. Ties : l'ordre est stable (score puis code).
Confidentialité : sans la permission individuelle, un effectif de moins de 5 personnes est affiché « Moins de 5 personnes » (un « 2 » pointerait quelqu'un).

### Combinaisons de risque (3, documentées dans `COMBINATION_CATALOG`)
Une combinaison **n'ajoute aucun point** : elle signale une situation à traiter en priorité. Chacune a sa justification, ses données, sa limite et son action, affichées dans « Comment est calculé ce score ? ».
1. **Identifiants exposés de façon répétée** : saisie sur une page de connexion simulée + au moins 2 interactions sur 90 jours, confiance ≥ 40 % (le comportement le plus lourd du modèle, poids 45, qui se répète).
2. **Interactions sans signalement** : dimensions phishing ≥ 60 et signalement ≥ 70 sur au moins 3 simulations (aucun filet de détection). Seuils repris de `HRM_V1.recommendation`.
3. **Aucune formation terminée depuis la dernière interaction** (dernière interaction ≤ 90 jours, aucune formation terminée après elle).
Aucune règle « critique » automatique : la gravité d'une combinaison est celle du catalogue, jamais amplifiée par un cumul.

### Simulateur « Et si ? » (`GET /risk/simulator`, `POST /risk/simulate`)
Relance le **même moteur pur** puis le **même agrégateur** sur des signaux modifiés, et compare avec les mêmes personnes recalculées aujourd'hui sans changement (le temps écoulé depuis le dernier snapshot n'est jamais crédité à l'action). Deux scénarios :
- **Terminer les formations en attente** : les assignations ouvertes deviennent terminées (signal marqué `hypothetical`, jamais persisté). Le modèle recalcule ce qu'il sait calculer (engagement + crédit de complétion) ; les dimensions de comportement ne bougent pas.
- **Former les N personnes prioritaires** : appliqué **uniquement** avec la réduction moyenne **mesurée chez l'organisation** (résultats d'interventions significatifs), et seulement si au moins 5 interventions sont mesurées ; sinon « Estimation indisponible » et aucun effet n'est supposé.
Toujours affiché comme « Estimation du modèle » avec une mention de non-garantie. Entrées validées (aucune organisation, aucun score, `trainPriorityPeople` ≤ 200), 10 requêtes/minute.

### Profil individuel
Ajoute les **combinaisons** de la personne et « **Ce qui a fait bouger la courbe** » : les plus grandes variations entre deux snapshots avec les événements datés dans l'intervalle. C'est une corrélation dans le temps, pas une part de responsabilité calculée ; sans événement, le texte l'indique (« le score évolue parce que les événements plus anciens pèsent de moins en moins »).

### « Mon Cyber Health » (`/health/:token`, `GET /public/health/:token`)
La page personnelle de l'employé, par le même lien secret que la Cyber League (les employés n'ont pas de compte). **Volontairement plus pauvre que la vue admin** : une étape en mots (Bilan à venir / Premiers résultats / À consolider ensemble / Réflexes en progression / Réflexes solides), une trajectoire (jamais « en dégradation »), des points forts issus de compteurs réels, jusqu'à 3 prochaines étapes formulées comme des habitudes à prendre, les formations à terminer. **Aucun score, niveau, dimension, comparaison ni liste d'erreurs** ; les codes renvoyés sont neutres (un nom de règle interne dirait ce que l'organisation surveille). Réglage `cyberHealth` (activé par défaut, indépendant de la Cyber League) dans les réglages de la Cyber League.

### Exposition aux fuites de données (`/risk/exposure`, `api/src/exposure/`)
Détecte les collaborateurs dont l'adresse e-mail apparaît dans une **fuite de données publique**, via **HackMyIP** (`GET https://hackmyip.com/api/breach?email=…`, un habillage de la base XposedOrNot ; gratuit, sans clé, limité à 60–100 requêtes/minute, sans SLA). **Séparé du score de risque** : ces résultats n'entrent pas dans `HRM_V1` (les y ajouter — dimension « Exposure » — serait une décision `HRM_V2`).

**Consentement (opt-in, désactivé par défaut).** Activer envoie l'adresse de chaque collaborateur actif à un tiers : c'est un transfert de données personnelles. L'activation exige `organization.settings.manage` **et** une case de confirmation explicite (« l'organisation a informé ses collaborateurs… ») ; l'API refuse (400) sans `acknowledgeTransfer: true`. Le réglage est accessible depuis **Configuration → Modules → Fuites de données** (`/settings/exposure`) comme depuis `/risk/exposure` : même consentement, même suppression des résultats à la désactivation. Qui et quand sont enregistrés (`organizations.exposure_settings`) et audités (`EXPOSURE_MONITORING_ENABLED/DISABLED`). Un indicateur `enabled` sans confirmation enregistrée n'est pas activé. Limite à connaître : l'adresse voyage dans l'URL de la requête (c'est ainsi que l'API est faite) et peut figurer dans les journaux du prestataire — à mentionner dans l'information aux salariés (et au CSE / dans l'AIPD).

**Ce qui est conservé** (`employee_exposure_checks`, migration `0033`) : par personne, l'empreinte SHA-256 de l'adresse (pour détecter un changement, l'adresse n'est pas stockée), le nombre de fuites, un niveau, la présence d'un mot de passe en clair, 20 noms de services au plus. Renouvelé tous les 30 jours. **Supprimé** à la désactivation (tous les résultats), à l'effacement RGPD d'un employé, et avec l'organisation. Le code ne journalise jamais une adresse, une réponse ou un nom de service.

**Fiabilité.** Seule une réponse `status: "checked"` avec un nombre de fuites numérique est un résultat. Un 503, un corps `unavailable`, un compteur `null`, un corps malformé ou un délai dépassé = **INDISPONIBLE, jamais « aucune fuite »** (l'interface le dit : ces personnes ne sont pas comptées comme « sans fuite »). Un 429 ralentit, un 400 (adresse refusée) n'est jamais réessayé, et seules les adresses bien formées sont envoyées.

**Scan.** Tranches de 25 personnes espacées de 1,7 s (≈ 35 requêtes/minute, sous la limite), file BullMQ dédiée à concurrence 1 (la limite est globale), reprise automatique : chaque tranche recalcule « qui est à faire » depuis la table, se replanifie tant qu'il reste des personnes, et se met en pause 30 minutes après 4 échecs consécutifs (fournisseur en panne). Une personne en échec est retentée après 60 minutes. Cron quotidien 04:10 pour les nouveaux collaborateurs et les résultats de plus de 30 jours. Une organisation de 2 600 collaborateurs demande donc plus d'une heure pour le premier passage : la page affiche l'avancement.

**Confidentialité de l'affichage.** La liste nominative (`GET /exposure/employees`) exige `risk.individual.view` ; elle ne renvoie ni adresse ni empreinte. Sans cette permission, un effectif de moins de 5 personnes est masqué. Le ton est celui du reste du produit : une fuite vient d'un service tiers, ce n'est pas une faute. L'Action Center reçoit un item « Demander de renouveler les mots de passe exposés » (`BREACHED_ACCOUNTS`, agrégat seulement).

**Extensibilité.** Le service ne dépend que de l'interface `BreachProvider` : ajouter Have I Been Pwned ou un flux payant est une nouvelle classe.

**Tests.** `hackmyip.spec.ts` (lecture des réponses, jamais de zéro rassurant, consentement, planification) ; `smoke.mjs` → `testBreachMonitoring`, contre un **faux serveur local** (`test/mock-breach-server.mjs`, donnée de test isolée) pour n'envoyer aucune adresse à un vrai prestataire : lancer le mock, démarrer l'API avec `BREACH_API_BASE_URL=http://127.0.0.1:4599 EXPOSURE_SPACING_MS=50`, puis `BREACH_MOCK_URL=http://127.0.0.1:4599 node test/smoke.mjs` (sans `BREACH_MOCK_URL`, ce test est ignoré).

### Ce qui n'est PAS fait, et pourquoi
- **Password Health comme signal individuel** : `password_health_events` n'a aucun `employee_id` (anonyme par conception) et la force du mot de passe saisi sur une page simulée est effacée par le RGPD. L'individualiser irait contre le design de vie privée.
- **Statut du compte** : un annuaire, pas un comportement.
- **Vrais signalements (`real_phishing_reports`) comme signal** : c'est un vrai comportement positif inutilisé par le score, mais l'ajouter change le score des organisations concernées. C'est une décision `HRM_V2` (nouvelle version, double calcul ou re-basalisation de l'historique) : **à valider avant implémentation**.
- **Récompense de Cyber League pour une baisse de risque** : non construite dans ce lot (retirée du périmètre) ; si elle l'est, elle ne devra jamais récompenser une baisse due au decay ou à l'absence de données.
- Exposition aux fuites : côté employé (page « Mon Cyber Health »), non affichée volontairement : révéler une exposition à quiconque détient le lien serait plus risqué qu'utile.
- Lot B (Microsoft 365 / Entra) : non démarré, en attente des prérequis (application Entra, licences, position CSE/AIPD).

## Évolutions prévues

Configuration éditable (versionnée), signaux pièces jointes / QR / SMS / voix, alimentation des campagnes récurrentes par le score (règles d'automatisation), couche IA d'explication et de personnalisation
(le score numérique restera déterministe), benchmarks sectoriels (uniquement sur base représentative), section HRM dans l'export PDF.
