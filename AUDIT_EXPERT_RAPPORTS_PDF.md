# Audit expert des rapports PDF de simulation Humely

Date : 14 novembre 2026. Périmètre : tous les PDF que le produit génère à partir des simulations (page `/reports`, rapport de campagne, archive, e-mail de fin de campagne, « Rapport direction » du module Risque). Aucun fichier du produit, aucune donnée client, aucun calcul et aucun gabarit n'ont été modifiés ; ce fichier est le seul ajout.

## Comment lire ce dossier

Chaque constat porte une marque d'origine :

- **[Observé]** : constaté dans un PDF réel que j'ai généré, ouvert et mesuré.
- **[Code]** : établi en lisant le code, sans que le PDF le montre directement.
- **[Hypothèse]** : plausible mais non vérifié ; je dis ce qui le confirmerait.

Un défaut n'est jamais présenté sur la foi d'une hypothèse.

---

## 0. Méthode et limites de cet audit

**Ce que j'ai réellement fait.**

1. Lecture du pipeline complet : `api/src/reports/` (service, contrôleur, instantanés, e-mail), `reports/pdf/` (contenu éditorial, composition, thème, canevas), `campaigns/` (funnel, score, insights), `risk/risk-export-pdf.service.ts`, `portfolio/portfolio-report.service.ts`, `training/certificate-pdf.service.ts`.
2. Création d'une **organisation jetable** sur la base de développement (« Delmas Ingénierie », adresses `@example.com`, SMTP factice) : 36 personnes, 5 groupes (de 4 à 11 personnes), 3 campagnes de 32 à 36 destinataires avec clics, saisies et signalements, une campagne pilote de 3 personnes, un brouillon. Une seconde organisation vide.
3. Génération de **12 PDF réels** par les mêmes routes que l'interface : rapport d'organisation à 90 jours, à 30 jours, sur 7 jours (sans résultat), filtré sur un groupe de 11 personnes, filtré sur un groupe de 4 personnes ; rapport de campagne (3 campagnes, un pilote de 3 personnes, un brouillon) ; organisation vide ; « Rapport direction » du module Risque.
4. Extraction du texte (`pdftotext`), vérification des polices incorporées (`pdffonts`), mesure du remplissage de chaque page (`pdftotext -bbox`), rendu image de chaque type de page pour examen visuel.
5. **Recalcul à la main** des chiffres : somme de la barre de réactions (107), rapprochement signalements / signalés (26 − 5 = 21), score d'organisation pondéré (78) contre moyenne simple des campagnes (77).
6. **Test de charge** hors application : un jeu synthétique de 30 campagnes, 24 groupes, noms très longs et accents, rendu par le vrai moteur (12 pages).
7. Suppression des deux organisations jetables en fin de génération.

**Écart à signaler honnêtement.** Pour que les campagnes de l'organisation jetable aient des résultats « définitifs » (fenêtre d'observation de 7 jours terminée) et des dates étalées, j'ai **décalé leurs dates dans la base de développement**, sur cette seule organisation jetable, avant de la supprimer. Aucune donnée existante n'a été touchée.

**Ce que je n'ai pas observé.**

