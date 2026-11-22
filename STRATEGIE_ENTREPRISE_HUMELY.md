# STRATEGIE_ENTREPRISE_HUMELY : l'offre Entreprise passe de « sur devis » à « prix affiché »

Rédigé le 2026-11-18. Rien n'est commité. Ce document dit **ce qui a été décidé, pourquoi, ce qui est vérifié et ce qui est une hypothèse**. Le fonctionnement technique est dans `ARCHITECTURE_ABONNEMENTS_HUMELY.md` et `FACTURATION_HUMELY.md` (mis à jour), les tests dans `TESTS_COMMERCIAUX_HUMELY.md`.

Légende : **[V]** vérifié dans le code ou par un test exécuté ; **[H]** hypothèse (aucune donnée de marché ou de coût réel dans le dépôt).

## 1. Audit de l'ancien modèle

| Constat **[V]** | Conséquence |
|---|---|
| Entreprise n'existait que comme **contrat posé par l'équipe** (`billing_mode = CONTRACT`, console `/admin/commerce`) ; l'achat en ligne était refusé (`BILLED_BY_CONTRACT`) | Aucun prospect ne pouvait l'acheter ni connaître son prix |
| Essentiel et Pro : prix **par collaborateur et par mois**, plancher, annuel = 10 mois, calculés par **un seul moteur** (`pricing-engine.ts`) copié à l'identique sur le site et appelé pour Stripe | Le bon chemin existait : il fallait y brancher Entreprise, pas inventer un second calcul |
| Grille active `v1` : 2 € / 4 €, planchers 39 € / 79 €, **prix plat** jusqu'à 10 000 collaborateurs. Grille `v2-proposed` (graduée, plafond de 500) en brouillon, **non activée** (fiche de coût attendue) | Entreprise devait exister dans **les deux** grilles et rester cohérent avec chacune |
| Droits réellement distincts d'Entreprise : **un seul**, les rôles personnalisés. Le reste = « tout Pro » | La différenciation était mince : à compléter sans inventer |
| Quota IA Entreprise : « sur mesure » (illimité, garde-fou quotidien de 200) | Illimité sur une offre achetable par tous = coût non borné |
| L'ensemble « Entreprise » de la page tarifs : un encart « sur devis », une FAQ, un bouton « Demander un devis » | À remplacer par une vraie carte, un vrai comparatif |
| Le journal d'audit existe pour toutes les offres, **sans export** | Un export est un besoin réel de conformité (roadmap `STRATEGIE_OFFRES…` §5.4) |

## 2. Modèles de prix étudiés

