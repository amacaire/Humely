# Visite guidée du produit (refonte du 2026-12-04)

Visite interactive qui présente l'application **module par module, dans l'ordre exact de la barre latérale**, en éclairant l'élément expliqué. Livrée en dev, non commitée. Réécriture complète du front ; **API, table `user_product_tours`, routes `GET/PUT /me/tour`, permissions : inchangées** (les identifiants d'étapes sont libres côté serveur, regex `[a-z0-9-]{1,40}`).

## Ce qui a été jugé mauvais dans l'ancienne version (et supprimé)

- **L'ordre ne suivait pas le menu** : Employés passait avant Campagnes, Modèles de campagnes avant Automatisation, Signalements au milieu du Simulateur ; l'organisation était en « chapitres » conceptuels (Prise en main, Simuler, Former, Mesurer, Piloter) absents du produit.
- **Trop de texte par étape** : trois blocs étiquetés (« à quoi ça sert / ce que vous pouvez faire / pourquoi c'est utile »), 80 à 100 mots, cartes de 500 px et plus.
- **Décor** : neuf couleurs d'accent, en-têtes en dégradé, icônes flottantes, confetti, halo pulsé en continu, grain de points. Cinq formes de carte différentes (haute, dense, large, replié, panneau) choisies par mesure.
- **Pas de continuité** : la carte était recréée à chaque étape (réapparition sur place), jamais déplacée ; le halo seul glissait, par une transition CSS de `top/left/width/height` + ombre de 100 vmax (repeinte à chaque image).
- **Menu en tiroir inéclairable** : sous 1 024 px, aucune entrée de menu n'était éclairée (repli sur un panneau sans halo).
- **Hack de mise en page** : `padding-bottom: 70dvh` posé sur `<body>` pour pouvoir faire défiler les pages courtes.

## Parcours

Une étape par entrée du menu, dans l'ordre du menu (produits d'abord, puis « Équipes et suivi »), puis les deux outils flottants :

`Bienvenue` → **Tableau de bord** → **Simulateur** (+ *Lancez votre première campagne*) → **Académie** → **Risque humain** → **Sentinel** → **Employés** (+ *Ajoutez vos collaborateurs*) → **Rapports** → **Cyber League** → **Configuration et aide** → *Démarrage rapide* → *Assistant* → carte de fin.

Droits complets : 13 étapes (+ accueil + fin). Les étapes sont **dérivées du modèle de navigation** (`nav-groups.ts`, `visibleGroups`) avec les mêmes règles de droits et de modules verrouillés que le menu : l'ordre ne peut plus diverger du menu, et un module non ouvrable n'est jamais présenté. Les libellés des pages listées sont ceux du menu ; une page qu'on ne peut pas ouvrir est omise de la liste.

- **Étape « module »** : le groupe du menu est éclairé en entier (en-tête + pages), la visite ouvre sa première page derrière le voile. Titre qui dit la valeur, 1 à 2 phrases, **au plus 5 lignes** (page · à quoi elle sert). Un groupe réduit à un lien (Rapports, Cyber League, Employés sans « Groupes ») n'a pas de liste : le lien est éclairé.
- **Étape « action »** : le seul geste essentiel du module, éclairé **dans la page** (créer une campagne, ajouter des collaborateurs) ; absente si le membre n'a pas le droit (`campaigns.create`, `employees.create`). Les deux seules ancres de page existantes qui valent un arrêt ; ajouter une étape d'action = ajouter une entrée `action` à `MODULE_COPY` (+ un `data-tour` dans la page).
- **Pied de menu** : « Configuration » et « Aide » forment une seule étape (le bloc épinglé est éclairé).
- **Fin** : deux suggestions (Employés, Campagne) seulement si leurs étapes ont été montrées.

## Conception

