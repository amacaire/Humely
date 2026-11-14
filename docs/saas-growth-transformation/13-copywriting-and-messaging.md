# 13 · Copywriting et messagerie

Langue : français, vouvoiement, ton sobre et bienveillant (charte). Règles : chaque phrase doit rester vraie si un client la vérifie ; pas de chiffre sans source ; pas d'urgence ni de rareté inventées ; « exemple illustratif » partout où la donnée est fictive.

## Vocabulaire fixé

| Concept | Terme retenu | Termes écartés |
|---|---|---|
| Inscription | « Essayer 14 jours » (CTA primaire). Variante contextuelle : « Lancer ma première simulation » sur la page Simulation | « Lancer mon pilote », « Démarrer » (flou) |
| Employés | « collaborateurs », « équipes » | « maillon faible », « cibles », « utilisateurs piégés » |
| Test | « simulation » | « attaque » comme verbe (« on vous attaque ») |
| Risque | « compétences », bandes Solide / À pratiquer / À renforcer | « score de risque individuel » |

## Héros de l'accueil (proposition)

- **Surtitre** : Sensibilisation au phishing pour les PME
- **H1** : *Un clic devient un cours. Un cours devient un réflexe.*
- **Sous-titre** : Humely teste vos équipes avec de fausses attaques réalistes, forme chacun sur ce qui lui manque, puis vérifie que le réflexe est acquis. Sans équipe dédiée, sans relance manuelle.
- **CTA primaire** : Essayer 14 jours
- **CTA secondaire** : Voir comment ça marche
- **Engagements** : Pas de compte pour vos collaborateurs · Données isolées par organisation · Journal des actions
- **Légende du visuel** : Exemple de simulation, données fictives.

Alternative à tester (A/B, voir 14) : « Réduisez le risque humain avant qu'il ne devienne une attaque » (titre actuel, abstrait).

## Blocs clés

| Section | Titre | Texte d'appui |
|---|---|---|
| Problème | Une formation annuelle ne change pas un réflexe. | Le module est fait une fois, puis oublié. Un taux de clic dit ce qui s'est passé un jour, pas qui progresse ni sur quoi. |
| Boucle | Humely ne s'arrête pas à une campagne. Il fait progresser. | Tester, comprendre, former, retester, mesurer : le programme repart tout seul. |
| Démo « clic » | Le moment du clic, c'est le meilleur moment pour apprendre. | Humely rejoue le message tel qu'il a été reçu et nomme les indices : où regarder, pourquoi c'est suspect, quel risque, quoi faire. |
| Simulations | Des scénarios que vos équipes croiseraient vraiment. | Dix scénarios par contexte métier, un éditeur visuel et la génération par IA. Votre propre piège, sans développeur. |
| Lisibilité | Des progrès, pas seulement des clics. | Compétences par thème, une action prioritaire avec la donnée qui la justifie. En dessous d'un seuil de personnes, rien n'est affiché. |
| Équipes | Une sensibilisation que vos équipes acceptent. | Un lien personnel au lieu d'un compte. Aucun historique de clics montré aux collaborateurs. Aucun palmarès individuel dans le pilotage du risque. |
| Prix | Un prix par collaborateur, affiché. | À partir de 2 € HT par collaborateur et par mois (minimum 39 € HT), 2 mois offerts en annuel. Montants provisoires : voir note. |
| CTA final | Voyez ce que vos équipes feraient vraiment. | 14 jours pour lancer une simulation, former et mesurer. |

**Note prix** : `lib/pricing.ts` indique que les montants sont **provisoires, non validés commercialement**. Les afficher sur l'accueil reste cohérent avec `/tarification` (déjà public), mais le propriétaire doit confirmer avant toute campagne. « À partir de 2 € » est exact pour Essentiel [V code].

## FAQ à fort enjeu (courte, sur l'accueil)

1. *Mes collaborateurs doivent-ils créer un compte ?* Non. (reprendre la réponse actuelle)
2. *Mes équipes vont-elles mal le vivre ?* Voir engagements ; la page post-simulation explique, elle ne sanctionne pas.
3. *Combien de temps pour lancer une première simulation ?* « Une trentaine de minutes » : **à chronométrer avant publication**, sinon retirer.
4. *Où sont hébergées mes données ?* **Réponse honnête actuelle : l'hébergeur de production n'est pas encore désigné** ; ne pas masquer. Dès qu'il est choisi, le dire en une ligne.
5. *Que se passe-t-il à la fin de l'essai ?* À vérifier dans `subscription-access.ts` avant d'écrire la réponse.

## Interdits

« Réduit le risque de X % », « utilisé par », « n°1 », « conforme NIS2 / RGPD » sans validation juridique, « unique », « hébergé en France », tout logo ou témoignage non réel.

## Textes à valider par le propriétaire avant publication

Prix mis en avant ; durée « une trentaine de minutes » ; mention « sans carte bancaire » ; réponse sur l'hébergement.
