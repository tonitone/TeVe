#!/usr/bin/env bash
# Full check of the development container: tools, network, MCP server, tests, build and dev server.
set -euo pipefail
cd "$(dirname "$0")/.."

step() { printf '\n== %s ==\n' "$1"; }

step "Werkzeuge"
node --version
[[ "$(node --version)" == v24.* ]]
npm --version
git --version
gh --version | head -1
claude --version
codex --version
shadcn --version
npx playwright --version
nproc

step "DNS"
for host in github.com api.github.com registry.npmjs.org ui.shadcn.com; do
  # Behind an HTTPS proxy the proxy resolves names, so a local lookup may not be available.
  if [[ -n "${HTTPS_PROXY:-}" ]]; then echo "$host: über Proxy"; else getent hosts "$host" | head -1; fi
done

step "GitHub, npm-Registry, shadcn-Registry"
git ls-remote --exit-code https://github.com/tonitone/TeVe.git HEAD
npm ping
curl -fsS https://ui.shadcn.com/r/styles/new-york-v4/button.json | node -e '
  const item = JSON.parse(require("fs").readFileSync(0, "utf8"));
  console.log("shadcn-Registry: " + item.name + " (" + item.files.length + " Datei)");'

step "shadcn MCP-Server"
node .devcontainer/mcp-check.mjs

step "Unit-Tests"
npm test

step "Browser-Tests"
npm run test:browser

step "Produktionsbuild"
npm run build

step "Entwicklungsserver auf Port 3000"
npm run dev > /tmp/teve-dev.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true; pkill -f "scripts/dev.mjs" 2>/dev/null || true' EXIT
curl -fsS --retry 30 --retry-connrefused --retry-delay 1 -o /dev/null http://127.0.0.1:3000/lab/react/
# Port forwarding needs the server to listen beyond loopback.
address="$(hostname -I | awk '{print $1}')"
curl -fsS --noproxy '*' -o /dev/null "http://${address}:3000/lab/react/"
echo "Erreichbar über 127.0.0.1 und ${address}"

printf '\nAlle Prüfungen bestanden.\n'
