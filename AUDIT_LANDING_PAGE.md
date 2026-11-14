# Audit de la landing page Humely

> **Mise à jour du 2026-11-06 (soir), à lire d'abord.** À la demande du propriétaire, **le décor d'origine a été rétabli** (fonds en dégradé et halos, pastilles en capitales, texte à dégradé, boutons arrondis, couleurs propres à chaque module) **avec les textes de la refonte**. Les décisions de direction artistique des §5 (problèmes I1 à I3, O1), §9 (« Direction artistique ») et la ligne « Direction artistique » du §A ci-dessous décrivent donc un parti pris sobre **abandonné** ; elles sont conservées comme analyse. Les mesures Lighthouse du §B concernent ce décor sobre : elles ne s'appliquent plus telles quelles (voir §F).
> Conservés : tous les textes, la structure en 9 sections, les captures réelles, le menu mobile, le canal « devis », les formules sur l'accueil, le SEO, les correctifs de contraste et de cibles tactiles.

Date : 2026-11-06. Périmètre : page d'accueil `/` (et son en-tête, son pied de page, ses CTA), avec lecture de `/tarification`, `/partenaire`, `/contact`, `/signup` et des pages produit pour la cohérence.
Cet audit prolonge un premier travail documenté dans `docs/saas-growth-transformation/` (audit produit, concurrence, plan). Il est volontairement plus sévère : l'état de départ de cette mission est la page **déjà retravaillée une fois** (version du 2026-11-06 matin), pas la page d'origine.

## 0. Méthode, outils et limites

| Élément | Détail |
|---|---|
| Rendu réel | Chromium (Playwright) sur `http://localhost:3000` (même machine que `http://192.168.1.195:3000`, qui répond 200). 4 tailles : 1440×900, 1280×720, 820×1180, 390×844 |
| Mesures de performance | Lighthouse 12 sur le **build de production** (`next start`), pas sur le serveur de dev. Mobile (émulation par défaut) et bureau |
| Référence visuelle | notion.com/fr rendu dans le même navigateur, mesures CSS relevées (voir §9) |
| Produit | Code lu (plans, droits, essai, contact, signup), application parcourue avec une organisation jetable `@example.com` (supprimée ensuite) |
| **Non fait** | Pas de test utilisateur, pas de données de conversion, pas de test avec un lecteur d'écran réel, pas de test sur appareils physiques |

Stack constatée : Next.js 16 (App Router), React 19, Tailwind 4, polices Geist (Google Fonts via `next/font`), lucide-react. Pages vitrine dans `web/src/app/(marketing)/`, composants dans `web/src/components/marketing/`. Prix : `web/src/lib/pricing.ts` (miroir serveur manuel : `api/src/billing/pricing.ts`). Essai : 14 jours (`TRIAL_PERIOD_DAYS`). Paiement : Stripe (Checkout), déclenché après inscription. Mesure d'audience maison, sans cookie (`marketing-events`).

Palette en place (à conserver) : texte `slate-900`, action `indigo-600` (survol `indigo-500`), accent `violet-600`, encre de marque `#1E1B4B`, violet de marque `#7C3AED`, neutres `slate`. Statuts : émeraude / ambre / rouge réservés à leur sens (solide / à pratiquer / à renforcer).

## 1. Diagnostic général

**Verdict : la page est honnête, mais elle n'est pas encore une page qui vend.**

Ce qu'elle réussit : une promesse sobre, aucune preuve inventée, un ton respectueux, un prix public. Ce qui l'empêche de convaincre un décideur :

1. **Elle ressemble à un modèle SaaS générique.** Fond pastel différent à chaque section (indigo, rose, ambre, cyan, ciel), dégradés sur le texte, halos flous, cartes arrondies partout, pastilles en capitales. C'est exactement ce que le cahier des charges demande d'éviter, et l'opposé de la retenue de la référence visée.
2. **Elle montre des interfaces qui n'existent pas.** Le visuel du héros, la barre « compétences par thème » et l'« espace salarié » sont des maquettes dessinées pour l'occasion, légendées « illustratif ». C'est honnête dans la forme, mais le produit réel est bien meilleur que ces maquettes (voir la capture du héros ci-dessous) et la règle du projet est de ne pas fabriquer d'interface.
3. **Elle n'a qu'un canal de conversion.** Aucune demande de devis, alors que c'est un objectif explicite. Les revendeurs sont relégués à un lien « Cabinets » en navigation et à une carte « Pour qui ».
4. **Elle est inutilisable au menu sur mobile.** Sous 768 px, la navigation disparaît (`hidden md:flex`) sans menu de remplacement : un visiteur sur téléphone n'a ni Tarifs, ni FAQ, ni Contact, ni Cabinets dans l'en-tête.
5. **Elle ne présente pas les offres là où la décision se prend.** Une ligne de prix sur l'accueil ; les trois formules ne sont visibles qu'en quittant la page.
6. **La preuve de confiance est vide**, et ce n'est pas réparable par le code : aucun client, aucune certification, hébergeur non désigné (voir §11).

## 2. Points forts à conserver

