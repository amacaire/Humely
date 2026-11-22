# IMPLEMENTATION_COMMERCIALE_HUMELY : ce qui a été construit, vérifié, et ce qui reste

Mis à jour le 2026-11-08, **complété le 2026-11-18 : Entreprise est vendue en ligne** (5 € par collaborateur, plancher 149 €, jusqu'à 2 000 ; `STRATEGIE_ENTREPRISE_HUMELY.md`). Rien n'est commité. Les montants d'Essentiel et de Pro **n'ont pas changé** (grille `v1`, provisoire). **Les décisions du fondateur** sont dans `DECISIONS_COMMERCIALES_HUMELY.md` ; ce document dit ce qui est construit. Documents liés : `ARCHITECTURE_ABONNEMENTS_HUMELY.md`, `FACTURATION_HUMELY.md`, `PROGRAMME_PARTENAIRES_HUMELY.md`, `TESTS_COMMERCIAUX_HUMELY.md`, `ELEMENTS_A_VALIDER_PAR_LE_FONDATEUR.md`.

## 1. Phase 0 : les constats de l'audit, vérifiés dans le code
| Constat de l'audit | Verdict | Conséquence |
|---|---|---|
| Les droits par offre ne sont pas appliqués (seule la Ligue l'était) | **Vrai** | Système de droits centralisé (§2) |
| Aucun contrôle du nombre de collaborateurs payé | **Vrai** | Plafond appliqué par la base de données (§3) |
| Pas de facturation de gros pour les revendeurs | **Vrai** | Module de gros, fermé par défaut (§6) |
| L'envoi de simulations exige le SMTP du client (friction d'essai) | **Vrai** | Étape d'activation guidée ; pas de SMTP géré (décision) |
| L'IA n'a aucun quota | **Vrai** | Quotas atomiques + garde-fou + panneau d'usage (§7) |
| Les webhooks Stripe sont fragiles | **Faux en grande partie** (déjà idempotents) | Mais **défaut réel trouvé** : événement de la même seconde ignoré. Corrigé |
| (non listé) double abonnement possible | **Vrai** | Corrigé |
| (non listé) course à la création du client Stripe | **Vrai** | Corrigé |
| Textes publics en retard sur le produit | **Vrai** | Calculateur et FAQ corrigés |
| « Rapports de progression sur la durée » est réservé à Pro (site public) | **Aucune fonction ne le porte dans le code** | Non appliqué ; **à trancher** (`ELEMENTS…` §1) |

## 2. Droits
- **Source unique** : `api/src/commercial/` (fichiers purs), copiés à l'identique vers `web/src/lib/commercial/` par `npm --prefix api run commercial:sync` ; un test échoue si les deux divergent.
- **Matrice décidée et appliquée** (*Essentiel prouve, Pro pilote, Entreprise gouverne ; Académie retirée*) : `ARCHITECTURE_ABONNEMENTS_HUMELY.md` §2. Risque humain est découpé : le **score global et sa tendance** pour tous (liste blanche côté serveur), le **détail** (`risk.detail`) pour Pro.
- **Application côté serveur** : modules, fonctions (`@RequireFeature`), tâches planifiées (archives, synchronisation d'annuaire, campagnes planifiées), outils de l'assistant. Un appel direct à l'API reçoit **403** avec l'offre qui inclut la fonction.
- **Exceptions** (bêta, fonction temporaire, plafond relevé, quota IA) : `entitlement_grants`, motif obligatoire, auteur, date de fin, révocables, jamais éditées ; elles **ouvrent ou relèvent**, ne ferment jamais.
- **Fonctions prévues, dans aucune offre** : Humely Vault et SSO (`PLANNED_FEATURES`).
- **Interface** : écrans de blocage explicatifs, pastilles « Pro » dans le menu (y compris pour les pages d'un module que l'offre n'inclut qu'en partie), bloc « Ce que Pro ajoute » sous le score d'Essentiel, bandeau de consultation seule.

## 3. Collaborateurs facturables et plafond (Phase 2)
- **Facturable** : actif, non archivé, non effacé (adresse non anonymisée). Les membres de l'équipe d'administration ne comptent pas.
- **Plafond appliqué par la base** (déclencheurs PostgreSQL, SQLSTATE `HM402` → 409 `SEAT_LIMIT_EXCEEDED`), donc valable pour **tous** les chemins d'ajout et sûr en concurrence (testé : 6 ajouts simultanés pour 1 place → exactement 1).
- Colonne `organizations.seat_limit` **matérialisée** à partir du calcul de droits (jamais une source).
- Import CSV : pré-contrôle avec le manque exact, rien n'est écrit en cas de refus.
- Interface : panneau des effectifs (facturables / inclus / disponibles), bannière à 90 % et à la limite, « Et si j'ajoutais N collaborateurs ? ».

## 4. Prix configurables (Phase 3)
Voir `FACTURATION_HUMELY.md` §1. Livrés : moteur de prix gradué en centimes, plancher mensuel, annuel = 10 mois facturés, au-delà du plafond = devis Entreprise, monotonie vérifiée de 1 à 10 000, **une seule définition** utilisée par l'API, la page tarifs, le calculateur et Stripe. Chaque client **garde la grille signée** (`subscription_catalog_version`). Grille `v1` active = prix d'avant ; `v2-proposed` en brouillon, **non activée**.

## 5. Stripe, essai
Voir `FACTURATION_HUMELY.md`. Construit depuis les décisions : grâce de 7 jours avec **e-mail d'échec de paiement** de la plateforme ; **hausse immédiate au prorata, baisse au renouvellement sans avoir** (échéancier Stripe, annulable) ; carte et SEPA déclarés ; portail Stripe sans changement d'offre (script prêt) ; essai de 14 jours avec **50 destinataires par campagne**, **séquence de 5 e-mails**, puis **consultation seule 30 jours** ; carte de mise en route sur le tableau de bord. **Testé contre un faux Stripe uniquement.**

## 6. Revendeurs
Voir `PROGRAMME_PARTENAIRES_HUMELY.md`. Facturation de gros ouverte, paliers sur les collaborateurs gérés, **plancher par client**, **garde-fou de marge** (prix net minimal par collaborateur et par palier, interne, masqué aux partenaires). Les remises sont saisies en **brouillon** dans la console ; elles ne sont effectives qu'à la publication de l'offre.

## 7. IA
Quotas mensuels **50 (Essentiel) / 300 (Pro)**, atomiques, blocage avec proposition d'offre, jamais de facturation automatique, panneau d'usage. Les outils de l'assistant ne renvoient que des agrégats, et un filtre retire toute donnée personnelle avant l'envoi au modèle (vérifié : le modèle ne reçoit aucune donnée par personne).

## 8. Sentinel
Inclus dans Pro et Entreprise, **vendu après validation** de ses 7 critères (`docs/integrations/sentinel-validation.md`). Le site dit « Disponible à la commercialisation » ; la page produit ne propose plus ni essai ni achat. **Jamais exercé sur un vrai locataire** : validation à faire avec ton autorisation écrite.

## 9. Pages publiques
Académie retirée ; comparatif **lié aux droits réels** (un test échoue s'il dit autre chose que le serveur) ; Sentinel et Vault « Disponible à la commercialisation », SSO « Bientôt » ; aucun DPA listé ; FAQ alignée (changements, essai, échec de paiement). **Registre des affirmations** : `docs/commercial/REGISTRE_AFFIRMATIONS_HUMELY.md`, appliqué par `web/src/lib/claims.test.ts`.

## 10. Administration commerciale (Phase 11)
`/admin/commerce` (surface d'administration de la plateforme uniquement) : liste des organisations (phase, offre, effectifs, exceptions), détail, exceptions, prolongation d'essai, contrat Entreprise / retour en facturation directe, recalcul de la limite. Réservé aux administrateurs de la plateforme ; **jamais accessible à un administrateur ordinaire de client** (testé) ; chaque action est dans le journal d'audit de la plateforme.

## 11. Ce qui n'est pas fait
| Sujet | État |
|---|---|
| Stripe **réel** (mode test) : paiement, SEPA, échéancier, portail, Stripe Tax | Non fait : tout est testé contre un faux serveur |
| Rapports de progression sur la durée (Pro) | **À construire** : annoncé en Pro, sans fonction dédiée |
| SSO | **À construire** avant la première vente |
| Envoi des simulations depuis un sous-domaine Humely (essai) | Non codé : demande le sous-domaine et le DNS |
| Humely Vault | Produit en développement ; dans aucune offre |
| Montants de la grille graduée, quotas IA, garde-fou de marge, seuils de remise | **Provisoires** : fiche de coût attendue |
| Rétrogradation : transfert réel des métadonnées de phase par Stripe | À vérifier en mode test |
| Facture de gros émise aux revendeurs, historique d'effectif jour par jour | Non codés (facture mensuelle manuelle) |
| Hébergeur UE, DPA, sous-traitants, test d'intrusion, critères Sentinel | Actions du fondateur (voir `DECISIONS_COMMERCIALES_HUMELY.md` §9) |
| Moteur de promotions interne, SMTP géré par Humely, jeu de données de démonstration | Non |
| Contrôle visuel des parcours revendeur et des écrans des phases 2 à 5 dans le navigateur | Voir `TESTS_COMMERCIAUX_HUMELY.md` §6 |

## 12. Fichiers principaux
API : `src/commercial/*` (catalogue, moteur de prix, droits, effectifs, quotas, services, administration), `src/billing/*` (réécrit : paiement, synchronisation d'abonnement), `src/portfolio/wholesale.ts` + `partner-billing.*`, `src/onboarding/activation.ts`, migrations `0098_commercial_foundations.sql` et `0099_commercial_notification_types.sql`. Web : `lib/commercial/*` (généré), `components/commercial/*`, page d'abonnement réécrite, écrans d'administration commerciale. Migrations `0098`, `0099`, `0100` : **additives** (aucune suppression de données) ; une sauvegarde de la base est recommandée avant de les appliquer ailleurs qu'en développement.

## 13. Entreprise à prix affiché (2026-11-18)
Catalogue : `entreprise` rejoint `SELF_SERVE_PLAN_IDS`, plafond de vente propre à l'offre, `WHOLESALE_PLAN_IDS` (Essentiel, Pro) pour les revendeurs, `audit.export`, quota IA 1 000 (le contrat garde l'illimité : `CONTRACT_QUOTAS`). Facturation : plafond par offre, `planChangeTiming` (changement mixte refusé). Export d'audit CSV (`GET /audit-log/export.csv`). Site : page tarifs à trois offres et un seul sélecteur, comparatif à trois colonnes, aide au choix à quatre questions, page d'abonnement, accueil. Tests : unitaires (moteur, droits, politique de changement, quotas, déclarations publiques) et scénario Entreprise du smoke commercial. Reste : Stripe réel, fiche de coût, SSO, reconstruction de l'image de la console d'administration.
