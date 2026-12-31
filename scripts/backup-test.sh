#!/usr/bin/env bash
# Wyłącznie własny projekt, bez sieci, portów, .env i danych z repozytorium.
set -euo pipefail
umask 077
script=$(realpath "$(dirname "$0")/backup.py")
work=$(mktemp -d)
cd "$work"
unset COMPOSE_FILE COMPOSE_PROJECT_NAME COMPOSE_ENV_FILES
export COMPOSE_PROJECT_NAME=backup_test_$(openssl rand -hex 12)
cat > compose.yaml <<'YAML'
services:
  postgres:
    image: pgvector/pgvector:pg16
    network_mode: none
    environment:
      POSTGRES_DB: test
      POSTGRES_USER: synthetic
      POSTGRES_HOST_AUTH_METHOD: trust
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "synthetic", "-d", "test"]
      interval: 1s
      retries: 20
  web:
    image: pgvector/pgvector:pg16
    network_mode: none
    command: ["sleep", "infinity"]
    stop_signal: SIGTERM
    stop_grace_period: 1s
    volumes: [media:/app/storage]
volumes:
  media:
YAML
cleanup() {
  docker compose down --volumes || exit 1
  cd /
  find "$work" -depth -delete
}
trap cleanup EXIT
docker compose up --wait --pull never
pg() { docker compose exec -T postgres "$@" -U synthetic -d test; }
web() { docker compose exec -T web "$@"; }
web mkdir -p /app/storage/media/processed
web sh -c 'printf synthetic > /app/storage/media/processed/sample.jpg'
pg psql -v ON_ERROR_STOP=1 <<'SQL'
create table project_photos(file_path text, sha256 text);
insert into project_photos values ('sample.jpg',encode(sha256('synthetic'),'hex'));
SQL
mkdir backups
export BACKUP_DIR="$work/backups"
python3 "$script"
set -- backups/studio-*
[[ $# == 1 && -d $1 && $(stat -c %a "$1") == 700 ]]
first=$1
for f in "$first"/*; do [[ $(stat -c %a "$f") == 600 ]]; done
(cd "$first" && sha256sum --check SHA256SUMS)
[[ $(tar -xOf "$first/storage.tar" storage/media/processed/sample.jpg) == synthetic ]]
pg psql -c 'drop table project_photos'
pg pg_restore --exit-on-error < "$first/database.dump"
[[ $(pg psql -Atc 'select file_path from project_photos') == sample.jpg ]]
python3 "$script"
web sh -c 'printf damaged > /app/storage/media/processed/sample.jpg'
if python3 "$script"; then echo "Błąd: przyjęto uszkodzone zdjęcie"; exit 1; fi
set -- backups/studio-*
[[ $# == 2 ]]
(cd "$first" && sha256sum --check SHA256SUMS)
web sh -c 'printf synthetic > /app/storage/media/processed/sample.jpg'
if flock backups python3 "$script"; then echo "Błąd: brak blokady"; exit 1; fi
chmod 755 backups
if python3 "$script"; then echo "Błąd: przyjęto otwarty katalog"; exit 1; fi
echo 'OK: odtworzenie, uprawnienia, oddzielne kopie i wykrycie uszkodzenia'
