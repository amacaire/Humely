#!/usr/bin/env bash
# Removes the throw-away audit environment (containers and networks). Touches nothing else.
docker rm -f humely-audit-api humely-audit-pg humely-audit-redis >/dev/null 2>&1
docker network rm humely-audit-pub humely-audit-net >/dev/null 2>&1
echo removed
