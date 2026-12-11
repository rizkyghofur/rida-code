import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";
import { ChildProcessWithoutNullStreams, execFile, spawn } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);
import { GeminiContent, runGeminiAgentTurn } from "./geminiClient";
import { stopBackgroundTask } from "./agentTools";
import { SettingsPanel } from "./SettingsPanel";
import {
  ConversationMessage,
  ConversationRecord,
  SavedAttachmentRef,
  buildCustomizationsPrompt,
  getAppearanceSettings,
  getBrowserSettings,
  getConversations,
  getGeneralSettings,
  getNotificationSettings,
  saveConversations,
} from "./settingsStore";
import { getWebviewHtml } from "./webviewHtml";

interface AttachmentItem {
  type: "file" | "folder" | "url";
  label: string;
  pathOrUrl: string;
  content?: string;
  mimeType?: string;
  base64Data?: string;
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const MIME_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".mp3": "audio/mp3",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
};

export class ChatViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = "ridaCode.chatView";
  private view?: vscode.WebviewView;
  private history: GeminiContent[] = [];
  private uiMessages: ConversationMessage[] = [];
  private currentConvId: string = `conv-${Date.now()}`;
  private currentConvTitle: string | null = null;
  private thinkingEffort: string = "Medium";
  private abortController?: AbortController;
  private recProcess?: ChildProcessWithoutNullStreams;
  private recFilePath?: string;

  constructor(private readonly context: vscode.ExtensionContext) {}

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.onDidDispose(() => {
      if (this.recProcess) {
        this.recProcess.kill();
        this.recProcess = undefined;
      }
      if (this.recFilePath) {
        fs.promises.unlink(this.recFilePath).catch(() => {});
        this.recFilePath = undefined;
      }
    });
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        this.context.extensionUri,
        this.context.globalStorageUri,
        ...(vscode.workspace.workspaceFolders || []).map((f) => f.uri),
      ],
    };

    const geminiIconUri = webviewView.webview
      .asWebviewUri(
        vscode.Uri.joinPath(this.context.extensionUri, "media", "gemini.svg"),
      )
      .toString();
    webviewView.webview.html = getWebviewHtml(
      webviewView.webview,
      geminiIconUri,
    );

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      switch (msg.type) {
        case "ready": {
          const hasKey = Boolean(
            await this.context.secrets.get("ridaCode.geminiApiKey"),
          );
          const model = vscode.workspace
            .getConfiguration("ridaCode")
            .get<string>("model", "gemini-2.5-flash");
          const conversations = getConversations(this.context).map((c) => ({
            id: c.id,
            title: c.title,
            updatedAt: c.updatedAt,
            searchText: (c.uiMessages || []).map((m) => m.text).join(" "),
          }));
          this.view?.webview.postMessage({
            type: "init",
            hasKey,
            model,
            pcName: os.hostname(),
            general: getGeneralSettings(this.context),
            appearance: getAppearanceSettings(this.context),
            conversations,
            currentConvId: this.currentConvId,
            title: this.currentConvTitle || "New Conversation",
            messages: this.uiMessages.length ? this.hydrateMessagesForWebview(this.uiMessages) : undefined,
            artifacts: this.listConversationArtifacts(this.currentConvId),
          });
          if (hasKey) {
            await this.fetchAndSendModels();
          }
          break;
        }
        case "fetchModels": {
          await this.fetchAndSendModels();
          break;
        }
        case "newConversation": {
          this.clearHistory();
          break;
        }
        case "loadConversation": {
          const conv = getConversations(this.context).find(
            (c) => c.id === msg.id,
          );
          if (conv) {
            this.abortController?.abort();
            this.abortController = undefined;
            this.currentConvId = conv.id;
            this.currentConvTitle = conv.title;
            this.history = (conv.geminiHistory || []) as GeminiContent[];
            this.uiMessages = this.hydrateMessagesForWebview(conv.uiMessages || []);
            if (this.view) this.view.title = conv.title;
            this.view?.webview.postMessage({
              type: "conversationLoaded",
              id: conv.id,
              title: conv.title,
              messages: this.uiMessages,
              artifacts: this.listConversationArtifacts(conv.id),
            });
          }
          break;
        }
        case "deleteConversation": {
          const remaining = getConversations(this.context).filter(
            (c) => c.id !== msg.id,
          );
          await saveConversations(this.context, remaining);
          if (msg.id) {
            fs.promises.rm(this.getArtifactDir(String(msg.id)), { recursive: true, force: true }).catch(() => {});
          }
          this.sendConversationsList();
          break;
        }
        case "renameConversation": {
          const newTitle = await vscode.window.showInputBox({
            prompt: "Rename conversation",
            value: this.currentConvTitle || "New Conversation",
          });
          if (newTitle && newTitle.trim()) {
            this.currentConvTitle = newTitle.trim();
            if (this.view) this.view.title = this.currentConvTitle;
            const convs = getConversations(this.context);
            const target = convs.find((c) => c.id === this.currentConvId);
            if (target) {
              target.title = this.currentConvTitle;
              await saveConversations(this.context, convs);
              this.sendConversationsList();
            }
            this.view?.webview.postMessage({
              type: "titleUpdated",
              title: this.currentConvTitle,
            });
          }
          break;
        }
        case "pinConversation": {
          const convs = getConversations(this.context);
          const target = convs.find((c) => c.id === this.currentConvId);
          if (target) {
            target.pinned = !target.pinned;
            await saveConversations(this.context, convs);
            this.sendConversationsList();
          }
          break;
        }
        case "archiveConversation": {
          const convs = getConversations(this.context);
          const target = convs.find((c) => c.id === this.currentConvId);
          if (target) {
            target.archived = true;
            await saveConversations(this.context, convs);
            this.sendConversationsList();
          }
          this.clearHistory();
          break;
        }
        case "forkConversation": {
          const convs = getConversations(this.context);
          const forkId = `conv-${Date.now()}`;
          const forkTitle = `${this.currentConvTitle || "Conversation"} (Fork)`;
          this.currentConvId = forkId;
          this.currentConvTitle = forkTitle;
          if (this.view) this.view.title = forkTitle;
          if (this.uiMessages.length > 0) {
            await saveConversations(this.context, [
              {
                id: forkId,
                title: forkTitle,
                updatedAt: Date.now(),
                uiMessages: [...this.uiMessages],
                geminiHistory: [...this.history],
              },
              ...convs,
            ]);
            this.sendConversationsList();
          }
          this.view?.webview.postMessage({
            type: "titleUpdated",
            title: forkTitle,
          });
          break;
        }
        case "saveApiKey": {
          const key = String(msg.apiKey || "").trim();
          await this.context.secrets.store("ridaCode.geminiApiKey", key);
          this.notifyApiKeyStatus(Boolean(key));
          break;
        }
        case "pickFiles": {
          const uris = await vscode.window.showOpenDialog({
            canSelectMany: true,
            canSelectFiles: true,
            canSelectFolders: false,
            openLabel: "Attach Files",
          });
          if (uris?.length) {
            const items = await this.buildAttachmentsFromPaths(uris.map((u) => u.fsPath));
            if (items.length) {
              this.view?.webview.postMessage({ type: "attachmentsAdded", items });
            }
          }
          break;
        }
        case "attachPaths": {
          const rawPaths = Array.isArray(msg.paths) ? msg.paths.map((p: unknown) => String(p || "")) : [];
          const cleanPaths = rawPaths
            .map((p: string) => p.trim())
            .filter(Boolean)
            .map((p: string) => (p.startsWith("file://") ? vscode.Uri.parse(p).fsPath : p));
          const items = await this.buildAttachmentsFromPaths(cleanPaths);
          if (items.length) {
            this.view?.webview.postMessage({ type: "attachmentsAdded", items });
          }
          break;
        }
        case "pasteClipboardFiles": {
          if (process.platform === "win32") {
            try {
              const { stdout } = await execFileAsync(
                "powershell.exe",
                [
                  "-NoProfile",
                  "-STA",
                  "-Command",
                  "Add-Type -AssemblyName System.Windows.Forms; $f = [System.Windows.Forms.Clipboard]::GetFileDropList(); if ($f -and $f.Count -gt 0) { $f | ForEach-Object { $_ } }",
                ],
                { timeout: 3000 },
              );
              const filePaths = stdout
                .split(/\r?\n/)
                .map((s) => s.trim())
                .filter(Boolean);
              if (filePaths.length > 0) {
                const items = await this.buildAttachmentsFromPaths(filePaths);
                if (items.length) {
                  this.view?.webview.postMessage({ type: "attachmentsAdded", items });
                }
              }
            } catch {
              // Ignore clipboard read failure
            }
          }
          break;
        }
        case "pickFolder": {
          const uris = await vscode.window.showOpenDialog({
            canSelectMany: false,
            canSelectFiles: false,
            canSelectFolders: true,
            openLabel: "Attach Folder",
          });
          if (uris?.[0]) {
            const folderPath = uris[0].fsPath;
            const summary = await this.summarizeFolder(folderPath);
            this.view?.webview.postMessage({
              type: "attachmentsAdded",
              items: [
                {
                  type: "folder",
                  label: path.basename(folderPath) + "/",
                  pathOrUrl: folderPath,
                  content: summary,
                },
              ],
            });
          }
          break;
        }
        case "openBrowser": {
          const url = String(msg.url || "").trim();
          if (url) {
            await vscode.commands.executeCommand("simpleBrowser.show", url);
          }
          break;
        }
        case "getMentions": {
          const query = String(msg.query || "").toLowerCase();
          const files = await vscode.workspace.findFiles(
            "**/*",
            "**/{node_modules,.git,out,dist}/**",
            60,
          );
          const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || "";
          const fileItems = files
            .map((u) => {
              const rel = root
                ? path.relative(root, u.fsPath).replace(/\\/g, "/")
                : u.fsPath;
              return { label: rel, kind: "file", value: rel };
            })
            .filter((item) => item.label.toLowerCase().includes(query))
            .slice(0, 12);

          const builtins = [
            { label: "browser", kind: "tool", value: "browser" },
            { label: "terminal", kind: "tool", value: "terminal" },
            { label: "problems", kind: "tool", value: "problems" },
          ].filter((b) => b.label.includes(query));

          this.view?.webview.postMessage({
            type: "mentionsList",
            items: [...builtins, ...fileItems],
          });
          break;
        }
        case "sendMessage": {
          await this.handleUserMessage(
            String(msg.text || ""),
            (msg.attachments || []) as AttachmentItem[],
          );
          break;
        }
        case "retryLastTurn": {
          if (this.history.length === 0) {
            this.view?.webview.postMessage({ type: "turnComplete" });
            break;
          }
          await this.executeCurrentHistory();
          break;
        }
        case "stopGeneration": {
          this.abortController?.abort();
          break;
        }
        case "stopTask": {
          stopBackgroundTask(String(msg.taskId || ""));
          break;
        }
        case "clearChat": {
          this.clearHistory();
          break;
        }
        case "openSettings": {
          SettingsPanel.show(this.context);
          break;
        }
        case "messageSubagent": {
          const apiKey = await this.context.secrets.get("ridaCode.geminiApiKey");
          if (!apiKey) {
            this.view?.webview.postMessage({ type: "subagentReply", id: msg.id, reply: "Gemini API Key is not set." });
            break;
          }
          const model = vscode.workspace.getConfiguration("ridaCode").get<string>("model", "gemini-2.5-flash");
          const role = String(msg.role || "Assistant");
          const hist = Array.isArray(msg.history)
            ? (msg.history as Array<{ role: string; text: string }>).map((m) => ({
                role: m.role === "assistant" ? "model" : "user",
                parts: [{ text: String(m.text || "") }]
              }))
            : [{ role: "user", parts: [{ text: String(msg.text || "") }] }];
          const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
          try {
            const res = await fetch(endpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: `You are subagent "${role}". Answer concisely and accurately.` }] },
                contents: hist,
                generationConfig: { temperature: 0.2 }
              })
            });
            const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
            const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("\n").trim() || "(No response)";
            this.view?.webview.postMessage({ type: "subagentReply", id: msg.id, reply });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            this.view?.webview.postMessage({ type: "subagentReply", id: msg.id, reply: `Error: ${message}` });
          }
          break;
        }
        case "openFile": {
          const target = String(msg.path || "").replace(/^file:\/\/\//i, "");
          if (target) {
            const [rawPath, hash] = target.split("#");
            const decoded = decodeURIComponent(rawPath);
            const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
            let filePath = path.isAbsolute(decoded) ? decoded : path.resolve(root, decoded);
            if (!fs.existsSync(filePath) && !path.isAbsolute(decoded)) {
              const artCandidate = path.join(this.getArtifactDir(), path.basename(decoded));
              if (fs.existsSync(artCandidate)) {
                filePath = artCandidate;
              } else {
                const found = await vscode.workspace.findFiles(`**/${decoded.replace(/^[./]+/, "")}`, "**/node_modules/**", 1);
                if (found[0]) filePath = found[0].fsPath;
              }
            }
            const uri = vscode.Uri.file(filePath);
            const rangeMatch = hash ? hash.match(/^L(\d+)(?:-L?(\d+))?/i) : null;
            if (rangeMatch) {
              const startLine = Math.max(0, parseInt(rangeMatch[1], 10) - 1);
              const endLine = rangeMatch[2]
                ? Math.max(startLine, parseInt(rangeMatch[2], 10) - 1)
                : startLine;
              const doc = await vscode.workspace.openTextDocument(uri);
              await vscode.window.showTextDocument(doc, {
                selection: new vscode.Range(startLine, 0, endLine, 0)
              });
            } else if (/\.(docx|xlsx|pptx)$/i.test(filePath)) {
              const opened = await vscode.env.openExternal(uri);
              if (!opened) {
                await vscode.commands.executeCommand("vscode.open", uri);
              }
            } else {
              await vscode.commands.executeCommand("vscode.open", uri);
            }
          }
          break;
        }
        case "startSystemRecord": {
          await this.startSystemRecording();
          break;
        }
        case "stopSystemRecord": {
          await this.stopSystemRecording();
          break;
        }
        case "transcribeAudio": {
          await this.transcribeAudioBase64(String(msg.base64Data || ""), String(msg.mimeType || "audio/wav"));
          break;
        }
        case "undoToPoint": {
          const idx = Number(msg.userIndex ?? -1);
          if (idx >= 0) {
            let userCount = 0;
            let uiCut = this.uiMessages.length;
            for (let i = 0; i < this.uiMessages.length; i++) {
              if (this.uiMessages[i].role === "user") {
                if (userCount === idx) {
                  uiCut = i;
                  break;
                }
                userCount++;
              }
            }
            this.uiMessages = this.uiMessages.slice(0, uiCut);
            let histUserCount = 0;
            let histCut = this.history.length;
            for (let i = 0; i < this.history.length; i++) {
              if (this.history[i].role === "user" && this.history[i].parts.some((p) => p.text !== undefined)) {
                if (histUserCount === idx) {
                  histCut = i;
                  break;
                }
                histUserCount++;
              }
            }
            this.history = this.history.slice(0, histCut);
            await this.persistCurrentConversation();
          }
          break;
        }
        case "rejectAllChanges": {
          const changes = (msg.changes || []) as Array<{ path: string; beforeContent: string; existedBefore?: boolean }>;
          for (const c of changes) {
            if (c.path) {
              if (c.existedBefore === false) {
                if (fs.existsSync(c.path)) {
                  await fs.promises.unlink(c.path);
                }
              } else {
                await fs.promises.writeFile(c.path, String(c.beforeContent ?? ""), "utf8");
              }
            }
          }
          vscode.window.showInformationMessage(`RiDa Code: Reverted ${changes.length} file(s).`);
          break;
        }
        case "openDiff": {
          const filePath = String(msg.path || "");
          const beforeText = String(msg.beforeContent ?? "");
          const afterText = String(msg.afterContent ?? "");
          const tmpDir = os.tmpdir();
          const base = path.basename(filePath) || "file";
          const beforePath = path.join(
            tmpDir,
            `ridacode-before-${Date.now()}-${base}`,
          );
          const afterPath = path.join(
            tmpDir,
            `ridacode-after-${Date.now()}-${base}`,
          );
          await fs.promises.writeFile(beforePath, beforeText, "utf8");
          await fs.promises.writeFile(afterPath, afterText, "utf8");
          await vscode.commands.executeCommand(
            "vscode.diff",
            vscode.Uri.file(beforePath),
            vscode.Uri.file(afterPath),
            `${base} (RiDa Code Diff)`,
          );
          const sub = vscode.workspace.onDidCloseTextDocument((doc) => {
            if (doc.uri.fsPath === beforePath || doc.uri.fsPath === afterPath) {
              fs.promises.unlink(doc.uri.fsPath).catch(() => {});
              if (!fs.existsSync(beforePath) && !fs.existsSync(afterPath)) {
                sub.dispose();
              }
            }
          });
          break;
        }
        case "setModel": {
          const model = String(msg.model || "").trim();
          if (model) {
            await vscode.workspace
              .getConfiguration("ridaCode")
              .update("model", model, vscode.ConfigurationTarget.Global);
          }
          break;
        }
        case "setThinkingEffort": {
          this.thinkingEffort = String(msg.effort || "Medium");
          break;
        }
      }
    });
  }

  public notifyGeneralSettings(general: unknown): void {
    this.view?.webview.postMessage({ type: "generalSettings", general });
  }

  public notifyAppearanceSettings(appearance: unknown): void {
    this.view?.webview.postMessage({ type: "appearanceSettings", appearance });
  }

  public notifyApiKeyStatus(hasKey: boolean): void {
    this.view?.webview.postMessage({
      type: "apiKeyStatus",
      hasKey,
      pcName: os.hostname(),
    });
    if (hasKey) {
      void this.fetchAndSendModels();
    }
  }

  private async fetchAndSendModels(): Promise<void> {
    const apiKey = await this.context.secrets.get("ridaCode.geminiApiKey");
    if (!apiKey) {
      this.view?.webview.postMessage({
        type: "modelsUnavailable",
        reason: "Set API Key in Settings",
      });
      return;
    }
    try {
      const allModels: Array<{
        id: string;
        label: string;
        description?: string;
      }> = [];
      let pageToken = "";
      for (let page = 0; page < 5; page++) {
        const tokenParam = pageToken
          ? `&pageToken=${encodeURIComponent(pageToken)}`
          : "";
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?pageSize=100${tokenParam}&key=${encodeURIComponent(apiKey)}`,
        );
        if (!res.ok) {
          this.view?.webview.postMessage({
            type: "modelsUnavailable",
            reason: `API error ${res.status}`,
          });
          return;
        }
        const data = (await res.json()) as {
          models?: Array<{
            name: string;
            displayName?: string;
            description?: string;
            supportedGenerationMethods?: string[];
          }>;
          nextPageToken?: string;
        };
        for (const m of data.models || []) {
          if (m.supportedGenerationMethods?.includes("generateContent")) {
            const id = m.name.replace(/^models\//, "");
            allModels.push({
              id,
              label: m.displayName || id,
              description: m.description || "",
            });
          }
        }
        if (!data.nextPageToken) break;
        pageToken = data.nextPageToken;
      }
      if (allModels.length > 0) {
        this.view?.webview.postMessage({
          type: "modelsList",
          models: allModels.reverse(),
        });
      } else {
        this.view?.webview.postMessage({
          type: "modelsUnavailable",
          reason: "No models returned",
        });
      }
    } catch {
      this.view?.webview.postMessage({
        type: "modelsUnavailable",
        reason: "Failed to fetch models",
      });
    }
  }

  private getArtifactDir(convId: string = this.currentConvId): string {
    return path.join(this.context.globalStorageUri.fsPath, "artifacts", convId);
  }

  private listConversationArtifacts(
    convId: string = this.currentConvId,
  ): Array<{ filename: string; path: string }> {
    const dir = this.getArtifactDir(convId);
    if (!fs.existsSync(dir)) return [];
    try {
      return fs.readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => ({ filename: e.name, path: path.join(dir, e.name) }));
    } catch {
      return [];
    }
  }

  private async transcribeAudioBase64(base64Data: string, mimeType: string): Promise<void> {
    const apiKey = await this.context.secrets.get("ridaCode.geminiApiKey");
    if (!apiKey) {
      this.view?.webview.postMessage({ type: "assistantError", error: "Set Gemini API Key in Settings first.", noRetry: true });
      return;
    }
    if (!base64Data) return;
    const model = vscode.workspace.getConfiguration("ridaCode").get<string>("model", "gemini-2.5-flash");
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { mimeType, data: base64Data } },
                { text: "Transcribe this audio accurately. Return only the transcribed text." }
              ]
            }
          ]
        })
      });
      if (res.ok) {
        const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const transcript = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join(" ").trim() || "";
        this.view?.webview.postMessage({ type: "audioTranscribed", text: transcript });
      } else {
        const rawErr = await res.text();
        this.view?.webview.postMessage({
          type: "assistantError",
          error: `Audio transcription failed: ${this.extractFriendlyErrorMessage(rawErr)}`,
          noRetry: true
        });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.view?.webview.postMessage({ type: "assistantError", error: `Audio transcription failed: ${message}`, noRetry: true });
    }
  }

  private async startSystemRecording(): Promise<void> {
    if (this.recProcess) return;
    const apiKey = await this.context.secrets.get("ridaCode.geminiApiKey");
    if (!apiKey) {
      this.view?.webview.postMessage({ type: "recordState", recording: false });
      this.view?.webview.postMessage({ type: "assistantError", error: "Set Gemini API Key in Settings first.", noRetry: true });
      return;
    }
    const outPath = path.join(os.tmpdir(), `rida-voice-${Date.now()}.wav`);
    this.recFilePath = outPath;

    if (process.platform === "win32") {
      const psScript = [
        "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; using System.Text; public class WinAudioRec { [DllImport(\"winmm.dll\")] public static extern int waveInGetNumDevs(); [DllImport(\"winmm.dll\", CharSet=CharSet.Auto)] public static extern int mciSendString(string cmd, StringBuilder ret, int retLen, IntPtr cb); }'",
        "if ([WinAudioRec]::waveInGetNumDevs() -le 0) { Write-Output 'ERR:NO_MIC'; exit 1 }",
        "$sb = New-Object System.Text.StringBuilder 256",
        "$rc = [WinAudioRec]::mciSendString('open new Type waveaudio Alias recsound', $sb, 256, [IntPtr]::Zero)",
        "if ($rc -ne 0) { Write-Output ('ERR:OPEN_' + $rc); exit 1 }",
        "[void][WinAudioRec]::mciSendString('set recsound time format ms bitspersample 16 channels 1 samplespersec 16000 bytespersec 32000 alignment 2', $sb, 256, [IntPtr]::Zero)",
        "$rc2 = [WinAudioRec]::mciSendString('record recsound', $sb, 256, [IntPtr]::Zero)",
        "if ($rc2 -ne 0) { Write-Output ('ERR:REC_' + $rc2); [void][WinAudioRec]::mciSendString('close recsound', $sb, 256, [IntPtr]::Zero); exit 1 }",
        "Write-Output 'RECORDING_STARTED'",
        "[Console]::Out.Flush()",
        "$null = [Console]::In.ReadLine()",
        "$saveCmd = 'save recsound \"' + $env:RIDA_REC_OUT + '\"'",
        "$rc3 = [WinAudioRec]::mciSendString($saveCmd, $sb, 256, [IntPtr]::Zero)",
        "[void][WinAudioRec]::mciSendString('close recsound', $sb, 256, [IntPtr]::Zero)",
        "if ($rc3 -ne 0) { Write-Output ('ERR:SAVE_' + $rc3); exit 1 }",
        "Write-Output 'RECORDING_SAVED'"
      ].join("\n");
      const encoded = Buffer.from(psScript, "utf16le").toString("base64");
      const child = spawn("powershell.exe", ["-NoProfile", "-STA", "-EncodedCommand", encoded], {
        env: { ...process.env, RIDA_REC_OUT: outPath },
        stdio: ["pipe", "pipe", "pipe"]
      });
      this.recProcess = child;
      let started = false;
      let errBuf = "";
      child.stdout.on("data", (chunk: Buffer) => {
        const text = chunk.toString("utf8");
        if (text.includes("RECORDING_STARTED") && !started) {
          started = true;
          this.view?.webview.postMessage({ type: "recordState", recording: true });
        } else if (text.includes("ERR:")) {
          errBuf += text.trim();
        }
      });
      child.stderr.on("data", (chunk: Buffer) => {
        errBuf += chunk.toString("utf8");
      });
      child.on("close", () => {
        if (this.recProcess === child) {
          this.recProcess = undefined;
          if (!started) {
            this.view?.webview.postMessage({ type: "recordState", recording: false });
            const msg = errBuf.includes("ERR:NO_MIC")
              ? "No system microphone device detected."
              : `System audio recording failed${errBuf ? `: ${errBuf.slice(0, 140)}` : "."}`;
            this.view?.webview.postMessage({ type: "assistantError", error: msg, noRetry: true });
            fs.promises.unlink(outPath).catch(() => {});
            this.recFilePath = undefined;
          }
        }
      });
      return;
    }

    const cmd = process.platform === "darwin" ? "rec" : "arecord";
    const args = process.platform === "darwin"
      ? ["-q", "-r", "16000", "-c", "1", outPath]
      : ["-q", "-f", "S16_LE", "-r", "16000", "-c", "1", outPath];
    const child = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });
    this.recProcess = child;
    this.view?.webview.postMessage({ type: "recordState", recording: true });
    child.on("error", () => {
      if (this.recProcess === child) this.recProcess = undefined;
      this.view?.webview.postMessage({ type: "recordState", recording: false });
      this.view?.webview.postMessage({
        type: "assistantError",
        error: `System recorder "${cmd}" not found. Install sox/alsa-utils to use voice input.`,
        noRetry: true
      });
    });
  }

  private async stopSystemRecording(): Promise<void> {
    const child = this.recProcess;
    const wavPath = this.recFilePath;
    if (!child || !wavPath) {
      this.view?.webview.postMessage({ type: "recordState", recording: false });
      return;
    }
    this.recProcess = undefined;
    this.recFilePath = undefined;
    this.view?.webview.postMessage({ type: "recordState", recording: false });

    await new Promise<void>((resolve) => {
      let finished = false;
      const done = () => {
        if (!finished) {
          finished = true;
          resolve();
        }
      };
      const timer = setTimeout(() => {
        try { child.kill(); } catch { /* ignore */ }
        done();
      }, 4000);
      child.once("close", () => {
        clearTimeout(timer);
        done();
      });
      if (process.platform === "win32") {
        try {
          child.stdin.write("STOP\n");
          child.stdin.end();
        } catch {
          try { child.kill(); } catch { /* ignore */ }
        }
      } else {
        try { child.kill("SIGINT"); } catch { /* ignore */ }
      }
    });

    try {
      if (fs.existsSync(wavPath)) {
        const buf = await fs.promises.readFile(wavPath);
        await fs.promises.unlink(wavPath).catch(() => {});
        if (buf.byteLength > 44) {
          await this.transcribeAudioBase64(buf.toString("base64"), "audio/wav");
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.view?.webview.postMessage({ type: "assistantError", error: `Failed to read recorded audio: ${msg}`, noRetry: true });
    }
  }

  private extractFriendlyErrorMessage(raw: string): string {
    const str = String(raw || "").trim();
    const objIdx = str.indexOf("{");
    const arrIdx = str.indexOf("[");
    const jsonIdx = objIdx >= 0 && arrIdx >= 0 ? Math.min(objIdx, arrIdx) : Math.max(objIdx, arrIdx);
    if (jsonIdx >= 0) {
      try {
        const parsed = JSON.parse(str.slice(jsonIdx)) as
          | { error?: { message?: string }; message?: string }
          | Array<{ error?: { message?: string }; message?: string }>;
        const item = Array.isArray(parsed) ? parsed[0] : parsed;
        const msg = item?.error?.message || item?.message;
        if (msg && typeof msg === "string") {
          const clean = msg.replace(/\s+/g, " ").trim();
          return clean.length > 180 ? clean.slice(0, 177) + "..." : clean;
        }
      } catch {
        const prefix = str.slice(0, jsonIdx).replace(/:\s*$/, "").trim();
        if (prefix) return prefix;
      }
    }
    const clean = str.replace(/\s+/g, " ").trim();
    return clean.length > 180 ? clean.slice(0, 177) + "..." : clean;
  }

  private hydrateMessagesForWebview(messages: ConversationMessage[]): ConversationMessage[] {
    return (messages || []).map((m) => {
      if (!m || typeof m !== "object") return m;
      let nextMsg = m;
      if (m.workMeta && Array.isArray(m.workMeta.steps)) {
        const steps = m.workMeta.steps.map((st) => {
          if (!st || typeof st !== "object") return st;
          const rec = st as Record<string, unknown>;
          const fp = typeof rec.filePath === "string" ? rec.filePath : "";
          if (fp && /\.(png|jpe?g|webp|gif)$/i.test(fp) && fs.existsSync(fp) && this.view) {
            return { ...rec, imageUri: this.view.webview.asWebviewUri(vscode.Uri.file(fp)).toString() };
          }
          return st;
        });
        nextMsg = { ...nextMsg, workMeta: { ...m.workMeta, steps } };
      }
      if (Array.isArray(m.attachments) && this.view) {
        const atts = m.attachments.map((att) => {
          if (att && att.mimeType && att.pathOrUrl && fs.existsSync(att.pathOrUrl)) {
            return { ...att, previewUri: this.view!.webview.asWebviewUri(vscode.Uri.file(att.pathOrUrl)).toString() };
          }
          return att;
        });
        nextMsg = { ...nextMsg, attachments: atts };
      }
      return nextMsg;
    });
  }

  public clearHistory(): void {
    this.abortController?.abort();
    this.abortController = undefined;
    this.history = [];
    this.uiMessages = [];
    this.currentConvId = `conv-${Date.now()}`;
    this.currentConvTitle = null;
    if (this.view) this.view.title = "New Conversation";
    this.view?.webview.postMessage({
      type: "chatCleared",
      currentConvId: this.currentConvId,
    });
  }

  private sanitizeHistoryForStorage(history: GeminiContent[]): GeminiContent[] {
    return history.map((turn) => ({
      role: turn.role,
      parts: turn.parts.map((p) =>
        p.inlineData
          ? { text: `[Media attachment: ${p.inlineData.mimeType}]` }
          : p,
      ),
    }));
  }

  private sendConversationsList(): void {
    const conversations = getConversations(this.context).map((c) => ({
      id: c.id,
      title: c.title,
      updatedAt: c.updatedAt,
      searchText: (c.uiMessages || []).map((m) => m.text).join(" "),
    }));
    this.view?.webview.postMessage({
      type: "conversationsList",
      conversations,
      currentConvId: this.currentConvId,
    });
  }

  private async generateChatTitle(
    apiKey: string,
    model: string,
    firstPrompt: string,
  ): Promise<string> {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Summarize this coding request in 3-5 words as a short title (no quotes, no punctuation): ${firstPrompt.slice(0, 300)}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: 20 },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (raw) return raw.slice(0, 50);
      }
    } catch {
      // Fallback to truncated prompt
    }
    return firstPrompt.slice(0, 40) + (firstPrompt.length > 40 ? "..." : "");
  }

  private async persistCurrentConversation(
    apiKey?: string,
    model?: string,
  ): Promise<void> {
    if (this.uiMessages.length === 0) return;
    const convs = getConversations(this.context);
    if (!this.currentConvTitle) {
      const firstUser =
        this.uiMessages.find((m) => m.role === "user")?.text ||
        "New Conversation";
      this.currentConvTitle =
        apiKey && model
          ? await this.generateChatTitle(apiKey, model, firstUser)
          : firstUser.slice(0, 40) + (firstUser.length > 40 ? "..." : "");
      if (this.view) this.view.title = this.currentConvTitle;
      this.view?.webview.postMessage({
        type: "titleUpdated",
        title: this.currentConvTitle,
      });
    }
    const record: ConversationRecord = {
      id: this.currentConvId,
      title: this.currentConvTitle,
      updatedAt: Date.now(),
      uiMessages: this.uiMessages,
      geminiHistory: this.sanitizeHistoryForStorage(this.history),
    };
    const filtered = convs.filter((c) => c.id !== this.currentConvId);
    await saveConversations(this.context, [record, ...filtered]);
    this.sendConversationsList();
  }

  private async handleUserMessage(
    text: string,
    attachments: AttachmentItem[],
  ): Promise<void> {
    const apiKey = await this.context.secrets.get("ridaCode.geminiApiKey");
    if (!apiKey) {
      this.view?.webview.postMessage({
        type: "assistantError",
        error: "Gemini API Key is not set. Please enter your API key above.",
        noRetry: true,
      });
      return;
    }

    const model = vscode.workspace
      .getConfiguration("ridaCode")
      .get<string>("model", "gemini-2.5-flash");
    let fullPrompt = text;
    if (/^\/fix\b/i.test(text)) {
      fullPrompt = `[Intent: Find and fix bugs minimally while preserving existing behavior]\n${text}`;
    } else if (/^\/explain\b/i.test(text)) {
      fullPrompt = `[Intent: Explain the referenced code or file clearly and concisely]\n${text}`;
    } else if (/^\/test\b/i.test(text)) {
      fullPrompt = `[Intent: Write or run focused unit tests for the target code]\n${text}`;
    } else if (/^\/review\b/i.test(text)) {
      fullPrompt = `[Intent: Review code for bugs, edge cases, and readability]\n${text}`;
    }

    const userParts: Array<{
      text?: string;
      inlineData?: { mimeType: string; data: string };
      fileData?: { mimeType: string; fileUri: string };
    }> = [];

    const ctxBlocks: string[] = [];
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
    const mentionMatches = text.match(/@([\w./\\-]+)/g) || [];
    let includedProblems = false;
    for (const token of mentionMatches.slice(0, 5)) {
      const rel = token.slice(1);
      if (rel === "browser" || rel === "terminal") continue;
      if (rel === "problems" && !includedProblems) {
        includedProblems = true;
        const allDiags = vscode.languages.getDiagnostics();
        const problemLines: string[] = [];
        for (const [diagUri, entries] of allDiags) {
          if (diagUri.scheme !== "file") continue;
          const relDiag = path.relative(root, diagUri.fsPath).replace(/\\/g, "/");
          for (const d of entries) {
            if (d.severity <= vscode.DiagnosticSeverity.Warning) {
              const sev = d.severity === vscode.DiagnosticSeverity.Error ? "ERROR" : "WARN";
              problemLines.push(`[${sev}] ${relDiag}:${d.range.start.line + 1}: ${d.message}`);
              if (problemLines.length >= 25) break;
            }
          }
          if (problemLines.length >= 25) break;
        }
        ctxBlocks.push(`[Workspace Problems]\n${problemLines.length ? problemLines.join("\n") : "(No errors or warnings)"}`);
        continue;
      }
      const abs = path.isAbsolute(rel) ? rel : path.resolve(root, rel);
      if (fs.existsSync(abs)) {
        const st = fs.statSync(abs);
        if (st.isFile()) {
          const content = await this.safeReadFile(abs);
          ctxBlocks.push(`[Mentioned file: ${rel}]\n${content}`);
        } else if (st.isDirectory()) {
          const summary = await this.summarizeFolder(abs);
          ctxBlocks.push(`[Mentioned folder: ${rel}]\n${summary}`);
        }
      }
    }

    const editor = vscode.window.activeTextEditor;
    if (editor && editor.document.uri.scheme === "file") {
      const selText = editor.document.getText(editor.selection).slice(0, 4000);
      const activeRel = path.relative(root, editor.document.fileName).replace(/\\/g, "/");
      const diags = vscode.languages
        .getDiagnostics(editor.document.uri)
        .filter((d) => d.severity <= vscode.DiagnosticSeverity.Warning)
        .slice(0, 10)
        .map((d) => `L${d.range.start.line + 1}: ${d.message}`);
      ctxBlocks.push(
        `[Active Editor: ${activeRel} (line ${editor.selection.active.line + 1})]` +
          (diags.length ? `\nDiagnostics:\n${diags.join("\n")}` : "") +
          (selText ? `\nSelected code:\n${selText}` : ""),
      );
    }

    if (attachments.length > 0) {
      for (const att of attachments) {
        if (att.mimeType && att.base64Data) {
          const rawBuf = Buffer.from(att.base64Data, "base64");
          const byteLen = rawBuf.byteLength;
          if (byteLen > MAX_UPLOAD_BYTES) {
            this.view?.webview.postMessage({
              type: "assistantError",
              error: `${att.label} melebihi batas maksimal 25 MB (${(byteLen / (1024 * 1024)).toFixed(1)} MB).`,
              noRetry: true,
            });
            ctxBlocks.push(`[Skipped attachment over 25 MB limit: ${att.label}]`);
            continue;
          }
          if (att.mimeType === "image/svg+xml") {
            const svgText = rawBuf.toString("utf8").slice(0, 20000);
            ctxBlocks.push(`[Attached SVG: ${att.label}]\n${svgText}`);
          } else if (byteLen > 15 * 1024 * 1024) {
            const fileUri = await this.uploadLargeFile(
              apiKey,
              att.pathOrUrl,
              att.mimeType,
              rawBuf,
            );
            if (fileUri) {
              userParts.push({ fileData: { mimeType: att.mimeType, fileUri } });
            } else {
              ctxBlocks.push(`[Failed to upload large file: ${att.label}]`);
            }
          } else {
            userParts.push({
              inlineData: { mimeType: att.mimeType, data: att.base64Data },
            });
          }
        } else if (att.type === "url") {
          ctxBlocks.push(`[Attached URL: ${att.pathOrUrl}]`);
        } else {
          ctxBlocks.push(
            `[Attached ${att.type}: ${att.pathOrUrl}]\n${att.content || ""}`,
          );
        }
      }
    }
    if (ctxBlocks.length > 0) {
      fullPrompt = `${fullPrompt}\n\n--- Context ---\n${ctxBlocks.join("\n\n")}`;
    }

    const savedAttachments: SavedAttachmentRef[] = [];
    const artDir = this.getArtifactDir();
    for (let idx = 0; idx < attachments.length; idx++) {
      const a = attachments[idx];
      let refPath = a.pathOrUrl;
      if (a.mimeType && a.base64Data) {
        try {
          await fs.promises.mkdir(artDir, { recursive: true });
          const safeBase = path.basename(a.label || "media").replace(/[^a-zA-Z0-9._-]/g, "_");
          const storedPath = path.join(artDir, `${Date.now()}_${idx}_${safeBase}`);
          await fs.promises.writeFile(storedPath, Buffer.from(a.base64Data, "base64"));
          refPath = storedPath;
        } catch {
          // Keep original pathOrUrl if copy fails
        }
      }
      savedAttachments.push({
        type: a.type,
        label: a.label,
        pathOrUrl: refPath,
        ...(a.mimeType ? { mimeType: a.mimeType } : {}),
        ...(a.content ? { content: a.content.slice(0, 1500) } : {}),
      });
    }
    userParts.unshift({ text: fullPrompt });
    this.history.push({ role: "user", parts: userParts });
    this.uiMessages.push({
      role: "user",
      text: text || "[Attachments]",
      attachments: savedAttachments.length ? savedAttachments : undefined,
    });
    await this.persistCurrentConversation(apiKey, model);
    this.view?.webview.postMessage({
      type: "artifactsUpdated",
      artifacts: this.listConversationArtifacts(this.currentConvId),
    });
    await this.executeCurrentHistory();
  }

  private async executeCurrentHistory(): Promise<void> {
    const apiKey = await this.context.secrets.get("ridaCode.geminiApiKey");
    if (!apiKey) {
      this.view?.webview.postMessage({
        type: "assistantError",
        error: "Gemini API Key is not set. Please set it in Settings.",
        noRetry: true,
      });
      return;
    }
    const model = vscode.workspace
      .getConfiguration("ridaCode")
      .get<string>("model", "gemini-2.5-flash");
    const runConvId = this.currentConvId;
    this.abortController = new AbortController();
    const turnStart = Date.now();
    const turnSteps: unknown[] = [];
    let turnChecklist: Array<{ title: string; status: string }> = [];
    let lastCmd = "";

    try {
      const result = await runGeminiAgentTurn(
        apiKey,
        model,
        this.history,
        {
          onChunk: (chunk) => {
            if (this.currentConvId === runConvId) {
              this.view?.webview.postMessage({ type: "assistantChunk", text: chunk });
            }
          },
          onThought: (thought) => {
            if (this.currentConvId === runConvId) {
              this.view?.webview.postMessage({ type: "assistantThought", text: thought });
            }
          },
          onToolCall: (name, args) => {
            if (this.currentConvId !== runConvId) return;
            if (name === "run_command") {
              lastCmd = String(args.command || "");
            } else if (name === "read_file" || name === "list_dir" || name === "grep_search" || name === "browser_fetch" || name === "invoke_subagent" || name === "call_mcp_tool") {
              lastCmd = JSON.stringify(args || {});
            }
            this.view?.webview.postMessage({ type: "toolCall", name, args });
          },
          onToolResult: (name, res) => {
            if (this.currentConvId !== runConvId) return;
            if (name === "run_command") {
              turnSteps.push({
                type: "command",
                command: lastCmd,
                stdout: res.stdout || (res.isBackground ? String(res.message || "Running in background...") : ""),
                stderr: res.stderr || "",
              });
            } else if (name === "list_dir") {
              const items = (res.items as Array<{ name: string; type: string }>) || [];
              const dirPath = String(res.path || ".");
              turnSteps.push({
                type: "detail",
                title: `Listed ${path.basename(dirPath) || dirPath} (${items.length} items)`,
                detail: items.map((i) => (i.type === "dir" ? `${i.name}/` : i.name)).join("\n") || "(empty)"
              });
            } else if (name === "grep_search") {
              const ms = (res.matches as Array<{ file: string; line: number; text: string }>) || [];
              turnSteps.push({
                type: "detail",
                title: `Searched "${String(res.pattern || "")}" (${ms.length} matches)`,
                detail: ms.map((m) => `${m.file}:${m.line}: ${m.text}`).join("\n") || "(no matches)"
              });
            } else if (name === "read_file") {
              const fp = String(res.path || "");
              const fn = path.basename(fp) || fp;
              const content = String(res.content || "");
              const sLine = typeof res.startLine === "number" ? res.startLine : undefined;
              const eLine = typeof res.endLine === "number" ? res.endLine : undefined;
              const rangeTag = sLine !== undefined ? `#L${sLine}${eLine && eLine !== sLine ? `-${eLine}` : ""}` : "";
              turnSteps.push({
                type: "detail",
                action: "Analyzed",
                filePath: fp,
                fileName: fn,
                startLine: sLine,
                endLine: eLine,
                title: `Analyzed ${fn}${rangeTag ? ` ${rangeTag}` : ""}`,
                detail: content.slice(0, 1500)
              });
            } else if (name === "browser_fetch") {
              turnSteps.push({
                type: "detail",
                title: `Fetched ${String(res.url || "")} (${res.status || ""})`,
                detail: String(res.text || "").slice(0, 1500)
              });
            } else if (name === "invoke_subagent") {
              turnSteps.push({
                type: "detail",
                title: `Subagent (${String(res.role || "helper")})`,
                detail: String(res.reply || res.error || "").slice(0, 1500)
              });
            } else if (name === "call_mcp_tool") {
              turnSteps.push({
                type: "detail",
                title: "Called MCP tool",
                detail: JSON.stringify(res, null, 2).slice(0, 1500)
              });
            } else if (name === "write_artifact" && res.success) {
              const ap = String(res.path || "");
              const fn = String(res.filename || path.basename(ap));
              turnSteps.push({
                type: "detail",
                filePath: ap,
                title: `Created Artifact: ${fn}`,
                detail: `Stored in conversation artifacts: ${ap}`,
                artifact: {
                  filename: fn,
                  path: ap,
                  title: String(res.title || fn),
                  summary: String(res.summary || ""),
                },
              });
            } else if (name === "update_steps" && Array.isArray(res.steps)) {
              turnChecklist = (res.steps as Array<{ title?: unknown; status?: unknown }>).map((st) => ({
                title: String(st?.title || ""),
                status: String(st?.status || "pending"),
              }));
              this.view?.webview.postMessage({ type: "stepsUpdated", steps: turnChecklist });
            } else if (name === "list_artifacts") {
              const arts = (res.artifacts as Array<{ filename: string }>) || [];
              turnSteps.push({
                type: "detail",
                title: `Listed conversation artifacts (${arts.length} items)`,
                detail: arts.map((a) => a.filename).join("\n") || "(empty)"
              });
            } else if (name === "generate_office" && res.success) {
              const op = String(res.path || "");
              const fn = String(res.filename || path.basename(op));
              const fmt = String(res.format || "docx").toUpperCase();
              turnSteps.push({
                type: "detail",
                filePath: op,
                title: `Generated ${fmt}: ${fn}`,
                detail: `Saved to: ${op}`,
                artifact: {
                  filename: fn,
                  path: op,
                  title: String(res.title || fn),
                  summary: String(res.summary || ""),
                  format: fmt,
                  isOffice: true,
                },
              });
            } else if (name === "generate_pdf" && res.success) {
              const pp = String(res.path || "");
              const fn = String(res.filename || path.basename(pp));
              turnSteps.push({
                type: "detail",
                filePath: pp,
                title: `Generated PDF: ${fn}`,
                detail: `Saved to: ${pp}`,
                artifact: {
                  filename: fn,
                  path: pp,
                  title: String(res.title || fn),
                  summary: String(res.summary || ""),
                  isPdf: true,
                },
              });
            } else if (name === "generate_image" && res.success) {
              const gp = String(res.path || "");
              turnSteps.push({
                type: "detail",
                filePath: gp,
                imageUri: gp && this.view ? this.view.webview.asWebviewUri(vscode.Uri.file(gp)).toString() : undefined,
                title: `Generated ${path.basename(gp) || "image"}`,
                detail: `Saved to: ${gp}`
              });
            } else if ((name === "edit_file" || name === "write_file") && res.success) {
              const p = String(res.path || "");
              turnSteps.push({
                path: p,
                file: path.basename(p) || p,
                existedBefore: res.existedBefore !== false,
                added: res.added || 0,
                removed: res.removed || 0,
                beforeContent: res.beforeContent || "",
                afterContent: res.afterContent || ""
              });
            }
            this.view?.webview.postMessage({
              type: "toolResult",
              name,
              result: res,
            });
          },
        },
        this.abortController.signal,
        buildCustomizationsPrompt(this.context),
        this.thinkingEffort,
        getGeneralSettings(this.context).permissionPreset,
        this.getArtifactDir(),
        {
          ...getGeneralSettings(this.context),
          browserJsExecutionPolicy: getBrowserSettings(this.context).jsExecutionPolicy,
          browserActuationRules: getBrowserSettings(this.context).actuationRules,
          onTaskUpdate: (task) => {
            if (this.currentConvId === runConvId) {
              this.view?.webview.postMessage({ type: "taskUpdate", task });
            }
          },
        },
      );

      if (this.currentConvId !== runConvId) return;
      this.history = result.updatedHistory;
      if (turnChecklist.length > 0) {
        turnChecklist = turnChecklist.map((st) =>
          st.status === "in_progress" ? { ...st, status: "done" } : st,
        );
      }
      const elapsed = Math.max(1, Math.round((Date.now() - turnStart) / 1000));
      const workMeta = {
        label: (turnSteps.length > 0 ? "Worked for " : "Thought for ") + elapsed + "s",
        steps: turnSteps,
        ...(turnChecklist.length > 0 ? { checklist: turnChecklist } : {}),
      };
      const msgTs = Date.now();
      this.uiMessages.push({ role: "assistant", text: result.reply, workMeta, timestamp: msgTs });
      await this.persistCurrentConversation(apiKey, model);
      this.view?.webview.postMessage({
        type: "assistantReply",
        text: result.reply,
        timestamp: msgTs,
        ...(turnChecklist.length > 0 ? { checklist: turnChecklist } : {}),
      });
      if (getNotificationSettings(this.context).notifyOnComplete) {
        this.view?.webview.postMessage({
          type: "systemNotify",
          title: "RiDa Code",
          body: "Finished responding.",
        });
      }
    } catch (err: unknown) {
      if (this.currentConvId !== runConvId) return;
      if (err instanceof Error && err.name === "AbortError") {
        const elapsed = Math.max(1, Math.round((Date.now() - turnStart) / 1000));
        const workMeta = turnSteps.length > 0 || turnChecklist.length > 0
          ? { label: `Stopped after ${elapsed}s`, steps: turnSteps, ...(turnChecklist.length > 0 ? { checklist: turnChecklist } : {}) }
          : undefined;
        const msgTs = Date.now();
        this.uiMessages.push({ role: "assistant", text: "(Stopped by user)", ...(workMeta ? { workMeta } : {}), timestamp: msgTs });
        await this.persistCurrentConversation(apiKey, model);
        this.view?.webview.postMessage({
          type: "assistantReply",
          text: "(Stopped by user)",
          timestamp: msgTs,
        });
      } else {
        const message = err instanceof Error ? err.message : String(err);
        this.uiMessages.push({ role: "error", text: message, timestamp: Date.now() });
        await this.persistCurrentConversation(apiKey, model);
        this.view?.webview.postMessage({
          type: "assistantError",
          error: message,
        });
        if (getNotificationSettings(this.context).notifyOnError) {
          this.view?.webview.postMessage({
            type: "systemNotify",
            title: "RiDa Code Error",
            body: this.extractFriendlyErrorMessage(message),
          });
        }
      }
    } finally {
      this.abortController = undefined;
      if (this.currentConvId === runConvId) {
        this.view?.webview.postMessage({ type: "turnComplete" });
      }
    }
  }

  private async buildAttachmentsFromPaths(filePaths: string[]): Promise<AttachmentItem[]> {
    const items: AttachmentItem[] = [];
    for (const fsPath of filePaths.slice(0, 12)) {
      if (!fsPath || !fs.existsSync(fsPath)) continue;
      try {
        const st = await fs.promises.stat(fsPath);
        if (st.isDirectory()) {
          const summary = await this.summarizeFolder(fsPath);
          items.push({
            type: "folder",
            label: path.basename(fsPath) + "/",
            pathOrUrl: fsPath,
            content: summary,
          });
          continue;
        }
        if (st.size > MAX_UPLOAD_BYTES) {
          this.view?.webview.postMessage({
            type: "assistantError",
            error: `${path.basename(fsPath)} melebihi batas maksimal 25 MB (${(st.size / (1024 * 1024)).toFixed(1)} MB).`,
            noRetry: true,
          });
          continue;
        }
        const ext = path.extname(fsPath).toLowerCase();
        const mimeType = MIME_MAP[ext];
        if (mimeType) {
          const buf = await fs.promises.readFile(fsPath);
          items.push({
            type: "file",
            label: path.basename(fsPath),
            pathOrUrl: fsPath,
            mimeType,
            base64Data: buf.toString("base64"),
          });
        } else {
          const content = await this.safeReadFile(fsPath);
          items.push({
            type: "file",
            label: path.basename(fsPath),
            pathOrUrl: fsPath,
            content,
          });
        }
      } catch {
        // Ignore unreadable item
      }
    }
    return items;
  }

  private async uploadLargeFile(
    apiKey: string,
    filePath: string,
    mimeType: string,
    rawBuf?: Buffer,
  ): Promise<string | null> {
    try {
      const buf = rawBuf || (await fs.promises.readFile(filePath));
      if (buf.byteLength > MAX_UPLOAD_BYTES) return null;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: {
            "X-Goog-Upload-Protocol": "raw",
            "Content-Type": mimeType,
          },
          body: new Uint8Array(buf),
        },
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        file?: { name?: string; uri?: string; state?: string };
      };
      const fileUri = data.file?.uri || null;
      const fileName = data.file?.name;
      let state = data.file?.state || "ACTIVE";
      if (fileUri && fileName && state === "PROCESSING") {
        for (let attempt = 0; attempt < 10; attempt++) {
          await new Promise((r) => setTimeout(r, 1500));
          const pollRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/${fileName}?key=${encodeURIComponent(apiKey)}`,
          );
          if (!pollRes.ok) break;
          const pollData = (await pollRes.json()) as { state?: string; file?: { state?: string } };
          state = pollData.state || pollData.file?.state || state;
          if (state === "ACTIVE") break;
          if (state === "FAILED") return null;
        }
      }
      return state === "ACTIVE" ? fileUri : null;
    } catch {
      return null;
    }
  }

  private async safeReadFile(filePath: string): Promise<string> {
    try {
      const data = await fs.promises.readFile(filePath, "utf8");
      return data.length > 20000
        ? data.slice(0, 20000) + "\n...[truncated]"
        : data;
    } catch {
      return "[Unable to read file]";
    }
  }

  private async summarizeFolder(folderPath: string): Promise<string> {
    try {
      const entries = await fs.promises.readdir(folderPath, {
        withFileTypes: true,
      });
      return entries
        .filter((e) => !e.name.startsWith(".git") && e.name !== "node_modules")
        .slice(0, 80)
        .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
        .join("\n");
    } catch {
      return "[Unable to read folder]";
    }
  }
}
