#!/usr/bin/env bash
set -eu
export CAMOFOX_ACCESS_KEY="$(openssl rand -hex 32)"
test -n "$CAMOFOX_ACCESS_KEY"
container=$(docker run --rm -d --network none --shm-size=1g \
 -e CAMOFOX_ACCESS_KEY -e CAMOFOX_CRASH_REPORT_ENABLED=false \
 -e CAMOFOX_UPLOADS_DIR=/tmp/studio-upload "${CAMOFOX_TEST_IMAGE:-ghcr.io/jo-inc/camofox-browser:1.20.0}")
trap 'docker stop -t 3 "$container" >/dev/null' EXIT
docker exec "$container" mkdir -p /tmp/tests /tmp/worker/camofox
docker exec -i "$container" sh -c "cat > /tmp/worker/camofox/client.ts" < worker/camofox/client.ts
docker exec -i "$container" sh -c "cat > /tmp/tests/camofox.mts" < tests/camofox.mts
docker exec "$container" node --experimental-strip-types /tmp/tests/camofox.mts
