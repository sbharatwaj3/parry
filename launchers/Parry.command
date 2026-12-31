#!/bin/sh
# Double-click on a Mac.
cd "$(dirname "$0")/.." || exit 1
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
if ! command -v node >/dev/null 2>&1; then
  echo "Parry needs Node.js 20 or newer: https://nodejs.org"
  printf 'Press Enter to close. '
  read -r _
  exit 1
fi
exec node bin/parry.mjs
