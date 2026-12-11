import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { callMcpToolStdio } from './mcpClient';
import { GeneralSettings, BrowserSettings, ToolPermissions } from './settingsStore';

const execAsync = promisify(exec);

export type AgentPolicy = Pick<GeneralSettings, 'toolPermissions' | 'networkAllowedDomains' | 'networkDeniedDomains'> & {
  browserJsExecutionPolicy?: BrowserSettings['jsExecutionPolicy'];
  browserActuationRules?: string;
};

function describeToolAction(name: string, args: Record<string, unknown>): string {
  if (name === 'run_command') {
    return `Run command: ${String(args.command || '').slice(0, 140)}`;
  }
  if (name === 'write_file' || name === 'edit_file' || name === 'read_file') {
    return `${name}: ${String(args.path || '')}`;
  }
  if (name === 'generate_image' || name === 'generate_pdf') {
    return `${name}: ${String(args.outputPath || args.filename || '')}`;
  }
  if (name === 'browser_fetch') {
    return `Fetch URL: ${String(args.url || '')}`;
  }
  if (name === 'call_mcp_tool') {
    return `MCP tool: ${String(args.serverName || '')}.${String(args.toolName || '')}`;
  }
  return `Allow ${name}?`;
}

function resolveToolMode(
  name: string,
  args: Record<string, unknown>,
  permissionPreset: 'Turbo' | 'Balanced' | 'Strict',
  policy?: AgentPolicy
): 'Allow' | 'Ask' | 'Deny' {
  const effectiveName =
    (name === 'generate_image' || name === 'generate_pdf') &&
    typeof args.outputPath === 'string' &&
    args.outputPath.trim().length > 0
      ? 'write_file'
      : name;
  const perms = policy?.toolPermissions as Partial<Record<keyof ToolPermissions, 'Allow' | 'Ask' | 'Deny'>> | undefined;
  const custom = perms?.[effectiveName as keyof ToolPermissions];
  if (custom === 'Allow' || custom === 'Ask' || custom === 'Deny') {
    return custom;
  }
  if (
    (permissionPreset === 'Strict' &&
      (effectiveName === 'write_file' || effectiveName === 'edit_file' || effectiveName === 'run_command' || effectiveName === 'call_mcp_tool')) ||
    (permissionPreset === 'Balanced' && effectiveName === 'run_command')
  ) {
    return 'Ask';
  }
  return 'Allow';
}

function buildSimplePdf(title: string, bodyText: string): Buffer {
  const esc = (s: string) =>
    s.replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const styledLines: Array<{ text: string; bold: boolean; size: number }> = [];
  if (title.trim()) {
    styledLines.push({ text: title.trim(), bold: true, size: 15 });
    styledLines.push({ text: '', bold: false, size: 10 });
  }
  for (const rawLine of bodyText.split(/\r?\n/)) {
    const headingMatch = rawLine.match(/^(#{1,3})\s+(.*)$/);
    const bold = Boolean(headingMatch);
    const size = headingMatch ? (headingMatch[1].length === 1 ? 13 : 11.5) : 10;
    const clean = (headingMatch ? headingMatch[2] : rawLine).replace(/[`*_]/g, '').trimEnd();
    if (!clean) {
      styledLines.push({ text: '', bold: false, size: 10 });
      continue;
    }
    const maxChars = bold ? 72 : 88;
    for (let i = 0; i < clean.length; i += maxChars) {
      styledLines.push({ text: clean.slice(i, i + maxChars), bold, size });
    }
  }
  const perPage = 46;
  const pages: Array<typeof styledLines> = [];
  for (let i = 0; i < Math.max(1, styledLines.length); i += perPage) {
    pages.push(styledLines.slice(i, i + perPage));
  }

  const objects: string[] = [];
  const pageKids: string[] = [];
  objects.push(''); // placeholder 1: Catalog
  objects.push(''); // placeholder 2: Pages
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  pages.forEach((pageLines, idx) => {
    const pageNum = 5 + idx * 2;
    const contentNum = pageNum + 1;
    pageKids.push(`${pageNum} 0 R`);
    const cmds = ['BT'];
    let y = 785;
    for (const ln of pageLines) {
      if (ln.text) {
        cmds.push(`/${ln.bold ? 'F2' : 'F1'} ${ln.size} Tf`);
        cmds.push(`1 0 0 1 50 ${y} Tm`);
        cmds.push(`(${esc(ln.text)}) Tj`);
      }
      y -= ln.bold ? 16 : 14;
    }
    cmds.push('ET');
    const stream = cmds.join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>`
    );
    objects.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
  });

  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] = `<< /Type /Pages /Kids [${pageKids.join(' ')}] /Count ${pageKids.length} >>`;

  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let bytePos = Buffer.byteLength(chunks[0], 'latin1');
  objects.forEach((body, idx) => {
    offsets.push(bytePos);
    const entry = `${idx + 1} 0 obj\n${body}\nendobj\n`;
    chunks.push(entry);
    bytePos += Buffer.byteLength(entry, 'latin1');
  });

  const xrefOffset = bytePos;
  chunks.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i++) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return Buffer.from(chunks.join(''), 'latin1');
}

