# 16 · Plan d'implémentation

Principe : étapes courtes, vérifiées dans le navigateur, sans toucher à la facturation, aux droits ni à l'application. Statut : ✅ fait · 🔜 prochain · ⏸ bloqué par une décision · 💤 plus tard.

| # | Étape | Objectif / bénéfice attendu [H] | Fichiers probables | Dépendances | Risque | Validation | Statut |
|---|---|---|---|---|---|---|---|
| D1.1 | Héros de l'accueil avec visuel annoté, nouveau titre | Faire comprendre le produit en 5 s | `(marketing)/page.tsx`, `components/marketing/ClickMoment.tsx` | — | Faible | Captures 4 tailles, détecteur de débordement | ✅ |
| D1.2 | CTA unifié « Essayer 14 jours » (11 pages) | Une seule action, durée visible | 11 `page.tsx` marketing | 14 jours = `TRIAL_PERIOD_DAYS` [V] | Faible | grep, captures | ✅ |
| D1.3 | Retrait de la section « Personnalisation » vide, section « Le moment du clic » | Moins de bruit, ancre du CTA secondaire | `(marketing)/page.tsx` | — | Faible | Captures | ✅ |
| D1.4 | Correctif mobile du héros Simulation (défaut préexistant) | Titre lisible sur téléphone | `produits/simulation/page.tsx` | — | Faible | Détecteur renforcé | ✅ |
| D2.1 | Captures réelles du produit (org jetable) : `/s/[token]`, éditeur, risque, Mon espace, portefeuille | Remplacer les maquettes par la preuve | nouveau dossier `public/marketing/`, composant de cadre d'écran | Org jetable `@example.com`, SMTP factice, nettoyage `finally` ; limite 5 inscriptions/minute | **Moyen** (données de dev, consignes de sécurité) | Relecture des captures, aucune donnée personnelle | ✅ 2 captures (post-simulation, bibliothèque) ; éditeur, risque, Mon espace, portefeuille : non faits (écrans vides sans données) |
| D2.2 | Frise animée de la boucle (remplace 2 sections) | Raconter le mécanisme | `page.tsx`, nouveau composant | `prefers-reduced-motion` | Faible | Captures + test sans animation | ✅ en frise verticale statique (pas d’animation) |
| D2.3 | Section « Vos équipes acceptent » (fusion expérience salarié + sécurité) | Lever l'objection n°1 | `page.tsx` | Chaque phrase reliée à une source | Faible | Relecture factuelle | ✅ |
| D2.4 | Bloc prix en bref + FAQ courte sur l'accueil | Réduire l'hésitation | `page.tsx`, `lib/faq.ts` | Prix provisoires validés par le propriétaire ; durée de première simulation chronométrée | Moyen (promesses) | Relecture propriétaire | ✅ prix lus depuis `lib/pricing.ts`, FAQ de 4 questions sourcées |
| D3.1 | `MarketingHeader` partagé | Supprimer la duplication de 14 en-têtes | 14 pages + nouveau composant | — | Moyen (touche toutes les pages) | Captures de toutes les routes | 💤 |
| D3.2 | `/tarification` : cadrage de valeur, rappel de l'essai, FAQ courte | Décision éclairée | `tarification/page.tsx`, `PricingTools` | **Ne pas modifier les lignes de droits** (03) | Faible | Captures | ✅ rappel de l’essai + FAQ des prix existante ; lignes de droits intactes |
| D3.3 | `/partenaire` : capacités réelles (marque du cabinet, rapport consolidé, actions groupées) en « sur demande » | Parler au segment cabinets | `partenaire/page.tsx` | Statut dev des fonctions : présenter comme « sur demande » | Moyen | Relecture propriétaire | ✅ 3 capacités ajoutées, « activées cabinet par cabinet » |
| D3.4 | Formats d'apprentissage (Humely Mail, jeu, simulateur) sur `/fonctionnalites` | Révéler les gemmes | `fonctionnalites/page.tsx` | Vérifier qu'ils sont publiés et accessibles à un nouveau compte | Moyen | Test sur org jetable | ⏸ |
| D4.1 | SEO : image Open Graph, JSON-LD `Organization`/`WebSite`/`SoftwareApplication`, titres/descriptions | Découvrabilité | `layout.tsx`/pages, `public/` | Domaine de production pour `metadataBase` | Faible | Vérification des balises | 🟡 image Open Graph + JSON-LD accueil faits ; `metadataBase`, titres et descriptions restent |
| D5 | Passe de critique design/copy, passe QA complète, Lighthouse et axe | Qualité | — | Installer axe/Lighthouse hors dépôt | Faible | Rapports | 💤 |
| X | **Décision d'offre** : aligner droits et grille (03) | Cohérence commerciale | `api/src/modules`, `billing`, `lib/pricing.ts` | **Propriétaire** | Élevé (facturation) | Tests API | ⏸ |
| X | Hébergeur de production et DPA (`Todo` dans `rgpd`) | Confiance | `rgpd/page.tsx` | **Propriétaire** | — | — | ⏸ |

## Règles d'exécution

- Une étape = un lot de fichiers relisible ; après chaque lot : eslint, `tsc`, captures, détecteur de débordement.
- Aucun `next build` pendant que le serveur de dev tourne (règle `web.md` : sinon nettoyer `web/.next/` sauf `dev/` avec chemins absolus).
- Aucun commit sans demande.
