#!/usr/bin/env bash
# Switch the running app back to an earlier image. No rebuild, takes seconds.
# The database is NOT restored automatically; the script prints the restore command for the matching backup.
#
# Usage (on the server):
#   scripts/rollback.sh            go back one deploy (run again to go further back)
#   scripts/rollback.sh <sha>      go to a specific deployed commit
#   scripts/rollback.sh --list     show deploy history, available images and DB backups
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/deploy-lib.sh
source scripts/deploy-lib.sh

init_state
[[ -s "$HISTORY" ]] || die "no deploy history in $HISTORY; nothing to roll back to"
current=$(running_sha)

if [[ "${1:-}" == "--list" ]]; then
  echo "running: $current"
  echo "--- deploy history (oldest first)"; cat "$HISTORY"
  echo "--- images"; docker image ls "$IMAGE" --format '{{.Tag}}\t{{.CreatedSince}}'
  echo "--- database backups"; ls -1t "$STATE_DIR"/backups/ 2>/dev/null || true
  exit 0
fi

target=${1:-}
if [[ -z "$target" ]]; then
  # The deploy just before the latest history entry for the running sha.
  target=$(awk -v cur="$current" '{s[NR]=$1; if ($1 == cur) i=NR} END {if (i > 1) print s[i-1]}' "$HISTORY")
  [[ -n "$target" ]] || die "no earlier deploy than $current in history"
fi
[[ "$target" != "$current" ]] || die "$target is already running"

log "rolling back: $current -> $target"
switch_to "$target"
health_check || die "$target is unhealthy after rollback; check: docker compose logs --tail=200 $SERVICE"
echo "$target" >"$CURRENT"
git checkout --quiet "$target"   # keep the source in step with the running image (detached HEAD)

backup=$(ls -1t "$STATE_DIR"/backups/"${target}"_*.sql.gz 2>/dev/null | head -n1 || true)
log "rolled back to $target. Next deploy: scripts/deploy.sh [branch]"
if [[ -n "$backup" ]]; then
  cat <<EOF
If the failed release changed data, restore the database taken just before it (overwrites current data):
  gunzip -c $backup | docker exec -i $DB_CONTAINER psql -U \$DB_USERNAME -d $(env_value DB_DATABASE)
EOF
fi
