#!/usr/bin/env bash
# Deploy the latest commit of a branch on the server.
#   1. back up the database
#   2. pull, build a new image tagged with the commit sha
#   3. restart and health-check; on failure switch back to the previous image automatically
#
# Usage (on the server, from anywhere): scripts/deploy.sh [branch]   default branch: superadmin
set -euo pipefail
cd "$(dirname "$0")/.."
# shellcheck source=scripts/deploy-lib.sh
source scripts/deploy-lib.sh

BRANCH=${1:-superadmin}

init_state
[[ -f .env ]] || die ".env missing"
[[ -z "$(git status --porcelain --untracked-files=no)" ]] || die "tracked files have local changes; commit or stash first"

running=$(running_sha)
# Keep the running image addressable by sha so it survives the rebuild of :latest.
docker image inspect "$IMAGE:$running" >/dev/null 2>&1 || docker tag "$IMAGE:latest" "$IMAGE:$running"
[[ -s "$HISTORY" ]] || echo "$running $(date -Iseconds) pre-script" >>"$HISTORY"

git fetch --quiet origin
git checkout --quiet "$BRANCH"
git pull --quiet --ff-only origin "$BRANCH"
new=$(git rev-parse --short HEAD)
if [[ "$new" == "$running" ]]; then
  log "already running $new; nothing to deploy"
  exit 0
fi
log "deploying $BRANCH: $running -> $new"

backup_db "$running"

if ! docker compose build "$SERVICE"; then
  git checkout --quiet "$running"
  die "build of $new failed; still running $running (source reset to $running)"
fi
docker tag "$IMAGE:latest" "$IMAGE:$new"

docker compose up -d --no-build "$SERVICE"
if health_check; then
  echo "$new" >"$CURRENT"
  echo "$new $(date -Iseconds) $BRANCH" >>"$HISTORY"
  prune
  log "deployed $new (previous: $running). Undo with: scripts/rollback.sh"
  exit 0
fi

log "rolling back to $running"
switch_to "$running"
git checkout --quiet "$running"
health_check || die "rollback to $running is also unhealthy; check: docker compose logs --tail=200 $SERVICE"
die "deploy of $new failed and was rolled back to $running. Logs: docker logs website_builder-$SERVICE-1"
