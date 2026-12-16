#!/usr/bin/env bash
# Regenerates the Sentinel-only copy of api/test/smoke.mjs (two signups + testSentinel, never testBreachMonitoring) and runs it in the isolated env.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
R=$(cd "$HERE/../../.." && pwd)
A=${AUDIT_ENV_DIR:-/tmp/humely-audit-env}
mkdir -p "$A"
python3 - "$A" "$R" <<'PY'
import sys
src=open(sys.argv[2]+'/api/test/smoke.mjs').read()
start=src.index('\n',src.index("    const orgB = await signup('Owner B'"))+1
end=src.index('\n',src.index("    await testConfigurableObservationWindow(orgA);"))+1
out=src[:start]+"    await testSentinel(orgA, orgB);\n"+src[end:]
assert 'testBreachMonitoring(orgB);' not in out[out.index('async function main'):]
open(sys.argv[1]+'/smoke-sentinel.mjs','w').write(out)
PY
docker cp $A/smoke-sentinel.mjs humely-audit-api:/app/api/smoke-sentinel.mjs >/dev/null
docker exec -e API_URL=http://localhost:3001/api/v1 -e PUBLIC_BASE_URL=http://localhost:3001 -e SENTINEL_GRAPH_MOCK_URL=http://127.0.0.1:4611 humely-audit-api node /app/api/smoke-sentinel.mjs
