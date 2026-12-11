import * as vscode from 'vscode';
import {
  CustomizationsData,
  CustomItem,
  AppearanceSettings,
  BrowserSettings,
  GeneralSettings,
  NotificationSettings,
  estimateTokens,
  getAppearanceSettings,
  getBrowserSettings,
  getCustomizations,
  getGeneralSettings,
  getNotificationSettings,
  saveAppearanceSettings,
  saveBrowserSettings,
  saveCustomizations,
  saveGeneralSettings,
  saveNotificationSettings
} from './settingsStore';

export class SettingsPanel {
  private static currentPanel: SettingsPanel | undefined;
  private readonly panel: vscode.WebviewPanel;

  private constructor(
    panel: vscode.WebviewPanel,
    private readonly context: vscode.ExtensionContext
  ) {
    this.panel = panel;
    this.panel.webview.html = this.getHtml();

    this.panel.onDidDispose(() => {
      SettingsPanel.currentPanel = undefined;
    });

    this.panel.webview.onDidReceiveMessage(async (msg) => {
      const data = getCustomizations(this.context);

      switch (msg.type) {
        case 'ready':
          this.sendState(data, getGeneralSettings(this.context), getNotificationSettings(this.context));
          break;

        case 'saveApiKey': {
          const key = String(msg.apiKey || '').trim();
          await this.context.secrets.store('ridaCode.geminiApiKey', key);
          vscode.window.showInformationMessage('RiDa Code: Gemini API Key saved.');
          await vscode.commands.executeCommand('ridaCode.refreshApiKeyStatus', Boolean(key));
          break;
        }

        case 'updateGeneral': {
          const current = getGeneralSettings(this.context);
          const patch = (msg.patch || {}) as Partial<GeneralSettings>;
          const updated: GeneralSettings = {
            ...current,
            ...patch,
            toolPermissions: patch.toolPermissions
              ? { ...(current.toolPermissions || {}), ...patch.toolPermissions }
              : current.toolPermissions
          };
          await saveGeneralSettings(this.context, updated);
          this.sendState(data, updated, getNotificationSettings(this.context));
          await vscode.commands.executeCommand('ridaCode.refreshGeneralSettings', updated);
          break;
        }

        case 'updateNotifications': {
          const current = getNotificationSettings(this.context);
          const updated: NotificationSettings = { ...current, ...msg.patch };
          await saveNotificationSettings(this.context, updated);
          this.sendState(data, getGeneralSettings(this.context), updated);
          break;
        }

        case 'updateBrowser': {
          const current = getBrowserSettings(this.context);
          const updated: BrowserSettings = { ...current, ...msg.patch };
          await saveBrowserSettings(this.context, updated);
          this.sendState(data, getGeneralSettings(this.context), getNotificationSettings(this.context), updated);
          break;
        }

        case 'updateAppearance': {
          const current = getAppearanceSettings(this.context);
          const updated: AppearanceSettings = { ...current, ...msg.patch };
          await saveAppearanceSettings(this.context, updated);
          this.sendState(data, getGeneralSettings(this.context));
          await vscode.commands.executeCommand('ridaCode.refreshAppearanceSettings', updated);
          break;
        }

        case 'addItem': {
          const cat = msg.category as keyof CustomizationsData;
          const item: CustomItem = {
            id: `${cat}-${Date.now()}`,
            name: String(msg.name || 'untitled').trim(),
            description: String(msg.description || '').trim(),
            content: String(msg.content || '').trim(),
            enabled: true,
            scope: 'Global'
          };
          data[cat].push(item);
          await saveCustomizations(this.context, data);
          this.sendState(data, getGeneralSettings(this.context));
          break;
        }

        case 'toggleItem': {
          const cat = msg.category as keyof CustomizationsData;
          const target = data[cat].find((i) => i.id === msg.id);
          if (target) {
            target.enabled = !target.enabled;
            await saveCustomizations(this.context, data);
            this.sendState(data, getGeneralSettings(this.context));
          }
          break;
        }

        case 'deleteItem': {
          const cat = msg.category as keyof CustomizationsData;
          data[cat] = data[cat].filter((i) => i.id !== msg.id);
          await saveCustomizations(this.context, data);
          this.sendState(data, getGeneralSettings(this.context));
          break;
        }
      }
    });
  }

  public static show(context: vscode.ExtensionContext): void {
    if (SettingsPanel.currentPanel) {
      SettingsPanel.currentPanel.panel.reveal(vscode.ViewColumn.One);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      'ridaCode.settings',
      'RiDa Code Settings',
      vscode.ViewColumn.One,
      { enableScripts: true, retainContextWhenHidden: true }
    );

    SettingsPanel.currentPanel = new SettingsPanel(panel, context);
  }

