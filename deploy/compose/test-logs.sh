#!/bin/sh
# Checks that the gateway writes no search and no draft title into its log:
# sh deploy/compose/test-logs.sh
# With nothing behind it, every call is an error, and an error is what it writes down.
set -eu
folder=$(cd "$(dirname "$0")" && pwd)

gateway=$(docker run --detach --memory 64m --env API_UPSTREAM=127.0.0.1:9 --env WEB_UPSTREAM=127.0.0.1:9 \
  --volume "$folder/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2.11.9-alpine)
trap 'docker rm --force "$gateway" >/dev/null' EXIT
call() {
  docker exec "$gateway" wget -q -O /dev/null --header "Referer: http://localhost:8090/?q=from-the-page" \
    "http://127.0.0.1:8090$1" 2>&1 || true
}
for left in 5 4 3 2 1 0; do
  call /api/ready | grep -q 502 && break
  [ "$left" != 0 ] || { docker logs "$gateway"; exit 1; }
  sleep 1
done
call "/api/requests/similar?title=a-secret-draft"
call "/requests?q=a-secret-search"

log=$(docker logs "$gateway" 2>&1)
echo "1. the log has the paths"
echo "$log" | grep -o '"uri":"/api/requests/similar[^"]*"'
echo "2. and nothing behind the question mark"
if echo "$log" | grep -e a-secret -e from-the-page; then exit 1; fi
echo "logs ok"
