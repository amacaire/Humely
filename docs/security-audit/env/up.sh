#!/usr/bin/env bash
# Isolated, throw-away environment for the Sentinel audit. Nothing here touches the production API, database, Redis or api/dist:
#  - own docker network, own Postgres (no published port), API published on 127.0.0.1 only;
#  - repository mounted read-only, production api/.env masked by an empty file, REDIS disabled, fake SMTP, fake Microsoft.
# The AD agent's built releases (agents/ad-agent/dist/releases, if built) and release public keys are mounted read-only: the API serves them as in production.
# Usage: up.sh <dist-dir>   (dist-dir: `npx tsc -p tsconfig.build.json --outDir <dir> --incremental false`, never api/dist)
#        CERT_MODE=1 up.sh <dist-dir>   Microsoft app authenticated by certificate, no secret; the stand-in verifies every assertion.
#        WORKER_MODE=1 up.sh <dist-dir> A throw-away Redis; the API only enqueues (SENTINEL_WORKER=external) and a separate process runs Sentinel's jobs.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
A=${AUDIT_ENV_DIR:-/tmp/humely-audit-env}
mkdir -p "$A" && cp "$HERE/smtp-sink.mjs" "$A/"
if [ "${CERT_MODE:-0}" = 1 ] && [ ! -f "$A/cert/cert.pem" ]; then mkdir -p "$A/cert" && openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=humely-audit -keyout "$A/cert/key.pem" -out "$A/cert/cert.pem" 2>/dev/null; fi
CERT_ENV=''; MOCK_ENV=''
if [ "${CERT_MODE:-0}" = 1 ]; then CERT_ENV='-e SENTINEL_MICROSOFT_CERTIFICATE_PATH=/audit/cert/cert.pem -e SENTINEL_MICROSOFT_PRIVATE_KEY_PATH=/audit/cert/key.pem'; MOCK_ENV='-e MOCK_CLIENT_CERT=/audit/cert/cert.pem'; fi
DIST=${1:?dist dir}
R=$(cd "$HERE/../../.." && pwd)
NET=humely-audit-net
docker network inspect $NET >/dev/null 2>&1 || docker network create --internal $NET >/dev/null
docker rm -f humely-audit-api humely-audit-pg humely-audit-redis >/dev/null 2>&1 || true
REDIS_ENV='-e REDIS_ENABLED=false -e REDIS_URL='
if [ "${WORKER_MODE:-0}" = 1 ]; then
  docker network inspect humely-audit-net >/dev/null 2>&1 || docker network create --internal humely-audit-net >/dev/null
  docker run -d --name humely-audit-redis --network humely-audit-net redis:7-alpine >/dev/null
  REDIS_ENV='-e REDIS_URL=redis://humely-audit-redis:6379 -e SENTINEL_WORKER=external'
fi
rm -rf $A/public && cp -r $R/api/public $A/public
: > $A/empty.env
docker run -d --name humely-audit-pg --network $NET -e POSTGRES_PASSWORD=audit -e POSTGRES_DB=audit postgres:16-alpine >/dev/null
for i in $(seq 1 60); do docker exec humely-audit-pg pg_isready -U postgres -d audit >/dev/null 2>&1 && break; sleep 1; done
# --internal network: no route to the Internet from the API container (nothing can reach a real service by mistake).
# The published port needs a non-internal network, so the API joins a second, ordinary bridge on loopback only.
docker network inspect humely-audit-pub >/dev/null 2>&1 || docker network create humely-audit-pub >/dev/null
docker run -d --name humely-audit-api --network $NET \
  -v $R/node_modules:/app/node_modules:ro -v $R/api/node_modules:/app/api/node_modules:ro \
  -v $R/api/drizzle:/app/api/drizzle:ro -v $R/api/drizzle.config.ts:/app/api/drizzle.config.ts:ro -v $R/api/src:/app/api/src:ro \
  -v $R/api/package.json:/app/api/package.json:ro -v $R/api/tsconfig.json:/app/api/tsconfig.json:ro -v $R/api/test:/app/api/test:ro \
  -v $DIST:/app/api/dist:ro -v $A/public:/app/api/public -v $A/empty.env:/app/api/.env:ro -v $A:/audit:ro \
  $( [ -d $R/agents/ad-agent/dist/releases ] && echo "-v $R/agents/ad-agent/dist/releases:/app/agents/ad-agent/dist/releases:ro" ) -v $R/agents/ad-agent/release:/app/agents/ad-agent/release:ro \
  -w /app/api -p 127.0.0.1:3901:3001 \
  -e NODE_ENV=development -e PORT=3001 -e DATABASE_URL=postgresql://postgres:audit@humely-audit-pg:5432/audit \
  -e DOTENV_CONFIG_PATH=/dev/null $REDIS_ENV \
  -e AUTH_SECRET=audit-only-secret-0123456789abcdef0123456789abcdef -e SMTP_ENCRYPTION_KEY=audit-only-smtp-key-0123456789abcdef0123 \
  -e SMTP_HOST=127.0.0.1 -e SMTP_PORT=2525 -e TRACKING_MIN_HUMAN_CLICK_SECONDS=0 \
  -e API_URL=http://localhost:3001 -e APP_URL=http://localhost:3000 \
  -e SENTINEL_MICROSOFT_CLIENT_ID=00000000-0000-4000-8000-0000000000aa $( [ "${CERT_MODE:-0}" = 1 ] && echo "$CERT_ENV" || echo '-e SENTINEL_MICROSOFT_CLIENT_SECRET=audit-fake-secret' ) \
  -e SENTINEL_GRAPH_TEST_HOST=http://127.0.0.1:4611 \
  node:22-trixie-slim sleep infinity >/dev/null
docker network connect humely-audit-pub humely-audit-api
# drizzle-kit migrate runs every pending migration in ONE transaction, which a fresh database cannot pass (enum values used in the run that adds them):
# each file is applied on its own, in order.
docker cp $R/api/drizzle humely-audit-pg:/migrations >/dev/null
docker exec humely-audit-pg sh -c 'for f in $(ls /migrations/*.sql | sort); do psql -v ON_ERROR_STOP=1 -U postgres -d audit -q -f "$f" >/dev/null 2>/tmp/err || { echo "FAIL $f"; grep -v NOTICE /tmp/err | head -5; exit 1; }; done; echo "migrations applied"'
docker exec -d humely-audit-api sh -c 'node /audit/smtp-sink.mjs > /tmp/smtp.log 2>&1'
docker exec -d -e PORT=4611 $MOCK_ENV humely-audit-api sh -c 'node /app/api/test/mock-graph-server.mjs > /tmp/mock.log 2>&1'
docker exec -d -e OPENAI_API_KEY=sk-audit-dummy-not-a-key humely-audit-api sh -c 'node dist/main.js > /tmp/api.log 2>&1'
if [ "${WORKER_MODE:-0}" = 1 ]; then docker exec -d -e OPENAI_API_KEY=sk-audit-dummy-not-a-key humely-audit-api sh -c 'node --max-old-space-size=512 dist/sentinel/sentinel-worker.main.js > /tmp/worker.log 2>&1'; fi
for i in $(seq 1 90); do curl -s -o /dev/null http://127.0.0.1:3901/api/v1/health && break; sleep 1; done
echo "API up: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3901/api/v1/health)"
