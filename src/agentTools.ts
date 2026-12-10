import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export interface ToolResult {
  name: string;
  result: Record<string, unknown>;
}

export const GEMINI_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'read_file',
        description: 'Read the contents of a file in the workspace.',
        parameters: {
          type: 'OBJECT',
          properties: {
            path: { type: 'STRING', description: 'Relative or absolute path to the file.' }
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

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  permissionPreset: 'Turbo' | 'Balanced' | 'Strict' = 'Turbo'
): Promise<Record<string, unknown>> {
  const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();

  if (
    (permissionPreset === 'Strict' && (name === 'write_file' || name === 'edit_file' || name === 'run_command')) ||
    (permissionPreset === 'Balanced' && name === 'run_command')
  ) {
    const choice = await vscode.window.showWarningMessage(
      `RiDa Code (${permissionPreset}): Allow ${name}?`,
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
        const filePath = resolveWorkspacePath(String(args.path || ''));
        const content = await fs.promises.readFile(filePath, 'utf8');
        const truncated = content.length > 30000 ? content.slice(0, 30000) + '\n...[truncated]' : content;
        return { path: filePath, content: truncated };
      }

      case 'write_file': {
        const filePath = resolveWorkspacePath(String(args.path || ''));
        const newContent = String(args.content ?? '');
        let prevContent = '';
        try {
          prevContent = await fs.promises.readFile(filePath, 'utf8');
        } catch {
          prevContent = '';
        }
        await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
        await fs.promises.writeFile(filePath, newContent, 'utf8');
        const added = newContent ? newContent.split('\n').length : 0;
        const removed = prevContent ? prevContent.split('\n').length : 0;
        return { success: true, path: filePath, added, removed, beforeContent: prevContent, afterContent: newContent };
      }

      case 'edit_file': {
        const filePath = resolveWorkspacePath(String(args.path || ''));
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

      case 'run_command': {
        const command = String(args.command || '');
        const { stdout, stderr } = await execAsync(command, { cwd: root, timeout: 30000, maxBuffer: 1024 * 1024 });
        return {
          stdout: stdout.slice(0, 8000),
          stderr: stderr.slice(0, 4000),
          exitCode: 0
        };
      }

      case 'browser_fetch': {
        const url = String(args.url || '');
        if (args.openInEditor) {
          await vscode.commands.executeCommand('simpleBrowser.show', url);
        }
        const res = await fetch(url, { headers: { 'User-Agent': 'RidaCode-VSCode/0.1' } });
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

      default:
        return { error: `Unknown tool: ${name}` };
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { error: message };
  }
}
