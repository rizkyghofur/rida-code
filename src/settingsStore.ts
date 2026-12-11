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

export type ToolPermissionMode = 'Allow' | 'Ask' | 'Deny';

export interface ToolPermissions {
  read_file: ToolPermissionMode;
  write_file: ToolPermissionMode;
  edit_file: ToolPermissionMode;
  run_command: ToolPermissionMode;
  browser_fetch: ToolPermissionMode;
  call_mcp_tool: ToolPermissionMode;
}

export interface GeneralSettings {
  permissionPreset: 'Turbo' | 'Balanced' | 'Strict';
  toolPermissions?: Partial<ToolPermissions>;
  networkAllowedDomains?: string[];
  networkDeniedDomains?: string[];
  queuedMessages: 'Queue' | 'Send Immediately';
  sendMessageKey: 'Enter' | 'Ctrl+Enter';
}

const GENERAL_KEY = 'ridaCode.generalSettings';

const DEFAULT_TOOL_PERMS: ToolPermissions = {
  read_file: 'Allow',
  write_file: 'Allow',
  edit_file: 'Allow',
  run_command: 'Allow',
  browser_fetch: 'Allow',
  call_mcp_tool: 'Allow'
};

const DEFAULT_GENERAL: GeneralSettings = {
  permissionPreset: 'Turbo',
  toolPermissions: { ...DEFAULT_TOOL_PERMS },
  networkAllowedDomains: ['*'],
  networkDeniedDomains: [],
  queuedMessages: 'Queue',
  sendMessageKey: 'Enter'
};

