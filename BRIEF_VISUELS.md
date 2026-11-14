# Brief visuels : ce qu'il faut produire

Règle de fond : **chaque visuel est une capture fidèle de l'application réelle.** Rien n'est dessiné ni retouché dans son contenu. Les données affichées doivent provenir d'une **organisation de démonstration** (nom, personnes et adresses fictifs en `@example.com`), et la légende du site le dit.

## Comment remplacer ou ajouter un visuel

1. Déposez le fichier dans `web/public/marketing/` **avec le nom exact** indiqué dans la colonne « Fichier ».
2. Relancez le serveur (ou reconstruisez) : le site détecte la présence du fichier, lit lui-même ses dimensions et affiche le visuel à son emplacement. **Tant qu'un fichier est absent, l'emplacement n'est pas affiché** (la section reste propre, sans rectangle vide ni faux écran).
   - Si, en développement, l'ancienne image s'affiche encore après un remplacement sous le même nom, c'est le cache d'optimisation d'images de Next : supprimez `web/.next/dev/cache/images` (et `web/.next/cache/images`) ou donnez un nouveau nom au fichier (et mettez-le à jour dans le registre).
3. Les emplacements, dimensions, textes alternatifs et légendes sont centralisés dans **`web/src/lib/marketing-assets.ts`**. Pour ajuster une légende, c'est le seul fichier à ouvrir.

Format général : **JPEG qualité 85–90 ou PNG** pour une capture ; **x2 (retina)** : prenez la capture avec un facteur d'échelle 2 (navigateur à 100 % de zoom, écran retina, ou outil de capture à 2×). Poids visé < 400 Ko par image (le site génère lui-même les versions réduites et le format WebP/AVIF).
Fenêtre du navigateur : **1440 px de large**, thème **clair**, zoom 100 %. Masquez la barre d'adresse et les extensions ; fermez la visite guidée, la pastille de reprise et les notifications avant de capturer.

## État des visuels

