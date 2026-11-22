#!/usr/bin/env bash
# Commit tout le travail en cours et le pousse sur GitHub (origin).
#
#   ./commit-all.sh                       # message par défaut (date + heure)
#   ./commit-all.sh "Message du commit"   # message personnalisé
#   ./commit-all.sh --dry-run             # montre ce qui serait committé, sans rien faire
#
# Règles de sécurité :
#   - respecte .gitignore (node_modules, .env, api/storage, ...) ;
#   - s'arrête si un fichier ressemblant à un secret est en attente (.env, *.pem, *.key, id_rsa...) ;
#   - s'arrête si HEAD est détaché ou si aucun remote « origin » n'existe ;
#   - ne réécrit jamais l'historique (pas de force-push).

set -euo pipefail

cd "$(dirname "$0")"

DRY_RUN=0
MESSAGE=""
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,12p' "$0"; exit 0 ;;
    *) MESSAGE="$arg" ;;
  esac
done

die() { echo "✗ $*" >&2; exit 1; }

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || die "pas un dépôt git."
git remote get-url origin >/dev/null 2>&1 || die "aucun remote « origin » configuré."

BRANCH="$(git branch --show-current)"
[ -n "$BRANCH" ] || die "HEAD détaché : placez-vous sur une branche avant de committer."

# Ajoute tout ce qui n'est pas ignoré (modifications, suppressions, nouveaux fichiers).
git add -A

if git diff --cached --quiet; then
  echo "Rien à committer : l'arbre de travail est propre."
  exit 0
fi

# Garde-fou : aucun fichier ressemblant à un secret ne doit partir sur GitHub.
SECRET_PATTERN='(^|/)(\.env($|\.(?!example$))|.*\.(pem|key|p12|pfx)$|id_rsa|id_ed25519|.*secret.*|credentials\.json)'
SUSPECTS="$(
  git diff --cached --name-only |
  grep -E "$SECRET_PATTERN" |
  grep -vE '(^|/)\.env\.example$' || true
)"
if [ -n "$SUSPECTS" ]; then
  git reset -q
  echo "✗ fichiers suspects en attente, commit annulé :" >&2
  echo "$SUSPECTS" >&2
  echo "Retirez-les du suivi (git rm --cached) ou ajoutez-les à .gitignore, puis relancez." >&2
  exit 1
fi

COUNT="$(git diff --cached --name-only | wc -l | tr -d ' ')"
echo "Branche : $BRANCH — $COUNT fichier(s) à committer :"
git diff --cached --stat | tail -n 1

if [ "$DRY_RUN" -eq 1 ]; then
  git reset -q
  echo "(simulation : rien n'a été committé ni poussé)"
  exit 0
fi

[ -n "$MESSAGE" ] || MESSAGE="Travail en cours — $(date '+%Y-%m-%d %H:%M')"

git commit -q -m "$MESSAGE" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
echo "✓ commit créé : $(git log -1 --format='%h %s')"

git push origin "$BRANCH"
echo "✓ poussé sur origin/$BRANCH"
