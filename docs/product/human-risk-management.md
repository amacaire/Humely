# Human Risk Management — guide produit

## Objectif

Passer de « qui a cliqué ? » à : **où en est le risque comportemental, pourquoi, comment il évolue, sur quoi agir et si l'action a fonctionné.**

```
Mesurer → Comprendre → Intervenir → Retester → Mesurer à nouveau → Réduire le risque
```

## Promesse

Humely **mesure le risque humain collectivement ET individuellement**, pour **comprendre et accompagner** — pas pour surveiller ni sanctionner. Les personnes habilitées (`risk.individual.view`) peuvent consulter l'évaluation de chaque collaborateur ; chaque collaborateur n'est jamais réduit à un score (comportements, faits observés, progrès, actions d'accompagnement). Les chiffres collectifs ne s'affichent qu'au-dessus d'un seuil de personnes mesurées, et les consultations nominatives sont journalisées. Les évaluations ne justifient pas à elles seules une décision à l'égard d'une personne.

## Personas

- **Responsable sécurité / RSSI (OWNER, ADMIN)** : pilote le programme, accompagne les personnes, rend compte à la direction. Accède aux évaluations individuelles.
- **Analyste (ANALYST)** : suit la maturité, les comportements et les groupes. Ne voit **pas** les évaluations individuelles (permission `risk.individual.view` distincte) et ne peut pas les obtenir par l'API.
- **Direction** : lit la maturité, l'évolution et le « Rapport direction » (PDF/CSV agrégé, sans donnée individuelle).

Groupe de menu **Risque** : **Vue d'ensemble** (`/risk`), **Actions prioritaires** (`/risk/actions`), **Accompagnement individuel** (`/risk/employees` et `/risk/employees/[id]`, permission individuelle), **Groupes** (`/risk/groups` : synthèse en une phrase, comparaison classée sur l'échelle 0–100 avec repère de l'organisation, comportements à renforcer regroupés, groupes sans données à part avec la seule raison ; composants dans `web/src/components/risk/groups/`, logique pure dans `web/src/lib/risk-groups.ts`) et **Fuites de données** (`/risk/exposure`).

La vue d'ensemble répond en cinq secondes, dans cet ordre :

1. **Où en sommes-nous ?** — maturité /100 en trois bandes (**Solide** ≥ 75, **À pratiquer** 50–74, **À renforcer** < 50), fiabilité de la mesure. Maturité = 100 − indice de risque du modèle (HRM_V1, inchangé).
2. **Ça progresse ?** — un indicateur d'évolution (« en progression / stable / en recul / pas encore comparable ») et la courbe de maturité.
3. **Sur quels comportements ?** — quatre comportements : *Reconnaître les leurres*, *Protéger ses identifiants*, *Signaler les menaces*, *Se former et progresser*. Un comportement non mesuré est « Pas encore mesuré », jamais « mauvais ».
4. **Avec quelle couverture ?** — un seul bloc : personnes mesurées, limites de la mesure.
5. **Que faire ?** — trois premières actions (Programmes / formations / campagnes existants) et bouton **Rapport direction**.

Filtres : période (30 j / 90 j / 180 j / 1 an) et groupe.
Le bouton « Comment est calculée la maturité ? » ouvre le détail du modèle, généré depuis la configuration réelle.

## Lire correctement la mesure

- **Plus haut = mieux** pour la maturité et les comportements (0–100). L'indice de risque du modèle (plus bas = mieux) reste affiché sur l'accompagnement individuel avec cette mention.
- **Une mesure n'a de sens qu'avec sa fiabilité.**
- **0 ne veut pas dire « aucun risque »**, et **« pas assez de données » ≠ 0** : sans simulation, rien n'est affiché.
- Un seul clic n'est jamais interprété comme un risque élevé (lissage statistique + confiance faible).
- **Non stigmatisant** : vocabulaire d'accompagnement (« Accompagnement prioritaire / conseillé », « À suivre », « Sur la bonne voie »), faits observés (« a interagi avec le lien dans 2 simulations sur 4 »), pas de classement des « pires ».
- Les quatre comportements remplacent les sept anciennes compétences ; `attachment` et `socialEngineering` n'étaient alimentées par aucune donnée (retirées, poids renormalisés, notes identiques — vérifié sur 400 profils).

## Confidentialité et gouvernance

- **Seuil** (3–50, 5 par défaut) appliqué par le serveur à **l'organisation comme aux groupes**, à toutes les sorties (écrans, exports, assistant, tableau de bord, portefeuille partenaire) : en dessous, « Données insuffisantes pour établir une mesure fiable ».
- **Suppression complémentaire** (`api/src/risk/privacy-guard.ts`) : un groupe est masqué si, par différence avec un autre chiffre affiché (groupe emboîté, deux groupes qui reconstituent un troisième), il permettrait de retrouver moins de personnes que le seuil.
- **Journal d’audit** des consultations nominatives : `RISK_INDIVIDUAL_LIST_VIEWED`, `RISK_INDIVIDUAL_SCORE_VIEWED`, `RISK_INDIVIDUAL_INTERVENTIONS_VIEWED` (historique : route supprimée le 2026-12-10), `EXPOSURE_INDIVIDUAL_LIST_VIEWED` ; exports agrégés `RISK_REPORT_EXPORTED`. Aucune donnée sensible n'est stockée dans le journal.
- L'accès aux données individuelles est une permission distincte, désactivable par utilisateur. Les données d'un employé effacé (RGPD) sont supprimées, y compris ses scores.
- Limite connue : plusieurs chiffres sans lien entre eux, combinés à une connaissance externe de l'appartenance aux groupes, ne sont pas couverts.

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

## Action Center, combinaisons, effets observés, « Mon Cyber Health » (extension de HRM_V1)

Tout ce qui suit **se lit sur les sorties du modèle** : aucun score, aucune migration, aucune version de modèle nouvelle. `HRM_V1` et l'historique des snapshots restent strictement comparables. Le code est dans `api/src/risk/engine/insights.ts` et `cyber-health.ts` (moteur pur, testé), la configuration dans `RISK_INSIGHTS_V1`.

### Action Center (`GET /risk/action-center`)
Les recommandations existantes, regroupées par **constat** avec le **nombre de personnes** concernées (règles employé évaluées sur les derniers snapshots), une **bande de priorité** (Critique / Élevée / Moyenne / Faible), la raison chiffrée, l'effet attendu (jamais promis), la date de détection, le statut (ignorer / « résolues récemment ») et un lien « Voir les personnes » (`/risk/employees?rule=CODE`, résolu **côté serveur** ; la permission `risk.individual.view` est requise).

Priorité = `100 × gravité × (plancher + (1−plancher)·impact) × (… confiance) × (… portée)`, chaque facteur borné entre 0 et 1. Gravité : faible 0,25 · moyenne 0,5 · élevée 0,75 · critique 1. Impact : valeur de la dimension concernée chez les personnes touchées. Confiance : moyenne des confiances (aucune pénalité quand le constat est une absence de données). Portée : `ln(1+concernés) / ln(1+population)`. Les planchers (0,4 / 0,5 / 0,3) empêchent un facteur faible d'annuler les autres. Bandes : ≥ 60 critique, ≥ 40 élevée, ≥ 22 moyenne. Ties : l'ordre est stable (score puis code).
Confidentialité : un effectif qui désignerait quelques personnes (moins que le seuil, ou dont le reste de la population serait sous le seuil) n'est pas affiché, même avec la permission individuelle (la fiche nominative reste accessible via l'accompagnement individuel). La règle « EXPAND_MEASUREMENT » (peu de personnes testées) est un point de qualité des données, hors classement.

