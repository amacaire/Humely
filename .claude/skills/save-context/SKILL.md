---
name: save-context
description: Sauvegarde l'état réel du projet dans la mémoire avant de fermer une conversation.
disable-model-invocation: true
---

Sauvegarde le contexte de cette session. Ne modifie **que** `docs/project/*`, `CLAUDE.md` et la mémoire automatique, jamais le code métier.

## 1. Établir les faits

```bash
find api/src api/test api/drizzle web/src docs integrations -type f -newer docs/project/CURRENT_STATE.md -not -path '*/node_modules/*' | head -60
git status --short | wc -l
```

Croise cette liste avec ce qui a réellement été fait dans la session. `git status` seul ne suffit pas : l'arbre contient beaucoup de changements anciens non commités. Un fichier listé que cette session n'a pas modifié peut venir de l'utilisateur ou d'une autre session : ne lui attribue rien sans l'avoir lu.

Réponds « Rien à sauvegarder », sans rien modifier, seulement si cette session n'a modifié aucun fichier et n'a produit ni décision ni constat durable. Toute modification de code faite dans la session, même petite, oblige à mettre à jour `CURRENT_STATE.md`.

## 2. Mettre à jour uniquement ce qui a changé

Lis chaque fichier avant de le modifier et utilise des modifications ciblées. Ne remplace jamais un fichier entier sans l'avoir lu. Conserve tout contenu que tu n'as pas de raison de retirer.

- **`docs/project/CURRENT_STATE.md` :** toujours, s'il y a eu du travail. Il décrit la situation, pas l'historique : remplace le passé dépassé, reste sous 60 lignes, mets la date à jour. La prochaine étape doit être concrète et exécutable.
- **`docs/project/FEATURES.md` :** seulement si un statut change. Pour marquer « terminé », il faut du code présent **et** une vérification réellement exécutée.
- **`docs/project/TECHNICAL_DECISIONS.md` :** seulement pour une décision durable, avec son contexte, sa justification et ses conséquences.
- **`docs/project/ARCHITECTURE.md` :** seulement si la structure a changé.
- **`CLAUDE.md` :** seulement pour une information générale durable. Il doit rester sous 60 lignes.
- **Mémoire automatique :** seulement pour une préférence de l'utilisateur, une correction de sa part ou une leçon non déductible du dépôt. Pas de doublon avec les fichiers ci-dessus. Mets à jour une mémoire existante plutôt que d'en créer une seconde.

## 3. Règles

- N'invente aucune tâche terminée ; ce qui n'a pas été vérifié est écrit comme non vérifié.
- N'écris jamais de secret, ni d'extrait de conversation.
- Ne committe pas.
- Note les problèmes non résolus et les vérifications sautées.

## 4. Réponse

Trois lignes au maximum : les fichiers mis à jour, puis la prochaine étape.