function matchesDomainPattern(urlStr: string, pattern: string): boolean {
  const p = pattern.trim().toLowerCase();
  if (!p) return false;
  if (p === '*') return true;
  const urlLower = urlStr.toLowerCase();
  let host = urlLower;
  try {
    host = new URL(urlStr).hostname.toLowerCase();
  } catch {
    // Keep raw urlLower fallback
  }
  if (p.startsWith('*.')) {
    const suffix = p.slice(2);
    return host === suffix || host.endsWith('.' + suffix);
  }
  if (p.includes('://')) {
    return urlLower.startsWith(p);
  }
  if (p.includes('/')) {
    return urlLower.includes(p);
  }
  return host === p || host.endsWith('.' + p);
}

export interface ToolResult {
  name: string;
  result: Record<string, unknown>;
}

export const GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'read_file',
        description: 'Read the contents of a file in the workspace or conversation artifacts. Supports optional 1-based startLine/endLine for large files.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute path to the file.' },
            startLine: { type: 'INTEGER', description: 'Optional 1-based start line number.' },
            endLine: { type: 'INTEGER', description: 'Optional 1-based inclusive end line number.' }
          },
          required: ['path']
        }
      },
      {
        name: 'write_file',
        description: 'Create or overwrite a file in the workspace.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute path to the file.' },
            content: { type: 'STRING', description: 'Full file content to write.' }
          },
          required: ['path', 'content']
        }
      },
      {
        name: 'edit_file',
        description: 'Replace an exact target string in a file with replacement text.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute path to the file.' },
            target: { type: 'STRING', description: 'Exact text to replace.' },
            replacement: { type: 'STRING', description: 'Replacement text.' }
          },
          required: ['path', 'target', 'replacement']
        }
      },
      {
        name: 'list_dir',
        description: 'List files and subdirectories in a workspace directory.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute directory path (default ".").' }
          }
        }
      },
      {
        name: 'grep_search',
        description: 'Search for a text pattern across workspace files and return matching file paths and line numbers.',
        parameters: {
          type: 'OBJECT',
          properties: {
            pattern: { type: 'STRING', description: 'Text or regex pattern to search for.' },
            path: { type: 'STRING', description: 'Optional relative subdirectory to search in (default ".").' }
          },
          required: ['pattern']
        }
      },
      {
        name: 'run_command',
        description: 'Run a shell command in the workspace root.',
        parameters: {
          type: 'OBJECT',
          properties: {
            command: { type: 'STRING', description: 'Shell command to execute.' }
          },
          required: ['command']
        }
      },
      {
        name: 'browser_fetch',
        description: 'Fetch text content from a URL or open it in VS Code Simple Browser.',
        parameters: {
          type: 'OBJECT',
          properties: {
            url: { type: 'STRING', description: 'The http/https URL to fetch or open.' },
            openInEditor: { type: 'BOOLEAN', description: 'If true, also open the URL in VS Code Simple Browser.' }
          },
          required: ['url']
        }
      },
      {
        name: 'generate_image',
        description: 'Generate an image from a text prompt using Gemini Nano Banana and save it to conversation artifact storage (or a workspace outputPath if requested).',
        parameters: {
          type: 'OBJECT',
          properties: {
            prompt: { type: 'STRING', description: 'Detailed image generation prompt.' },
            outputPath: { type: 'STRING', description: 'Optional relative path in workspace. Omit to store in conversation artifacts.' }
          },
          required: ['prompt']
        }
      },
      {
        name: 'generate_pdf',
        description: 'Generate a formatted PDF document and save it to conversation artifact storage (or workspace outputPath if requested).',
        parameters: {
          type: 'OBJECT',
          properties: {
            filename: { type: 'STRING', description: 'PDF filename (e.g. report.pdf).' },
            title: { type: 'STRING', description: 'Document title shown at top of PDF and on the Artifact card.' },
            content: { type: 'STRING', description: 'Markdown or plain text body content for the PDF.' },
            outputPath: { type: 'STRING', description: 'Optional relative path in workspace. Omit to store in conversation artifacts.' }
          },
          required: ['content']
        }
      },
      {
        name: 'call_mcp_tool',
        description: 'Invoke a tool on a configured external MCP server (stdio or HTTP/SSE) from mcp_config.json.',
        parameters: {
          type: 'OBJECT',
          properties: {
            serverName: { type: 'STRING', description: 'MCP server name in mcp_config.json.' },
            toolName: { type: 'STRING', description: 'Tool name to invoke.' },
            arguments: { type: 'OBJECT', description: 'Tool arguments object.' }
          },
          required: ['serverName', 'toolName']
        }
      },
      {
        name: 'invoke_subagent',
        description: 'Run an isolated subagent with its own context window for focused research or subtasks.',
        parameters: {
          type: 'OBJECT',
          properties: {
            role: { type: 'STRING', description: 'Subagent role (e.g. Codebase Researcher).' },
            prompt: { type: 'STRING', description: 'Task instructions for the subagent.' }
          },
          required: ['role', 'prompt']
        }
      },
      {
        name: 'write_artifact',
        description: 'Create a conversation-only markdown/report/document artifact stored in conversation artifact storage outside the user project directory.',
        parameters: {
          type: 'OBJECT',
          properties: {
            filename: { type: 'STRING', description: 'Artifact filename (e.g. plan.md, change_report_v2.md).' },
            title: { type: 'STRING', description: 'Short human-readable title for the Artifact card (e.g. Change Report V2).' },
            summary: { type: 'STRING', description: '1-2 sentence summary shown on the Artifact card.' },
            content: { type: 'STRING', description: 'Full markdown content of the artifact.' }
          },
          required: ['filename', 'content']
        }
      },
      {
        name: 'list_artifacts',
        description: 'List all reports, markdown files, and media stored in the current conversation artifact directory.',
        parameters: {
          type: 'OBJECT',
          properties: {}
        }
      }
    ]
  }
];