| Priorité | Fichier | Emplacement | État |
|---|---|---|---|
| — | `hero-indices.jpg` | Héros | ✅ Capturé (enquête guidée, scénario CRM) |
| — | `post-simulation.jpg` | Grille « comment ça marche », carte « Expliquer » | ✅ Capturé |
| — | `campaign-library.jpg` | Carte « Simuler » | ✅ Capturé |
| **P1** | `risk-overview.jpg` | Carte « Mesurer » | ❌ À produire |
| **P1** | `program-automation.jpg` | Carte « Former » | ❌ À produire |
| **P1** | `employee-space-mobile.png` | Section « Vos équipes » | ❌ À produire |
| **P2** | `partner-portfolio.jpg` | Bloc revendeurs et page partenaires | ❌ À produire |
| **P2** | `report-pdf.jpg` | Carte « Mesurer » (variante) ou page Risques humains | ❌ À produire |
| **P2** | `demo-loop.mp4` + `demo-loop-poster.jpg` | Héros ou section « Comment ça marche » | ❌ À produire. **Non encore branché dans la page** : l'emplacement sera câblé à réception de la vidéo (lecteur accessible, sans lecture automatique) |
| **P3** | `course-player.jpg` | Page Sensibilisation | ❌ À produire |
| **P3** | `sentinel-findings.jpg` | Page Sentinel (jamais l'accueil) | ❌ À produire (voir réserve) |

Les trois visuels déjà capturés ont été pris sur une organisation jetable (supprimée), à partir de l'aperçu administrateur en lecture seule : le bandeau « Aperçu administrateur : rien n'est enregistré… » est visible, ce qui est volontaire. Vous pouvez les reprendre avec vos propres données si vous préférez.

## Préparer l'organisation de démonstration (une fois, pour tous les visuels)

- Organisation nommée **« Exemple SAS »** (ou un nom évidemment fictif).
- **25 collaborateurs fictifs** répartis en 3 groupes (par exemple Comptabilité, Commercial, Direction), adresses `@example.com`.
- **2 ou 3 campagnes terminées** à des dates différentes, avec des résultats variés (une bonne et une moins bonne) pour que les courbes et bandes ne soient pas uniformes.
- **1 programme automatique** actif (voir P1-2).
- SMTP de test : n'envoyez rien de réel.
- Ne montrez jamais d'adresse e-mail réelle, de nom réel, de logo de client ni de données issues de la production.

---

## P1-1 · `risk-overview.jpg` : la vue de risque humain

| Champ | Contenu |
|---|---|
| **Section** | Grille « Comment ça marche », carte « Mesurer des progrès, pas des clics » |
| **Objectif commercial** | Prouver que le produit donne une lecture lisible et une priorité, pas seulement un taux de clic. Répond à l'objection du RSSI : « qu'est-ce que je rapporte à ma direction ? » |
| **Contenu exact** | Page **Risque humain → Vue d'ensemble** avec des données de démonstration, période 90 jours |
| **Éléments à faire apparaître** | Les compétences par thème avec leurs bandes (Solide / À pratiquer / À renforcer) ; l'action prioritaire avec la donnée qui la justifie ; la sélection de période. Si la page affiche des groupes, au moins 3 groupes |
| **Cadrage** | Zone de contenu principale uniquement, **sans la barre latérale** ni la barre supérieure. Recadrage serré sur les bandes de compétences et l'action recommandée |
| **Format / dimensions** | JPEG, **1600 × 1100 px** (ratio 16:11), pris à 2× |
| **Fond** | Le fond gris clair natif de l'application, thème clair |
| **À masquer** | Nom de l'utilisateur, noms de personnes (seuls les groupes doivent apparaître), tout identifiant |
| **Pourquoi** | C'est la preuve visuelle de l'argument « des progrès lisibles ». Aucune maquette ne peut la remplacer sans risquer d'être prise pour une promesse |

## P1-2 · `program-automation.jpg` : le programme automatique

| Champ | Contenu |
|---|---|
| **Section** | Carte « Former sans assigner à la main » |
| **Objectif commercial** | Montrer concrètement que l'enchaînement (simulation, formation, rappels, nouvel essai) est configuré une fois. C'est l'argument n°1 du positionnement |
| **Contenu exact** | La page de **détail d'un programme** (Automatisation → un programme) qui affiche ses étapes et sa cadence ; si l'écran n'est lisible qu'en deux parties, prenez la plus parlante |
| **Éléments à faire apparaître** | La cadence, l'audience, les étapes (campagne, formation assignée, rappel, nouvel essai) ou l'équivalent affiché par l'application, l'état « actif » |
| **Cadrage** | Contenu uniquement, sans barre latérale ; marges de 24 px autour du bloc principal |
| **Format / dimensions** | JPEG, **1600 × 1000 px**, pris à 2× |
| **Fond** | Fond natif de l'application, thème clair |
| **À masquer** | Noms de personnes, adresses |
| **Pourquoi** | Transforme « tourne toute seule » en preuve. **Avant la capture, vérifiez que chaque étape visible existe réellement** : le site ne doit rien promettre que l'écran ne montre pas |

## P1-3 · `employee-space-mobile.png` : l'espace du collaborateur sur téléphone

| Champ | Contenu |
|---|---|
| **Section** | « Vos équipes l'acceptent » |
| **Objectif commercial** | Lever l'objection « mes salariés vont mal le vivre » : montrer une page simple, sans compte, avec une seule prochaine étape |
| **Contenu exact** | La page **Mon espace** d'un collaborateur de démonstration, ouverte depuis son lien personnel, sur un **vrai écran de téléphone** ou l'émulation mobile du navigateur |
| **Éléments à faire apparaître** | L'action « À faire maintenant » avec sa durée ; la progression en compétences ; **aucun** historique de clics (par conception) |
| **Cadrage** | Écran complet du téléphone, **sans** cadre d'appareil dessiné (le site ajoute le sien) |
| **Format / dimensions** | PNG, **780 × 1688 px** (390 × 844 à 2×) |
| **Fond** | Fond natif |
| **À masquer** | Nom et adresse du collaborateur : utilisez un nom fictif évident |
| **Pourquoi** | C'est le seul visuel qui montre le produit **du point de vue de la personne testée**, donc celui qui rassure le dirigeant et le DRH |

## P2-1 · `partner-portfolio.jpg` : le portefeuille revendeur

| Champ | Contenu |
|---|---|
| **Section** | Bloc « Revendeurs » de l'accueil, page `/partenaire` |
| **Objectif commercial** | Faire comprendre en 3 secondes « un compte, tous mes clients » à un cabinet ou un prestataire |
| **Contenu exact** | Page **Organisations** (portefeuille), avec **5 à 8 clients fictifs** (« Client Alpha », « Atelier Exemple »…) ; si possible l'onglet **Rapport** consolidé ou la file « À traiter » |
| **Éléments à faire apparaître** | La liste de clients avec leur état ; les filtres ou étiquettes ; le périmètre sélectionné |
| **Cadrage** | Contenu uniquement, sans la barre latérale |
| **Format / dimensions** | JPEG, **1600 × 1000 px**, pris à 2× |
| **Fond** | Fond natif, thème clair |
| **À masquer** | Tout nom de client réel, tout logo réel. N'affichez pas la fonction de marque du cabinet avec un logo réel d'un tiers |
| **Pourquoi** | Seule preuve visuelle du fonctionnement multi-organisations. **À produire seulement si vous souhaitez promouvoir l'offre partenaire** : son tarif n'étant pas défini, l'image ne doit pas promettre un modèle économique |

## P2-2 · `report-pdf.jpg` : un rapport exporté

| Champ | Contenu |
|---|---|
| **Section** | Carte « Mesurer » (variante) ou page Risques humains |
| **Objectif commercial** | Montrer « le livrable pour ma direction / mon client » |
| **Contenu exact** | La première page du **rapport de campagne ou du rapport consolidé en PDF**, ouverte dans un lecteur PDF |
| **Cadrage** | Page entière, sans l'interface du lecteur |
| **Format / dimensions** | JPEG, **1240 × 1754 px** (A4 à 150 dpi) |
| **Fond** | Fond de page blanc, ombre légère (ajoutée par le site) |
| **À masquer** | Noms de personnes |
| **Pourquoi** | Les décideurs achètent aussi un document qu'ils peuvent transmettre |

## P2-3 · `demo-loop.mp4` : démonstration vidéo de 60 à 90 secondes

| Champ | Contenu |
|---|---|
| **Section** | Héros (lecture au clic sur la capture), ou section « Comment ça marche » |
| **Objectif commercial** | Faire comprendre l'enchaînement complet en une minute : le **clic**, l'**explication**, la **formation assignée**, la **mesure** |
| **Scénario conseillé** | 1) la simulation reçue (5 s) ; 2) le clic et la page qui explique (20 s) ; 3) la formation assignée et le rappel (15 s) ; 4) la vue de risque (20 s) ; 5) écran de fin avec « Essayer 14 jours » (5 s) |
| **Éléments d'interface** | Les écrans réels uniquement, dans l'ordre de l'histoire. Aucun effet de zoom exagéré |
| **Format / dimensions** | MP4 H.264, **1920 × 1080**, 30 i/s, **sans son** (ou avec sous-titres incrustés), poids < 8 Mo. Fournir aussi `demo-loop-poster.jpg` (1920 × 1080) : première image représentative |
| **Fond** | Fenêtre de navigateur à 1440 px, thème clair |
| **À masquer** | Barre d'adresse, extensions, notifications, tout nom réel |
| **Pourquoi** | La vidéo remplace la démonstration commerciale que les concurrents imposent : c'est le levier d'une souscription directe |