### Combinaisons de risque (3, documentées dans `COMBINATION_CATALOG`)
Une combinaison **n'ajoute aucun point** : elle signale une situation à traiter en priorité. Chacune a sa justification, ses données, sa limite et son action, affichées dans « Comment est calculé ce score ? ».
1. **Identifiants exposés de façon répétée** : saisie sur une page de connexion simulée + au moins 2 interactions sur 90 jours, confiance ≥ 40 % (le comportement le plus lourd du modèle, poids 45, qui se répète).
2. **Interactions sans signalement** : dimensions phishing ≥ 60 et signalement ≥ 70 sur au moins 3 simulations (aucun filet de détection). Seuils repris de `HRM_V1.recommendation`.
3. **Aucune formation terminée depuis la dernière interaction** (dernière interaction ≤ 90 jours, aucune formation terminée après elle).
Aucune règle « critique » automatique : la gravité d'une combinaison est celle du catalogue, jamais amplifiée par un cumul.

### Effets observés (remplace le simulateur « Et si ? », supprimé)
Le simulateur appliquait une moyenne à des personnes qui n'avaient pas suivi l'intervention : il a été retiré. À la place, l'Action Center et le rapport direction affichent les **effets observés** : pour les personnes ayant terminé une formation, nombre de cas, période, évolution moyenne de maturité (points), méthode et limites ; masqués sous le seuil de cas. Jamais une projection.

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
