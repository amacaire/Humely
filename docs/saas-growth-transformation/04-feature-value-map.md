# 04 · Carte de valeur des fonctionnalités

**Statut des notes : [H].** Ce sont des jugements d'analyse, pas des mesures. Ils servent à décider quoi montrer en premier et seront revus avec des données réelles (voir 14).

## Grille (7 critères, 1 à 5, total /35)

| Critère | 1 | 5 |
|---|---|---|
| Sévérité du problème | gêne | menace financière / légale |
| Force du bénéfice | marginal | transforme le travail |
| Motivation d'achat | « sympa » | déclencheur d'achat |
| Différenciation | commun | rare ou unique sur le marché étudié |
| Pertinence ICP (PME 10-250, RSSI/DSI, cabinets) | hors cible | cœur de cible |
| Potentiel de démonstration visuelle | abstrait | se comprend en 5 s à l'écran |
| Preuve disponible | déclaré | vérifié [V] |

Règle anti-biais : une fonction techniquement sophistiquée mais sans motivation d'achat (par exemple l'API partenaire pour un directeur de PME) reçoit une note basse sur ICP et motivation.

## Notes

| # | Capacité | Sév. | Bén. | Achat | Diff. | ICP | Visuel | Preuve | **Total** | Rôle commercial |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **La boucle automatique** (clic → formation adaptée → rappel → nouvel essai) | 4 | 5 | 5 | 4 | 5 | 4 | 3 | **30** | Flagship |
| 2 | **Page post-simulation qui enseigne** (révélation sur le vrai message, indices nommés, pas de culpabilisation) | 4 | 5 | 4 | 5 | 4 | 5 | 3 | **30** | Flagship / démo n°1 |
| 3 | **Simulations réalistes sans développeur** (20 modèles prêts à l’emploi [V navigateur], éditeur visuel, génération IA) | 5 | 4 | 5 | 3 | 5 | 5 | 3 | **30** | Flagship |
| 4 | **Risque humain lisible** (compétences par thème, action priorisée avec sa donnée) | 4 | 4 | 4 | 4 | 4 | 4 | 3 | **27** | Premium |
| 5 | **Humely Mail / enquête dans une boîte de réception** + jeu d'association + simulateur de mot de passe | 3 | 4 | 3 | 5 | 4 | 5 | 3 | **27** | Gemme cachée (absente du site) |
| 6 | **Respect des salariés par construction** (sans compte, pas d'historique de clics montré, seuil de groupe) | 3 | 4 | 4 | 4 | 5 | 4 | 4 | **28** | Levée d'objection n°1 |
| 7 | **Sentinel** (posture des identités, lecture seule, « non vérifiable » plutôt qu'un faux « tout va bien ») | 5 | 4 | 4 | 4 | 3 | 4 | 2 | **26** | Diffuser prudemment : jamais exécuté en réel |
| 8 | **Cabinets : portefeuille multi-clients** (équipe, actions groupées, rapport consolidé, marque du cabinet) | 4 | 5 | 5 | 4 | 3 (ICP secondaire) | 4 | 3 | **28** | Segment à part, pages dédiées |
| 9 | Cyber League (volontaire) | 2 | 3 | 3 | 3 | 4 | 5 | 4 | **24** | Argument de rétention, pas d'acquisition |
| 10 | Course Studio et certificat PDF sans compte | 3 | 4 | 3 | 3 | 4 | 4 | 3 | **24** | Support |
| 11 | Vérification gratuite des fuites de mots de passe | 4 | 3 | 3 | 2 | 4 | 4 | 2 | **22** | Appât potentiel, à revérifier avant (smoke KO) |
| 12 | Assistant IA | 2 | 3 | 2 | 2 | 3 | 3 | 2 | **17** | Ne pas mettre en avant : actions absentes |
| 13 | API partenaire, webhooks | 2 | 3 | 2 | 3 | 2 | 1 | 2 | **15** | Documentation seulement |

## Combinaisons plus fortes que les fonctions isolées

| Parcours | Composition | Argument |
|---|---|---|
| **« Un clic devient un cours, un cours devient une compétence »** | #3 + #2 + #1 + #4 | Le seul récit qui explique pourquoi Humely n'est pas « un simulateur de plus ». C'est le fil de toute la page d'accueil |
| **« Zéro administration »** | #1 + cours obligatoires à l'arrivée + rappels | Cible : dirigeant de PME sans équipe sécurité |
| **« Rassurer les équipes pour qu'elles jouent le jeu »** | #6 + #2 + #9 | Cible : DRH et dirigeant qui craignent la défiance |
| **« Un rapport pour le comité de direction »** | #4 + rapports PDF + certificats | Cible : RSSI/DSI qui doit rendre compte |

## Fonctions à ne pas survendre

Sentinel (non éprouvé en réel), assistant IA (inachevé), API partenaire (non commercialisée), surveillance d'exposition (désactivée par consigne).

## Fiche détaillée des 3 flagships

| Champ | Boucle automatique (#1) | Post-simulation (#2) | Simulation sans développeur (#3) |
|---|---|---|---|
| Fonctionnement | Programme : formation assignée après clic, rappels, échéance, nouvel essai à intervalle | Au clic, redirection vers `/s/[token]` : message rejoué tel que reçu, indices nommés (Où / Pourquoi / Risque / Ce qu'il fallait faire), quiz, bilan | Bibliothèque par contexte métier, éditeur bloc par bloc, description en langage courant pour l'IA |
| Avant | Listes à tenir, relances à la main | Page d'erreur ou mail de reproche | Scénario grossier ou projet technique reporté |
| Après | « Humely s'occupe de la suite » | La personne comprend ce qu'elle aurait dû repérer | Première campagne en une trentaine de minutes (doc d'aide [D]) |
| Limites | Offre : écart de droits (03) | Images distantes chargées dans le rejeu | Envoi réel exige un SMTP configuré |
| Visuel | Frise de programme animée | **Écran réel**, très démontrable | Éditeur + aperçu |
| Preuves à produire | Rejouer un programme de test sur org jetable | Captures de `/s/[token]` sur org jetable | Captures éditeur |
