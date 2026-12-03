# Navigation latérale

La barre latérale reprend la logique d'organisation d'usecure (uPhish / uLearn) : elle est **découpée par ce qu'on est en train de
faire**, chaque espace se déplie sur ses propres pages. Le modèle est dans `web/src/components/nav/nav-groups.ts` (un seul endroit :
renommer un espace ou déplacer une page se fait là), le rendu dans `SidebarNav.tsx`, les règles testées dans `nav-groups.test.ts`.

| Espace | Pages |
|---|---|
| **Simulateur** (simulations de phishing ; icône hameçon) | Campagnes · Programmes · Modèles de campagnes · Pages de simulation · Modèles d'e-mails · Signalements |
| **Académie** (formation) | Formations Humely · **Mes formations** · Rapport de formation · Password Health |
| **Cyber League** (gamification) | entrée principale à part entière (lien direct, sans sous-menu) : le hub `/gamification` ; le catalogue de badges s'y atteint par un bouton |
| **Employés** | Employés · Groupes |
| **Risque humain** (groupe déplié, une page par question) | Vue d'ensemble (`/risk` : maturité en trois bandes, évolution, quatre comportements, couverture, trois premières actions, bouton Rapport direction) · Actions prioritaires (`/risk/actions` : cinq questions par action, effets observés, qualité des données, apprentissage post-simulation) · Accompagnement (`/risk/employees` et fiche `/risk/employees/[id]`, permission `risk.individual.view` ; titre de page « Accompagnement individuel ») · Groupes (`/risk/groups`) · Fuites de données (`/risk/exposure`) |
| **Rapports** | Résultats de simulation |

En plus : Tableau de bord en tête ; Configuration, Aide et Administration épinglés en bas.

## Refonte visuelle (2026-12-02)

Même modèle (`nav-groups.ts`), même structure, aucune page perdue. Ce qui change :

- **Deux zones sous le tableau de bord** (`zone` dans `NavGroup`) : « Modules » (Simulateur, Académie, Risque humain, Sentinel : les quatre produits vendus) et « Équipes et suivi » (Employés, Rapports, Cyber League), chacune avec une légende de 11 px. Configuration et Aide restent épinglées au-dessus du bloc organisation.
- **Dimensions** : 256 px de large ; lignes d'espace 40 px (44 px sur téléphone), sous-rubriques 34 px (40 px sur téléphone) ; icônes 18 px, trait 1,75, écart de 12 px ; le trait guide d'un espace passe par le centre de son icône.
- **Icônes** : une icône distincte par espace (testé) ; Sentinel = `ShieldCheck`, Risque humain = `Gauge`, Rapports = `FileChartColumn`, Aide = `CircleHelp`. Les sous-rubriques n'ont pas d'icône (celle de l'espace suffit ; vingt icônes de plus doubleraient la densité).
- **États** : repos gris bleuté sans fond ; survol fond très léger + texte renforcé ; page courante fond violet clair, libellé plus gras, icône violette et repère (languette au bord de la barre pour un lien de premier niveau, trait guide pour une sous-rubrique) : jamais la couleur seule.
- **Bêta** : fine étiquette contournée juste après le nom, plus de pastille pleine.
- **Défilement** : la liste défile seule ; fondu en haut/en bas quand il y a de la suite ; à chaque navigation, la page courante est ramenée dans la zone visible.
- **Ouverture par défaut** : l'espace de la page courante ; sur une page sans espace (tableau de bord), Simulateur. Les choix mémorisés priment toujours.
- **Bloc organisation** : ligne compacte sans cadre (avatar 36 px, nom, « Organisation », double chevron seulement quand un menu existe) séparée par un filet.
- **Pas de mode compact** (décision) : sous 1 024 px le tiroir offre déjà toute la largeur ; des espaces à 5-7 pages ne se réduisent pas à des icônes sans fenêtres volantes, un second modèle de navigation qui entre en conflit avec la visite guidée (elle ouvre des espaces précis).
- **Tiroir mobile** : sans flou de fond ; le focus revient au bouton du menu à la fermeture.

## Choix, par rapport à la capture de référence

- **Pas de double navigation** : la barre d'onglets qui répétait les pages d'une section au-dessus du contenu a été supprimée — toutes
  les pages sont dans la barre latérale, une seule fois (testé : aucune page en double, aucune perdue).
- **Libellés courts** (≤ 24 caractères, testé) : jamais de retour à la ligne dans les 250 px.
- **Là où vous êtes est toujours visible** : la page courante est surlignée sur le trait guide de son espace ; si l'espace est replié, il
  porte un point et une icône violette. Naviguer (par un lien, un bouton) vers une page d'un espace replié le **redéplie**.
- **Mémoire** : ce que la personne plie/déplie est retenu (`localStorage`, silencieux si indisponible). Par défaut : Simulateur et
  Académie ouverts, le reste replié.
- **Permissions** : une page interdite disparaît ; un espace sans page autorisée disparaît ; un espace avec une seule page devient un
  simple lien.
- **Accessibilité** : en-têtes en `button` avec `aria-expanded`/`aria-controls`, contenu replié `inert` (hors de l'ordre de tabulation),
  animation coupée sous `prefers-reduced-motion`. Même composant dans le tiroir mobile.
- Lignes compactées pour que les quatre espaces tiennent dans 900 px de haut sans défilement.

## Deux catalogues de cours

- **Formations Humely** (`/formations`, page « Bibliothèque de formations ») : uniquement les cours **fournis et maintenus par Humely** (portée `PLATFORM`). On les consulte ;
  pas de bouton de création, pas de filtre de statut. Un lien « Mes formations » renvoie vers l'autre catalogue.
- **Mes formations** (`/formations/mes-cours`) : uniquement les cours **créés par l'organisation** (portée `ORGANIZATION`) — brouillons, publiés (donc
  assignables) et archivés. C'est ici que vivent « Créer un cours », le filtre de statut et le bouton « Assigner » des cartes. Un lien
  « Bibliothèque Humely » renvoie vers le premier.

Les deux pages sont le même composant (`CourseCatalog`) paramétré par la portée : mêmes filtres de recherche/catégorie, autre contenu,
autre texte d'état vide. La page « Créer un cours », le studio d'édition et leurs liens de retour appartiennent à « Mes formations ». La page de
**détail** d'un cours (`/formations/:id`) peut être l'un ou l'autre et son URL ne le dit pas : la page le déclare une fois le cours chargé
(`nav-hint.ts`), la barre latérale s'y conforme (« Mes formations » pour un cours de l'organisation, « Bibliothèque » pour un cours Humely) et le lien
de retour suit.

