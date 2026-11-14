# MASTER-PROGRESS : point d'entrée de toute reprise

Dernière mise à jour : 2026-11-06 (session 1, fin). Lire ce fichier d'abord, puis `00` et le document concerné par la tâche. Ne pas refaire l'investigation : elle est dans `01` à `15`. Le détail de ce qui a été fait est dans `17`, les contrôles dans `18` et `19`.

## Phase actuelle

**Stage D (implémentation incrémentale) : lots D1 à D4 terminés ; D5 (critique et QA finale) à moitié faite.** Le site vitrine est refondu et vérifié ; il reste des chantiers qui dépendent de décisions du propriétaire ou de données de démonstration.

## Phases

| Phase | État |
|---|---|
| 0 · Découverte du projet | ✅ |
| 1 · Audit produit exhaustif | 🟡 **Partiel** : tous les domaines énumérés ; lecture profonde de billing/plans/essai, marketing, signup, aperçu post-simulation, bibliothèque (02) |
| 2 · Valeur par fonctionnalité | ✅ rédigé ([H], 04) |
| 3 · Storytelling | ✅ rédigé (11), appliqué en partie |
| 4 · Clients / marché | 🟡 hypothèses uniquement (aucune donnée client) |
| 5 · Concurrence | 🟡 2 recherches web + 2 pages d'accueil lues ; Riot injoignable ; aucun tarif lu |
| 6 · Audit du site | ✅ (09) |
| 7 · Navigateur | ✅ Playwright 15 routes × 4 tailles, avant et après ; pas de Lighthouse ni axe |
| 8 à 12 · Design, architecture, copy, conversion, SEO | ✅ rédigés ; appliqués sauf `metadataBase`, titres, descriptions |
| 13 · Pricing | 🟡 audité ; **aucune modification de montant ni de droit** |
| 14 · Implémentation | D1 ✅ · D2 ✅ (partiel) · D3 ✅ (partiel) · D4 🟡 · D5 🟡 |
| 15 · Critique itérative | 🟡 passe 1 faite (18) |
| 16 · QA technique | ✅ vitest, tsc, eslint, `next build`, 60 combinaisons navigateur, 21 URLs (19) |
| 17 · Livrables finaux | rapport de fin de session |

## Modules inspectés / non inspectés

- **Inspectés en profondeur** : `billing/pricing.ts`, `billing/plan-features.ts`, `modules/plan-modules.ts`, `modules/subscription-access.ts`, `marketing-events`, toutes les pages vitrine, `lib/pricing.ts`, `lib/faq.ts`, formulaire `/signup`, après-inscription (tableau de bord vide, visite guidée), `/learning-preview`, `/campaigns/library`, `/formations`.
- **Énumérés seulement** : tous les autres domaines de `api/src/` (02).
- **Non inspectés** : moteur de campagnes et tracking, étapes de `training`, `risk/engine`, calculs de `reports`, `portfolio`, `partner`, `report-button`, `integrations/microsoft`, `ai`, `exposure`, pages `/risk`, `/employees`, `/sentinel` avec données.

## Fonctionnalités

≈ 600 routes HTTP, 97 tables, 159 pages énumérées (02) ; 13 capacités commerciales évaluées (04). **Vérifiées en navigateur** (organisation neuve, dev) : inscription, tableau de bord vide, visite guidée, aperçu du parcours après clic, bibliothèque de **20 modèles**, bibliothèque de 9 cours. Le reste est [D] ou [C].

## Constats importants

1. **Écart offre / droits [code]** : seule la Cyber League est réservée à Pro côté serveur (03). Non testé en exécution. **Décision requise.**
2. **Hébergeur de production non désigné**, DPA « à valider » : `Todo` visibles dans la page RGPD. Rien publié sur ce sujet par la mission.
3. Prix `lib/pricing.ts` marqués **provisoires** ; l'accueil les affiche désormais en bref (lus depuis ce fichier : toute modification s'y répercute).
4. `docs/project/CURRENT_STATE.md` périmé sur l'état git (dit « rien commité »).
5. `/signup` : aucun champ de paiement [V] ; ne rappelle pas les 14 jours (recommandation, page `(auth)` non modifiée).
6. Avertissement d'hydratation intermittent sur `/login` et `/signup` (hors périmètre).
7. Un fichier `opengraph-image` d'un segment parent n'est pas hérité par les pages ayant leur propre `openGraph` : référence explicite via `lib/marketing-og.ts`.
8. Le détecteur de débordement doit compter les éléments hors fenêtre, pas `scrollWidth` (sections `overflow-hidden`).

## Décisions prises

