# PROGRAMME_PARTENAIRES_HUMELY : le modèle MSP / revendeurs, tel qu'il est réellement construit

Mis à jour le 2026-11-08 (décisions du fondateur appliquées). Décisions du fondateur : facturation de gros **ouverte**, remises de **20 / 30 / 35 %** et **40 % pour les très gros volumes**, paliers sur les **collaborateurs gérés**, **plancher par client** et **garde-fou de marge**. Les remises saisies dans la console sont un **brouillon** tant que le fondateur n'a pas confirmé les seuils et réglé le garde-fou : rien n'est effectif avant la publication.

## 1. Les trois statuts
| Statut | Représentation |
|---|---|
| **Client direct** | Organisation avec son propre abonnement (`billing_mode = DIRECT`) |
| **Partenaire** | Compte revendeur (`users.can_create_organizations`), qui gère plusieurs organisations par des adhésions (existant) |
| **Client final géré par un partenaire** | Organisation du portefeuille du partenaire ; **soit** abonnée directement, **soit** facturée en gros (`billing_mode = PARTNER`, ligne dans `partner_client_billing`) |

L'isolation des données entre organisations est inchangée : un partenaire n'agit que sur les organisations où il est propriétaire ou administrateur avec la permission de gérer les réglages, vérifiés en base à chaque appel.

## 2. Ce qui existait déjà (conservé, non dupliqué)
Console de portefeuille, actions groupées avec aperçu, équipe du cabinet, bibliothèque poussée, marque du cabinet, API partenaire et webhooks signés, grille de remises par palier saisie par la plateforme, activation en libre-service, rapport consolidé.

## 3. Ce qui a été construit

### 3.1 Offre partenaire configurable (`/admin/offre-partenaire`)
Trois réglages, **neutres tant que la plateforme ne les saisit pas** :
- **Ce que comptent les paliers** : nombre de **clients facturés** (règle d'origine) ou nombre de **collaborateurs gérés** (la norme du métier).
- **Autoriser la facturation de gros** : interrupteur de l'offre. Tant qu'il est désactivé, nul ne peut basculer un client en facturation de gros. La grille de remise reste **vide** tant que la plateforme n'en saisit pas une.
- **Prix net minimal par collaborateur**, par palier (garde-fou de marge, interne : voir §3.3). Un avertissement s'affiche dans la console tant qu'un palier remisé n'en a pas.

### 3.2 Facturation de gros (`/organizations/billing`, API `/partner-billing`)
Un revendeur choisit parmi ses clients, assigne une **offre** et un **plafond de collaborateurs**, et peut noter **son propre prix de revente** (privé). Préconditions, relues en base : compte revendeur ; offre publiée avec la facturation de gros ouverte ; conditions acceptées ; propriétaire ou administrateur du client ; **pas l'organisation du revendeur lui-même** (pas d'auto-remise) ; **aucun abonnement en cours** chez le client (pas de double facturation) ; pas de contrat Entreprise ; pas déjà pris par un autre revendeur.

Effet sur le client : son accès suit l'offre assignée, son plafond d'effectif suit le plafond posé, son journal d'audit indique qu'il est facturé par son revendeur (**sans prix**).

### 3.3 Le relevé (`wholesale.ts`, pur et testé)
Prix de gros d'un client = **prix public de l'offre assignée**, calculé par le moteur sur ses collaborateurs **réellement facturables**, **plancher public compris**, **moins** la remise du palier atteint (`wholesaleApplyFloor = true`, décision du fondateur : un petit client ne coûte jamais moins que le plancher moins la remise ; un client sans collaborateur ne coûte rien). Sans offre publiée ou sans grille : **remise nulle**, le relevé le dit.

**Garde-fou de marge.** Chaque palier peut porter un **prix net minimal par collaborateur et par mois** (`minNetPerSeatCents`). Si la remise ferait descendre une ligne sous ce prix, elle est **réduite** jusqu'à l'atteindre (jamais en dessous du prix public : pas de surcharge) et la ligne est marquée « plafonnée ». La valeur est **interne à Humely** : un partenaire voit les seuils, les remises et le marquage « plafonnée », jamais le prix minimal (testé). La console avertit quand un palier remisé n'a pas de garde-fou. **Valeurs à fixer avec la fiche de coût.** Un client suspendu ou archivé est listé mais **non facturé** et ne compte pas pour le palier. Les lignes s'additionnent **au centime** près.

### 3.4 Séparation des deux facturations
| Ce que facture Humely **au partenaire** | Ce que facture le partenaire **à son client** |
|---|---|
| Relevé de gros : prix public − remise, par client (colonnes « Prix public », « Remise », « Net Humely ») | Le **prix de revente** que le partenaire note lui-même (colonne violette « Votre prix »), **privé** : jamais visible du client, jamais facturé par Humely |
| Total « Net Humely » | Total « Votre prix » et **marge** : un second total, **jamais ajouté** au premier |

L'export CSV d'un mois clôturé **ne contient pas** le prix de revente.

### 3.5 Clôture mensuelle
`POST /partner-billing/close` fige le relevé d'un mois (`partner_statements`) : il ne change plus, quoi qu'il arrive ensuite, et ne peut pas être recalculé (409). Une tâche planifiée clôture **le mois écoulé** pour tous les revendeurs le 1er de chaque mois à 02:00 UTC (idempotent). Limite : le relevé compte les collaborateurs **au moment de la clôture**, pas un historique jour par jour.

### 3.6 Sortie de la facturation de gros
Demande de **confirmation explicite** : le client reprend les règles ordinaires et, sans essai ni abonnement propre, perd l'accès.

## 4. Responsabilités
| | Humely | Partenaire | Client final |
|---|---|---|---|
| Prix de gros et remises | Fixés dans l'offre publiée | Les accepte (conditions versionnées) | Ne les voit jamais |
| Prix de vente | Ne le connaît pas | Libre | Le paie au partenaire |
| Facture de gros, TVA, règlement | **À définir par contrat** (non codé) | Les règle avec Humely | — |
| Accès aux produits | Selon l'offre assignée | Choisit l'offre et le plafond | Utilise |
| Données du client | Isolées | Accès selon ses permissions | Propriétaire |

## 5. Ce qui reste à décider ou à faire
Facture et recouvrement (Stripe Invoices ou autre), historique jour par jour des effectifs, marque blanche étendue (domaine, expéditeur des simulations), synchronisation Google Workspace, essai partenaire, kit commercial, gestionnaire de compte. Voir `ROADMAP_COMMERCIALE_HUMELY.md`. Décisions : `ELEMENTS_A_VALIDER_PAR_LE_FONDATEUR.md`.