function resolveWorkspacePath(inputPath: string): string {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
  if (path.isAbsolute(inputPath)) {
    return inputPath;
  }
  return path.resolve(root, inputPath);
}

function resolveReadablePath(inputPath: string, artifactDir?: string): string {
  const direct = resolveWorkspacePath(inputPath);
  if (!fs.existsSync(direct) && artifactDir && !path.isAbsolute(inputPath)) {
    const artPath = path.join(artifactDir, path.basename(inputPath));
    if (fs.existsSync(artPath)) return artPath;
  }
  return direct;
}

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  permissionPreset: 'Turbo' | 'Balanced' | 'Strict' = 'Turbo',
  apiKey?: string,
  artifactDir?: string,
  policy?: AgentPolicy,
  signal?: AbortSignal
): Promise<Record<string, unknown>> {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
  if (signal?.aborted) {
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const mode = resolveToolMode(name, args, permissionPreset, policy);
  if (mode === 'Deny') {
    return { success: false, error: `Tool "${name}" is denied by Tool Permissions settings.` };
  }
  if (mode === 'Ask') {
    const choice = await vscode.window.showWarningMessage(
      `RiDa Code (${permissionPreset}): ${describeToolAction(name, args)}`,
      { modal: true },
      'Allow',
      'Deny'
    );
    if (choice !== 'Allow') {
      return { success: false, error: `Action ${name} denied by user.` };
    }
  }

  try {
    switch (name) {
      case 'read_file': {
        const filePath = resolveReadablePath(String(args.path || ''), artifactDir);
        const content = await fs.promises.readFile(filePath, 'utf8');
        const allLines = content.split(/\r?\n/);
        if (args.startLine !== undefined || args.endLine !== undefined) {
          const s = Math.max(1, Number(args.startLine || 1));
          const e = Math.min(allLines.length, Number(args.endLine || s + 299));
          const sliceText = allLines
            .slice(s - 1, e)
            .map((ln, i) => `${s + i}: ${ln}`)
            .join('\n')
            .slice(0, 30000);
          return { path: filePath, startLine: s, endLine: e, totalLines: allLines.length, content: sliceText };
        }
        const truncated = content.length > 30000 ? content.slice(0, 30000) + '\n...[truncated]' : content;
        return { path: filePath, totalLines: allLines.length, content: truncated };
      }

      case 'write_file': {
        const filePath = resolveWorkspacePath(String(args.path || ''));
        const newContent = String(args.content ?? '');
        const existedBefore = fs.existsSync(filePath);
        let prevContent = '';
        if (existedBefore) {
          try {
            prevContent = await fs.promises.readFile(filePath, 'utf8');
          } catch {
            prevContent = '';
          }
        }
        await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
        await fs.promises.writeFile(filePath, newContent, 'utf8');
        const added = newContent ? newContent.split('\n').length : 0;
        const removed = prevContent ? prevContent.split('\n').length : 0;
        return { success: true, path: filePath, existedBefore, added, removed, beforeContent: prevContent, afterContent: newContent };
      }

      case 'edit_file': {
        const filePath = resolveReadablePath(String(args.path || ''), artifactDir);
        const original = await fs.promises.readFile(filePath, 'utf8');
        const target = String(args.target ?? '');
        const replacement = String(args.replacement ?? '');
        if (!original.includes(target)) {
          return { success: false, error: 'Target text not found in file.' };
        }
        const occurrences = original.split(target).length - 1;
        if (occurrences > 1) {
          return {
            success: false,
            error: `Target text appears ${occurrences} times. Provide more surrounding context to make it unique.`
          };
        }
        const updated = original.replace(target, replacement);
        await fs.promises.writeFile(filePath, updated, 'utf8');
        const added = replacement.split('\n').length;
        const removed = target.split('\n').length;
        return { success: true, path: filePath, added, removed, beforeContent: original, afterContent: updated };
      }

      case 'list_dir': {
        const dirPath = resolveWorkspacePath(String(args.path || '.'));
        const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
        const items = entries
          .filter((e) => !e.name.startsWith('.git') && e.name !== 'node_modules')
          .slice(0, 100)
          .map((e) => ({ name: e.name, type: e.isDirectory() ? 'dir' : 'file' }));
        return { path: dirPath, items };
      }

      case 'grep_search': {
        const baseDir = resolveWorkspacePath(String(args.path || '.'));
        const pattern = String(args.pattern || '');
        let regex: RegExp;
        try {
          regex = new RegExp(pattern, 'i');
        } catch {
          regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        }
        const matches: Array<{ file: string; line: number; text: string }> = [];

        const walk = async (dir: string): Promise<void> => {
          if (matches.length >= 50) return;
          const entries = await fs.promises.readdir(dir, { withFileTypes: true });
          for (const e of entries) {
            if (matches.length >= 50) break;
            if (e.name.startsWith('.git') || e.name === 'node_modules' || e.name === 'out' || e.name === 'dist') continue;
            const full = path.join(dir, e.name);
            if (e.isDirectory()) {
              await walk(full);
            } else if (e.isFile()) {
              const stat = await fs.promises.stat(full);
              if (stat.size > 500_000) continue;
              const raw = await fs.promises.readFile(full, 'utf8');
              const lines = raw.split('\n');
              for (let i = 0; i < lines.length && matches.length < 50; i++) {
                if (regex.test(lines[i])) {
                  matches.push({
                    file: path.relative(root, full).replace(/\\/g, '/'),
                    line: i + 1,
                    text: lines[i].trim().slice(0, 160)
                  });
                }
              }
            }
          }
        };

        await walk(baseDir);
        return { pattern, count: matches.length, matches };
      }

      case 'run_command': {
        const command = String(args.command || '');
        const { stdout, stderr } = await execAsync(command, { cwd: root, timeout: 30000, maxBuffer: 1024 * 1024, signal });
        return {
          stdout: stdout.slice(0, 8000),
          stderr: stderr.slice(0, 4000),
          exitCode: 0
        };
      }

      case 'browser_fetch': {
        const url = String(args.url || '');
        const ruleLines = String(policy?.browserActuationRules || '')
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const browserDenied = ruleLines
          .filter((l) => l.startsWith('!') || /^deny:/i.test(l))
          .map((l) => l.replace(/^!|^deny:/i, '').trim())
          .filter(Boolean);
        const browserAllowed = ruleLines
          .filter((l) => !l.startsWith('!') && !/^deny:/i.test(l))
          .map((l) => l.replace(/^allow:/i, '').trim())
          .filter(Boolean);
        const denied = [...(policy?.networkDeniedDomains || []), ...browserDenied];
        if (denied.some((pat) => matchesDomainPattern(url, pat))) {
          return { success: false, error: `Blocked by Network / Browser Access Rules (denied): ${url}` };
        }
        const netAllowed = policy?.networkAllowedDomains || ['*'];
        if (netAllowed.length > 0 && !netAllowed.includes('*') && !netAllowed.some((pat) => matchesDomainPattern(url, pat))) {
          return { success: false, error: `Blocked by Network Access Rules (not in allowlist): ${url}` };
        }
        if (browserAllowed.length > 0 && !browserAllowed.includes('*') && !browserAllowed.some((pat) => matchesDomainPattern(url, pat))) {
          return { success: false, error: `Blocked by Browser Actuation Rules (not in allowlist): ${url}` };
        }
        if (args.openInEditor) {
          const jsPolicy = policy?.browserJsExecutionPolicy || 'Request Review';
          if (jsPolicy === 'Deny') {
            return { success: false, error: 'Opening built-in browser blocked by Browser JS execution policy (Deny).' };
          }
          if (jsPolicy === 'Request Review') {
            const openChoice = await vscode.window.showWarningMessage(
              `RiDa Code Browser: Open ${url} in editor browser?`,
              { modal: true },
              'Allow',
              'Deny'
            );
            if (openChoice !== 'Allow') {
              return { success: false, error: `Browser actuation denied for: ${url}` };
            }
          }
          await vscode.commands.executeCommand('simpleBrowser.show', url);
        }
        const res = await fetch(url, { headers: { 'User-Agent': 'RidaCode-VSCode/0.1' }, signal });
        const html = await res.text();
        const text = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 15000);
        return { url, status: res.status, text };
      }

      case 'generate_image': {
        if (!apiKey) {
          return { success: false, error: 'Gemini API Key is required for image generation.' };
        }
        const imgPrompt = String(args.prompt || '');
        const customOut = typeof args.outputPath === 'string' ? args.outputPath.trim() : '';
        const defaultName = `generated_${Date.now()}.png`;
        const outPath = !customOut && artifactDir
          ? path.join(artifactDir, defaultName)
          : resolveWorkspacePath(customOut || defaultName);

        let imageModel = 'gemini-2.5-flash-image';
        try {
          const listRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(apiKey)}`,
            { signal }
          );
          if (listRes.ok) {
            const listData = (await listRes.json()) as {
              models?: Array<{ name: string; supportedGenerationMethods?: string[] }>;
            };
            const candidates = (listData.models || []).filter(
              (m) =>
                m.supportedGenerationMethods?.includes('generateContent') &&
                /(image|nano-banana)/i.test(m.name)
            );
            if (candidates.length > 0) {
              imageModel = candidates[candidates.length - 1].name.replace(/^models\//, '');
            }
          }
        } catch {
          // Fallback to default imageModel
        }

        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(imageModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: imgPrompt }] }],
            generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
          })
        });
        if (!res.ok) {
          return { success: false, error: `Image API ${res.status}: ${await res.text()}` };
        }
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { mimeType: string; data: string } }> } }>;
        };
        const imgPart = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (!imgPart?.inlineData) {
          return { success: false, error: 'No image returned by Gemini API.' };
        }
        await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
        await fs.promises.writeFile(outPath, Buffer.from(imgPart.inlineData.data, 'base64'));
        return {
          success: true,
          path: outPath,
          imageDataUrl: `data:${imgPart.inlineData.mimeType};base64,${imgPart.inlineData.data}`
        };
      }

      case 'generate_pdf': {
        const customOut = typeof args.outputPath === 'string' ? args.outputPath.trim() : '';
        const rawName = path.basename(String(args.filename || customOut || `report_${Date.now()}.pdf`));
        const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
        const outPath = !customOut && artifactDir
          ? path.join(artifactDir, safeName)
          : resolveWorkspacePath(customOut || safeName);
        const title = String(args.title || safeName.replace(/\.pdf$/i, '')).trim();
        const bodyContent = String(args.content || '');
        const pdfBuf = buildSimplePdf(title, bodyContent);
        await fs.promises.mkdir(path.dirname(outPath), { recursive: true });
        await fs.promises.writeFile(outPath, pdfBuf);
        const plain = bodyContent.replace(/[#`*_>]/g, '').replace(/\s+/g, ' ').trim();
        return {
          success: true,
          path: outPath,
          filename: path.basename(outPath),
          title,
          summary: plain.length > 160 ? plain.slice(0, 157) + '...' : plain,
          isPdf: true
        };
      }

      case 'write_artifact': {
        if (!artifactDir) {
          return { success: false, error: 'Artifact directory unavailable.' };
        }
        const safeName = path.basename(String(args.filename || 'artifact.md'));
        const outPath = path.join(artifactDir, safeName);
        const rawContent = String(args.content ?? '');
        const title = String(args.title || '').trim() ||
          safeName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        const plainSummary = rawContent.replace(/^#+\s*/gm, '').replace(/[`*_>#]/g, '').replace(/\s+/g, ' ').trim();
        const summary = String(args.summary || '').trim() ||
          (plainSummary.length > 180 ? plainSummary.slice(0, 177) + '...' : plainSummary);
        await fs.promises.mkdir(artifactDir, { recursive: true });
        await fs.promises.writeFile(outPath, rawContent, 'utf8');
        return { success: true, path: outPath, filename: safeName, title, summary, isArtifact: true };
      }

      case 'list_artifacts': {
        if (!artifactDir || !fs.existsSync(artifactDir)) {
          return { artifacts: [] };
        }
        const entries = await fs.promises.readdir(artifactDir, { withFileTypes: true });
        return {
          artifacts: entries
            .filter((e) => e.isFile())
            .map((e) => ({ filename: e.name, path: path.join(artifactDir, e.name) }))
        };
      }

      case 'call_mcp_tool': {
        return callMcpToolStdio(
          String(args.serverName || ''),
          String(args.toolName || ''),
          (args.arguments as Record<string, unknown>) || {}
        );
      }

      case 'invoke_subagent': {
        if (!apiKey) {
          return { error: 'Gemini API Key is required to invoke a subagent.' };
        }
        const role = String(args.role || 'Assistant');
        const subPrompt = String(args.prompt || '');
        const subModel = vscode.workspace.getConfiguration('ridaCode').get<string>('model', 'gemini-2.5-flash');
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(subModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: `You are a focused subagent: ${role}. Be concise and accurate.` }] },
            contents: [{ role: 'user', parts: [{ text: subPrompt }] }],
            generationConfig: { temperature: 0.2 }
          })
        });
        if (!res.ok) {
          return { error: `Subagent API ${res.status}: ${await res.text()}` };
        }
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '';
        return { role, reply };
      }

      default:
        return { error: `Unknown tool: ${name}` };
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    const message = err instanceof Error ? err.message : String(err);
    return { error: message };
  }
}
