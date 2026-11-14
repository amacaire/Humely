# 17 · Suivi de l'implémentation

## Lot D1 (2026-11-06) : héros, CTA, mobile

### Fichiers créés
- `web/src/components/marketing/ClickMoment.tsx` : composition statique (message de simulation, trois indices numérotés, explication après le clic), étiquetée « Exemple illustratif, données fictives ». Aucune donnée réelle, aucun appel réseau.

### Fichiers modifiés (périmètre vitrine uniquement)
| Fichier | Changement |
|---|---|
| `web/src/app/(marketing)/page.tsx` | Héros en deux colonnes avec `ClickMoment` ; nouveau H1 « Un clic devient un cours. Un cours devient un réflexe. » ; sous-titre, CTA « Essayer 14 jours » + « Voir comment ça marche » (ancre `#clic`) ; nouvelle section « Le moment du clic » (3 étapes) ; suppression du bandeau « Personnalisation » (sans contenu) et de l'import `Fingerprint` ; `grid-cols-1` et `min-w-0` pour le mobile |
| `web/src/app/(marketing)/produits/simulation/page.tsx` | Correctif mobile du héros (`grid-cols-1`, `min-w-0`) ; libellés CTA |
| 8 autres pages `(marketing)` (`contact`, `faq`, `fonctionnalites`, `partenaire`, `produits/risques-humains`, `sensibilisation`, `sentinel`, `tarification`) | Libellés : « Démarrer » et « Lancer mon pilote » remplacés par « Essayer 14 jours » |

Non touchés : `lib/pricing.ts` (le texte « Démarrer avec Essentiel/Pro/Académie » reste, voir ci-dessous), tout `api/`, tout `(app)/`, `(auth)/`.

