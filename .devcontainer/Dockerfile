# Node.js 24, pinned by tag and digest. BASE_IMAGE can be overridden for mirrored registries.
ARG BASE_IMAGE=mcr.microsoft.com/devcontainers/javascript-node:5.2.7-24-bookworm@sha256:3c8ce4987c62687416c86d803e2bef2a193ed25b370ed4378992c3b154dd65d5
FROM ${BASE_IMAGE}

ARG GH_VERSION=2.108.0
ARG GH_SHA256_AMD64=76a64c047e63e296c7dc193ec56918dd852b6da8f1dbeeab5e60eb1faed01b7f
ARG GH_SHA256_ARM64=dc79baf37de1cd59e48ea51176ab2e2f86822da14fc1f7aec7a9c5f6792843ac

ENV PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright \
    DISABLE_AUTOUPDATER=1 \
    PATH=/opt/teve-tools/node_modules/.bin:${PATH}

USER root

# GitHub CLI from the official release, verified against its published checksum.
RUN set -eux; \
    arch="$(dpkg --print-architecture)"; \
    case "$arch" in \
      amd64) sum="$GH_SHA256_AMD64" ;; \
      arm64) sum="$GH_SHA256_ARM64" ;; \
      *) echo "Unsupported architecture: $arch" >&2; exit 1 ;; \
    esac; \
    curl -fsSL -o /tmp/gh.deb "https://github.com/cli/cli/releases/download/v${GH_VERSION}/gh_${GH_VERSION}_linux_${arch}.deb"; \
    echo "$sum  /tmp/gh.deb" | sha256sum -c -; \
    dpkg -i /tmp/gh.deb; \
    rm /tmp/gh.deb

# Claude Code, Codex CLI and the shadcn CLI/MCP server, locked in tools/package-lock.json.
COPY .devcontainer/tools/package.json .devcontainer/tools/package-lock.json /opt/teve-tools/
RUN cd /opt/teve-tools && npm ci --no-audit --no-fund && npm cache clean --force

# Chromium and its system libraries, matching the Playwright version of the project.
# Writable for every user: Dev Containers remaps the UID of "node" to the host user.
COPY package.json /tmp/teve-package.json
RUN version="$(node -p "require('/tmp/teve-package.json').devDependencies.playwright")" \
    && npx --yes "playwright@${version}" install --with-deps chromium \
    && chmod -R a+rwX "$PLAYWRIGHT_BROWSERS_PATH" \
    && rm -rf /tmp/teve-package.json /var/lib/apt/lists/* \
    && npm cache clean --force

USER node
