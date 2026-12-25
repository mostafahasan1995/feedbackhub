#!/bin/sh
# Checks a built image: sh test/image.sh <image>
set -eu
image=$1

echo "1. runs as non-root"
user=$(docker run --rm --memory 64m "$image" id -u)
echo "uid $user"
[ "$user" != 0 ]

# With a read-only file system, as in Kubernetes later. nginx needs only /tmp.
container=$(docker run --detach --memory 64m --read-only --tmpfs /tmp "$image")
trap 'docker rm --force "$container" >/dev/null' EXIT
for left in 5 4 3 2 1 0; do
  docker exec "$container" wget -q -O /dev/null http://127.0.0.1:8080/ 2>/dev/null && break
  [ "$left" != 0 ] || { docker logs "$container"; exit 1; }
  sleep 1
done
body() { docker exec "$container" wget -q -O - "http://127.0.0.1:8080$1"; }
headers() { docker exec "$container" wget -S -O /dev/null "http://127.0.0.1:8080$1" 2>&1 || true; }
expect() { headers "$1" | grep -i "$2" || { echo "$1 has no: $2"; exit 1; }; }

echo "2. a deep link returns the app"
expect /requests/x "HTTP/1.1 200"
body /requests/x | grep "<app-root>"

echo "3. a missing file is a 404, not the app"
expect /main-ABCDEFGH.js "HTTP/1.1 404"

echo "4. hashed files are cached for a year, the page is not"
script=$(body / | grep -o 'main-[A-Z0-9]*\.js')
expect "/$script" "Cache-Control: public, max-age=31536000, immutable"
expect / "Cache-Control: no-cache"
expect /requests/x "Cache-Control: no-cache"

echo "5. security headers on the page and on a file"
for path in / "/$script"; do
  expect "$path" "Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self';"
  expect "$path" "X-Content-Type-Options: nosniff"
  expect "$path" "Referrer-Policy: same-origin"
done

echo "6. both themes are still in the built stylesheet"
body "/$(body / | grep -o 'styles-[A-Z0-9]*\.css')" | grep -o -e '--paper:light-dark([^;]*'

echo "7. the page loads the script that sets the theme before the first paint"
body / | grep '<script src="theme-init.js"></script>'
expect /theme-init.js "HTTP/1.1 200"
body /theme-init.js | grep "feedbackhub.appearance"

echo "8. the log has the path, and nothing of a search"
docker exec "$container" wget -q -O /dev/null --header "Referer: http://x/?q=from-the-page" "http://127.0.0.1:8080/requests?q=a-secret-search"
log=$(docker logs "$container" 2>&1)
echo "$log" | grep '"GET /requests HTTP/1.1" 200'
if echo "$log" | grep -e a-secret -e from-the-page; then exit 1; fi
echo "9. text files are compressed, also behind a gateway, which adds the header Via"
for path in / "/$script" "/$(body / | grep -o 'styles-[A-Z0-9]*\.css')"; do
  docker exec "$container" wget -S -O /dev/null --header "Accept-Encoding: gzip" --header "Via: 1.1 Caddy" \
    "http://127.0.0.1:8080$path" 2>&1 | grep "Content-Encoding: gzip" || { echo "$path is not compressed"; exit 1; }
done
echo "image ok"
