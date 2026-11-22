# DECISIONS_COMMERCIALES_HUMELY : ce que le fondateur a décidé (synthèse validée le 2026-11-08)

Ce document remplace `ELEMENTS_A_VALIDER_PAR_LE_FONDATEUR.md`, dont toutes les questions ont reçu une réponse. Il dit ce qui est décidé, **où c'est appliqué**, et ce qui reste ouvert. Statuts : **définitive**, **provisoire** (valeur à réviser), **à confirmer**, **à reporter**.

## 1. Offres et droits
Essentiel prouve, Pro pilote, Entreprise gouverne. **Académie retirée.** Matrice : `ARCHITECTURE_ABONNEMENTS_HUMELY.md` §2, source unique `api/src/commercial/catalog.ts`.

| Décision | Statut | Appliqué |
|---|---|---|
| Essentiel : simulation, formation, score de risque global et tendance, IA 50 req./mois | définitive | oui (403 serveur, smoke) |
| Pro : détail du risque, programmes automatiques, Cyber League, Course Studio, annuaire, archives, Password Health, Sentinel, IA 300 req./mois | définitive | oui |
| Entreprise : tout Pro + rôles personnalisés + export du journal d'audit + IA 1 000/mois ; SSO (« Bientôt ») ; **prix affiché** (voir ci-dessous) | export et IA : décision du 2026-11-18, **à confirmer** | rôles et export : oui ; **SSO : à construire avant la première vente** |
| Rapports de progression sur la durée (Pro) | définitive | **à construire avant toute vente** (bloquant de mise en ligne) |
| Sentinel inclus Pro et Entreprise, sans supplément, vendu **après** ses 7 critères | définitive | droits : oui ; validation : voir §8 |
| Humely Vault dans Pro et Entreprise **à sa sortie** (audit indépendant réussi, bêta fermée sans incident, réponse à incident écrite) | définitive | déclaré dans `PLANNED_FEATURES`, **dans aucune offre** |
| Fuites de données : fonction de Pro et Entreprise, pas une offre ; **jamais activée** tant que la règle du projet n'est pas levée par le fondateur | définitive | incluse dans `risk.detail` |

## 2. Prix
| Décision | Statut | Appliqué |
|---|---|---|
| Grille graduée (`v2-proposed`) : Essentiel 2,00 / 1,70 / 1,40 €, Pro 4,00 / 3,40 / 2,80 € (paliers 1-50, 51-200, 201-500), planchers 29 € / 59 € | structure définitive, **montants provisoires** | code prêt, **non activée** (`ACTIVE_PRICE_BOOK = 'v1'`) |
| Libre-service jusqu'à 500 collaborateurs, devis au-delà | définitive | sur `v2-proposed` (Essentiel, Pro) |
| **Entreprise à prix affiché** : Pro + 25 % (5 €), plancher 149 €, vente en ligne jusqu'à 2 000, devis au-delà ; un contrat existant n'est jamais converti d'office | **proposée le 2026-11-18, montants provisoires, à valider** | oui sur `v1` et `v2-proposed` (`STRATEGIE_ENTREPRISE_HUMELY.md`) |
| Annuel : 2 mois offerts (10 mois facturés) | définitive | oui |
| Fiche de coût par collaborateur | **à fournir** | conditionne les montants, le garde-fou de marge et les quotas IA |

