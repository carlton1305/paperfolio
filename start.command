#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Install Node.js from https://nodejs.org first, then run this again."; read -r _; exit 1; }
(sleep 2; open http://localhost:3000) &
node server.js