export function getGeneralSettings(context: vscode.ExtensionContext): GeneralSettings {
  const saved = context.globalState.get<Partial<GeneralSettings>>(GENERAL_KEY, {});
  return {
    ...DEFAULT_GENERAL,
    ...saved,
    toolPermissions: {
      ...DEFAULT_TOOL_PERMS,
      ...(saved.toolPermissions || {})
    },
    networkAllowedDomains: Array.isArray(saved.networkAllowedDomains)
      ? saved.networkAllowedDomains
      : DEFAULT_GENERAL.networkAllowedDomains,
    networkDeniedDomains: Array.isArray(saved.networkDeniedDomains)
      ? saved.networkDeniedDomains
      : DEFAULT_GENERAL.networkDeniedDomains
  };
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

export interface SavedAttachmentRef {
  type: 'file' | 'folder' | 'url';
  label: string;
  pathOrUrl: string;
  mimeType?: string;
  content?: string;
  previewUri?: string;
}

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'error';
  text: string;
  timestamp?: number;
  attachments?: SavedAttachmentRef[];
  workMeta?: {
    label: string;
    steps: unknown[];
    checklist?: Array<{ title: string; status: string }>;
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

function scanPlugins(pluginsDir: string): { skills: CustomItem[]; subagents: CustomItem[]; mcpTools: CustomItem[] } {
  const skills: CustomItem[] = [];
  const subagents: CustomItem[] = [];
  const mcpTools: CustomItem[] = [];
  if (!fs.existsSync(pluginsDir)) return { skills, subagents, mcpTools };
  try {
    for (const p of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
      if (!p.isDirectory()) continue;
      const pluginRoot = path.join(pluginsDir, p.name);
      const pluginSkillsDir = path.join(pluginRoot, 'skills');
      if (fs.existsSync(pluginSkillsDir)) {
        const directSkill = path.join(pluginSkillsDir, 'SKILL.md');
        if (fs.existsSync(directSkill)) {
          const raw = fs.readFileSync(directSkill, 'utf8').slice(0, 4000);
          const descMatch = raw.match(/description:\s*(.+)/i);
          skills.push({
            id: `auto-skill-${p.name}`,
            name: p.name,
            description: descMatch ? descMatch[1].trim() : `Plugin skill (${p.name})`,
            content: raw,
            filePath: directSkill,
            enabled: true,
            scope: 'Global'
          });
        }
        skills.push(...scanSkillsDir(pluginSkillsDir));
      }
      const pluginAgentsDir = path.join(pluginRoot, 'agents');
      if (fs.existsSync(pluginAgentsDir)) {
        for (const a of fs.readdirSync(pluginAgentsDir, { withFileTypes: true })) {
          if (!a.isFile() || !a.name.endsWith('.md')) continue;
          const agentFile = path.join(pluginAgentsDir, a.name);
          const raw = fs.readFileSync(agentFile, 'utf8').slice(0, 4000);
          const descMatch = raw.match(/description:\s*(.+)/i);
          const name = a.name.replace(/\.md$/, '');
          subagents.push({
            id: `auto-sub-${name}`,
            name,
            description: descMatch ? descMatch[1].trim() : `Plugin subagent (${p.name})`,
            content: raw,
            filePath: agentFile,
            enabled: true,
            scope: 'Global'
          });
        }
      }
      for (const mcpFile of ['.mcp.json', 'mcp.json']) {
        const fullMcp = path.join(pluginRoot, mcpFile);
        if (fs.existsSync(fullMcp)) mcpTools.push(...scanMcpConfig(fullMcp));
      }
    }
  } catch {
    // Ignore unreadable plugin directories
  }
  return { skills, subagents, mcpTools };
}

function scanGeminiRules(home: string): CustomItem[] {
  const rules: CustomItem[] = [];
  const geminiMd = path.join(home, '.gemini', 'GEMINI.md');
  if (fs.existsSync(geminiMd)) {
    try {
      const raw = fs.readFileSync(geminiMd, 'utf8').slice(0, 12000);
      rules.push({
        id: 'auto-rule-gemini-md',
        name: 'GEMINI.md',
        description: 'Global rules from ~/.gemini/GEMINI.md',
        content: raw,
        filePath: geminiMd,
        enabled: true,
        scope: 'Global'
      });
    } catch {
      // Ignore unreadable GEMINI.md
    }
  }
  return rules;
}

export function getCustomizations(context: vscode.ExtensionContext): CustomizationsData {
  const saved = context.globalState.get<CustomizationsData>(STORAGE_KEY, DEFAULT_DATA);
  const home = os.homedir();
  const pluginItems = scanPlugins(path.join(home, '.gemini', 'config', 'plugins'));
  const autoRules = scanGeminiRules(home);
  const autoSkills = [
    ...scanSkillsDir(path.join(home, '.gemini', 'skills')),
    ...scanSkillsDir(path.join(home, '.gemini', 'config', 'skills')),
    ...scanSkillsDir(path.join(home, '.agents', 'skills')),
    ...pluginItems.skills
  ];
  const autoMcp = [
    ...scanMcpConfig(path.join(home, '.gemini', 'config', 'mcp_config.json')),
    ...scanMcpConfig(path.join(home, '.gemini', 'antigravity', 'mcp_config.json')),
    ...pluginItems.mcpTools
  ];

  const mergeUnique = (base: CustomItem[], extra: CustomItem[]) => {
    const names = new Set(base.map((i) => i.name));
    return [...base, ...extra.filter((i) => !names.has(i.name))];
  };

  return {
    rules: mergeUnique(saved.rules, autoRules),
    skills: mergeUnique(saved.skills, autoSkills),
    subagents: mergeUnique(saved.subagents, pluginItems.subagents),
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
  const MAX_RULES_CHARS = 28000;
  const MAX_TOTAL_CHARS = 64000;

  const activeRules = data.rules.filter((r) => r.enabled);
  if (activeRules.length) {
    let rulesChars = 0;
    const ruleLines = activeRules.map((r) => {
      const full = `- ${r.name}: ${r.content}`;
      if (rulesChars + full.length > MAX_RULES_CHARS && r.filePath) {
        return `- ${r.name} (demoted to path pointer; read_file ${r.filePath} if needed): ${r.description}`;
      }
      rulesChars += full.length;
      return full.slice(0, MAX_RULES_CHARS);
    });
    sections.push('## Rules\n' + ruleLines.join('\n'));
  }

  const activeSkills = data.skills.filter((s) => s.enabled);
  if (activeSkills.length) {
    sections.push(
      '## Skills (IMPORTANT: if a skill matches the task, call read_file on its SKILL.md path first and follow its instructions)\n' +
        activeSkills
          .map((s) => {
            const desc = (s.description || '').slice(0, 140);
            return s.filePath
              ? `- ${s.name} (${s.filePath}): ${desc}`
              : `- ${s.name}: ${desc}\n  Instructions: ${s.content.slice(0, 600)}`;
          })
          .join('\n')
    );
  }

  const activeSubagents = data.subagents.filter((a) => a.enabled);
  if (activeSubagents.length) {
    sections.push(
      '## Subagents (delegate using invoke_subagent(role, prompt))\n' +
        activeSubagents.map((a) => `- ${a.name}: ${(a.description || a.content).slice(0, 240)}`).join('\n')
    );
  }

  const activeMcp = data.mcpTools.filter((m) => m.enabled);
  if (activeMcp.length) {
    sections.push(
      '## MCP Tools (execute using call_mcp_tool(serverName, toolName, arguments))\n' +
        activeMcp.map((m) => `- serverName="${m.name}" (${m.content}): ${m.description.slice(0, 140)}`).join('\n')
    );
  }

  const combined = sections.join('\n\n');
  return combined.length > MAX_TOTAL_CHARS ? combined.slice(0, MAX_TOTAL_CHARS) + '\n...[truncated to budget]' : combined;
}
