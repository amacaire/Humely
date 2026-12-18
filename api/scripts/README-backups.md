# Sauvegardes de la base de données

## Ce qui existe

Une sauvegarde complète (`pg_dump` compressé en gzip) est prise automatiquement chaque jour à 3h du matin
par `DatabaseBackupService` (voir `api/src/backups/database-backup.service.ts`), tant que l'API tourne.
Les fichiers sont écrits dans `api/backups/` (jamais sous `api/public/`, jamais accessible par une URL web),
et conservés `BACKUP_RETENTION_DAYS` jours (30 par défaut) avant suppression automatique des plus anciens.

Une équipe Humely peut aussi :
- Déclencher une sauvegarde immédiate : `POST /api/v1/admin/backups` (réservé à l'équipe Humely).
- Lister les sauvegardes existantes : `GET /api/v1/admin/backups`.
- Télécharger une sauvegarde précise : `GET /api/v1/admin/backups/<nom-du-fichier>/download`.
- Lancer une sauvegarde manuelle depuis un terminal, sans que l'API ne tourne :
  ```bash
  DATABASE_URL=postgresql://... ./api/scripts/backup-db.sh
  ```

## Chiffrement (SEC-10)

Avec `BACKUP_ENCRYPTION_CERT` (chemin d'un certificat PEM), chaque sauvegarde est chiffrée pour le titulaire de ce certificat (OpenSSL CMS, AES-256-GCM) et écrite en `humely-<date>.sql.gz.cms` : la version en clair n'existe jamais sur le disque. La clé privée reste hors du serveur. `BACKUP_REQUIRE_ENCRYPTION=true` refuse d'écrire une sauvegarde en clair si aucun certificat n'est configuré. `scripts/encrypt-existing-backups.sh` chiffre les sauvegardes déjà écrites en clair. Création du certificat, activation et restauration : `docs/security-audit/ops/SEC-10-BACKUP-ENCRYPTION.md`.

## Décision à prendre avant la mise en production

Ce mécanisme suppose que l'API tourne en continu sur un hôte qui a accès à Postgres (directement, via
`pg_dump` installé, ou via Docker). **Si la base de production est un Postgres managé** (Supabase, Neon,
RDS, Render…), celui-ci propose presque toujours ses propres sauvegardes automatiques — dans ce cas :

- Soit désactiver ce mécanisme (`DATABASE_BACKUPS_ENABLED=false`) et s'appuyer uniquement sur les
  sauvegardes du fournisseur managé.
- Soit le garder activé en plus, comme une sauvegarde indépendante et portable (utile si l'on change de
  fournisseur un jour, ou si l'on veut un fichier qu'on peut inspecter soi-même).

Ne pas laisser cette décision implicite : elle doit être prise une fois l'hébergement de production choisi,
pas devinée.

## Tester une restauration (à faire avant d'accepter de vrais paiements)

Une sauvegarde jamais restaurée n'est pas une sauvegarde vérifiée, seulement un fichier qui pourrait l'être.

```bash
# 1. Créer une base de test, séparée de celle de développement ou de production.
createdb humely_restore_test   # ou via docker exec phishaware-postgres createdb -U postgres humely_restore_test

# 2. Restaurer une sauvegarde récente dans cette base de test.
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/humely_restore_test \
  ./api/scripts/restore-db.sh api/backups/humely-20260101T030000Z.sql.gz

# 3. Vérifier que les données attendues sont bien là (nombre d'organisations, d'employés, etc.).
psql postgresql://postgres:postgres@localhost:5432/humely_restore_test -c "select count(*) from organizations;"

# 4. Supprimer la base de test.
dropdb humely_restore_test
```

À refaire périodiquement (pas seulement une fois) : un format de sauvegarde qui devient incompatible après
une montée de version de Postgres, par exemple, ne se verrait jamais sans un test réel de restauration.
