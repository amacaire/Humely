# État actuel

Mis à jour le 2026-11-04.

## Situation

**Revendeur, priorités 3 et 4 (2026-11-05), appliqué en dev, non commité.** Marque du cabinet, API partenaire (`docs/api/partner-api.md`) et webhooks signés, offre partenaire (aucune valeur par défaut : décision commerciale) avec estimation consolidée et activation en libre-service, alertes et résumé quotidien, journal du portefeuille, comparaison anonymisée, assistant d'analyse (règles, pas un modèle de langage), distribution, espace client en lecture seule. Migration `0097` appliquée en dev. À décider : la grille et les conditions de l'offre (console admin → Offre partenaire), la facturation réelle. Détail : `TECHNICAL_DECISIONS.md` (bloc « priorités 3 et 4 »).

**Revendeur, priorité 2 (2026-11-05), appliqué en dev, non commité.** Équipe du cabinet et matrice d'accès, actions groupées (aperçu par défaut, un verdict et une entrée d'audit par organisation, identifiant de lot), rapport consolidé CSV/PDF + résumé mensuel (opt-in), statut commercial / épingles privés, vue abonnements (lecture seule), palette Ctrl+K avec récents et épinglés, bibliothèque du revendeur (copie vers N clients). Migration `0096` appliquée sur la base de dev. Détail et limites : `TECHNICAL_DECISIONS.md` (bloc « Revendeur, priorité 2 »).

**Revendeur, priorité 1 (2026-11-05), appliqué en dev, non commité.** Verrou d'onglet (409 `TENANT_MISMATCH`), `GET /portfolio` côté serveur avec file « À traiter », fiche client `/organizations/[id]`, suspension / archivage (`organizations.status`, migration `0095`), création avec modèle + invitation du propriétaire, page `/admin/revendeurs`, correction de la course à l'effacement. Détail et limites : `TECHNICAL_DECISIONS.md` (bloc « Revendeur »). À faire : reconstruire `admin-web` pour voir `/admin/revendeurs` sur :3002.

**Organisations et membres (2026-11-04), appliqué en dev, non commité.** Suite à l'audit « Organisations » : invitations par e-mail (fin du mot de passe saisi par l'administrateur), retrait par adhésion (la désactivation globale touchait les autres organisations du compte), hiérarchie des rôles, dernier propriétaire atomique, abonnement Stripe résilié avant la suppression d'une organisation, facturation réservée au propriétaire, portefeuille `/organizations`, bannière de suppression demandée, création avec pays et fuseau, plafond de 500 organisations. Migration `0094` appliquée sur la base de dev (354 comptes « désactivés » convertis en adhésions retirées). Détail et reste à décider : `TECHNICAL_DECISIONS.md` (bloc « Membres : invitations et retrait par adhésion »). `api/test/smoke.mjs` adapté (`createMember` = invitation + acceptation) + section `testMemberInvitationsAndRemoval`. Conservation du journal d'audit : 12 mois (à valider juridiquement).

Audit de la page `/mon-espace` réalisé, puis corrections appliquées et vérifiées en dev : liens multiples, expirants et révocables, plus de lien remis depuis un jeton de simulation, limite de débit corrigée, erreurs visibles, chiffres cohérents, rubriques profil et données. Audit de `/s/[token]` : points de fiabilité restants ci-dessous.

**Rien de ce travail n'est commité.** Dernier commit : 2026-09-12, plus de 650 entrées dans `git status`. Risque de perte réel.

## Dernière tâche réalisée

**Console multi-organisations (2026-11-05, non commité).** Audit puis refonte de `/organizations` et des pages Équipe, Abonnements, Rapport, Bibliothèque autour d'un **périmètre unique** (étiquette ou clients choisis, dans l'URL, jamais un changement d'organisation), de taux globaux exacts (Σ/Σ) et d'états de donnée explicites. Voir `TECHNICAL_DECISIONS.md` (« Console multi-organisations »). Correction faite en route : le rapport appliquait l'étiquette par-dessus une liste explicite (la liste doit l'emporter). Vérifié : voir le dernier rapport de session ; pas de migration nouvelle.

