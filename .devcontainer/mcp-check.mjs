// Starts the shadcn MCP server exactly as configured in .mcp.json and queries the official registry.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const root = new URL('../', import.meta.url);
const { command, args } = JSON.parse(readFileSync(new URL('.mcp.json', root), 'utf8')).mcpServers.shadcn;
const codex = readFileSync(new URL('.codex/config.toml', root), 'utf8');
if (!codex.includes(JSON.stringify(args).replaceAll(',', ', '))) {
  throw new Error('.codex/config.toml und .mcp.json starten nicht denselben MCP-Server.');
}

const server = spawn(command, args, { cwd: root, stdio: ['pipe', 'pipe', 'inherit'] });
const pending = new Map();
createInterface({ input: server.stdout }).on('line', line => {
  const message = JSON.parse(line);
  pending.get(message.id)?.(message);
});

let id = 0;
function request(method, params) {
  return new Promise((resolve, reject) => {
    const current = ++id;
    const timeout = setTimeout(() => reject(new Error(`Keine Antwort auf ${method}`)), 90_000);
    pending.set(current, message => {
      clearTimeout(timeout);
      if (message.error) reject(new Error(`${method}: ${message.error.message}`));
      else resolve(message.result);
    });
    server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: current, method, params }) + '\n');
  });
}

try {
  const info = await request('initialize', {
    protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'teve-check', version: '1' },
  });
  server.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
  const { tools } = await request('tools/list', {});
  const result = await request('tools/call', {
    name: 'view_items_in_registries', arguments: { items: ['@shadcn/button'] },
  });
  const text = result.content.map(part => part.text ?? '').join('\n');
  if (result.isError || !/button/i.test(text)) throw new Error('Registry-Abfrage fehlgeschlagen: ' + text.slice(0, 500));
  console.log(`MCP-Server ${info.serverInfo.name}: ${tools.length} Werkzeuge, Registry-Abfrage erfolgreich`);
} finally {
  server.kill();
}
