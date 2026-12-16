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

# SEC-10: encryption for the holder of a certificate whose private key never comes on this host. With BACKUP_ENCRYPTION_CERT (path to a PEM
# certificate), each dump is encrypted with OpenSSL CMS, AES-256-GCM (authenticated: an altered file is refused on decryption), and only the encrypted
# file is ever written. BACKUP_REQUIRE_ENCRYPTION=true refuses to write a plaintext dump when no certificate is configured.
# Decrypt elsewhere: openssl cms -decrypt -binary -inform DER -in <file>.sql.gz.cms -inkey <private key> -out <file>.sql.gz
CERT="${BACKUP_ENCRYPTION_CERT:-}"
if [ -n "$CERT" ]; then
  [ -r "$CERT" ] || { echo "BACKUP_ENCRYPTION_CERT is set but unreadable: $CERT. No backup written." >&2; exit 1; }
  openssl x509 -in "$CERT" -noout -checkend 0 >/dev/null 2>&1 || { echo "BACKUP_ENCRYPTION_CERT is not a valid, unexpired certificate. No backup written." >&2; exit 1; }
elif [ "${BACKUP_REQUIRE_ENCRYPTION:-false}" = "true" ]; then
  echo "BACKUP_REQUIRE_ENCRYPTION=true but no BACKUP_ENCRYPTION_CERT: refusing to write a plaintext backup." >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"
umask 077
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
dest="$BACKUP_DIR/humely-$timestamp.sql.gz"
if [ -n "$CERT" ]; then dest="$dest.cms"; fi
tmp="$dest.part"

protect() {
  if [ -n "$CERT" ]; then openssl cms -encrypt -binary -stream -outform DER -aes-256-gcm "$CERT"; else cat; fi
}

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
if run_pg_dump | gzip | protect > "$tmp"; then
  mv "$tmp" "$dest"
  echo "Backup written: $dest ($(du -h "$dest" | cut -f1))"
else
  rm -f "$tmp"
  echo "Backup FAILED — see error above. No file was written." >&2
  exit 1
fi

deleted=$(find "$BACKUP_DIR" -maxdepth 1 \( -name 'humely-*.sql.gz' -o -name 'humely-*.sql.gz.cms' \) -type f -mtime +"$RETENTION_DAYS" -print -delete)
if [ -n "$deleted" ]; then
  echo "Pruned backups older than $RETENTION_DAYS day(s):"
  echo "$deleted"
fi
