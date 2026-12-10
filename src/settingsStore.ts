import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

export interface CustomItem {
  id: string;
  name: string;
  description: string;
  content: string;
  filePath?: string;
  enabled: boolean;
  scope: 'Global' | 'Workspace';
}

export interface CustomizationsData {
  rules: CustomItem[];
  skills: CustomItem[];
  subagents: CustomItem[];
  mcpTools: CustomItem[];
}

const STORAGE_KEY = 'ridaCode.customizations';

const DEFAULT_DATA: CustomizationsData = {
  rules: [
    {
      id: 'rule-1',
      name: 'concise-code',
      description: 'Keep code changes minimal and preserve existing architecture.',
      content: 'Always make minimal, scope-limited changes and preserve existing conventions.',
      enabled: true,
      scope: 'Global'
    }
  ],
  skills: [
    {
      id: 'skill-1',
      name: 'code-review',
      description: 'Review diffs for bugs, edge cases, and readability.',
      content: 'When reviewing code, list bugs first, then edge cases, then style.',
      enabled: true,
      scope: 'Global'
    }
  ],
  subagents: [
    {
      id: 'sub-1',
      name: 'researcher',
      description: 'Read-only codebase explorer for locating symbols and files.',
      content: 'Explore files and return exact file paths and line numbers.',
      enabled: true,
      scope: 'Global'
    }
  ],
  mcpTools: [
    {
      id: 'mcp-1',
      name: 'filesystem-mcp',
      description: 'Local workspace file & terminal tools (built-in).',
      content: 'builtin://workspace-tools',
      enabled: true,
      scope: 'Global'
    }
  ]
};

export interface GeneralSettings {
  permissionPreset: 'Turbo' | 'Balanced' | 'Strict';
  queuedMessages: 'Queue' | 'Send Immediately';
  sendMessageKey: 'Enter' | 'Ctrl+Enter';
}

const GENERAL_KEY = 'ridaCode.generalSettings';

const DEFAULT_GENERAL: GeneralSettings = {
  permissionPreset: 'Turbo',
  queuedMessages: 'Queue',
  sendMessageKey: 'Enter'
};

export function getGeneralSettings(context: vscode.ExtensionContext): GeneralSettings {
  return context.globalState.get<GeneralSettings>(GENERAL_KEY, DEFAULT_GENERAL);
}

export async function saveGeneralSettings(
  context: vscode.ExtensionContext,
  settings: GeneralSettings
): Promise<void> {
  await context.globalState.update(GENERAL_KEY, settings);
}

export interface NotificationSettings {
  notifyOnComplete: boolean;
  notifyOnError: boolean;
}

const NOTIF_KEY = 'ridaCode.notificationSettings';

const DEFAULT_NOTIF: NotificationSettings = {
  notifyOnComplete: true,
  notifyOnError: true
};

export function getNotificationSettings(context: vscode.ExtensionContext): NotificationSettings {
  return context.globalState.get<NotificationSettings>(NOTIF_KEY, DEFAULT_NOTIF);
}

export async function saveNotificationSettings(
  context: vscode.ExtensionContext,
  settings: NotificationSettings
): Promise<void> {
  await context.globalState.update(NOTIF_KEY, settings);
}

export interface BrowserSettings {
  jsExecutionPolicy: 'Request Review' | 'Always Allow' | 'Deny';
  actuationRules: string;
}

const BROWSER_KEY = 'ridaCode.browserSettings';

const DEFAULT_BROWSER: BrowserSettings = {
  jsExecutionPolicy: 'Request Review',
  actuationRules: ''
};

export function getBrowserSettings(context: vscode.ExtensionContext): BrowserSettings {
  return context.globalState.get<BrowserSettings>(BROWSER_KEY, DEFAULT_BROWSER);
}

export async function saveBrowserSettings(
  context: vscode.ExtensionContext,
  settings: BrowserSettings
): Promise<void> {
  await context.globalState.update(BROWSER_KEY, settings);
}

export interface AppearanceSettings {
  conversationSteps: 'Default' | 'Verbose';
}

const APPEARANCE_KEY = 'ridaCode.appearanceSettings';

export function getAppearanceSettings(context: vscode.ExtensionContext): AppearanceSettings {
  return context.globalState.get<AppearanceSettings>(APPEARANCE_KEY, { conversationSteps: 'Default' });
}

export async function saveAppearanceSettings(
  context: vscode.ExtensionContext,
  settings: AppearanceSettings
): Promise<void> {
  await context.globalState.update(APPEARANCE_KEY, settings);
}

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'error';
  text: string;
  timestamp?: number;
  workMeta?: {
    label: string;
    steps: unknown[];
  };
}

export interface ConversationRecord {
  id: string;
  title: string;
  updatedAt: number;
  pinned?: boolean;
  archived?: boolean;
  uiMessages: ConversationMessage[];
  geminiHistory: unknown[];
}