## Cartes ou liste

Les deux catalogues s'affichent **en cartes** (9 par page) ou **en liste horizontale** (une ligne par cours, 20 par page : nom avec sa
vignette et sa description, catégorie, statut, durée et niveau, dernière modification, actions). Un bouton à deux icônes à droite des
filtres bascule ; le choix est retenu (`localStorage`) et commun aux deux pages. Les colonnes Statut et Modifié n'existent que pour
« Mes formations » (les cours Humely sont tous publiés). La colonne **Nom** se trie (A→Z, Z→A, retour à l'ordre par défaut) **côté serveur**
(`GET /trainings?sort=name_asc|name_desc`, insensible à la casse, départage par identifiant) : trier seulement la page affichée serait
trompeur dès qu'il y a plusieurs pages. Pas de cases à cocher (comme sur la maquette) : aucune action groupée n'existerait derrière.

La vignette d'un cours est toujours affichée **en entier** : l'image est contenue (jamais rognée, quelles que soient ses proportions) sur
une copie floue et agrandie d'elle-même qui remplit le cadre ; les cartes sont un peu plus hautes (176 px au lieu de 128 px).


## Barre du haut (2026-12-02)

`app/(app)/layout.tsx` (cadre), `components/nav/TopbarSearch.tsx`, `QuickStartButton.tsx`, `ThemeToggle.tsx`, `NotificationBell.tsx` (+ `notifications/`), `nav/UserMenu.tsx`. Styles communs : `nav/topbar-styles.ts` (`TOOL_BUTTON`, `TOOL_ICON`, `POPOVER`).

- **Cadre** : 64 px (l'en-tête du logo de la barre latérale fait aussi 64 px, les deux filets se prolongent), fond plein sans flou, même gouttière et même largeur maximale que le contenu : la recherche commence là où commence la page. (`ReportNav` colle à `top-16`.)
- **Hiérarchie** : la recherche à gauche (jusqu'à 560 px), les outils à droite — Démarrage rapide, thème, notifications — puis un filet et le compte. Outils = carrés fantômes de 40 px sans bordure, icônes Lucide 18 px/trait 1,75 ; un seul traitement.
- **Recherche** : même moteur (`/portfolio/quick`, pages filtrées par permissions, `paletteEntries`), mêmes touches. Ajouts d'affichage : raccourci annoncé dans le champ (⌘K / Ctrl K), résultats en deux sections « Clients » puis « Pages », icône de page = celle de sa rubrique dans la barre latérale (page en premier, rubrique en discret), rappel clavier en pied (cache sur écran tactile), indicateur de chargement, message si les clients n'ont pas pu être chargés. Sur téléphone : un bouton qui déplie le champ sur toute la barre.
- **Démarrage rapide** : tuile violet très pâle ; icône seule jusqu'à `lg`, avec son libellé dès `xl` (infobulle en dessous). Le nom accessible commence par le texte visible.
- **Notifications** : mêmes données et actions ; badge 16 px dans le coin de la cloche, violet (rose seulement si une partie est critique), `99+` au-delà, rien à zéro ; le panneau (déjà refait) change seulement de rayon/ombre pour s'aligner sur les autres fenêtres.
- **Menu du compte** : avatar sans dégradé (initiales sur violet pâle ou photo), nom, chevron ; menu `role=menu` parcouru aux flèches (Haut/Bas/Début/Fin), premier élément focalisé à l'ouverture, Échap rend le focus au bouton. Mêmes entrées qu'avant (Paramètres du compte, visite guidée si disponible, déconnexion).


## Recherche globale (2026-12-02)

`components/nav/TopbarSearch.tsx` (contrôleur) + `components/nav/search/` (`SearchResults`, `Highlight`, `use-visual-viewport`) ; logique pure testée : `lib/palette-match.ts` et `paletteEntries` dans `lib/portfolio-tools.ts`. Moteur inchangé : les clients viennent de `/portfolio/quick` (serveur), les pages sont filtrées localement selon les droits (produit, configuration, compte, pages du cabinet).

- **Correspondance** : chaque mot saisi doit se retrouver (titre, rubrique ou mots-clés ; accents, majuscules, tirets et élisions ignorés : « email » trouve « d’e-mails »). Classement : début de mot du titre, puis dans le titre, début de la rubrique, dans la rubrique, mots-clés seuls ; les clients du serveur restent en tête.
- **Familles** : Clients · Pages · Configuration · Mon compte (types réels des données), la famille qui répond le mieux d'abord ; l'en-tête n'apparaît que s'il y a au moins deux familles. Une page est son titre, la rubrique d'où elle vient en discret à droite ; les lettres saisies sont plus foncées et plus grasses (jamais une autre couleur).
- **Sans saisie** : clients épinglés puis récents, six pages et « N autres pages : saisissez un mot ». **Pendant le chargement** les clients du mot précédent ne sont pas proposés comme s'ils correspondaient.
- **États** : chargement (rotation discrète dans le champ, liste stable), vide (« Aucun résultat pour « x » », sans suggestion inventée), erreur des clients (les pages restent, « Réessayer » ; sans aucun résultat, un bloc d'erreur) ; l'échec se dit en ~1 s (un nouvel essai).
- **Clavier** : Ctrl+K / ⌘K (pas dans un éditeur de texte riche ; sélectionne la saisie précédente), ↑ ↓ (la ligne active reste visible), Entrée, Échap (efface puis ferme). `role="search"`, combobox/listbox, `aria-activedescendant`, nombre de résultats annoncé.
- **Téléphone** : un bouton ouvre une feuille plein écran (portail, rangées de 48 px, page figée derrière) dont la hauteur suit la partie réellement visible quand le clavier virtuel s'ouvre ; Fermer / Échap la referme et rend le focus au bouton.


## Console du cabinet, audit radical (2026-12-03)

`/organizations` passe de 12 pages à 8 (la matrice des accès d'Équipe, retirée un temps, a été remise à la demande du fondateur) : **Portefeuille** (Clients, Équipe, Bibliothèque, Rapport) et **Cabinet** (Alertes, Marque, Intégrations pour un revendeur, Offre et facturation *seulement une fois une offre publiée*). Modèle : `lib/portfolio-nav.ts` (testé).

| Retiré | Pourquoi | Où c'est passé |
|---|---|---|
| Abonnements | doublon : la liste Clients porte déjà l'état, le plan, l'échéance et le filtre ; la page n'ajoutait que « Gérer » (= entrer dans le client) | filtre Clients (`?abonnement=` / `?a=1`), tuiles « En essai » et « Paiements en retard » qui filtrent sur place ; l'ancienne adresse redirige, `?view=` converti |
| Analyse | assistant à mots-clés (12 questions) = filtres déguisés ; comparaison anonymisée muette sous 5 clients | liste Clients triée par priorité + Rapport consolidé (risque, tendances) ; l'API `benchmark`/`assistant` est supprimée, `scoreBand` reste pour le rapport partagé |
| Mon activité | journal personnel transversal ; chaque client a déjà son journal d'audit | Configuration → Membres & accès → Journal de chaque client ; API `activity` supprimée |
| Distribution | aucun distributeur, aucun lien (voir TECHNICAL_DECISIONS) | supprimée |

- **Un compte à organisation unique n'a pas de console** : `organizations/layout.tsx` renvoie vers l'accueil sauf pour un cabinet (`can_create_organizations`) ou une personne dans au moins deux organisations ; la recherche n'offre plus ces pages aux autres.
- **Offre et facturation** reste accessible par son adresse (et `/billing` y mène) mais n'est dans la barre que si l'offre partenaire est publiée : aujourd'hui elle ne dit que « pas encore définie ».
- API : `GET /portfolio/subscriptions`, `/activity`, `/benchmark`, `POST /portfolio/assistant` supprimés ; le filtre `subscription=TRIAL` inclut maintenant les essais bientôt terminés (les tuiles et le filtre comptent la même chose).

### Le risque dans la liste Clients (2026-12-03)

`GET /portfolio` porte maintenant `risk` par client (dernier instantané organisationnel du modèle courant, une requête pour tous les clients ; `null` sans droit `risk.view` chez ce client, sans instantané, ou masqué par le seuil de confidentialité du client : jamais un zéro). Nouveau signal `RISK_DETERIORATING` (avertissement) quand la tendance du modèle est « en dégradation », avec les points gagnés sur 30 jours : il entre dans « À traiter », le filtre et le tri par priorité. Nouveau tri « Risque le plus élevé » (les clients sans chiffre en dernier). Côté page : colonne « Risque » (score/100 · niveau, et la tendance quand elle n'est pas déjà dite par le signal), visible dès qu'un client de la page a un chiffre. Aucun seuil inventé : seule la tendance calculée par le modèle déclenche le signal.

## « Créer une organisation » (2026-12-03)

Dialogue (`components/CreateOrganizationModal.tsx` + `components/organization-create/`), ouvert depuis Mes organisations et le sélecteur d'organisation ; route, API (`POST /organizations`), redirection (`…?quickstart=1`), rôle propriétaire et invitation inchangés. Trois sections sur une seule page : **l'organisation** (nom en grand ; pays par recherche, accents ignorés ; fuseau en une ligne avec « Modifier » ; le décalage UTC est celui d'aujourd'hui et la ligne dit « change avec l'heure d'été » quand le fuseau en change), **point de départ** (organisation vide, ou reprise des réglages d'un client avec, à l'écran, « Repris » : horaires d'envoi, formation sans les cours obligatoires, confidentialité, Cyber League, double authentification, assistant Humely, et « Jamais repris » : employés, accès et membres, contacts, réglages d'envoi SMTP, annuaires connectés, campagnes et contenus — miroir de l'allow-list `organization-template.ts` ; section absente quand aucun client n'est proposable), **propriétaire chez le client** (facultatif ; dit qu'une invitation partira à la création, valable 7 jours, rôle propriétaire, et que le créateur le reste). Les refus du serveur sur un champ s'affichent sous ce champ ; un échec ne vide rien ; un seul envoi possible (champs et boutons figés pendant la création). `Modal` : Échap déjà utilisé par un contrôle interne (liste des pays) ne ferme plus le dialogue.

## Page « Alertes » refaite (2026-12-03)

`/organizations/alerts` en centre de supervision, autour de trois questions : où en est le portefeuille (trois chiffres + « Alertes en cours »), qu'est-ce qui est surveillé (« Règles de surveillance » + constructeur), comment être prévenu (« Résumé quotidien par e-mail »). **Aucune route, API, permission ni règle métier touchée** (front seul).

- **Architecture** : `app/(app)/organizations/alerts/page.tsx` assemble ; `components/portfolio/alerts/` = `use-alerts.ts` (lecture + toutes les actions, commutateurs optimistes avec retour arrière), `AlertsSummary`, `OpenAlertsPanel`, `RulesPanel`, `RuleBuilder`, `DigestPanel`, `alerts-ui.tsx` (commutateur, boutons, squelette). Logique pure testée : `lib/portfolio-alerts-view.ts` (formulation des règles, `alertsPosture`, tri, doublons, comptes).
- **Un zéro ne rassure jamais seul** : 4 situations — `no-rules` (« — », « rien n'est surveillé »), `all-paused`, `quiet` (0 + « aucune de vos N règles actives n'est déclenchée » + rappel qu'un client sans mesure ne déclenche pas une règle chiffrée), `raised`.
- **Règle = phrase** : « M'alerter lorsque le score de risque d'un client atteint ou dépasse 70 / 100 ». Libellés alignés sur ce que le serveur teste (`>=` → « atteint ou dépasse », `<` → « passe sous »). Seuil : champ numérique exact + curseur synchronisés, valeur proposée = celle du serveur. Périmètre : UNE étiquette parmi celles que portent les clients (le serveur n'en garde qu'une, pas de multi-sélection) ; sans étiquette, le champ est désactivé et dit où en poser (fiche du client). La gravité est fixée par le TYPE de règle (miroir de `KIND_SPECS` dans `KIND_SEVERITY`) : affichée dans le constructeur et la liste. Pas de modification d'une règle (le serveur n'a que pause/reprise et suppression). Doublon exact refusé côté formulaire (le serveur l'accepterait).
- **Résumé** : interrupteur = état réel enregistré ; « Envoi ponctuel » distinct (envoie les alertes non encore signalées à sa propre adresse, ne change pas l'interrupteur) ; retour = réponse du serveur (envoyé / rien de nouveau / non remis / erreur), jamais simulé. « Vers 8 h » : le cron horaire part à :20, l'envoi réel est donc vers 8 h 20.
- **Recalculer maintenant** : bouton discret dans l'en-tête, désactivé pendant le calcul, résultat écrit à côté (« Recalculé à 17:31 : 0 nouvelle, 0 résolue »). Les alertes sont déjà recalculées toutes les heures et à chaque changement de règle.
- CSS : `.lx-flash` (globals.css) pour la règle qui vient d'être ajoutée ; `prefers-reduced-motion` coupe aussi `lx-panel-in`/`lx-badge-pop`.

## « Inviter des collaborateurs » refait (2026-12-03)

Le dialogue d'invitation multi-clients (bouton de la page Équipe, et action groupée de la liste Clients avec `fixedIds`) est refait : **aucune route, API, permission ni règle métier touchée** (`POST /portfolio/bulk/invite`, `dryRun` puis envoi réel, inchangés). Il remplace `InvitePanel` de `BulkPanels.tsx` (qui garde les autres panneaux groupés et `useRefreshPortfolio`).

- **Architecture** : `components/portfolio/invite/` = `InvitePanel` (machine à trois temps : saisir → vérifier → envoyé), `RecipientsField` (puces), `RoleChoice`, `InviteClients` (+ `FixedClients`), `InviteSummary` (récapitulatif), `InviteReview` (aperçu serveur puis résultat). Logique pure testée : `lib/invite-form.ts`.
- **Vérification = l'aperçu serveur existant** (`dryRun`) : il compte, client par client, les invitations qui partiront, les personnes déjà membres écartées et les refus (droit, client suspendu). Le chiffre du récapitulatif de saisie est donc une BORNE HAUTE (« jusqu'à N ») ; le chiffre exact vient de la vérification. Le bouton final dit « Envoyer N invitations » avec N = somme des `detail.invited` du serveur. Changer quoi que ce soit après la vérification la jette (clé = adresses, rôle, clients).
- **Saisie** : puces ; collage d'une liste (lignes, virgules, point-virgules, espaces, tabulations, en-têtes « Nom <adresse> ») ; adresse illisible = puce rouge avec icône, cliquable pour corriger ; doublons ignorés et signalés ; 25 adresses lisibles au plus (au-delà : non ajoutées, nommées, jamais perdues en silence) ; Retour arrière sur champ vide reprend la dernière puce ; le texte en cours compte comme une adresse. Aucune restriction de domaine (la règle serveur est « quelquechose@quelquechose.xx »).
- **Clients** : recherche + étiquette ; la sélection appartient à la personne, pas à la liste (recherche/filtre/défilement ne la changent jamais) ; « Sélectionner les N résultats » (agit sur les résultats comptés) distinct de « Tout désélectionner (N) » (agit sur toute la sélection) ; « dont N hors de cette recherche » ; affichage 60 par 60 ; clients suspendus/archivés marqués (le serveur y refuse).
- **Accès** : trois choix côte à côte + une ligne qui suit le choix (Analyste = consulte ; Administrateur = gère le quotidien, pas les rôles ; Propriétaire = tous les droits). Administrateur/Propriétaire : rappel que chaque client refuse si l'on n'y a pas « Gérer les rôles ».
- **Sécurité d'envoi** : rien ne part avant « Envoyer N invitations » (vérifié : 0 invitation en attente après la vérification, +N après l'envoi) ; double clic = une seule requête (`useSingleFire`) ; erreur 4xx = rien n'a été fait ; erreur réseau/5xx = avertissement « certaines invitations ont peut-être été envoyées » ; la saisie est conservée sur toute erreur.
