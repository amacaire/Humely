#!/bin/bash
# Arrête l'API et le web de développement en remontant leurs PID depuis les ports (jamais par pkill -f : règle du projet).
# Postgres et Redis (Docker) restent allumés ; pour les arrêter aussi : ./stop-dev.sh --all

set -u
cd "$(dirname "${BASH_SOURCE[0]}")"

# Le PID qui écoute sur un port, puis ses ancêtres tant qu'ils font partie du même outil de dev (npm, nest start --watch, next dev).
stop_port() {
  local port="$1" name="$2" pid
  pid=$(ss -ltnp "sport = :$port" 2>/dev/null | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2)
  if [ -z "$pid" ]; then echo "• $name : déjà arrêté"; return; fi
  local pids="$pid" parent
  parent=$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ')
  while [ -n "$parent" ] && [ "$parent" != "1" ] && ps -o args= -p "$parent" 2>/dev/null | grep -Eq 'nest start|npm .*(start:dev|run dev)|next dev|next-server|sh -c .*(nest|next)'; do
    pids="$pids $parent"
    parent=$(ps -o ppid= -p "$parent" 2>/dev/null | tr -d ' ')
  done
  # shellcheck disable=SC2086
  kill $pids 2>/dev/null && echo "• $name : arrêté (PID $pids)"
}

stop_port 3000 "Web"
stop_port 3001 "API"
stop_port 2525 "SMTP factice"
if [ "${1:-}" = "--all" ]; then docker compose stop postgres redis >/dev/null && echo "• Postgres et Redis : arrêtés"; fi
