#!/bin/sh
# Runs once, when the data volume is empty. One login role per program, neither is a superuser.
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v app_password="$APP_DB_PASSWORD" \
  -v keycloak_password="$KEYCLOAK_DB_PASSWORD" <<'SQL'
CREATE ROLE feedbackhub LOGIN PASSWORD :'app_password';
CREATE ROLE keycloak LOGIN PASSWORD :'keycloak_password';

CREATE DATABASE feedbackhub OWNER feedbackhub;
CREATE DATABASE feedbackhub_test OWNER feedbackhub;
-- Only for "prisma migrate dev": it replays all migrations here to find what changed.
CREATE DATABASE feedbackhub_shadow OWNER feedbackhub;
CREATE DATABASE keycloak OWNER keycloak;

-- By default every role may connect to every database.
REVOKE CONNECT ON DATABASE feedbackhub, feedbackhub_test, feedbackhub_shadow, keycloak FROM PUBLIC;
SQL
