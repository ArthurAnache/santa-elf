#!/bin/bash
# Saves the secret currently on the clipboard into the 1Password Environment, then clears the clipboard.
# Usage: tools/setsecret.sh NAME EXPECTED_PREFIX   (e.g. XAI_API_KEY xai-   |   OPENAI_API_KEY sk-)
# The value is never printed.
cd "$(dirname "$0")/.."
NAME="$1"; PREFIX="$2"; ENV_ID="$(cat .envid)"
V="$(pbpaste | tr -d '[:space:]')"
case "$V" in "$PREFIX"*) ;; *) echo "❌ The clipboard does not hold a $NAME (expected it to start with $PREFIX). Nothing saved."; exit 1;; esac
if op environment secret list "$ENV_ID" 2>/dev/null | awk '{print $1}' | grep -qx "$NAME"; then
  op environment secret edit "$NAME" --value "$V" --environment "$ENV_ID" >/dev/null
else
  op environment secret create "$NAME" --value "$V" --environment "$ENV_ID" >/dev/null
fi && echo "🔑 $NAME saved in 1Password (${#V} characters)."
printf ' ' | pbcopy
