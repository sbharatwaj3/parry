#!/bin/sh
# Installs the global "parry" command. Run it from anywhere: sh /path/to/parry/install.sh
set -e
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Parry needs Node.js 20 or newer: https://nodejs.org"; exit 1; }
[ "$(node -p 'Number(process.versions.node.split(".")[0]) >= 20')" = true ] || { echo "Parry needs Node.js 20 or newer. You have $(node -v)."; exit 1; }
npm install --include=dev --no-audit --no-fund
npm run build
npm install -g . --no-audit --no-fund
echo
echo "Done. Type: parry"
