#!/usr/bin/env bash
# Start check for a fresh checkout (cloud thread or local): install pinned dev deps, prove the browser launches,
# type-check. The tests are not run: CI ran them on this commit, and `npm run verify` runs before work is called done.
# Prints a line per step; any missing capability is a failure, never a skip.
set -euo pipefail
cd "$(dirname "$0")/.."
echo "node $(node --version)"
npm ci --no-audit --no-fund >/dev/null || { echo "npm ci: FAILED (run npm ci to see why)"; exit 1; }
echo "npm ci: ok"
node -e "require('playwright').chromium.launch().then(b => b.close()).then(() => console.log('chromium: ok'))" \
  || { echo "chromium: FAILED (browser tests cannot run; in the cloud use the preinstalled Chromium, never playwright install)"; exit 1; }
npm run check >/dev/null 2>&1 && echo "types: ok" || { echo "types: FAILED (run npm run check to see why)"; exit 1; }