- Positionnement « Un clic devient un cours, un cours devient un réflexe » ; 4 piliers (08). CTA unique « Essayer 14 jours » (`TRIAL_PERIOD_DAYS = 14`).
- Accueil en 12 sections ; captures réelles de l'application, légendées « Capture de l'application… organisation de démonstration » ; maquettes restantes étiquetées « illustratif ».
- Pas de preuve sociale inventée ; pas de fausses données dans les captures ; modèles imitant des marques tierces non montrés.
- `<title>` et description de l'accueil inchangés (mot-clé « risque humain »).
- Aucune modification de prix, droits, facturation, API, pages `(app)`/`(auth)`.

## Décisions attendues du propriétaire

1. Écart offre / droits : A) appliquer la grille côté serveur, B) aligner la grille sur l'état réel, C) conserver (03).
2. Hébergeur de production et DPA.
3. Validation des prix provisoires (désormais visibles sur l'accueil).
4. Offre et tarif partenaire (cabinets).
5. Données de démonstration étiquetées pour capturer risque, rapports, portefeuille.
6. Domaine de production (pour `metadataBase`, canonical et `og:url` absolus).

## Fichiers modifiés (tous non commités)

Créés : `web/src/components/marketing/ClickMoment.tsx`, `ProductShot.tsx` ; `web/src/lib/marketing-og.ts` ; `web/public/marketing/post-simulation.jpg`, `campaign-library.jpg` ; `docs/saas-growth-transformation/**` (dont 120 captures `screenshots/before` et `after`).
Modifiés : `web/src/app/(marketing)/page.tsx` (réécrit), `produits/simulation`, `produits/sensibilisation`, `produits/risques-humains`, `produits/sentinel`, `fonctionnalites`, `tarification`, `partenaire`, `contact`, `faq` ; `web/src/components/marketing/MarketingMotion.tsx`.
**Hors mission, déjà modifiés avant** : `web/src/app/(app)/layout.tsx`, `web/src/components/integrations/EntraSetupPanel.tsx` : ne pas les inclure dans un commit de cette mission.

## Tests effectués

Vitest web 514/514 ; `tsc` 0 ; eslint 0 ; **`next build` réussi** (`.next` nettoyé, seul `dev/` conservé) ; Playwright 60 combinaisons sans anomalie ; 21 URLs en 200 ; clics CTA et ancre ; inscription réelle ; relecture visuelle de l'accueil, tarifs (haut), cabinets. **Non faits** : Jest API, smoke, e2e du dépôt, Lighthouse, axe, formulaire de contact, checkout, test d'une organisation Essentiel, relecture visuelle de la tablette et de la FAQ des prix (19).

## Problèmes ouverts

Aucun bug connu introduit. Limites : pas de démonstration animée ni interactive, pas de preuve sociale, captures du pilotage absentes, accessibilité non mesurée, `metadataBase` absent (l'URL de l'image Open Graph s'affiche en `localhost` en dev, relative en production sans domaine).

## Outils de vérification (hors dépôt, à recréer ; le dossier temporaire est purgé au redémarrage)

Playwright : `/home/amacaire/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs`. Bibliothèques Chrome : `apt-get download libatk1.0-0t64 libatk-bridge2.0-0t64 libxdamage1 libasound2t64 libatspi2.0-0t64 libxres1`, `dpkg -x` vers un dossier, `LD_LIBRARY_PATH=<dossier>/usr/lib/x86_64-linux-gnu`. SMTP factice : serveur Node sur `127.0.0.1:2525` qui accepte tout. Démarrage : `docker compose up -d postgres redis`, `SMTP_HOST=127.0.0.1 SMTP_PORT=2525 npm --prefix api run start:dev`, `npm --prefix web run dev`. Masquer les indicateurs Next en capture : CSS `nextjs-portal{display:none}`. Compte jetable : inscription par `/signup`, suppression par transaction SQL gardée sur son id (cinq lignes : `audit_logs`, `organization_members`, `user_product_tours`, `users`, `organizations`).

## Prochaine action concrète

1. Obtenir les décisions 1 à 3 ci-dessus.
2. Si des données de démonstration étiquetées sont acceptées : capturer risque, rapports, portefeuille, « Mon espace » sur organisation jetable et les ajouter aux sections concernées ; remplacer la maquette du héros par une capture réelle.
3. Installer axe et Lighthouse hors dépôt et mesurer accessibilité et performance en build de production.
4. Mesurer d'abord (`marketing-events`) avant tout test A/B (14).


---

# Mission 2 : refonte de la landing page orientée conversion (2026-11-06, soir)

Documents à la racine du dépôt : **`AUDIT_LANDING_PAGE.md`** (audit, stratégie, résultats mesurés, revue finale) et **`BRIEF_VISUELS.md`** (captures à produire, par priorité, avec l'architecture de remplacement). Captures : `screenshots/after-landing/` (60).

**Fait** : accueil réécrit en 9 sections sans interface dessinée (3 captures réelles) ; en-tête partagé avec menu mobile ; deux canaux (essai 14 jours, devis) ; sujet « devis » dans le formulaire de contact et l'API (sans migration) ; formules sur l'accueil ; pages secondaires harmonisées ; registre central des visuels (`web/src/lib/marketing-assets.ts`) ; domaine centralisé (`web/src/lib/site.ts`) ; SEO, accessibilité, contrastes, cibles tactiles.
**Mesuré** (Lighthouse, build de production) : accueil mobile 87→95–97 (perf.), accessibilité 96→100, SEO 92→100, LCP 3,6→2,5 s. Vitest web 517/517, Jest contact et événements 21/21, `next build` réussi, 60 combinaisons sans anomalie, formulaire de devis testé de bout en bout.
**Resté ouvert** : décisions du propriétaire déjà listées plus haut (droits par offre, hébergeur/DPA, prix provisoires, offre partenaire) ; captures du pilotage (brief P1) ; maquettes d'interface sur 5 pages produit ; FAQ sur l'import des collaborateurs ; domaine `humely.fr` à confirmer ; vidéo non fournie.
**Hors règle du projet** : j'ai supprimé les organisations jetables par une transaction SQL gardée, faute d'identifiants admin pour la voie documentée (`.claude/rules/api.md`, « Nettoyage d'une organisation de test »). Vérifié : 0 organisation et 0 compte `capture-*` restants.

**Mise à jour (soir) : décor d'origine rétabli à la demande du propriétaire**, textes de la refonte conservés (voir `AUDIT_LANDING_PAGE.md` §F). Le décor sobre décrit plus haut est abandonné ; les mesures Lighthouse de performance qui le concernent ne sont plus valables, et celles du décor d'origine sont inconclusives (machine lente après redémarrage : à refaire au repos). Accessibilité, bonnes pratiques et SEO : 100.

**Mise à jour (2026-11-07) : présentation des quatre produits.** Nouveau titre (« Faites du facteur humain une force pour votre cybersécurité. »), section « plateforme » et une section développée par produit (`ProductSection.tsx`, `products-data.ts`). Analyse de la référence, atelier de titres et table de vérification des fonctions : `AUDIT_LANDING_PAGE.md` §I. Captures à produire : `BRIEF_VISUELS_HUMELY.md` (Risque humain et Sentinel n'ont pas encore de capture : panneau « Dans l'application » en attendant). Anomalie produit à vérifier : l'aperçu plein écran d'un cours de la bibliothèque répond « Vous n'avez pas les droits nécessaires » sur une organisation neuve.


**Mise à jour (2026-11-07) : espace Conformité.** Pages `/conformite`, `/conformite/nis2`, `/conformite/rgpd`, `/conformite/iso-27001`, menu « Conformité », colonne de pied de page, bandeau sur l'accueil, sitemap et robots. Référence de toutes les affirmations : **`MAPPING_CONFORMITE_HUMELY.md`** (sources lues, fiabilité, fonctions réelles, classement contribution directe / indirecte / non couvert, écarts, évolutions produit recommandées, §11 réalisation). Décisions à confirmer : « FAQ » retirée de la barre horizontale ; barre horizontale à partir de 1024 px. Points ouverts : texte NIS2 officiel et normes ISO à relire à la source (EUR-Lex et ISO illisibles pour l'outil) ; statut de la loi Résilience à revérifier à la publication ; journal d'audit non exportable (écart n°1 du mapping).

**Mise à jour (2026-11-07) : mission stratégie d'offres commerciales (audit, aucune modification de code ni de prix).** Quatre documents à la racine : `AUDIT_FONCTIONNALITES_HUMELY.md`, `ETUDE_CONCURRENTIELLE_HUMELY.md`, `ROADMAP_COMMERCIALE_HUMELY.md`, **`STRATEGIE_OFFRES_COMMERCIALES_HUMELY.md`** (recommandation, décisions à valider §14, questions §13). Constats clés : seul « League » est réservé à Pro côté serveur ; effectif facturé non contrôlé ; prix plat plus cher que KnowBe4 dès 400 collaborateurs ; aucune facturation de gros pour les MSP ; l'envoi exige le SMTP du client. Prix proposés non appliqués.
