# ARCHITECTURE_ABONNEMENTS_HUMELY : offres, droits, quotas, plafond d'effectif

Mis à jour le 2026-11-18 (Entreprise à prix affiché : voir `STRATEGIE_ENTREPRISE_HUMELY.md`) ; décisions du fondateur du 2026-11-08 appliquées. Décrit ce qui est **réellement implémenté** (code dans `api/src/commercial/`, `api/src/billing/`, `api/src/portfolio/`, migrations 0098 et 0099). Les décisions commerciales encore ouvertes sont dans `ELEMENTS_A_VALIDER_PAR_LE_FONDATEUR.md`.

## 1. Principe : une source de vérité, un seul calcul

| Question | Où se décide | Qui le lit |
|---|---|---|
| Quels prix, quelles tranches, quels planchers, quelle règle annuelle ? | `api/src/commercial/catalog.ts` (grilles de prix versionnées) | Moteur de prix → Stripe Checkout, page tarifaire, calculateur, relevé revendeur, administration |
| Que comprend chaque offre (modules, fonctions, quotas) ? | `catalog.ts` (`PLAN_ENTITLEMENTS`) | Résolveur de droits → chaque garde serveur, le menu, les pages |
| Que peut utiliser **cette** organisation, **maintenant** ? | `entitlements.ts` (fonction pure) alimentée par `EntitlementsService` | Modules, fonctions, plafond d'effectif, quotas, bandeaux |
| Combien de collaborateurs facturables ? | `seats.ts` (règle) + déclencheur SQL (application) | Interface, devis, relevé revendeur |

**Aucune duplication** : `catalog.ts`, `pricing-engine.ts`, `entitlements.ts` et `seats.ts` sont copiés **à l'identique** dans `web/src/lib/commercial/` par `api/scripts/sync-commercial.mjs` (`npm --prefix api run commercial:sync`). Un test Jest (`web-sync.spec.ts`) échoue si une copie est périmée. Le montant affiché sur le site et le montant demandé à Stripe sortent donc de **la même fonction** avec **les mêmes données**.

## 2. Le catalogue

- **Grilles de prix** (`PRICE_BOOKS`) : chaque grille liste, par offre, des tranches `{ upTo, unitCents }` et un plancher mensuel. Montants en **centimes entiers**. **Trois offres libre-service** (Essentiel, Pro, **Entreprise** depuis le 2026-11-18) ; chacune peut avoir son propre plafond de vente en ligne (`PlanPrice.maxSelfServeEmployees` : 2 000 pour Entreprise). Un **contrat** Entreprise (`billing_mode = CONTRACT`) reste possible et n'est jamais touché par la facturation en ligne. Les **revendeurs** ne facturent que `WHOLESALE_PLAN_IDS` (Essentiel, Pro). Le plan Académie a été **retiré** (décision du fondateur) : un identifiant d'offre inconnu n'enferme jamais.
- **`v1`** (active, **provisoire**) : les prix publiés avant ce chantier (2 € / 4 € par collaborateur et par mois, planchers 39 € / 79 €, une tranche) **+ Entreprise : 5 € plat, plancher 149 €, vente en ligne jusqu'à 2 000**.
- **`v2-proposed`** (brouillon, **non active**) : la grille graduée validée dans sa structure : Essentiel 2,00 / 1,70 / 1,40 € et Pro 4,00 / 3,40 / 2,80 € aux paliers 1-50, 51-200, 201-500 ; planchers 29 € / 59 € ; **libre-service jusqu'à 500 collaborateurs** (Essentiel, Pro), devis au-delà ; **Entreprise : 5,00 / 4,25 / 3,50 / 3,00 / 2,60 € aux paliers 1-50 / 51-200 / 201-500 / 501-1 000 / 1 001-2 000, plancher 149 €**. Elle ne s'applique que si `ACTIVE_PRICE_BOOK` passe à `'v2-proposed'`, **après la fiche de coût** (les montants sont provisoires).
- **Un client garde sa grille** : `organizations.subscription_catalog_version` mémorise la grille signée ; changer les prix ne retarife jamais un abonné existant.
- **Règles en configuration** (`COMMERCIAL_RULES`) : essai de 14 jours ; **grâce de 7 jours** après un échec de paiement ; **30 jours de consultation** après l'essai (`readOnlyDaysAfterTrial`) ; **50 destinataires par campagne** pendant l'essai ; proratisation d'un ajout ; moyens de paiement (carte, SEPA) ; **plancher appliqué au prix de gros** (oui) ; rappels de fin d'essai.
- **Fonctions prévues, dans aucune offre** (`PLANNED_FEATURES`) : Humely Vault et le SSO. Rien ne peut donc s'activer par accident ; le site les annonce avec les seules formulations autorisées (`AVAILABILITY`) : « Disponible à la commercialisation » ou « Bientôt ».

