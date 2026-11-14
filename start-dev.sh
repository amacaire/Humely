#!/bin/bash
# Lance l'environnement de développement Humely : Postgres + Redis (Docker), SMTP factice (:2525), API (:3001) et web (:3000).
# Idempotent : ne relance que ce qui est arrêté. Les journaux vont dans /tmp/humely-*.log. Arrêt : ./stop-dev.sh

set -u
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

listening() { ss -ltn "sport = :$1" 2>/dev/null | grep -q LISTEN; }
wait_port() {
  local port="$1" name="$2" tries=0
  until listening "$port"; do
    tries=$((tries + 1))
    if [ "$tries" -gt 120 ]; then echo "   ✗ $name ne répond pas sur :$port — voir /tmp/humely-*.log"; return 1; fi
    sleep 2
  done
  echo "   ✓ $name sur :$port"
}

echo "Humely — démarrage du développement"

echo "• Postgres et Redis"
docker compose up -d postgres redis >/dev/null

echo "• SMTP factice (rien n'est jamais envoyé)"
if ! listening 2525; then nohup node /home/amacaire/dev-tools/fake-smtp.mjs >/tmp/humely-smtp.log 2>&1 & fi
wait_port 2525 "SMTP factice" || exit 1

echo "• API"
if ! listening 3001; then SMTP_HOST=127.0.0.1 SMTP_PORT=2525 nohup npm --prefix api run start:dev >/tmp/humely-api.log 2>&1 & fi
wait_port 3001 "API" || exit 1

echo "• Web"
if ! listening 3000; then nohup npm --prefix web run dev >/tmp/humely-web.log 2>&1 & fi
wait_port 3000 "Web" || exit 1

echo
echo "Prêt :  http://localhost:3000   (API : http://localhost:3001)"
echo "Journaux : tail -f /tmp/humely-api.log /tmp/humely-web.log"
