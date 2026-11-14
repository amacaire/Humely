> **Ce document est dépassé.** Toutes les décisions qu'il demandait ont été prises le 2026-11-08 : voir `DECISIONS_COMMERCIALES_HUMELY.md` (décisions, état d'application, ce qui reste ouvert). Il est conservé pour l'historique des options étudiées.

# ELEMENTS_A_VALIDER_PAR_LE_FONDATEUR

Rédigé le 2026-11-07. Chaque ligne est une décision commerciale ou financière que le code **n'a pas prise à votre place**. Pour chacune : ce qui est en place par défaut, les options, ma recommandation, les conséquences, le risque d'attendre. Les valeurs concernées sont des **réglages**, pas du code à réécrire.

Ordre : du plus bloquant au moins bloquant.

---

## 1. Les droits réservés à Pro : jusqu'où aller ?
**Décision attendue** : quelles fonctions chaque offre inclut réellement.
**En place** : sont réservés à Pro les éléments que votre site public promet déjà à Pro seul (programmes automatiques, Humely Risques Humains, Cyber League). Tout le reste reste ouvert à toutes les offres.
| Option | Conséquence |
|---|---|
| **A. Statu quo appliqué** (en place) | Aucune promesse nouvelle, aucune surprise pour un client Essentiel actuel ; Essentiel garde Course Studio, l'assistant IA, les archives de rapports, la synchronisation d'annuaire, les rôles personnalisés |
| B. Appliquer la recommandation de la stratégie (réserver à Pro : Course Studio, assistant IA, archives, synchronisation d'annuaire ; à Entreprise : rôles personnalisés) | Sépare nettement Essentiel de Pro ; retire à un abonné Essentiel actuel des fonctions qu'il a déjà. **Une ligne à supprimer par fonction** dans `api/src/commercial/catalog.ts` (`PLAN_ENTITLEMENTS`), puis `npm --prefix api run commercial:sync` et mettre à jour le comparatif public |
| C. Réserver moins que la promesse publique | Rendrait le site inexact : déconseillé |
**Recommandation** : B par étapes : l'assistant IA (coût variable) et Course Studio d'abord, annoncé comme tel **avant** de l'appliquer.
**Risque si rien n'est décidé** : aucun risque technique, mais un écart de valeur faible entre Essentiel et Pro.
**À savoir** : le comparatif public annonce « Rapports de progression sur la durée » comme réservé à Pro ; je n'ai trouvé **aucune fonction précise** qui le porte dans le code, donc rien n'est appliqué. Dites-moi à quoi cette ligne correspond, ou retirons-la du site.

## 2. Les prix : valider une grille
**En place** : grille `v1` = prix publiés avant ce chantier (2 € / 4 € / 1 €, planchers 39 € / 79 € / 19 €), **inchangés**, toujours « provisoires ». La grille graduée recommandée existe en **brouillon** (`v2-proposed`), testée mais non active.
| Option | Conséquence |
|---|---|
| Garder `v1` | Pas de dégressivité : 11 à 43 % plus cher que le tarif public de KnowBe4 à 400 et 800 collaborateurs |
| **Activer `v2-proposed`** (`ACTIVE_PRICE_BOOK = 'v2-proposed'`) | Dégressivité, planchers 29 € / 59 € / 15 €, plafond libre-service 1 000 collaborateurs ; les abonnés existants **gardent `v1`** |
| Une autre grille | Dupliquer le brouillon, l'éditer, l'activer |
**Recommandation** : activer `v2-proposed` **après** les décisions 1, 3 et 4, et après un test Stripe réel.
**Risque si rien n'est décidé** : offre peu compétitive au-delà de 100 collaborateurs.

## 3. Facturation : quatre règles
| Règle | Valeur en place | Recommandation | Conséquence / risque |
|---|---|---|---|
| **Jours de grâce après un échec de paiement** (`paymentGraceDays`) | **0** : le produit se ferme dès `past_due` (comportement antérieur) | **7** | À 0, un client dont la carte a expiré est coupé le jour même, ce qui est dur et provoque des pertes évitables |
| **Proratisation d'un ajout de collaborateurs** (`seatChangeProration`) | `create_prorations` : facturé au prorata **à partir de l'ajout**, jamais rétroactivement, montant montré avant confirmation | Conserver | `none` : l'ajout s'applique au renouvellement suivant, sans facturation immédiate (un client annuel pourrait utiliser des places une année sans les payer) |
| **Plafond de collaborateurs pendant l'essai** (`trialMaxEmployees`) | **Aucun** | Aucun, tant que l'envoi exige le SMTP du client (un essai n'envoie pas à 10 000 personnes) | Un plafond réduirait l'essai ; l'absence de plafond ne coûte rien aujourd'hui |
| **Remboursement, résiliation, TVA** | Résiliation en fin de période implémentée ; **aucune** politique de remboursement codée ni annoncée ; TVA automatique seulement si `STRIPE_AUTOMATIC_TAX=true` | Décider avec votre expert-comptable avant d'ouvrir les paiements | Écrire « satisfait ou remboursé » sans règle est un engagement juridique |

## 4. Stripe : une passe en mode test avant production
**En place** : tous les flux (souscription, changement, impayé, résiliation, rejeu et désordre de webhooks) sont testés **contre un faux Stripe local**.
**À faire** : clés **de test** Stripe, un webhook réel, et rejouer le parcours ; vérifier le portail client (désactiver le changement d'offre dans le portail, puisque le prix est dynamique), le prélèvement SEPA, Stripe Tax, les factures et leur numérotation.
**Risque si on saute cette étape** : une différence entre ce que Stripe fait et ce que notre faux serveur suppose.

## 5. Facturation de gros des revendeurs
**En place** : le code existe et est testé ; il est **fermé** (interrupteur « Autoriser la facturation de gros » désactivé, aucune grille de remise).
| Décision | Options | Recommandation |
|---|---|---|
| Ouvrir la facturation de gros | Oui / Non | Oui, **quand** vous aurez 3 à 5 partenaires prêts à la tester |
| Remises (20 / 30 / 35 / 40 % proposés) | À saisir dans `/admin/offre-partenaire` | 20 / 30 / 35 %, 40 % réservé à un très gros volume, **tant que vos coûts réels sont inconnus** |
| Ce que comptent les paliers | Clients facturés **ou** collaborateurs gérés | **Collaborateurs gérés** (la norme du métier) |
| Plancher par client en gros (`wholesaleApplyFloor`) | Non (aucun minimum, en place) / Oui | Non |
| **Facture de gros, TVA, règlement** | Non codés : un relevé clôturé est la base d'une facture | À décider : facture manuelle depuis le CSV, ou Stripe Invoices |
| Protection des clients d'un partenaire (pas de démarchage direct) | À écrire dans les conditions | Oui |
**Risque si rien n'est décidé** : un partenaire ne peut toujours pas gagner d'argent avec Humely.

## 6. Quotas de l'IA
**En place** : un seul garde-fou technique de 200 requêtes par jour et par organisation (toutes offres) ; **aucun quota mensuel par offre** (non fixé). Le modèle actuel est gratuit (OpenRouter).
**Décision** : fixer des quotas mensuels par offre, seulement quand vous aurez choisi un modèle payant et connaîtrez le coût par requête. **Risque** : si le modèle passe à un modèle payant sans quota mensuel, le coût n'est plafonné que par le garde-fou quotidien (200 par organisation et par jour).

## 7. Sentinel
**En place** : bêta étiquetée, ouverte selon l'offre (comme avant), sans prix. Critères de levée de la bêta : `docs/integrations/sentinel-validation.md`.
| Option | Conséquence |
|---|---|
| **Garder ouvert et étiqueté** (en place) | Aucun changement pour les clients actuels |
| Bêta sur invitation (retirer `SENTINEL` des offres ; exceptions `BETA` par organisation) | Contrôle total de qui l'utilise ; retire Sentinel à ceux qui l'ont aujourd'hui |
**Recommandation** : bêta sur invitation tant que le critère 1 (3 tenants réels) n'est pas atteint. **Risque** : un client qui prend un « conforme » de Sentinel pour une certitude.

## 8. Essai de 14 jours
**En place** : 14 jours, sans carte, tout ouvert, jamais de prélèvement automatique ; progression d'activation visible ; rappels dans l'application à J-3 et J-1.
**Décisions** : prolongation unique de 14 jours pour qui a configuré l'envoi tard (**possible par l'équipe Humely** depuis `/admin/commerce`, mais non offerte automatiquement : cela modifie une promesse publique) ; lecture seule 30 jours après l'essai au lieu d'un blocage net (**non implémenté** : demande une décision et du développement).
**Limite connue** : l'envoi des simulations exige le serveur SMTP du client. Un « envoi géré par Humely » supprimerait ce frein mais crée un coût et un risque de délivrabilité : décision de produit, **non engagée**.

## 9. Textes publics
Le texte de l'offre Entreprise (catalogue, `PLAN_MARKETING.entreprise`) est une **proposition** ; la FAQ tarifaire a été mise à jour pour décrire le produit tel qu'il est (changement d'offre libre-service, plafond d'effectif, essai, résiliation en fin de période) : à relire par vous avant mise en ligne. Une mention devenue fausse (« pas encore de facturation en ligne ») a été retirée du calculateur.

## 10. Hébergement, DPA, certifications
Toujours **non désignés** (rien n'a été annoncé). C'est le premier obstacle d'un acheteur « conformité » et le préalable à toute offre Entreprise sérieuse.