| Modèle | Verdict |
|---|---|
| **A. Proportionnel pur** (un prix par collaborateur, sans plancher) | Écarté : un petit effectif ne couvre pas le coût d'une offre premium (support, mise en route) |
| **B. Paliers complets** (un prix par tranche d'effectif, pour toute l'organisation) | Écarté : sauts de prix absurdes (le 51ᵉ collaborateur ferait baisser ou exploser la facture) ; déjà écarté pour les deux autres offres |
| **C. Utilisateurs + options à la carte** | Écarté : « une grille incompréhensible avec une accumulation de suppléments ». Les fonctions d'Entreprise sont **incluses**, pas vendues séparément |
| **D. Gradué + plancher + annuel = 10 mois** (le modèle d'Essentiel et de Pro) | **Retenu** : même logique, même moteur, même code de facturation ; ajouter un collaborateur ne baisse jamais la facture (testé de 1 à 10 000) ; évolue sans rupture quand l'effectif change |

**Critères** : simplicité (un client comprend « 5 € par collaborateur ») ; cohérence (identique à Essentiel et Pro) ; prévisibilité (annuel = 10 mois) ; maintenabilité (aucun second moteur) ; évolutivité (hausse immédiate, baisse au renouvellement, déjà en place).

## 3. La grille

**Hors taxes. Montants provisoires comme tout le reste de la grille [H].** Source unique : `api/src/commercial/catalog.ts`.

| | Essentiel (inchangé) | Pro (inchangé) | **Entreprise** |
|---|---|---|---|
| **Grille active `v1`** (prix plat) | 2,00 € · plancher 39 € | 4,00 € · plancher 79 € | **5,00 € · plancher 149 €** |
| **Grille `v2-proposed`** (graduée, non activée) | 2,00 / 1,70 / 1,40 € (1-50 / 51-200 / 201-500) · 29 € | 4,00 / 3,40 / 2,80 € · 59 € | **5,00 / 4,25 / 3,50 / 3,00 / 2,60 €** (1-50 / 51-200 / 201-500 / 501-1 000 / 1 001-2 000) · **149 €** |
| Vente en ligne jusqu'à | 10 000 (`v1`) · 500 (`v2`) | 10 000 (`v1`) · 500 (`v2`) | **2 000** (les deux grilles) ; **devis au-delà** |
| Annuel | 10 mois facturés pour 12 | idem | idem |
| Assistant IA | 50 / mois | 300 / mois | **1 000 / mois** |

Exemples (mensuel, `v1`) : 50 collaborateurs → 100 € / 200 € / **250 €** ; 100 → 200 € / 400 € / **500 €** ; 500 → 1 000 € / 2 000 € / **2 500 €** ; 2 000 → 4 000 € / 8 000 € / **10 000 €**. En annuel, ×10 : 100 collaborateurs Entreprise = **5 000 €** par an (économie : 1 000 €). Sous `v2-proposed`, 100 collaborateurs = 462,50 € (Pro 370 €), 500 = 1 937,50 € (Pro 1 550 €), 2 000 = 6 037,50 € (3,02 € en moyenne).

### Pourquoi ces montants
- **Entreprise = Pro + 25 % [H]**, exactement, sur chaque tranche commune (5,00 contre 4,00 ; 4,25 contre 3,40 ; 3,50 contre 2,80). C'est un écart **lisible** (« 1 € de plus par collaborateur ») et **prouvé par un test** : Entreprise coûte au moins 25 % de plus que Pro à **chaque** effectif où Pro est vendu en ligne, dans les deux grilles. Un client ne peut donc jamais payer Entreprise moins cher que Pro, et la hausse n'est pas arbitraire.
- **Pourquoi 25 % et pas 50 % ou 100 %.** Ce qu'Entreprise ajoute **aujourd'hui** est réel mais étroit (§4). Un doublement du prix ne serait pas défendable face à cette liste ; 25 % l'est, et il laisse de la marge pour monter l'écart **quand SSO et d'autres fonctions existeront**. Ordre de grandeur du marché : les éditeurs de sensibilisation facturent généralement leur palier haut nettement au-dessus du palier moyen **[H : non vérifié dans ce dépôt, aucune source citée]**.
- **Plancher 149 € [H]** : ce que coûtent 30 collaborateurs à 5 €. Une équipe de 8 personnes qui veut les rôles sur mesure paie 149 € et non 40 € : le plancher évite que le palier haut soit pris pour de mauvaises raisons, sans l'interdire.
- **Plafond de vente en ligne de 2 000 [H]** : au-delà, la conversation porte sur le volume, le contrat, plusieurs entités ; un prix plat « au carnet » n'aurait pas de sens et sous-évaluerait la négociation. Le devis reste donc **réel** mais **réservé à ce qui sort du cadre**.
- **Dégressivité sous `v2-proposed` (3,00 puis 2,60 €)** : prolonge la logique d'Essentiel/Pro. Le coût variable de travail est de 0,15 à 0,50 € par collaborateur **[H, `STRATEGIE_OFFRES…` §6.4, hors support]** : même à 2,60 € la marge brute sur coûts variables reste très élevée, mais **ce n'est pas la rentabilité** (ni support, ni hébergement fixe, ni développement). **La fiche de coût reste le préalable à toute activation.**
- **Annuel identique** (2 mois offerts) : aucune raison de créer une règle spéciale ; un client change d'offre sans changer de règle.

### Cohérence entre les trois offres
Progression ×2 entre Essentiel et Pro (inchangée), ×1,25 entre Pro et Entreprise : la marche vers Entreprise est **volontairement plus basse**, parce qu'elle vend de la gouvernance et non de la productivité. À 100 collaborateurs : 200 € → 400 € → 500 €.

## 4. Ce que contient Entreprise (uniquement ce qui existe)

Règle : **rien n'est retiré d'un client existant ; rien n'est annoncé qui ne fonctionne pas.**

| Fonction | Essentiel | Pro | Entreprise | Réalité **[V]** |
|---|:-:|:-:|:-:|---|
| Tout ce qu'inclut Pro | | ✓ | ✓ | catalogue |
| Rôles personnalisés et permissions fines | — | — | ✓ | garde serveur `roles.custom` (déjà en place) |
| **Export du journal d'audit en CSV** | — | — | ✓ | **nouveau** : `GET /audit-log/export.csv` derrière `audit.export` ; chaque export est lui-même journalisé ; jamais les entrées d'une autre organisation ; 50 000 lignes au plus |
| Assistant IA | 50 | 300 | **1 000 / mois** | quota atomique existant |
| Authentification unique (SSO) | — | — | **« Bientôt »** | **n'existe pas** : formulation autorisée uniquement (`AVAILABILITY.soon`), aucune coche |
| Humely Sentinel | — | « Disponible à la commercialisation » | idem | inchangé |

**Arbitrages**
- **Aucune fonction déplacée de Pro vers Entreprise.** Sentinel, la synchronisation d'annuaire ou les archives auraient « justifié » un prix plus élevé, mais les retirer à Pro casserait une décision du fondateur et la promesse faite aux acheteurs de Pro. Le premier critère était de ne rien casser.
- **Pas de fonctions inventées.** Un seul ajout fonctionnel (l'export d'audit) : petit, utile à un auditeur ou à un DPO, vérifiable. Ce n'est **pas** un argument qui justifie, seul, un tarif premium.
- **MFA jamais réservée à un palier** (décision d'audit : faire payer la sécurité de base nuit à un éditeur de cybersécurité) : inchangé.
- **À ne pas promettre** : le SLA, un support prioritaire, un gestionnaire de compte, une console multi-entités pour filiales, un DPA : aucun n'est construit ou formalisé.

**Critique sans ménagement.** La différenciation d'Entreprise est **aujourd'hui honnête mais mince** : gouvernance (rôles, export d'audit), volume IA, SSO annoncé. Elle justifie un surcoût de l'ordre de 25 %, pas davantage. Pour monter l'écart, il faut **construire** : SSO (bloquant déjà identifié avant toute vente), historique d'audit plus long ou réglable, console multi-entités pour groupes, support formalisé. Chaque ajout se branche en une ligne dans `PLAN_ENTITLEMENTS` ; le prix peut alors monter par une nouvelle grille (les abonnés gardent la leur).

## 5. Cas particuliers : ce qui se passe, et c'est testé

| Situation | Comportement |
|---|---|
| **Souscrire** | `POST /billing/checkout` : prix calculé côté serveur par le moteur, jamais envoyé par le navigateur (un champ de prix est rejeté). Entreprise : 1 à 2 000 collaborateurs ; au-delà 409 `QUOTE_REQUIRED` avec le plafond |
| **Ajouter des collaborateurs** | Plafond d'effectif appliqué par la base (inchangé) ; hausse **immédiate au prorata**, montant montré avant |
| **Dépasser le quota** | Ajout refusé (409 `SEAT_LIMIT_EXCEEDED`) avec la marche à suivre ; rien n'est facturé automatiquement |
| **Réduire l'effectif** | Au **renouvellement**, sans avoir ; droits et plafond conservés jusque-là |
| **Pro → Entreprise** (même effectif) | **Immédiat**, prorata ; les fonctions d'Entreprise s'ouvrent tout de suite |
| **Entreprise → Pro** | **Au renouvellement** : Entreprise et son export restent ouverts jusque-là |
| **Pro → Entreprise en réduisant l'effectif**, ou **Entreprise → Pro en l'augmentant** | **Refusé avec explication** (`MIXED_CHANGE`) : une même date ne peut servir à la fois l'ouverture immédiate des droits et la baisse attendue (ou l'inverse). On change d'abord l'offre, puis l'effectif. *Choix de prudence : plutôt qu'un avoir implicite, contraire à la règle « aucun avoir sur une période commencée ».* |
| **Annuel → mensuel en montant d'offre** | Idem : refusé (c'est une baisse déguisée) |
| **Paiement échoué** | Inchangé : e-mail, 7 jours de grâce, puis consultation seule 30 jours |
| **Résiliation** | Fin de période, comme les autres offres |
| **Revendeur** | Ne peut **pas** facturer Entreprise en gros (aucune valeur de garde-fou de marge, aucune remise décidée) : 400 ; un client de revendeur qui veut Entreprise = un contrat |

## 6. Clients Entreprise existants : aucune migration automatique

- Un contrat Entreprise (`billing_mode = CONTRACT`) **n'est pas converti** : même offre, même plafond (l'effectif du contrat), même date de fin, mêmes droits. **Son quota IA illimité est conservé** (`CONTRACT_QUOTAS`) : le plan publié a 1 000 par mois, le contrat garde ce qu'il avait. Il **gagne** l'export d'audit (ajout, rien de retiré). **[V par test de bout en bout]**
- Il ne peut toujours pas souscrire en ligne (`BILLED_BY_CONTRACT`) : pas de double facturation.
- Passer au prix affiché est **un acte volontaire de l'équipe** : « retour en facturation directe » dans `/admin/commerce`, puis le client souscrit lui-même. Rien ne se fait sans décision explicite.
- Les abonnements Stripe d'Essentiel et de Pro **ne sont pas touchés** : chacun garde la grille signée (`subscription_catalog_version`). Ajouter Entreprise à la grille `v1` ne change rien pour eux **[V]**.
- Les migrations de base : **aucune** (le catalogue est du code, le plan est déjà une chaîne dans `subscription_plan`).

