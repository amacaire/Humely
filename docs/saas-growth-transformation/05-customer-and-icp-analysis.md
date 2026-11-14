# 05 · Clients, ICP et jobs-to-be-done

Sources : positionnement déjà documenté dans `CLAUDE.md` et sur le site actuel [D] ; recherche concurrentielle [R] (voir 07). **Aucune interview client ni donnée d'usage n'existe dans le dépôt** : tout ce qui suit sur les motivations est [H] et doit être validé (FEATURES.md prévoit déjà « 3 à 5 RSSI »).

## ICP principal : dirigeant ou responsable IT d'une PME de 20 à 250 personnes, sans équipe sécurité

| Dimension | Hypothèse [H] |
|---|---|
| Rôle décideur | Dirigeant, DAF, DSI/responsable IT « à tout faire », parfois DRH |
| Déclencheur | Incident ou quasi-incident (faux virement, compte messagerie piraté), exigence d'un client / assureur / appel d'offres, obligation de sensibilisation (NIS2 pour les entités concernées) |
| Contrainte | Pas de temps, pas de budget pour un outil à plusieurs milliers d'euros, peur de braquer les salariés |
| Critère de choix | Démarrer en un après-midi, ne rien administrer, prix lisible, preuve qu'on a agi |
| Alternatives | Rien, une formation annuelle en e-learning, un prestataire ponctuel, KnowBe4 / Phished (trop larges), acteurs français (Arsen, Riot, BlueSecure…), outil offert par l'assureur (ex. Stoïk [R]) |
| Objections probables | « Où sont mes données ? », « Mes salariés vont mal le vivre », « Est-ce que ça marche vraiment ? », « Combien ça coûte vraiment ? », « Et si ça se plante ? » |

Adéquation produit [C/D] : tarif au poste avec minimum, essai 14 jours, aucune administration de comptes salariés, programmes automatiques. C'est l'ICP où la proposition « tourne toute seule » a le plus de valeur.

## ICP secondaire A : RSSI / DSI d'une ETI ou d'une PME structurée

Veut des preuves de progression et des priorités, pas des taux de clic. Besoin de rendre compte à une direction non technique. Est sensible à la confidentialité (seuil de groupe, pas de palmarès nominatif). Attend des garanties formelles (hébergement, DPA, certifications) que le produit **ne peut pas encore afficher** (03).

## ICP secondaire B : cabinets, ESN, consultants et MSP

Gèrent 10 à 50 clients. Veulent un compte, des rapports consolidés, leur propre marque. La page `/partenaire` existe mais dit « pas encore un tarif public » et ne mentionne ni la marque du cabinet, ni le rapport consolidé, ni les actions groupées, alors que ces capacités sont **construites** [D]. Segment à fort effet de levier (un cabinet = N organisations) mais à vendre par la conversation, pas par l'inscription libre.

## Rôles utilisateurs dans le produit [C]

`OWNER`, `ADMIN`, `ANALYST`, rôles personnalisés ; salariés **sans compte** (jetons) ; staff de plateforme (console).

## Jobs to be done

| Type | Job | Preuve produit |
|---|---|---|
| Fonctionnel | « Savoir si mes équipes tomberaient dans un vrai piège » | Simulation |
| Fonctionnel | « Faire progresser ceux qui en ont besoin, sans courir après eux » | Programmes automatiques |
| Fonctionnel | « Rendre compte d'un état et d'une progression à ma direction / mon client / mon assureur » | Rapports, compétences, certificats |
| Émotionnel | « Ne pas être celui qui a laissé passer l'attaque » | Boucle + rapports |
| Émotionnel | « Que mes collègues ne me détestent pas pour ça » | Pédagogie sans reproche, pas d'historique visible |
| Social | « Montrer à un client, un auditeur ou un assureur qu'on prend le sujet au sérieux » | Certificats, journal d'actions, rapports PDF |
| Social (cabinet) | « Offrir un service récurrent et rentable à mes clients sous ma marque » | Portefeuille, white label |

## Raisons d'acheter / de ne pas acheter [H]

| Pour | Contre |
|---|---|
| Rien à administrer ; essai de 14 jours ; prix par poste lisible ; ton bienveillant ; produit construit pour la PME | Jeune marque sans preuve sociale ; pas de certification affichée ; hébergement non défini ; grille d'offre incohérente avec les droits réels ; pas de client référence |
