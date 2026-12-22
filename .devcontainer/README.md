# TeVe development container

Open this repository in GitHub Codespaces or VS Code Dev Containers. Node.js 24 and Chromium system dependencies are installed in the image; npm dependencies and the matching Chromium browser are installed after creation.

Run `npm run dev` (port 3000), `npm test`, `npm run test:browser`, and `npm run build`.

Install Claude Code with `curl -fsSL https://claude.ai/install.sh | bash` and authenticate interactively. For Codex CLI use `npm install -g @openai/codex` (or install in your user prefix). Register shadcn for Claude with `claude mcp add --scope project shadcn -- npx -y shadcn@4.24.1 mcp`. Codex uses the existing project configuration. Never commit credentials.

Stop Codespaces when idle. Production deployment is unchanged. Network access depends on the container host.
