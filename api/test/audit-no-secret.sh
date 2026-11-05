#!/usr/bin/env bash
# Audit: no synthetic secret may appear anywhere persisted or logged.
# Usage: api/test/audit-no-secret.sh <marker-regex> [api-log] [web-log]
#   e.g. api/test/audit-no-secret.sh 'E2E-Library-|Lib-Secret-|Sup3r-Secret-' /tmp/api.log /tmp/web.log
set -u
MARKER="${1:?marker regex required}"; API_LOG="${2:-/tmp/api.log}"; WEB_LOG="${3:-/tmp/web.log}"
PG="${PG_CONTAINER:-phishaware-postgres}"
USER_="$(docker exec "$PG" printenv POSTGRES_USER)"; DB_="$(docker exec "$PG" printenv POSTGRES_DB)"
fail=0
hits=$(docker exec "$PG" pg_dump -U "$USER_" "$DB_" 2>/dev/null | grep -Ec "$MARKER"); echo "database dump : $hits hit(s)"; [ "$hits" -eq 0 ] || fail=1
for f in "$API_LOG" "$WEB_LOG"; do [ -f "$f" ] && { n=$(grep -Ec "$MARKER" "$f"); echo "$f : $n hit(s)"; [ "$n" -eq 0 ] || fail=1; }; done
[ "$fail" -eq 0 ] && echo "OK — no secret persisted or logged" || echo "FAIL — secret found"
exit "$fail"