### Ce que fait chaque offre (matrice décidée et appliquée)

*Essentiel prouve, Pro pilote, Entreprise gouverne.*

| | Essentiel | Pro | Entreprise | Essai / historique |
|---|:-:|:-:|:-:|:-:|
| Simulation, Sensibilisation, gamification | ✓ | ✓ | ✓ | ✓ |
| Risque humain : **score global et tendance** (`RISK`) | ✓ | ✓ | ✓ | ✓ |
| Risque humain **détaillé** : actions, personnes, groupes, facteurs, simulateur, exports, fuites de données (`risk.detail`) | — | ✓ | ✓ | ✓ |
| Programmes automatiques, Cyber League | — | ✓ | ✓ | ✓ |
| Course Studio, synchronisation d'annuaire, archives de rapports, Password Health | — | ✓ | ✓ | ✓ |
| Sentinel (bêta ; vendu après validation) | — | ✓ | ✓ | ✓ |
| Assistant IA | 50 req./mois | 300 req./mois | **1 000 req./mois** (un contrat garde son quota illimité) | 300 req./mois |
| Rôles personnalisés | — | — | ✓ | ✓ |
| Export du journal d'audit en CSV (`audit.export`) | — | — | ✓ | ✓ |
| Humely Vault, SSO | dans aucune offre (prévus) | | | |

**Règle** : une fonction est refusée par le serveur à l'offre qui ne l'a pas (403 `FEATURE_NOT_INCLUDED`, avec l'offre qui l'inclut), y compris par appel direct, par tâche planifiée et par outil de l'assistant. Une exception traçable (§3.3) peut ouvrir une fonction à une organisation.

## 3. Les droits (entitlements)

### 3.1 Le résolveur (`entitlements.ts`, pur, testé)
Entrée : état commercial (offre, statut d'abonnement, essai, mode de facturation, offre assignée par un revendeur, état de l'organisation) + exceptions. Sortie : **phase**, accès oui/non, offre effective, modules, fonctions, origine de chaque droit (`plan`, `trial`, `grant:<id>`), plafond d'effectif, quotas, jours d'essai restants.

| Phase | Quand | Accès |
|---|---|---|
| `LEGACY` | Ni offre ni date d'essai (organisations antérieures à l'essai) | Ouvert, jamais expiré |
| `TRIAL` | Essai en cours | Ouvert, tout compris |
| `SUBSCRIBED` | Abonnement `active` ou `trialing` | Selon l'offre |
| `GRACE` | `past_due`, dans les **7 jours** de grâce à partir de la date de début de l'échec | Selon l'offre |
| `PARTNER_MANAGED` | Facturée en gros par un revendeur | Selon l'offre assignée |
| `CONTRACT` | Contrat Entreprise posé par l'équipe Humely | Jusqu'à la fin du contrat |
| `READ_ONLY` | Rien de payé : essai terminé, abonnement terminé, ou impayé après la grâce, depuis moins de **30 jours** | **Consultation seule** : lire et exporter ; toute création, tout lancement, tout envoi est refusé (402 `READ_ONLY`) |
| `EXPIRED` | Rien de payé, consultation terminée | **Fermé** (402) ; les données sont conservées |

Cas notables : une résiliation **en fin de période** laisse tout ouvert jusqu'à la fin ; un identifiant d'offre inconnu **n'enferme jamais** (pas assez d'information pour verrouiller) ; un échec de paiement **sans date de début enregistrée** n'obtient aucune grâce (le délai repartirait de « maintenant » à chaque lecture et ne finirait jamais).

### 3.2 Application côté serveur (points d'entrée vérifiés)
| Point d'entrée | Mécanisme |
|---|---|
| Toute route d'un module (`SIMULATOR`, `TRAINING`, `RISK`, `SENTINEL`) | `ModuleGuard` → `ModulesService.assertEnabled` → résolveur (`MODULE_NOT_INCLUDED_IN_PLAN` 403, `SUBSCRIPTION_REQUIRED` 402). **Les lectures (GET) passent en consultation seule ; les autres méthodes, les tâches de fond et les outils IA sont des actions** (402 `READ_ONLY`) |
| Fonctions payantes (`risk.detail`, `course.studio`, `directory.sync`, `reports.archive`, `password.health`, `roles.custom`) | `FeatureGuard` + `@RequireFeature` par route ; le score allégé d'Essentiel est une **liste blanche** (`risk/overview-lite.ts`) |
| Campagnes planifiées ou en file | `launchClaimedCampaign` et le worker re-vérifient le module : une campagne due après la fin du droit d'envoyer échoue avec la raison |
| Destinataires d'une campagne en essai | `CampaignsService.create` : 50 au plus (409 `TRIAL_RECIPIENT_LIMIT`) |
| Programmes automatiques | `FeatureGuard` + `@RequireFeature` sur le contrôleur ; **et** création, « Lancer maintenant » et **exécution planifiée** (tâche de fond) re-vérifient |
| Cyber League | Résolveur (`league`) à chaque lecture des réglages et des classements |
| Assistant IA et génération de modèles | `AiAssistantEnabledGuard` : interrupteur d'organisation → droit `ai.assistant` → **quota** |
| Outils IA appelés par l'assistant (risque, cours) | `assertEnabled` + droit de la fonction ; **le résultat d'un outil est filtré (`ai/model-payload-guard.ts`) avant d'être envoyé au modèle** : aucune donnée par personne, aucune adresse e-mail ne part chez le fournisseur |
| Ajout, import, restauration, réactivation d'un collaborateur, synchronisation Entra | **Déclencheur SQL** (§4), donc **tous** les chemins, présents et futurs |

