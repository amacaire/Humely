# Humely

SaaS B2B de sensibilisation au phishing pour TPE/PME : simuler → mesurer le risque humain → former → retester. L'ancien nom, PhishAware, subsiste dans le README et l'infra Docker.

**Stack :** monorepo npm. `web/` Next.js 16, React 19, Tailwind 4. `api/` NestJS 12, Drizzle, Postgres, BullMQ/Redis. Tout est dans un seul `AppModule` plat, un dossier par domaine dans `api/src/`.

**Répondre en français.** Code et commentaires en anglais, textes d'interface en français.

## Mémoire du projet

Lire seulement ce dont la tâche a besoin, dans `docs/project/` :

| Fichier | Quand le lire |
|---|---|
| `CURRENT_STATE.md` | Reprise du travail, ou question sur « où on en est » |
| `ARCHITECTURE.md` | Tâche touchant plusieurs domaines ; il renvoie vers les docs détaillées de `docs/` |
| `FEATURES.md` | Question sur ce qui existe ou reste à faire |
| `TECHNICAL_DECISIONS.md` | Avant de changer une règle métier ou un choix de structure |

- `/resume-project` reprend le travail, `/save-context` le sauvegarde avant de fermer.
- La mémoire raconte l'historique, le code fait foi sur l'état réel. En cas de contradiction, vérifier le code, puis corriger la mémoire.
- Ne pas redemander une information déjà documentée.
- Ne pas relire un fichier déjà compris ni restituer longuement le contexte. Réponses opérationnelles et concises.
- Mettre à jour la mémoire quand une information durable change.

## Commandes

```bash
docker compose up -d postgres redis
SMTP_HOST=127.0.0.1 SMTP_PORT=2525 npm --prefix api run start:dev   # :3001, SMTP factice obligatoire
npm --prefix web run dev                                            # :3000
npm --prefix api test ; npm --prefix web test                       # Jest ; Vitest
npm --prefix api run lint ; npm --prefix web run lint               # oxlint ; eslint
cd api && npx tsc --noEmit -p tsconfig.build.json                   # types API
cd api && npx drizzle-kit generate --name x && npx drizzle-kit migrate
```

Console d'administration : `docker compose --profile admin up -d --build admin-web` (:3002, image à reconstruire pour voir les changements).

## Sécurité : à respecter sans exception

- Vérifier uniquement sur la base de dev, avec des organisations jetables, des adresses `@example.com` et le SMTP factice. Supprimer les données de test dans un `finally`.
- Ne jamais activer la surveillance d'exposition (HackMyIP) ; exclure `testBreachMonitoring` du smoke.
- Ne jamais déclencher de vraie simulation ni de vrai envoi.
- Ne pas changer l'organisation courante de clara@humely.io ; ne pas toucher aux anciennes organisations de test.
- Ne jamais afficher un secret ni modifier un fichier `.env` sans demande explicite.
- `rm` uniquement avec des chemins absolus écrits en toutes lettres, sans glob.
- Arrêter l'API en remontant ses PID depuis `ss -ltnp` (`nest start --watch` compris), jamais avec `pkill -f`.
- Ne committer que sur demande.

## Qualité

- Respecter l'architecture existante ; ne pas réécrire ce qui fonctionne ni toucher aux fichiers hors sujet.
- Une tâche n'est terminée qu'une fois vérifiée. Ne rapporter que les vérifications réellement exécutées, échecs compris.
- Avant de déclarer un test périmé, vérifier d'abord si le code est en faute.
- Multi-tenant : l'`organization_id` vient toujours du JWT ou du jeton, jamais du client.
