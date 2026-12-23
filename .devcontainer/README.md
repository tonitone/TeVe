# TeVe-Entwicklungscontainer

Läuft in GitHub Codespaces; auf dem eigenen Rechner muss nichts installiert werden (Browser genügt).

## Start

Auf GitHub: **Code → Codespaces → Create codespace** und die Maschine **2-core** wählen.
Mit der GitHub CLI, inklusive fünf Minuten Leerlauf-Abschaltung:

```sh
gh codespace create -R tonitone/TeVe -m basicLinux32gb --idle-timeout 5m
```

Beim ersten Start baut Codespaces das Image und führt `setup.sh` (`npm ci`) aus.

## Inhalt

| Werkzeug | Version | festgelegt in |
| --- | --- | --- |
| Node.js 24 / npm, Git | Basis-Image (Digest) | `Dockerfile` |
| GitHub CLI | 2.108.0 (SHA-256 geprüft) | `Dockerfile` |
| Claude Code | 2.1.357 | `tools/package-lock.json` |
| Codex CLI | 0.180.0 | `tools/package-lock.json` |
| shadcn CLI / MCP-Server | 4.24.1 | `tools/package-lock.json`, `.mcp.json`, `.codex/config.toml` |
| Playwright / Chromium | wie `package.json` | `package-lock.json` |

## Befehle

```sh
npm run dev           # http://localhost:3000, in Codespaces über den Tab „Ports“
npm test
npm run test:browser
npm run build
bash .devcontainer/verify.sh   # alles oben plus DNS, Registries und MCP-Server
```

Der Workflow `Dev Container` baut das Image bei jedem Pull Request und führt `verify.sh` darin aus.
Die Weiterleitung über `*.app.github.dev` kann nur in einem laufenden Codespace geprüft werden.

## Anmeldungen

Zugangsdaten gehören nie ins Repository.

- **GitHub:** In Codespaces bereits angemeldet.
- **Claude Code:** `claude` starten und der Anmeldung folgen.
- **Codex CLI:** `codex login --device-auth`.

Beide nutzen ein vorhandenes Konto oder einen API-Schlüssel; die Nutzung kann je nach Tarif Kosten verursachen.
Der Container meldet nichts selbsttätig an. API-Schlüssel nur als
[Codespaces-Secret](https://github.com/settings/codespaces) hinterlegen.

Der MCP-Server `shadcn` ist projektweit eingetragen: `.mcp.json` (Claude Code, beim ersten Start bestätigen)
und `.codex/config.toml` (Codex, Projekt als vertrauenswürdig bestätigen).

## Kosten und Abschaltung

- Persönliche Konten haben ein monatliches Freikontingent (GitHub Free: 120 Kernstunden, also 60 Stunden auf 2 Kernen, und 15 GB-Monate Speicher).
  Mit dem Standard-Ausgabenlimit von 0 USD stoppt Codespaces am Kontingentende, statt zu berechnen.
- Keine Prebuilds aktivieren: sie belegen Speicher und Actions-Minuten.
- **Leerlauf-Abschaltung:** `devcontainer.json` kann sie nicht festlegen. Einmalig unter
  [github.com/settings/codespaces](https://github.com/settings/codespaces) → **Default idle timeout** `5` eintragen,
  oder beim Anlegen `--idle-timeout 5m` verwenden. Gilt nur für danach erstellte Codespaces.
- Ungenutzte Codespaces löschen (`gh codespace delete`), auch gestoppte belegen Speicher.
