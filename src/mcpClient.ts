import { spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

interface McpServerConfig {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
}

export async function callMcpToolStdio(
  serverName: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const cfgPath = path.join(os.homedir(), '.gemini', 'antigravity', 'mcp_config.json');
  if (!fs.existsSync(cfgPath)) {
    return { error: 'mcp_config.json not found.' };
  }
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
    mcpServers?: Record<string, McpServerConfig>;
  };
  const server = cfg.mcpServers?.[serverName];
  if (!server) {
    return { error: `MCP server "${serverName}" not found.` };
  }

  if (server.url && !server.command) {
    try {
      const res = await fetch(server.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: toolName, arguments: args }
        })
      });
      if (!res.ok) {
        return { error: `MCP HTTP ${res.status}: ${await res.text()}` };
      }
      const data = (await res.json()) as { result?: unknown; error?: unknown };
      return data.error ? { error: data.error } : { result: data.result };
    } catch (err: unknown) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  if (!server.command) {
    return { error: `MCP server "${serverName}" missing command or url.` };
  }

  return new Promise((resolve) => {
    const child = spawn(server.command!, server.args || [], {
      env: { ...process.env, ...(server.env || {}) },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let buffer = '';
    const timer = setTimeout(() => {
      child.kill();
      resolve({ error: `MCP tool "${toolName}" timed out.` });
    }, 15000);

    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line) as { id?: number; result?: unknown; error?: unknown };
          if (msg.id === 2) {
            clearTimeout(timer);
            child.kill();
            resolve(msg.error ? { error: msg.error } : { result: msg.result });
          }
        } catch {
          // Ignore non-JSON lines
        }
      }
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ error: err.message });
    });

    const initReq = JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'rida-code', version: '0.1.0' } }
    });
    const callReq = JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: toolName, arguments: args }
    });
    child.stdin.write(initReq + '\n' + callReq + '\n');
  });
}
