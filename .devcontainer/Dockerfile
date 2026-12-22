FROM mcr.microsoft.com/devcontainers/javascript-node:1-24-bookworm
USER root
RUN npx --yes playwright@1.63.0 install-deps chromium
USER node