- **Retenue, pas de décor** (reprise du visuel le 2026-12-04, jugé « généré par IA » : pastille pâle derrière l'icône, liste à filet gauche et « · », barre segmentée, bouton violet par défaut). Carte blanche (sombre : ardoise) de 400 px, rayon 20, ombre en couches, sans bordure. En tête : le module en violet avec l'icône du menu (sans pastille) et « n / 13 ». Les pages du module en **tableau à deux colonnes** (`dl`, filets fins, nom du menu à gauche). **Pied teinté** qui porte toutes les commandes : indicateur de page à points (un par module, le courant allongé, comme sur un téléphone ; chaque point saute à son module), flèche retour, et bouton principal « encre » (noir ; blanc en sombre) comme les actions principales du produit. Le violet ne sert qu'au nom du module et aux points. Accueil : cycle en quatre cases numérotées ; fin : suggestions en liste à filets.
- **Orientation** : le nom du module et « n / 13 » en tête de carte (le compteur ne compte ni l'accueil ni la fin) ; en bas, **un point par module**, chaque point cliquable pour sauter à ce module. Pas de bouton « passer ce chapitre » (les points le remplacent).
- **Sortie** : croix en tête, Échap, « Plus tard » sur l'accueil ; quitter en cours de route propose une pastille « Reprendre la visite guidée n / 13 » (comportement conservé). Le clic sur le voile ne ferme rien (évite l'accident).
- **Pas de pointe/flèche** sur la carte : le halo et l'écart constant de 16 px suffisent, et une flèche mobile doublait le travail pour un gain de lecture nul.

## Page d'entrée et carte de fin (reprise du 2026-12-04)

- **Page d'entrée** (`WelcomeCard`), version chaleureuse et colorée : deux colonnes (880 px ; une colonne sous 720 px). Gauche, sur fond crème (sombre : violet profond) : pastille « Visite guidée » ambrée, **« Bonjour {prénom}, »** en orange (prénom = premier mot du nom du compte ; rien si le compte n'a pas de nom), titre 40 px « Bienvenue sur Humely », « Faisons le tour ensemble : un module après l'autre, dans l'ordre de votre menu de gauche. », « 13 étapes · environ 3 minutes », bouton principal violet **Commencer la visite** (le seul bouton violet plein des cartes ; les autres sont « encre »), **Plus tard**, mention « Vous pourrez la relancer depuis le menu de votre compte » (vraie : entrée « Revoir la visite guidée »), et en pied « Un doute en chemin ? Le centre d'aide et l'assistant sont là pour vous » (assistant cité seulement s'il est présent : une organisation peut le désactiver). Droite : **« Dans l'ordre du menu »**, le parcours : une pastille colorée par module (rose Simulateur, vert Académie, ambre Risque humain, bleu Sentinel, sarcelle Employés, indigo Rapports, orange Cyber League, violet Tableau de bord), reliées par un trait qui se dessine une fois. Intitulés et icônes lus dans le vrai modèle de navigation (`menuEntries` depuis les étapes, donc filtrés par droits et modules verrouillés) : aucun faux élément. Sur téléphone : pastilles-étiquettes colorées qui passent à la ligne, boutons pleine largeur empilés. Animations : lignes en cascade (45 ms d'écart) et trait (0,7 s), coupées en mouvement réduit.
- **Page finale** (`FinishCard`), même direction chaleureuse que l'entrée : deux colonnes (920 px ; une colonne sous 720 px, ou 520 px si aucune suggestion n'a été montrée). Gauche, fond crème : pastille verte « Visite terminée » (coche qui se dessine), **« Bravo {prénom}, »**, titre « Vous savez où tout se trouve », « Le menu suit l'ordre de la visite. En cas de doute, le centre d'aide et l'assistant sont à portée de main. », boutons **Terminer** (violet) et **Revoir la visite**. Droite : « Pour bien commencer », trois temps reliés par un trait dégradé, chacun à la couleur de son module : 1 Ajoutez vos employés (sarcelle, comme Employés ; « Sans eux, aucune simulation ne peut partir. ») → 2 Préparez votre première campagne (rose, comme Simulateur ; « Un scénario, des destinataires. ») → 3 Décidez quand elle part (ambre, pastille en pointillés : c'est une décision, pas une page ; « Maintenant, à une date précise ou plus tard : rien ne part sans votre accord. »). Les deux premiers sont des liens. Faits vérifiés dans le code : le serveur refuse une campagne sans destinataire (`NO_RECIPIENTS`) ; l'assistant de campagne propose brouillon / envoi programmé / lancement immédiat (d'où la formulation du 3e temps, et non « elle ne part que si vous la lancez », inexact pour un envoi programmé). **Revoir la visite** repart de l'accueil (`restart`) ; **Terminer** ferme et ramène au tableau de bord si on n'y est pas et qu'on peut le voir.
- Largeurs : `CARD_WIDTH` = étape 400, accueil 880, fin 920 (520 sans suggestions) (`widthOf` dans `TourStage.tsx`).

