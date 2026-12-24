#!/bin/sh
# Checks a built image: sh test/image.sh <image> <docker network> <DATABASE_URL as seen from that network>
set -eu
image=$1 network=$2 database_url=$3

echo "1. runs as non-root"
user=$(docker run --rm --memory 256m "$image" id -u)
echo "uid $user"
[ "$user" != 0 ]

# The health routes need no token, so these addresses are never opened.
run_api() {
  docker run --memory 256m --network "$network" --env DATABASE_URL="$database_url" \
    --env OIDC_ISSUER=http://unused --env OIDC_JWKS_URI=http://unused --env OIDC_AUDIENCE=unused \
    --env PUBLIC_URL=http://unused --env SMTP_HOST=unused --env SMTP_PORT=25 --env MAIL_FROM=unused@unused \
    --env KEYCLOAK_ADMIN_URL=http://unused/admin/realms/unused --env KEYCLOAK_ADMIN_CLIENT_ID=unused \
    --env KEYCLOAK_ADMIN_CLIENT_SECRET=unused "$@"
}

echo "2. stops without DATABASE_URL and names it"
if output=$(docker run --rm --memory 256m "$image" 2>&1); then
  echo "it started"
  exit 1
fi
echo "$output" | grep DATABASE_URL

echo "3. runs the migrations"
docker run --rm --memory 512m --network "$network" --env DATABASE_URL="$database_url" \
  "$image" npx prisma migrate deploy

echo "4. answers the health routes"
container=$(run_api --detach "$image")
trap 'docker rm --force "$container" >/dev/null' EXIT
for path in live ready; do
  docker exec "$container" node -e '
    const url = "http://127.0.0.1:3000/api/health/" + process.argv[1];
    for (let left = 30; ; left--) {
      try {
        const response = await fetch(url);
        console.log(url, response.status, await response.text());
        process.exit(response.ok ? 0 : 1);
      } catch (error) {
        if (left === 0) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }' --input-type=module "$path"
done
echo "image ok"