## 7. Ce qui n'est pas fait, ou pas prouvé

| Sujet | État |
|---|---|
| **Stripe réel** | Tout est vérifié contre le **faux Stripe**. Les montants (dont 149 € et 5 000 € annuels) sont envoyés à Stripe sous la même forme que Pro ; le comportement réel (SEPA pour un montant de plusieurs milliers d'euros, factures, échéancier Pro↔Entreprise, métadonnées de phase) est **à vérifier en mode test Stripe** avant toute vente. Rien de nouveau à configurer chez Stripe : les prix sont dynamiques |
| **Montants** | Provisoires. **Fiche de coût** attendue, comme pour les deux autres offres ; la prime de 25 % est une hypothèse à tester (entretiens, essais) |
| **SSO** | Non construit ; reste « Bientôt » |
| **Rapports de progression sur la durée** | Toujours annoncés en Pro **sans fonction dédiée** (point déjà ouvert) ; Entreprise « inclut tout Pro », donc le même défaut s'y propage |
| **Console d'administration (Docker)** | À reconstruire pour afficher « Entreprise » dans la liste des demandes d'offre |
| **Grille `v2-proposed`** | Entreprise y est tarifé et testé, mais la grille reste **non activée** |
| **Suite e2e Playwright** | Non relancée |

## 8. Auto-évaluation

Voir le message de fin de mission (notes argumentées). Les points faibles identifiés : différenciation d'Entreprise mince (§4), prime de 25 % non validée par le marché, Stripe réel non exercé.
