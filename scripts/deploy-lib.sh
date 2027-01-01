# Shared helpers for scripts/deploy.sh and scripts/rollback.sh. Sourced, not executed.
# Runs on the server from the repo root.

IMAGE=website_builder-nuxt-app   # compose default: <project>-<service>
SERVICE=nuxt-app
PORT=9001
DB_CONTAINER=shared-postgres
STATE_DIR=.deploy                 # gitignored: lock, current sha, history, DB backups
HISTORY="$STATE_DIR/history"      # one line per successful deploy: <sha> <iso-date> <branch>
CURRENT="$STATE_DIR/current"      # sha of the image that is running
KEEP_IMAGES=5
KEEP_BACKUPS=10

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

init_state() {
  umask 077
  mkdir -p "$STATE_DIR/backups"
  exec 9>"$STATE_DIR/lock"
  flock -n 9 || die "another deploy or rollback is running"
}

# Sha of the running image. Falls back to HEAD on the first run, before .deploy/ exists.
running_sha() {
  if [[ -s "$CURRENT" ]]; then cat "$CURRENT"; else git rev-parse --short HEAD; fi
}

# Read KEY from .env without sourcing it (values may contain shell metacharacters).
env_value() {
  local v
  v=$(grep -E "^$1=" .env | tail -n1 | cut -d= -f2-) || die "$1 missing from .env"
  v=${v%\"}; v=${v#\"}; v=${v%\'}; v=${v#\'}
  printf '%s' "$v"
}

# App is up when / answers 2xx/3xx (unauthenticated / redirects to login).
health_check() {
  local code=""
  for _ in $(seq 1 30); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$PORT/" || true)
    if [[ "$code" =~ ^[23] ]]; then
      log "health ok (HTTP $code)"
      return 0
    fi
    sleep 2
  done
  log "health check failed after 60s (last HTTP ${code:-none})"
  return 1
}

# Point :latest at the image built from <sha> and recreate the container. No rebuild.
switch_to() {
  docker image inspect "$IMAGE:$1" >/dev/null 2>&1 || die "no image $IMAGE:$1 (see: scripts/rollback.sh --list)"
  docker tag "$IMAGE:$1" "$IMAGE:latest"
  docker compose up -d --no-build "$SERVICE"
}

backup_db() {
  local file="$STATE_DIR/backups/$1_$(date +%Y%m%d-%H%M%S).sql.gz"
  log "backing up database to $file"
  PGPASSWORD=$(env_value DB_PASSWORD) docker exec -e PGPASSWORD "$DB_CONTAINER" \
    pg_dump -U "$(env_value DB_USERNAME)" -d "$(env_value DB_DATABASE)" --clean --if-exists --no-owner \
    | gzip >"$file"
  [[ $(gzip -cd "$file" | head -c 1 | wc -c) -eq 1 ]] || die "database backup is empty: $file"
}

# Keep images for the last KEEP_IMAGES deploys and the newest KEEP_BACKUPS dumps.
prune() {
  local keep tag
  keep=$(tail -n "$KEEP_IMAGES" "$HISTORY" | awk '{print $1}')
  for tag in $(docker image ls "$IMAGE" --format '{{.Tag}}'); do
    [[ "$tag" == latest ]] && continue
    grep -qx "$tag" <<<"$keep" || docker rmi "$IMAGE:$tag" >/dev/null || true
  done
  ls -1t "$STATE_DIR"/backups/*.sql.gz 2>/dev/null | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f
}