Refonte de « Mon espace » (migration `0090`, `employees/portal-link.ts`, `common/app-throttler.guard.ts`, `web/src/lib/portal-view.ts`, `/mon-espace` pour redemander un lien). Choix validés par l'auditeur, à confirmer par l'utilisateur : 90 jours et 7 jours de validité ; après la fin d'abonnement, formations et certificats restent accessibles, la lecture du risque et la League se ferment.

Parcours ensuite aligné : les e-mails de formation pointent vers la page d'entrée `/mon-espace` (plus aucun lien personnel dedans), retour après une formation avec confirmation, liens invalides de `/cours`, `/league` et `/recap` renvoyant vers cette page.

Puis journal d'audit du portail, compteur de rappels coupés (Paramètres → Formations), consentement League retiré du jeton de simulation, seuil de confidentialité sur le classement, alias neutre, en-têtes de sécurité sur les cinq pages à jeton, photo et liens retirés à la suppression d'une personne, assignations sans version exclues du risque, `web/e2e/mon-espace.spec.ts`. Page mobile à 1954 px avec le compte de test.

Refonte visuelle de la page : colonne d'actions et colonne de réflexes, listes à la place des cartes, plus de dégradé ni de rouge sur les compétences. Aucun historique de clics montré à l'employé, volontairement (`cyber-health.ts`, accès par simple lien).

Page `/s/[token]` refaite côté présentation (révélation autour du vrai message, indices nommés dès le premier écran, largeur commune `max-w-6xl`), sans toucher au moteur ni au suivi. Si `/s` affiche un logo d'organisation, c'est la donnée de l'organisation : la marque étoile est ajoutée à côté.

Étape « Humely Mail » refaite en application plein écran : volet d'indices façon Outlook et volet de lecture, sans bulle flottante ; cellules de tableau séparées dans le corps de l'e-mail (`body.ts`). Le message est rejoué **tel qu'il a été reçu** (mise en page, couleurs, images, boutons) dans un `<iframe sandbox>` isolé : le serveur reconstruit le même HTML que celui envoyé (`learning/replay-html.ts`, partagé avec l'envoi via `campaigns/resolve-email.ts`), le neutralise, et le web le mesure pour encadrer chaque indice. Volet d'indices structuré (Où / Pourquoi / Risque / Ce qu'il fallait faire), date de réception, actions de réponse désactivées. Compromis connu : les images distantes (`https:`) sont chargées, comme dans une vraie messagerie.