- L'interface `/reports` dans un navigateur : j'ai appelé les routes que son bouton appelle. Le rendu à l'écran n'est pas audité ici.
- Le PDF d'archive (instantané) : la création a été refusée (le trimestre en cours n'est pas terminé). Il passe par le même moteur ; seule la couverture change (le nom de l'archive remplace la date de génération). **[Code]**
- L'e-mail de fin de campagne et sa pièce jointe : même moteur, nom de fichier lu dans le code. **[Code]**
- Le rapport consolidé du cabinet (portefeuille) et le certificat de formation : lus, non générés. Le certificat n'est pas un rapport de simulation ; il est hors périmètre.
- Les volumes réels de clients, les clients de plus de 36 personnes, le rendu dans les lecteurs PDF autres que poppler.
- Le rendu des logos clients (aucun logo téléversé dans l'organisation jetable).

**Les noms d'organisation avec un numéro** (« Delmas Ingénierie 1794666066788 ») viennent de mon organisation jetable. Ce n'est pas un défaut du produit.

---

## 1. Executive Summary

### Verdict en une phrase

Le socle est **nettement au-dessus de la moyenne des exports de ce marché** : données cohérentes, méthode et limites exposées, confidentialité respectée, typographie soignée, aucune mise en page cassée. Mais le document **n'est pas encore un rapport de conseil** : il contient plusieurs contradictions internes qu'un lecteur attentif repère en deux minutes, sa partie « analyse » est trop mince pour justifier son prix, et deux de ses PDF ne parlent pas le même langage.

**En l'état, je ne le présenterais pas à un client exigeant.** Pour des clients pilotes qui acceptent un produit jeune, oui, une fois les six points P0 corrigés. Ces six points se corrigent presque tous dans le contenu éditorial (`report-content.ts`, un module pur et déjà testé), pas dans l'infrastructure.

### Note globale : 6,0 / 10

(Détail au §10. Potentiel après les chantiers P0 et P1 : 8 / 10.)

### Ce qui est déjà très bon, à ne pas casser

- **Une seule source de chiffres.** Le PDF est construit depuis le même `ReportOverview` que la page : il ne peut pas afficher d'autres chiffres qu'elle. Mes recalculs concordent (barre de réactions = 107 envois ; score d'organisation = moyenne des scores individuels pondérée par les envois).
- **Chaque ligne est étiquetée** « Observé », « Calculé », « Interprétation », « Action proposée », « Enregistré dans Humely ». Peu de concurrents osent cette honnêteté.
- **Les limites sont écrites** (pixel d'ouverture, scanners de liens, seuils non sectoriels, aucune valeur saisie conservée).
- **La confidentialité est réelle** : seuil de 5 personnes, aucun nom, résultats masqués pour un petit périmètre.
- **Aucune mise en page cassée** dans les 12 PDF : pas de titre orphelin, pas de tableau coupé au milieu d'une ligne, polices Geist et Source Serif 4 incorporées, caractères français corrects. Le test de charge (30 campagnes, 24 groupes, noms de plus de 100 caractères) passe : les noms sont tronqués ou retournés à la ligne proprement, les tableaux se poursuivent avec leur en-tête.
- **Sobriété** : pas de graphique gadget, pas d'encadré systématique.

### Les six défauts qui bloquent (détail §4)

1. **La barre « Signalé » contredit le chiffre de signalement** sur la même page : 21 contre 26 (organisation), 4 contre 7 (campagne). Son sous-titre affirme « y compris après un clic », ce que le code ne fait pas.
2. **Un échantillon de 3 personnes produit des alertes** : « Taux de clic particulièrement élevé », « Faible taux de signalement », « Baisse du score (−8 points) », deux actions prioritaires. La réserve sur l'échantillon n'apparaît qu'à la page 5.
3. **Une interprétation présentée comme un fait** : « la page de simulation a été reconnue ou abandonnée avant la saisie », y compris dans une campagne sans page de saisie.
4. **La lecture et les priorités se contredisent** : la page « Lecture » dit que deux saisies d'identifiants sont « le comportement à traiter en premier », alors que « Constats » dit qu'aucun seuil n'est franchi et que la seule priorité est « Suivre l'évolution ».
5. **Deux documents, deux verdicts** sur la même organisation et la même période : le rapport de simulation écrit « le réflexe de signalement est présent », le « Rapport direction » écrit « à renforcer en priorité : signaler les menaces ».
6. **Les deux familles de PDF n'ont ni la même identité visuelle, ni le même vocabulaire** (voir 5).

### Ce qui sépare ce rapport d'un rapport exceptionnel

Il **décrit** bien et **interprète** peu. Un directeur général veut savoir quel groupe, quel scénario, quelle action, et si cela s'améliore. Le PDF a les données pour répondre à une partie de ces questions (groupes, scénarios, historique des campagnes, suivi de formation) et ne les exploite pas.

---

## 2. Compréhension du fonctionnement actuel

### 2.1 Les PDF produits

| PDF | Route | Moteur | Pages observées | Identité |
|---|---|---|---|---|
| Rapport d'organisation (période, filtres, groupe) | `GET /reports/export.pdf` | `ReportPdfService` | 9 à 10 | Éditoriale : titres en empattement, violet de marque |
| Rapport de campagne | `GET /campaigns/:id/report/export.pdf` | `ReportPdfService` | 8 | Idem |
| Rapport archivé (instantané figé) | `GET /reports/snapshots/:id/export.pdf` | `ReportPdfService` | non généré | Idem, couverture « Rapport archivé » |
| Pièce jointe de l'e-mail de fin de campagne | `campaign-report-mailer.service.ts` | `ReportPdfService` | non généré | Idem |
| « Rapport direction » (Risque) | `GET /risk/export.pdf` | `RiskExportPdfService`, pdfkit direct | 1 | **Autre** : Helvetica de base, pas de couverture, pas d'en-tête |
| Rapport consolidé cabinet | `POST /portfolio/report/pdf` | `Canvas` partagé | non généré | Éditoriale |
| Certificat de formation | `certificate-pdf.service.ts` | pdfkit direct, paysage | hors périmètre | Propre |

### 2.2 La chaîne de fabrication d'un rapport de simulation

```
événements enregistrés (campaign_events : SENT, OPENED, CLICKED, VISITED, FORM_SUBMITTED, REPORTED, EXCLUDED_INTERACTION…)
  → campaign_recipients (un drapeau de comportement par destinataire)
  → campaigns/campaign-funnel.ts  (funnel, KPI, répartition des réactions, insights d'une campagne)
  → campaigns/awareness-score.ts  (score individuel puis moyenne)
  → reports/reports.service.ts    (ReportOverview : période, comparaison, groupes, tendances, insights, recommandations)
  → reports/pdf/report-content.ts (modèle éditorial PUR : phrases, tags de nature, limites ; testé)
  → reports/pdf/render.ts + canvas.ts + theme.ts (pdfkit : couverture, sommaire, 5 sections, en-tête et pied)
```

Points d'architecture à retenir pour la suite :

- `report-content.ts` ne calcule aucun indicateur ; il met en phrases ce que `ReportOverview` contient. Les corrections de contenu (P0-02 à P0-04) sont donc locales et testables par Jest.
- Les **insights** et **recommandations** sont, eux, produits dans `campaign-funnel.ts` (campagne) et `reports.service.ts:200-242` (organisation) : ce sont **quatre phrases fixes** déclenchées par des seuils. C'est la source principale de la faiblesse analytique (§3.3).
- Une campagne n'est comptée dans un rapport d'organisation que si sa **fenêtre d'observation de 7 jours est terminée** (`measurement.ts`). Sans filtre, une campagne récente est donc exclue et listée comme « non comptée ». Avec filtre (`status`, `campaignIds`), toutes sont incluses « en l'état ».

### 2.3 Règles métier qui gouvernent le contenu

- **Unité de mesure : l'envoi**, pas la personne. Une personne ciblée par trois campagnes compte trois envois. Tous les taux sont « sur les envois ».
- **Réaction la plus avancée** (`computeBehaviorBreakdown`, `campaign-funnel.ts:177-190`) : un envoi est classé une seule fois. Règle de code : *« Un signalement ne compte comme résultat que s'il est arrivé en premier ; après une erreur, c'est l'erreur qui est le résultat. »*
- **Score de sensibilisation** (`awareness-score.ts`) : signalé avant clic 100 ; aucune interaction 90 ; ouvert seulement 75 ; cliqué ou visité 40 ; saisie 0 ; signalement après erreur : +20. Score de campagne = moyenne ; score de période = moyenne des scores individuels (donc pondérée par les envois).
- **Seuils de vigilance fixes** (`thresholds.ts`) : clic > 25 %, saisie > 10 %, signalement < 15 %, écart de groupe ≥ 15 points, variation de score ≥ 8 points. Non sectoriels, et le PDF le dit (page « Définitions »).
- **Confidentialité** : groupes de moins de 5 personnes non détaillés ; un périmètre filtré sous le seuil est masqué, sauf pour qui détient `reports.individual.view`.
- **Exclusions** : les clics de robots, les interactions tardives (après la fenêtre) et les signalements après révélation sont écartés (`EXCLUDED_INTERACTION`). Le PDF le mentionne en une phrase, sans jamais donner le nombre écarté.

### 2.4 Données disponibles mais absentes du PDF

Vérifiées dans le schéma (`api/src/db/schema.ts`) :

- **Scénario** : catégorie, difficulté, objet de l'e-mail, expéditeur, liste de signes d'alerte (`scenarios.category/difficulty/subject/senderName/redFlags`). Le PDF n'affiche que le **nom** du scénario, et seulement dans le rapport de campagne.
- **Horodatages** de chaque événement (`campaign_events.occurred_at`) : délai entre l'envoi et le premier clic, entre l'envoi et le signalement. Aucun délai n'apparaît.
- **Interactions écartées** : nombre de clics de robots et d'interactions tardives. Absent.
- **Suivi de formation** après clic : présent dans le modèle (`followUp`), affiché sous forme d'une ligne « Aucune formation de suivi n'est enregistrée ».
- **Personnes distinctes** ayant cliqué au moins une fois, ou plusieurs fois (module Risque : « 4 personnes ont interagi au moins 2 fois »). Absent du rapport de simulation.

**Non trouvé : [Hypothèse]** je n'ai trouvé aucun indicateur disant si le canal de signalement (module « report-button », complément Outlook) est déployé chez le client. Si ce n'est pas connu du produit, un taux de signalement à 0 % peut signifier « bouton non installé » et non « personne n'a réagi » (voir M-07).

---

## 3. Audit détaillé des rapports existants

### 3.1 Rapport d'organisation (10 pages à 90 jours)

**Plan réel.** Couverture · Sommaire · 01 Synthèse · 02 Résultats détaillés (indicateurs, score par campagne, évolution par jour, groupes) · 03 Analyse et suivi · 04 Périmètre et méthode · 05 Éléments de preuve (identification, inventaire des campagnes).

**Ce qui fonctionne.**

- La phrase d'ouverture donne les trois chiffres essentiels immédiatement.
- La rangée de quatre chiffres clés entre filets est lisible et sobre.
- La phrase « Pas de comparaison avec la période précédente : aucune simulation envoyée sur la période précédente » dit pourquoi un élément manque au lieu de le taire. C'est le bon réflexe.
- Le graphique par groupe, trié du plus haut au plus bas, avec un trait de moyenne, répond clairement à « quels groupes cliquent le plus ».

**Ce qui ne fonctionne pas.**

*Contenu.*

- La synthèse ne répond pas à « et alors ? ». Résultat à 90 jours : « Aucun indicateur ne franchit un seuil de vigilance » puis une seule priorité, « Suivre l'évolution… lors de la prochaine campagne ». Or les données montrent :
  - la campagne « Facture fournisseur à régler » : 33 % de clic, 2 saisies, score 70, la plus faible des quatre ;
  - un écart de 14 points de score entre deux campagnes sans que le texte l'interprète ;
  - Comptabilité à 30 % de clic contre 20 % pour l'ensemble (écart de 10 points, sous le seuil de 15 : non signalé).
  Aucune de ces informations ne se retrouve en synthèse, parce que l'analyse ne regarde que les **taux agrégés** de la période.
- Le détail par campagne, la seule table qui compare les simulations entre elles, est **en dernière page, dans « Éléments de preuve »**, avec des identifiants UUID, sans scénario ni score (page 10, remplie à 25 %).
- Le graphique « Score de sensibilisation par campagne » ne porte **ni noms, ni valeurs, sauf la dernière barre** (« 73 »). Les quatre campagnes sont indiscernables. Il place aussi sur le même plan une campagne de 3 personnes et une de 36.
- Le graphique « Clics, saisies et signalements par jour d'envoi » n'étiquette que la première et la dernière date et trace une ligne entre quatre points de tailles très différentes (36, 32, 36 et 3 envois).

*Cohérence.*

- Sur la page 3, la barre dit « Signalé 21 · 20 % » ; la phrase et la case chiffre disent « 26 signalements · 24 % » (voir P0-01).
- Le score est **78** dans la case, la moyenne tracée sur le graphique de la page 4 est « **moy. 77** » (voir P1-03).
- Le tableau « Indicateurs mesurés » compte « Page de simulation visitée : 14 » contre 21 clics, sans explication de l'écart. Cause réelle : une des trois campagnes n'a pas de page de simulation. Le lecteur ne peut pas le deviner.

*Rédaction.* Voir §7.

**Structure : l'ordre est logique mais l'histoire est inversée.** Le rapport range d'abord les chiffres, puis la lecture, puis la méthode. Un lecteur pressé lit la synthèse, qui ne contient qu'une demi-page de chiffres et une action générique, puis s'arrête. Les enseignements (qui, quoi, pourquoi, que faire) devraient **conclure** la synthèse, pas se cacher en page 6.

**Mise en page.** Remplissage des pages mesuré : 72 % · 83 % · 58 % · 58 % · 92 % · 66 % · 70 % · 25 % (corps de page, hors en-tête et pied). Aucune page vide ; la règle « une section majeure par page » donne un rythme régulier, au prix de trois pages à moitié vides (5, 6 et 10). Ce n'est pas grave, mais l'espace libre devrait accueillir de l'analyse et non du blanc.

### 3.2 Rapport de campagne (8 pages)

Même composition, mêmes qualités, mêmes défauts, plus ceux-ci :

- **Le leurre est absent.** Pour une campagne, la première question d'un lecteur est « quel e-mail, présenté comment, avec quelle difficulté ? ». Le PDF donne le nom du scénario (« Notification d'activité CRM ») et rien de plus : ni l'objet de l'e-mail, ni l'expéditeur affiché, ni la catégorie, ni la difficulté, ni les signes d'alerte que les destinataires auraient dû repérer. Ces données existent dans la base. Sans elles, 33 % de clics ne se lisent pas : c'est beaucoup pour un leurre facile, peu pour un leurre soigné.
- **« Périmètre des chiffres : Toute l'organisation »** est écrit dans un rapport de campagne, y compris pour la campagne « Colis en attente » qui exclut volontairement un groupe (32 destinataires sur 36). Le périmètre réel, ce sont les destinataires de la campagne. **[Observé]**
- **La priorité est écrite pour un autre document** : « Organiser une nouvelle simulation ciblée sur les **scénarios** ayant généré le plus de clics » dans un rapport qui ne contient qu'**un** scénario.
- **Le tableau par groupe répète deux colonnes identiques** (« Personnes » et « Envois » : 8 / 8, 11 / 11, 9 / 9), puisqu'une campagne envoie un e-mail par personne.
- **Les écarts de groupes ne sont ni signalés ni recommandés** : Comptabilité à 50 % et Commercial à 46 % de clic, contre 33 % pour la campagne (+17 et +13 points), alors que Support client est à 22 %. Le code sait détecter ce cas (`reports.service.ts:221`, seuil 15 points), mais **seulement dans le rapport d'organisation** : `buildInsights` de `campaign-funnel.ts` n'a pas cette règle. **[Code + Observé]**
- **Un seul point de comparaison**, « campagne précédente », qui est « la dernière campagne terminée de l'organisation, quels que soient son scénario et sa population » (c'est écrit en page 7 du rapport de campagne « Colis » **[Observé]** et dans `report-content.ts:153-155`). Le constat « Amélioration significative du score (+14 points) » compare donc un scénario à un autre.

**Cas limites observés.**

| Cas | Résultat | Jugement |
|---|---|---|
| Campagne de 3 personnes | Alertes complètes en synthèse (voir P0-02) | **Trompeur** |
| Brouillon | 6 pages : couverture, sommaire, une demi-page « Aucun résultat », puis les définitions | Inutile ; contradiction « Aucun résultat » / « les résultats sont partiels » |
| Organisation sans campagne | 6 pages de même nature | Idem |
| Période sans résultat (7 jours) | 6 pages | Idem |
| Groupe de 4 personnes (compte avec droit individuel) | Rapport complet avec chiffres du groupe | Autorisé par conception, mais non signalé dans le document (voir P2-08) |

### 3.3 Le « Rapport direction » (module Risque)

Une page A4 dense, en Helvetica, sans couverture ni en-tête, avec ses propres couleurs (vert / rouge) et un vocabulaire différent (« maturité cyber humaine », « Solide / À pratiquer / À renforcer »). Contenu pertinent (quatre comportements, actions recommandées, limites), mais :

- Il se contredit avec le rapport de simulation (P0-05).
- Il compte « 36/36 personnes mesurées » et « fiabilité : moyenne » sans dire ce que « moyenne » signifie.
- « Encourager le signalement (16 personnes). 16 personnes signalent rarement (dimension « signalement » d'au moins 70/100 sur au moins 3 simulations) » : la phrase répète « 16 personnes », et « d'au moins 70/100 » lit un indice de **risque** (où 70 est mauvais) dans un document dont l'échelle affichée est la **maturité** (où 70 est bon). Un lecteur comprend le contraire.
- « Effet attendu, non garanti : » est répété trois fois, mot pour mot.
- Rapport qui se veut agrégé mais qui décompte des « personnes » dans les actions : correct sur le plan de la confidentialité (aucun nom), à cadrer dans la promesse.

### 3.4 Qualité graphique

**Fort.**

- Système typographique cohérent : serif pour les titres, sans pour le corps, petites capitales espacées pour les étiquettes. Hiérarchie nette, contrastes suffisants.
- Marges régulières, filets fins, pas de boîtes superflues.
- Couleurs de résultat reprises de l'application et validées pour le daltonisme ; chaque repère coloré est aussi libellé.
- Couverture sobre et élégante (dégradé violet, arcs discrets).

**Faible.**

- **Le graphique des scores** : barres sans étiquettes ni noms (voir plus haut).
- **La barre de réactions** : cinq couleurs, dont un vert vif pour « Signalé » et un rouge pour « Identifiants saisis », mais **deux catégories grises/bleues** (« Aucune réaction » et « Ouvert, sans clic ») qui reposent sur le pixel d'ouverture, que la page 8 du même document qualifie de « indicatif ». La plus grande partie de la barre (61 % dans l'organisation observée) est donc faite du signal **le moins fiable**.
- **Le graphique de tendance** : ligne droite entre quatre points hétérogènes, légende réduite aux valeurs de la dernière date.
- **Le sommaire** : une page entière pour un document de 8 à 10 pages, avec 18 entrées dans le rapport d'organisation. Il est élégant mais redondant à cette longueur.
- **Les étiquettes de nature** (« OBSERVÉ », « INTERPRÉTATION »…) sont répétées sur **chaque** ligne : le rythme devient celui d'un formulaire. Elles sont précieuses quand elles distinguent un fait d'une interprétation, inutiles sur 14 tableaux de chiffres qui sont tous « Observé » ou « Calculé ».

### 3.4 bis Robustesse (test de charge)

Jeu synthétique : 30 campagnes, 24 groupes dont un nom de 70 caractères, un nom de campagne de plus de 100 caractères, une organisation au nom de 80 caractères avec « & », « É » et « ’ ».

- Aucune coupure de tableau au milieu d'une ligne ; l'en-tête est répété sur chaque page de l'inventaire (3 pages).
- Les noms trop longs sont tronqués avec une ellipse dans les graphiques et passent à la ligne dans les tableaux.
- Les 24 barres du graphique par groupe tiennent sur une page.
- Le graphique des scores à 30 barres reste lisible mais **sans aucun nom** : aucun moyen de savoir quelle campagne a obtenu 88.

Conclusion : la mise en page est robuste. Le problème n'est pas la fiabilité du moteur, c'est ce qu'on lui fait afficher.

---

## 4. Liste exhaustive des défauts constatés

Légende : **O** observé, **C** code, **H** hypothèse. Priorités détaillées au §9.

### Défauts de données et de cohérence

| Réf. | Constat | Origine | Où |
|---|---|---|---|
| D-01 | Barre « Signalé » ≠ chiffre de signalement : 21 contre 26 (organisation 90 j), 4 contre 7 (campagne « Facture »), 7 contre 7 sans erreur préalable (« Colis »). La différence est exactement `reportedAfterFailureUnique` (5 et 3). Le sous-titre « y compris après un clic » est **faux** ; la définition en page 7 (« Signaler après un clic compte comme un signalement ») est **fausse pour la barre** et vraie pour le taux. Le sous-titre de « Identifiants saisis » (« sans signalement ») est faux pour ceux qui ont saisi puis signalé. | O + C (`campaign-funnel.ts:177-190`, `report-content.ts:77,81,170`) | Synthèse, Définitions |
| D-02 | Deux « moyennes » du score sur deux pages voisines : 78 (pondérée par les envois, case chiffre) et « moy. 77 » (moyenne simple des campagnes, graphique). | O | Pages 3 et 4 |
| D-03 | « Page de simulation visitée : 14 » face à 21 clics, sans explication. Une campagne sur trois n'a pas de page de simulation. | O | Tableau « Indicateurs mesurés » |
| D-04 | « Clic ou visite : 19 » dans la barre contre 21 clics : les deux personnes qui ont saisi leurs identifiants sont classées sous « Identifiants saisis » (21 − 2 = 19). Non expliqué à l'endroit où le lecteur compare. | O | Synthèse |
| D-05 | « Périmètre des chiffres : Toute l'organisation » dans un rapport de campagne dont le périmètre est la liste de destinataires (32 sur 36 pour « Colis »). | O | Page « Périmètre », couverture, preuve |
| D-06 | « Campagne brouillon : les résultats sont partiels » juste sous « Aucun résultat : cette campagne n'a encore envoyé aucun e-mail ». | O | Brouillon |
| D-07 | Un compte détenant le droit individuel obtient un rapport « Groupe Direction » de 4 personnes, alors que la page de preuve du même document affirme « Groupes de moins de 5 personnes non détaillés ». Le seuil est contourné par conception, sans marque dans le document. | O + C (`reports.service.ts:319`) | Couverture, preuve |

### Défauts de jugement (conclusions non justifiées)

| Réf. | Constat | Origine |
|---|---|---|
| J-01 | Échantillon de 3 personnes : « Taux de clic particulièrement élevé (>25 %) », « Faible taux de signalement », « Baisse du score (−8 points) », deux actions prioritaires, en synthèse. La réserve « L'échantillon est réduit » est en page 5. La même campagne pèse autant qu'une de 36 dans les courbes d'organisation. | O + C (`report-content.ts:135` sait ce qu'est un petit échantillon ; il n'est pas utilisé pour retenir les constats) |
| J-02 | « Des liens ont été cliqués, mais aucun identifiant n'a été saisi : la page de simulation a été reconnue ou abandonnée avant la saisie. » est affiché dès qu'il y a des clics et zéro saisie, y compris pour une campagne **sans page de saisie** (le pilote : 0 visite, aucun formulaire). L'explication est une conjecture ; elle peut aussi être un scanner de liens. | O + C (`report-content.ts:128`) |
| J-03 | « Amélioration significative du score… (+14 points) » : comparaison à « la campagne précédente » quelconque (autre scénario, autre population), qualifiée de « significative » sur la seule base d'un seuil de 8 points. Ni échantillon ni scénario ne sont pris en compte. La réserve existe, mais en page 7 (« Limites ») : « l'écart de score n'est pas une comparaison à périmètre identique » **[Observé]**, loin du constat qu'elle nuance. | C (`campaign-funnel.ts`, `report-content.ts:153`) |
| J-04 | « Taux de clic particulièrement élevé » pour 33 % : adjectif fort sur la base d'un seuil interne (25 %) que le lecteur ne voit qu'en page 7. | O |
| J-05 | « Constats : Aucun indicateur ne franchit un seuil… » est étiqueté « OBSERVÉ » : l'absence d'alerte n'est pas une observation. | O |
| J-06 | « Un message suspect non signalé ne peut pas être traité par l'équipe sécurité » suppose que le client a une équipe sécurité ; la cible commerciale est la TPE/PME. | O |
| J-07 | Score : « aucune interaction » vaut **90** et « a seulement ouvert » **75**. Comme l'ouverture dépend d'un pixel que le document dit non fiable (images préchargées ou bloquées), le score favorise les messageries qui masquent l'ouverture. Cela affecte la chiffre vedette du document. | C (`awareness-score.ts`) + O (page « Limites ») |

### Défauts d'analyse

| Réf. | Constat |
|---|---|
| A-01 | Lecture (« 2 saisies… à traiter en premier ») et priorités (« Suivre l'évolution ») se contredisent. Les saisies sont sous le seuil de 10 % (2 %, 6 %), donc aucune action n'en découle ; mais le texte de lecture, lui, ne connaît pas ce seuil. |
| A-02 | Quatre recommandations fixes dans tout le produit (`reports.service.ts:228-242`) ; la quatrième, « Suivre l'évolution… », est servie à tous quel que soit le résultat. Aucune n'a de cible, d'échéance, de responsable, de groupe nommé, de mesure de réussite. |
| A-03 | Pas de comparaison entre campagnes dans le corps du rapport, alors que les données (`scoreTrend`, `campaigns`) sont chargées. |
| A-04 | Aucun indicateur par **personne** : « part du personnel qui a cliqué au moins une fois sur la période » est absent, alors qu'un dirigeant lit « 20 % » comme « 20 % de mes salariés ». |
| A-05 | Règle de groupe absente des rapports de campagne (voir 3.2). |

### Défauts de forme

| Réf. | Constat |
|---|---|
| F-01 | Graphique des scores sans noms ni valeurs (sauf la dernière barre). |
| F-02 | Inventaire des campagnes relégué en dernière page, avec UUID, sans scénario ni score. |
| F-03 | Rapport direction : Helvetica de base, pas de couverture, pas d'en-tête, palette différente. |
| F-04 | Nom de fichier du rapport de campagne : `rapport-campagne-<UUID>.pdf` (contrôleur `campaigns.controller.ts:237`, e-mail `campaign-report-mailer.service.ts:81`). |
| F-05 | Nom de fichier d'archive : `row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')` supprime les accents : « Rapport mensuel – août 2026 » devient `rapport-mensuel-ao-t-2026.pdf` (`reports.controller.ts:122`). **[Code]** |
| F-06 | Nom de fichier du rapport d'organisation : `rapport-sensibilisation-AAAA-MM-JJ.pdf` quel que soit le filtre : deux exports le même jour (organisation, puis un groupe) s'écrasent ou se numérotent par le navigateur. |
| F-07 | « Fin de l'observation 6 octobre 2026 à 16:21 (Europe/Paris) (7 jours après le dernier envoi) » : double parenthèse ; heure en « 16:21 » au lieu de « 16 h 21 ». |
| F-08 | Sommaire de deux pages pour un document de 8 pages. |
| F-09 | Étiquettes de nature répétées sur chaque ligne. |

---

## 5. Analyse des informations manquantes

Chaque ligne répond à : *quelle décision cela permet-il ?* Rien n'est proposé « parce que c'est calculable ».

| # | Information | Décision permise | Donnée | Disponible ? | Valeur |
|---|---|---|---|---|---|
| M-01 | **Le leurre** : catégorie, difficulté, objet, expéditeur affiché, signes d'alerte | Interpréter un taux (« 33 % sur un leurre facile » ≠ « 33 % sur un leurre soigné ») ; choisir le prochain scénario | `scenarios.category/difficulty/subject/senderName/redFlags` | **Oui** (schéma). À ajouter à `ReportOverview` | Très élevée |
| M-02 | **Détail par campagne dans le corps** (date, scénario, difficulté, envois, clic, saisie, signalement, score, marqueur de petit échantillon) | Voir quelle simulation a fonctionné, laquelle a échoué ; défendre un budget | `overview.campaigns`, `scoreTrend` | **Oui** | Très élevée |
| M-03 | **Part du personnel concernée** : personnes distinctes ayant cliqué ≥ 1 fois, ≥ 2 fois, saisi, signalé au moins une fois | Parler en « salariés », pas en « envois » ; mesurer la récidive | Drapeaux par destinataire agrégés par employé (le module Risque le fait déjà) | **Oui** (à agréger ; comptage seulement, aucun nom) | Élevée |
| M-04 | **Réactions écartées** : nombre de clics de robots, d'interactions tardives, de signalements après révélation | Crédibilité (« les chiffres sont nettoyés »), explication d'un écart avec un outil tiers | `EXCLUDED_INTERACTION` | **Oui** | Moyenne à élevée |
| M-05 | **Rapidité de réaction** : part des clics dans l'heure, délai médian du premier signalement | Dimensionner la réponse ; un signalement en 10 minutes change la détection réelle | Horodatages SENT / CLICKED / REPORTED | **Oui, par calcul** (à confirmer par requête) | Élevée |
| M-06 | **Signalement avant / après clic** exposé, pas masqué | Distinguer un réflexe de détection d'un réflexe de réparation | `reportedAfterFailureUnique` | **Oui** (déjà calculé) | Élevée, et corrige D-01 |
| M-07 | **Canal de signalement déployé ?** | Savoir si « 0 % » est un comportement ou une absence d'outil | Etat du bouton de signalement par organisation | **Non trouvé** [Hypothèse] : à vérifier dans le module `report-button` ; sinon ne pas conclure sur un taux faible | Élevée si disponible |
| M-08 | **Suivi de formation après clic** (affectées, terminées, délai) en vraie section et non une ligne d'état vide | Fermer la boucle simuler → former → retester | `followUp` (affectations et terminées) | **Oui** (affiché en une ligne) | Élevée |
| M-09 | **Évolution dans le temps** par scénario ou groupe, à périmètre comparable | Prouver une amélioration | Historique des campagnes ; la comparaison « à périmètre identique » n'est possible que sur des groupes communs | Partiel : à périmètre identique **seulement quand la population se recouvre** | Élevée |
| M-10 | **Plan d'actions hiérarchisé** : action, raison chiffrée, groupe concerné, mesure de réussite | Décider et déléguer | Actions possibles déduites des seuils et des écarts de groupe | **Oui** pour la partie déductible ; l'échéance et le responsable sont à saisir par le client | Très élevée |
| M-11 | **Repère externe** (moyenne sectorielle) | Se situer | **Aucune donnée dans le produit** | **Non** | À **ne pas** inventer. Si un client le réclame : citer une source publique datée, nommée, avec son périmètre ; sinon rester sur l'historique propre du client |
| M-12 | **Taille d'échantillon visible** à côté de chaque taux | Savoir ce que 33 % veut dire (1/3 ou 12/36) | Déjà dans `counts` | **Oui** (partiellement affiché) | Élevée |

**À ne pas ajouter** (bruit) : le taux d'ouverture en indicateur de premier plan (peu fiable, déjà « indicatif »), des camemberts, un « classement » de personnes, un score global composite de plus, des références internationales non sourcées.

---

## 6. Proposition du rapport idéal

Principe directeur : **la synthèse doit permettre de décider sans lire le reste ; le reste justifie la synthèse.** Le nombre de pages découle de ce qui existe : une page sans contenu n'est pas imprimée.

Deux documents, un système commun. Le « Rapport direction » du module Risque cesse d'être un cousin éloigné : il reprend la couverture, la grille, la palette et le vocabulaire, et soit devient une section du rapport d'organisation (« Maturité »), soit reste autonome mais avec un renvoi croisé et les mêmes seuils.

### 6.1 Rapport d'organisation (« rapport de pilotage »)

Entre 5 et 9 pages selon les données.

| Page | Objet | Contenu | Conditions |
|---|---|---|---|
| **1. Couverture** | Identifier | Titre, organisation, période, périmètre, date. Pas de « généré automatiquement » en pied de couverture (déjà en mentions). | Toujours |
| **2. Synthèse exécutive** | Décider en 90 secondes | (1) Une phrase de verdict. (2) Quatre chiffres : taux de clic, saisies, signalement, **part du personnel concernée**, chacun avec `x sur n`, évolution vs la période précédente **ou** la raison de son absence. (3) La répartition des réactions (barre) avec « signalé avant clic » et « signalé après clic » **séparés**. (4) Trois enseignements chiffrés (un qui progresse, un qui reste, un à traiter). (5) Les 1 à 3 actions prioritaires (voir 6.3). | Toujours. Les enseignements et actions sont **retenus seulement si l'échantillon atteint le minimum** ; sinon une phrase : « Échantillon trop réduit pour conclure » |
| **3. Résultats par campagne** | Comparer les simulations | Tableau : campagne, date, scénario, **difficulté**, envois, clic, saisie, signalement, score ; marqueur « petit échantillon ». À gauche ou dessous : graphique des scores avec **noms et valeurs sur chaque barre**. Pas d'UUID. | ≥ 2 campagnes ; une seule campagne : intégré à la page 2 |
| **4. Évolution et comparaison** | Montrer la trajectoire | Comparaison à la période précédente (tableau actuel, conservé). Courbe par campagne (pas par jour) si ≥ 3 points. | Comparaison disponible |
| **5. Lecture par groupe** | Cibler | Classement par taux de clic avec la moyenne, écarts ≥ seuil mis en évidence **et nommés dans la phrase de lecture**. Colonnes : personnes, envois, clic, saisie, signalement. | ≥ 1 groupe au-dessus du seuil de confidentialité |
| **6. Comportements** | Aller au-delà du clic | Signalement avant / après clic ; rapidité de réaction (si M-05 livré) ; personnes ayant cliqué sur plusieurs campagnes (**nombre**, jamais de nom) ; interactions écartées. | Selon disponibilité ; **sinon la page n'existe pas** |
| **7. Formation de suivi** | Fermer la boucle | Affectations, terminées, délai moyen. Pas de page d'état vide : si rien n'est affecté, une phrase en page 2 : « Aucune formation n'a été affectée aux 21 personnes ayant cliqué. » | Si des clics existent |
| **8. Méthode et limites** | Défendre le chiffre | Une page : définitions en 6 lignes, seuils, limites **pertinentes pour ce rapport** (pas la liste complète à chaque fois), exclusions. | Toujours, 1 page |
| **Annexe (court)** | Tracer | Identification, origine des chiffres, inventaire minimal avec identifiants. | Toujours, ½ page |

À supprimer : le sommaire en dessous de 10 pages (remplacé par la liste des sections sur la couverture ou en bandeau en page 2), la section « Suivi enregistré dans Humely » quand elle est vide, le tableau « Indicateurs mesurés » complet remplacé par une version courte (envoyés, ouvertures indicatives, clic, saisie, signalement) : l'actuel en liste neuf lignes dont deux ouvertures et une tautologie (« Taux de clic » comme définition du « Clic »).

### 6.2 Rapport de campagne

Entre 4 et 6 pages.

| Page | Contenu |
|---|---|
| **1. Couverture** | Nom de la campagne, scénario, dates d'envoi, périmètre **réel** (destinataires), organisation. |
| **2. Synthèse** | Verdict en une phrase ; quatre chiffres avec `x sur n` ; barre de réactions (signalé avant / après séparés) ; **le leurre** en une carte : objet de l'e-mail, expéditeur affiché, catégorie, difficulté ; 2 à 3 enseignements ; actions. |
| **3. Résultats** | Tableau court ; **courbe cumulée des réactions dans le temps** (clics et signalements par heure ou jour après l'envoi) si M-05 ; réactions écartées. |
| **4. Lecture par groupe** | Même règle que l'organisation, **avec les écarts nommés** ; suppression de la colonne en double. |
| **5. Ce que l'e-mail contenait** (optionnelle) | Les signes d'alerte du scénario (`redFlags`) avec, à côté, le taux de clic : « Un expéditeur au domaine modifié a été cliqué par 33 % » : c'est la pièce pédagogique du rapport. À n'afficher que si le scénario porte des signes d'alerte. |
| **6. Méthode et preuve** | Comme l'organisation, condensé. |

### 6.3 Règles de rédaction des enseignements et des actions

Chaque enseignement et chaque action doit nommer **un chiffre, un périmètre et une conséquence**. Exemples réalisables avec les données observées (les chiffres cités sont ceux de l'organisation jetable, à titre d'illustration) :

- Enseignement : « Comptabilité (8 personnes) a cliqué à 50 % sur la campagne « Facture fournisseur » contre 33 % pour l'ensemble : écart de 17 points. »
- Action : « Prévoir une session courte sur la vérification des demandes de paiement pour Comptabilité et Commercial, puis refaire un scénario de même difficulté à 8 semaines pour mesurer l'écart. »
- Action : « Affecter la formation aux 12 personnes qui ont cliqué ; aucune n'est affectée à ce jour. »
- Mesure : « Objectif de suivi : taux de clic de Comptabilité sous 25 % sur la prochaine campagne comparable. »

Règle de sûreté : **aucune cible chiffrée n'est proposée si le client n'a pas défini ses propres seuils** ; la proposition est « sous le seuil de vigilance de Humely » (déjà écrit : 25 %, 10 %, 15 %), avec la mention de son caractère non sectoriel.

### 6.4 Ce qui doit apparaître toujours, et ce qui doit dépendre des données

**Toujours** : identification, verdict, quatre chiffres avec effectifs, barre de réactions, méthode et limites, date de génération.
**Selon les données** : comparaison à la période précédente, résultats par groupe (seuil de confidentialité), lecture par campagne (≥ 2), comportements avancés (M-05), formation de suivi, leurre (si renseigné), exclusions (si > 0).
**Jamais** : une page « aucun résultat » de six pages. Si aucun résultat n'existe, soit la génération est refusée avec un message, soit le document tient en une page.

---

## 7. Recommandations rédactionnelles

Ton visé : factuel, direct, sans emphase. Chaque phrase porte un chiffre ou une conséquence.

### 7.1 Réécritures proposées

| Actuel | Problème | Proposé |
|---|---|---|
| « Sur 107 e-mails envoyés, 21 ont conduit à un clic sur le lien (20 %), 2 ont conduit à une saisie d'identifiants (2 %) et 26 ont conduit à un signalement (24 %). » | Trois fois « ont conduit à » ; un e-mail ne « conduit » pas à un signalement ; ne parle pas de personnes. | « 107 e-mails de simulation ont été envoyés à 36 personnes. 21 ont donné lieu à un clic (20 %) et 2 à une saisie d'identifiants (2 %). 26 ont été signalés (24 %), dont 5 après un clic. » |
| « Aucun indicateur ne franchit un seuil de vigilance de Humely sur ce périmètre. » (tag OBSERVÉ) | Négatif présenté comme observation ; ignore les deux saisies. | « Aucun des trois indicateurs ne dépasse les seuils de vigilance de Humely (clic 25 %, saisie 10 %, signalement 15 %). Deux saisies d'identifiants ont toutefois été enregistrées. » |
| « Taux de clic particulièrement élevé (>25 %) : une sensibilisation ciblée est recommandée. » | Recommandation dans un constat ; adjectif non justifié ; « (>25 %) » opaque. | Constat : « Le taux de clic (33 %) dépasse le seuil de vigilance de 25 % fixé par Humely. » Recommandation séparée. |
| « Des liens ont été cliqués, mais aucun identifiant n'a été saisi : la page de simulation a été reconnue ou abandonnée avant la saisie. » | Conjecture ; fausse si aucune page de saisie. | Avec page de saisie : « 2 clics ont été enregistrés, aucune saisie. Les données ne permettent pas de dire si la page a été reconnue, abandonnée, ou si le clic vient d'un outil de sécurité. » Sans page de saisie : « Cette campagne ne comportait pas de page de saisie : seul le clic est mesuré. » |
| « Le signalement reste rare (0 %) : la plupart des destinataires n'ont pas alerté via les moyens de signalement suivis par Humely. Un message suspect non signalé ne peut pas être traité par l'équipe sécurité. » | Lourd ; suppose une équipe sécurité ; conclut sur 3 envois. | Sur échantillon suffisant : « Seuls 8 % des destinataires ont signalé l'e-mail. Un message suspect qui n'est pas signalé ne peut pas être traité. » Sur échantillon réduit : « Aucun signalement sur 3 envois : échantillon trop réduit pour conclure. » |
| « Le réflexe de signalement est présent (24 %, au-dessus du seuil de 15 %). » | Affirme « réflexe présent » avec un seuil interne ; contredit le Rapport direction (« à renforcer »). | « Le taux de signalement (24 %) dépasse le seuil de vigilance de 15 %. Dans le rapport de maturité, ce comportement reste noté 29/100 : les deux mesures ne portent pas sur la même chose (voir page x). » ou aligner les seuils. |
| « Amélioration significative du score de sensibilisation par rapport à la campagne précédente (+14 points). » | « Significative » ; compare deux scénarios. | « Le score passe de 70 à 84 par rapport à la campagne « Facture fournisseur ». Les deux campagnes n'avaient pas le même scénario ni les mêmes destinataires. » |
| « Organiser une nouvelle simulation ciblée sur les scénarios ayant généré le plus de clics, avec un rappel des indices de phishing à surveiller. » | Phrase générique, mot « scénarios » faux dans un rapport de campagne. | « Refaire un scénario de même difficulté auprès de Comptabilité et Commercial dans 6 à 8 semaines, après un rappel sur les demandes de paiement. » (La durée est une **proposition par défaut**, à marquer comme telle.) |
| « Suivre l'évolution du taux de clic, du taux de saisie d'identifiants et du taux de signalement lors de la prochaine campagne pour mesurer la progression. » | Vide : vrai pour tout le monde. | À **supprimer** (l'engagement est implicite) ou à remplacer par une action nommée. |
| « 2 saisies d'identifiants sur la page de simulation : lors d'une attaque réelle comparable, ces comptes auraient pu être exposés. C'est le comportement à traiter en premier. » | « Ces comptes » : on ne sait pas si l'identifiant saisi était réel ; « à traiter en premier » absent des priorités. | « 2 personnes ont validé le formulaire de la page de simulation. Dans une attaque réelle, ce geste aurait pu exposer leurs identifiants : c'est le comportement à traiter en premier. » **et** une action correspondante dans les priorités. |
| Rapport direction : « Encourager le signalement (16 personnes). 16 personnes signalent rarement (dimension « signalement » d'au moins 70/100 sur au moins 3 simulations). » | Répétition ; échelle de risque dans un document de maturité. | « 16 personnes ont signalé rarement leurs simulations. Encourager le signalement est l'action la plus utile à court terme. » (La règle technique en note.) |
| « Effet attendu, non garanti : Davantage de signalements, donc une détection plus rapide des vraies menaces. » (×3 identiques) | Formule répétée. | Garder la mention une fois en pied (« Effets attendus, non garantis ») ; supprimer des lignes. |
| « Fin de l'observation 6 octobre 2026 à 16:21 (Europe/Paris) (7 jours après le dernier envoi) » | Double parenthèse ; heure en notation anglo-saxonne. | « Fin de l'observation : 6 octobre 2026, 16 h 21 (7 jours après le dernier envoi) » |

### 7.2 Lignes de conduite

1. **Un chiffre par constat.** Un constat sans chiffre ni périmètre est supprimé.
2. **Séparer le fait, la lecture et l'action** (déjà amorcé par les étiquettes ; à tenir dans le texte, donc jamais de « recommandée » dans un constat).
3. **Jamais d'explication causale sans preuve.** « Reconnue ou abandonnée » doit disparaître ou devenir « les données ne permettent pas de dire ».
4. **Réserver les adjectifs** (« élevé », « significatif ») aux cas où un seuil **affiché** est franchi, avec le seuil dans la même phrase.
5. **Parler de personnes quand il s'agit de personnes** et d'envois quand il s'agit d'envois.
6. **Supprimer les formules passe-partout** : « Un clic isolé ne mesure ni le niveau de vigilance d'une personne ni le risque global… » est vraie, mais elle apparaît dans chaque rapport. Elle appartient à la méthode, une fois.
7. **Une terminologie.** « Identifiants saisis » dans le PDF, « Identifiants compromis » dans l'application (funnel). Choisir : « saisis » est plus juste (simulation) ; l'aligner dans l'interface.
8. **Unités typographiques** : « 16 h 21 », espace insécable avant « % » (déjà respectée), « e-mail » (déjà respecté), « Humely » : tenir une règle (« de Humely »).

### 7.3 Le « ton IA » : où il se voit encore

- Les quatre recommandations fixes, en particulier celle qui commence par « Suivre l'évolution ».
- La liste de limites, identique dans chaque rapport, avec le même ordre et les mêmes mots.
- La répétition systématique des mêmes tags à droite de chaque ligne.
- « Un clic isolé ne mesure ni… ni… » reproduit à l'identique dans tous les rapports.

La solution n'est pas d'ajouter de la variété artificielle : c'est de **ne garder que ce que les données justifient dans ce rapport-ci**, ce qui rend le texte spécifique par construction.

---

## 8. Recommandations graphiques

Direction artistique actuelle : bonne, à conserver. Principes pour la prochaine version.

1. **Un seul système pour tous les PDF.** Le Rapport direction reprend la grille, les polices incorporées (Geist, Source Serif 4), la couverture sobre, l'en-tête et le pied de page.
2. **Les graphiques parlent d'eux-mêmes** : étiquette directe sur chaque barre (nom court + valeur), pas de légende à décoder. Pour les campagnes, utiliser le nom raccourci et la date ; marquer d'un motif léger celles dont l'échantillon est réduit.
3. **Séparer visuellement le fiable du déductible.** Dans la barre de réactions : trois couleurs actives (signalé avant clic, clic ou visite, saisie), plus **un seul** segment neutre « Pas d'action constatée » qui réunit « aucune réaction » et « ouvert sans clic » avec une note « inclut les ouvertures non détectées ». Cela supprime le faux sentiment de précision sur l'ouverture.
4. **Séparer « signalé avant » de « signalé après un clic »** dans la même barre, avec deux nuances de vert : le lecteur voit la détection et la réparation.
5. **Chaque taux montre son effectif** : « 20 % (21/107) » ; en dessous d'un minimum, le taux est atténué et accompagné de « n = 3 ».
6. **Courbe par campagne plutôt que par jour d'envoi** quand il y a peu de jours : quatre points reliés ne sont pas une tendance. Au besoin des points seuls, sans ligne.
7. **Sommaire** : supprimé sous 10 pages ; sinon une colonne de sections sur la couverture.
8. **Étiquettes de nature** : conserver sur les phrases d'analyse, les enlever des tableaux de chiffres.
9. **Espace** : les pages à 58 % de remplissage ne sont pas un défaut, mais la place libérée doit servir à l'analyse (la carte du leurre, l'écart de groupe commenté), pas à rester vide.
10. **Impression en noir et blanc** : non testée ici ; les couleurs de résultat ont un libellé, mais le vert et le bleu de la barre de réactions risquent de se confondre en niveaux de gris. **[Hypothèse]** à vérifier sur une impression test.
11. **Mode accessible** : la structure marquée (titres, signets) existe pour le sommaire ; l'accessibilité du PDF (balises) n'est pas auditée. **[Hypothèse]**

---

## 9. Matrice de priorisation

**Rappel de convention** : *Constaté* = vu dans un PDF ou démontré par le code ; *Proposé* = amélioration.

### P0 : critique avant commercialisation

| ID | Problème (constaté) | Où | Pourquoi c'est grave | Solution | Bénéfice | Complexité | Dépendances |
|---|---|---|---|---|---|---|---|
| **P0-01** | Barre « Signalé » ≠ taux de signalement (21 / 26, 4 / 7). Sous-titre « y compris après un clic » faux ; définition (« Signaler après un clic compte comme un signalement ») contradictoire avec la barre. Sous-titre de « Identifiants saisis » faux pour qui a saisi puis signalé. (D-01) | Synthèse, Définitions (`report-content.ts:77,81,170`) | Deux chiffres différents pour la même chose sur la même page : un lecteur attentif perd confiance dans **tous** les chiffres. | Corriger les textes (sous-titres, définition) **et** exposer les deux catégories : « Signalé avant tout clic » et « Signalé après un clic » ; la phrase de synthèse indique « dont 5 après un clic ». | Cohérence immédiate ; met en valeur le réflexe de réparation. | Faible | Texte seul ; la barre à six catégories touche aussi `render.ts` et `OUTCOME_ORDER` |
| **P0-02** | Un échantillon de 3 personnes produit des alertes en synthèse (J-01). | Synthèse du rapport de campagne et d'organisation (`report-content.ts` : `findings`, `priorities`, `deltaOf`) | Informations trompeuses : un clic unique donne « particulièrement élevé » et deux actions prioritaires. | Seuil minimal d'échantillon (le code connaît déjà 20, `report-content.ts:135`, à rendre configurable ou constant partagé) : en dessous, **ni constat chiffré, ni priorité, ni delta de score** ; une phrase de synthèse en tête : « Échantillon trop réduit pour conclure (3 envois). Les chiffres sont fournis à titre indicatif. » Exclure ou grisier ces campagnes dans les courbes d'organisation. | Évite la perte de crédibilité la plus grave. | Faible à moyenne | `reports.service` pour exclure les campagnes des courbes ; test Jest du modèle |
| **P0-03** | Interprétation présentée comme un fait (« reconnue ou abandonnée »), y compris sans page de saisie (J-02). | Lecture des résultats (`report-content.ts:128`) | Affirme ce que les données ne permettent pas de savoir. | Voir §7. Dépend de `campaign.hasLandingPage` et de `visited`. | Intégrité éditoriale. | Faible | Aucune |
| **P0-04** | Lecture et priorités se contredisent (« à traiter en premier » / « Suivre l'évolution »). (A-01) | Synthèse, Analyse | Le document dit deux choses ; le lecteur ne sait pas quoi retenir. | Une règle simple : toute phrase de lecture qui qualifie un comportement de prioritaire déclenche une action correspondante ; sinon la phrase est reformulée sans « priorité ». | Cohérence. | Faible | Aucune (module éditorial pur) |
| **P0-05** | Deux PDF, deux verdicts sur le signalement pour la même organisation et la même période : « présent » (simulation) / « à renforcer en priorité » (direction). Deux scores (78 et 69) sans passerelle. (§3.3) | Rapport d'organisation, Rapport direction | Un directeur recevant les deux conclut que le produit se contredit. | Unifier le vocabulaire (« seuil de vigilance » contre « niveau de maturité ») **et** ajouter un renvoi croisé qui explique la différence de mesure ; à terme, un seul document. | Crédibilité de la marque. | Moyenne | Module Risque ; décision produit |
| **P0-06** | Brouillon, organisation vide et période vide génèrent six pages de texte standard avec une contradiction (D-06). | Contrôleurs, `render.ts` | Livrer six pages « vides » à un client donne l'impression d'un produit inachevé. | Refuser la génération (HTTP 409 avec message) pour une campagne non envoyée, ou produire un document d'une page. Corriger la contradiction « résultats partiels / aucun résultat ». | Finition. | Faible | UI : le bouton est déjà inactif sur la page ; la route et l'e-mail ne le sont pas |

### P1 : priorité élevée

| ID | Problème | Où | Solution | Bénéfice | Complexité | Dépendances |
|---|---|---|---|---|---|---|
| P1-01 | Le détail par campagne est relégué en dernière page, avec UUID, sans scénario ni score (F-02, M-02). | `render.ts:340-353` | Section « Résultats par campagne » en page 3 ; UUID dans l'annexe ; ajouter scénario, difficulté, score, marqueur de petit échantillon. | Comparaison immédiate des simulations. | Faible à moyenne | Scénario dans `ReportOverview.campaigns` |
| P1-02 | Graphique des scores sans noms ni valeurs sauf la dernière barre (F-01). | `canvas.ts` : `scoreColumns` | Étiquettes sur chaque barre ; tri chronologique ; échantillon réduit marqué. | Lisibilité, preuve de progression. | Faible | Aucune |
| P1-03 | Deux « moyennes » du score (78 et 77) (D-02). | `render.ts:240`, `report-content.ts` | Une seule mesure et son libellé (« moyenne pondérée par les envois ») sur le graphique, ou retirer la ligne. | Cohérence. | Faible | Aucune |
| P1-04 | Le leurre est absent du rapport de campagne (M-01). | `report-content.ts`, `reports.service.ts` | Ajouter catégorie, difficulté, objet, expéditeur, signes d'alerte au modèle et une carte « Le leurre » en page 2. | Interprétation correcte des taux ; valeur pédagogique du rapport. | Moyenne | Lecture du scénario côté API |
| P1-05 | Recommandations génériques et fixes (A-02). | `reports.service.ts:228-242` | Moteur de recommandations par règles (écart de groupe nommé, saisies, signalement, formation non affectée) avec sa raison chiffrée ; supprimer « Suivre l'évolution… ». | Cœur de la valeur « aide à la décision ». | Moyenne à élevée | Données de groupes ; règles à valider avec le produit |
| P1-06 | Règle d'écart de groupe absente du rapport de campagne (A-05, 3.2). | `campaign-funnel.ts` : `buildInsights` | Appliquer la même règle `GROUP_DEVIATION` au rapport de campagne. | Cible les actions. | Faible | Passer la population à `buildInsights` |
| P1-07 | Part du personnel concernée absente (A-04, M-03). | `reports.service.ts` | Calculer et afficher « x personnes sur n ont cliqué au moins une fois » (comptage seulement). | Parle en salariés, mesure la récidive. | Moyenne | Agrégation par employé (module Risque) ; seuil de confidentialité |
| P1-08 | Score : « aucune interaction » = 90, « ouvert » = 75, alors que l'ouverture est non fiable (J-07). | `awareness-score.ts` | Décision produit : soit rapprocher les deux valeurs, soit publier l'effet du pixel. Au minimum, le dire à côté du score. | Valeur vedette plus défendable. | Moyenne (décision produit, historique de scores à recalculer) | Migration de sens des scores historiques : **ne pas changer sans plan** |
| P1-09 | « Périmètre des chiffres : Toute l'organisation » dans un rapport de campagne (D-05). | `report-content.ts` | « Destinataires de la campagne (32 sur 36 personnes) ». | Exactitude. | Faible | Aucune |
| P1-10 | La barre repose pour 61 % sur l'ouverture, non fiable (3.4). | `report-content.ts`, `render.ts` | Fusionner « Aucune réaction » et « Ouvert, sans clic » en « Pas d'action constatée » avec note. | Honnêteté de la représentation. | Faible | Aucune |
| P1-11 | Comparaison « campagne précédente » sans scénario ni échantillon (J-03). | `campaign-funnel.ts`, `report-content.ts` | Nommer la campagne comparée et son scénario ; supprimer « significative » ; ne pas comparer si n < minimum. | Intégrité de la comparaison. | Faible | Aucune |

### P2 : amélioration significative

| ID | Problème | Solution | Complexité |
|---|---|---|---|
| P2-01 | Signalement avant / après clic non exposé (M-06) ; rapidité de réaction (M-05). | Ajouter à la page « Comportements ». | Moyenne |
| P2-02 | Interactions écartées invisibles (M-04). | Une ligne « N clics automatiques et M interactions tardives écartés ». | Faible |
| P2-03 | Suivi de formation en une ligne vide (M-08). | Section réelle ou phrase en page 2. | Faible à moyenne |
| P2-04 | Sommaire de deux pages pour 8 pages (F-08). | Le retirer sous 10 pages. | Faible |
| P2-05 | Étiquettes de nature répétées (F-09). | Les garder sur les phrases, pas sur les tableaux. | Faible |
| P2-06 | « Constats » tagué « OBSERVÉ » quand il n'y a rien à constater (J-05) ; recommandation dans un constat (J-04). | Séparer fait / action ; ne pas étiqueter l'absence. | Faible |
| P2-07 | Hypothèse « équipe sécurité » (J-06). | Reformuler (voir §7). | Faible |
| P2-08 | Seuil de confidentialité contourné sans marque dans le PDF (D-07). | Mention sur la couverture et la preuve : « Périmètre inférieur au seuil de confidentialité (4 personnes) : diffusion restreinte ». | Faible |
| P2-09 | Rapport direction hors système graphique et vocabulaire, échelle de risque dans un document de maturité (F-03, 3.3). | Réaligner sur `Canvas`/`theme.ts`, reformuler la règle de signalement. | Moyenne |
| P2-10 | Tableau « Indicateurs mesurés » : « Ce qui est compté » tautologique (« Taux de clic » pour « Clic sur le lien »). | Phrases réelles ou supprimer la colonne. | Faible |
| P2-11 | Colonnes en double « Personnes / Envois » dans le rapport de campagne. | Masquer « Envois » si égal à « Personnes ». | Faible |

### P3 : finitions premium

| ID | Problème | Solution |
|---|---|---|
| P3-01 | Noms de fichier : UUID (F-04), accents perdus (F-05), identiques d'un filtre à l'autre (F-06). | `rapport-campagne-<nom-slugifié>-AAAA-MM-JJ.pdf` ; slug avec normalisation NFD ; suffixe de groupe ou de période. |
| P3-02 | « 16:21 », double parenthèse (F-07). | « 16 h 21 » ; une seule parenthèse. |
| P3-03 | Graphique de tendance : points hétérogènes reliés, dates partielles (3.4). | Points seuls, étiquettes complètes, taille proportionnelle à l'échantillon. |
| P3-04 | Impression noir et blanc de la barre de réactions (hypothèse). | Test d'impression, motifs si nécessaire. |
| P3-05 | PDF balisé et accessible (hypothèse). | Vérifier et ajouter titre de document, langue, balises. |
| P3-06 | Version « édition client » : possibilité de ne pas faire figurer l'annexe de preuve, d'ajouter le logo et le nom du cabinet pour les revendeurs (le white label existe déjà côté e-mail). | Option d'export. |

---

## 10. Évaluation chiffrée sur 10

Notation sans complaisance : **8 / 10 correspond à un niveau réellement élevé** (comparable à un livrable de cabinet).

| Dimension | Note | Justification |
|---|---|---|
| **Pertinence métier** | **5,5** | Les indicateurs retenus sont les bons (clic, saisie, signalement, score), la méthode est exposée. Mais le rapport ignore le leurre, les écarts entre campagnes, la récidive, la rapidité, la formation de suivi : ce qui rend un taux interprétable. |
| **Qualité et fiabilité des données** | **6,5** | Chiffres cohérents entre eux dans les sommes et le score (recalculés). Pénalisée par la contradiction 21 / 26, la double moyenne 78 / 77, le périmètre « toute l'organisation » d'une campagne partielle, et un score qui dépend d'un pixel non fiable. |
| **Qualité de l'analyse et des interprétations** | **4** | Quatre phrases fixes déclenchées par des seuils ; conjecture présentée comme fait ; conclusions sur 3 envois ; lecture et priorités contradictoires. C'est la dimension la plus faible. |
| **Valeur ajoutée pour le client** | **5** | Le document restitue bien l'information du tableau de bord ; il n'apporte pas ce que le tableau de bord ne donne pas déjà (analyse, ciblage, plan d'action). |
| **Structure documentaire** | **6,5** | Ordre logique, une section par page, rythme régulier. Mais le détail par campagne est en annexe, la lecture arrive en page 6, la synthèse ne conclut pas. |
| **Lisibilité** | **7,5** | Hiérarchie claire, interlignage et marges généreux, phrases courtes. Quelques phrases lourdes (« n'ont pas alerté via les moyens… suivis par Humely »). |
| **Qualité graphique** | **7** | Identité sobre et cohérente (8 sur la typographie et la grille) ; le Rapport direction et les graphiques tirent la note vers le bas. |
| **Qualité des visualisations** | **5** | La barre de réactions et le graphique par groupe sont bons. Le graphique des scores n'a ni nom ni valeur, la tendance relie des points hétérogènes, la barre mélange fiable et indicatif. |
| **Qualité rédactionnelle** | **5,5** | Orthographe, grammaire et typographie sont corrects (aucune faute relevée, apostrophes et espaces correctes). Mais ton répétitif, formules passe-partout, tournure « ont conduit à » et conjectures. Orthographe et grammaire : aucune faute relevée dans les textes que j'ai lus (les huit PDF principaux ; les pages de méthode sont identiques d'un PDF à l'autre). |
| **Niveau de finition professionnelle** | **7** | Aucun débordement, polices incorporées, sommaire cliquable, test de charge sans casse. Retirent des points : noms de fichier, rapports vides à six pages, double parenthèse. |
| **Cohérence globale** | **5** | Deux familles de PDF, deux verdicts contradictoires, un vocabulaire qui change (« saisis » / « compromis », « seuil » / « maturité »). |
| **Potentiel commercial** | **6** | Une base technique et éditoriale rare (honnêteté, traçabilité, confidentialité) qui deviendrait un argument de vente réel avec une vraie analyse. Aujourd'hui, la valeur perçue est celle d'un export soigné. |

**Note globale : 6,0 / 10.**

### Réponse sans ambiguïté

> **En l'état, ce rapport est-il suffisamment qualitatif pour être commercialisé auprès de clients exigeants ?**
> **Non.**

**Ce qui bloque, précisément :**

1. Six défauts P0 qui produisent des chiffres ou des conclusions contradictoires ou trompeuses (§9). Un client exigeant les trouve ; un seul suffit à discréditer le reste.
2. Une analyse qui se limite à quatre phrases fixes. Elle ne justifie pas, seule, un tarif d'abonnement : le tableau de bord donne déjà les mêmes chiffres.
3. Deux documents de ton et de verdict différents pour une même organisation.

**Ce qui ne bloque pas** : la mise en page, la typographie, la robustesse, la rigueur des chiffres bruts, la politique de confidentialité.

**Conditions pour un lancement** : (a) pour des clients pilotes : tous les P0 corrigés ; (b) pour des clients exigeants : les P0, plus P1-01, P1-02, P1-04, P1-05 et P1-07.

---

## 11. Roadmap de mise à niveau

### Chantier 1 : Fiabilité éditoriale (P0-01 à P0-04, P0-06) : environ 3 à 5 jours

**Nature : contenu éditorial et gabarit seulement.** Aucune logique métier ne change, hormis le refus de génération pour un rapport vide.

- Corriger les libellés et la définition de la barre, exposer « signalé avant » / « signalé après » (P0-01).
- Seuil d'échantillon partagé et règle « pas de verdict sous le minimum » (P0-02).
- Remplacer la conjecture et conditionner par `hasLandingPage` (P0-03).
- Règle « une priorité dans la lecture implique une action » (P0-04).
- Refuser ou réduire à une page les rapports vides (P0-06).

**Critères de fin.**
- Aucun chiffre d'une barre ne contredit une case chiffre du même document (test Jest de cohérence sur `ReportModel`).
- Un rapport de 3 envois ne contient aucun constat chiffré ni priorité ni delta de score.
- Aucune phrase « reconnue ou abandonnée » ne subsiste.
- Une campagne en brouillon ne produit pas six pages.

### Chantier 2 : Structure et visualisations (P0-05 partie vocabulaire, P1-01, P1-02, P1-03, P1-09, P1-10, P1-11, P2-04, P2-05, P2-11) : environ 1 semaine

**Nature : gabarit PDF et modèle éditorial ; une petite extension de `ReportOverview`** (scénario dans `campaigns[]`).

- « Résultats par campagne » en page 3 ; annexe condensée.
- Étiquettes sur le graphique des scores ; une seule moyenne.
- Barre de réactions à trois couleurs actives et un segment neutre.
- Sommaire retiré sous 10 pages ; étiquettes de nature ciblées.

**Critères de fin.** Chaque campagne du rapport est identifiable dans le graphique ; le rapport de 4 campagnes tient en 7 pages ou moins sans page vide ; test visuel de non-régression sur les 12 jeux de cas.

### Chantier 3 : Analyse (P1-04, P1-05, P1-06, P1-07, P2-01, P2-02, P2-03) : environ 2 à 3 semaines

**Nature : logique métier.** Touche `reports.service.ts`, `campaign-funnel.ts`, et la lecture du scénario.

- Ajouter au modèle : scénario complet, personnes distinctes, réactions écartées, délais (à valider par requête sur `campaign_events`).
- Moteur de recommandations par règles, avec raison chiffrée.
- Règle d'écart de groupe pour les campagnes.
- Section « Comportements » et « Formation de suivi ».

**Critères de fin.** Chaque action proposée cite un chiffre et un périmètre ; aucune recommandation ne dépend d'une donnée absente ; le Jest de `report-content` couvre les cas : sans groupe, sans scénario, sans formation, petit échantillon, groupe sous seuil.

### Chantier 4 : Unification des documents (P0-05, P2-09, P2-08) : environ 1 à 2 semaines

**Nature : décision produit puis développement.** Choisir entre fusionner le Rapport direction dans le rapport d'organisation (section « Maturité ») ou le garder séparé avec le même gabarit.

**Critères de fin.** Un même comportement n'a pas deux verdicts ; un renvoi croisé explique l'écart des deux mesures ; le Rapport direction utilise `Canvas`, `theme.ts` et les polices incorporées.

### Chantier 5 : Finitions (P3-01 à P3-06) : environ 2 à 3 jours

Noms de fichier lisibles et accentués ; heures « 16 h 21 » ; test d'impression noir et blanc ; balisage d'accessibilité ; option « édition client ».

**Critères de fin.** Un téléchargement porte un nom parlant, unique par filtre ; le PDF s'imprime lisiblement en niveaux de gris.

### Dépendances

```
Chantier 1 ─┬─> Chantier 2 ─┬─> Chantier 3
            │               └─> Chantier 4
            └─> (livrable minimal pour clients pilotes)
Chantier 5 : indépendant, en parallèle.
```

### Ce qui peut être fait **uniquement dans les gabarits** (sans toucher à la logique métier)

P0-01 (texte), P0-02 (muet sous le minimum, dans `report-content.ts`), P0-03, P0-04, P1-02, P1-03, P1-09, P1-10, P2-04, P2-05, P2-06, P2-07, P2-10, P3-02. Environ 60 % des défauts constatés.

### Ce qui exige une évolution de la logique métier

P0-05 (décision produit), P0-06 (refus de génération), P1-01 (scénario dans l'`overview`), P1-04, P1-05, P1-06, P1-07, P1-08 (score), P1-11, P2-01 à P2-03.

### Risques à surveiller

- **Ne pas modifier le score (P1-08) sans plan de migration** : les scores historiques deviendraient incomparables. À traiter en décision produit, avec versionnement du modèle (comme `HRM_V1` pour le risque).
- **Confidentialité** : toute nouvelle statistique « par personne » (M-03) doit respecter le seuil de confidentialité et rester un comptage.
- **Ne pas inventer de repère sectoriel (M-11).**

---

## 12. Verdict commercial

**Niveau de préparation : 6 / 10. Prêt pour des clients pilotes une fois les P0 corrigés (environ une semaine) ; pas prêt pour des clients exigeants avant les chantiers 1 à 3 (environ quatre à six semaines au total).**

### Conditions à remplir avant le lancement

1. **Aucune contradiction chiffrée** dans un même document (P0-01, P1-03).
2. **Aucune conclusion sur un petit échantillon** (P0-02, P1-11).
3. **Aucune conjecture présentée comme un fait** (P0-03).
4. **Cohérence entre lecture, constats et priorités** (P0-04).
5. **Un seul vocabulaire et un seul verdict** entre rapport de simulation et rapport direction, ou un renvoi explicite (P0-05).
6. **Pas de rapport vide de six pages** (P0-06).
7. Pour le segment exigeant : **détail par campagne et leurre** (P1-01, P1-04), **recommandations spécifiques** (P1-05) et **une mesure par personne** (P1-07).

### Pourquoi cette base vaut la peine d'être poursuivie

La plupart des éditeurs concurrents exportent un tableau de bord imprimé. Ce produit a déjà ce que les concurrents n'ont pas : une méthode écrite, des limites assumées, des étiquettes Observé / Calculé / Interprétation, un seuil de confidentialité appliqué et une mise en page propre. Ce capital est précieux et fragile : **chaque contradiction non corrigée l'entame**. La priorité n'est pas d'ajouter des pages ni des graphiques ; c'est de rendre la synthèse digne de confiance, puis de lui faire dire quelque chose.

### Question finale du cahier des charges

> *Si ce rapport était présenté à un directeur général, un directeur technique ou un client particulièrement exigeant, qu'est-ce qui pourrait lui faire perdre confiance ? Qu'est-ce qui lui manquerait ? Qu'est-ce qui pourrait lui faire penser que ce produit est exceptionnel ?*

- **Perdre confiance** : « Signalé 21 » en barre et « 26 signalements » dans la phrase juste au-dessus ; une campagne de trois personnes qualifiée de « particulièrement élevée » ; deux documents qui se contredisent sur le signalement.
- **Ce qui lui manquerait** : quel groupe, quel e-mail, quelle action, et si cela s'améliore.
- **Ce qui le convaincrait que le produit est exceptionnel** : un rapport qui dit, avec ses chiffres et ses réserves, « voici ce qui s'est passé, voici ce que cela ne permet pas de dire, voici les trois choses à faire d'ici la prochaine simulation », et dont chaque ligne peut être vérifiée. L'ossature existe déjà ; il reste à lui faire porter l'analyse.

---

## Annexe A. Jeux d'essai utilisés

Organisation jetable « Delmas Ingénierie » (36 personnes) : Comptabilité (8), Commercial (11), Direction (4), Support client (9), Bureau d'études (4).

| Campagne | Destinataires | Clics | Saisies | Signalements | Score | Remarque |
|---|---|---|---|---|---|---|
| Facture fournisseur à régler | 36 | 12 (33 %) | 2 (6 %) | 7 (19 %) | 70 | avec page de simulation |
| Colis en attente de livraison | 32 | 2 (6 %) | 0 | 7 (22 %) | 84 | Direction exclue |
| Mise à jour de votre messagerie | 36 | 6 (17 %) | 0 | 12 (33 %) | 81 | sans page de simulation |
| Test pilote : équipe projet | 3 | 1 | 0 | 0 | 73 | petit échantillon |
| Brouillon : ransomware | 5 prévus | 0 | 0 | 0 | : | non envoyée |

Jeux de PDF : `org-90d` (10 p.), `org-30d` (9 p.), `org-7d` sans résultat (6 p.), `org-group-commercial` (9 p.), `org-group-direction` 4 personnes (9 p.), `org-empty` (6 p.), 4 rapports de campagne (8 p.), brouillon (6 p.), `risk-direction` (1 p.), plus un rendu de charge de 12 pages.

Les fichiers et les captures de ces essais se trouvent dans le dossier temporaire de la session (`.../scratchpad/pdfaudit/out`), hors du dépôt.

## Annexe B. Rapprochements de chiffres vérifiés

- Barre de réactions, organisation 90 j : 21 + 32 + 33 + 19 + 2 = **107** = envois. ✓
- Signalements : `counts.reported` = 26 ; `behaviorBreakdown.REPORTED` = 21 ; `reportedAfterFailureUnique` = 3 + 0 + 2 = 5 ; 26 − 5 = 21. ✓ (l'écart est exactement la population « signalé après une erreur »)
- Score d'organisation : (70×36 + 84×32 + 81×36 + 73×3) / 107 = **78,0** ; moyenne simple des quatre scores = **77** (graphique, ligne pointillée). ✓
- Taux de clic, 90 j : 21 / 107 = 19,6 % → **20 %**. ✓
- Campagne « Facture » : 12 / 36 = 33 % ; 2 / 36 = 5,6 % → 6 % ; 7 / 36 = 19,4 % → 19 %. ✓
- Écart de groupe « Comptabilité » (campagne « Facture ») : 50 % − 33 % = 17 points ≥ 15 : la règle du code (`reports.service.ts:221`) le signalerait dans un rapport d'organisation, pas dans un rapport de campagne. ✓

## Annexe C. Références de code citées

| Sujet | Fichier |
|---|---|
| Contenu éditorial (phrases, tags, limites) | `api/src/reports/pdf/report-content.ts` (`OUTCOME_LABELS` l.76-82 ; `analysisOf` l.120-140 ; `definitionsOf` l.161-174 ; `buildReportModel` l.202+) |
| Composition des pages | `api/src/reports/pdf/render.ts` (couverture l.40, synthèse l.142, résultats l.208, analyse l.304, méthode l.319, preuve l.332, en-tête et pied l.363) |
| Répartition des réactions | `api/src/campaigns/campaign-funnel.ts` (`computeBehaviorBreakdown` l.177-190, `buildInsights`) |
| Score | `api/src/campaigns/awareness-score.ts` (`scoreRecipient`) |
| Seuils | `api/src/reports/thresholds.ts` |
| Insights et recommandations d'organisation | `api/src/reports/reports.service.ts` (l.200-242, seuil de confidentialité l.319) |
| Fenêtre d'observation | `api/src/reports/measurement.ts` |
| Noms de fichier | `reports.controller.ts` l.79 et 122 ; `campaigns.controller.ts` l.237 ; `campaign-report-mailer.service.ts` l.81 |
| Rapport direction | `api/src/risk/risk-export-pdf.service.ts` (Helvetica l.56, 107-117) |