  private sendState(
    data: CustomizationsData,
    general: GeneralSettings,
    notifications?: NotificationSettings,
    browser?: BrowserSettings
  ): void {
    const tokens = {
      rules: estimateTokens(data.rules),
      skills: estimateTokens(data.skills),
      subagents: estimateTokens(data.subagents),
      mcpTools: estimateTokens(data.mcpTools)
    };
    this.panel.webview.postMessage({
      type: 'state',
      data,
      tokens,
      general,
      notifications: notifications || getNotificationSettings(this.context),
      browser: browser || getBrowserSettings(this.context)
    });
  }

  private getHtml(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>RiDa Code Settings</title>
  <style>
    :root {
      --bg: #181818;
      --sidebar: #1f1f1f;
      --card: #222223;
      --border: rgba(255,255,255,0.1);
      --fg: #cccccc;
      --muted: rgba(204,204,204,0.55);
      --blue: #3b82f6;
      --green: #86efac;
      --purple: #a855f7;
      --yellow: #eab308;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: var(--vscode-font-family, -apple-system, sans-serif);
      background: var(--bg);
      color: var(--fg);
      display: flex;
      height: 100vh;
      font-size: 13px;
    }
    nav {
      width: 210px;
      background: var(--sidebar);
      border-right: 1px solid var(--border);
      padding: 16px 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .nav-title {
      font-size: 11px;
      color: var(--muted);
      padding: 6px 10px 4px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .nav-item {
      padding: 7px 10px;
      border-radius: 6px;
      cursor: pointer;
      color: var(--fg);
    }
    .nav-item:hover { background: rgba(255,255,255,0.06); }
    .nav-item.active { background: rgba(255,255,255,0.1); font-weight: 600; }
    main {
      flex: 1;
      overflow-y: auto;
      padding: 28px 36px;
      max-width: 860px;
    }
    h1 { margin: 0 0 4px; font-size: 20px; }
    .subtitle { color: var(--muted); margin-bottom: 22px; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px 18px;
      margin-bottom: 20px;
    }
    .bar-row { margin: 12px 0; }
    .bar-header { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 6px; }
    .bar-track {
      height: 8px;
      background: rgba(255,255,255,0.08);
      border-radius: 4px;
      overflow: hidden;
      display: flex;
    }
    .bar-seg { height: 100%; }
    .breakdown-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 6px 0;
      font-size: 12px;
    }
    .dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      margin-right: 8px;
    }
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin: 18px 0 10px;
    }
    .btn {
      background: #0e639c;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 6px 12px;
      cursor: pointer;
      font-size: 12px;
    }
    .btn-ghost {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--fg);
      border-radius: 6px;
      padding: 4px 8px;
      cursor: pointer;
      font-size: 11px;
    }
    .item-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 8px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    .badge {
      font-size: 10px;
      padding: 2px 6px;
      border-radius: 4px;
      background: rgba(255,255,255,0.08);
      color: var(--muted);
      margin-left: 6px;
    }
    .add-form {
      display: none;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 14px;
    }
    .add-form.visible { display: flex; }
    input, textarea {
      background: #181818;
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 7px 10px;
      font-family: inherit;
      font-size: 12px;
    }
    .seg-group {
      display: inline-flex;
      background: #181818;
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 2px;
      gap: 2px;
    }
    .seg-btn {
      background: transparent;
      border: none;
      color: var(--muted);
      padding: 5px 10px;
      border-radius: 4px;
      cursor: pointer;
      font-size: 12px;
    }
    .seg-btn.active {
      background: rgba(255,255,255,0.12);
      color: var(--fg);
      font-weight: 500;
    }
    .setting-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 0;
      border-bottom: 1px solid var(--border);
    }
    .setting-row:last-child { border-bottom: none; }
    select {
      background: #181818;
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 5px 10px;
      font-size: 12px;
    }
    .preset-wrap { position: relative; }
    .preset-trigger {
      min-width: 148px;
      display: inline-flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: rgba(255,255,255,0.06);
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
    }
    .preset-trigger:hover { background: rgba(255,255,255,0.1); }
    .preset-menu {
      display: none;
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      width: 340px;
      background: #232326;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 10px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.55);
      padding: 6px;
      z-index: 60;
    }
    .preset-menu.open { display: block; }
    .preset-opt {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 10px;
      border-radius: 7px;
      cursor: pointer;
    }
    .preset-opt:hover { background: rgba(255,255,255,0.06); }
    .preset-opt-title { font-size: 13px; font-weight: 500; color: var(--fg); }
    .preset-opt-desc { font-size: 12px; color: var(--muted); margin-top: 2px; line-height: 1.35; }
    .preset-opt-check { font-size: 13px; color: var(--fg); width: 16px; text-align: right; flex-shrink: 0; }
    .btn-pill {
      background: rgba(255,255,255,0.06);
      border: 1px solid var(--border);
      color: var(--fg);
      border-radius: 6px;
      padding: 6px 12px;
      cursor: pointer;
      font-size: 12px;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background 0.15s, border-color 0.15s;
    }
    .btn-pill:hover { background: rgba(255,255,255,0.11); border-color: rgba(255,255,255,0.2); }
    .perm-subpanel {
      display: none;
      flex-direction: column;
      gap: 6px;
      background: rgba(255,255,255,0.025);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 14px;
      margin: 2px 0 12px;
    }
    .perm-subpanel.visible { display: flex; }
    .tool-perm-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 7px 0;
      border-bottom: 1px solid rgba(255,255,255,0.05);
    }
    .tool-perm-row:last-child { border-bottom: none; }
    .tool-perm-name { font-size: 12px; font-weight: 500; color: var(--fg); }
    .tool-perm-sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
    .tool-perm-sub code { font-family: monospace; color: #9cdcfe; background: rgba(255,255,255,0.06); padding: 1px 4px; border-radius: 4px; }
    .seg-btn[data-mode="Allow"].active { background: rgba(74, 222, 128, 0.15); color: #4ade80; }
    .seg-btn[data-mode="Ask"].active { background: rgba(250, 204, 21, 0.16); color: #facc15; }
    .seg-btn[data-mode="Deny"].active { background: rgba(248, 113, 113, 0.16); color: #f87171; }
    .net-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .net-field { display: flex; flex-direction: column; gap: 5px; }
    .net-field label { font-size: 11px; font-weight: 500; color: var(--muted); }
    .net-field textarea { font-family: monospace; font-size: 11px; line-height: 1.45; resize: vertical; }
    .page { display: none; }
    .page.active { display: block; }
  </style>
</head>
<body>
  <nav>
    <div class="nav-title">Settings</div>
    <div class="nav-item active" data-tab="general">General</div>
    <div class="nav-item" data-tab="appearance">Appearance</div>
    <div class="nav-item" data-tab="notifications">Notifications</div>
    <div class="nav-item" data-tab="browser">Browser</div>
    <div class="nav-title" style="margin-top:10px;">Customizations</div>
    <div class="nav-item" data-tab="rules">Rules</div>
    <div class="nav-item" data-tab="skills">Skills</div>
    <div class="nav-item" data-tab="subagents">Subagents</div>
    <div class="nav-item" data-tab="mcpTools">MCP Tools</div>
  </nav>

  <main>
    <!-- General Page -->
    <div id="pageGeneral" class="page active">
      <h1>General</h1>
      <div class="subtitle">Configure agent execution, queued message delivery, and permissions.</div>

      <div style="font-weight:600;margin-bottom:4px;">Gemini API</div>
      <div style="color:var(--muted);font-size:12px;margin-bottom:10px;">Official Gemini API Key from Google AI Studio (stored securely in VS Code SecretStorage).</div>
      <div class="card" style="padding:12px 16px;display:flex;gap:8px;align-items:center;">
        <input id="settingsApiKey" type="password" placeholder="Paste Gemini API Key (AIza...)..." style="flex:1;" />
        <button class="btn" id="btnSaveSettingsKey">Save</button>
      </div>

      <div style="font-weight:600;margin-bottom:4px;">Global Permissions</div>
      <div style="color:var(--muted);font-size:12px;margin-bottom:10px;">Configure global allowed and denied resource permissions.</div>
      <div class="card" style="padding:4px 16px;">
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Permission preset</div>
            <div style="color:var(--muted);font-size:12px;">Controls the actions the agent can take.</div>
          </div>
          <div class="preset-wrap" id="presetWrap">
            <button type="button" class="preset-trigger" id="presetTrigger">
              <span id="presetLabel">Turbo</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="opacity:0.7;"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <div class="preset-menu" id="presetMenu">
              <div class="preset-opt" data-preset="Strict">
                <div>
                  <div class="preset-opt-title">Strict</div>
                  <div class="preset-opt-desc">Ask confirmation before file writes, edits, terminal, and MCP actions.</div>
                </div>
                <span class="preset-opt-check"></span>
              </div>
              <div class="preset-opt" data-preset="Balanced">
                <div>
                  <div class="preset-opt-title">Balanced</div>
                  <div class="preset-opt-desc">Auto-approve file edits; ask before running terminal commands.</div>
                </div>
                <span class="preset-opt-check"></span>
              </div>
              <div class="preset-opt" data-preset="Turbo">
                <div>
                  <div class="preset-opt-title">Turbo</div>
                  <div class="preset-opt-desc">Run all commands and tool actions without restrictions.</div>
                </div>
                <span class="preset-opt-check">✓</span>
              </div>
            </div>
          </div>
        </div>
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Tool permissions <span class="badge" id="toolPermsBadge">6</span></div>
            <div style="color:var(--muted);font-size:12px;">Modify permissions for file, terminal, and MCP tools.</div>
          </div>
          <button type="button" class="btn-pill" id="btnToolPerms"><span>Open</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="opacity:0.7;transition:transform 0.15s;"><polyline points="6 9 12 15 18 9"/></svg></button>
        </div>
        <div id="toolPermsBox" class="perm-subpanel">
          <div class="tool-perm-row"><div><div class="tool-perm-name">Read Files</div><div class="tool-perm-sub"><code>read_file</code> · Read workspace & artifact files</div></div><div class="seg-group" data-tool="read_file"><button type="button" class="seg-btn active" data-mode="Allow">Allow</button><button type="button" class="seg-btn" data-mode="Ask">Ask</button><button type="button" class="seg-btn" data-mode="Deny">Deny</button></div></div>
          <div class="tool-perm-row"><div><div class="tool-perm-name">Write Files</div><div class="tool-perm-sub"><code>write_file</code> · Create or overwrite project files</div></div><div class="seg-group" data-tool="write_file"><button type="button" class="seg-btn active" data-mode="Allow">Allow</button><button type="button" class="seg-btn" data-mode="Ask">Ask</button><button type="button" class="seg-btn" data-mode="Deny">Deny</button></div></div>
          <div class="tool-perm-row"><div><div class="tool-perm-name">Edit Files</div><div class="tool-perm-sub"><code>edit_file</code> · Apply targeted edits to files</div></div><div class="seg-group" data-tool="edit_file"><button type="button" class="seg-btn active" data-mode="Allow">Allow</button><button type="button" class="seg-btn" data-mode="Ask">Ask</button><button type="button" class="seg-btn" data-mode="Deny">Deny</button></div></div>
          <div class="tool-perm-row"><div><div class="tool-perm-name">Terminal Commands</div><div class="tool-perm-sub"><code>run_command</code> · Execute shell commands</div></div><div class="seg-group" data-tool="run_command"><button type="button" class="seg-btn active" data-mode="Allow">Allow</button><button type="button" class="seg-btn" data-mode="Ask">Ask</button><button type="button" class="seg-btn" data-mode="Deny">Deny</button></div></div>
          <div class="tool-perm-row"><div><div class="tool-perm-name">Browser Fetch</div><div class="tool-perm-sub"><code>browser_fetch</code> · Fetch external web URLs</div></div><div class="seg-group" data-tool="browser_fetch"><button type="button" class="seg-btn active" data-mode="Allow">Allow</button><button type="button" class="seg-btn" data-mode="Ask">Ask</button><button type="button" class="seg-btn" data-mode="Deny">Deny</button></div></div>
          <div class="tool-perm-row"><div><div class="tool-perm-name">MCP Tools</div><div class="tool-perm-sub"><code>call_mcp_tool</code> · Invoke external MCP servers</div></div><div class="seg-group" data-tool="call_mcp_tool"><button type="button" class="seg-btn active" data-mode="Allow">Allow</button><button type="button" class="seg-btn" data-mode="Ask">Ask</button><button type="button" class="seg-btn" data-mode="Deny">Deny</button></div></div>
        </div>
        <div class="setting-row" style="border-bottom:none;">
          <div>
            <div style="font-weight:500;">Network access rules <span class="badge" id="netRulesBadge">1</span></div>
            <div style="color:var(--muted);font-size:12px;">Configure allowed and denied URLs for reading.</div>
          </div>
          <button type="button" class="btn-pill" id="btnNetRules"><span>Open</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="opacity:0.7;transition:transform 0.15s;"><polyline points="6 9 12 15 18 9"/></svg></button>
        </div>
        <div id="netRulesBox" class="perm-subpanel">
          <div class="net-grid">
            <div class="net-field">
              <label>Allowed domains (* = all, 1 per line)</label>
              <textarea id="netAllowInput" rows="3" placeholder="*"></textarea>
            </div>
            <div class="net-field">
              <label>Denied domains (overrides allowlist)</label>
              <textarea id="netDenyInput" rows="3" placeholder="e.g. localhost, *.internal.corp"></textarea>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
            <button type="button" class="btn-pill" id="btnCancelNetRules">Cancel</button>
            <button type="button" class="btn" id="btnSaveNetRules">Save Rules</button>
          </div>
        </div>
      </div>

      <div style="font-weight:600;margin:18px 0 10px;">Input Box</div>
      <div class="card" style="padding:4px 16px;">
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Queued messages</div>
            <div style="color:var(--muted);font-size:12px;">Configure when follow-up messages are sent.</div>
          </div>
          <div class="seg-group" id="queueSeg">
            <button class="seg-btn active" data-val="Queue">Queue</button>
            <button class="seg-btn" data-val="Send Immediately">Send Immediately</button>
          </div>
        </div>
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Send message</div>
            <div style="color:var(--muted);font-size:12px;">Choose which key sends a message in the chat composer.</div>
          </div>
          <div class="seg-group" id="sendKeySeg">
            <button class="seg-btn active" data-val="Enter">Enter</button>
            <button class="seg-btn" data-val="Ctrl+Enter">Ctrl+Enter</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Appearance Page -->
    <div id="pageAppearance" class="page">
      <h1>Appearance</h1>
      <div class="subtitle">Configure the agent's visual theme and display preferences.</div>
      <div style="font-weight:600;margin-bottom:10px;">Chat</div>
      <div class="card" style="padding:4px 16px;">
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Conversation steps</div>
            <div style="color:var(--muted);font-size:12px;">Choose how much detail is shown during a conversation.</div>
          </div>
          <div class="seg-group" id="stepsSeg">
            <button class="seg-btn active" data-val="Default">Default</button>
            <button class="seg-btn" data-val="Verbose">Verbose</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Notifications Page -->
    <div id="pageNotifications" class="page">
      <h1>Notifications</h1>
      <div class="subtitle">Configure VS Code notifications for agent events.</div>
      <div class="card" style="padding:4px 16px;">
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Agent turn complete</div>
            <div style="color:var(--muted);font-size:12px;">Show a notification when RiDa Code finishes responding.</div>
          </div>
          <input type="checkbox" id="chkNotifyComplete" checked />
        </div>
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Agent errors</div>
            <div style="color:var(--muted);font-size:12px;">Show a notification when an API or tool error occurs.</div>
          </div>
          <input type="checkbox" id="chkNotifyError" checked />
        </div>
      </div>
    </div>

    <!-- Browser Page -->
    <div id="pageBrowser" class="page">
      <h1>Browser</h1>
      <div class="subtitle">Configure built-in browser, link opening, and browser subagent preferences.</div>
      <div style="font-weight:600;margin-bottom:10px;">Browser Subagent</div>
      <div class="card" style="padding:4px 16px;">
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Browser JavaScript execution policy</div>
            <div style="color:var(--muted);font-size:12px;">Controls whether the agent can run custom JavaScript to automate complex browser actions.</div>
          </div>
          <select id="browserJsPolicy">
            <option value="Request Review">Request Review</option>
            <option value="Always Allow">Always Allow</option>
            <option value="Deny">Deny</option>
          </select>
        </div>
        <div class="setting-row">
          <div>
            <div style="font-weight:500;">Browser actuation rules</div>
            <div style="color:var(--muted);font-size:12px;">Configure allowed and denied URLs for the browser subagent (invoked with /browser).</div>
          </div>
          <button class="btn-ghost" id="btnEditBrowserRules">Edit</button>
        </div>
      </div>
      <div id="browserRulesBox" class="card add-form">
        <textarea id="browserRulesInput" rows="3" placeholder="Allowed/denied URLs (one per line)..."></textarea>
        <div style="display:flex;justify-content:flex-end;">
          <button class="btn" id="btnSaveBrowserRules">Save Rules</button>
        </div>
      </div>
    </div>

    <!-- Customizations Page -->
    <div id="pageCustom" class="page">
    <h1>Customizations</h1>
    <div class="subtitle">Manage Rules, Skills, Subagents, and MCP Tools for RiDa Code.</div>

    <div class="card">
      <div style="font-size:12px;color:var(--muted);margin-bottom:10px;">
        Token usage breakdown from active customizations (budget: 20,000 tokens).
      </div>
      <div class="bar-row">
        <div class="bar-header"><span>Rules</span><span id="rulesTokenText">0 / 20,000 tokens</span></div>
        <div class="bar-track"><div id="rulesBar" class="bar-seg" style="background:var(--blue);width:0%"></div></div>
      </div>
      <div class="bar-row">
        <div class="bar-header"><span>Other Customizations</span><span id="otherTokenText">0 / 20,000 tokens</span></div>
        <div class="bar-track">
          <div id="skillsBar" class="bar-seg" style="background:var(--green);width:0%"></div>
          <div id="subagentsBar" class="bar-seg" style="background:var(--purple);width:0%"></div>
          <div id="mcpBar" class="bar-seg" style="background:var(--yellow);width:0%"></div>
        </div>
      </div>
      <div class="breakdown-row"><span><span class="dot" style="background:var(--blue)"></span>Rules</span><span id="bdRules">0 tokens</span></div>
      <div class="breakdown-row"><span><span class="dot" style="background:var(--green)"></span>Skills</span><span id="bdSkills">0 tokens</span></div>
      <div class="breakdown-row"><span><span class="dot" style="background:var(--purple)"></span>Subagents</span><span id="bdSubagents">0 tokens</span></div>
      <div class="breakdown-row"><span><span class="dot" style="background:var(--yellow)"></span>MCP Tools</span><span id="bdMcp">0 tokens</span></div>
    </div>

    <div class="section-header">
      <h2 id="tabTitle" style="margin:0;font-size:15px;">Rules</h2>
      <button class="btn" id="btnShowAdd">+ Add</button>
    </div>

    <div id="addForm" class="card add-form">
      <input id="newName" placeholder="Name (e.g. typescript-strict)" />
      <input id="newDesc" placeholder="Short description" />
      <textarea id="newContent" rows="3" placeholder="Prompt / instruction / MCP command or URL..."></textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn-ghost" id="btnCancelAdd">Cancel</button>
        <button class="btn" id="btnSaveAdd">Save</button>
      </div>
    </div>

    <div id="itemsList"></div>
    </div>
  </main>

  <script>
    const vscode = acquireVsCodeApi();
    let currentTab = 'general';
    let stateData = null;

    const tabTitles = { rules: 'Rules', skills: 'Skills', subagents: 'Subagents', mcpTools: 'MCP Tools' };

    document.querySelectorAll('.nav-item').forEach((el) => {
      el.onclick = () => {
        document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
        el.classList.add('active');
        currentTab = el.dataset.tab;
        document.getElementById('pageGeneral').classList.remove('active');
        document.getElementById('pageAppearance').classList.remove('active');
        document.getElementById('pageNotifications').classList.remove('active');
        document.getElementById('pageBrowser').classList.remove('active');
        document.getElementById('pageCustom').classList.remove('active');
        if (currentTab === 'general') {
          document.getElementById('pageGeneral').classList.add('active');
        } else if (currentTab === 'appearance') {
          document.getElementById('pageAppearance').classList.add('active');
        } else if (currentTab === 'notifications') {
          document.getElementById('pageNotifications').classList.add('active');
        } else if (currentTab === 'browser') {
          document.getElementById('pageBrowser').classList.add('active');
        } else {
          document.getElementById('pageCustom').classList.add('active');
          document.getElementById('tabTitle').textContent = tabTitles[currentTab];
          renderList();
        }
      };
    });

    document.querySelectorAll('#stepsSeg .seg-btn').forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll('#stepsSeg .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        vscode.postMessage({ type: 'updateAppearance', patch: { conversationSteps: btn.dataset.val } });
      };
    });
    document.getElementById('btnSaveSettingsKey').onclick = () => {
      const val = document.getElementById('settingsApiKey').value;
      vscode.postMessage({ type: 'saveApiKey', apiKey: val });
      document.getElementById('settingsApiKey').value = '';
    };
    const PRESET_DEFAULTS = {
      Turbo: { read_file: 'Allow', write_file: 'Allow', edit_file: 'Allow', run_command: 'Allow', browser_fetch: 'Allow', call_mcp_tool: 'Allow' },
      Balanced: { read_file: 'Allow', write_file: 'Allow', edit_file: 'Allow', run_command: 'Ask', browser_fetch: 'Allow', call_mcp_tool: 'Allow' },
      Strict: { read_file: 'Allow', write_file: 'Ask', edit_file: 'Ask', run_command: 'Ask', browser_fetch: 'Allow', call_mcp_tool: 'Ask' }
    };
    const presetWrap = document.getElementById('presetWrap');
    const presetTrigger = document.getElementById('presetTrigger');
    const presetLabel = document.getElementById('presetLabel');
    const presetMenu = document.getElementById('presetMenu');
    function setPresetUI(preset) {
      presetLabel.textContent = preset || 'Turbo';
      presetMenu.querySelectorAll('.preset-opt').forEach((opt) => {
        opt.querySelector('.preset-opt-check').textContent = opt.dataset.preset === preset ? '✓' : '';
      });
    }
    presetTrigger.onclick = (e) => {
      e.stopPropagation();
      presetMenu.classList.toggle('open');
    };
    presetMenu.querySelectorAll('.preset-opt').forEach((opt) => {
      opt.onclick = (e) => {
        e.stopPropagation();
        const preset = opt.dataset.preset;
        setPresetUI(preset);
        presetMenu.classList.remove('open');
        vscode.postMessage({
          type: 'updateGeneral',
          patch: { permissionPreset: preset, toolPermissions: PRESET_DEFAULTS[preset] || PRESET_DEFAULTS.Turbo }
        });
      };
    });
    document.addEventListener('click', (e) => {
      if (!presetWrap.contains(e.target)) presetMenu.classList.remove('open');
    });
    function setPillButtonState(btn, open) {
      btn.querySelector('span').textContent = open ? 'Close' : 'Open';
      const svg = btn.querySelector('svg');
      if (svg) svg.style.transform = open ? 'rotate(180deg)' : 'rotate(0deg)';
    }
    const btnToolPerms = document.getElementById('btnToolPerms');
    const btnNetRules = document.getElementById('btnNetRules');
    btnToolPerms.onclick = () => {
      const open = document.getElementById('toolPermsBox').classList.toggle('visible');
      setPillButtonState(btnToolPerms, open);
    };
    document.querySelectorAll('#toolPermsBox .seg-group[data-tool]').forEach((grp) => {
      const toolName = grp.dataset.tool;
      grp.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.onclick = () => {
          grp.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const patchPerms = {};
          patchPerms[toolName] = btn.dataset.mode;
          vscode.postMessage({ type: 'updateGeneral', patch: { toolPermissions: patchPerms } });
        };
      });
    });
    btnNetRules.onclick = () => {
      const open = document.getElementById('netRulesBox').classList.toggle('visible');
      setPillButtonState(btnNetRules, open);
    };
    document.getElementById('btnCancelNetRules').onclick = () => {
      document.getElementById('netRulesBox').classList.remove('visible');
      setPillButtonState(btnNetRules, false);
    };
    document.getElementById('btnSaveNetRules').onclick = () => {
      const allowList = document.getElementById('netAllowInput').value.split(/\\r?\\n/).map((s) => s.trim()).filter(Boolean);
      const denyList = document.getElementById('netDenyInput').value.split(/\\r?\\n/).map((s) => s.trim()).filter(Boolean);
      vscode.postMessage({
        type: 'updateGeneral',
        patch: { networkAllowedDomains: allowList.length ? allowList : ['*'], networkDeniedDomains: denyList }
      });
      document.getElementById('netRulesBox').classList.remove('visible');
      setPillButtonState(btnNetRules, false);
    };
    document.getElementById('chkNotifyComplete').onchange = (e) => {
      vscode.postMessage({ type: 'updateNotifications', patch: { notifyOnComplete: e.target.checked } });
    };
    document.getElementById('browserJsPolicy').onchange = (e) => {
      vscode.postMessage({ type: 'updateBrowser', patch: { jsExecutionPolicy: e.target.value } });
    };
    document.getElementById('btnEditBrowserRules').onclick = () => {
      document.getElementById('browserRulesBox').classList.toggle('visible');
    };
    document.getElementById('btnSaveBrowserRules').onclick = () => {
      const rules = document.getElementById('browserRulesInput').value;
      vscode.postMessage({ type: 'updateBrowser', patch: { actuationRules: rules } });
      document.getElementById('browserRulesBox').classList.remove('visible');
    };
    document.getElementById('chkNotifyError').onchange = (e) => {
      vscode.postMessage({ type: 'updateNotifications', patch: { notifyOnError: e.target.checked } });
    };

    document.querySelectorAll('#queueSeg .seg-btn').forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll('#queueSeg .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        vscode.postMessage({ type: 'updateGeneral', patch: { queuedMessages: btn.dataset.val } });
      };
    });

    document.querySelectorAll('#sendKeySeg .seg-btn').forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll('#sendKeySeg .seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        vscode.postMessage({ type: 'updateGeneral', patch: { sendMessageKey: btn.dataset.val } });
      };
    });

    document.getElementById('btnShowAdd').onclick = () => document.getElementById('addForm').classList.add('visible');
    document.getElementById('btnCancelAdd').onclick = () => document.getElementById('addForm').classList.remove('visible');
    document.getElementById('btnSaveAdd').onclick = () => {
      const name = document.getElementById('newName').value.trim();
      const description = document.getElementById('newDesc').value.trim();
      const content = document.getElementById('newContent').value.trim();
      if (!name) return;
      vscode.postMessage({ type: 'addItem', category: currentTab, name, description, content });
      document.getElementById('newName').value = '';
      document.getElementById('newDesc').value = '';
      document.getElementById('newContent').value = '';
      document.getElementById('addForm').classList.remove('visible');
    };

    function renderList() {
      if (!stateData) return;
      const list = document.getElementById('itemsList');
      list.innerHTML = '';
      const items = stateData[currentTab] || [];
      items.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML =
          '<div>' +
            '<strong>' + item.name + '</strong><span class="badge">' + item.scope + '</span>' +
            '<div style="color:var(--muted);font-size:12px;margin-top:4px;">' + (item.description || item.content) + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;">' +
            '<button class="btn-ghost toggle-btn">' + (item.enabled ? 'Enabled' : 'Disabled') + '</button>' +
            '<button class="btn-ghost del-btn">Delete</button>' +
          '</div>';
        card.querySelector('.toggle-btn').onclick = () => vscode.postMessage({ type: 'toggleItem', category: currentTab, id: item.id });
        card.querySelector('.del-btn').onclick = () => vscode.postMessage({ type: 'deleteItem', category: currentTab, id: item.id });
        list.appendChild(card);
      });
    }

    window.addEventListener('message', (event) => {
      const msg = event.data;
      if (msg.type === 'state') {
        stateData = msg.data;
        const t = msg.tokens;
        const budget = 20000;
        const other = t.skills + t.subagents + t.mcpTools;
        document.getElementById('rulesTokenText').textContent = t.rules + ' / 20,000 tokens';
        document.getElementById('otherTokenText').textContent = other + ' / 20,000 tokens';
        document.getElementById('rulesBar').style.width = Math.min(100, (t.rules / budget) * 100) + '%';
        document.getElementById('skillsBar').style.width = Math.min(100, (t.skills / budget) * 100) + '%';
        document.getElementById('subagentsBar').style.width = Math.min(100, (t.subagents / budget) * 100) + '%';
        document.getElementById('mcpBar').style.width = Math.min(100, (t.mcpTools / budget) * 100) + '%';
        document.getElementById('bdRules').textContent = t.rules + ' tokens';
        document.getElementById('bdSkills').textContent = t.skills + ' tokens';
        document.getElementById('bdSubagents').textContent = t.subagents + ' tokens';
        document.getElementById('bdMcp').textContent = t.mcpTools + ' tokens';
        if (msg.general) {
          setPresetUI(msg.general.permissionPreset);
          const perms = msg.general.toolPermissions || {};
          let allowCount = 0;
          let restrictedCount = 0;
          document.querySelectorAll('#toolPermsBox .seg-group[data-tool]').forEach((grp) => {
            const mode = perms[grp.dataset.tool] || 'Allow';
            grp.querySelectorAll('.seg-btn').forEach((b) => {
              b.classList.toggle('active', b.dataset.mode === mode);
            });
            if (mode === 'Allow') allowCount++;
            else restrictedCount++;
          });
          document.getElementById('toolPermsBadge').textContent = restrictedCount > 0
            ? allowCount + ' Allow · ' + restrictedCount + ' Restricted'
            : String(allowCount || 6);
          const allows = Array.isArray(msg.general.networkAllowedDomains) ? msg.general.networkAllowedDomains : ['*'];
          const denies = Array.isArray(msg.general.networkDeniedDomains) ? msg.general.networkDeniedDomains : [];
          document.getElementById('netAllowInput').value = allows.join('\\n');
          document.getElementById('netDenyInput').value = denies.join('\\n');
          document.getElementById('netRulesBadge').textContent = String(allows.length + denies.length);
          document.querySelectorAll('#queueSeg .seg-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.val === msg.general.queuedMessages);
          });
          document.querySelectorAll('#sendKeySeg .seg-btn').forEach((b) => {
            b.classList.toggle('active', b.dataset.val === msg.general.sendMessageKey);
          });
        }
        renderList();
      }
    });

    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
  }
}