Les droits sont relus **à chaque requête** (aucun cache au-delà de la requête) : une résiliation, une exception ou un changement d'offre agit à l'appel suivant, sans reconnexion.

### 3.3 Exceptions traçables (`entitlement_grants`, administration `/admin/commerce`)
Types : `MODULE`, `FONCTION`, `LIMITE` (`seats`), `QUOTA` (`ai.requests.DAY|MONTH`). Chaque exception a une **raison obligatoire**, un auteur, une origine (`ADMIN`, `BETA`, `CONTRACT`, `PARTNER`), une date de fin facultative et ne s'édite jamais : on révoque puis on accorde à nouveau. **Une exception ouvre ou relève, elle ne ferme ni n'abaisse jamais** (testé). Elle ne rouvre pas à elle seule une organisation dont l'accès est fermé. Le client voit seulement qu'un droit vient d'une exception, jamais la raison ni l'auteur. Chaque action est inscrite au **journal d'audit de la plateforme** (conservé 5 ans). La prolongation d'essai (1 à 90 jours, raison obligatoire, refusée à un abonné actif) et la mise sous contrat Entreprise (refusée si un abonnement Stripe est en cours) suivent le même modèle.

## 4. Plafond d'effectif

- **Définition du collaborateur facturable** (`seats.ts`, déclencheur SQL identique) : `status = 'ACTIVE'`, non archivé (`deleted_at IS NULL`), non effacé (adresse `@deleted.invalid`). Ne comptent pas : désactivés, archivés, effacés, membres de l'équipe d'administration (ce sont des comptes, pas des collaborateurs), comptes techniques (il n'y en a pas dans cette table), utilisateurs externes ou invités (les collaborateurs n'ont pas de compte).
- **Application : déclencheur PostgreSQL** (migration 0098), deux déclencheurs `AFTER` au niveau instruction avec tables de transition (insertion, mise à jour). Une organisation dont le total facturable dépasse `organizations.seat_limit` voit l'instruction refusée (SQLSTATE `HM402`, converti en **409 `SEAT_LIMIT_EXCEEDED`** avec la limite et le total). `seat_limit` NULL = pas de plafond.
- **Concurrence** : la ligne de l'organisation est verrouillée `FOR NO KEY UPDATE` (elle ne bloque pas les clés étrangères) : deux administrateurs qui ajoutent au même instant sont **sérialisés**, le second compte après la validation du premier. Vérifié : deux ajouts simultanés sur la dernière place → un seul passe ; dix insertions parallèles sur un plafond de 3 → exactement 3.
- **D'où vient la limite** : `EntitlementsService.sync()` la **matérialise** depuis le résolveur : effectif payé (abonnement), plafond posé par le revendeur (facturation de gros), plafond d'essai configuré, effectif du contrat, relevé par une exception. Elle est recalculée à chaque événement d'abonnement, à chaque exception, à chaque assignation revendeur et chaque nuit (exceptions expirées, essais terminés).
- **Messages** : l'import CSV est refusé **en entier, avant écriture**, avec le nombre de places manquantes ; la synchronisation Entra saute les personnes en trop, continue, et notifie le propriétaire.
- **Descente de plafond** : réduire l'effectif ne supprime personne ; les personnes en place restent, mais plus aucun ajout ni aucune réactivation n'est possible tant que le total dépasse.

## 5. Quotas (IA)

`quota_usage` : un compteur par organisation, quota, période (`DAY`/`MONTH`, fenêtres calendaires UTC) et fenêtre. `QuotaService.reserve` verrouille les compteurs (`SELECT … FOR UPDATE`, toujours dans le même ordre), vérifie puis incrémente **dans la même transaction** : deux requêtes simultanées ne prennent jamais la dernière unité (vérifié : 8 requêtes simultanées sur une limite de 3 → exactement 3 admises). Un refus ne change rien et répond **429 `QUOTA_EXCEEDED`** avec la période, la limite, l'usage et la date de renouvellement.

