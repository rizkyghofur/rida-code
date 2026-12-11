import * as vscode from 'vscode';
import { ChatViewProvider } from './ChatViewProvider';
import { SettingsPanel } from './SettingsPanel';

export function activate(context: vscode.ExtensionContext) {
  const provider = new ChatViewProvider(context);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(ChatViewProvider.viewType, provider, {
      webviewOptions: { retainContextWhenHidden: true }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('ridaCode.focus', async () => {
      await vscode.commands.executeCommand('ridaCode.chatView.focus');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('ridaCode.setApiKey', async () => {
      const key = await vscode.window.showInputBox({
        prompt: 'Enter your official Gemini API Key (from Google AI Studio)',
        password: true,
        ignoreFocusOut: true
      });
      if (key !== undefined) {
        await context.secrets.store('ridaCode.geminiApiKey', key.trim());
        vscode.window.showInformationMessage('RiDa Code: Gemini API Key saved.');
        provider.notifyApiKeyStatus(Boolean(key.trim()));
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('ridaCode.clearChat', () => {
      provider.clearHistory();
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('ridaCode.openSettings', () => {
      SettingsPanel.show(context);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('ridaCode.refreshApiKeyStatus', (hasKey: boolean) => {
      provider.notifyApiKeyStatus(hasKey);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('ridaCode.refreshGeneralSettings', (general: unknown) => {
      provider.notifyGeneralSettings(general);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('ridaCode.refreshAppearanceSettings', (appearance: unknown) => {
      provider.notifyAppearanceSettings(appearance);
    })
  );
}

export function deactivate() {}
