#!/usr/bin/env bash
set -euo pipefail

# Restores a backup produced by backup-db.sh into the database named by DATABASE_URL.
#
# DESTRUCTIVE: this replays every statement in the dump against whatever DATABASE_URL points at. Point it
# at a throwaway or freshly-created database when testing a restore — never at a live one, unless you mean
# to overwrite it. This is also the standard way to test that a backup is actually restorable, which an
# untested backup file is not a verified backup, just a file that might be one.
#
# Usage: DATABASE_URL=postgresql://... ./restore-db.sh path/to/humely-20260101T000000Z.sql.gz

: "${DATABASE_URL:?DATABASE_URL must be set (the target to restore into)}"
file="${1:?Usage: restore-db.sh <path-to-dump.sql.gz>}"
[ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }

DOCKER_POSTGRES_CONTAINER="${DOCKER_POSTGRES_CONTAINER:-phishaware-postgres}"

run_psql() {
  if command -v psql >/dev/null 2>&1; then
    psql "$DATABASE_URL"
  elif command -v docker >/dev/null 2>&1 && docker exec "$DOCKER_POSTGRES_CONTAINER" true >/dev/null 2>&1; then
    docker exec -i "$DOCKER_POSTGRES_CONTAINER" psql "$DATABASE_URL"
  else
    echo "psql not found on PATH, and no reachable Docker container named '$DOCKER_POSTGRES_CONTAINER'." >&2
    return 1
  fi
}

gunzip -c "$file" | run_psql
echo "Restore finished from: $file"
