# 12 · Architecture de l'information

## Plan du site

| Page | Rôle | Changement |
|---|---|---|
| `/` | Raconter la boucle, montrer le produit, mener à l'essai | **Refonte** : héros avec visuel produit, sections réordonnées |
| `/produits/simulation`, `/sensibilisation`, `/risques-humains` | Approfondir un module | Ajouter une démonstration réelle par page ; ne pas réécrire le reste |
| `/produits/sentinel` | Module nouveau | Inchangé (prudence) |
| `/fonctionnalites` | Vue d'ensemble | Ajouter les formats d'apprentissage une fois vérifiés |
| `/tarification` | Décider | Ajouter cadrage de valeur, rappel de l'essai, FAQ courte ; **ne pas** modifier les lignes de droits (03) |
| `/partenaire` | Cabinets | Mettre à jour avec les capacités construites, en « sur demande » |
| `/faq`, `/contact`, légal | Rassurer | Corriger les ajouts de confiance seulement avec faits |
| **Nouveau** `/comment-ca-marche` (optionnel, phase 2) | Parcours de démarrage en 3 étapes | À décider |

## Structure cible de l'accueil

| # | Section | Objectif | Visiteur qui avance |
|---|---|---|---|
| 1 | **Héros** : promesse + écran post-simulation annoté + CTA primaire (« Essayer 14 jours ») + CTA secondaire (« Voir comment ça marche ») + 3 engagements | Comprendre en 5 s | Tous |
| 2 | **Le problème** en 3 phrases (reprend la section existante, resserrée) | Reconnaître sa situation | Tous |
| 3 | **La boucle**, frise animée 5 étapes | Comprendre le mécanisme | Intéressés |
| 4 | **Le clic qui enseigne** : démonstration en grand | Être convaincu par la preuve | Évaluateurs |
| 5 | **Des simulations réalistes** : éditeur + scénarios | Croire à la crédibilité des tests | Évaluateurs |
| 6 | **Des progrès lisibles** : vue compétences | Voir ce qu'on pilote | RSSI/DSI |
| 7 | **Vos équipes acceptent** : engagements de respect | Lever l'objection n°1 | Dirigeants, DRH |
| 8 | **Autres modules** : Sentinel, League en un bandeau chacun | Montrer la profondeur sans diluer | Curieux |
| 9 | **Pour qui, et pour les cabinets** | Se reconnaître | Tous |
| 10 | **Prix en bref** : 3 lignes + lien calculateur | Savoir que c'est abordable | Acheteurs |
| 11 | **FAQ courte** (5 questions à fort enjeu) | Lever les derniers freins | Hésitants |
| 12 | **CTA final** avec rappel : 14 jours, sans carte (**à confirmer**), accompagnement | Convertir | Tous |

Sections **supprimées ou fusionnées** : « Personnalisation » (bandeau vide), « Automatisation » et « La boucle » (fusionnées en 3), « Expérience salarié » et « Sécurité et vie privée » (fusionnées en 7), Cyber League (réduite au point 8).

## Navigation

- En-tête : Produits ▾ · Fonctionnalités ▾ · Tarifs · Cabinets · FAQ · **Connexion** · **Essayer 14 jours** (CTA unique).
- Contact reste en pied de page et sur la page tarifs (« Parler à l'équipe »).
- Extraire l'en-tête dans un composant partagé `MarketingHeader` pour supprimer la duplication dans 14 pages (risque faible, gain de maintenance, à faire en phase D1).

## Parcours cibles

1. **Dirigeant PME** : `/` → CTA héros → `/signup?plan=essentiel` (ou `pro`).
2. **RSSI** : `/` → section 6 → `/produits/risques-humains` → `/tarification` → essai.
3. **Comparateur** : `/tarification` → calculateur → comparatif → essai ou contact.
4. **Cabinet** : `/partenaire` → contact (jamais l'inscription libre).
