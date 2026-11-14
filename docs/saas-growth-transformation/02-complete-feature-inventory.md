# 02 · Inventaire complet des fonctionnalités

**Méthode.** Comptage mécanique du code (routes HTTP par domaine, pages Next.js, composants), puis rapprochement avec `docs/project/FEATURES.md` et `CURRENT_STATE.md`. Les comptes sont [V] ; la description fonctionnelle est [D] ou [C] sauf mention. Le statut opérationnel détaillé est en `03`.

**Couverture : partielle et déclarée comme telle.** Tous les domaines API et toutes les routes web ont été **énumérés**. Seuls l'accueil, les pages produit (en-têtes), la tarification, les plans/droits, l'essai et la mesure d'audience ont été **lus en profondeur**. Les autres domaines sont inventoriés à partir de la documentation du projet et des noms de fichiers : voir la colonne « Profondeur ».

## Inventaire par domaine API (`api/src/`)

| Domaine | Routes | Specs | LOC | Fonction | Profondeur |
|---|---|---|---|---|---|
| `campaigns` | 26 | 5 | 2 934 | Création, planification, lancement, pause, suivi, filtres robots, fenêtre d'observation, comparaison | énuméré |
| `scenarios`, `email-templates`, `page-templates`, `library` | 21 / 16 / 15 / 3 | 0 / 0 / 0 / 4 | 1 098 / 588 / 570 / 3 236 | Scénarios, éditeur visuel d'e-mails et pages, bibliothèque (20 modèles dans l’application : 10 scénarios génériques de Humely et 10 modèles importés [V navigateur]), génération IA | énuméré |
| `learning` | 10 | 4 | 2 253 | Page post-simulation : révélation autour du vrai message, indices nommés, quiz, bilan | énuméré + docs |
| `training` | 61 | 11 | 5 200 | Course Studio, lecteur, assignation, certificat PDF, rappels, cours obligatoires, types d'étape (diapositive, quiz, e-mail interactif, `SCENARIO`, `MATCHING_GAME`, `PASSWORD_SIMULATOR`, enquête Humely Mail) | énuméré + docs |
| `awareness-programs` | 22 | 4 | 2 451 | Programmes automatiques, approbations, rappels, nouvel essai | énuméré |
| `risk` | 22 | 7 | 4 654 | Moteur de risque humain, compétences par thème, actions prioritaires, simulateur d'effet, groupes, personnes | énuméré + docs |
| `reports` | 9 | 8 | 3 057 | Rapport de campagne, partage `/r/:token`, PDF, CSV, entonnoir | énuméré |
| `employees`, `groups`, `imports` | 32 / 6 / 0 | 4 / 1 / 0 | 2 203 / 418 / – | Personnes, groupes, import CSV, portail « Mon espace », liens expirants/révocables, effacement RGPD | énuméré |
| `integrations` | 9 | 4 | 1 287 | Microsoft Entra ID (synchronisation d'annuaire) | énuméré |
| `gamification` | 34 | 4 | 4 611 | XP, badges, défis, conformité, Cyber League (podium, classement, « Employé Cyber du Mois ») | énuméré |
| `sentinel` | 35 | 8 | 3 657 | Posture des identités M365 / AD en lecture seule, constats, corrélations, comptes privilégiés | énuméré + docs |
| `exposure`, `password-health` | 4 / 3 | 1 / 1 | 620 / 215 | Surveillance d'exposition (HackMyIP) ; vérification de fuites de mots de passe | énuméré |
| `report-button` | 6 | 0 | 515 | Bouton de signalement (Gmail et autres) | énuméré |
| `ai` | 5 | 4 | 1 075 | Assistant IA (lecture, brouillons) via OpenRouter | énuméré |
| `knowledge-base` | 16 | 1 | 1 091 | Centre d'aide, articles publics `/learn/[orgSlug]` | énuméré |
| `auth`, `users`, `custom-roles`, `organizations`, `modules` | 13 / 18 / 4 / 17 / 3 | 7 / 3 / 0 / 2 / 2 | 1 648 / 1 445 / 200 / 1 333 / 266 | Inscription, invitations, rôles fixes et personnalisés, organisations, modules par organisation | énuméré |
| `portfolio`, `partner`, `distribution` | 45 / 21 / 5 | 12 / 2 / 0 | 3 534 / 670 / 123 | **Revendeur / cabinet** : portefeuille, équipe, actions groupées, rapport consolidé, marque du cabinet (white label), API partenaire et webhooks signés, offre partenaire, comparaison anonymisée, assistant d'analyse, distribution | énuméré + docs |
| `billing` | 4 | 3 | 493 | Checkout, portail, webhook Stripe, effacement | **lu** |
| `notifications`, `audit`, `privacy`, `backups`, `onboarding`, `me`, `contact`, `marketing-events`, `smtp`, `dashboard`, `public` | 9 / 1 / 2 / 3 / 5 / 10 / 2 / 2 / 5 / 1 / 3 | – | – | Plateforme : cloche, journal d'audit, conservation/pseudonymisation, sauvegardes, onboarding et visite guidée, formulaire de contact, mesure d'audience, SMTP par organisation, tableau de bord | énuméré |

## Inventaire côté web

- 159 pages Next.js, dont 14 vitrine, 5 d'authentification, 8 pages publiques à jeton employé (`/s`, `/cours`, `/league`, `/mon-espace`, `/recap`, `/r`, `/partage`, `/learn`), le reste étant l'application et la console.
- Composants applicatifs les plus fournis : `course-studio` (29), `risk` (19), `league` (17), `training` (14), `gamification` (13), `learning` (12), `analytics` (11), `marketing` (11).

## Capacités par résultat client (pour la suite de la mission)

| Résultat client | Capacités réunies |
|---|---|
| **Savoir si l'équipe repérerait une vraie attaque** | Bibliothèque de 10 scénarios, éditeur visuel, génération IA, planification, rapport entonnoir |
| **Transformer un clic en apprentissage, sans punir** | Page post-simulation (révélation + indices + quiz), assignation automatique de formation |
| **Former sans gérer de listes** | Programmes automatiques, rappels, cours obligatoires à l'arrivée, nouvel essai |
| **Rendre la formation engageante** | Course Studio, jeu d'association, simulateur de mot de passe, enquête dans une boîte de réception simulée (Humely Mail), XP/badges/défis, League |
| **Prouver et piloter** | Compétences par thème, actions priorisées avec la donnée qui les justifie, seuil de confidentialité de groupe, rapports PDF/CSV, certificats |
| **Sécuriser les comptes eux-mêmes** | Sentinel (M365/AD), vérification de fuites de mots de passe, Entra |
| **Gérer plusieurs clients** | Portefeuille, équipe du cabinet, actions groupées, rapport consolidé, white label, API et webhooks |
| **Rester conforme et rassurant pour le salarié** | Accès sans compte, aucun historique de clics montré à l'employé, droits et données dans « Mon espace », journal d'audit |

## Zones **non inspectées en profondeur** (à traiter avant de revendiquer une couverture exhaustive)

`campaigns` (moteur d'envoi et tracking), `training` (lecture du code des étapes), `risk/engine`, `reports` (calculs), `portfolio` (45 routes), `partner` (API et webhooks), `report-button`, `integrations/microsoft`, `ai`, `exposure`. Chaque revendication marketing touchant ces zones doit s'appuyer sur [D] au mieux et être validée avant publication.
