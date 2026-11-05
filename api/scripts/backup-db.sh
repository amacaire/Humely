#!/usr/bin/env bash
set -euo pipefail

# Dumps the Humely Postgres database to a timestamped, gzip-compressed file under BACKUP_DIR, then prunes
# dumps older than BACKUP_RETENTION_DAYS. Same thing api/src/backups/database-backup.service.ts runs on a
# daily cron inside the API process — this script exists so a backup can also be taken from outside the
# app (a system crontab, a one-off manual run before a risky migration, a separate ops host) without the
# API running at all.
#
# Needs DATABASE_URL in the environment (the same one the API reads from .env), and either `pg_dump` on
# PATH, or a reachable Docker container running Postgres (DOCKER_POSTGRES_CONTAINER, default
# "phishaware-postgres" — matches docker-compose.yml). See api/scripts/README-backups.md for how to
# schedule this and how to run a restore drill.

: "${DATABASE_URL:?DATABASE_URL must be set (same value the API uses)}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$SCRIPT_DIR/../backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
DOCKER_POSTGRES_CONTAINER="${DOCKER_POSTGRES_CONTAINER:-phishaware-postgres}"

mkdir -p "$BACKUP_DIR"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
dest="$BACKUP_DIR/humely-$timestamp.sql.gz"
tmp="$dest.part"

run_pg_dump() {
  if command -v pg_dump >/dev/null 2>&1; then
    pg_dump "$DATABASE_URL"
  elif command -v docker >/dev/null 2>&1 && docker exec "$DOCKER_POSTGRES_CONTAINER" true >/dev/null 2>&1; then
    docker exec "$DOCKER_POSTGRES_CONTAINER" pg_dump "$DATABASE_URL"
  else
    echo "pg_dump not found on PATH, and no reachable Docker container named '$DOCKER_POSTGRES_CONTAINER'." >&2
    echo "Install postgresql-client, or set DOCKER_POSTGRES_CONTAINER to the right container name." >&2
    return 1
  fi
}

# Written to a .part file first and only renamed into place on success, so a crashed or killed dump never
# leaves a truncated file masquerading as a complete backup.
if run_pg_dump | gzip > "$tmp"; then
  mv "$tmp" "$dest"
  echo "Backup written: $dest ($(du -h "$dest" | cut -f1))"
else
  rm -f "$tmp"
  echo "Backup FAILED — see error above. No file was written." >&2
  exit 1
fi

deleted=$(find "$BACKUP_DIR" -maxdepth 1 -name 'humely-*.sql.gz' -type f -mtime +"$RETENTION_DAYS" -print -delete)
if [ -n "$deleted" ]; then
  echo "Pruned backups older than $RETENTION_DAYS day(s):"
  echo "$deleted"
fi