Dernières vérifications : `next build` OK, Jest 1189, Vitest 289, e2e `mon-espace` 16/16, parcours réel navigateur (espace, cours, retour, certificat) (lancé hors runner du dépôt, `@playwright/test` n'y étant pas installé), axe sans défaut sur la page. Smoke sans `testBreachMonitoring`, en trois passes : voir les échecs ci-dessous.

Module **Humely Sentinel** ajouté (posture des identités, lecture seule) : migration `0091_sentinel`, `api/src/sentinel`, `agents/ad-agent`, pages `/sentinel/*`, doc `docs/integrations/sentinel.md`. Testé sur Graph simulé et données AD synthétiques. **Jamais exécuté sur un vrai tenant ni un vrai domaine, et le collecteur PowerShell n'a jamais tourné.** Pour l'activer : application Entra et variables `SENTINEL_MICROSOFT_*`, rattachement commercial du module à confirmer.

**Visite guidée de l'interface** (dernière tâche, refondue) : visite multi-pages en six chapitres (Prise en main, Vos équipes, Simuler, Former, Mesurer, Piloter), jusqu'à 17 étapes selon les droits, qui ouvre les vraies pages et éclaire leur contenu. Textes en trois temps (à quoi ça sert, ce qu'on peut faire, pourquoi c'est utile). `components/tour/ProductTour.tsx`, `lib/product-tour.ts`, `GET/PUT /me/tour`, migration `0092_product_tour` (appliquée en dev, 4 953 comptes existants inscrits comme terminés). Rejeu : menu du compte → « Revoir la visite guidée ». Vérifiée : Vitest 321, 36 contrôles navigateur jetables (bureau, tablette, mobile, écran bas, sombre, animations réduites, analyste), `tsc`. Carte « Sentinel » ajoutée à Paramètres → Intégrations.

**Site vitrine : Humely Sentinel** : page `/produits/sentinel` (modèle de « Risques Humains », accent cyan), entrée dans le menu Produits, le pied de page, le plan du site, une section sur l'accueil et un renvoi dans `/fonctionnalites`. Textes volontairement sans promesse de sécurité ni de conformité. Tarifs, FAQ et RGPD non mis à jour : le rattachement commercial du module reste à décider.

**Page de garde des formations** (`CourseIntro.tsx`, partagé avec le parcours apprenant) : hérisson retiré, lecture en trois temps (titre, objectifs, faits et action), objectifs et action côte à côte sur écran large, empilés sur mobile. Vérifiée en aperçu brouillon (bureau, tablette, mobile), pas sur la version publiée ni sur le parcours apprenant.

**Humely Mail (étape « enquête dans la boîte de réception »)** refaite en messagerie plein écran : barre supérieure violette avec le logo Humely, recherche, mission, notifications, menu ; panneau de dossiers (réception avec compteur, importants, envoyés, brouillons, archives, corbeille) ; liste façon Outlook (avatars, non lus, étoile, pièces jointes) ; lecture avec actions (répondre et transférer désactivés avec un message honnête, archiver, supprimer, important, signaler). `PlayerShell` a un mode `immersive` (aucun cadre autour du contenu). Fichiers : `InboxInvestigationView.tsx`, `InboxMailParts.tsx`, `lib/inbox-mail.ts`. Mécanismes d'enquête et données inchangés ; aucun indice mis en avant d'avance. L'étape « examen d'un message » (`EMAIL_HOTSPOT`, mode explorer) utilise la même fenêtre (`MailWindow.tsx`) en plein écran ; son débriefing animé (mode visite) garde la carte du cours avec la nouvelle fenêtre. Avant chaque étape plein écran, une fenêtre « Avant de commencer » (`MailBriefing.tsx`) présente la mission et les règles sur la messagerie floutée et inerte ; « J'ai compris » la ferme (fondu, flou retiré progressivement), sans la reposer au retour sur l'étape dans la même visite. Console admin : image `humely-admin-web` reconstruite avec ces changements. Vérifiée en aperçu brouillon (53 + 25 contrôles navigateur, 6 tailles) ; parcours apprenant `/cours/[token]` non ouvert sur un lien réel.

**Jeu d'association « Dans la tête du fraudeur »** : nouveau type d'étape `MATCHING_GAME` (API `training/course-content.ts`, web `lib/course-content.ts`, `lib/matching-game.ts`, `components/course-studio/matching-game/`, éditeur `MatchingGameEditor.tsx`). Inséré dans le **brouillon** de la formation `adf9b08b…` (4ᵉ étape, après « Pourquoi ça marche… ») : à republier pour les apprenants ; les rangs `?start=` des étapes suivantes ont avancé d'un cran (examen d'un message : 5, enquête : 9). Étape immersive, « Suivant » débloqué à l'écran de résultats. **Interface refaite le 2026-11-03** pour être aérée : un extrait à la fois (choix de la technique, avance automatique, touches 1–8 et flèches), récapitulatif d'une ligne par extrait avant la validation, la correction ne ramène que les extraits faux, résultats en accordéons (erreurs ouvertes) et techniques repliées. Plus de glisser-déposer ni de double colonne ; règles de jeu (`lib/matching-game.ts`) inchangées. Vérifié : 53 contrôles navigateur sur organisation jetable, parcours complet sur la vraie page admin (bureau et mobile), Jest 1353, Vitest 369. Le contenu d'origine de la formation est sauvegardé dans le dossier temporaire de la session (non conservé).

**Simulateur de mot de passe** : nouveau type d'étape `PASSWORD_SIMULATOR` (API `training/course-content.ts`, web `lib/course-content.ts`, `lib/password-simulator/`, `components/course-studio/password-simulator/`, éditeur `PasswordSimulatorEditor`). Estime la robustesse et le temps de craquage (3 scénarios : en ligne, hors ligne empreinte rapide, hors ligne empreinte lente) avec zxcvbn-ts, entièrement dans le navigateur. Intégré au cours « Comment créer une phrase de passe solide… » (brouillon). Tests : `password-simulator.test.ts` (34), `course-content.spec.ts` ; vérifié en navigateur (bureau et mobile) sur la console admin.

