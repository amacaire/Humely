# Registre des affirmations publiques de Humely

Rédigé le 2026-11-08. Règle : **aucune phrase publique n'est publiée sans une ligne ici, et chaque ligne renvoie à ce qui la rend vraie.** Une affirmation qui n'a pas sa preuve est retirée ou reformulée, jamais « corrigée plus tard ». Les lignes marquées **Contrainte** sont vérifiées automatiquement par `web/src/lib/claims.test.ts` : un texte qui les contredit fait échouer les tests.

Deux formulations seulement sont autorisées pour ce qui est décidé mais pas livré (décision du fondateur) : **« Disponible à la commercialisation »** et **« Bientôt »**. Jamais « en production », jamais une date, jamais une coche.

## 1. Les offres

| Affirmation publique | Où | Ce qui la rend vraie | Statut |
|---|---|---|---|
| Deux offres en libre-service, Essentiel et Pro, et un devis Entreprise | Tarification, accueil, FAQ | `PLAN_MARKETING` (catalog.ts) ; plan Académie retiré | **Contrainte** (test) |
| Essentiel : simulation, formation, score de risque global et tendance, assistant IA 50 requêtes/mois | Tableau comparatif, carte d'offre | `PLAN_ENTITLEMENTS.essentiel` ; quota `AI_MONTHLY_REQUESTS` ; refus serveur 403 des fonctions Pro (smoke) | **Contrainte** (test + smoke) |
| Pro : détail du risque, programmes automatiques, Course Studio, annuaire, archives, Password Health, Cyber League, IA 300/mois | Idem | `PLAN_ENTITLEMENTS.pro` ; garde serveur `@RequireFeature` | **Contrainte** (test + smoke) |
| Chaque ligne du comparatif est liée à ce que l'offre inclut vraiment | Tableau comparatif | Champ `feature`/`module` de chaque ligne, vérifié contre les droits | **Contrainte** (test) |
| Rôles personnalisés réservés à Entreprise | Carte Entreprise | `PLAN_ENTITLEMENTS.entreprise` seul | Vrai |
| Prix, planchers, annuel = 10 mois facturés | Tarification, calculateur | `pricing-engine.ts`, **le même calcul que le paiement** ; grille `v1` active, **provisoire** | Vrai, **montants à valider** (fiche de coût) |
| Au-delà de 500 collaborateurs : devis | Tarification | `maxSelfServeEmployees` de la grille `v2-proposed` | **À activer avec la grille** (la grille `v1` active plafonne à 10 000) |

## 2. Ce qui est décidé mais pas livré

| Affirmation | Formulation imposée | Condition pour passer à « disponible » |
|---|---|---|
| Humely Sentinel (Pro et Entreprise, sans supplément) | « Disponible à la commercialisation » | Les 7 critères de `docs/integrations/sentinel-validation.md`, dont 3 locataires réels et 3 clients pilotes sous contrat et DPA |
| Humely Vault (Pro et Entreprise) | « Disponible à la commercialisation » | Audit de sécurité indépendant réussi, bêta fermée sans incident, réponse à incident écrite |
| Authentification unique (SSO), Entreprise | « Bientôt » | Construite et testée avant la première vente |
| Rapports de progression sur la durée (Pro) | Présentés comme inclus | **À construire avant toute vente** (décision Q3). **Bloquant de mise en ligne** tant que la fonction n'existe pas |

Sentinel n'est plus proposé à l'essai ni à l'achat sur le site (page produit : « Voir les offres », pas « Essayer »). **Contrainte** (test).

## 3. Ce qui ne doit jamais être écrit

Vérifié par les tests sur toutes les pages publiques, hors commentaires de code.

| Interdit | Pourquoi |
|---|---|
| « Satisfait ou remboursé », « remboursement garanti » | Aucun remboursement sur une période commencée (décision Q14) |
| « En production » | Faux à ce jour pour Vault et Sentinel |
| « Certifié ISO / SOC / HDS », « Humely est certifié » | Aucune certification obtenue (décision Q43) |
| Un DPA présenté comme une fonction | Il n'existe pas encore et n'est pas prêt à signer (décision Q40). Seule exception : le repère orange « [à compléter] » visible des pages juridiques |
| « Vous serez conforme », « conformité garantie » | Humely contribue à une démarche, ne la garantit pas (pages Conformité) |
| « Offre Académie », « Essayer Académie » | Plan retiré |
| « Vérification gratuite des fuites de mots de passe » | L'outil autonome a été retiré (`password-health/settings.ts`) |
| Un lieu d'hébergement, un canal de support, un SLA | Décisions ouvertes (hébergeur non choisi) |

## 4. Ce qui est vrai aujourd'hui mais **ne doit pas être publié encore**

| Sujet | Pourquoi attendre |
|---|---|
| Prélèvement SEPA | Déclaré au paiement, **non vérifié en mode test Stripe** (statut d'abonnement pendant le premier prélèvement) |
| Remises et facturation de gros des revendeurs | Offre en brouillon ; seuils des paliers et garde-fou de marge à valider |
| Remboursement, résiliation | Conditions générales à faire relire par l'expert-comptable avant publication |
| Stripe Tax / TVA | À valider avec l'expert-comptable |
| Hébergement dans l'UE | Décision prise, hébergeur non choisi, DPA non signé |

## 5. Ce qui est vrai et peut être dit

| Affirmation | Preuve |
|---|---|
| Essai de 14 jours, sans carte, aucun prélèvement automatique | `COMMERCIAL_RULES.trialDays`, smoke (paiement seulement par un Checkout complété) |
| Une campagne compte au plus 50 destinataires pendant l'essai | `trialMaxRecipientsPerCampaign`, smoke |
| Après l'essai sans abonnement : données consultables 30 jours, rien de créé ni d'envoyé, rien de supprimé | `readOnlyDaysAfterTrial`, smoke |
| Paiement échoué : 7 jours de grâce, e-mail aux responsables | `paymentGraceDays`, smoke |
| Une hausse s'applique tout de suite, au prorata ; une baisse prend effet au renouvellement, sans avoir | `change-policy.ts`, échéancier Stripe, smoke (testé contre un **faux** Stripe) |
| Un plafond de collaborateurs protège l'abonnement | Déclencheurs PostgreSQL, smoke |
| Le serveur refuse ce que l'offre n'inclut pas, même par appel direct | Smoke (403) |

## 6. Procédure avant toute publication

1. Chaque phrase nouvelle ou modifiée a sa ligne dans ce registre.
2. `npm --prefix web test` passe (le test des affirmations en fait partie).
3. Les lignes « à construire » ou « à valider » ne sont pas publiées.
4. Le fondateur relit les pages concernées.
