# AUDIT_FONCTIONNALITES_HUMELY : ce que Humely permet réellement de faire, et ce que cela vaut commercialement

Rédigé le 2026-11-07. Mission d'audit : aucun prix, droit ni code de facturation n'a été modifié.

## 0. Méthode, fiabilité, légende

**Sources** : code de `api/src` et `web/src` (lu directement pour la facturation, les droits par offre, le partenariat, l'envoi d'e-mails, l'IA, la conservation des données), documentation du dépôt (`docs/project/FEATURES.md`, `CURRENT_STATE.md`, `docs/product`, `docs/integrations`, `docs/architecture/multi-tenancy.md`, `docs/security.md`), et les vérifications faites en navigateur pendant les missions précédentes (organisation jetable, base de dev).

**Ce qui n'est pas démontré** (à garder en tête pour chaque ligne marquée ⚠) : le dépôt ne contient aucune preuve d'usage en production. Sentinel n'a jamais tourné sur un vrai tenant ; le collecteur PowerShell Active Directory n'a jamais été exécuté ; le bouton « Signaler » n'est pas vérifié de bout en bout ; la facturation Stripe n'a pas été exécutée avec de vraies clés ; l'hébergeur de production n'est pas désigné. Une fonction « présente dans le code » n'est donc pas « prouvée sur le terrain ».

**Légende des évaluations** (Faible / Moyenne / Élevée) :
- **Valeur commerciale** : ce que la fonction pèse dans l'argumentaire de vente.
- **Importance client** : ce que l'acheteur en retire réellement une fois le produit utilisé (et non la complexité technique).
- **Différenciation** : écart face à KnowBe4, Hoxhunt, SoSafe, usecure, Phished, Cyber Guru (voir `ETUDE_CONCURRENTIELLE_HUMELY.md`).
- **Monétisation** : capacité à justifier un prix, un palier ou un module payant distinct.
- **Stratégique** : rôle dans l'acquisition, la rétention ou le canal revendeur.
- 🔎 = sous-valorisée aujourd'hui sur le site ; ⚠ = non validée de bout en bout ; 🚫 = ne pas mettre en avant.

Les évaluations sont **mon jugement**, argumenté dans la colonne de notes ; aucune n'est issue de données clients (il n'y en a pas).

## 1. Ce qui est vendu aujourd'hui, et l'écart avec le code

| Fait établi dans le code | Conséquence commerciale |
|---|---|
| Trois offres tarifaires : Essentiel (2 €/collab/mois, mini 39 €), Pro (4 €, mini 79 €), Académie (1 €, mini 19 €), HT. Annuel = 10 mois facturés. Prix marqués « provisoires » (`web/src/lib/pricing.ts`) | La grille n'a jamais été validée commercialement |
| **Un seul droit est réellement réservé à une offre : la Cyber League (Pro)**. Essentiel et Pro donnent accès aux mêmes modules ; Académie ne donne que la formation (`api/src/billing/plan-features.ts`, `modules/plan-modules.ts`) | Le site annonce que Pro ajoute les programmes automatiques et le Risque humain : **le serveur ne l'impose pas**. Un client Essentiel y accède. Soit la promesse est fausse, soit l'écart est une perte de revenu |
| Le prix de Checkout est calculé côté serveur à partir de l'effectif **saisi** à l'achat ; **aucun contrôle trouvé** entre cet effectif et le nombre réel de collaborateurs créés (recherche dans `employees.service.ts`, `billing.service.ts`) | Un client peut payer 20 collaborateurs et en importer 200. À confirmer par un test avant de s'appuyer sur ce constat |
| Essai de 14 jours **sans carte** (`TRIAL_PERIOD_DAYS`) : tous les modules, League comprise, pendant l'essai ; passé ce délai sans abonnement actif, l'accès aux modules est refusé | Bon mécanisme d'acquisition produit ; aucune séquence de relance trouvée dans l'inspection (à vérifier) |
| Le lancement d'une campagne exige **le serveur SMTP du client** (`SMTP_NOT_CONFIGURED`), plus la vérification de domaine par DNS | Coût d'envoi nul pour Humely, mais **première cause probable de perte d'un essai de 14 jours** pour une petite structure |
| Partenaires : une grille de remises par nombre de clients, **sans valeur par défaut**, définie en console d'administration ; un relevé consolidé qui est une **estimation, jamais une facture** (`portfolio-pricing.ts`) | Aucune facturation de gros n'existe : chaque client paie son abonnement au prix public |
| Sentinel : inclus dans Essentiel, Pro et l'essai, pas dans Académie (`docs/integrations/sentinel.md`), « rattachement commercial à confirmer » | Aucun prix, aucune ligne dans la grille |

