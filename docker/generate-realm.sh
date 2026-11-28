#!/bin/sh
# Render Keycloak realm JSON from template + env (used by Compose realm-render).
set -eu
cd "$(dirname "$0")/keycloak-export"
: "${SUCCESSHUB_OAUTH_CLIENT_SECRET:?SUCCESSHUB_OAUTH_CLIENT_SECRET is required}"
: "${SUCCESSHUB_KEYCLOAK_ADMIN_CLIENT_SECRET:?SUCCESSHUB_KEYCLOAK_ADMIN_CLIENT_SECRET is required}"
: "${SEED_USER_PASSWORD:?SEED_USER_PASSWORD is required}"
if ! command -v envsubst >/dev/null 2>&1; then
  apk add --no-cache gettext >/dev/null
fi
envsubst '${SUCCESSHUB_OAUTH_CLIENT_SECRET} ${SUCCESSHUB_KEYCLOAK_ADMIN_CLIENT_SECRET} ${SEED_USER_PASSWORD}' \
  < successhub-realm-realm.json.template \
  > successhub-realm-realm.json
echo "Wrote keycloak-export/successhub-realm-realm.json"
