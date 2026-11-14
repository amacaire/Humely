# 11 · Stratégie de storytelling des fonctionnalités

Cadre appliqué (9 temps) : situation → douleur → alternative → solution → démonstration → bénéfice immédiat → résultat plus large → argument d'achat → appel à l'action. Tous les textes ci-dessous sont des **propositions** ; les chiffres sont absents volontairement. Chaque bloc indique ce qu'il faut capturer et ce qui n'est pas prouvé.

## Récit de l'accueil (fil conducteur)

Un seul fil : **un clic devient un cours, un cours devient une compétence.** Les sections se lisent comme une histoire :

1. *Le héros* : le moment du clic, vu de l'intérieur.
2. *Le problème* : le test sans suite et la formation sans réflexe.
3. *La boucle* : ce qui se passe ensuite, tout seul.
4. *Trois preuves en écran* : réaliste, pédagogue, lisible.
5. *Les équipes ne sont pas piégées, elles sont accompagnées.*
6. *Pour qui, ce que ça coûte, comment commencer.*

## Histoires prioritaires

### 1. Le clic qui enseigne (flagship, démo n°1)
| Temps | Contenu |
|---|---|
| Situation | Camille, en comptabilité, reçoit une demande « urgente » d'un fournisseur et clique. |
| Douleur | Dans la plupart des outils, le moment suivant est une page de reproche ou… rien. L'équipe sécurité ne sait pas si la personne a compris. |
| Alternative | Message de sensibilisation générique envoyé à tous, plus tard. |
| Solution | Humely affiche immédiatement le message tel qu'il a été reçu, avec les indices à repérer, nommés : *Où / Pourquoi / Risque / Ce qu'il fallait faire*. |
| Démonstration | **Écran réel `/s/[token]`**, indices annotés sur le message. |
| Bénéfice immédiat | La personne comprend en 2 minutes ce qu'elle aurait dû repérer, sans être exposée à ses collègues. |
| Résultat plus large | Un réflexe construit au moment où il est le plus mémorable ; une équipe qui n'a pas peur du test. |
| Argument d'achat | Un test que vos équipes acceptent est un test que vous pouvez répéter. |
| CTA | « Voir la page que découvre un collaborateur » → section démo puis « Essayer 14 jours ». |
| À ne pas écrire | « La seule pédagogie de ce type », « réduit le taux de clic de X % ». |

### 2. La boucle qui tourne toute seule (flagship)
| Temps | Contenu |
|---|---|
| Situation | Vous êtes le DSI d'une PME de 60 personnes ; la sensibilisation est l'une de vos 30 tâches. |
| Douleur | Assigner, relancer, vérifier : une liste de plus. |
| Alternative | Un tableur, un rappel agenda, ou rien. |
| Solution | Un programme : simulation, formation assignée après un clic, rappel à J+3, nouvel essai, compétence mise à jour. |
| Démonstration | Frise animée en 5 étapes + capture de l'écran Programmes. |
| Bénéfice | Zéro relance manuelle. |
| Résultat | La sensibilisation devient un processus continu, pas un événement annuel. |
| Achat | Vous gagnez le temps que vous n'aviez pas. |
| CTA | « Créer mon premier programme » |
| Garde-fou | Les durées (J+3, 30 jours) sont celles d'un **exemple** ; indiquer qu'elles sont réglables seulement après vérification dans l'éditeur de programme. |

### 3. Des simulations qui ressemblent à de vraies attaques, sans développeur (flagship)
Situation : le test trop grossier teste la méfiance envers l'outil. Solution : 20 modèles prêts à l’emploi, dont des scénarios métier (Finance, RH, IT, Livraison, Cloud…), éditeur bloc par bloc, génération par IA depuis une description. Démonstration : GIF/capture de l'éditeur. Résultat : première campagne en une trentaine de minutes (durée annoncée par l'aide intégrée [D] : à rejouer avant publication). CTA : « Voir un scénario ».

### 4. Des progrès lisibles, sans pointer personne (premium)
Situation : la direction demande « on en est où ? ». Douleur : un taux de clic ne répond pas. Solution : compétences par thème (Solide / À pratiquer / À renforcer), action recommandée avec la donnée qui la justifie, seuil de groupe appliqué **avant** l'affichage. Démonstration : capture de la vue compétences, étiquetée données de démonstration. Garde-fou : parler de « bandes », pas de « score » ; pas de promesse de réduction du risque chiffrée.

### 5. Les formats qui font vraiment apprendre (gemme cachée, aujourd'hui absente du site)
Enquête dans une boîte de réception simulée (Humely Mail), jeu d'association « Dans la tête du fraudeur », simulateur de force d'un mot de passe. Aucun concurrent étudié n'est montré avec ces formats [R limitée], mais **ne pas écrire « uniques »**. Démonstration : capture de chacun. Valeur : engagement, mémorisation (non mesurée : ne pas affirmer). Statut : formats en brouillon dans la formation de démonstration d'après `CURRENT_STATE.md` : **vérifier qu'ils sont publiables et disponibles pour un nouvel utilisateur avant de les promettre.**

### 6. Une sensibilisation que vos équipes acceptent (levée d'objection)
Sans compte, un lien personnel ; aucun historique de clics montré à l'employé ; League volontaire ; aucun palmarès individuel dans le pilotage. Format : une section courte, sombre ou contrastée, trois engagements vérifiables, chacun relié à une page de la doc ou à la page RGPD.

### 7. Un compte, tous vos clients (cabinets)
Situation : 20 clients, 20 identifiants. Solution : portefeuille, équipe du cabinet, actions groupées avec aperçu, rapport consolidé CSV/PDF, marque du cabinet. Démonstration : capture du portefeuille. Statut : **fonctions construites en dev (priorités 1 à 4), jamais validées en production** : les présenter comme « disponibles sur demande » avec prise de contact, pas en libre-service. Offre partenaire : non définie, donc pas de tarif.

### 8. Sentinel (nouveau, prudent)
Garder la section actuelle (lecture seule, « non vérifiable », pas de promesse). Ne pas l'étendre tant que le module n'a pas tourné sur un vrai tenant.

## Fonctions regroupées en une phrase (pas de section dédiée)

Cyber League (rétention, volontaire), certificats PDF, rappels, cours obligatoires à l'arrivée, rapports PDF/CSV, journal d'audit.

## Fonctions à ne pas raconter

Assistant IA, API partenaire, surveillance d'exposition.

## Preuves à produire avant publication

| Preuve | Comment | Responsable |
|---|---|---|
| Capture `/s/[token]` | Organisation jetable `@example.com`, campagne de test, SMTP factice, nettoyage final | Mission |
| Captures éditeur, risque, Mon espace, portefeuille | Idem | Mission |
| Durée « une trentaine de minutes » | Chronométrer sur org jetable | Mission |
| Réglabilité des délais de programme | Lire l'éditeur de programme | Mission |