## 2. Inventaire par produit

### 2.1 Humely Simulation (hameçon, rose)

| Fonctionnalité | Fonctionnement et problème résolu | Cible | Val. | Imp. | Diff. | Monét. | Strat. | Notes |
|---|---|---|---|---|---|---|---|---|
| Campagnes de phishing | Création, planification, lancement, pause, annulation, suivi. Mesure qui ouvre, clique, saisit, signale | Toutes | Élevée | Élevée | Faible | Moyenne | Élevée | Attendu de tous les concurrents ; vaut surtout par le reste de la chaîne |
| Filtre anti-scanners et fenêtre d'observation | Un clic dans les 20 s suivant l'envoi est écarté des chiffres (scanners de messagerie) ; signalements après coup exclus du score | PME, RSSI | Moyenne | Élevée | Moyenne | Faible | Moyenne | 🔎 Des chiffres justes, que beaucoup d'outils gonflent ; argument d'honnêteté de la mesure |
| Bibliothèque de 20 modèles de campagne, générateur de modèles par IA | Modèles prêts à envoyer ; l'IA crée un e-mail et une page à partir d'un descriptif | TPE, PME | Moyenne | Moyenne | Moyenne | Moyenne | Moyenne | L'IA a un coût variable (OpenRouter, clé unique, **aucun plafond par organisation trouvé**) |
| Éditeur de scénarios, pages et e-mails (blocs), versions figées | La campagne garde un instantané du scénario | RSSI | Moyenne | Moyenne | Faible | Moyenne | Moyenne | Fonction de maturité ; réservable à un palier supérieur sans frustrer l'entrée de gamme |
| **Page pédagogique après le clic** (« moment d'apprentissage ») : indices expliqués, quiz, bilan | Au lieu d'un « raté ! », la personne apprend sur le message qu'elle vient de recevoir | PME, RSSI, RH | **Élevée** | **Élevée** | **Élevée** | Moyenne | **Élevée** | 🔎 Le cœur de l'argument « un clic devient un cours ». Vérifié en navigateur |
| **Humely Mail** : enquête dans une boîte de réception plein écran | Étape interactive où l'on inspecte le message comme dans Outlook | PME | Élevée | Moyenne | Élevée | Moyenne | Moyenne | 🔎 Très démonstratif en vidéo ; rare chez les concurrents lus (non vérifié point par point) |
| Programmes automatiques | Cadence, audience, étapes : une formation est assignée après chaque clic, relances, nouvel essai, approbations | PME, ETI | **Élevée** | **Élevée** | Moyenne | **Élevée** | **Élevée** | Le gain de temps du RSSI ; réservé à Pro **sur le site, pas dans le code** |
| Bouton « Signaler » Outlook / Gmail | Un clic dans la messagerie signale un message (simulé ou réel) | PME, RSSI | Élevée | Élevée | Moyenne | Moyenne | Moyenne | ⚠ Non vérifié de bout en bout ; HTTPS public requis ; vrais signalements sur une page dédiée |
| Vérification de domaine, SMTP par organisation | Le client envoie depuis son propre serveur | RSSI | Faible | Moyenne | Faible | Faible | Élevée | C'est un **frein à l'activation** avant d'être une fonction (voir §1) |
| Rapports de campagne (PDF, CSV, partage par lien), comparaison | Preuve d'effet, à montrer à la direction | PME, ETI, MSP | Élevée | Élevée | Faible | Moyenne | Élevée | |

### 2.2 Humely Sensibilisation / Académie (toque, bleu ciel)

| Fonctionnalité | Fonctionnement et problème résolu | Cible | Val. | Imp. | Diff. | Monét. | Strat. | Notes |
|---|---|---|---|---|---|---|---|---|
| Bibliothèque de cours (9) et quiz | Contenu fourni et maintenu par Humely | Toutes | Moyenne | Élevée | Faible | Moyenne | Moyenne | **9 cours : un volume mince** face à « 200+ » chez KnowBe4 ou usecure (chiffres de leurs sites). Le contenu est un risque de crédibilité |
| **Course Studio** : studio de création de cours | Étapes interactives (quiz, jeu d'association, simulateur de mot de passe, scénarios), versions brouillon / publié / archivé, note de réussite | RSSI, consultants, MSP | Élevée | Élevée | **Élevée** | **Élevée** | **Élevée** | 🔎 Permet de relier **la politique de l'organisme** à la formation (point d'appui des pages ISO 27001 et NIS2). Très peu visible |
| Étapes interactives originales (jeu « Dans la tête du fraudeur », simulateur de mot de passe) | Apprendre en faisant | PME | Moyenne | Moyenne | Moyenne | Faible | Moyenne | Bon en démonstration ; pas un argument d'achat isolé |
| Assignation, échéances, relances à cadence choisie (1 à 30 jours), cours obligatoires | Assigner, relancer sans y penser | PME, ETI | Élevée | Élevée | Faible | Moyenne | Élevée | « Cours obligatoires » = liste réglable, sans règle par rôle |
| Espace collaborateur « Mon espace » sans compte | Liens expirants, révocables ; une seule prochaine étape | Toutes | **Élevée** | **Élevée** | **Élevée** | Faible | **Élevée** | 🔎 Retire le frein n°1 (créer des comptes). Les pages lues des concurrents ne décrivent pas d'équivalent, mais je n'ai pas pu le vérifier produit par produit |
| Certificats PDF au nom du cabinet ou de l'organisation | Preuve de fin de cours | PME, MSP, conformité | Moyenne | Élevée | Faible | Faible | Moyenne | Atteste la complétion d'un cours, rien de plus |
| Rapport de formation et exports CSV | Qui a fini, note, tentatives, dates | RSSI, conformité | Élevée | Élevée | Faible | Moyenne | Élevée | |
| Cyber League (gamification) | Défis, badges (26), classement sur adhésion volontaire | PME, ETI | Moyenne | Moyenne | Moyenne | Moyenne | Moyenne | Seule fonction réellement réservée à Pro. **Valeur perçue inégale** : elle peut paraître secondaire à un RSSI sérieux |
| Password Health | Force des mots de passe, sans jamais stocker de mot de passe | Toutes | Moyenne | Moyenne | Moyenne | Faible | Faible | Argument de confiance |

### 2.3 Humely Risque humain (courbe, ambre)

| Fonctionnalité | Fonctionnement et problème résolu | Cible | Val. | Imp. | Diff. | Monét. | Strat. | Notes |
|---|---|---|---|---|---|---|---|---|
| Score /100 avec niveau de confiance, tendance | Où en sommes-nous ? Un score sans confiance n'a pas de sens, et le produit le dit | RSSI, direction | Élevée | Élevée | **Élevée** | **Élevée** | **Élevée** | 🔎 L'honnêteté du score (jamais « 0 = aucun risque ») est un vrai différenciateur |
| Actions prioritaires chiffrées | « Que faire en premier ? » avec la raison chiffrée, l'effet attendu jamais promis | RSSI | Élevée | Élevée | Élevée | Élevée | Élevée | Règles déterministes, pas d'IA : auditable |
| Interventions et mesure avant/après à 30 jours | Une formation devient une intervention, l'effet est comparé quand les données suffisent | RSSI, direction | Élevée | Élevée | **Élevée** | **Élevée** | **Élevée** | 🔎 Répond à la seule question d'un directeur financier : « est-ce que cela marche ? » |
| Simulateur « Et si ? » | Estime l'effet de former N personnes, **uniquement** avec l'effet mesuré chez l'organisation | RSSI | Moyenne | Moyenne | Élevée | Moyenne | Moyenne | Garde-fous remarquables ; peu compréhensible hors démonstration |
| Personnes à suivre, profil individuel | Permission distincte ; classe par priorité d'intervention | RSSI | Moyenne | Élevée | Moyenne | Moyenne | Moyenne | Sujet de vie privée : à manier avec précaution dans le discours |
| Seuil de confidentialité (5 personnes) | Aucun groupe trop petit n'est détaillé | Toutes | Moyenne | Élevée | Moyenne | Faible | Élevée | Argument CSE et RGPD |
| Surveillance d'exposition (fuites) | Code présent | — | — | — | — | — | — | 🚫 Jamais activée, **ne pas commercialiser** (consigne du projet) |

### 2.4 Humely Sentinel (radar, cyan)

| Fonctionnalité | Fonctionnement et problème résolu | Cible | Val. | Imp. | Diff. | Monét. | Strat. | Notes |
|---|---|---|---|---|---|---|---|---|
| Lecture seule de Microsoft 365 / Entra ID | MFA enregistrée, comptes privilégiés, comptes inactifs, accès conditionnel | RSSI, DSI, MSP | **Élevée** | Élevée | **Élevée** | **Élevée** | **Élevée** | ⚠ Jamais exécuté sur un vrai tenant. Aucun concurrent de sensibilisation lu ne propose cette lecture (à confirmer sur leurs pages produit) |
| Agent Active Directory (HTTPS sortant, sans port entrant) | Lecture de l'annuaire local | DSI, ETI | Élevée | Élevée | Élevée | Élevée | Moyenne | ⚠ Collecteur PowerShell **jamais exécuté** |
| 30 contrôles avec limites affichées, statuts « non vérifiable » | Ne conclut jamais « tout va bien » sur une donnée absente | RSSI | Élevée | Élevée | **Élevée** | Moyenne | Élevée | 🔎 L'anti-« faux vert » est un argument de crédibilité |
| Corrélation cloud / local, cycle de vie des constats, export CSV | Un constat se résout seulement sur lecture complète et récente | DSI, MSP | Moyenne | Élevée | Élevée | Moyenne | Moyenne | |

**Critique** : Sentinel déplace Humely de « sensibilisation » vers « risque humain relié à l'identité ». C'est l'avantage le plus rare du catalogue, mais il repose sur **zéro validation réelle**. Le vendre aujourd'hui comme un produit abouti serait la première promesse non tenue possible.

### 2.5 Fonctions transversales

| Fonctionnalité | Fonctionnement | Cible | Val. | Imp. | Diff. | Monét. | Strat. | Notes |
|---|---|---|---|---|---|---|---|---|
| Rôles fixes et personnalisés, permissions fines vérifiées à chaque requête | Contrôle serveur, jamais le jeton | ETI, MSP | Moyenne | Élevée | Moyenne | Moyenne | Élevée | Rôles personnalisés : candidat à un palier supérieur ; **pas la MFA** |
| MFA TOTP, option obligatoire pour toute l'organisation | Politique d'organisation | Toutes | Moyenne | Élevée | Faible | Faible | Élevée | Ne jamais la réserver à un palier : faire payer la sécurité de base nuit à un éditeur de cybersécurité |
| Journal d'audit (12 mois par défaut, purge journalisée) | Qui a fait quoi, quand | RSSI, conformité | Moyenne | Élevée | Moyenne | Moyenne | Élevée | **Non exportable** ; durée non réglable |
| Conservation et pseudonymisation automatique des résultats | Durée choisie par l'organisation | Toutes, France | Élevée | Élevée | Élevée | Faible | Élevée | 🔎 Argument de confiance fort pour un DPO ou un CSE |
| Droits RGPD : export / effacement par personne, export et suppression d'organisation (délai 30 jours) | Chaque action journalisée | Toutes | Moyenne | Élevée | Moyenne | Faible | Élevée | |
| Archives de rapports mensuelles / trimestrielles (figées), envoi par e-mail | Instantané relu tel que généré | ETI, conformité | Élevée | Élevée | Moyenne | Élevée | Élevée | 🔎 Base d'un « rapport pour la direction » |
| Import CSV (2000 lignes) et Microsoft Entra ID | Alimenter les collaborateurs | Toutes | Élevée | Élevée | Faible | Moyenne | Élevée | **Pas de synchronisation Google Workspace** trouvée (usecure cite M365 et Google) |
| Assistant Humely (IA) | Aide, brouillons de cours et de modèles, résumé du risque | PME | Moyenne | Moyenne | Moyenne | Moyenne | Moyenne | Activé par défaut, **sans plafond d'usage trouvé** : un risque de coût à encadrer avant de l'offrir à tous |
| Centre de notifications, aide intégrée (17 articles), visite guidée de 6 chapitres | Prise en main | Toutes | Moyenne | Moyenne | Faible | Faible | Élevée | Réduit le coût de support ; peu vendable seul |
| Sauvegardes quotidiennes `pg_dump` (30 jours) | Paramétrables | — | Faible | Élevée | Faible | Faible | Moyenne | ⚠ Hébergeur de production non désigné |
| Console d'administration de la plateforme | Suspension, offre partenaire, suppressions | Interne | — | — | — | — | Élevée | Outil interne |

## 3. Fonctions impressionnantes mais sous-valorisées (à porter en priorité)

1. **Mon espace sans compte** : supprime l'étape que tous les déploiements redoutent. Aujourd'hui noyé dans la page « équipes ».
2. **Mesure avant/après à 30 jours avec niveau de confiance** : l'argument pour obtenir un budget, rarement dit comme tel.
3. **Course Studio** : relier la politique de l'organisme à la formation, atout des pages conformité.
4. **Honnêteté de la mesure** (anti-scanners, score assorti de sa confiance, Sentinel « non vérifiable ») : un discours de vérité qui fait confiance à l'acheteur et le distingue.
5. **Conservation et pseudonymisation des résultats** : le « garde-fou CSE / DPO » le plus concret.
6. **Portefeuille revendeur** : voir §4, le plus gros actif commercial, présenté comme « un compte, tous vos clients » seulement.

## 4. Multi-tenant et offre revendeurs / MSP

### 4.1 Ce qui existe (vérifié dans le code)

| Dimension | État | Source |
|---|---|---|
| **Gestion des tenants** | Un tenant = une organisation ; un compte peut appartenir à plusieurs organisations avec un rôle propre à chacune ; le tenant vient toujours du jeton, jamais du client ; isolation logique par `organization_id` (pas de RLS), vérifiée par tests | `docs/architecture/multi-tenancy.md` |
| **Console de portefeuille** | Clients, Équipe, Abonnements, Rapport, Bibliothèque ; file « À traiter » ; recherche, filtres ; périmètre (étiquette ou ≤ 50 clients) dans l'URL | `api/src/portfolio`, `web/src/app/(app)/organizations` |
| **Administration centralisée** | Création d'un client avec modèle et invitation du propriétaire ; suspension / archivage ; fiche client sans « entrer » ; actions groupées avec aperçu (inviter, état, réglages d'un modèle, export) | `portfolio-bulk.service.ts` |
| **Équipe du cabinet** | Matrice personnes × clients ; départ d'un collaborateur du cabinet | `team-matrix.ts` |
| **Bibliothèque du cabinet** | Contenu poussé par copie vers les clients | `portfolio-library.service.ts` |
| **Personnalisation** | Nom et logo du cabinet sur les pages des collaborateurs et les PDF ; nom d'expéditeur sur les e-mails au nom du client ; **jamais** sur les simulations de phishing | `brand-rules.ts` |
| **Séparation des clients** | Chaque client garde son organisation complète et isolée ; espace client en lecture seule partageable | `client-share.service.ts` |
| **Reporting** | Rapport consolidé CSV / PDF, résumé mensuel, résumé quotidien, alertes à règles, comparaison anonymisée (benchmark), assistant d'analyse | `portfolio-report`, `portfolio-alerts`, `portfolio-benchmark` |
| **Automatisation** | API partenaire (5 routes, 4 droits : lire, créer une organisation, inviter, importer des collaborateurs), webhooks signés | `api/src/partner` |
| **Chaîne de distribution** | Distributeur → revendeur | `api/src/distribution` |
| **Offre partenaire** | Grille de remises par nombre de clients (jusqu'à 90 %), activation en libre-service, relevé estimatif | `portfolio-pricing.ts`, `partner-offer.service.ts` |

### 4.2 Limites actuelles (critiques)

1. **Aucune facturation de gros.** Chaque client paie son propre abonnement Stripe au prix public ; la remise du partenaire n'est qu'une estimation. Un MSP ne peut pas, aujourd'hui, acheter à prix de gros ni recevoir une facture consolidée. **C'est le point bloquant du canal.**
2. **Grille de remise vide par défaut** : la plateforme n'a pris aucune décision commerciale ; la page `/partenaire` n'annonce aucun tarif ni marge.
3. **Palier par nombre de clients**, alors que la norme du métier (usecure le dit sur sa page : remises « à partir de 100 utilisateurs ») est le **volume de collaborateurs gérés**.
4. **Marque blanche partielle** : pas de domaine personnalisé, pas d'adresse d'envoi au nom du cabinet pour les simulations, pas de portail aux couleurs du cabinet. usecure annonce « fully white-labelled » : à ne pas copier tant que ce n'est pas vrai chez Humely.
5. **Pas de synchronisation Google Workspace** ; import Microsoft présent.
6. **Aucun support de partenaire formalisé** : ni gestionnaire de compte, ni formation, ni supports de vente (voir `STRATEGIE_OFFRES_COMMERCIALES_HUMELY.md` §5).
7. **Sentinel non validé** : l'avantage MSP le plus rare (un même gabarit de lecture sur tous les tenants clients) est aujourd'hui théorique.

### 4.3 Comment en faire un avantage concurrentiel

Parmi ce qui est lu publiquement, Humely réunit déjà dans une même console : isolation stricte, actions groupées **avec aperçu et verdict par client**, journal des actions, rapport consolidé, API, webhooks et alertes. Le positionnement qui ne se copie pas : **« la console qui prouve ce que le cabinet a fait pour chaque client »**, c'est-à-dire un cabinet qui renouvelle ses clients parce qu'il leur montre un avant/après. Il faut pour cela deux choses : la facturation de gros (sinon le MSP ne gagne pas d'argent) et un tarif public pour les partenaires (sinon il ne sait pas s'il peut s'engager).
