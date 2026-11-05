---
name: resume-project
description: Reprend le projet dans une nouvelle conversation à partir de l'état sauvegardé.
disable-model-invocation: true
---

Reprends le projet avec le minimum de lecture. Ne modifie rien pendant cette commande.

1. Lis `docs/project/CURRENT_STATE.md`. Lis `CLAUDE.md` seulement s'il n'est pas déjà dans ton contexte.
2. Vérifie que cet état est encore vrai :
   ```bash
   find api/src api/drizzle web/src -type f -newer docs/project/CURRENT_STATE.md | head -20
   ls api/drizzle | grep -E '^[0-9]+_' | tail -1
   ss -ltn | grep -E ':(3000|3001|3002|2525) '
   ```
   Contrôle ensuite dans le code, par une recherche ciblée, un ou deux faits dont dépend la prochaine tâche. Si des fichiers sont plus récents que la sauvegarde, ou si un fait ne correspond plus, signale l'écart : le code fait foi.
3. Ne lis `FEATURES.md`, `ARCHITECTURE.md` ou `TECHNICAL_DECISIONS.md` que si la prochaine tâche l'exige. Pas d'exploration générale du dépôt, pas de lancement de tests.
4. Réponds en moins de 10 lignes :
   - la situation ;
   - les écarts constatés, s'il y en a ;
   - la prochaine tâche prioritaire ;
   - la proposition de la poursuivre directement.

Attends ensuite la réponse de l'utilisateur avant toute modification.
