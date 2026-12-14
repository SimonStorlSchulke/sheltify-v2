#!/usr/bin/env bash
# Creates a backup of the sheltify database and the backend's uploads folder.
#
#   ./backup.sh                              backup of the installation this script is in
#   ./backup.sh user@server                  download a backup from the server, repository at ~/sheltify-v2
#   ./backup.sh user@server /path/to/repo    repository somewhere else on the server
#
# The server and path can also be set with SHELTIFY_SSH and SHELTIFY_DIR.
#
# The result is backups/sheltify-backup-<date>_<time>.tar in the current directory, containing
#   database.dump   the whole database (pg_dump custom format)
#   uploads/        the uploads folder of the backend
#
# Database credentials are read from sheltify-backend/.env. If the database runs in a docker
# container that publishes DB_PORT, pg_dump runs inside that container, otherwise the pg_dump
# of the machine is used (its major version must be at least the server's).
#
# Restore:
#   tar xf sheltify-backup-<...>.tar
#   pg_restore --clean --if-exists --no-owner -h <host> -p <port> -U <user> -d <database> database.dump
#     (or: docker exec -i <container> pg_restore --clean --if-exists --no-owner -U <user> -d <database> < database.dump)
#   cp -r uploads/. <repo>/sheltify-backend/uploads/

set -euo pipefail

usage() {
  sed -n '2,23p' "$0" | sed 's/^# \{0,1\}//'
}

case "${1:-}" in
  -h|--help) usage; exit 0 ;;
esac

SSH_TARGET="${1:-${SHELTIFY_SSH:-}}"
REMOTE_DIR="${2:-${SHELTIFY_DIR:-}}"

# Runs on the machine that holds the data: writes the backup as an uncompressed tar to stdout.
# Uploads are mostly webp/jpg and the dump is compressed already, so gzip would gain little.
read -r -d '' CREATE_BACKUP <<'EOF' || true
set -euo pipefail
cd "$1/sheltify-backend" || { echo "No sheltify-backend folder in $1" >&2; exit 1; }
[ -f .env ] || { echo "No .env in $(pwd)" >&2; exit 1; }
[ -d uploads ] || { echo "No uploads folder in $(pwd)" >&2; exit 1; }

env_value() {
  local value
  value="$(grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- | tr -d '\r')"
  value="${value%\"}"; value="${value#\"}"
  value="${value%\'}"; value="${value#\'}"
  printf '%s' "$value"
}

DB_HOST="$(env_value DB_HOST)"
DB_PORT="$(env_value DB_PORT)"
DB_NAME="$(env_value DB_NAME)"
DB_USER="$(env_value DB_USER)"
DB_PASSWORD="$(env_value DB_PASSWORD)"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

CONTAINER=""
if command -v docker >/dev/null 2>&1; then
  CONTAINER="$(docker ps --filter "publish=$DB_PORT" --format '{{.Names}}' 2>/dev/null | head -n 1 || true)"
fi

if [ -n "$CONTAINER" ]; then
  echo "Dumping database $DB_NAME from docker container $CONTAINER ..." >&2
  docker exec "$CONTAINER" pg_dump -U "$DB_USER" -Fc "$DB_NAME" > "$TMP/database.dump"
elif command -v pg_dump >/dev/null 2>&1; then
  echo "Dumping database $DB_NAME from $DB_HOST:$DB_PORT ..." >&2
  PGPASSWORD="$DB_PASSWORD" pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -Fc "$DB_NAME" > "$TMP/database.dump"
else
  echo "Neither a docker container publishing port $DB_PORT nor pg_dump found." >&2
  exit 1
fi

echo "Packing database dump and uploads ..." >&2
tar cf - -C "$TMP" database.dump -C "$(pwd)" uploads
EOF

mkdir -p backups
NAME="sheltify-backup-$(date +%Y-%m-%d_%H%M%S).tar"
OUT="backups/$NAME"
PART="$OUT.part"
trap 'rm -f "$PART"' EXIT

if [ -n "$SSH_TARGET" ]; then
  echo "Creating backup on $SSH_TARGET ..."
  # bash -s reads the script from stdin. The default path stays unquoted so the remote shell expands ~.
  if [ -n "$REMOTE_DIR" ]; then
    REMOTE_ARG="$(printf '%q' "$REMOTE_DIR")"
  else
    REMOTE_ARG='~/sheltify-v2'
  fi
  ssh "$SSH_TARGET" "bash -s -- $REMOTE_ARG" <<< "$CREATE_BACKUP" > "$PART"
else
  REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
  echo "Creating backup of $REPO_DIR ..."
  bash -c "$CREATE_BACKUP" bash "$REPO_DIR" > "$PART"
fi

tar tf "$PART" database.dump >/dev/null 2>&1 || { echo "Backup is incomplete." >&2; exit 1; }
mv "$PART" "$OUT"
echo "Backup written to $OUT ($(du -h "$OUT" | cut -f1))."