## Ligne éditoriale (réécriture de tous les textes, 2026-12-04)

À respecter pour tout texte ajouté (copie des étapes : `MODULE_COPY` dans `lib/product-tour.ts` ; cartes : `TourCards.tsx` ; anglais : `i18n/messages/en/tour.ts`).

- **Vouvoiement**, comme le reste de l'application, indicatif présent, « nous » seulement pour « Faisons le tour ensemble ».
- **Une idée par phrase**, deux phrases au plus par description (36 mots maximum, testé), lignes de liste de 12 mots au plus. Le titre énonce ce que le module apporte ; il ne répète pas le nom du module (déjà dit dans l'en-tête, testé).
- **Ponctuation** : pas de deux-points dans la prose, pas de tiret, pas de point d'exclamation, pas de « · » dans les phrases. Le « · » ne sert plus qu'à rien : la durée s'écrit « 13 étapes, environ 3 minutes ».
- **Vocabulaire** : « employés » (le libellé du menu), « campagne », « simulation », « module » pour une entrée du menu, « page » pour une seule page. Exception : « collaborateurs » dans l'étape du démarrage rapide, qui reprend le libellé exact de ce dialogue.
- **Précision d'abord** : pas de promesse que l'application ne tient pas. Vérifiés dans le code : le démarrage rapide ne compte que deux étapes indispensables (collaborateurs, envoi des e-mails), la double authentification est « recommandée, facultative » ; la détection des fuites de données est soumise à un consentement (d'où « si vous activez la détection ») ; un envoi programmé part tout seul à la date choisie (d'où « rien ne part sans votre accord », jamais « ne part que si vous la lancez ») ; l'assistant prépare des brouillons de cours et de modèles et résume une campagne ; une campagne ne peut pas exister sans destinataire.
- **Boutons** : Commencer la visite, Plus tard, Suivant, Précédent (icône seule, nom accessible), Terminer, Revoir la visite, Quitter la visite (croix). « Terminer » n'apparaît que sur la page finale ; la dernière étape dit « Suivant » comme les autres.

## Ordre avec le démarrage rapide (2026-12-04)

La visite automatique (première connexion) **passe après le démarrage rapide** et plus avant. Elle attend tant qu'un dialogue de démarrage rapide est ouvert ou sur le point de l'être (règle dans `TECHNICAL_DECISIONS.md`, état partagé dans `lib/quickstart-gate.ts`), puis démarre environ une seconde après sa fermeture, terminée ou repoussée. Le tableau de bord n'attend donc plus la visite (`blocksWelcome` supprimé du contexte). La carte de fin ne propose « Ajoutez vos employés » que si l'organisation n'a aucun employé actif (`GET /employees/stats`, comme le démarrage rapide), puisque le démarrage rapide vient souvent d'en ajouter. Vérifié dans le navigateur : compte neuf (dialogue d'abord, aucune visite pendant 6 s, visite après « Passer pour l'instant »), démarrage rapide déjà terminé (visite directe), « Terminer plus tard » depuis le récapitulatif (visite après), organisation avec un employé (carte de fin sans la première suggestion).

## Mouvement

Un **seul moteur** dans `TourStage.tsx`, une boucle `requestAnimationFrame` qui écrit directement dans le DOM (aucun rendu React par image) :

- le halo (rectangle arrondi, 5 ressorts : x, y, largeur, hauteur, rayon) et la carte (2 ressorts) sont des **ressorts à amortissement critique** (`Spring` dans `lib/product-tour.ts`) : accélération douce, aucun rebond, ≈ 0,4 s, solution analytique donc **indépendante de la cadence d'images** (testé) ;
- **chaque image relit la position réelle de l'élément** : le halo et la carte suivent un élément qui bouge (groupe du menu qui se déplie, défilement, redimensionnement) au lieu de viser une place calculée plus tôt ;
- le voile est **un seul tracé SVG** (fenêtre entière percée d'un trou arrondi, `evenodd`) : plus d'ombre de 100 vmax ; **rien n'est écrit quand rien ne bouge** (sans cela le rendu logiciel tombait à 30 images/s au repos) ;
- une étape **n'est affichée que lorsqu'elle est prête** : page ouverte, élément trouvé, immobile depuis 3 images (≤ 0,6 s), hauteur de carte connue (jumeau invisible mesuré). Pendant l'attente l'ancienne carte reste en place ; au-delà de 0,5 s elle affiche un filet « occupé ». Un élément introuvable : étape optionnelle ou d'action **passée** (5 s après l'ouverture de la page, 25 s pour que la page s'ouvre : un premier accès est lent en dev) ; sinon la carte seule, au centre ;
- contenu de la carte : fondu entrant + sortant (le contenu qui part reste 0,14 s, `inert`), hauteur de la carte animée par mesure ; largeur animée entre accueil/fin (448) et étapes (384) ;
- côté de la carte : menu → à droite ; page → dessous, dessus, droite, gauche ; **le côté précédent est préféré tant qu'il tient** (pas de bascule pendant le mouvement) mais il est **oublié à chaque nouvelle étape** ; aucun côté ne tient (élément grand comme la fenêtre) → coin le plus éloigné de l'élément ;
- défilement de la page : instantané, avant l'affichage, seulement si l'élément et sa carte ne tiennent pas déjà (`scrollDeltaFor`) ; les éléments fixes ou collants (barre du haut, assistant) ne déclenchent aucun défilement ; molette et toucher bloqués derrière le voile ;
- `prefers-reduced-motion` : ressorts remplacés par un positionnement immédiat, toutes les animations CSS coupées.

## Écrans

- **≥ 1 024 px** : carte à côté de l'élément.
- **640–1 023 px** : le menu est un tiroir ; **la visite l'ouvre** pour les étapes de menu (prop `menu` du `ProductTourProvider`, branchée sur l'état du tiroir de `layout.tsx`), l'éclaire, et le referme dès qu'elle passe à une étape de page ou se termine. La carte se met à droite du tiroir.
- **< 640 px** : carte en panneau (en bas ; en haut si l'élément y serait recouvert ; sinon le côté le plus dégagé), liste des pages omise (le menu éclairé la montre), « Précédent » réduit à sa flèche, groupe amené en haut du tiroir.

## Accessibilité

`role="dialog" aria-modal`, titre focalisé à chaque étape (annonce), focus piégé dans la carte (Tab, Maj+Tab, et rappel par `focusin` si quelque chose le prend : ouverture du tiroir), ←/→ pour naviguer, Échap pour quitter, retour du focus à l'élément qui l'avait à l'ouverture, zone `role="status"` « Étape n sur N », boutons de 40 px, croix de 36 px (44 px au toucher), segments de progression de 24 px de haut, anneau de focus visible, `aria-busy` pendant l'attente.

## Fichiers

- `web/src/lib/product-tour.ts` : étapes (`buildTourSteps`), copie (`MODULE_COPY`), progression (`chaptersOf`), placement pur (`placeCard`, `placeInCorner`, `placeSheet`, `scrollDeltaFor`), `Spring`.
- `web/src/components/tour/ProductTour.tsx` : fournisseur (état sur le compte, démarrage automatique, reprise, fermeture en fondu) et pastille de reprise. Contexte **mémoïsé** : sans cela chaque étape re-rendait toute l'application (menu, tableau de bord) ; mesuré sur le serveur de dev, c'était un pic de 260 ms par clic.
- `web/src/components/tour/TourStage.tsx` : moteur (recherche, attente, boucle, voile, carte, clavier, focus).
- `web/src/components/tour/TourCards.tsx` : cartes d'étape, d'accueil et de fin (présentation seule).
- Ancres `data-tour` : `group:<id>` (enveloppe d'un groupe du menu) et `nav-footer` ajoutées à `SidebarNav.tsx` ; déjà présentes : `dash-score`, `dash-todo`, `dash-header`, `camp-create`, `emp-actions`, `quickstart`, `assistant`, `nav-<groupe>`.
- `web/src/lib/i18n/messages/en/tour.ts` : textes anglais (le test de couverture exige une traduction par texte, et refuse les clés périmées).
- CSS : bloc « Product tour » de `globals.css` (`tour-*`) ; `pt-rise` et `pt-fade` conservés (utilisés par `Modal` et plusieurs dialogues).

## Vérifié

`tsc`, `eslint` (dossier de la visite), Vitest `product-tour.test.ts` (37 contrôles dont : l'ordre de la visite est celui du menu, droits, modules verrouillés, placement, ressort) et couverture i18n. Navigateur (Chromium headless, compte jetable `@example.com`) : parcours complet à 1 440, 1 920, 1 024×700, 768, 390 ; sombre ; animations réduites ; aucun chevauchement carte/halo ni débordement de l'écran mesuré à chaque étape ; clavier (flèches rapides, Tab/Maj+Tab, Échap), reprise, saut par segment, redimensionnement en cours d'étape (bureau ↔ téléphone, tiroir ouvert/fermé), élément introuvable ; droits limités et modules verrouillés par interception de `GET /auth/me` et `GET /modules`.

## Pièges

- **Serveur de dev** : le premier accès à une page est long (compilation) ; la visite attend jusqu'à 25 s avant de passer une étape d'action. Préchauffer les routes (`curl`) avant de mesurer.
- **Mesure de fluidité** : en Chromium headless (rendu logiciel, pas de GPU), un voile plein écran en mouvement coûte quelques images ; au repos 60 images/s. Les chiffres bruts ne sont pas ceux d'un poste réel.
- **Tests par interception** : `/auth/me` n'est lu qu'à un rechargement (la connexion fournit déjà l'utilisateur) → recharger après la connexion. Fournir un corps explicite (`body: JSON.stringify`), pas `response + json`.
- **Rejeu** : une visite terminée ne se relance pas seule (menu du compte → « Revoir la visite guidée », qui envoie `restart`). Le dialogue « Démarrage rapide » du tableau de bord s'ouvre alors par-dessus : le fermer avant de cliquer le menu.
- Les anciens identifiants mémorisés (`dash-score`, `campaigns`…) n'existent plus : `resolveStartIndex` retombe sur l'accueil.
- `isPinned` lit `getComputedStyle` sur la chaîne d'ancêtres : appelé une fois par étape, pas par image.

## Reste / limites

- Pas de test e2e versionné (comme pour le reste de l'application).
- Les étapes d'action n'existent que pour deux modules : les autres n'ont pas d'ancre de page stable (leurs pages ont été refaites une à une). En ajouter = poser un `data-tour` sur le geste principal de la page.
- Pas vérifié sur un vrai GPU, ni avec un lecteur d'écran réel, ni en build de production (mesures faites sur le serveur de dev).
- Textes anglais écrits à la main.
