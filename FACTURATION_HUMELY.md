# FACTURATION_HUMELY : tarification, effectifs facturables, paiement

Mis à jour le 2026-11-18 (Entreprise vendue en ligne) ; décisions du fondateur du 2026-11-08 appliquées. Ce document décrit le code livré. **Les montants en vigueur restent ceux publiés avant ce chantier** (grille `v1`, provisoire) : aucun prix n'a été changé. La structure graduée validée (`v2-proposed`, libre-service jusqu'à 500 collaborateurs) existe mais n'est pas activée : ses montants attendent la fiche de coût.

## 1. Règles de calcul (`pricing-engine.ts`)

1. **Tarification graduée** : chaque tranche ne facture que les personnes qui s'y trouvent. Ajouter un collaborateur **ne baisse jamais** la facture (vérifié sur 1 à 10 000 collaborateurs, pour chaque grille et chaque offre).
2. **Plancher mensuel** : la base mensuelle n'est jamais inférieure au plancher de l'offre ; il se libère exactement au point d'équilibre (ex. grille proposée, Essentiel : 14 collaborateurs → 29 €, 15 → 30 €).
3. **Annuel** : un paiement = base mensuelle × (12 − mois offerts) ; l'équivalent mensuel affiché = ce paiement ÷ 12, **arrondi au centime** (le paiement annuel, lui, est exact). Valeur actuelle : 2 mois offerts (10 mois facturés pour 12).
4. **Montants entiers en centimes** : aucun calcul en virgule flottante sur de l'argent.
5. **Au-delà du plafond libre-service de l'offre** (propre à chaque offre : 10 000 en `v1` et 500 en `v2-proposed` pour Essentiel et Pro ; **2 000 pour Entreprise**) : pas de prix en ligne, **devis** (409 `QUOTE_REQUIRED`, plafond indiqué).
6. **Entrée hostile** (négatif, absurde, texte) : ramenée dans les bornes avant tout calcul ; un champ de prix envoyé par le client est **rejeté** (liste blanche).

Tests : `pricing-engine.spec.ts` (valeurs juste avant, sur et juste après **chaque seuil**, planchers, annuel, devis, invariants exhaustifs), `billing/pricing.spec.ts` (valeurs historiques inchangées).

### Exemples exacts (grille `v1` active, HT)
| Cas | Résultat |
|---|---|
| Essentiel, 5 collaborateurs, mensuel | 10 € < plancher → **39 €** |
| Essentiel, 100 collaborateurs, mensuel | **200 €** |
| Essentiel, 100 collaborateurs, annuel | **2 000 €** par an (10 mois), soit 166,67 € par mois ; économie 400 € |
| Pro, 25 collaborateurs, mensuel | **100 €** |
| Pro, 25 collaborateurs, annuel | **1 000 €** par an |

La grille `v2-proposed` (non active) donne par exemple Pro 100 collaborateurs = 370 € par mois (50 × 4 € + 50 × 3,40 €).

## 2. Qui est facturable
Voir `ARCHITECTURE_ABONNEMENTS_HUMELY.md` §4 : collaborateur actif, non archivé, non effacé ; ni les membres de l'équipe d'administration, ni les désactivés, archivés ou effacés. Réactiver ou restaurer **recompte** la personne à partir de ce moment.

## 3. Cycle de vie financier (règles décidées)

| Situation | Comportement implémenté |
|---|---|
| **Souscription** (`POST /billing/checkout`) | Propriétaire seulement. Le prix est calculé **côté serveur** ; refus si l'effectif est inférieur aux collaborateurs facturables, si un abonnement est déjà actif (`ALREADY_SUBSCRIBED`), si l'organisation est facturée par un revendeur ou sous contrat, ou si l'effectif impose un devis. **Carte bancaire et prélèvement SEPA** sont proposés. Adresse de facturation et numéro de TVA collectés ; prix hors taxes ; taxes automatiques **seulement si** `STRIPE_AUTOMATIC_TAX=true` (à activer à la première vente, après validation de l'expert-comptable). |
| **Retour du navigateur** | **Jamais une preuve de paiement** : seul le webhook (ou une relecture demandée par le serveur) écrit l'état. |
| **Hausse** (plus de collaborateurs, offre supérieure — dont Pro → Entreprise —, annuel) | Appliquée **tout de suite**, facturée **au prorata à partir du changement**, jamais rétroactivement ; l'**aperçu** montre le montant exact avant confirmation ; l'état est relu chez Stripe. |
| **Changement mixte** (offre supérieure avec moins de collaborateurs ou passage au mensuel ; offre inférieure avec plus de collaborateurs) | **Refusé** (409 `MIXED_CHANGE`) avec la marche à suivre : changer d'abord l'offre, puis l'effectif. Raison : un même jour ne peut servir à la fois l'ouverture immédiate des droits et une baisse sans avoir (`change-policy.ts`, `planChangeTiming`) |
| **Baisse** (moins de collaborateurs, offre inférieure, passage de l'annuel au mensuel) | **Prend effet au renouvellement**, sans avoir : un **échéancier Stripe** garde la période en cours telle quelle puis démarre le nouveau prix. Jusque-là, l'offre, les droits et le plafond d'effectif restent ceux qui ont été payés. Le propriétaire voit le changement programmé et peut l'**annuler**. Une hausse faite entre-temps l'écrase ; une résiliation aussi. |
| **Résiliation** | À la fin de la période payée (`cancel_at_period_end`), annulable avant. **Aucun remboursement sur une période commencée.** |
| **Échec de paiement** | `past_due` enregistré avec sa date de début ; notification dans l'application **et e-mail de la plateforme** aux gestionnaires (une fois par épisode) ; l'accès reste ouvert **7 jours** (grâce) ; ensuite **consultation seule** 30 jours ; rétabli dès `invoice.paid`. |
| **Remboursement** | Un remboursement fait chez Stripe est inscrit au journal de la plateforme ; la décision reste manuelle. Les conditions de remboursement et de résiliation sont à faire relire par l'expert-comptable avant publication. |
| **Essai** | 14 jours, **sans carte**, tout ouvert, **aucun prélèvement automatique, jamais**. Une campagne y compte **50 destinataires au plus**. Cinq e-mails de la plateforme jalonnent l'essai. |
| **Fin d'essai sans abonnement** | **Consultation seule 30 jours** (lire, exporter, choisir une offre ; rien ne peut être créé, lancé ni envoyé), puis fermeture (402). **Rien n'est supprimé.** |
| **Portail client Stripe** | Moyen de paiement, factures, coordonnées, résiliation en fin de période ; **changement d'offre interdit** (la configuration se crée avec `stripe-portal-config-cli.ts`, en mode test d'abord). |