- La **page post-clic** est un vrai atout produit : le message est rejoué tel qu'il a été reçu, avec des indices nommés (« Où dans le message », « Pourquoi c'est suspect », « Le risque », « Ce qu'il fallait faire »). C'est l'argument le plus concret du site.
- **Prix publics, calculateur et essai de 14 jours** : tous les concurrents étudiés vendent par la démonstration commerciale.
- **Ton** : bienveillant, jamais alarmiste ; cohérent avec la charte.
- **Honnêteté éditoriale** (« non vérifiable » plutôt qu'un faux « tout va bien », mention des exemples fictifs).
- **Accessibilité de base** : un seul `h1`, lien d'évitement, aucun débordement horizontal, 96 % au score d'accessibilité Lighthouse.
- **Mesure d'audience respectueuse** (pas de bandeau cookies requis).

## 3. Mesures de départ (Lighthouse, build de production)

| Page | Appareil | Perf. | Access. | Bonnes prat. | SEO | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|
| `/` | Mobile | 87 | 96 | 100 | 92 | 3,6 s | 190 ms | 0 |
| `/` | Bureau | 99 | 96 | 100 | 92 | 1,0 s | 0 ms | 0 |
| `/tarification` | Mobile | 90 | 100 | 100 | 92 | 3,3 s | 160 ms | 0 |

Causes relevées sur l'accueil mobile :
- **Logo servi en PNG de 115 Ko, non optimisé, pour un affichage de 86 px** (`HumelyLogo` utilise `unoptimized`) : 109 Ko de gain estimé sur les images dimensionnées.
- **Canonical jugée invalide** : la balise est relative (`/`) car aucune base d'URL (`metadataBase`) n'est définie. C'est ce qui coûte les 8 points de SEO.
- **Contrastes insuffisants** : texte de 11 px en `slate-400` dans la maquette du héros.
- CSS bloquant le rendu (610 ms estimées), JavaScript inutilisé (29 Ko), préconnexion à l'API manquante.
- Élément LCP = le paragraphe du héros : le rendu dépend du CSS et des polices, pas d'une image.

## 4. Audit section par section (page d'accueil actuelle)

| # | Section | Pertinence | Clarté | Confiance | Verdict et action |
|---|---|---|---|---|---|
| 0 | En-tête | Moyenne | Mauvaise | — | **Refaire** : 6 entrées + 2 menus déroulants au bureau, rien sur mobile. Cible : 4 entrées, un seul menu « Produit », deux CTA, un vrai menu mobile |
| 1 | Hero | Forte | Moyenne | Faible | Le titre « Un clic devient un cours. Un cours devient un réflexe. » est élégant mais **ne dit pas ce que le produit est** ; il suppose que le visiteur connaît déjà la sensibilisation au phishing. Visuel = maquette. **Refaire** : titre descriptif, capture réelle, deux CTA (essai / devis) |
| 2 | Le problème | Forte | Bonne | Moyenne | Trois cartes génériques. **Garder le fond, changer la forme** : trois constats typographiques, sans cartes ni pastilles de couleur |
| 3 | Le moment du clic | Forte | Bonne | Bonne | Meilleure idée de la page, mais la capture est basse définition et sa légende anxieuse. **Garder**, l'intégrer à la section « comment ça marche » plutôt que d'en faire une section isolée |
| 4 | La boucle | Forte | Bonne | Moyenne | Une frise de 6 étapes dont les puces colorées (6 couleurs) n'apportent rien. **Fusionner** avec 3 et réduire à 4 étapes dans une seule couleur |
| 5 | Simulations crédibles | Forte | Bonne | Bonne | Bien (capture réelle). **Garder** dans la grille « comment ça marche » |
| 6 | Risques humains | Forte | Moyenne | Faible | Barres de compétences **inventées**. **Supprimer la maquette**, garder le message ; visuel réel à fournir (brief) |
| 7 | Vos équipes | Forte (objection n°1) | Bonne | Moyenne | Bon contenu, mais « espace salarié » est une maquette. **Garder le texte, supprimer la maquette** |
| 8 | Et aussi (Sentinel, League) | Moyenne | Moyenne | Faible | Sentinel n'a jamais tourné sur un vrai tenant : **une ligne**, pas une section. La League est un détail d'offre : la retirer de l'accueil, la garder dans la comparaison des offres |
| 9 | Pour qui | Moyenne | Moyenne | — | Trois cartes dont une « Cible principale » : superflu, **supprimer**. Le ciblage passe dans le titre du héros et la bande revendeurs |
| 10 | Prix en bref | Forte | Moyenne | Moyenne | Un paragraphe. **Remplacer** par une vraie présentation des formules |
| 11 | FAQ | Forte | Bonne | Bonne | Garder, **élargir à 6 questions** dont la question du devis et de la facturation |
| 12 | CTA final | Forte | Bonne | — | Un seul canal. **Ajouter le devis** |
| — | Pied de page | Moyenne | Moyenne | — | Dégradé + deux halos + grande mascotte : **calmer**. Le lien « Plan du site » mène à un fichier XML : à retirer |

Sections inutiles : « Pour qui » (cartes), League sur l'accueil. Sections trop longues : « Et aussi », « Vos équipes ». Répétitions : l'idée « tout se fait tout seul » apparaît 5 fois (héros, boucle, automatisation, équipes, CTA).

## 5. Problèmes classés et solutions

### Critique (nuit à la compréhension, à la confiance ou à la conversion)

| # | Problème | Solution précise |
|---|---|---|
| C1 | Titre du héros qui ne nomme pas le produit | « Entraînez vos équipes au phishing, sans y passer vos journées. » Dit **quoi** (entraîner au phishing), **pour qui** (vos équipes), **le bénéfice** (gain de temps). Sous-titre : le mécanisme en une phrase |
| C2 | Visuel du héros fabriqué | Remplacer par la capture réelle de l'enquête guidée (déjà prise, `hero-indices.jpg`) |
| C3 | Pas de canal « devis » | CTA secondaire « Demander un devis » dans l'en-tête, le héros, les prix et le CTA final ; sujet « Demande de devis » dans le formulaire de contact (ajout côté API : un sujet de plus) |
| C4 | Pas de menu mobile | Composant d'en-tête partagé avec menu mobile accessible (bouton, `aria-expanded`, fermeture à Échap) |
| C5 | Revendeurs peu visibles | Lien « Revendeurs » en navigation, bande dédiée sur l'accueil, page `/partenaire` conservée comme parcours distinct (aucune inscription libre : le contact) |
| C6 | Formules invisibles sur l'accueil | Section tarifs avec Essentiel, Pro et « Sur devis », prix lus dans `pricing.ts` (une seule source) |
| C7 | Maquettes d'interface (barres de compétences, espace salarié) | Supprimées ; remplacées par du texte et par des captures réelles dès qu'elles existent (`BRIEF_VISUELS.md`) |
| C8 | Canonical invalide, pas d'URL de base | `metadataBase` défini à partir d'une constante unique (`web/src/lib/site.ts`) : le domaine **déjà déclaré dans `sitemap.ts` et `robots.ts`** (`https://humely.fr`), surchargeable par `NEXT_PUBLIC_SITE_URL`. **À confirmer** : c'est bien le domaine de production ? |

### Important

| # | Problème | Solution |
|---|---|---|
| I1 | Rythme visuel : 7 fonds de couleurs différents | Un seul fond blanc, des surfaces gris très clair pour les groupes, **un seul** bloc sombre (revendeurs) en encre de marque |
| I2 | Dégradé sur le texte, halos, effet « shimmer » | Supprimés. Mise en valeur par la couleur d'accent pleine |
| I3 | Boutons en pilule, cartes arrondies à répétition | Rayons modestes et cohérents (8 px boutons, 12 px surfaces) |
| I4 | Pas de « comment démarrer » | Trois étapes dans la FAQ et la section tarifs (créer l'espace, importer les collaborateurs, lancer une simulation), en disant que le serveur d'envoi demande l'essentiel du temps |
| I5 | Logo non optimisé, CSS/JS | Logo optimisé par `next/image`, préconnexion API, polices inchangées |
| I6 | Contrastes de petits textes | Aucun texte < 12 px, aucun `slate-400` pour du texte porteur de sens |
| I7 | FAQ trop courte et sans question d'achat | 6 questions : carte bancaire, comptes, réaction des équipes, délai, mensuel/annuel, devis |

### Optimisation

| # | Problème | Solution |
|---|---|---|
| O1 | Pied de page chargé | Calme, trois colonnes, mascotte conservée en petit |
| O2 | Titres et descriptions trop longs | Titre ≤ 60 caractères, description ≈ 150 |
| O3 | Données structurées incomplètes | `FAQPage` ajoutée (la FAQ est visible), `Organization`, `WebSite`, `SoftwareApplication` conservées sans note ni offre |
| O4 | Animation d'apparition | Conservée, discrète, désactivée si `prefers-reduced-motion` |

## 6. Réponses aux questions de l'audit

| Question | Réponse (page d'origine → cible) |
|---|---|
| Comprend-on en 5 s ce que fait le produit ? | Non → oui : « Entraînez vos équipes au phishing… » + capture réelle |
| À qui il s'adresse ? | Partiellement → ligne explicite « PME, DSI, revendeurs » sous les CTA |
| Pourquoi choisir cette solution ? | Diffus → quatre raisons hiérarchisées (§8) |
| Bénéfices concrets ? | Moyens → chaque fonctionnalité est reformulée en ce qu'elle permet |
| Différenciation évidente ? | Non → prix public + essai + page post-clic + respect des équipes |
| Offres compréhensibles ? | Non (hors page tarifs) → trois formules sur l'accueil |
| Parcours vers la souscription fluide ? | Oui (inscription sans carte) mais non annoncé → annoncé en héros et en tarifs |
| Confiance suffisante pour payer ? | **Non, et c'est le point faible principal** (§11) |
| Objections B2B traitées ? | Partiellement → FAQ élargie ; l'hébergement reste sans réponse |
| Parcours revendeurs visible ? | Non → lien en navigation, bande dédiée, page dédiée |
| Donne-t-il envie de découvrir ? | Moyennement → la capture réelle du produit en est le levier principal |

## 7. Acheteurs, motivations et objections

Les motivations sont des hypothèses de travail ([H]), à valider par des entretiens ; aucune donnée client n'existe.

| Profil | Ce qu'il cherche | Objection probable | Réponse sur la page |
|---|---|---|---|
| Dirigeant de PME | Agir sans y passer de temps, à un prix lisible | « Mes équipes vont mal le vivre » / « Combien exactement ? » | Section équipes, tarifs affichés, essai |
| Responsable informatique / DSI | Un outil qui s'administre peu, des preuves | « Combien de temps de mise en place ? » | « Environ une trentaine de minutes » (aide intégrée), trois étapes |
| RSSI / responsable cybersécurité | Mesurer, prioriser, rendre compte | « Où sont mes données ? », « Quelles garanties ? » | **Sans réponse aujourd'hui** (hébergeur non désigné) ; seuil de confidentialité, journal d'audit |
| Prestataire informatique | Un outil à marque propre pour ses clients | « Quel modèle économique ? » | Page partenaires ; **le tarif partenaire n'est pas défini** |
| Revendeur / partenaire | Gérer N clients d'un seul compte | « Puis-je afficher ma marque ? » | Oui pour le nom et le logo ; activé cabinet par cabinet |

## 8. Positionnement et proposition de valeur

**Positionnement retenu** : la plateforme qui rend la sensibilisation au phishing accessible aux organisations qui n'ont ni équipe sécurité ni temps : simuler, former, mesurer, dans un seul outil, à un prix affiché, avec un essai pour juger sur pièces.

**Proposition de valeur** : *Entraînez vos équipes au phishing, sans y passer vos journées.*

**Arguments, par ordre de poids commercial** (chacun relié à une preuve du produit) :
1. **La boucle complète est automatique** : simulation, formation assignée, rappels, nouvel exercice. Gain de temps pour qui n'a pas d'équipe dédiée.
2. **Le clic devient un moment d'apprentissage** : page post-clic avec indices nommés, sans reproche. Argument qui se démontre en une capture.
3. **Un seul outil et un prix affiché** : simulation, formation, suivi des progrès et, en option, regard sur la sécurité des comptes. Essai de 14 jours, sans carte bancaire à l'inscription.
4. **Respect des équipes** : collaborateurs sans compte, aucun historique de clics montré à l'employé, aucun palmarès imposé, seuil de confidentialité sur les groupes.
5. **Pour les revendeurs : un compte, tous les clients**, avec le nom et le logo du cabinet sur ce que voient les collaborateurs.

Frameworks retenus : **PAS** pour l'ouverture (formation annuelle oubliée → conséquence → boucle), **Jobs To Be Done** pour les bénéfices (« je dois agir sans temps »), **réduction de friction** (essai, tarifs, délais), **traitement des objections** (FAQ). **Rejetés** : la perte (fausse urgence), la preuve sociale (rien de réel à montrer), les compteurs.

## 9. Direction artistique

**Analyse de notion.com/fr (rendu réel, 2026-11-06)** : fond blanc, texte quasi noir, un seul accent bleu pour l'action ; titre de 96 px / interligne 100 px, graisse 600, interlettrage − 4,6 px (≈ − 0,048 em), en Inter ; un mot du titre mis en valeur dans une pastille claire (dispositif signature, pas un dégradé) ; deux boutons (plein + teinté) ; **une grande capture produit, recadrée en bas, juste sous le titre** ; bandeau de logos clients ; sections en grille de surfaces gris très clair contenant de **vrais extraits d'interface** ; aucun dégradé, aucune section colorée.

**Ce qu'on retient (sans copier)** : la retenue (un accent), l'échelle typographique très marquée, la preuve par le produit réel, les surfaces claires qui portent des extraits d'interface, la sobriété de la navigation.
**Ce qu'on ne reprend pas** : le dispositif de pastille autour d'un mot, la structure exacte de la grille, les illustrations. L'identité reste celle de Humely : indigo/violet, Geist, mascotte en pied de page.

| Décision | Valeur |
|---|---|
| Typographie | Geist (déjà chargée). Titre : graisse 600, interlettrage − 0,035 em, interligne 1,05, taille fluide 2,5 à 4,5 rem. Corps : 1,125 rem, interligne 1,65, largeur ≤ 62 caractères |
| Couleurs | Blanc ; surfaces `slate-50` ; bordures `slate-200` ; texte `slate-900` ; secondaire `slate-600` (contraste ≥ 7:1) ; action `indigo-600` ; accent de mise en valeur `violet-600` ; un seul bloc en encre `#1E1B4B` |
| Formes | Boutons 8 px, surfaces 12 px, aucune pilule, aucune capitale espacée |
| Mouvement | Apparition douce au défilement (existante) ; rien de continu ; `prefers-reduced-motion` respecté |
| Visuels | Uniquement des captures réelles, dans un cadre sobre ; **aucune interface dessinée** |

## 10. Structure retenue de la page d'accueil

| # | Section | Rôle dans la décision |
|---|---|---|
| 1 | Héros : titre, sous-titre, 2 CTA, ligne de réassurance, capture réelle | Comprendre, vouloir voir |
| 2 | Le problème (3 constats) | Se reconnaître |
| 3 | Comment ça marche : grille de 4 (expliquer / simuler / former / mesurer) avec captures | Croire au mécanisme |
| 4 | Vos équipes l'acceptent (3 engagements) | Lever l'objection n°1 |
| 5 | Sentinel, une ligne | Montrer la profondeur sans la survendre |
| 6 | Tarifs : Essentiel, Pro, sur devis ; mensuel/annuel | Décider |
| 7 | Revendeurs (bloc sombre) | Parcours B |
| 8 | FAQ (6 questions) | Lever les derniers freins |
| 9 | CTA final (essai / devis) | Agir |

Sections supprimées : « Pour qui », League, la boucle en 6 cartes, « Le moment du clic » en section isolée, toutes les maquettes. 9 sections au lieu de 12.

## 11. Confiance et réassurance : ce qui existe et ce qui manque

| Élément | État | Action |
|---|---|---|
| Transparence du fonctionnement | Existe (liens à jeton hachés, journal d'audit, seuil de confidentialité) | Mis en avant dans la section équipes |
| Prix et conditions d'essai | Existent ; l'inscription ne demande aucun moyen de paiement | Annoncé |
| Protection des données | Textes RGPD présents mais contiennent des mentions « à compléter » | **À compléter par vous** (DPA, sous-traitants) |
| Hébergement | **Non désigné** : mention visible dans `/rgpd` | **À fournir** : hébergeur, pays, certifications |
| Certifications (ISO 27001, SOC 2) | Aucune | Ne rien afficher ; indiquer si une démarche est en cours |
| Témoignages, logos, références | Aucun | **À fournir** : 1 à 3 clients prêts à être cités (nom, secteur, taille, citation validée) |
| Entreprise éditrice | Mentions légales présentes | Vérifier raison sociale, SIREN, adresse (voir page) |
| Contact | Formulaire, réponse annoncée « généralement en moins d'un jour ouvré » | Ajouter un sujet « devis » |
| Sentinel | Jamais exécuté sur un vrai tenant | Une ligne, sans promesse de sécurité ni de conformité |

**Règle appliquée** : aucune affirmation absente de cette liste n'est publiée. La page n'a ni logo, ni témoignage, ni chiffre.

## 12. Tarification : état et décisions

| Constat | Détail |
|---|---|
| Formules | Essentiel 2 € HT / collaborateur / mois (minimum 39 € HT) ; Pro 4 € (minimum 79 €) ; Académie (formation seule) 1 € (minimum 19 €). Annuel : 2 mois offerts (10 mois facturés) |
| Montants | **Marqués « provisoires »** dans le code (`pricing.ts`) : jamais validés commercialement |
| Essai | 14 jours. Aucune condition concernant la carte, la résiliation ou la conversion n'est écrite dans le code : **aucune n'est inventée sur la page** |
| **Écart de droits (inchangé depuis le 1ᵉʳ audit)** | La grille annonce « Pro uniquement » : programmes automatiques, Risques humains, vue par groupe. Le serveur n'applique que la Cyber League. **Une organisation Essentiel obtient donc ces fonctions**. Décision à prendre : appliquer la grille, ou aligner la grille sur la réalité, ou conserver |
| Choix mensuel / annuel | L'accueil affiche le tarif mensuel et la mention « 2 mois offerts en annuel » (vrai : 10 × le mensuel). Aucun pourcentage d'économie n'est calculé pour éviter une fausse économie |
| Devis | Nouveau canal : formulaire de contact avec le sujet « Demande de devis » |

Aucun prix, aucune condition ni aucun droit n'a été modifié.

## 13. SEO et performance : plan

| Sujet | Action |
|---|---|
| Titre | « Humely · Sensibilisation au phishing pour les PME » (49 caractères) |
| Description | ≈ 150 caractères, bénéfice + essai + prix affichés |
| Hiérarchie | 1 `h1` ; 1 `h2` par section ; `h3` pour les éléments de liste uniquement |
| Canonical / base d'URL | `metadataBase` depuis `web/src/lib/site.ts` (défaut `https://humely.fr`, celui du sitemap ; surcharge par `NEXT_PUBLIC_SITE_URL`). Aucun fichier `.env` modifié |
| Données structurées | `Organization`, `WebSite`, `SoftwareApplication`, `FAQPage` |
| Images | `next/image`, dimensions fixées, `alt` descriptifs, format moderne automatique, logo optimisé |
| Chargement | Préconnexion à l'origine de l'API, pas de nouvelle dépendance |
| Sitemap / robots | Présents ; vérification après modification |

## 14. Tests A/B à mener (aucun gain n'est annoncé)

| Test | Hypothèse | Mesure |
|---|---|---|
| T1 Titre | Un titre descriptif attire plus d'inscriptions qu'un titre poétique | `page_view /` → `signup_submitted` |
| T2 CTA secondaire | « Demander un devis » en héros capte une demande qui ne s'inscrirait pas | `contact_submitted` avec `topic=devis` |
| T3 Capture en héros | Une capture réelle augmente la profondeur de lecture | défilement, inscriptions |
| T4 Tarifs sur l'accueil | La présentation des formules réduit le départ vers `/tarification` | `pricing_cta_clicked` |
| T5 Mention « sans carte bancaire » | Réduit la friction à l'inscription | taux de soumission |

Le mécanisme de mesure existe (`marketing-events`) ; il faut du trafic avant toute conclusion.


---

# Résultats après refonte (2026-11-06)

## A. Ce qui a été fait

| Axe | Réalisation |
|---|---|
| Positionnement | Titre « Entraînez vos équipes au phishing, sans y passer vos journées. » ; deux canaux de conversion visibles partout (essai 14 jours, devis) ; parcours revendeurs distinct |
| Structure | Accueil en 9 sections (au lieu de 12), sans cartes décoratives ni fonds de couleur : héros, constat, comment ça marche, équipes, Sentinel, tarifs, revendeurs, FAQ, appel final |
| Rédaction | Textes réécrits en français, espaces insécables aux bonnes places, une idée par section, aucun superlatif ni chiffre non vérifié |
| Direction artistique | Palette conservée (indigo `#4F46E5`, violet `#7C3AED`, encre `#1E1B4B`, neutres slate) ; Geist ; titres serrés ; boutons à 8 px ; un seul bloc sombre ; plus aucun dégradé, halo ni effet « shimmer » sur l'accueil |
| Visuels | **Aucune interface dessinée sur l'accueil** : trois captures réelles (enquête guidée, page post-clic, bibliothèque de modèles). Registre central `web/src/lib/marketing-assets.ts` ; un emplacement sans fichier n'est pas affiché |
| Navigation | En-tête partagé par toutes les pages vitrine, **menu mobile ajouté**, deux CTA, entrée « Revendeurs » |
| Devis | Sujet « Demande de devis » dans le formulaire (liste fermée côté API étendue ; aucune migration), présélection par `/contact?sujet=devis`, message guidé selon le sujet, bande « devis » sur `/tarification` |
| Tarifs | Trois formules sur l'accueil (Essentiel, Pro, sur mesure), montants lus dans `pricing.ts` ; boutons « Essayer … 14 jours » ; **aucun montant, aucune condition, aucun droit modifié** |
| Pages secondaires | Décor retiré (halos, dégradés, fonds pastel, boutons en pilule), boutons unifiés, couleurs de statut conservées |
| SEO | `metadataBase`, titres ≤ 60 caractères, descriptions ≤ 160 sur les pages modifiées, image Open Graph, JSON-LD (`Organization`, `WebSite`, `SoftwareApplication`, `FAQPage`) |
| Accessibilité | Contrastes corrigés (texte gris clair retiré), cibles ≥ 44 px, texte ≥ 12 px, focus visible, menu mobile (`aria-expanded`, Échap) |

## B. Mesures (Lighthouse 12, build de production, `next start`)

Même méthode avant et après. Pour mesurer, le build « après » a été fait avec `NEXT_PUBLIC_SITE_URL=http://localhost:3100` : la canonical d'un build servi sur localhost ne peut pas pointer vers `humely.fr` sans être signalée par Lighthouse.

| Page | Appareil | Avant (perf / access. / SEO) | Après (perf / access. / SEO) | LCP avant → après |
|---|---|---|---|---|
| `/` | Mobile | 87 / 96 / 92 | **95 à 97** / 100 / 100 (3 mesures à chaud) | 3,6 s → 2,5 à 2,6 s |
| `/` | Bureau | 99 / 96 / 92 | 99 / 100 / 100 | 1,0 s → 0,9 s |
| `/tarification` | Mobile | 90 / 100 / 92 | 92 / 100 / 100 | 3,3 s → 3,0 s |
| `/partenaire` | Mobile | non mesuré | 89 / 100 / 100 | 3,6 s |
| `/produits/simulation` | Mobile | non mesuré | 90 / 100 / 100 | 3,5 s |
| `/faq` | Mobile | non mesuré | 91 / 100 / 100 | 3,4 s |
| `/contact` | Mobile | non mesuré | 95 / 100 / 100 | 2,8 s |

Pratiques recommandées : 100 partout. CLS : 0 partout. **Une première mesure de l'accueil mobile à froid a donné 67 (TBT 2,2 s)** ; trois mesures suivantes : 95 à 97. Je la cite par honnêteté : c'est un artefact de démarrage du serveur, mais la variabilité existe. Les scores varient de quelques points d'un passage à l'autre : ne pas lire les écarts de moins de 3 points comme des gains.

Gains expliqués : logo servi par l'optimiseur d'images au lieu d'un PNG de 115 Ko affiché à 86 px ; canonical absolue ; suppression de la maquette du héros (contraste, poids) ; contrastes.
Limites de performance restantes (pages secondaires) : LCP de 3,0 à 3,6 s en mobile émulé, dû au CSS bloquant le rendu et à une capture d'écran en tête de page.

## C. Vérifications fonctionnelles exécutées (navigateur réel)

Formulaire de devis de bout en bout (sujet présélectionné, message guidé, envoi réussi, ligne enregistrée avec `topic = devis`, supprimée ensuite) ; sujet inconnu → retour au sujet « produit » ; menu mobile (ouverture, liens, Échap, retour du focus, fermeture à la navigation) ; menu Produits au clavier (5 entrées) ; ordre de tabulation sur 12 éléments, anneau de focus visible à chaque étape ; liens « Essayer 14 jours » (`/signup`, `/signup?plan=essentiel…`, `/signup?plan=pro…`), bannière du plan sur `/signup` ; « Demander un devis » → `/contact?sujet=devis` ; tests unitaires web 517/517 ; tests API contact et événements 21/21 ; `next build` réussi ; 60 combinaisons page × taille (voir `docs/saas-growth-transformation/screenshots/after-landing/`).

**Non testé** : paiement Stripe (déclenché après l'inscription), réception réelle d'un e-mail (SMTP factice), lecteur d'écran réel, appareils physiques, Safari/Firefox.

## D. Dernière revue, en jouant six lecteurs

| Lecteur | Comprend le produit ? | Confiance ? | Frein restant |
|---|---|---|---|
| Dirigeant de PME | Oui, dès le titre | Moyenne | Aucune référence client ; pas de réponse sur l'hébergement |
| RSSI | Oui | **Faible** | Pas d'hébergeur, pas de DPA complet, pas de certification ; Sentinel jamais éprouvé en réel (traité avec prudence, sans promesse) |
| Responsable informatique qui compare | Oui | Moyenne | Pas de comparatif face aux autres éditeurs ; aucune mention de l'import des collaborateurs ni des intégrations sur l'accueil |
| Revendeur | Oui (bloc + page dédiée) | Moyenne | Offre et tarif partenaire non définis : aucune réponse à « combien je gagne ? » |
| Visiteur qui ne connaît pas le sujet | Oui : le mot « phishing » est dans le titre, pas de jargon | Moyenne | — |
| Utilisateur mobile | Oui | Moyenne | Les pages produit contiennent encore des maquettes d'interface dessinées |

## E. Ce que je n'ai pas fait, et pourquoi

1. **Pages produit** : le décor est harmonisé, le texte et les maquettes d'interface sont inchangés (sauf Simulation : maquette remplacée par la capture réelle). Remplacer les autres maquettes exige les captures du brief.
2. **Aucune preuve sociale, aucune certification** : il n'y en a pas.
3. **Aucun gain de conversion n'est revendiqué** : aucune donnée. Les tests A/B à mener sont en §14.
4. **Vidéo de démonstration** : non fournie, non branchée.
5. **FAQ** : une question sur l'import des collaborateurs (CSV) améliorerait la réponse au responsable informatique ; non ajoutée à ce stade.


---

# F. Retour au décor d'origine (2026-11-06, soir)

## Ce qui a été fait

| Élément | Traitement |
|---|---|
| Accueil | Réécrit dans le décor d'origine (héros en dégradé avec halos, pastille en capitales, titre à dégradé animé, sections colorées, cartes arrondies, bandeau dégradé pour les revendeurs) avec **tous les textes de la refonte** et les trois captures réelles |
| Pages produit, fonctionnalités, tarification, partenaire, FAQ, contact | Repartent des fichiers d'origine versionnés dans Git ; y sont réappliqués : textes (« Essayer 14 jours », « 20 modèles »…), métadonnées, image Open Graph, ajouts de contenu (six situations cabinets, bande « devis » et FAQ des prix sur `/tarification`), capture de la bibliothèque sur Simulation. **La maquette d'e-mail du héros de Simulation est de retour** (elle est dans votre capture de référence) |
| Composants partagés | Pied de page, menus Produits et Fonctionnalités, calculateur de prix, styles d'animation, formulaire de contact : d'origine, avec les nouveaux liens/libellés et le sujet « devis » |
| En-tête | Aspect d'origine (menus déroulants Produits et Fonctionnalités, bouton en pastille). Conservés : **menu mobile**, « Demander un devis » (à partir de 1280 px), entrée « Revendeurs » |
| Boutons | Pastilles et ombres d'origine (système `ui.tsx`) |
| Accessibilité conservée | Contrastes (texte gris clair retiré), texte ≥ 12 px, cibles ≥ 44 px pour les liens isolés, anneaux de focus |
| Défaut préexistant | Le héros de Simulation débordait sur téléphone ; corrigé à nouveau (`grid-cols-1`, `min-w-0`) sur les cinq héros concernés, sans changement d'apparence |

`FeaturesNavMenu.tsx`, que j'avais supprimé, est de nouveau présent.

## Vérifications exécutées

Navigateur sur le serveur de dev : 15 pages × 4 tailles, 60 combinaisons, **0 anomalie** (statut, `h1` unique, débordement, images, console) ; relecture visuelle de l'accueil (bureau et mobile), de Simulation et de Sentinel ; Vitest web 517/517 ; `tsc` propre ; eslint propre (hors l'erreur connue de `auth-context.tsx`) ; `next build` réussi.

## Mesures Lighthouse du décor d'origine (build de production)

| Critère | Résultat (toutes les pages mesurées) |
|---|---|
| Accessibilité | **100** |
| Bonnes pratiques | **100** (96 tant que l'API était arrêtée : erreurs console du suivi d'audience) |
| SEO | **100** |
| CLS | **0** |
| Performance | **Non conclusive** : 56 à 71 en mobile, 93 en bureau, avec un temps de blocage de 1 à 5 s |

**Pourquoi la performance n'est pas conclusive :** la machine venait de redémarrer et était lente. Des pages témoins **sans aucun effet visuel** (`/rgpd`, `/login`) ont elles aussi donné 0,5 à 2,3 s de blocage, alors que la page contact avait donné 50 ms plus tôt dans la journée. Je ne peux donc pas attribuer ces chiffres au décor. Ce que le décor d'origine coûte réellement n'est pas établi. Un indice à vérifier : l'accueil compte 6 halos flous et 10 effets de flou ; leur rendu logiciel est un coût plausible, mais non démontré.
**À refaire** sur une machine au repos : `next build` puis `next start`, Lighthouse mobile, trois passages, après un passage à vide.


---

# G. Architecture des trois piliers (décision argumentée)

**Question posée** : risque humain, Sentinel, offre revendeur : trois fonctionnalités principales, trois offres, ou autre chose ?

**Décision : une plateforme, un récit principal, et deux prolongements qui ne le diluent pas.**

| Pilier | Rôle dans la page | Pourquoi | Traitement |
|---|---|---|---|
| **Gestion du risque humain** (simulation, expliquer, former, mesurer) | **Le récit principal**, du héros à la tarification | C'est le besoin que l'acheteur reconnaît (« mes équipes cliquent »), c'est ce que le produit démontre le mieux (captures réelles), et c'est ce que les offres facturent | Héros, constat, « comment ça marche » en quatre étapes, équipes, tarifs |
| **Sentinel** | **Prolongement** (« au-delà du phishing »), pas une quatrième étape de la boucle | Il répond à une autre question (l'état des comptes, pas le comportement des personnes) ; l'aligner sur la boucle brouillerait le message principal. Il n'est dans **aucune grille de prix** et n'a **jamais tourné sur un vrai tenant** (documentation du projet) : le placer au même rang que le cœur du produit serait une promesse que rien ne démontre | Bloc dédié sur l'accueil avec **trois contrôles réels** du catalogue (30 contrôles, un seul de gravité critique : administrateur sans double authentification) et la page `/produits/sentinel` pour le détail. Aucune promesse de sécurité ou de conformité |
| **Offre revendeur multi-tenant** | **Autre audience, autre parcours** | Un cabinet n'a ni les mêmes critères ni les mêmes objections qu'une PME ; mélanger les deux affaiblirait le héros. Le produit a des capacités réelles (portefeuille, nom et logo du cabinet, rapport consolidé, actions groupées) mais **ni offre ni tarif partenaire définis** | Entrée « Revendeurs » en navigation, mention sous les boutons du héros, bloc dédié sur l'accueil, page `/partenaire`, sujet de contact « partenaire ». Pas d'inscription libre : le contact |

**Ce que ces piliers ne sont pas** : trois offres commerciales. Les formules (Essentiel, Pro, Académie) découpent le **cœur** du produit ; Sentinel n'a pas de rattachement commercial décidé ; l'offre partenaire n'existe pas encore. Les présenter comme trois offres serait inventer une grille.

**Revenus récurrents des revendeurs** : le brief demande de les valoriser « lorsque les capacités réelles le permettent ». Elles ne le permettent pas encore : aucune marge, aucune remise, aucun tarif revendeur, aucune facturation revendeur n'existent (facturation réelle « à décider » dans le projet). La page revendeurs parle donc de **ce que le revendeur gagne en gestion** (un compte, son nom et son logo, un rapport consolidé), jamais de ce qu'il gagnerait en argent. **À fournir** pour compléter : grille partenaire, conditions, engagement.

## Acheteurs : message principal par profil

| Profil | Argument de tête | Où il le trouve |
|---|---|---|
| Dirigeant de PME | Gain de temps et prix affiché | Titre du héros, tarifs, FAQ « carte bancaire », « combien de temps » |
| Responsable informatique / DSI | Mise en place rapide, rien à administrer | « Comment ça marche », FAQ (« trentaine de minutes » dont l'essentiel pour le serveur d'envoi) |
| RSSI / responsable cybersécurité | Preuve, priorités, confidentialité, périmètre des comptes | Étape « Mesurer », bloc équipes (seuil de groupe), bloc Sentinel |
| Prestataire informatique, revendeur | Un compte, tous les clients, son nom | Bloc revendeurs, `/partenaire` |
| Visiteur qui ne connaît pas le sujet | Le mot « phishing » dès le titre, aucun jargon | Héros |

## Cette passe (affinage dans l'identité d'origine)

Bloc Sentinel réécrit autour de contrôles réels ; boutons de formules alignés sur la hauteur du bouton « devis » (52 px) ; pied de page regroupé en quatre colonnes (produits, offres et contact, légal) dans le décor d'origine ; titres équilibrés (`text-balance`) ; trait d'union insécable dans « parlez‑nous ».


## H. Performance du décor d'origine : état des connaissances

| Critère | Résultat (build de production, plusieurs pages) |
|---|---|
| Accessibilité / bonnes pratiques / SEO | **100 / 100 / 100**, stables sur toutes les mesures |
| CLS | **0** partout |
| Performance mobile | **48 à 70** selon la page et le passage ; bureau **95** |

**Ce qui est établi** : les pages à halos (accueil, Simulation, Sentinel) ont un temps de blocage nettement supérieur à une page témoin sans effet (`/rgpd`) mesurée dans la même session (0,7 s) : accueil 1,3 à 6,2 s, Simulation 6 s.
**Ce qui n'est pas établi** : la cause. La machine est restée chargée (charge moyenne 3 à 3,5) et la dispersion d'une même page d'un passage à l'autre est du même ordre que l'écart entre variantes. Un test A/B (avec et sans `filter: blur` sur les halos, avec et sans animations, processeur ralenti 4×) donne des écarts de 277 à 2 705 ms pour une même variante : **inconclusif**, avec un indice sur Simulation (sans flou : 201 à 914 ms contre 830 à 1 410 ms).
**Décision** : l'apparence n'est pas modifiée sur la base d'un gain non démontré, l'identité visuelle étant une contrainte du brief.
**Piste, si la mesure au repos la confirme** : remplacer chaque halo `blur-3xl` par un dégradé radial de même couleur (même rendu perçu, sans filtre) ; arrêter l'animation des halos hors du premier écran. À comparer par captures côte à côte avant toute adoption.
**À faire** : mesurer sur une machine au repos (aucun autre processus), trois passages par page, après un passage à vide, et sur un téléphone réel.


---

# I. Présentation des quatre produits : analyse de uSecure et décisions (2026-11-07)

## I.1 Ce que la page de référence fait (relevé le 2026-11-06, rendu réel, version française)

Seule la **logique commerciale** est retenue. Aucune couleur, typographie, composition, illustration, animation ni formulation n'est reprise.

| Observation | Leçon retenue pour Humely |
|---|---|
| Le titre promet un **résultat** et le sous-titre **qualifie l'audience** ; deux actions (essai, démonstration) | Même principe : bénéfice dans le titre, audience et produits dans le sous-titre, deux actions (essai, devis) |
| Juste après le héros, une **couche d'intelligence qui unifie** la plateforme, présentée comme le cerveau commun | Une section « plateforme » **avant** les produits : le visiteur comprend le tout avant les parties |
| Un **explorateur de produits** : liste de modules, puis une grande carte par produit avec un **titre orienté action**, une phrase de bénéfice et une bande de **quatre fonctionnalités illustrées et légendées** | Une section par produit, titre orienté résultat, **quatre fonctionnalités** précises, visuel réel |
| Les bénéfices **transverses** (démarrage rapide, ciblage des lacunes, preuve, automatisation) sont séparés de la liste produits | Ici : bloc « Vos équipes » et « Tarifs » ; les bénéfices propres à un produit restent dans sa section |
| Preuve sociale en abondance (volumes, notes, logos, avis) | **Non reprise : rien de réel à montrer.** Aucune preuve fabriquée |
| Pas de lien entre les produits au-delà de la liste | Humely ajoute, dans chaque section, **la place du produit dans la plateforme** (ce qu'il reçoit, ce qu'il alimente) |

## I.2 Le titre : atelier

Critères : compréhension immédiate, bénéfice, naturel en français, différenciation, longueur compatible avec le héros, aucune promesse démontrable seulement par des données.

| # | Formulation | Verdict |
|---|---|---|
| 1 | « Faites du facteur humain une force pour votre cybersécurité. » | **Retenue.** Positive, concrète, aucun reproche aux collaborateurs (la charte l'interdit), 3 lignes dans le héros |
| 2 | « Transformez le risque humain en résilience, en pilote automatique. » | Écartée : reprend le verbe et l'image de la référence |
| 3 | « Transformez vos équipes en première ligne de défense. » | Écartée : cliché du secteur |
| 4 | « Entraînez vos équipes au phishing, sans y passer vos journées. » (version précédente) | Gardée comme idée d'argument : claire, mais **ne couvre que le phishing** alors que la plateforme en compte quatre produits |
| 5 | « Faites du facteur humain une force, sans y passer vos journées. » | Écartée : « une force » sans « pour votre cybersécurité » devient ambigu |
| 6 | « Faites de chaque collaborateur une force pour votre cybersécurité. » | Écartée de peu : plus concrète, mais perd le mot-clé « facteur humain » de la catégorie |
| 7 | « Moins de clics risqués, plus de réflexes sûrs. » | Écartée : lue comme une promesse de résultat |
| 8 | « Le facteur humain, de maillon faible à rempart. » | Écartée : « maillon faible » est proscrit par la charte |
| 9 | « Du clic risqué au réflexe sûr. » | Écartée : parle de la boucle, pas de la plateforme |
| 10 | « Rendez vos équipes plus fortes que le phishing. » | Écartée : exclut Sentinel et le pilotage, promesse comparative |

**Choix** : la piste du propriétaire (1), **parce qu'elle gagne sur les critères essentiels** (clarté, ton, bénéfice, longueur). Son défaut est de ne pas différencier ; la différenciation passe donc par le sous-titre (quatre produits, une plateforme, un rythme réglé une fois) et par les quatre pastilles de produits sous le sous-titre. Le titre `<title>` de la page porte les mots-clés (« risque humain », « sensibilisation au phishing »).

Sous-titre : « Humely simule des attaques de phishing, forme chacun sur ce qui lui manque, suit l'évolution du risque humain et vérifie l'état de sécurité de vos comptes. Quatre produits, une seule plateforme, et un rythme que vous réglez une fois. »

## I.3 Architecture de la page

| # | Section | Rôle |
|---|---|---|
| 1 | Héros : titre, sous-titre, quatre pastilles, deux actions, capture réelle | Comprendre, vouloir voir |
| 2 | Le constat | Se reconnaître (Problem) |
| 3 | **Une plateforme, quatre produits** : quatre tuiles (repérer, renforcer, piloter, vérifier), liées par une flèche entre les trois premiers (la boucle) et un « + » avant Sentinel | Comprendre le tout avant les parties |
| 4 à 7 | **Une section par produit** (Simulation, Sensibilisation, Risque humain, Sentinel) | Le cœur de la page |
| 8 | Vos équipes | Lever l'objection n°1 |
| 9 | Tarifs, revendeurs, FAQ (7 questions, dont « Faut-il utiliser les quatre produits ? »), appel final | Décider |

Structure d'une section produit : **(1)** pastille « Humely X · verbe » dans la couleur du produit (rose, bleu, ambre, turquoise : les couleurs d'origine), titre orienté résultat, problème puis solution, lien vers la page produit, et le produit à l'écran ; **(2)** quatre fonctionnalités ; **(3)** captures complémentaires (seulement si les fichiers existent) ; **(4)** « Ce que vous en retirez » et « Avec les autres produits » (la complémentarité, avec des liens ancrés). La position de l'image alterne (droite, gauche, droite, gauche).

**Sur la complémentarité** : Simulation, Sensibilisation et Risque humain sont présentés comme une **boucle** (le moteur de risque lit les comportements des simulations et le suivi des formations). **Sentinel est présenté comme un regard complémentaire sur les comptes, non comme une étape de la boucle** : le moteur de risque ne lit pas Sentinel (`docs/project/ARCHITECTURE.md`). Écrire le contraire serait inventer une intégration.

## I.4 Vérification des fonctionnalités annoncées (aucune n'est inventée)

| Produit | Argument | Source |
|---|---|---|
| Simulation | 20 modèles prêts à l'emploi, prévisualisation sans envoi | Bibliothèque de l'application (« 20 modèles », « Prévisualisez-les sans rien envoyer ») |
| Simulation | Éditeur visuel, génération par IA | Page « Nouveau modèle d'e-mail » (« Éditeur visuel », « Générer avec l'IA ») |
| Simulation | Message rejoué, signaux nommés | Aperçu du parcours d'apprentissage (capture) |
| Simulation | Automatisation, accord avant envoi si l'approbation est manuelle | Page Automatisation de l'application |
| Simulation | Ouvertures, clics, saisies d'identifiants, signalements | Page « Résultats de simulation » |
| Sensibilisation | Bibliothèque, durée et niveau, assignation | Pages Bibliothèque et fiche de cours (capture) |
| Sensibilisation | Rapport de formation, programmes à intervalle régulier | Pages Rapport de formation et Programmes de formation |
| Sensibilisation | Types d'étapes du studio, certificat PDF, rappels, XP/badges/défis, Cyber League Pro | `docs/project/FEATURES.md`, `lib/pricing.ts`, `plan-features.ts` (League réservée à Pro, appliqué côté serveur) |
| Risque humain | Vue d'ensemble comparée 30 j / 90 j / 180 j / 1 an | Page Risque humain |
| Risque humain | Actions avec chiffres déclencheurs, personnes à suivre (3 critères), seuil de groupe à 5 | Pages Actions prioritaires, Personnes à suivre, Risque par groupe |
| Risque humain | Formation terminée et retest dans le calcul ; comparaison avant/après 30 jours après une formation, annoncée seulement si les données suffisent | `docs/product/human-risk-management.md` (interventions et retest), `docs/security/human-risk-model.md` |
| Sentinel | Lecture seule, constats avec preuve, filtres, export CSV, « non vérifiable », corrélations par identifiants techniques | Pages Sentinel et `docs/integrations/sentinel.md` |
| Sentinel | « Plus de vingt-cinq contrôles » | `api/src/sentinel/engine/rules.ts` : 30 règles, dont 2 sur la collecte |

**Retenu hors page** : la surveillance d'exposition (« Fuites de données » dans le menu Risque humain) n'est pas présentée, conformément à la règle du projet (jamais activée, non validée).

## I.5 Limites

Les écrans de Risque humain et de Sentinel sont vides sans données : leurs captures sont à produire (`BRIEF_VISUELS_HUMELY.md`). En attendant, leur section affiche un panneau « Dans l'application » qui reprend les vraies rubriques du menu et leurs vraies descriptions. La page est plus longue qu'avant (environ 12 000 px sur ordinateur) : c'est le prix de sections produits développées, comme demandé ; le suivi du défilement et du taux de sortie par section dira si certaines doivent être resserrées.
