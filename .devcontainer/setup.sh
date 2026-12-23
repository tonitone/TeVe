#!/usr/bin/env bash
# Runs once after the container is created.
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci --no-audit --no-fund
# Already part of the image; only downloads if package.json moved to a newer Playwright.
npx playwright install chromium

echo "TeVe ist bereit. Prüfen: bash .devcontainer/verify.sh"