## 4. Webhooks (`stripe-webhook.controller.ts`, `billing.service.ts`)

- **Authentification** : la signature Stripe est vérifiée sur le corps brut ; signature absente ou fausse → 400 (testé).
- **Idempotence** : l'identifiant d'événement est **réservé en premier** dans la transaction (clé primaire) ; un événement rejoué ne fait rien.
- **Ordre** : l'organisation est verrouillée, **puis** l'abonnement est relu chez Stripe, et l'état écrit est donc toujours l'état courant. Un événement ancien arrivant tard ne peut pas remettre un état périmé (testé). *Défaut corrigé au passage* : l'ancienne garde comparait la seconde de création avec `>=` et **ignorait un second événement de la même seconde** — fréquent à la souscription (création puis mise à jour), au risque de laisser une organisation « en attente » à tort.
- **Atomicité** : si une étape échoue, la réservation de l'événement est annulée avec le reste et Stripe réessaie.
- **Cohérence d'organisation** : une souscription dont les métadonnées désignent **une autre** organisation n'est jamais écrite sur celle-ci (testé).
- **Contrôle de cohérence de prix** : si Stripe facture un montant que le catalogue n'explique pas (modification manuelle dans le tableau de bord), l'écart est **signalé** (`BILLING_SYNC_WARNING`), jamais silencieux.
- Événements traités : `checkout.session.completed`, `customer.subscription.created|updated|deleted`, `invoice.payment_failed`, `invoice.paid`, `charge.refunded`. Les autres sont ignorés volontairement.

## 5. Ce qui n'est PAS fait (dit sans détour)
- **Les flux Stripe ont été exercés contre un faux serveur Stripe local** (`api/test/mock-stripe-server.mjs`), pas contre Stripe : ils prouvent **notre** code (paramètres envoyés, état écrit, concurrence, idempotence), pas le comportement réel de Stripe. Une passe en **mode test Stripe** avec de vraies clés de test reste à faire avant toute mise en production.
- **TVA et moyens de paiement** : collecte du numéro de TVA et de l'adresse prête ; calcul automatique des taxes conditionné à Stripe Tax (réglage Stripe) ; prélèvement SEPA dépend des moyens de paiement activés dans le tableau de bord Stripe (le code n'impose pas `payment_method_types`). Non vérifiés en réel.
- **Portail client Stripe** : comme le prix est dynamique (`price_data`), le portail n'a pas de catalogue d'offres à proposer. Les changements d'offre passent par l'application ; le portail sert au moyen de paiement, aux factures et à la résiliation. La configuration est prête (script) mais **jamais exécutée contre Stripe** : à faire en mode test.
- **Échéancier Stripe (baisse au renouvellement)** : la mécanique (création, mise à jour, libération, transition de phase, métadonnées de phase) a été testée contre le **faux** Stripe, qui refuse comme Stripe la modification d'un abonnement piloté par un échéancier. Le comportement réel (notamment le transfert des métadonnées de phase à l'abonnement) est **à vérifier en mode test Stripe**.
- **SEPA** : déclaré au paiement ; le statut de l'abonnement pendant le premier prélèvement (jusqu'à quelques jours) n'est pas vérifié : le code traite `incomplete` comme sans accès, un client SEPA pourrait attendre. **À vérifier en mode test avant la première vente.**
- **Plafond d'effectif après une baisse programmée** : si des personnes sont ajoutées entre la programmation et le renouvellement, l'effectif réel peut dépasser le nouvel effectif payé ; les ajouts sont alors bloqués, aucune personne n'est retirée.
- **Pas de facture émise par Humely** : les factures sont celles de Stripe (clients directs). Pour les revendeurs, le relevé clôturé est la **base** d'une facture ; son émission, sa TVA et son recouvrement ne sont pas codés.
- **E-mails commerciaux** : l'échec de paiement et les cinq e-mails d'essai existent ; aucun autre (confirmation d'abonnement, facture : celles de Stripe).
- **Promotions** : pas de moteur interne ; l'option `STRIPE_ALLOW_PROMOTION_CODES` délègue aux codes promotionnels Stripe.
