#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
work=$(mktemp -d /tmp/studio-restore.XXXXXXXXXX)
source_db=drill_$(openssl rand -hex 12)
target_db=drill_$(openssl rand -hex 12)
created=()

pg() {
  docker compose exec -T postgres sh -ec 'exec "$@" -U "$POSTGRES_USER"' sh "$@"
}
cleanup() {
  local result=$?
  for database in "${created[@]}"; do
    pg dropdb --maintenance-db=postgres "$database" || result=1
  done
  rm -rf -- "$work" || result=1
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

create_database() {
  pg createdb --maintenance-db=postgres --template=template0 "$1"
  created+=("$1")
  pg psql -X -q -v ON_ERROR_STOP=1 -d postgres -c "REVOKE ALL ON DATABASE $1 FROM PUBLIC"
}

DRILL_PASSWORD=$(openssl rand -hex 24)
export DRILL_PASSWORD
create_database "$source_db"
mkdir "$work/source" "$work/target"

node --env-file=.env --import tsx scripts/restore-check.ts seed "$source_db" "$work/source"
pg pg_dump -Fc -d "$source_db" > "$work/database.dump"
tar -C "$work/source" -cf "$work/storage.tar" storage

start=$(date +%s%3N)
create_database "$target_db"
pg pg_restore --exit-on-error --single-transaction -d "$target_db" < "$work/database.dump"
tar -C "$work/target" -xf "$work/storage.tar"
elapsed=$(( $(date +%s%3N) - start ))
node --env-file=.env --import tsx scripts/restore-check.ts verify "$target_db" "$work/target"
echo "Odtworzenie PostgreSQL i materiałów: ${elapsed} ms"