**Centre de notifications refait** (suite d'un audit, 2026-11-04) : cycle de vie (lue, non lue, traitée, purge automatique), regroupement des événements répétés, gravités (« À traiter » critique d'abord), alertes d'échec (campagne, programme, collecte Sentinel), « Rapport prêt » avec les chiffres à la place de « Campagne terminée », badge des autres organisations, cloche accessible et utilisable sur téléphone, signalement d'e-mail suspect sans rattachement à une organisation ambiguë. Migration `0093_notifications_lifecycle` (appliquée en dev). Détail : `docs/architecture/notifications.md`. Vérifié : Jest 1 365, Vitest 384, 44 contrôles API, 20 contrôles du service, 41 contrôles navigateur, smoke ciblé (93). Limite connue : l'extension de signalement n'authentifie toujours pas le rapporteur.

## En cours

Rien de commencé et d'inachevé dans le code.

## Problèmes connus

- Smoke, échecs sans lien établi avec « Mon espace », causes non recherchées sauf mention : `password-health/insights` et autres routes de Password Health (404, 18 assertions) ; clé de permission inconnue (403 au lieu de 400) ; session gardée après correction d'adresse d'un membre ; modèle d'e-mail Dropbox importé absent, ce qui fait planter `testImportedTemplates` ; doublons de cours de la bibliothèque ; `testCampaignDeletion` et le test des notifications (campagne en échec). Avec `SMTP_HOST` défini, les deux assertions « sans SMTP » de `testCourseInviteEmail` échouent par construction.
- Smoke : au-delà de 5 inscriptions par minute, le test en cours plante (429). Lancer `testOrganizationDeletionWithCustomRole` et la suite à part si besoin.
- Les scores de risque déjà calculés comptent encore les assignations sans version, jusqu'au prochain calcul.
- Bug : `executeDeletion` échoue pour une organisation ayant un article personnalisé (`FEATURES.md`).
- Cinq organisations de test du smoke restent en base : `Org A client` et `MFA Org` (deux exemplaires chacune), `Enforce Org` (l'exécution de la suppression répond 403, cause non recherchée).
- Image `humely-admin-web` antérieure aux derniers changements : à reconstruire pour les voir sur :3002.
- Environ 750 anciennes organisations de test en base de dev, à ne pas toucher.
- Disque de dev à 91 % après nettoyage du cache Docker (il était à 100 % le 2026-11-02 : Redis refusait les écritures, `MISCONF`, et la connexion admin renvoyait 500). Chaque reconstruction de l'image admin ajoute environ 1 Go de cache de build : `docker builder prune -f` entre deux.
- Les outils de vérification du navigateur et le SMTP factice étaient dans un dossier temporaire effacé au redémarrage (recette dans la mémoire automatique).

## À faire en production

1. Appliquer les migrations jusqu'à `0090`. Elle reprend les liens existants avec 90 jours de validité et supprime les anciennes colonnes.
2. Depuis `api/`, lancer `npx ts-node -r dotenv/config -r tsconfig-paths/register src/campaigns/reclassify-post-reveal-reports-cli.ts`, puis relancer avec `--apply`. En dev : 0 cas sur toute la base.

3. Depuis `api/`, lancer `npx ts-node -r dotenv/config -r tsconfig-paths/register src/training/clean-course-descriptions-cli.ts`, puis relancer avec `--apply` (retire « Référence module » des descriptions). Déjà fait en dev.
4. Définir `TRUST_PROXY` selon le nombre de proxys, et `CORS_ORIGINS`.
5. Faire relire par la personne chargée de la conformité les textes de « Vos données et votre accès ».

## Prochaine tâche prioritaire

1. Committer le travail en cours.
2. Corriger le blocage de suppression d'organisation (article personnalisé).
3. Rechercher les échecs du smoke listés ci-dessus.

Ensuite, dans l'ordre (détail dans `FEATURES.md`) : GET avec effets de bord restants, contrôles d'état sur `/t/:token`.
