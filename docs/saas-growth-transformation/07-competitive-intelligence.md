# 07 · Intelligence concurrentielle

Date de la recherche : 2026-11-06. Méthode : deux recherches web (secondaires) et lecture directe de deux pages d'accueil (primaires). **Couverture limitée** : Riot est injoignable (erreur DNS sur deux adresses testées, à ne pas réessayer), aucune page de prix lue. Les prix cités viennent de sources secondaires et peuvent être faux ou périmés.

## Faits recueillis

| Acteur | Positionnement observé | Prix | Preuve sociale / confiance | Démo produit sur la page |
|---|---|---|---|---|
| **Arsen** (France) [R primaire : arsen.co] | « Security Awareness for the age of AI » ; phishing, smishing, vishing assistés par IA ; menace monitoring | Non visible sur l'accueil (lien tarifs en pied de page) | « 1000+ organisations », logos clients, avis G2, logos conformité (ISO 27001, SOC, RGPD, HIPAA, PCI DSS, NIST) ; revendique 500 000 collaborateurs formés [R secondaire] | **Oui** : captures de tableau de bord, chronologie des menaces |
| **Phished** (Belgique) [R primaire : phished.io] | « Le seul indicateur qui compte est un taux d'incident zéro » ; formation automatisée, simulations par niveaux, gamification | Pas de chiffre ; lien « See pricing » | 2 millions d'utilisateurs, 7 100 organisations, ISO 27001, SOC 2, « conçu pour RGPD et NIS2 », logos clients | **Non** : icônes et texte seulement |
| **KnowBe4** [R secondaire] | Acteur de référence, très large catalogue | Environ 1 à 3 $ par utilisateur et par mois selon palier et volume, essai gratuit disponible (sources divergentes) | — | — |
| **Hoxhunt** [R secondaire] | Phishing adaptatif, haut de gamme | Sur devis | — | — |
| **Riot** (France) [R secondaire] | Plateforme française | 5,89 € par employé et par mois facturé à l'année (un classement, non vérifié sur le site) | — | — |
| **Autres France** [R secondaire] | Stoïk : outil de simulation gratuit pour assurés cyber ; BlueSecure : 8 canaux, hébergement France ISO 27001 ; Oppens (Société Générale) ; Hucency (ex-Avant de Cliquer) : sur demande | divers | — | — |

Observation sur le marché : les acteurs étudiés vendent **par la démonstration commerciale** (« Request a demo »), n'affichent pas leurs prix, et affichent des certifications et des volumes. La parité de départ des marques établies est donc élevée sur la confiance ; la différence possible se situe ailleurs.

## Attentes du marché (ce que le visiteur a déjà vu ailleurs) [R + H]

1. Un visuel de tableau de bord dès l'accueil (Arsen le fait ; Phished non).
2. Des logos clients et un volume d'utilisateurs.
3. Des marques de conformité (ISO 27001, RGPD, NIS2).
4. Un appel à action orienté démo.
5. Un angle IA (vishing/smishing chez Arsen).

## Où Humely ne peut pas rivaliser aujourd'hui

Volume, logos clients, certifications, canaux vishing/smishing, IA de simulation avancée. Ne pas essayer de le simuler : **jamais de faux logos ni de faux chiffres.**

## Où Humely peut se différencier (avec preuve dans le produit)

| Axe | Preuve [C/D] | Statut de l'avantage |
|---|---|---|
| **Prix public et calculateur** là où les concurrents cachent les prix | `/tarification`, calculateur | Réel, vérifiable : le tarif est affiché. Mais **[H]** sur la valeur perçue |
| **Essai libre de 14 jours, sans démo obligatoire** | `TRIAL_PERIOD_DAYS = 14`, inscription libre | Réel [V code] ; à comparer : Phished/Arsen poussent à la démo |
| **Pédagogie du clic** (révélation sur le vrai message, indices nommés) | `learning`, `replay-html.ts` | Différenciation probable ; **ne pas écrire « unique »** : non démontré sur le marché |
| **Confidentialité par construction** (seuil de groupe appliqué avant d'afficher, aucun palmarès) | `docs/security/human-risk-model.md` [D] | Argument fort pour l'ICP A, à illustrer |
| **Formats d'apprentissage rares** (enquête dans une messagerie simulée, jeu d'association, simulateur de mot de passe) | `training` | À démontrer ; non vérifié chez les concurrents |
| **Cabinets : portefeuille + white label + rapport consolidé** | `portfolio`, `partner` | Segment peu servi **[H]** |
| **Nativement français** (interface, formation, RGPD) | Tout le produit | Réel, mais partagé avec Arsen, Riot, BlueSecure |

## À faire pour compléter

Lire les pages tarifs d'Arsen, Phished, Riot (autre URL), BlueSecure ; relever des avis (G2, Capterra) sur « difficulté de mise en place » et « prix opaque » pour confirmer ou infirmer l'hypothèse de différenciation.

## Sources

- [Hackceleration : meilleure plateforme de sensibilisation 2026](https://hackceleration.com/fr/labs/meilleur/sensibilisation-cybersecurite)
- [La Fabrique du Net : Arsen](https://www.lafabriquedunet.fr/logiciel/arsen)
- [Solutions Numériques : Stoïk, simulation de phishing gratuite](https://www.solutions-numeriques.com/decideur-entreprise/cyberassurance-pour-pme-stoik-leur-propose-aussi-un-outil-de-simulation-de-phishing-gratuit/)
- [G2 : comparaison KnowBe4 / Phished / Hoxhunt](https://www.g2.com/compare/knowbe4-security-awareness-training-vs-phished-vs-hoxhunt)
- [TrustRadius : Hoxhunt vs KnowBe4](https://trustradius.com/compare-products/hoxhunt-vs-knowbe4-phisher-phisherplus)
- Pages d'accueil lues le 2026-11-06 : https://www.arsen.co/ et https://www.phished.io/