## 3. Facturation
| Décision | Statut | Appliqué |
|---|---|---|
| Ajout : prorata immédiat, montant montré avant | définitive | oui |
| **Baisse (moins de collaborateurs, offre inférieure, annuel → mensuel) : au renouvellement, sans avoir, droits conservés jusque-là** | définitive | oui (échéancier Stripe ; **testé contre un faux Stripe**) |
| Grâce de 7 jours après un échec de paiement, avec e-mail | définitive | oui (e-mail livré avant l'activation) |
| Carte + prélèvement SEPA | définitive | déclaré ; **comportement réel à vérifier en mode test** |
| Portail Stripe : carte, factures, résiliation ; pas de changement d'offre | définitive | script prêt, **jamais exécuté contre Stripe** |
| Stripe Tax à la première vente, après l'expert-comptable | provisoire | option prête |
| Aucun remboursement sur une période commencée ; résiliation à la fin de la période | définitive | oui ; **conditions générales à faire relire par l'expert-comptable** |
| Passe Stripe en mode test avant toute vente | définitive | **à faire** (dépend de l'hébergement) |

## 4. Essai
| Décision | Statut | Appliqué |
|---|---|---|
| 14 jours, sans carte, jamais de prélèvement automatique | définitive | oui |
| Prolongation manuelle par l'équipe, avec motif | définitive | oui |
| **Fin d'essai : consultation seule 30 jours** (lecture, export), puis fermeture ; rien n'est supprimé | définitive | oui |
| **50 destinataires par campagne** pendant l'essai | définitive | oui |
| Cinq e-mails (accueil, mi-parcours, J-3, J-1, fin) | définitive | oui |
| Envoi des simulations : SMTP du client **ou** sous-domaine Humely dédié (SPF, DKIM, DMARC, aucune imitation de marque sans accord écrit, adresses saisies par le prospect) | provisoire, sous conditions | **non codé** : exige le sous-domaine et le DNS (action du fondateur) |

## 5. Revendeurs
| Décision | Statut | Appliqué |
|---|---|---|
| Facturation de gros ouverte | définitive | code prêt ; **l'interrupteur est dans l'offre en brouillon** |
| Remises 20 / 30 / 35 %, 40 % pour les très gros volumes ; paliers sur les **collaborateurs gérés** | provisoire | saisies en **brouillon** dans la console ; **seuils proposés, à confirmer** |
| Plancher par client = plancher public moins la remise | définitive | oui |
| **Garde-fou de marge** : prix net minimal par collaborateur et par palier, interne | définitive, **valeurs à fixer** | oui (code, console, tests) ; valeur provisoire dans le brouillon |
| Facture mensuelle établie à partir du relevé, avec l'expert-comptable | définitive | processus manuel (rien de codé) |
| Humely ne démarche pas les clients d'un partenaire | provisoire | **à écrire dans les conditions** |

## 6. IA
Requêtes par mois et par organisation (50 / 300), blocage avec proposition d'offre au-delà, jamais de facturation automatique : **appliqué**. Quotas **provisoires** (coût inconnu). Modèle gratuit au lancement **à condition** que ce qui lui est envoyé soit vérifié : **vérifié et protégé** (les outils ne renvoient que des agrégats ; un filtre retire toute donnée personnelle avant l'envoi).

## 7. Textes publics
Ton factuel ; chiffres de démonstration étiquetés « exemple illustratif » ; Sentinel et Vault : « Disponible à la commercialisation » ; SSO : « Bientôt » ; DPA non listé ; aucune certification ; **registre des affirmations** : `docs/commercial/REGISTRE_AFFIRMATIONS_HUMELY.md`, vérifié par les tests.

## 8. Hébergement, sécurité, conformité
| Décision | Statut |
|---|---|
| Données dans l'UE, hébergeur européen | définitive ; **hébergeur à choisir** |
| Liste publique des sous-traitants et DPA signés **avant** la première vente | définitive ; **à faire** |
| Aucune certification affichée ; ISO 27001 plus tard | définitive |
| **Test d'intrusion avant le premier client Sentinel et avant la sortie de Vault** | définitive ; **à planifier** |
| Sentinel : 7 critères (3 locataires réels, PowerShell sur un domaine réel, 3 pilotes sous contrat et DPA) | définitive ; **à exécuter, avec ton autorisation écrite** |
| Sauvegardes chiffrées, restauration testée avant la vente | à confirmer |

## 9. Ce qui bloque la commercialisation
1. Fiche de coût par collaborateur (montants, garde-fou, quotas).
2. Hébergeur européen choisi, DPA et liste des sous-traitants.
3. **Rapports de progression sur la durée** construits.
4. **SSO** construit et testé.
5. Passe Stripe en mode test (paiement, SEPA, échéancier, portail, Stripe Tax).
6. Sous-domaine d'envoi Humely configuré (si l'option est retenue pour l'essai).
7. Conditions générales relues (remboursement, résiliation, TVA).
8. Test d'intrusion avant Sentinel ; critères Sentinel remplis.
9. Seuils des remises revendeurs et valeur du garde-fou confirmés, puis offre partenaire **publiée**.
