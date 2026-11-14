# ROADMAP_COMMERCIALE_HUMELY : les évolutions produit qui conditionnent la réussite commerciale

Rédigée le 2026-11-07. **Aucune de ces évolutions n'est lancée** : mission d'audit. Chaque ligne répond à un besoin commercial identifié dans `STRATEGIE_OFFRES_COMMERCIALES_HUMELY.md`, pas à un alignement sur les concurrents.

**Lecture des colonnes**
- **Impact commercial** : effet sur la conversion, le revenu, la rétention ou le canal MSP.
- **Valeur client** : bénéfice réel pour l'acheteur.
- **Difficulté** : Faible (≤ 3 j), Moyenne (4 à 10 j), Élevée (> 10 j) de développement.
- **Coût estimé** : en jours-homme de développement, **estimation à ± 50 %**, établie sans avoir exploré chaque module en détail ; hors contenu éditorial, hors temps de validation. À remplacer par un chiffrage d'équipe.
- **Priorité** : **P0** = à faire avant de publier de nouveaux prix ; **P1** = pour le lancement du canal MSP et des offres ; **P2** = après les premiers clients.

## P0 — Conditions pour vendre sérieusement (avant toute mise en ligne de prix)

| # | Évolution | Besoin commercial | Impact | Val. client | Diff. | Coût | Notes |
|---|---|---|---|---|---|---|---|
| 1 | **Faire respecter les droits par offre côté serveur**, ou aligner la grille sur la réalité | Aujourd'hui seul « League » est réservé à Pro ; le site promet plus. Chaque palier de la stratégie en dépend | Élevé | Moyenne | Faible | 2 à 4 j | À décider d'abord (décision n°1 du propriétaire) ; sans ce chantier, **aucune stratégie de paliers n'est applicable** |
| 2 | **Lier la facturation à l'effectif réel** (alerte douce à +10 %, proposition d'ajustement, jamais de blocage brutal) | Aucun contrôle trouvé entre l'effectif payé et le nombre de collaborateurs créés : fuite de revenu possible | Élevé | Faible | Faible | 3 à 5 j | À vérifier par un test avant d'engager ce chantier |
| 3 | **Facturation à tarif dégressif** (grille graduée) dans `lib/pricing.ts` et `api/billing/pricing.ts`, calculateur du site | Le prix plat est 11 à 43 % plus cher que KnowBe4 à 400 et 800 collaborateurs | Élevé | Élevée | Moyenne | 3 à 5 j | Les deux fichiers doivent rester synchronisés ; tests de monotonie fournis dans l'étude |
| 4 | **TVA et moyens de paiement** : collecte du numéro de TVA, calcul des taxes, prélèvement SEPA | Un acheteur B2B européen veut une facture TVA correcte ; le code de session ne configure ni taxes ni numéro de TVA | Élevé | Élevée | Faible | 3 à 6 j | À chiffrer avec l'expert-comptable ; dépend du choix Stripe Tax |
| 5 | **Changer d'offre ou d'effectif sans friction** | Le prix est « dynamique » (`price_data`) : le portail client Stripe n'a pas de catalogue à proposer | Élevé | Élevée | Faible | 4 à 8 j | **À vérifier sur un compte Stripe de test** avant d'affirmer qu'il ne fonctionne pas |
| 6 | **Parcours d'activation de l'envoi** : test d'envoi guidé, vérification de domaine accompagnée, liste d'autorisation à donner au service informatique ; **étude d'un envoi géré par Humely** | L'envoi par SMTP du client est la cause la plus probable d'abandon d'un essai de 14 jours chez une petite structure | Élevé | Élevée | Moyenne | Guide : 3 j ; envoi géré : > 15 j, coût variable et délivrabilité | Décision stratégique : l'envoi géré **crée un coût** (réputation d'expéditeur, volume) |
| 7 | **Séquence d'e-mails d'essai** (J1, J3, J7, J12, J14, J21) et **lecture seule** après l'essai pendant 30 jours | Convertir un essai sans carte | Élevé | Moyenne | Faible | 4 à 6 j | Vérifier d'abord ce qui existe déjà (non trouvé dans l'inspection) |
| 8 | **Plafond d'usage de l'assistant IA par organisation** | L'IA est activée par défaut, sur une clé unique, sans plafond : un coût non maîtrisé avant de l'offrir à tous | Moyen | Faible | Faible | 1 à 2 j | Condition pour inclure l'IA dans les offres d'entrée |

## P1 — Pour rendre l'offre MSP attractive

| # | Évolution | Besoin commercial | Impact | Val. client | Diff. | Coût | Notes |
|---|---|---|---|---|---|---|---|
| 9 | **Facturation de gros consolidée** : une facture mensuelle au partenaire, calculée sur les collaborateurs actifs de ses clients, avec le relevé existant comme base | Sans elle, un MSP ne gagne pas d'argent avec Humely ; **c'est le blocage n°1 du canal** | Très élevé | Élevée | Élevée | 15 à 25 j | Le relevé estimatif (`portfolio-pricing.ts`) fournit la logique ; il manque l'émission réelle et le recouvrement |
| 10 | **Paliers de remise par collaborateurs gérés**, avec une grille par défaut publiée | La remise actuelle est par nombre de clients, sans valeur par défaut | Élevé | Élevée | Moyenne | 2 à 3 j | La décision commerciale est dans la stratégie |
| 11 | **Marque blanche étendue** : domaine personnalisé pour les pages collaborateurs, adresse d'envoi au nom du cabinet | usecure annonce une marque blanche complète | Élevé | Élevée | Moyenne | 8 à 15 j | Les simulations restent à l'expéditeur de leur scénario (règle de produit) |
| 12 | **Synchronisation Google Workspace** | Les clients des MSP ne sont pas tous sur Microsoft | Élevé | Élevée | Faible | 6 à 10 j | Entra existe déjà (modèle à reprendre) |
| 13 | **Rapport « avant/après » par client**, prêt à envoyer, aux couleurs du cabinet | Le MSP renouvelle ses clients en leur montrant un résultat | Élevé | Élevée | Élevée | 4 à 6 j | S'appuie sur les rapports et la marque existants |
| 14 | **Kit partenaire** : environnement de démonstration, scripts de vente, comparatif, fiche prix, **essai partenaire de 30 jours** | Aucun support de vente n'existe | Élevé | Élevée | Moyenne | 5 à 8 j (+ contenu) | À distinguer du kit existant : une grande part est du contenu |
| 15 | **Valider Sentinel sur un vrai tenant** (environnement de test Microsoft, puis un partenaire pilote) | Avantage le plus rare du catalogue ; prérequis à tout prix | Très élevé | Élevée | Très élevée | 5 à 10 j | Bloque la monétisation et le discours MSP |

## P1 — Pour justifier la montée en gamme et la valeur perçue

| # | Évolution | Besoin commercial | Impact | Val. client | Diff. | Coût | Notes |
|---|---|---|---|---|---|---|---|
| 16 | **Bibliothèque de cours élargie** : de 9 à au moins 30, **par rôle** (direction, finance, RH, nouveaux arrivants) | 9 cours contre « 200+ » chez les concurrents : premier critère visible de comparaison | Très élevé | Élevée | Moyenne | Contenu surtout ; 5 j d'ingénierie | Les cours « direction » servent aussi les pages NIS2 (article 20) |
| 17 | **Export du journal d'audit et « dossier de preuves »** | Écart n°1 relevé pour la conformité | Élevé | Élevée | Moyenne | 3 à 6 j | Voir `MAPPING_CONFORMITE_HUMELY.md` |
| 18 | **Attestation de lecture d'une politique** (document, version, personne, date) | Premier réflexe d'un auditeur ISO ou d'un DPO ; uPolicy chez usecure | Élevé | Élevée | Moyenne | 8 à 12 j | Pour Pro et au-delà |
| 19 | **Vérifier de bout en bout le bouton « Signaler »** | Fonction très convaincante en démonstration, non vérifiée | Élevé | Élevée | Moyenne | 2 à 3 j | Test, pas développement |
| 20 | **Hébergeur, DPA et sous-traitants publiés** | Premier obstacle d'un acheteur conformité | Très élevé | Élevée | Faible | 0 j de code | Décision et documents |

## P2 — Après les premiers clients

| # | Évolution | Pourquoi attendre | Coût |
|---|---|---|---|
| 21 | Durée de conservation du journal réglable ; horodatage opposable des archives ; registre des demandes d'exercice de droits | Utile aux acheteurs conformité, pas déterminant pour la conversion initiale | 3 à 8 j |
| 22 | Rattacher chaque complétion à la version du cours suivie | Traçabilité fine, à valider avec 3 à 5 RSSI | 4 à 6 j |
| 23 | **SSO (SAML / OIDC) et provisionnement SCIM** | Exigé par certaines grandes organisations ; construire **seulement après trois demandes formelles** ; une fois en place, à réserver à l'offre Entreprise sur devis | > 15 j |
| 24 | Obligations de formation par groupe ou par rôle avec échéance | Aujourd'hui, liste de cours obligatoires uniquement | 5 à 8 j |
| 25 | Agent AD validé sur domaine réel ; extension Sentinel à d'autres sources | Après validation du connecteur Microsoft | 10 à 20 j |

## À ne pas construire maintenant (et pourquoi)

| Idée | Raison |
|---|---|
| Hameçonnage vocal, vishing, deepfakes | Suit un concurrent, ne répond à aucune demande documentée ; coût et risque d'image élevés |
| 30 langues | Le marché visé est francophone ; un cours de plus par rôle vaut plus qu'une langue de plus |
| Score de risque par IA | Le caractère déterministe et auditable du score est une force : ne pas le diluer |
| Surveillance d'exposition (fuites) | Consigne du projet : ne pas commercialiser |
| Classements publics d'employés | Contraire à la promesse de confiance, aux règles du CSE |
| Modules payants supplémentaires avant d'avoir 3 clients utilisateurs de Sentinel | Monétiser avant de valider est le moyen le plus sûr de décevoir le premier client |

## Ordre d'exécution recommandé

1. **Décisions** (aucun code) : droits par offre, hébergeur / DPA, prix, offre partenaire.
2. **P0 n°1 à 5** (droits, effectif, dégressivité, TVA, changement d'offre) : un seul lot de 2 à 3 semaines. Aucune publication de prix avant.
3. **P0 n°6 à 8** (activation, séquence d'essai, plafond IA) : le plus gros levier de conversion, sans changer les prix.
4. **P1 MSP** (n°9 à 15) : à lancer en parallèle de la validation de Sentinel.
5. **P1 valeur perçue** (n°16 à 20) : le contenu est le chemin critique ; commencer tôt.
