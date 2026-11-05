# Fonctionnalités

État établi le 2026-10-31 à partir du code. « Terminé » signifie : code présent et tests ou vérifications existants, **pas** validé en production. Ce projet n'a pas de preuve d'usage en production dans le dépôt.

## Terminées

| Domaine | Contenu | Preuve |
|---|---|---|
| Campagnes | Création, planification, lancement, pause, annulation, suivi, filtres robots et fenêtre d'observation | `api/src/campaigns`, smoke |
| Modèles | Scénarios, pages, e-mails, bibliothèque, génération IA de modèles | `scenarios`, `page-templates`, `email-templates`, `library` |
| Page post-simulation | Parcours par comportement, indices, quiz, bilan, transparence | `api/src/learning`, `web/src/components/learning`, e2e du 2026-10-31 |
| Rapports | Rapport de campagne, partage `/r/:token`, comparaison, vue d'ensemble, PDF, CSV | `api/src/reports`, `web/src/app/r` |
| Indicateurs | Score selon l'ordre, signalements après coup exclus, ouvertures indicatives, « commencés » et « atteints » | Livrables 5 et 6, smoke, e2e |
| Académie | Course Studio, lecteur, assignation, note de réussite, rappels, cours obligatoires, type d'élément `SCENARIO` | `api/src/training` |
| Programmes | Programmes de sensibilisation et approbations | `awareness-programs` |
| Risque humain | Moteur, vue d'ensemble, actions prioritaires, personnes, groupes | `api/src/risk` |
| Personnes | Employés, groupes, import CSV, effacement RGPD | `employees`, `groups`, `imports` |
| Portail employé | Mon espace, League, sans compte ; liens expirants et révocables, demande de lien par e-mail (`/mon-espace`), rubrique données et droits | `web/src/app/mon-espace`, `league`, `employees/portal-link.ts` |
| Gamification | Badges, défis, conformité | `gamification` |
| Accès | Rôles fixes et personnalisés, modules par organisation, suppression d'organisation (abonnement Stripe résilié avant effacement), invitations par e-mail (lien unique 7 j, renvoi, annulation, plusieurs adresses), retrait par organisation, hiérarchie des rôles, portefeuille `/organizations` côté serveur (recherche, filtres, file « À traiter »), fiche client sans entrer, suspension / archivage, création avec modèle et invitation du propriétaire client, verrou d'onglet, console `/admin/revendeurs`, équipe du cabinet (matrice personnes × clients, départ d'un collaborateur), actions groupées avec aperçu (inviter, état, réglages d'un modèle, export), rapport consolidé CSV/PDF et résumé mensuel, statut commercial et épingles privés, vue abonnements en lecture seule, palette Ctrl+K, bibliothèque du revendeur poussée par copie, marque du cabinet (white label), API partenaire et webhooks signés, offre partenaire et estimation consolidée, activation en libre-service, alertes et résumé quotidien, journal « mon activité », comparaison anonymisée, assistant d'analyse, distribution distributeur → revendeur, espace client en lecture seule partageable | `auth`, `users`, `custom-roles`, `modules`, `organizations`, `billing` |
| Console multi-organisations | Cinq onglets (Clients, Équipe, Abonnements, Rapport, Bibliothèque) partageant un périmètre (étiquette ou ≤ 50 clients, dans l'URL, filtre d'affichage seulement) ; taux globaux exacts Σ/Σ et états de donnée explicites ; faits d'équipe par client ; répartition des copies de la bibliothèque | `api/src/portfolio/portfolio-scope.ts`, `portfolio-report*.ts`, `web/src/components/portfolio`, `web/src/lib/portfolio-scope.ts` |
| Confidentialité | Durée de conservation avec pseudonymisation, fenêtre d'observation configurable | `privacy`, `common/privacy-settings.ts` |
| Notifications | Cloche et page : gravités, lue/non lue/traitée, regroupement, purge, alertes d'échec, autres organisations | `api/src/notifications`, `web/src/components/notifications`, `docs/architecture/notifications.md`, smoke, navigateur |
| Plateforme | Onboarding, aide et base de connaissance, notifications staff, console d'administration, sauvegardes, marketing | dossiers éponymes |
| Jeu d'association (`MATCHING_GAME`) | Introduction, plateau à deux colonnes (clic ou glisser-déposer), validation, un tour de correction, score, résultats avec correction de chaque paire ; éditeur dans le studio. Pas de test e2e dans le dépôt | `web/src/components/course-studio/matching-game`, `web/src/lib/matching-game.ts`, `api/src/training/course-content.spec.ts`, navigateur |
| Simulateur de mot de passe (`PASSWORD_SIMULATOR`) | Saisie locale (afficher/masquer, générateur aléatoire, exemples), jauge à 5 niveaux, temps estimé en pire cas et pour 3 scénarios d'attaque, analyse critère par critère, trois chiffres distincts (combinaisons théoriques, tentatives estimées, entropie), conseils adaptés, explication de la force brute. Ne bloque pas « Suivant ». Éditeur : titre, introduction, conclusion. |
| Visite guidée de l'interface | Visite multi-pages en chapitres (sauter un chapitre, y accéder depuis la barre de progression), lancement automatique à la première connexion d'un compte créé après le déploiement, reprise, rejeu depuis le menu du compte, carte de fin. Pas de test e2e dans le dépôt | `web/src/components/tour`, `web/src/lib/product-tour.ts`, `api/src/me/product-tour.ts`, smoke, navigateur (bureau, tablette, mobile, sombre, animations réduites) |

