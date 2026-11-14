# TESTS_COMMERCIAUX_HUMELY : ce qui a été testé, comment, avec quel résultat

Mis à jour le 2026-11-08. Ce document ne rapporte que des vérifications **réellement exécutées**. Les limites sont à la fin (§6).

## 1. Cadre de sécurité des tests
- Base **de développement** uniquement ; organisations **jetables** (`…@example.com`), supprimées dans un `finally` par la route documentée (demande de suppression par le propriétaire, puis exécution par l'administrateur de la plateforme).
- **Faux Stripe local** (`api/test/mock-stripe-server.mjs`) : aucun paiement, aucune carte, aucun appel à Stripe.
- SMTP factice ; **aucune campagne lancée**, aucun envoi, aucune simulation. Surveillance d'exposition jamais activée.
- Aucune organisation existante (dont celle de clara@humely.io) n'a été modifiée.
- Contrôle de fin de chaque exécution : « organisations résiduelles : 0 ».

## 2. Les quatre niveaux de test
| Niveau | Où | Rôle |
|---|---|---|
| **Unitaire, modules purs** | `api/src/commercial/*.spec.ts`, `billing/*.spec.ts`, `portfolio/wholesale.spec.ts`, `onboarding/activation.spec.ts` | Moteur de prix, droits, effectifs, quotas, relevé de gros, étapes d'activation, paramètres Stripe, mapping d'abonnement |
| **Anti-dérive** | `api/src/commercial/web-sync.spec.ts` | Échoue si les fichiers du web ne sont pas la copie exacte de ceux de l'API (une seule source de vérité) |
| **De bout en bout HTTP** | `api/test/commercial-smoke.mjs` (`npm run test:commercial`) | API réelle + base réelle + faux Stripe + webhooks signés |
| **Navigateur** | scripts jetables (Chrome sans interface) | Rendu réel des écrans, texte, absence de débordement mobile, erreurs de page |

## 3. Résultats

### 3.1 Smoke commercial de bout en bout : **272 réussis, 0 échec** (dernière exécution, API réelle, base de dev, faux Stripe)
| Bloc | Ce qui est prouvé |
|---|---|
| **Essai** | Tout est ouvert ; l'état est explicite ; jamais de prélèvement automatique ; **50 destinataires au plus par campagne** (51 refusés avec la limite et le nombre choisi, 50 acceptés, aucun plafond de collaborateurs, aucun plafond une fois abonné) |
| **Après l'essai** | **Consultation seule 30 jours** : lectures possibles, création de campagne, de cours, de programme et requête IA refusées (402 `READ_ONLY`, message avec la date), choix d'une offre possible ; au-delà, fermeture (402), rien de supprimé. Même règle après un abonnement terminé ou un impayé après la grâce |
| **Séquence d'e-mails d'essai** | Cinq e-mails, envoyés par la plateforme, **une fois chacun** ; un service resté arrêté n'envoie **qu'un** message (la dernière étape due) ; aucun e-mail à un abonné ; date invalide refusée ; un propriétaire ne peut pas lancer la maintenance |
| **Paiement (checkout)** | Prix calculé **côté serveur** ; champ de prix du client rejeté ; effectif inférieur au facturable refusé ; plancher ; coordonnées B2B ; rien n'est écrit tant que Stripe n'a pas répondu |
| **Abonnement et webhooks** | Seul le webhook écrit l'état ; rejeu sans effet ; désordre ; atomicité ; signature fausse refusée ; métadonnées d'une autre organisation refusées ; écart de prix signalé |
| **Essentiel** | Détail du risque, Course Studio, archives, synchronisation d'annuaire, Password Health, rôles personnalisés, Sentinel : **403 par appel direct**, avec l'offre qui les inclut ; le score global ne contient **aucun champ de détail** (liste blanche) ; la surveillance d'exposition est refusée ; la bibliothèque de cours reste lisible |
| **Pro** | Ouvre le détail du risque, les archives et Password Health ; les rôles personnalisés restent réservés à Entreprise |
| **Collaborateurs** | Plafond appliqué par la base : création, import CSV (refusé d'avance, rien d'écrit), réactivation, restauration, **6 ajouts simultanés pour 1 place → 1 seul** |
| **Changement d'offre** | Aperçu exact ; hausse **immédiate au prorata** ; **baisse programmée au renouvellement** sans toucher à l'abonnement (ni offre, ni plafond, ni droits modifiés, aucun avoir), échéancier réutilisé, annulation du changement, annuel → mensuel programmé, **renouvellement simulé** (le nouveau plan s'applique, le changement en attente est effacé), hausse pendant un changement en attente, résiliation qui l'abandonne |
| **Échec de paiement** | **7 jours de grâce** (accès ouvert, date de fin donnée) ; e-mail de la plateforme, **une seule fois par épisode** ; passé la grâce : consultation seule, puis fermeture |
| **Isolation et rôles** | Chaque organisation ne voit que ses droits ; une organisation ne modifie pas l'abonnement d'une autre ; routes de facturation sans session refusées ; l'administration commerciale est fermée aux propriétaires |
| **Quota IA** | Réservation atomique (3 admises sur 8 simultanées) ; **50 par mois pour Essentiel** : la 51ᵉ est refusée avec la proposition de l'offre Pro ; essai borné comme Pro |
| **Administration commerciale** | Réservée à la plateforme ; motif obligatoire ; une exception **relève** un plafond, ne l'abaisse jamais ; le client ne voit jamais le motif ; **l'historique d'une organisation ne liste que ses propres événements** |
| **Revendeurs** | Facturation de gros fermée par défaut ; préconditions ; **plancher public compris** (10 collaborateurs Pro : 79 €, −20 % = 63,20 €) ; **garde-fou de marge** : à 30 % la ligne est tenue à 6 € par collaborateur et marquée « plafonnée » ; **un revendeur ne voit jamais le garde-fou** (aucune vue de l'offre, du relevé ni de l'estimation) ; la plateforme le voit ; prix de revente privé, absent du CSV ; clôture figée ; un brouillon enregistré dans la console est **parqué puis restauré** |
| **Nettoyage** | Aucune organisation ni ligne d'offre résiduelle |

### 3.2 Navigateur (Chrome sans interface, adresse du réseau local)
- **Phases 1 (précédentes)** : 16 vérifications SaaS + 1 console d'administration, réussies (tableau de bord, abonnement, écrans verrouillés, bannière de plafond, changement d'offre, Sentinel bêta, panneau IA, menu, mobile, `/tarification`, détail commercial d'une organisation).
- **Phases 2 à 6** : **26 vérifications réussies sur 26**, aucune erreur de page : score de risque ouvert à Essentiel ; écrans explicatifs pour les actions prioritaires, Course Studio, archives, Password Health (« Inclus dans l'offre Pro ») et rôles personnalisés (« Inclus dans l'offre Entreprise ») ; pastilles « Pro » dans le menu ; quota IA à 50 ; bandeau de changement programmé avec son bouton d'annulation ; bandeau de consultation seule sur chaque page ; `/tarification` (Sentinel et Vault « Disponible à la commercialisation », SSO « Bientôt », pas d'Académie, quotas IA affichés) ; page Sentinel (« Voir les offres », pas d'essai) ; FAQ.
- **Défaut visuel trouvé et corrigé** : la carte Pro affichait une **coche** devant Sentinel et Vault. Remplacée par une horloge grise (« pas encore disponible ») ; un test garantit qu'un élément non livré n'a jamais la coche.

### 3.3 Tests unitaires et analyse statique
Voir §5.

## 4. Défauts trouvés par ces tests, et corrigés
| # | Défaut | Origine | Correction |
|---|---|---|---|
| 1 | **Webhook : un second événement de la même seconde était ignoré** (garde `>=` sur l'horodatage), fréquent à la souscription ; une organisation pouvait rester « en attente » | Existant | L'abonnement est relu chez Stripe sous verrou d'organisation ; test de désordre |
| 2 | **Double abonnement possible** (deux paiements d'une même organisation) | Existant | Refus `ALREADY_SUBSCRIBED` |
| 3 | **Course à la création du client Stripe** (deux clients pour une organisation) | Existant | Création sous verrou |
| 4 | **Mentions publiques périmées** (calculateur : « pas encore de facturation en ligne » ; FAQ) | Existant | Réécrites à partir du comportement réel |
| 5 | **Historique commercial d'une organisation affichant les événements des autres** : condition SQL `A and B and x or y or z` sans parenthèses, le `or` contournant le filtre d'organisation. **Trouvé par le contrôle visuel** (un historique non vide sur une organisation toute neuve). Réservé au personnel de la plateforme, mais l'affichage était faux et exposait des identifiants d'autres organisations | Ce chantier | Parenthèses ; **assertion de non-régression** ajoutée au smoke ; aucune autre occurrence du motif trouvée dans `api/src` |
| 6 | Hydratation impossible depuis `127.0.0.1` en développement | Réglage de dev (`allowedDevOrigins` ne liste que l'adresse du réseau local) | Pas un défaut produit : les vérifications navigateur passent par l'adresse du réseau local |
| 7 | Une organisation en retard de paiement **sans date de début enregistrée** obtenait une grâce **sans fin** (le délai repartait de « maintenant » à chaque lecture) | Ce chantier | Sans date, pas de grâce ; test |
| 8 | **Une campagne programmée pendant l'essai partait quand même après sa fin** : la tâche planifiée ne vérifiait pas l'offre | Existant | Contrôle à la sortie de file d'attente et par le worker ; test |
| 9 | Mon smoke **archivait une offre partenaire** publiée dans la console | Ce chantier | Le test ne touche jamais une offre existante ; un brouillon est parqué puis restauré (prouvé) |
| 10 | Mon alerte « les outils IA envoient des données par personne au modèle » **était fausse** : les outils ne renvoient que des agrégats | Erreur d'analyse | Vérifié ; un filtre de défense et ses tests ajoutés |
| 11 | Un élément non livré (Sentinel, Vault) recevait la **coche** des éléments inclus | Ce chantier | Marque neutre ; test |

Plusieurs hypothèses **de test** étaient fausses et ont été corrigées sans toucher au code, après vérification que le code était juste (bannière à 5 sur 6 = 83 % < seuil de 90 % ; `seat_limit` est une colonne **dérivée** du calcul de droits, pas une source).

## 5. Exécutions finales des suites (après la dernière modification)
| Vérification | Résultat |
|---|---|
| Smoke commercial | **272 réussis, 0 échec**, aucune organisation ni offre résiduelle |
| Jest API | **136 suites, 1 798 tests réussis** (7 « todo ») |
| Vitest web | **53 fichiers, 538 tests réussis** (dont le registre des affirmations) |
| Types API et web | OK |
| Lint API | 0 erreur |
| Lint web (`src`) | 1 erreur connue et antérieure (`auth-context.tsx`, `set-state-in-effect`) |
| Contrôle visuel (phases 2 à 6) | 26 / 26 |

### Non-régression du reste du produit (smoke principal `api/test/smoke.mjs`)
Exécuté sur une copie **sans** `testBreachMonitoring` (règle du projet) et sans l'outil de mots de passe autonome (retiré du produit). **1 595 vérifications réussies, 11 échecs**, tous hors du périmètre commercial et expliqués :

| Échecs | Cause constatée |
|---|---|
| E-mail importé « Dropbox — Avis… » invisible | **Donnée** : ce modèle est désactivé (`is_active = false`) dans la base de dev |
| « Aucun cours Humely dupliqué par le seed » | **Donnée** de la base de dev |
| 4 vérifications d'envoi sans SMTP (`canSend: true`, « SENT » au lieu de « FAILED ») | **Configuration** : le test attend une API sans SMTP serveur, elle a été lancée avec le SMTP factice |
| Membre retiré qui peut encore se connecter ; session ouverte avant une correction non révoquée ; liste de membres paginée | Isolément, sur une organisation jetable : **le comportement est correct** (connexion refusée 401, session révoquée 401 `SESSION_REVOKED`, `items` + `total`). Échecs liés à la limite de débit et au calendrier d'une exécution très longue. Le code d'authentification n'a pas été modifié par ce chantier (seul `requested-plan.ts`, retrait d'Académie) |

Le test de l'outil de mots de passe autonome (événements, `insights`) est **périmé** : les routes sont retirées du produit (404).

## 6. Ce qui n'est PAS testé (dit sans détour)
- **Stripe réel** : tout est exercé contre un faux serveur ; le mode test Stripe reste à faire (voir `ELEMENTS_A_VALIDER_PAR_LE_FONDATEUR.md` §4).
- **TVA, SEPA (statut de l'abonnement pendant le premier prélèvement), Stripe Tax, portail client Stripe (script de configuration jamais exécuté), échéancier Stripe réel (métadonnées de phase), numérotation des factures** : non vérifiés. Le faux Stripe prouve **notre** code, pas Stripe.
- **Délivrabilité réelle des e-mails de la plateforme** : testés contre un SMTP factice (envoi, destinataires, unicité) ; l'arrivée en boîte de réception dépend de l'hébergement et de la configuration du domaine d'envoi.
- **Charge** : la concurrence est testée à petite échelle (6 ajouts simultanés, 8 requêtes IA simultanées), pas une charge élevée.
- **Import Microsoft 365** : le refus de dépassement de plafond est codé (message dédié) mais **n'est pas exercé** par le smoke (aucune connexion Microsoft en test).
- **Rôles internes d'une organisation** : seul le cas « propriétaire ordinaire contre administration de la plateforme » est testé ; la distinction propriétaire / administrateur sur les routes de facturation s'appuie sur le garde, sans assertion dédiée dans le smoke.
- **Mode sombre, navigateurs autres que Chrome, lecteurs d'écran** : non vérifiés pour les nouveaux écrans.
- **Parcours revendeur dans le navigateur** (`/organizations/billing`) et **console `/admin/offre-partenaire`** (champ du garde-fou, avertissement) : couverts par l'API et les types ; le rendu visuel de ces deux écrans n'a pas été contrôlé (la console exige la compilation de la surface d'administration).
- **Vue allégée du score avec des données réelles** : testée par l'API (liste blanche) ; l'écran n'a été vu que sans données (aucune simulation réelle n'est lancée).
- **Envoi depuis un sous-domaine Humely** : non codé.
- **Sentinel** : jamais exercé sur un vrai locataire Microsoft 365 (voir `docs/integrations/sentinel-validation.md`).
- **Production** : rien n'a été déployé ni migré hors de la base de développement.

## 7. Rejouer
```bash
docker compose up -d postgres redis
node api/test/mock-stripe-server.mjs &
PORT=3101 STRIPE_SECRET_KEY=sk_test_mock STRIPE_WEBHOOK_SECRET=whsec_mock STRIPE_API_TEST_BASE_URL=http://127.0.0.1:4620 \
  OPENROUTER_API_KEY=invalid-test-key QUOTA_TEST_AI_DAILY=3 SMTP_HOST=127.0.0.1 SMTP_PORT=2525 npm --prefix api run start:dev
npm --prefix api run test:commercial -- http://127.0.0.1:3101/api/v1
npm --prefix api test ; npm --prefix web test
```
