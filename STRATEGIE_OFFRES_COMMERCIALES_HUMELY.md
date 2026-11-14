# STRATEGIE_OFFRES_COMMERCIALES_HUMELY : recommandation définitive

Rédigée le 2026-11-07. Documents liés : `AUDIT_FONCTIONNALITES_HUMELY.md` (ce que le produit fait), `ETUDE_CONCURRENTIELLE_HUMELY.md` (le marché), `ROADMAP_COMMERCIALE_HUMELY.md` (ce qu'il faut construire).

**Statut : proposition, rien n'est appliqué.** Aucun prix, droit, code de facturation ni texte du site n'a été modifié. Chaque chiffre est soit un fait lu dans le code ou sur une page publique, soit une **hypothèse marquée comme telle**. Je n'ai accès à aucune donnée client, de coût ni de conversion : le dépôt ne contient aucune preuve d'usage en production.

## Synthèse en dix lignes

1. **Positionnement** : vendre une **plateforme de gestion du risque humain** (la catégorie que vos acheteurs commencent à connaître), pas « un outil de sensibilisation » (commodité) ni « une plateforme de cybersécurité » (promesse qu'aucun produit lu ne tient seul).
2. **Architecture** : trois offres : **Essentiel « Lancer »**, **Pro « Piloter »** (recommandée), **Entreprise « Gouverner »** (sur devis) ; une option « formation seule » (Académie) ; un **programme partenaire** distinct. Les quatre produits sont des chapitres de la plateforme, **pas quatre abonnements**.
3. **Métrique de prix** : par collaborateur et par mois, **graduée et dégressive**, avec un plancher mensuel. Le prix plat actuel est 11 à 43 % plus cher que le tarif public de KnowBe4 dès 400 collaborateurs.
4. **Prix recommandés** (HT, €/collaborateur/mois, tranches) : Essentiel 2,00 → 1,70 → 1,40 → 1,20 ; Pro 4,00 → 3,40 → 2,80 → 2,30 ; planchers 29 € et 59 €. Annuel : **2 mois offerts**, conservé.
5. **Aucune limitation artificielle** : pas de plafond de campagnes ni de formations. Les paliers se distinguent par des **résultats** (piloter, automatiser, prouver), pas par des quotas.
6. **Canal MSP = le levier principal.** Avec un revenu moyen direct d'environ 130 € par mois, **l'acquisition payante n'est pas rentable** ; le produit (essai sans carte) et les revendeurs le sont.
7. **Blocage n°1** : il n'existe **aucune facturation de gros** ; un MSP ne peut pas gagner d'argent avec Humely aujourd'hui.
8. **Avant tout prix publié**, quatre chantiers : droits par offre côté serveur, effectif réel, tarification dégressive, TVA. Sans eux, la grille n'est pas applicable.
9. **Sentinel** : inclus dans Pro et Entreprise **sans prix séparé**, étiqueté bêta, jusqu'à validation sur un vrai tenant.
10. **Les prix actuels (2 € et 4 €) ne sont pas mauvais** : le défaut est leur platitude, leur absence de plancher lisible et leur déconnexion du produit.

---

## 1. Diagnostic

### 1.1 Forces commerciales
- **Une chaîne complète et honnête** : simuler, apprendre au moment du clic, mesurer avec un niveau de confiance, comparer avant et après, relancer. Les concurrents lus vendent chacun un morceau ou un discours ; le sérieux de la mesure est rare.
- **Acquisition sans friction** : essai de 14 jours **sans carte**, aucun compte à créer pour les collaborateurs (« Mon espace »), prix affichés.
- **Une console multi-clients déjà large** : portefeuille, actions groupées avec aperçu, rapport consolidé, API, webhooks, marque du cabinet.
- **Un angle français crédible** : pseudonymisation automatique, seuil de confidentialité, aucun classement public, pages conformité NIS2 / RGPD / ISO 27001 sans surpromesse.
- **Sentinel** : une lecture de la posture d'identité que les concurrents de sensibilisation lus n'affichent pas (⚠ non éprouvée).

### 1.2 Faiblesses (dites sans ménagement)
1. **La grille n'est pas connectée au produit.** Seule la Cyber League est réservée à Pro. Essentiel accède déjà aux programmes automatiques et au Risque humain que le site réserve à Pro. Au mieux c'est une promesse inexacte, au pire un manque à gagner.
2. **L'effectif facturé n'est pas contrôlé** (aucun contrôle trouvé) : le revenu dépend de l'honnêteté du client.
3. **Le prix plat** est compétitif à 30 collaborateurs et pénalisant à 400.
4. **9 cours** face aux « 200+ » annoncés par KnowBe4 et usecure : c'est le premier critère de comparaison d'un acheteur.
5. **Aucune preuve sociale, aucune référence, aucun hébergeur désigné, aucun DPA** : un acheteur « conformité » s'arrêtera au premier.
6. **L'envoi exige le SMTP du client** : première cause probable d'abandon pendant 14 jours.
7. **Aucune facturation de gros** : le canal MSP existe sur le papier.
8. **Sentinel, bouton « Signaler », Stripe** : fonctions clés jamais éprouvées de bout en bout.

### 1.3 Opportunités
- Des prix affichés et **sans engagement** dans un marché de devis et d'engagements de 3 ans.
- La réglementation (NIS2, RGPD) crée une demande de preuves de formation.
- Les MSP cherchent un produit de sensibilisation à marge libre et sans minimum.

### 1.4 Risques
- **Promettre ce que le produit n'a jamais fait** (Sentinel, marque blanche, conformité) et perdre la confiance du premier client.
- **Une grille trop basse** qui installe une image « bas de gamme » et rend le canal MSP non rentable pour Humely.
- **Les coûts réels sont inconnus** (hébergement non désigné, IA sans plafond, support).
- **Un revenu moyen faible** : sans canal, le coût d'acquisition dépasse la valeur d'un client.

## 2. Marché et segments

### 2.1 Ce qui est établi, ce qui ne l'est pas
Je ne dispose d'aucune donnée de marché fiable (nombre d'entreprises, budgets, taux de conversion). Les budgets ci-dessous sont **déduits des grilles des concurrents et de votre propre grille**, pas mesurés.

### 2.2 Les segments, du plus au moins attractif

| Rang | Segment | Problèmes | Besoin prioritaire | Déclencheur d'achat | Freins | Budget (déduit) | Maturité cyber |
|---|---|---|---|---|---|---|---|
| **1** | **PME de 20 à 250 collaborateurs**, sans équipe sécurité dédiée | Ont été touchées ou craignent de l'être ; un client ou un assureur leur demande ce qu'elles font | Lancer vite, sans y passer ses journées ; montrer un résultat à la direction | Une demande d'un donneur d'ordre ou d'un assureur ; un incident évité de peu | Temps, configuration d'envoi, CSE, budget | 100 à 800 €/mois (Pro) | Faible à moyenne |
| **2** | **MSP, revendeurs, cabinets de conseil** | Vendent de la sécurité récurrente, veulent un produit à marge et sans engagement | Console multi-clients, facturation de gros, marque | Un outil qui leur rapporte de l'argent et fidélise le client | **Aucune facturation de gros**, marque blanche partielle, aucune référence | Variable selon le portefeuille | Élevée |
| **3** | **TPE de 5 à 20 personnes** | Pas de service informatique ; une alerte les inquiète | Un outil simple, abordable | Une inquiétude ponctuelle, parfois un assureur | Budget, SMTP, patience | 29 à 80 €/mois | Faible |
| **4** | **Consultants et RSSI à temps partagé** | Plusieurs mandats, peu de temps | Rapports prêts à remettre, marque | Livrer une prestation avec un outil | Facturation, marque | Via programme partenaire | Élevée |
| **5** | **ETI et grandes organisations (250 à 1000)** | Gouvernance, preuves, exigences d'achat | Preuves, rôles, support | Conformité NIS2 / ISO | **SSO, hébergeur, DPA, certification, références absents** | 600 à 2 700 €/mois | Moyenne à élevée |

### 2.3 Où concentrer l'effort

**Vendre en priorité** : PME de 20 à 250 collaborateurs (produit en libre-service) et MSP / cabinets (canal). Ce sont les deux seuls segments où **le produit tel qu'il est** correspond au besoin, où le revenu par client permet une acquisition à faible coût (essai, bouche-à-oreille, partenaires) et où le fait d'afficher des prix est un avantage.

**TPE** : les servir **uniquement en libre-service** (essai, pages, aide). Mon calcul d'équilibre (§6.4) montre qu'on ne peut pas dépenser plus de quelques centaines d'euros pour en acquérir une.

**ETI et grands comptes** : accepter les demandes, **ne pas les chasser** avant d'avoir SSO, hébergeur, DPA et références.

**Marchés à éviter dans un premier temps** : santé (hébergement de données de santé), banque et assurance (DORA, exigences de preuve), marchés publics (procédures d'achat), clients hors francophonie (contenu et vente), et tout acheteur qui exige une certification que Humely n'a pas.

**Où Humely est le plus différenciant** : la PME française qui veut prouver l'effet à sa direction ou à un donneur d'ordre, et le MSP qui veut montrer un avant/après à ses clients.

## 3. Positionnement

### 3.1 Le choix argumenté

| Option | Avantages | Inconvénients | Verdict |
|---|---|---|---|
| Plateforme de sensibilisation | Compréhensible | Catégorie saturée, comparaison par volume de contenu (9 cours contre 200+), prix tirés vers le bas | **Écartée** |
| Plateforme globale de cybersécurité centrée sur le facteur humain | Large | Promesse trop vaste ; Sentinel non éprouvé ; concurrence des suites de sécurité | **Écartée** |
| Solution modulaire de quatre produits | Fidèle à l'architecture | Quatre abonnements = quatre décisions, tarif illisible | **Écartée pour la tarification**, **retenue pour la présentation** (quatre chapitres) |
| **Plateforme de gestion du risque humain (HRM)** | Catégorie reconnue, justifie un prix supérieur à la « formation », s'appuie sur ce qui différencie (mesure honnête, avant/après), englobe Sentinel sans lui faire porter la promesse | Nécessite d'expliquer le terme à une petite structure | **Retenue** |

**Phrase de positionnement** : *Humely aide les PME et leurs prestataires à mesurer, réduire et prouver leur risque humain : on simule, on apprend au moment du clic, on vérifie que cela a servi.*

### 3.2 Promesse centrale
**« Un clic devient un cours, un cours devient un réflexe — et vous pouvez le mesurer. »** (déjà au cœur du site ; à conserver). On ne promet jamais « zéro clic » ni un taux de réduction.

### 3.3 Arguments de vente, dans l'ordre
1. **Prêt en une semaine** : essai sans carte, collaborateurs sans compte, modèles prêts.
2. **Une mesure à laquelle on peut se fier** : clics de scanners écartés, score assorti de sa confiance, jamais de chiffre de façade.
3. **Un effet démontré, pas supposé** : comparaison avant/après à 30 jours quand les données suffisent.
4. **Respectueux de vos équipes** : pas de classement public, seuil de confidentialité, pseudonymisation automatique.
5. **Des prix affichés, sans engagement.**
6. **Pour les prestataires** : un compte, tous les clients, un résultat à montrer à chacun.

### 3.4 Présentation face aux concurrents
Ne **jamais nommer** de concurrent sur le site (risque juridique, et cela les met en avant). Dire ce qui compte : « prix affichés, sans engagement de 3 ans », « essai sans carte », « mesure honnête ». Les comparaisons se font en vente, avec des sources.

## 4. Architecture des offres : les options étudiées

| Architecture | Avantages | Défauts | Décision |
|---|---|---|---|
| **A. Statu quo** (Essentiel / Pro / Académie, prix plat) | Déjà en place | Grille non connectée au produit ; prix plat ; Académie à 1 € dilue l'image | Écartée |
| **B. Un plan unique tout inclus** (usecure) | Très simple, bon pour MSP | Aucune montée en gamme ; prive d'un moyen de financer le produit | Écartée en direct, **retenue pour la lecture MSP** (un seul prix de gros) |
| **C. Quatre modules facturés à la carte** | Fidèle aux produits | Quatre décisions, tarif illisible, Sentinel non validé | Écartée |
| **D. Good-Better-Best par résultat + Entreprise sur devis** | Lisible, adapte l'effort au besoin, monter en gamme est naturel | Exige de brancher les droits dans le code | **Retenue** |
| E. Quatre niveaux (Starter / Pro / Business / Enterprise) | Granularité | Prématuré sans clients ; les fonctions pour un niveau « Business » n'existent pas encore | Écartée |

## 5. Les offres définitives

### 5.1 Principe de différenciation
Les paliers ne se distinguent **pas par des quotas** (nombre de campagnes, de cours), qui puniraient le comportement vertueux (tester souvent). Ils se distinguent par le **résultat** : **Lancer** (je démarre une sensibilisation), **Piloter** (je gère le risque dans la durée), **Gouverner** (je rends des comptes et j'administre plusieurs entités). Cette logique repose sur des fonctions **qui existent**.

### 5.2 Essentiel — « Lancer »
- **Pour** : TPE et PME qui veulent démarrer sérieusement sans y passer du temps.
- **Promesse** : *Votre première simulation et votre premier cours, en une semaine, sans créer un seul compte.*
- **Inclus** : campagnes de phishing et 20 modèles prêts ; page pédagogique après le clic ; bibliothèque de cours et quiz ; assignation manuelle et relances ; « Mon espace » sans compte ; certificats de fin de cours ; XP, badges et défis ; **tableau de bord avec score de vigilance** ; rapports de campagne et de formation (PDF, CSV) ; import CSV ; MFA, rôles standard, journal d'audit ; export, effacement et conservation des données.
- **Limites (justifiées par la valeur, pas par un quota)** : assignation **manuelle** ; pas de programmes automatiques ; la vue Risque humain complète est réservée à Pro ; pas de création de cours ni d'assistant IA ; pas de synchronisation d'annuaire ; pas de Cyber League.
- **Pourquoi choisir Essentiel** : démarrer à moindre coût, tester le produit, ou compléter un dispositif existant.
- **Évolution** : le passage à Pro s'explique par un besoin concret (« je veux que ça tourne tout seul » ou « je dois montrer un résultat »).

### 5.3 Pro — « Piloter » (offre recommandée)
- **Pour** : PME de 20 à 250 collaborateurs, DSI, RSSI à temps partagé.
- **Promesse** : *Que la sensibilisation tourne sans vous, et que vous puissiez montrer ce qu'elle change.*
- **Inclus** : tout Essentiel, plus **programmes automatiques** (formation assignée après chaque clic, relances, nouvel essai, approbations) ; **Humely Risque humain complet** (score avec niveau de confiance, tendance, actions prioritaires chiffrées, personnes à suivre, comparaison avant/après à 30 jours, simulateur « Et si ? ») ; **Cyber League** ; **Course Studio** (vos propres cours, y compris votre politique) ; **assistant IA** (brouillons de cours et de modèles, avec un plafond d'usage à créer) ; **archives mensuelles et trimestrielles** et envoi par e-mail ; **synchronisation Microsoft Entra ID** ; **Humely Sentinel (bêta)** ; vue par groupe et par équipe.
- **Limites** : pas de rôles personnalisés ni d'accompagnement dédié.
- **Pourquoi choisir Pro** : c'est l'offre qui **évite le travail manuel et fournit les preuves**. Pour un RSSI sans équipe, c'est le produit complet.
- **Pourquoi pas Essentiel** : si vous avez plus de 30 collaborateurs ou une obligation de rendre compte, l'assignation manuelle devient un travail, et vous n'avez aucun avant/après.

### 5.4 Entreprise — « Gouverner » (sur devis)
- **Pour** : organisations de plus de 500 collaborateurs, plusieurs entités, ou besoins spécifiques.
- **Promesse** : *Piloter plusieurs entités, rendre des comptes, être accompagné.*
- **Aujourd'hui** (fonctions existantes) : tout Pro ; **console multi-entités** (la console de portefeuille appliquée aux filiales ; **à vérifier** : elle est aujourd'hui conçue pour les comptes revendeur) ; rôles personnalisés et permissions fines ; accompagnement à la mise en route ; tarif négocié au volume.
- **À construire avant de l'annoncer** : export du journal d'audit et dossier de preuves, SSO, hébergeur et DPA publiés, support formalisé (voir roadmap).
- **Tarification** : devis, facture annuelle, tarif dégressif au-delà de 1 000 collaborateurs. **Pas d'engagement pluriannuel imposé.**

### 5.5 Académie — option « formation seule » (existante, à repositionner)
À ne pas montrer comme une troisième offre. Une ligne sous les cartes : *« Vous ne souhaitez que la formation ? »* Raison de la conserver : en France, une simulation de phishing peut supposer d'informer ou de consulter le CSE ; une organisation qui veut démarrer sans ce sujet peut commencer par la formation, puis passer à Essentiel. Prix proposé : 1,00 € par collaborateur (jusqu'à 200 collaborateurs), 0,80 € au-delà, plancher 15 €.

### 5.6 Les quatre produits dans les offres

| Produit | Essentiel | Pro | Entreprise |
|---|---|---|---|
| Humely Simulation | ✓ | ✓ avec automatisation | ✓ |
| Humely Sensibilisation | ✓ bibliothèque | ✓ + Course Studio | ✓ |
| Humely Risque humain | Score de vigilance | ✓ complet | ✓ |
| Humely Sentinel | — | ✓ bêta | ✓ |

## 6. Prix et rentabilité

### 6.1 Métrique et modèle

| Modèle étudié | Verdict |
|---|---|
| **Par collaborateur et par mois, gradué et dégressif** | **Retenu** pour TPE, PME |
| Par utilisateur actif (connexions) | **Impossible** : les collaborateurs n'ont pas de compte. « Actif » = collaborateur non archivé dans Humely |
| Par tranche d'effectif (palier complet) | Écarté : crée des sauts de prix absurdes (le 51e collaborateur ferait baisser la facture ou la faire sauter) |
| Par entreprise (forfait) | Écarté : injuste pour 10 comme pour 400 |
| Hybride plancher + unité | **Retenu** : le plancher couvre un coût de service minimal |
| Mensuel sans engagement + annuel | **Retenus** (voir §7) |
| Sur devis | Entreprise seulement |

**Pourquoi « gradué »** : chaque tranche est facturée à son propre tarif (les 50 premiers à 4,00 €, les suivants à 3,40 €, etc.). Ajouter un collaborateur n'a **jamais** pour effet de baisser la facture (vérifié par calcul), et le calculateur du site rend le résultat immédiat.

### 6.2 Grille recommandée (HT, € par collaborateur et par mois, facturation mensuelle)

| Tranche | Essentiel | Pro | Académie |
|---|---|---|---|
| 1 à 50 | 2,00 | 4,00 | 1,00 (jusqu'à 200) |
| 51 à 200 | 1,70 | 3,40 | 1,00 |
| 201 à 500 | 1,40 | 2,80 | 0,80 |
| 501 à 1 000 | 1,20 | 2,30 | 0,80 |
| Au-delà | Entreprise sur devis | | |
| **Plancher mensuel** | **29 €** | **59 €** | **15 €** |

**Exemples (mensuel, prix moyen par collaborateur entre parenthèses)**

| Effectif | Essentiel actuel → recommandé | Pro actuel → recommandé |
|---|---|---|
| 10 | 39 € → 29 € (2,90) | 79 € → 59 € (5,90) |
| 20 | 40 € → 40 € | 80 € → 80 € |
| 50 | 100 € → 100 € | 200 € → 200 € |
| 100 | 200 € → 185 € (1,85) | 400 € → 370 € (3,70) |
| 200 | 400 € → 355 € (1,77) | 800 € → 710 € (3,55) |
| 500 | 1 000 € → 775 € (1,55) | 2 000 € → 1 550 € (3,10) |
| 1 000 | 2 000 € → 1 375 € (1,38) | 4 000 € → 2 700 € (2,70) |

### 6.3 Pourquoi ces niveaux (et ce que j'ai refusé de faire)
- **Les deux premières tranches ne bougent pas** : 2 € et 4 € à 50 collaborateurs. Ils sont comparables au tarif public d'un acteur établi **sans** engagement de 3 ans. Les augmenter n'est pas justifié sans données ; les baisser ne ferait que dégrader la perception de valeur.
- **La dégressivité corrige le défaut réel** : à 500 collaborateurs, le Pro passe de 4,00 € à 3,10 € en moyenne, proche du tarif public KnowBe4 Advanced (2,96 $ en tranche 251-500, devises non converties ; environ 5 % de plus). Vous ne cherchez pas à être le moins cher : à 100 collaborateurs (3,70 €), vous êtes à peu près à son niveau.
- **Le plancher de 29 € et 59 €** remplace 39 € et 79 € : il rend la page plus accessible aux plus petites structures (le prix d'accroche « à partir de 29 € par mois » est un argument d'entrée) sans descendre sous un coût de service minimal. **C'est la seule baisse de prix de ma proposition et elle est une hypothèse à tester**, pas une certitude : sans coûts réels, le plancher ne peut pas être validé.
- **Pas de limitation par quota** : le tarif récompense le volume, pas l'usage.
- **Essentiel / Pro, un rapport de 2** : classique et lisible ; la différence de valeur est réelle (automatisation + preuves), pas fabriquée.

### 6.4 Rentabilité : ce qu'on peut dire et ce qu'on ne peut pas

**Coûts que j'ai pu identifier dans le code** (aucun montant n'est connu) :
- **Hébergement** : API NestJS, PostgreSQL, Redis, stockage objet, sauvegardes quotidiennes. **Hébergeur non désigné** : aucun coût réel.
- **Assistant IA** : appel à un modèle via OpenRouter, **clé unique, aucun plafond par organisation trouvé**. Coût variable non maîtrisé.
- **Envoi des e-mails** : les simulations partent du **SMTP du client** (coût nul pour Humely) ; les e-mails de service passent par le SMTP de la plateforme (volume faible, coût non connu).
- **Paiement** : frais Stripe (à confirmer, je n'ai pas vérifié le barème applicable à votre contrat).
- **Support** : le principal coût, non chiffrable sans connaître le volume de questions par client.
- **Acquisition** : inconnue ; aucune donnée sur les conversions n'est disponible, bien que le site mesure déjà des événements.

**Hypothèse de coût variable que j'utilise** : entre 0,15 € et 0,50 € par collaborateur et par mois (infrastructure, IA, paiement), **sans le support, le temps de développement ni l'acquisition**. C'est une fourchette de travail, pas une mesure.

**Valeur vie client (hypothèse)** : pour un client direct moyen d'environ 130 € par mois (voir scénarios), avec une marge brute de 85 % et un taux d'attrition de 30 % par an, la valeur vie est d'environ 4 500 €. En visant un rapport valeur / coût d'acquisition de 3, **on ne devrait pas dépenser plus d'environ 1 500 € pour acquérir une PME**, et **environ 250 €** pour une TPE (29 € par mois, avec une attrition supposée plus sévère de 40 % par an). **Conclusion** : l'acquisition payante n'est viable que par le produit (essai sans carte) et le canal revendeur.

### 6.5 Scénarios à 12 mois (illustratifs, pas des prévisions)

Hypothèses communes : 50 % des clients en facturation annuelle (10 mois facturés sur 12) ; organisations directes réparties en TPE (12 collaborateurs, Essentiel), PME Essentiel (40), PME Pro (60), ETI Pro (300) ; clients de MSP de 25 collaborateurs, moitié Essentiel, moitié Pro ; remise partenaire de 20 % (30 % dans le scénario offensif). **Aucun de ces volumes n'est issu d'une donnée.**

| | Prudent | Équilibré | Offensif |
|---|---|---|---|
| Organisations directes (TPE / PME Ess. / PME Pro / ETI) | 15 / 12 / 8 / 0 | 40 / 35 / 25 / 4 | 100 / 80 / 70 / 10 |
| Partenaires × clients | 2 × 10 | 6 × 12 | 15 × 15 |
| Collaborateurs gérés | ~1 640 | ~6 380 | ~17 200 |
| Revenu mensuel récurrent (MRR) | ~4 500 € | ~18 100 € | ~47 400 € |
| Revenu moyen par client direct | ~93 € | ~132 € | ~137 € |
| Chiffre d'affaires annuel facturé | ~49 000 € | ~199 000 € | ~521 000 € |
| Marge brute **sur coûts variables seulement** (0,15 à 0,50 €/collab) | 93 % à 80 % | 93 % à 81 % | 93 % à 80 % |
| Potentiel de montée en gamme | PME Ess. → Pro | + Entreprise | + multi-entités et MSP |

**Lecture critique** : même le scénario équilibré reste un chiffre d'affaires de l'ordre de 200 000 € par an, avec un revenu moyen par client faible. Cela ne finance pas une équipe commerciale. **La rentabilité tient à trois conditions** : un coût d'acquisition proche de zéro (essai, bouche-à-oreille, partenaires), un support maîtrisé (aide intégrée, visite guidée) et un canal MSP actif. La marge brute affichée ne tient compte ni du support, ni de l'hébergement fixe, ni du développement, ni de votre rémunération : **ce n'est pas la rentabilité**.

## 7. Abonnement mensuel, annuel et essai

### 7.1 Mensuel et annuel
- **Garder « 2 mois offerts »** (soit 10 mois facturés pour 12 ; environ 17 % d'économie). C'est simple à dire et à comprendre, et cohérent avec les pratiques courantes. Mon avis : ne pas aller au-delà, car l'annuel apporte de la trésorerie mais dilue le revenu récurrent.
- **Afficher le prix mensuel équivalent en grand** (« 3,33 € par collaborateur et par mois, facturé annuellement »), l'ancien prix mensuel barré, et l'économie en euros sur le tarif de l'effectif choisi (le calculateur actuel le fait déjà).
- **Sélecteur** : annuel par défaut, mensuel un clic plus loin, jamais caché. Le mensuel reste « sans engagement », c'est un argument.
- **Ne rien annoncer qui ne soit pas défini** : la politique de remboursement et de résiliation de l'annuel n'existe pas dans ce que j'ai lu. **Ne pas écrire « satisfait ou remboursé »** avant de l'avoir décidé.

### 7.2 L'essai de 14 jours
- **Tout inclus pendant l'essai** (Pro et Sentinel compris) : c'est déjà le cas, et il faut le garder. Tester Pro est le meilleur moyen de montrer pourquoi il vaut deux fois Essentiel.
- **Le risque réel** : le lancement d'une campagne exige un SMTP et une vérification de domaine. Une petite structure peut perdre ses 14 jours en configuration. Recommandations : (1) guide d'envoi en quelques minutes dans l'application ; (2) **prolongation unique de 14 jours sur demande** pour qui a configuré l'envoi tardivement (décision à valider, car elle modifie une promesse publique) ; (3) un essai conçu pour atteindre vite un premier résultat : un cours terminé le jour 1, une simulation envoyée avant le jour 7.
- **À l'issue** : écran de conversion qui recommande l'offre **d'après l'usage observé** (nombre de collaborateurs, fonctions utilisées), puis **lecture seule pendant 30 jours** plutôt qu'un blocage net (à confirmer).
- **Séquence de relance** : J1 (prise en main), J3 (première simulation), J7 (premier résultat), J12 (« il reste 2 jours »), J14 (fin), J21 (relance avec ce qui a été fait). Les contenus doivent s'appuyer sur ce que le compte a réellement fait, jamais sur la peur.

## 8. Stratégie MSP et revendeurs

### 8.1 Ce qui existe, ce qui manque
**Existe** : portefeuille, actions groupées avec aperçu, équipe du cabinet, bibliothèque poussée, marque (nom, logo, expéditeur des e-mails de service), rapport consolidé et résumé, alertes, API partenaire (5 routes), webhooks signés, grille de remises par nombre de clients, activation en libre-service, relevé estimatif.
**Manque** : facturation de gros, tarifs par défaut, paliers par collaborateurs, marque blanche étendue, synchronisation Google Workspace, kit commercial, gestionnaire de compte, essai partenaire.

### 8.2 Le modèle recommandé : un hybride « gros + prix libre + facture consolidée »

| Modèle | Verdict | Raison |
|---|---|---|
| Simple remise revendeur | Écarté | Ne donne pas envie : le client paie, le revendeur n'a rien |
| **Gros (wholesale) avec prix de vente libre** | **Retenu** | Le revendeur fixe son prix, comme chez usecure ; sa marge est la différence |
| Abonnement partenaire (forfait fixe) | Écarté | Une barrière d'entrée, alors que le marché propose « sans minimum » |
| Marge commerciale libre | Intégré au modèle de gros | |
| Commission d'apport | Possible plus tard | Complexité de paiement sans intérêt immédiat |

### 8.3 Conditions proposées (hypothèses à valider avec 3 à 5 MSP)
- **Aucun minimum, aucun engagement**, **facturation mensuelle consolidée** sur le nombre de collaborateurs actifs de tous les clients à la date de clôture.
- **Remise sur le prix public, par paliers de collaborateurs gérés** :

| Palier | Collaborateurs gérés | Remise sur le prix public Pro et Essentiel |
|---|---|---|
| Partenaire | 1 à 99 | 20 % |
| Argent | 100 à 499 | 30 % |
| Or | 500 à 1 499 | 35 % |
| Platine | 1 500 et plus | 40 % |

- **Prix de vente libre** ; le prix d'achat n'est jamais visible par le client final.
- **Inclus sans surcoût** : console de portefeuille, marque du cabinet, API, webhooks, rapport consolidé, Sentinel (dès sa validation).
- **Protection des clients du partenaire** (équivalent des « renouvellements protégés » de certains concurrents) : un client enregistré par un partenaire n'est pas démarché en direct pendant la durée du contrat. À formaliser dans les conditions.
- **Essai partenaire de 30 jours** et environnement de démonstration (un levier repris d'un concurrent MSP).

### 8.4 Ce que gagne un MSP, en euros
Prenons 10 clients de 40 collaborateurs en Pro (prix public : 160 € par client et par mois) :

| Remise | Achat par client | Marge du revendeur par client | Marge mensuelle sur 10 clients |
|---|---|---|---|
| 20 % | 128 € | 32 € | 320 € |
| 30 % | 112 € | 48 € | 480 € |
| 35 % | 104 € | 56 € | 560 € |
| 40 % | 96 € | 64 € | 640 € |

Le revendeur peut aussi vendre **au-dessus** du prix public. Pour Humely, **un client de MSP à 30 % de remise rapporte plus qu'une TPE directe** et ne coûte presque rien en acquisition.

### 8.5 Garde-fous
- **Ne pas dépasser 35 % tant que les coûts réels ne sont pas connus.** Le palier de 40 % est conditionné à un volume élevé.
- **Aucune marque blanche annoncée comme « complète »** : les simulations restent à l'expéditeur de leur scénario, pas de domaine personnalisé aujourd'hui.
- **Sentinel pour MSP** : à ne vendre qu'après validation (§9).
- **Aucun engagement de support** sans capacité : ne pas écrire « gestionnaire dédié » avant d'en avoir un.

### 8.6 Adaptations techniques (non réalisées)
Facturation consolidée (facture mensuelle du partenaire, mention « facturé par le partenaire » sur l'organisation cliente), palier par collaborateurs, valeurs par défaut de la grille, essai partenaire. Détail et coûts dans `ROADMAP_COMMERCIALE_HUMELY.md` (n°9 à 14).

## 9. Sentinel : quoi en faire commercialement

- **Aujourd'hui** : inclus dans Pro, Entreprise et l'essai, étiqueté « bêta », **sans prix**.
- **Tant que le connecteur n'a pas tourné sur un vrai tenant** : aucun argument de vente chiffré, aucun engagement de détection.
- **Après validation** (au moins 3 clients pilotes) : décider entre une **option payante** (ordre de grandeur à tester : 15 à 25 % du prix Pro) ou un **argument qui justifie l'offre Entreprise**. Ce chiffre est une hypothèse, pas une recommandation ferme.
- **Pour les MSP** : le gabarit de lecture appliqué à chaque tenant client est l'argument le plus rare, mais il n'a de valeur qu'une fois validé.

## 10. Le tableau comparatif définitif

Groupé en cinq catégories pour rester lisible (≈ 20 lignes). ✓ inclus, — absent.

| | **Essentiel** *Lancer* | **Pro** *Piloter* | **Entreprise** *Gouverner* |
|---|---|---|---|
| **Prix HT, à partir de** | **29 €/mois** (2,00 €/collab.) | **59 €/mois** (4,00 €/collab.) | Sur devis |
| Annuel | 2 mois offerts | 2 mois offerts | Sur devis |
| **Simuler** | | | |
| Campagnes et 20 modèles prêts | ✓ | ✓ | ✓ |
| Page pédagogique après le clic | ✓ | ✓ | ✓ |
| Programmes automatiques (cours après un clic, relances, nouvel essai) | — | ✓ | ✓ |
| Assistant IA pour créer des modèles | — | ✓ | ✓ |
| **Former** | | | |
| Bibliothèque de cours et quiz | ✓ | ✓ | ✓ |
| « Mon espace » sans compte, certificats | ✓ | ✓ | ✓ |
| Vos propres cours (Course Studio) | — | ✓ | ✓ |
| Cyber League | — | ✓ | ✓ |
| **Piloter** | | | |
| Score de vigilance, rapports de campagne et de formation | ✓ | ✓ | ✓ |
| Risque humain complet : tendance, actions prioritaires, avant/après | — | ✓ | ✓ |
| Archives mensuelles et trimestrielles | — | ✓ | ✓ |
| **Sécuriser les comptes** | | | |
| Humely Sentinel (lecture seule, bêta) | — | ✓ | ✓ |
| **Administrer** | | | |
| Import CSV, MFA, journal d'audit, droits RGPD, conservation | ✓ | ✓ | ✓ |
| Synchronisation Microsoft Entra ID | — | ✓ | ✓ |
| Console multi-entités | — | — | ✓ |
| Rôles personnalisés | — | — | ✓ |
| Accompagnement à la mise en route | — | — | ✓ |
| **Facturation** | Mensuelle ou annuelle, sans engagement | idem | Annuelle sur devis |

**Remarques** : (1) le tableau est la **cible**, pas l'état actuel : le code ne réserve aujourd'hui à Pro que la Cyber League ; (2) le support n'apparaît pas, faute de savoir ce que vous pouvez tenir ; (3) la FAQ doit dire que les prix sont HT.

## 11. Présentation sur le site et conversion

### 11.1 La page tarifs
- **Titre** : *Des prix affichés, sans engagement.* **Sous-titre** : *Choisissez selon ce que vous voulez accomplir : lancer, piloter ou gouverner. Essai de 14 jours, sans carte.*
- **Sélecteur** mensuel / annuel, annuel par défaut, avec l'économie annoncée en euros.
- **Trois cartes**, chacune ouverte par une phrase de résultat (celle des offres ci-dessus), puis cinq lignes maximum de bénéfices, un prix « à partir de » et un bouton unique. **Pro** porte la mention « **Recommandée pour la plupart des PME** » : c'est une recommandation de l'éditeur, **pas** un classement de popularité. Ne pas écrire « la plus populaire » ni « la plus choisie » : aucune donnée ne le permet.
- **Académie** : une ligne sous les cartes, pas une carte.
- **Calculateur et conseiller** (déjà présents dans les composants du site) : à conserver, mis à jour avec la grille graduée.
- **Tableau comparatif** : celui du §10, en cinq blocs repliables sur mobile, jamais un tableau de 40 lignes.
- **Réassurance** (uniquement ce qui est vrai) : essai 14 jours sans carte ; sans engagement en mensuel ; prix HT affichés ; export et suppression de vos données ; aucun classement public des collaborateurs. **À ne pas écrire** : garantie de remboursement, SLA, support 24 h sur 24, hébergement, certifications, « sécurisé par ». Tout cela dépend de décisions du propriétaire.
- **Preuve sociale** : **aucune pour l'instant** ; ne pas fabriquer d'avis, de logos ni de chiffres. Le plan : recueillir 3 clients pilotes, obtenir leur accord, publier des études de cas honnêtes.

### 11.2 FAQ tarifaire (à adapter, réponses fondées sur le fonctionnement réel)
1. **Quelle offre choisir ?** Un guide en trois questions (nombre de collaborateurs, besoin d'automatisation, besoin de preuves).
2. **Comment fonctionne la tarification ?** Par collaborateur et par mois, par tranches : chaque tranche a son tarif. Les prix sont HT.
3. **Qu'est-ce qu'un collaborateur ?** Une personne non archivée dans Humely, qui n'a pas besoin de compte. Un collaborateur archivé n'est pas facturé.
4. **Puis-je changer d'offre ?** À préciser une fois le flux de changement vérifié (roadmap n°5).
5. **Comment fonctionne l'essai ?** 14 jours, sans carte, toutes les fonctions.
6. **Que se passe-t-il après ?** Décision à prendre (lecture seule 30 jours recommandée).
7. **Mensuel ou annuel ? Puis-je passer de l'un à l'autre ?** À définir avec le flux de facturation.
8. **Et les grandes organisations ?** Offre Entreprise, devis.
9. **Existe-t-il une offre pour les revendeurs et MSP ?** Oui, programme partenaire ; lien vers la page.
10. **Pourquoi ces prix ?** Une réponse honnête : tarif dégressif, sans engagement, aucun quota à surveiller.

### 11.3 Techniques de vente utilisées, et pourquoi
| Technique | Usage | Pourquoi elle convient |
|---|---|---|
| **Value-based pricing** | Le prix suit le résultat (automatiser, prouver), pas la liste de fonctions | Un RSSI achète du temps gagné et des preuves |
| **Good-Better-Best** | Lancer / Piloter / Gouverner | Lisibilité, effet de choix guidé |
| **Ancrage** | La carte « Entreprise sur devis » à côté de Pro rend Pro raisonnable ; pas de faux prix barré | Honnêteté : l'ancrage vient d'une vraie offre |
| **Effet de compromis** | Pro, le milieu de gamme, est celui qui convient à une PME | Choix par défaut raisonné, à condition que la valeur soit réelle (elle l'est) |
| **Segmentation par cas d'usage** | « Je lance » / « Je pilote » / « Je rends des comptes » | Évite le tableau de fonctionnalités |
| **Réduction de la friction** | Essai sans carte, prix affichés, mensuel sans engagement | Principal levier d'acquisition d'un petit produit |
| **Réduction du risque perçu** | Export et suppression des données, aucun engagement | Le risque d'entrée est faible |
| **Preuve sociale** | **Reportée** jusqu'aux premiers clients consentants | Une fausse preuve est pire que l'absence |
| **Land and expand** | Essentiel → Pro ; Pro → multi-entités ; client → partenaire | Le revenu monte avec l'usage |
| **Product-led growth** | Essai, « Mon espace », liens publics de rapport, essai partenaire | Le produit se démontre lui-même |

### 11.4 Ventes additionnelles entre les quatre produits
- **Simulation → Sensibilisation** : l'automatisation (clic → cours) est le premier argument pour passer à Pro.
- **Sensibilisation → Risque humain** : chaque cours terminé devient une intervention mesurable.
- **Risque humain → Sentinel** : « vous savez qui clique ; voyez à quels comptes cela ouvre la porte ».
- **Pro → Entreprise** : plusieurs filiales, besoin de preuves, exigence d'achat.
- **Direct → partenaire** : un cabinet client peut revendre.

## 12. Recommandations produit
Voir `ROADMAP_COMMERCIALE_HUMELY.md`. Les **cinq premières** (droits par offre, effectif réel, tarification dégressive, TVA, changement d'offre) conditionnent la mise en ligne de la grille.

## 13. Informations manquantes (questions prioritaires)

Ce que j'ai déjà cherché dans le code et **que je n'ai donc pas à vous demander** : les prix actuels, les droits par offre, le mécanisme de facturation, les coûts techniques identifiables, les fonctions multi-clients, l'envoi par SMTP.

**Questions, par ordre de priorité**

| # | Question | Pourquoi elle compte | Hypothèse utilisée, impact |
|---|---|---|---|
| 1 | **Quels droits chaque offre doit-elle réellement donner ?** Appliquer la grille proposée côté serveur, ou aligner la grille sur l'état actuel ? | Sans cette décision, aucun palier n'est applicable | La grille proposée ; sans réponse, aucune différenciation réelle |
| 2 | **Quels sont vos coûts mensuels réels** (hébergement, IA, e-mails de service, frais Stripe de votre contrat, outils) ? | Fixer le plancher et le niveau des remises | 0,15 à 0,50 € par collaborateur et par mois, plus du fixe inconnu |
| 3 | **Quelle capacité de support** (heures par semaine, délais tenables) ? | Définir ce qu'on peut promettre | Aucune promesse écrite |
| 4 | **Quel hébergeur, quel DPA, quelles garanties** (sauvegardes, disponibilité) ? | Premier obstacle d'un acheteur conformité | Rien annoncé |
| 5 | **Avez-vous des clients, des pilotes, des données du site** (événements de conversion) ? | Remplacer mes hypothèses de volume par des chiffres | Les scénarios restent illustratifs |
| 6 | **Quel objectif de revenu et quel horizon ?** | Choisir entre un scénario prudent et offensif | Équilibré par défaut |
| 7 | **Politique de remboursement, de résiliation, de TVA et de moyens de paiement** | Rédiger la page tarifs et les conditions | Aucune garantie écrite |
| 8 | **Quels sont vos premiers MSP cibles ?** Voulez-vous une facturation de gros ? | Valider les remises avec de vrais partenaires | 20 / 30 / 35 / 40 % |
| 9 | **Avez-vous un tenant Microsoft de test pour valider Sentinel ?** | Prérequis à tout prix et à tout argument MSP | Sentinel inclus, sans prix |
| 10 | **Quelle capacité de production de cours ?** | 9 cours est le premier point faible face aux concurrents | Voir roadmap n°16 |
| 11 | **Marché visé** : France seule, francophonie, autre ? | Langues, contenu, conformité | France |
| 12 | **Accord pour une prolongation unique de l'essai ?** | Modifie une promesse publique | Proposition faite, non appliquée |

## 14. Décisions à valider (rien n'est appliqué)

1. Positionnement « plateforme de gestion du risque humain ».
2. Architecture Essentiel / Pro / Entreprise, Académie en option.
3. Grille graduée (§6.2), planchers 29 € et 59 €.
4. Programme partenaire à paliers par collaborateurs (§8.3).
5. Les quatre chantiers P0 avant toute mise en ligne.

**Ce que j'ai volontairement évité** : une grille « la moins chère du marché », des quotas de campagnes, un module Sentinel facturé avant validation, une preuve sociale inventée, une garantie non définie, la citation d'un concurrent sur le site.