## Code présent, non validé de bout en bout

| Fonctionnalité | Limite |
|---|---|
| Surveillance d'exposition (HackMyIP) | Jamais activée dans nos vérifications, par consigne de sécurité |
| Facturation Stripe | Répond 503 sans clé ; parcours réel non vérifié dans ce bilan |
| Microsoft Entra ID | Tests unitaires ; pas de vérification sur un vrai annuaire dans ce bilan |
| Humely Sentinel | Testé sur Graph simulé et données AD synthétiques. Jamais exécuté sur un vrai tenant ni un vrai domaine ; le collecteur PowerShell n'a jamais tourné (`docs/integrations/sentinel.md`) |
| Bouton de signalement (Gmail, autres) | Non vérifié de bout en bout ; son nouveau message pour un signalement écarté non plus |

## En cours

| Fonctionnalité | Reste à faire |
|---|---|
| Assistant IA | Lecture et brouillons présents (`api/src/ai/tools`). Actions absentes : rejet de recommandation, relance, propositions d'assignation et de campagne |
| Audit de `/s/[token]` | Livrables 4, 5 et 6 traités ; points ouverts du livrable 7 ci-dessous |

## À développer

| Priorité | Sujet | État vérifié dans le code |
|---|---|---|
| P1 | Bug : une organisation ayant un article personnalisé ne peut pas être supprimée | `knowledge_base_articles.created_by` bloque `delete from users` dans `executeDeletion`. Constaté le 2026-10-31 sur des organisations du smoke |
| P2 | Page League ouverte par un jeton de simulation : un message transféré montre les points et badges de la personne | Consentement retiré de ce jeton ; la consultation reste |
| P2 | GET avec effets de bord restants | Assignation de formation au chargement ; `GET …/training` régénère un jeton |
| P2 | `/t/:token` ne contrôle pas l'état de la campagne, de l'organisation ni de la personne | Aucun contrôle trouvé dans `resolve` |
| P3 | Regrouper la bibliothèque et « Pour aller plus loin », si encore redondants | Non revérifié |

## En attente

- Notifications côté employé (besoin non confirmé).
- Bibliothèque libre et auto-inscription (hors objectif actuel).
- Différenciation : « signalé après erreur », comparaison sur clics qualifiés (à valider auprès de 3 à 5 RSSI).

## Abandonnées

- Compte et connexion employé, rôle `EMPLOYEE` (voir `TECHNICAL_DECISIONS.md`).
- Classement, League ou certificats sur la page post-simulation (hors objectif de ce moment).
