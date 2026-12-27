#!/bin/sh
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
 echo '請先安裝 Node.js LTS，網址 https://nodejs.org/'
 exit 1
fi
exec node start.mjs
