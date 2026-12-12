#!/bin/bash
# Lance le Lutin avec les clés tirées de 1Password (jamais dans le code).
# ID de l'Environment dans .envid (pas un secret) ou dans LUTIN_ENV_ID.
cd "$(dirname "$0")"
ENV_ID="${LUTIN_ENV_ID:-$(cat .envid 2>/dev/null)}"
if [ -z "$ENV_ID" ]; then
  echo "⚠️  Pas d'Environment 1Password : lancement en mode 100 % simulé."
  exec node server.mjs
fi
exec op run --environment "$ENV_ID" -- node server.mjs