- Unité : une requête au modèle (message de chat, génération de modèle, optimisation de brief).
- **Quotas mensuels par offre (provisoires, à réviser avec le coût)** : Essentiel 50, Pro 300 ; l'essai est borné comme Pro ; Entreprise se négocie par exception. Au-delà : **blocage** (429 `QUOTA_EXCEEDED`) avec un message qui propose l'offre supérieure ; jamais de facturation automatique. En plus, un garde-fou technique quotidien de 200 requêtes protège la clé IA.
- Pendant la consultation seule, aucune requête IA n'est servie.
- Le modèle utilisé est aujourd'hui un modèle **gratuit** d'OpenRouter. Les outils de l'assistant ne renvoient que des agrégats, et un filtre de défense retire toute donnée personnelle avant l'envoi au fournisseur.
- Interface : panneau d'usage dans *Paramètres → Assistant IA* (usage, limites, proposition d'offre à 80 %).

## 6. Mode de facturation et revendeurs

`organizations.billing_mode` : `DIRECT` (son propre abonnement Stripe), `PARTNER` (un revendeur est facturé en gros ; détail dans `PROGRAMME_PARTENAIRES_HUMELY.md`), `CONTRACT` (contrat Entreprise). Les données de gros (offre assignée, plafond, prix de revente du revendeur) sont dans `partner_client_billing`, que **l'organisation cliente ne lit jamais**.

## 7. Notifications et e-mails commerciaux
- **Dans l'application** : `BILLING_ATTENTION` (échec de paiement), `TRIAL_ENDING` (J-3, J-1), `SEAT_LIMIT_REACHED`.
- **Par e-mail, envoyés par la plateforme** (jamais par le SMTP du client : `organizationId: null`), aux personnes qui peuvent gérer l'abonnement : l'**échec de paiement** (une fois par épisode, avec la date de fin d'accès) et la **séquence d'essai de cinq e-mails** (accueil, point à mi-parcours, J-3, J-1, fin d'essai ; au plus un e-mail par passage, une seule fois par étape, jamais pour un abonné). Idempotence : l'envoi est inscrit au journal (`TRIAL_EMAIL_*`, `BILLING_PAYMENT_FAILED_EMAILED`).
- Les textes sont des modules purs testés (`billing/billing-email.ts`, `trial-emails.ts`) ; le calendrier aussi (`trial-sequence.ts`).

## 8. Administration commerciale (`/admin/commerce`, équipe Humely seulement)
`PlatformAdminGuard` exige la session de la console d'administration : ni le propriétaire d'une organisation, ni la session SaaS du compte du personnel n'y accèdent (vérifié : 403). Consulter les organisations (phase, offre, effectif/limite, exceptions), le détail d'une organisation (droits résolus et leur origine, usage IA, identifiants Stripe, historique commercial), accorder/révoquer une exception, prolonger un essai, placer sous contrat ou revenir en direct, recalculer la limite, lancer la maintenance quotidienne, voir une synthèse dont le revenu récurrent est une **estimation** d'après le catalogue.

## 9. Migrations
- `0098_commercial_foundations` : colonnes d'`organizations` (`seat_limit`, `subscription_employees`, `subscription_cancel_at_period_end`, `subscription_catalog_version`, `past_due_since`, `billing_mode`), colonnes d'offre partenaire (`tier_basis`, `wholesale_enabled`), tables `entitlement_grants`, `quota_usage`, `partner_client_billing`, `partner_statements`, fonctions et déclencheurs d'effectif. **Purement additive**, valeurs par défaut sûres : aucune donnée existante modifiée.
- `0099_commercial_notification_types` : trois valeurs d'énumération de notification.
- `0100_pending_subscription_change` : cinq colonnes **additives** d'`organizations` décrivant un changement programmé au renouvellement (identifiant de l'échéancier Stripe, offre, effectif, périodicité, date d'effet).
- Retour arrière : supprimer les déclencheurs `employees_seat_limit_*`, les fonctions `hm_*`, puis les tables et colonnes ci-dessus ; PostgreSQL ne retire pas une valeur d'énumération (elle reste, inutilisée). Une **sauvegarde complète** de la base de dev a été faite avant la première migration.

## 10. Sentinel : bêta contrôlée (voir `docs/integrations/sentinel-validation.md`)
`BETA_MODULES` du catalogue contient `SENTINEL` : le droit reste porté par l'offre (état actuel), mais l'interface l'étiquette « Bêta » (menu et bandeau sur chaque page) et le dit sans détour. Passer à une bêta **sur invitation** = retirer `SENTINEL` des listes de modules des offres : l'équipe l'ouvre alors organisation par organisation par une exception `BETA` (mécanisme déjà en place et testé).