### Décisions du lot
- Le libellé « Essayer 14 jours » repose sur `TRIAL_PERIOD_DAYS = 14` [V]. Aucune mention « sans carte bancaire » ajoutée (FAQ existante l'affirme ; non revérifié dans `/signup`).
- Titre de page (`<title>`) et description de l'accueil **inchangés** : ils portent le mot-clé « risque humain » ; seul le H1 a changé.
- Les boutons de `lib/pricing.ts` (« Démarrer avec … ») restent : cohérents avec leur contexte (choix d'une offre) ; à réexaminer avec la décision d'offre.

### Défaut découvert en route
Sur mobile, le héros de `/produits/simulation` débordait à droite (titre coupé) **avant** mes changements. Mon premier contrôle de débordement (`scrollWidth > innerWidth`) ne le voyait pas à cause de `overflow-hidden` sur la section. Le contrôle compte désormais les éléments visibles dont le bord droit dépasse la fenêtre. Le même détecteur a validé l'accueil à 390, 360 et 820 px. Le tableau d'entonnoir de la page Simulation reste volontairement défilable (`overflow-x-auto`).

### Vérifications exécutées
| Contrôle | Résultat |
|---|---|
| `eslint` sur `(marketing)` et `components/marketing` | 0 erreur, 0 avertissement (après retrait de `Fingerprint`) |
| `tsc --noEmit` (web) | 0 erreur |
| Vitest web (avant et après D1) | 51 fichiers, 514 tests réussis |
| Navigateur, 15 routes × 4 tailles (capture finale) | 200 partout, 1 `h1` partout ; pas de débordement hors tableau défilable ; seule erreur console : hydratation de `/login` et `/signup` (pages `(auth)` non touchées, intermittent) |
| Ancre `#clic` | Présente dans le HTML rendu ; clic réel non testé |
| Lecture visuelle | Accueil bureau et mobile : relus ; tablette accueil : capturée, pas relue |

### Points ouverts
- ~~Section « Le moment du clic » redondante avec « La boucle »~~ : résolu en D2 (section transformée en démonstration avec capture réelle ; la boucle devient une frise).
- ~~L'écran réel n'est pas montré~~ : résolu en partie en D2 (captures sous le héros ; le héros garde une composition étiquetée).


---

## Lots D2 à D4 (2026-11-06, suite) : preuve produit, accueil restructuré, tarifs, cabinets, SEO

### Captures réelles du produit [V]
Méthode : inscription par le **vrai formulaire** `/signup` avec une organisation jetable (`@example.com`, nom renommé « Exemple SAS »), SMTP factice local (API démarrée avec `SMTP_HOST=127.0.0.1 SMTP_PORT=2525`), **aucune campagne lancée, aucun envoi**. Captures via Playwright à l'échelle 1,5 en JPEG, dans `web/public/marketing/` :
- `post-simulation.jpg` : aperçu en lecture seule du parcours affiché après un clic (bandeau « Aperçu administrateur : rien n'est enregistré » visible, donc honnête).
- `campaign-library.jpg` : une rangée de trois modèles de la bibliothèque. Choisis parmi les modèles **génériques de Humely** (marques fictives) : les modèles imitant des marques tierces (Dropbox, Zoom, DocuSign, Bitwarden) ne sont pas montrés.
Écartée : `course-library.jpg` (deux couvertures génériques, peu convaincante). Non capturés : tableau de bord, risque, portefeuille (vides sans données ; pas de fausses données).

Nettoyage : l'organisation, son compte et ses 5 lignes (journal d'audit, adhésion, visite guidée) ont été supprimés par une **transaction SQL gardée** (id, nom et e-mail vérifiés), car la suppression produit exige un administrateur de plateforme. Vérifié : 0 organisation et 0 compte `capture-*` restants. Fichiers de session temporaires supprimés. Les événements `marketing_events` générés par mes navigations de test restent dans la base de dev (non identifiables individuellement).

### Fichiers créés
`web/src/components/marketing/ProductShot.tsx` (cadre + légende obligatoire), `web/src/lib/marketing-og.ts` (image Open Graph partagée), `web/public/marketing/post-simulation.jpg`, `web/public/marketing/campaign-library.jpg`.

### Fichiers modifiés
| Fichier | Changement |
|---|---|
| `(marketing)/page.tsx` | **Réécrit** en 12 sections : héros, problème, moment du clic (capture réelle), boucle + automatisation fusionnées en frise verticale, simulations crédibles (capture réelle pleine largeur), risques humains, « vos équipes acceptent » (expérience salarié + garanties), « et aussi » (Sentinel, League), pour qui, prix en bref (lus depuis `lib/pricing.ts`), FAQ de 4 questions sourcées, CTA final. JSON-LD `Organization`, `WebSite`, `SoftwareApplication` sans adresse, note ni offre |
| `(marketing)/produits/simulation/page.tsx` | Capture de la bibliothèque, « 20 modèles prêts à l'emploi » |
| `(marketing)/fonctionnalites/page.tsx` | « 20 modèles prêts à l'emploi » |
| `(marketing)/tarification/page.tsx` | Bandeau « Essai de 14 jours · aucune carte bancaire demandée à l'inscription · montants hors taxes » ; section « Questions sur les prix » (entrées déjà publiées dans `lib/faq.ts`). **Lignes de droits et montants intacts** |
| `(marketing)/partenaire/page.tsx` | Trois capacités ajoutées (nom et logo du cabinet, rapport consolidé CSV/PDF avec cases vides plutôt que faux zéros, actions groupées avec aperçu), formulées d'après `TECHNICAL_DECISIONS.md`, avec la mention « activées cabinet par cabinet, avec l'équipe Humely » |
| 9 pages `(marketing)` avec `openGraph` | `images: OG_IMAGES` : image 1200×630 de la marque (`public/brand/opengraph-preview.png`, qui existait sans être référencée) |
| `components/marketing/MarketingMotion.tsx` | Seuil d'apparition 0,08 → 0,01 (longues sections mobiles restaient invisibles trop longtemps) |

### Constats vérifiés en route [V navigateur]
- La bibliothèque contient **20 modèles** pour une organisation neuve ; le site disait « dix scénarios » : corrigé (10 génériques + 10 importés).
- `/signup` ne comporte **aucun champ de paiement** : « Aucune carte bancaire à l'inscription » est exact. Elle ne rappelle en revanche pas les 14 jours (page `(auth)`, non modifiée : recommandation).
- Après inscription : redirection vers `/dashboard` (vide, avec « Lancer une campagne » / « Créer un cours »), fenêtre « Bienvenue sur Humely » (visite de 17 étapes, ~4 min) et pastille « Reprendre la visite guidée ».
- Un fichier `opengraph-image` placé dans `(marketing)/` n'est **pas** hérité par les pages qui définissent leur propre `openGraph` (remplacement, pas fusion) : d'où la référence explicite partagée.
- Dans l'aperçu administrateur, le scénario CRM affiche « Voir les indices dans le message » et « Prenons 60 secondes » : cohérent avec les textes du site.

### Décisions
- La composition `ClickMoment` reste dans le héros (annotée, étiquetée illustrative) ; les captures réelles viennent juste dessous. Un écran réel dans le héros lui-même est possible plus tard.
- Aucune phrase sur l'hébergeur n'a été publiée : décision du propriétaire (voir MASTER-PROGRESS).
- Textes de la FAQ d'accueil tous sourcés (voir commentaire dans `page.tsx`).