const CONVS_KEY = 'ridaCode.conversations';

export function getConversations(context: vscode.ExtensionContext): ConversationRecord[] {
  return context.globalState.get<ConversationRecord[]>(CONVS_KEY, []);
}

export async function saveConversations(
  context: vscode.ExtensionContext,
  convs: ConversationRecord[]
): Promise<void> {
  await context.globalState.update(CONVS_KEY, convs.slice(0, 50));
}

function scanSkillsDir(dirPath: string): CustomItem[] {
  const found: CustomItem[] = [];
  if (!fs.existsSync(dirPath)) return found;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillFile = path.join(dirPath, entry.name, 'SKILL.md');
      if (!fs.existsSync(skillFile)) continue;
      const raw = fs.readFileSync(skillFile, 'utf8').slice(0, 4000);
      const descMatch = raw.match(/description:\s*(.+)/i);
      found.push({
        id: `auto-skill-${entry.name}`,
        name: entry.name,
        description: descMatch ? descMatch[1].trim() : 'Auto-discovered skill',
        content: raw,
        filePath: skillFile,
        enabled: true,
        scope: 'Global'
      });
    }
  } catch {
    // Ignore unreadable directories
  }
  return found;
}

function scanMcpConfig(filePath: string): CustomItem[] {
  const found: CustomItem[] = [];
  if (!fs.existsSync(filePath)) return found;
  try {
    const json = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      mcpServers?: Record<string, { command?: string; args?: string[]; url?: string }>;
    };
    for (const [name, cfg] of Object.entries(json.mcpServers || {})) {
      const target = cfg.url || [cfg.command, ...(cfg.args || [])].filter(Boolean).join(' ');
      found.push({
        id: `auto-mcp-${name}`,
        name,
        description: `Auto-discovered MCP (${target})`,
        content: target,
        enabled: true,
        scope: 'Global'
      });
    }
  } catch {
    // Ignore malformed config
  }
  return found;
}

export function getCustomizations(context: vscode.ExtensionContext): CustomizationsData {
  const saved = context.globalState.get<CustomizationsData>(STORAGE_KEY, DEFAULT_DATA);
  const home = os.homedir();
  const autoSkills = [
    ...scanSkillsDir(path.join(home, '.gemini', 'config', 'skills')),
    ...scanSkillsDir(path.join(home, '.agents', 'skills'))
  ];
  const autoMcp = scanMcpConfig(path.join(home, '.gemini', 'antigravity', 'mcp_config.json'));

  const mergeUnique = (base: CustomItem[], extra: CustomItem[]) => {
    const names = new Set(base.map((i) => i.name));
    return [...base, ...extra.filter((i) => !names.has(i.name))];
  };

  return {
    rules: saved.rules,
    skills: mergeUnique(saved.skills, autoSkills),
    subagents: saved.subagents,
    mcpTools: mergeUnique(saved.mcpTools, autoMcp)
  };
}

export async function saveCustomizations(
  context: vscode.ExtensionContext,
  data: CustomizationsData
): Promise<void> {
  await context.globalState.update(STORAGE_KEY, data);
}

export function estimateTokens(items: CustomItem[]): number {
  return items
    .filter((i) => i.enabled)
    .reduce((sum, i) => sum + Math.ceil((i.name.length + i.description.length + i.content.length) / 4), 0);
}

export function buildCustomizationsPrompt(context: vscode.ExtensionContext): string {
  const data = getCustomizations(context);
  const sections: string[] = [];

  const activeRules = data.rules.filter((r) => r.enabled);
  if (activeRules.length) {
    sections.push('## Rules\n' + activeRules.map((r) => `- ${r.name}: ${r.content}`).join('\n'));
  }

  const activeSkills = data.skills.filter((s) => s.enabled);
  if (activeSkills.length) {
    sections.push(
      '## Skills (IMPORTANT: if a skill matches the task, call read_file on its SKILL.md path first and follow its instructions)\n' +
        activeSkills
          .map((s) =>
            s.filePath
              ? `- ${s.name} (${s.filePath}): ${s.description}`
              : `- ${s.name}: ${s.description}\n  Instructions: ${s.content}`
          )
          .join('\n')
    );
  }

  const activeSubagents = data.subagents.filter((a) => a.enabled);
  if (activeSubagents.length) {
    sections.push(
      '## Subagents (delegate using invoke_subagent(role, prompt))\n' +
        activeSubagents.map((a) => `- ${a.name}: ${a.content}`).join('\n')
    );
  }

  const activeMcp = data.mcpTools.filter((m) => m.enabled);
  if (activeMcp.length) {
    sections.push(
      '## MCP Tools (execute using call_mcp_tool(serverName, toolName, arguments))\n' +
        activeMcp.map((m) => `- serverName="${m.name}" (${m.content}): ${m.description}`).join('\n')
    );
  }

  return sections.join('\n\n');
}