## P3-1 · `course-player.jpg` : une formation en cours

| Champ | Contenu |
|---|---|
| **Section** | Page Sensibilisation |
| **Contenu** | Une étape interactive d'un cours (par exemple l'enquête dans une messagerie simulée, ou le jeu d'association), en **aperçu administrateur** |
| **Format** | JPEG, **1600 × 1000 px**, 2× |
| **Pourquoi** | Montrer que la formation n'est pas un PDF. **Avant la capture, vérifiez que le format montré est publié et accessible à un compte neuf** (le projet note que certains formats sont en brouillon) |

## P3-2 · `sentinel-findings.jpg` : constats Sentinel

| Champ | Contenu |
|---|---|
| **Section** | Page Sentinel uniquement |
| **Contenu** | La liste des constats d'un tenant de démonstration |
| **Réserve** | Sentinel n'a jamais été exécuté sur un vrai tenant. Ne produisez ce visuel que si vous disposez d'un tenant de test réel et de données que vous pouvez montrer ; **sinon, laissez la page sans visuel** |

---

## Éléments de confiance à me fournir (hors visuels)

| Élément | Pourquoi | Format |
|---|---|---|
| **Hébergeur de production** (nom, pays) et mention du DPA | Première objection d'un RSSI | Une phrase validée |
| **Un à trois clients référents** prêts à être cités | Remplacent la preuve sociale absente | Nom, secteur, taille, citation écrite et validée par eux, logo autorisé |
| **Prix validés** | Les montants sont « provisoires » dans le code | Grille définitive |
| **Décision sur les droits par offre** | Écart entre la grille et le serveur | Choix A / B / C (voir l'audit §12) |
| **Offre et tarif partenaires** | La page revendeurs ne peut pas parler de marge ou de revenus récurrents sans eux | Grille, conditions, engagements |
| **Domaine de production** | Pour les URL canoniques et le partage | `https://…` |
| **Raison sociale, SIREN, adresse** | Mentions légales et JSON-LD `Organization` | À vérifier sur la page mentions légales |


---

## Maquettes encore présentes sur les pages produit (à remplacer par de vraies captures)

La **page d'accueil ne contient plus aucune interface dessinée.** Les pages produit, plus anciennes, gardent des maquettes légendées « illustratif » que le brief du projet déconseille désormais. Elles ne sont pas toutes remplaçables sans nouvelles captures :

| Page | Maquette actuelle | Capture qui la remplacera | Fichier |
|---|---|---|---|
| `/produits/simulation` | E-mail d'exemple dans le héros | `hero-indices.jpg` (déjà disponible) | ✅ possible tout de suite |
| `/produits/risques-humains` | Barres de compétences + tableau de bord fictif | Vue d'ensemble du risque | `risk-overview.jpg` |
| `/produits/sensibilisation` | Carte « module du studio » | Étape de formation | `course-player.jpg` |
| `/produits/sentinel` | Liste de constats fictive | Constats Sentinel | `sentinel-findings.jpg` (voir réserve) |
| `/partenaire` | Liste de clients fictive (noms inventés) | Portefeuille | `partner-portfolio.jpg` |
| `/fonctionnalites` | Rapport de campagne, blocs du studio | Rapport PDF, éditeur | `report-pdf.jpg` + capture de l'éditeur |

Dites-moi lesquels vous fournissez : je branche chaque emplacement sur le registre `web/src/lib/marketing-assets.ts` et je supprime la maquette correspondante.
