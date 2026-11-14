# 14 · Stratégie d'optimisation de la conversion

**Aucune donnée de conversion n'a été lue dans cette mission.** Le mécanisme de mesure existe (`marketing-events` : `page_view`, `pricing_cta_clicked`, `pricing_advisor_completed`, `signup_submitted`, `signup_succeeded`, `signup_failed`, `contact_submitted`), mais la base de dev ne représente pas du trafic réel. Toute amélioration ci-dessous est une **hypothèse [H]** ; aucun gain n'est annoncé.

## Parcours et frictions identifiées

| Étape | Friction observée | Levier proposé |
|---|---|---|
| Visite → compréhension | Héros sans visuel produit, titre abstrait | Visuel annoté + titre orienté résultat |
| Compréhension → intérêt | Aucun écran réel sur le site | Démos en écran réel (11) |
| Intérêt → confiance | Aucun élément dur, `Todo` légal visible, hébergement non défini | Transparence ; résoudre l'hébergeur ; ne rien inventer |
| Confiance → inscription | CTA de vocabulaire variable ; « 14 jours » peu visible | Un CTA, la durée dans le bouton ou juste dessous |
| Prix → décision | Calculateur sans cadrage ; Académie invisible dans le comparatif | Cadrage de valeur, FAQ courte, rappel de l'essai |
| Inscription | Formulaire non audité dans cette mission | À auditer (champs, validation, erreurs) |
| Après inscription | Visite guidée et assistant de démarrage existent [D] | À évaluer en navigateur avec une org jetable |

## Hiérarchie des CTA

1. **Primaire** (un seul par écran) : « Essayer 14 jours » → `/signup`. Préserver `?plan=…&employees=…&billing=…` depuis le calculateur (existant).
2. **Secondaire** : « Voir comment ça marche » (ancre vers la démo) ; sur `/tarification` : « Parler à l'équipe ».
3. **Tertiaire** : liens de produit en texte.
4. **Cabinets** : « Parlons-en » → `/contact` (déjà le cas).

## Matrice impact / confiance / effort (1 à 5)

| # | Test ou changement | Impact | Confiance | Effort | Priorité |
|---|---|---|---|---|---|
| 1 | Héros avec visuel produit annoté | 5 | 4 | 3 | **P1** |
| 2 | CTA unifié « Essayer 14 jours » + durée visible | 4 | 4 | 1 | **P1** |
| 3 | Section démonstration « le clic qui enseigne » | 4 | 4 | 3 | **P1** |
| 4 | Section « vos équipes acceptent » | 3 | 3 | 1 | P2 |
| 5 | FAQ courte sur l'accueil | 3 | 3 | 1 | P2 |
| 6 | Cadrage de valeur sur `/tarification` | 3 | 3 | 2 | P2 |
| 7 | Frise animée de la boucle | 3 | 3 | 2 | P2 |
| 8 | Image Open Graph + JSON-LD | 2 | 4 | 2 | P2 (acquisition indirecte) |
| 9 | Parcours « Comment ça marche » dédié | 3 | 2 | 3 | P3 |
| 10 | Réponse publique sur l'hébergement | 4 | 5 | dépend du propriétaire | **Bloquant confiance** |

## Plan de test (une fois du trafic réel)

| Test | Variante A | Variante B | Mesure principale | Seuil de lecture |
|---|---|---|---|---|
| T1 Titre héros | Actuel (« Réduisez le risque humain… ») | « Un clic devient un cours… » | `page_view /` → `signup_submitted` | À fixer selon le volume ; ne rien conclure sous quelques centaines de sessions par variante |
| T2 CTA | « Lancer mon pilote » | « Essayer 14 jours » | `signup_submitted` / `page_view` | idem |
| T3 Visuel héros | Sans | Avec | idem + profondeur de défilement | idem |

Pas d'outil d'A/B test dans le dépôt : tests séquentiels (avant/après) avec prudence, ou ajout d'une variante côté serveur plus tard.

## Principes éthiques

Pas de fausse urgence ni de fausse rareté, pas de compte à rebours, pas de case pré-cochée, désabonnement et résiliation non cachés.
