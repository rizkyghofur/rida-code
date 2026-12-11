import * as vscode from "vscode";

export function getWebviewHtml(
  _webview: vscode.Webview,
  geminiIconUri: string,
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>RiDa Code</title>
  <style>
    :root {
      --bg: var(--vscode-sideBar-background, #181818);
      --fg: var(--vscode-foreground, #cccccc);
      --muted: rgba(204, 204, 204, 0.55);
      --card-bg: #222223;
      --popover-bg: #252526;
      --border: rgba(255, 255, 255, 0.1);
      --hover: rgba(255, 255, 255, 0.07);
      --accent: #4fc3f7;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
      font-size: 13px;
      color: var(--fg);
      background: var(--bg);
      display: flex;
      flex-direction: column;
      height: 100vh;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      border-bottom: 1px solid var(--border);
      font-weight: 500;
      font-size: 13px;
    }
    .header-actions { display: flex; align-items: center; gap: 4px; }
    .header-actions button {
      background: transparent;
      border: none;
      color: var(--muted);
      border-radius: 6px;
      width: 26px;
      height: 26px;
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .header-actions button:hover { background: var(--hover); color: var(--fg); }
    .header-left {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex: 1;
    }
    #headerTitle {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--fg);
      font-weight: 500;
    }
    .welcome-screen {
      margin: auto;
      text-align: center;
      padding: 24px 16px;
      max-width: 280px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }
    .welcome-screen h2 { margin: 0; font-size: 20px; font-weight: 600; }
    .welcome-screen p { margin: 0; font-size: 13px; color: var(--muted); line-height: 1.5; }
    .welcome-btn {
      margin-top: 4px;
      background: rgba(255, 255, 255, 0.1);
      color: var(--fg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 7px 14px;
      cursor: pointer;
      font-size: 12px;
    }
    .welcome-btn:hover { background: rgba(255, 255, 255, 0.16); }
    #messages {
      flex: 1;
      overflow-y: auto;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .msg {
      padding: 9px 12px;
      border-radius: 10px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .msg.user {
      background: #262627;
      border: 1px solid rgba(255, 255, 255, 0.1);
      align-self: flex-end;
      max-width: 92%;
    }
    .msg.assistant {
      background: transparent;
      border: none;
      padding: 4px 2px;
      align-self: flex-start;
      max-width: 100%;
      white-space: normal;
      line-height: 1.55;
    }
    .msg.assistant h2, .msg.assistant h3, .msg.assistant h4, .msg.assistant .md-section {
      margin: 18px 0 6px;
      font-weight: 600;
    }
    .msg.assistant h2:first-child, .msg.assistant h3:first-child, .msg.assistant h4:first-child, .msg.assistant .md-section:first-child {
      margin-top: 2px;
    }
    .msg.assistant p { margin: 0 0 8px; }
    .msg.assistant p:last-child { margin-bottom: 0; }
    .msg.assistant ul, .msg.assistant ol { margin: 12px 0 8px; padding-left: 20px; }
    .msg.assistant li { margin: 6px 0; }
    .code-block-wrap {
      background: #141414;
      border: 1px solid var(--border);
      border-radius: 10px;
      margin: 8px 0 14px;
      overflow: hidden;
    }
    .msg.assistant blockquote {
      margin: 6px 0;
      padding: 4px 10px;
      border-left: 3px solid var(--border);
      color: var(--muted);
    }
    .user-msg-wrap {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
      max-width: 92%;
      align-self: flex-end;
    }
    .user-msg-actions {
      display: flex;
      gap: 4px;
      opacity: 0.85;
    }
    .user-msg-wrap:hover .user-msg-actions { opacity: 1; }
    .code-block-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 5px 10px;
      background: #1b1b1c;
      border-bottom: 1px solid var(--border);
      font-size: 11px;
      color: var(--muted);
    }
    .code-block-actions { display: flex; align-items: center; gap: 4px; }
    .msg.assistant pre {
      background: transparent;
      border: none;
      border-radius: 0;
      padding: 10px 12px;
      overflow-x: auto;
      margin: 0;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 12px;
      line-height: 1.45;
    }
    .msg.assistant code {
      background: rgba(255,255,255,0.08);
      padding: 1px 4px;
      border-radius: 4px;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 12px;
    }
    .msg.assistant code.file-chip {
      color: #4fc3f7;
      cursor: pointer;
    }
    .msg.assistant code.file-chip:hover { text-decoration: underline; }
    .msg.assistant pre code { background: transparent; padding: 0; }
    .thinking-row {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      color: var(--muted);
      padding: 4px 2px;
      animation: pulseText 1.4s ease-in-out infinite;
    }
    @keyframes pulseText {
      0%, 100% { opacity: 0.45; }
      50% { opacity: 1; }
    }
    .task-plan-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 10px 14px;
      margin: 6px 0 8px;
      background: rgba(255, 255, 255, 0.015);
      border: 1px solid var(--border);
      border-radius: 10px;
    }
    .task-plan-row {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 13px;
      line-height: 1.4;
    }
    .task-plan-row.done, .task-plan-row.skipped { color: var(--muted); }
    .task-plan-row.in_progress { color: #ffffff; font-weight: 500; }
    .task-plan-row.pending { color: var(--fg); }
    .task-plan-row.failed { color: #f87171; }
    .task-plan-icon {
      width: 16px;
      height: 16px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .task-plan-row.in_progress .task-plan-icon {
      animation: pulseText 1.4s ease-in-out infinite;
    }
    .worked-block {
      font-size: 13px;
      color: var(--muted);
      padding: 2px 2px 4px;
    }
    .worked-toggle {
      background: transparent;
      border: none;
      color: var(--muted);
      cursor: pointer;
      padding: 2px 0;
      font-size: 13px;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .worked-toggle:hover { color: var(--fg); }
    .worked-steps {
      display: none;
      margin: 8px 0 8px 10px;
      padding-left: 14px;
      border-left: 1px solid var(--border);
      flex-direction: column;
      gap: 10px;
      font-size: 12px;
    }
    .worked-steps.open { display: flex; }
    .step-row {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      font-size: 12px;
      line-height: 1.4;
    }
    .step-ext {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.2px;
      min-width: 18px;
      text-align: center;
      color: #38bdf8;
      flex-shrink: 0;
    }
    .step-file-link {
      color: var(--fg);
      cursor: pointer;
    }
    .step-file-link:hover { text-decoration: underline; }
    .nano-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--muted);
      padding: 4px 2px;
    }
    .nano-pill {
      font-size: 11px;
      font-weight: 600;
      color: #facc15;
      border: 1px solid rgba(250, 204, 21, 0.55);
      border-radius: 999px;
      padding: 1px 8px;
      background: rgba(250, 204, 21, 0.08);
    }
    .gen-img {
      max-width: 100%;
      border-radius: 10px;
      border: 1px solid var(--border);
      margin-top: 6px;
      cursor: zoom-in;
    }
    .artifact-card {
      background: rgba(255, 255, 255, 0.02);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
      margin-top: 8px;
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
    }
    .artifact-card:hover {
      border-color: rgba(255, 255, 255, 0.22);
      background: rgba(255, 255, 255, 0.045);
    }
    .artifact-card-head {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 13px;
      font-weight: 600;
      color: var(--fg);
    }
    .artifact-card-summary {
      margin-top: 5px;
      font-size: 12px;
      line-height: 1.45;
      color: var(--muted);
    }
    #changesBar {
      margin: 0 10px 4px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 10px;
      display: none;
      flex-direction: column;
      overflow: hidden;
    }
    #changesBar.visible { display: flex; }
    #changesList {
      display: none;
      flex-direction: column;
      border-bottom: 1px solid var(--border);
      max-height: 120px;
      overflow-y: auto;
    }
    #changesList.open { display: flex; }
    .change-row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      font-size: 12px;
      cursor: pointer;
    }
    .change-row:hover { background: var(--hover); }
    .changes-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 10px;
      font-size: 12px;
    }
    .btn-accept {
      background: #0e639c;
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 4px 10px;
      cursor: pointer;
      font-size: 11px;
      font-weight: 500;
    }
    #tasksBar {
      position: relative;
      display: none;
      align-items: center;
      padding: 2px 14px 4px;
    }
    #tasksBar.visible { display: flex; }
    .tasks-trigger {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: transparent;
      border: none;
      color: var(--muted);
      font-size: 12px;
      cursor: pointer;
      padding: 2px 6px;
      border-radius: 6px;
      font-family: inherit;
    }
    .tasks-trigger:hover { background: var(--hover); color: var(--fg); }
    .task-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #38bdf8;
      box-shadow: 0 0 6px rgba(56, 189, 248, 0.7);
      animation: taskPulse 1.4s ease-in-out infinite;
    }
    @keyframes taskPulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }
    #bgTasksPopover {
      position: absolute;
      bottom: calc(100% + 4px);
      left: 12px;
      min-width: 260px;
      max-width: calc(100% - 24px);
      background: var(--popover-bg, #222224);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: 0 10px 28px rgba(0,0,0,0.48);
      padding: 8px;
      display: none;
      flex-direction: column;
      gap: 4px;
      z-index: 45;
    }
    #bgTasksPopover.visible { display: flex; }
    .bg-tasks-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 8px 6px;
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
    }
    .bg-task-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 8px;
      border-radius: 8px;
      cursor: pointer;
      font-size: 12px;
      color: var(--fg);
    }
    .bg-task-row:hover { background: var(--hover); }
    .bg-task-main {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
    }
    .bg-task-icon {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      color: var(--muted);
      flex-shrink: 0;
    }
    .bg-task-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .bg-task-label {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      font-weight: 500;
    }
    .bg-task-meta {
      font-size: 10px;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .bg-task-stop {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--muted);
      border-radius: 6px;
      padding: 2px 6px;
      font-size: 10px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .bg-task-stop:hover { color: #f87171; border-color: rgba(248, 113, 113, 0.45); background: rgba(248, 113, 113, 0.08); }
    .msg.error {
      background: transparent;
      border: none;
      padding: 4px 2px;
      color: #f87171;
      align-self: flex-start;
    }
    .tool-card {
      font-size: 11px;
      padding: 6px 10px;
      border-radius: 8px;
      background: rgba(79, 195, 247, 0.08);
      border-left: 3px solid var(--accent);
      color: #b3e5fc;
    }
    #queuePanel {
      margin: 0 10px 6px;
      padding: 6px 10px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 10px;
      display: none;
      flex-direction: column;
      gap: 4px;
    }
    #queuePanel.visible { display: flex; }
    .queue-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      padding: 3px 6px;
      background: rgba(255, 255, 255, 0.04);
      border-radius: 6px;
    }
    .composer-wrap {
      padding: 8px 10px 10px;
      position: relative;
    }
    .composer-box {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 10px 12px 8px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .composer-box:focus-within {
      border-color: rgba(255, 255, 255, 0.22);
    }
    .composer-box.drag-over {
      border-color: var(--accent);
      background: rgba(79, 195, 247, 0.06);
    }
    #attachments {
      display: flex;
      gap: 5px;
      flex-wrap: wrap;
    }
    .att-badge {
      font-size: 11px;
      padding: 2px 7px;
      border-radius: 6px;
      background: rgba(79, 195, 247, 0.14);
      color: #b3e5fc;
      display: flex;
      align-items: center;
      gap: 5px;
      cursor: pointer;
    }
    .att-badge span { cursor: pointer; opacity: 0.8; }
    .att-thumb {
      width: 18px;
      height: 18px;
      border-radius: 3px;
      object-fit: cover;
      flex-shrink: 0;
    }
    .chat-media-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      align-items: flex-end;
      max-width: 100%;
    }
    .chat-media-img {
      max-width: 100%;
      max-height: 240px;
      border-radius: 10px;
      border: 1px solid var(--border);
      cursor: zoom-in;
      object-fit: contain;
      background: #111;
    }
    .chat-media-video {
      max-width: 100%;
      max-height: 220px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: #000;
    }
    .chat-media-audio {
      width: 100%;
      max-width: 280px;
      height: 34px;
    }
    .media-file-card {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: rgba(255, 255, 255, 0.03);
      cursor: pointer;
      font-size: 12px;
      color: var(--fg);
      max-width: 100%;
    }
    .media-file-card:hover {
      background: rgba(255, 255, 255, 0.07);
      border-color: rgba(255, 255, 255, 0.2);
    }
    .media-tag {
      font-size: 10px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 4px;
      background: rgba(248, 113, 113, 0.16);
      color: #fca5a5;
      text-transform: uppercase;
      flex-shrink: 0;
    }
    .media-tag.docx { background: rgba(59, 130, 246, 0.18); color: #93c5fd; }
    .media-tag.xlsx { background: rgba(34, 197, 94, 0.18); color: #86efac; }
    .media-tag.pptx { background: rgba(249, 115, 22, 0.18); color: #fdba74; }
    .diagram-preview-wrap {
      border: 1px solid var(--border);
      border-radius: 10px;
      background: #141416;
      margin: 6px 0;
      overflow: hidden;
    }
    .diagram-canvas {
      padding: 12px;
      display: flex;
      justify-content: center;
      overflow-x: auto;
      background: rgba(255, 255, 255, 0.015);
    }
    .diagram-canvas svg { max-width: 100%; height: auto; }
    #mediaLightbox {
      position: fixed;
      inset: 0;
      z-index: 120;
      display: none;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 12px;
      background: rgba(0, 0, 0, 0.86);
      padding: 16px;
    }
    #mediaLightbox.visible { display: flex; }
    #mediaLightboxBody {
      max-width: 96%;
      max-height: 78vh;
      overflow: auto;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #mediaLightboxBody img, #mediaLightboxBody video {
      max-width: 100%;
      max-height: 76vh;
      border-radius: 8px;
      border: 1px solid var(--border);
    }
    #mediaLightboxBody pre {
      background: #141414;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 12px;
      font-size: 12px;
      max-width: 92vw;
      max-height: 72vh;
      overflow: auto;
      white-space: pre-wrap;
      margin: 0;
    }
    #snippetHoverBox {
      position: fixed;
      z-index: 80;
      display: none;
      max-width: 340px;
      max-height: 200px;
      overflow: auto;
      background: #141414;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 8px 10px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.55);
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 11px;
      line-height: 1.4;
      white-space: pre-wrap;
      color: var(--fg);
      pointer-events: none;
    }
    textarea {
      width: 100%;
      min-height: 28px;
      max-height: 140px;
      resize: none;
      background: transparent;
      color: var(--fg);
      border: none;
      outline: none;
      font-family: inherit;
      font-size: 13px;
      line-height: 1.4;
      padding: 0;
    }
    textarea::placeholder { color: var(--muted); }
    .composer-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 2px;
    }
    .footer-left, .footer-right {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .ghost-btn {
      background: transparent;
      border: none;
      color: var(--muted);
      cursor: pointer;
      padding: 4px 6px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 12px;
      font-family: inherit;
    }
    .ghost-btn:hover {
      background: var(--hover);
      color: var(--fg);
    }
    .ghost-btn.recording {
      color: #ff6b6b;
      background: rgba(255, 107, 107, 0.12);
    }
    .model-pill {
      color: var(--fg);
      font-size: 12px;
      padding: 4px 8px;
    }
    .send-circle {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: none;
      background: rgba(255, 255, 255, 0.1);
      color: var(--fg);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .send-circle:hover {
      background: rgba(255, 255, 255, 0.2);
    }
    .send-circle.busy {
      background: rgba(255, 255, 255, 0.12);
      color: #f87171;
    }
    .popover {
      position: absolute;
      bottom: calc(100% - 2px);
      background: var(--popover-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 6px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      display: none;
      z-index: 30;
    }
    .popover.visible { display: block; }
    #contextPopover { left: 10px; width: 190px; }
    #modelPopover { left: 10px; width: 285px; max-height: 240px; overflow-y: auto; }
    #thinkingPopover { position: fixed; width: 155px; z-index: 45; bottom: auto; }
    .info-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 1px solid var(--muted);
      color: var(--muted);
      font-size: 9px;
      cursor: help;
      flex-shrink: 0;
    }
    #mentionsPopup { left: 10px; right: 10px; max-height: 170px; overflow-y: auto; }
    .popover-title {
      font-size: 11px;
      color: var(--muted);
      padding: 4px 8px 6px;
      font-weight: 600;
    }
    .popover-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 7px;
      cursor: pointer;
      font-size: 12px;
      color: var(--fg);
    }
    .popover-item:hover { background: var(--hover); }
    .popover-item-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .model-check {
      flex-shrink: 0;
      color: var(--muted);
      font-size: 12px;
    }
    .badge-new {
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.08);
      color: var(--muted);
    }
    .sparkle { color: #4fc3f7; font-size: 13px; }
    #historyDrawer {
      position: fixed;
      top: 0;
      left: 0;
      bottom: 0;
      width: 100%;
      background: #181818;
      border-right: 1px solid var(--border);
      z-index: 50;
      display: none;
      flex-direction: column;
      box-shadow: 4px 0 20px rgba(0, 0, 0, 0.5);
    }
    #historyDrawer.visible { display: flex; }
    .drawer-top { padding: 10px; display: flex; flex-direction: column; gap: 6px; border-bottom: 1px solid var(--border); }
    .drawer-close { align-self: flex-start; background: transparent; border: none; color: var(--muted); cursor: pointer; font-size: 14px; padding: 2px 4px; }
    .new-conv-btn {
      width: 100%;
      text-align: left;
      background: transparent;
      border: 1px solid var(--border);
      color: var(--fg);
      border-radius: 8px;
      padding: 9px 12px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
    }
    .new-conv-btn:hover { background: var(--hover); }
    .drawer-list { flex: 1; overflow-y: auto; padding: 10px; display: flex; flex-direction: column; gap: 4px; }
    .conv-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 9px 10px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      color: var(--fg);
    }
    .conv-item:hover { background: var(--hover); }
    .conv-item.active { background: rgba(255, 255, 255, 0.09); font-weight: 500; }
    .conv-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .conv-time { font-size: 12px; color: var(--muted); margin-left: 8px; }
    .drawer-footer { padding: 10px; border-top: 1px solid var(--border); }
    #rightSidePanel {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      width: 100%;
      background: #181818;
      z-index: 55;
      display: none;
      flex-direction: column;
    }
    #rightSidePanel.visible { display: flex; }
    .sp-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      border-bottom: 1px solid var(--border);
      font-size: 13px;
      font-weight: 500;
    }
    .sp-section-title {
      font-size: 11px;
      color: var(--muted);
      font-weight: 600;
      margin: 12px 0 6px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .sp-count {
      background: rgba(255, 255, 255, 0.08);
      padding: 0 6px;
      border-radius: 10px;
      font-size: 10px;
    }
    .sp-row {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 12px;
      color: var(--fg);
    }
    .sp-row:hover { background: var(--hover); }
    #moreMenu {
      position: fixed;
      top: 34px;
      right: 10px;
      width: 180px;
      background: var(--popover-bg);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 5px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      display: none;
      z-index: 60;
    }
    #moreMenu.visible { display: block; }
    .menu-sep { height: 1px; background: var(--border); margin: 4px 0; }
  </style>
</head>
<body>
  <div id="historyDrawer">
    <div class="drawer-top">
      <button class="drawer-close" id="btnCloseDrawer" title="Close">✕</button>
      <button class="new-conv-btn" id="btnNewConv">+ New Conversation</button>
      <input id="convSearchInput" placeholder="Search conversations..." style="width:100%;background:var(--card-bg);color:var(--fg);border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:13px;outline:none;" />
    </div>
    <div style="font-size:12px;color:var(--muted);padding:12px 14px 4px;font-weight:600;">Conversations</div>
    <div class="drawer-list" id="convList"></div>
    <div class="drawer-footer">
      <button class="ghost-btn" id="btnDrawerSettings" style="width:100%;justify-content:flex-start;font-size:13px;padding:8px 10px;">⚙ Settings</button>
    </div>
  </div>

  <div id="rightSidePanel">
    <div class="sp-header">
      <span id="spTitle">Side Panel</span>
      <div style="display:flex;gap:4px;">
        <button class="ghost-btn" id="btnSpOverview" style="display:none;font-size:11px;">All</button>
        <button class="ghost-btn" id="btnCloseRightPanel" title="Close">✕</button>
      </div>
    </div>
    <div id="spOverview" style="flex:1;overflow-y:auto;padding:10px 12px;">
      <input id="spSearchInput" placeholder="Search subagents, tasks, artifacts..." style="width:100%;background:var(--card-bg);color:var(--fg);border:1px solid var(--border);border-radius:8px;padding:7px 10px;font-size:12px;outline:none;margin-bottom:8px;" />
      <div class="sp-row" id="btnSideQuestion" style="border:1px solid var(--border);margin-bottom:8px;">
        <span>+ Side Question</span>
      </div>
      <div class="sp-section-title">Subagents <span class="sp-count" id="spSubCount">0</span></div>
      <div id="spSubList"></div>
      <div class="sp-section-title">Background Tasks <span class="sp-count" id="spTaskCount">0</span></div>
      <div id="spTaskList"></div>
      <div class="sp-section-title">Artifacts <span class="sp-count" id="spArtCount">0</span></div>
      <div id="spArtList"></div>
    </div>
    <div id="spDetail" style="display:none;flex:1;flex-direction:column;overflow:hidden;">
      <div id="spDetailMessages" style="flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;"></div>
      <div style="padding:8px 10px;border-top:1px solid var(--border);display:flex;gap:6px;">
        <input id="spSubInput" placeholder="Message subagent..." style="flex:1;background:var(--card-bg);color:var(--fg);border:1px solid var(--border);border-radius:8px;padding:7px 10px;font-size:12px;outline:none;" />
        <button class="send-circle" id="btnSpSend" title="Send to subagent">→</button>
      </div>
    </div>
  </div>

  <header>
    <div class="header-left">
      <button class="ghost-btn" id="btnOpenDrawer" title="Conversations" style="padding:4px;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
      </button>
      <button class="ghost-btn" id="btnSearchConvs" title="Search Conversations" style="padding:4px;">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
      </button>
      <span id="headerTitle">New Conversation</span>
    </div>
    <div class="header-actions">
      <button id="btnSettings" title="More Actions">⋮</button>
      <button id="btnClear" title="New Conversation">+</button>
      <button id="btnRightPanel" title="Subagents & Tasks Panel">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg>
      </button>
    </div>
  </header>

  <div id="moreMenu">
    <div class="popover-item" data-more="rename"><span class="popover-item-left"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg> Rename</span></div>
    <div class="popover-item" data-more="pin"><span class="popover-item-left"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg> Pin</span></div>
    <div class="popover-item" data-more="archive"><span class="popover-item-left"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg> Archive</span></div>
    <div class="menu-sep"></div>
    <div class="popover-item" data-more="copy"><span class="popover-item-left"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy</span></div>
    <div class="popover-item" data-more="fork"><span class="popover-item-left"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v1a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9"/><path d="M12 12v3"/></svg> Fork</span></div>
    <div class="menu-sep"></div>
    <div class="popover-item" data-more="settings"><span class="popover-item-left"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg> Settings</span></div>
  </div>

  <div id="messages">
    <div id="welcomeScreen" class="welcome-screen">
      <img src="${geminiIconUri}" width="48" height="48" alt="Gemini" style="filter:grayscale(100%) opacity(0.75);" />
      <h2>RiDa Code</h2>
      <p id="welcomeDesc">Enter your official Gemini API Key in Settings to start coding with RiDa Code.</p>
      <button id="btnWelcomeSettings" class="welcome-btn">Open Settings</button>
    </div>
  </div>

  <div id="queuePanel">
    <div style="font-size:11px;color:var(--muted);display:flex;justify-content:space-between;">
      <span>Queued Messages <span id="queueCount" style="background:rgba(255,255,255,0.1);padding:0 5px;border-radius:8px;color:var(--fg);">0</span> · Sends after agent finishes working</span>
    </div>
    <div id="queueList"></div>
  </div>

  <div id="changesBar">
    <div id="changesList"></div>
    <div class="changes-footer">
      <button class="ghost-btn" id="btnToggleChanges" style="padding:2px 4px;color:var(--fg);gap:5px;"></button>
      <div style="display:flex;gap:6px;">
        <button class="ghost-btn" id="btnRejectAll">Reject all</button>
        <button class="btn-accept" id="btnAcceptAll">Accept all</button>
      </div>
    </div>
  </div>

  <div id="tasksBar">
    <div id="bgTasksPopover">
      <div class="bg-tasks-head">
        <span>Background Tasks</span>
        <span id="bgTasksSub" style="font-size:11px;color:var(--muted);font-weight:400;"></span>
      </div>
      <div id="bgTasksList"></div>
    </div>
    <button class="tasks-trigger" id="btnTasksToggle" type="button"></button>
  </div>

  <div id="snippetHoverBox"></div>
  <div id="mediaLightbox">
    <div style="width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <span id="mediaLightboxTitle" style="font-size:12px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <button class="ghost-btn" id="btnLightboxOpen" style="border:1px solid var(--border);padding:3px 8px;color:var(--fg);">Open in VS Code</button>
        <button class="ghost-btn" id="btnLightboxClose" style="padding:3px 8px;color:var(--fg);">✕</button>
      </div>
    </div>
    <div id="mediaLightboxBody"></div>
  </div>

  <div class="composer-wrap">
    <!-- Add Context Popover (+) -->
    <div id="contextPopover" class="popover">
      <div class="popover-title">Add Context</div>
      <div class="popover-item" data-ctx="files">
        <span class="popover-item-left"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg> Files</span>
      </div>
      <div class="popover-item" data-ctx="folder">
        <span class="popover-item-left"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg> Folder</span>
      </div>
      <div class="popover-item" data-ctx="mentions">
        <span class="popover-item-left"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg> Mentions</span>
      </div>
      <div class="popover-item" data-ctx="actions">
        <span class="popover-item-left"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/><line x1="9" y1="15" x2="15" y2="9"/></svg> Actions</span>
      </div>
      <div class="popover-item" data-ctx="browser">
        <span class="popover-item-left"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg> Browser</span>
      </div>
    </div>

    <!-- Model Selector Popover -->
    <div id="modelPopover" class="popover">
      <div class="popover-title">Model</div>
      <div id="modelList"></div>
    </div>

    <!-- Thinking Effort Submenu -->
    <div id="thinkingPopover" class="popover">
      <div class="popover-title" style="display:flex;justify-content:space-between;align-items:center;">
        <span>Thinking effort</span>
        <span class="info-icon" title="Controls how much time and quota the model spends reasoning before responding. Higher effort improves accuracy on hard problems.">i</span>
      </div>
      <div class="popover-item" data-effort="Low"><span>Low</span><span class="effort-check"></span></div>
      <div class="popover-item" data-effort="Medium"><span>Medium</span><span class="effort-check">✓</span></div>
      <div class="popover-item" data-effort="High"><span>High</span><span class="effort-check"></span></div>
      <div class="popover-item" data-effort="Extra High"><span>Extra High</span><span class="effort-check"></span></div>
    </div>

    <!-- Mentions Autocomplete Popover -->
    <div id="mentionsPopup" class="popover"></div>

    <div class="composer-box">
      <div id="attachments"></div>
      <textarea id="promptInput" rows="1" placeholder="Ask anything, @ to mention, / for actions"></textarea>
      <div class="composer-footer">
        <div class="footer-left">
          <button class="ghost-btn" id="btnPlus" title="Add Context">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <button class="ghost-btn model-pill" id="btnModel" title="Select Gemini Model">
            <img src="${geminiIconUri}" width="14" height="14" alt="Gemini" />
            <span id="activeModelLabel">Model unavailable</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
        </div>
        <div class="footer-right">
          <button class="ghost-btn" id="btnMic" title="Voice Input (Microphone)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
          </button>
          <button class="send-circle" id="btnSend" title="Send (or Queue while busy)">
            <svg id="sendIcon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          </button>
        </div>
      </div>
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();
    const messagesEl = document.getElementById('messages');
    const promptInput = document.getElementById('promptInput');
    const welcomeScreen = document.getElementById('welcomeScreen');
    const welcomeDesc = document.getElementById('welcomeDesc');
    const welcomeTitle = welcomeScreen.querySelector('h2');
    let pcName = 'Developer';
    const greetings = [
      "Let's build something great today.",
      'Ready to ship your next idea.',
      'What are we creating today?',
      "Let's turn ideas into clean code."
    ];
    function updateWelcome(hasKey) {
      if (hasKey) {
        welcomeTitle.textContent = 'Hello, ' + pcName;
        welcomeDesc.textContent = greetings[Math.floor(Math.random() * greetings.length)];
        btnWelcomeSettings.style.display = 'none';
      } else {
        welcomeTitle.textContent = 'RiDa Code';
        welcomeDesc.textContent = 'Enter your official Gemini API Key in Settings to start coding with RiDa Code.';
        btnWelcomeSettings.style.display = 'inline-block';
      }
    }
    const btnWelcomeSettings = document.getElementById('btnWelcomeSettings');
    const headerTitle = document.getElementById('headerTitle');
    const attachmentsEl = document.getElementById('attachments');
    const mentionsPopup = document.getElementById('mentionsPopup');
    const contextPopover = document.getElementById('contextPopover');
    const modelPopover = document.getElementById('modelPopover');
    const activeModelLabel = document.getElementById('activeModelLabel');
    const queuePanel = document.getElementById('queuePanel');
    const queueList = document.getElementById('queueList');
    const changesBar = document.getElementById('changesBar');
    const changesList = document.getElementById('changesList');
    const btnToggleChanges = document.getElementById('btnToggleChanges');
    let pendingChanges = [];

    function updateChangesToggleLabel() {
      const isOpen = changesList.classList.contains('open');
      btnToggleChanges.innerHTML =
        '<span>' + pendingChanges.length + (pendingChanges.length === 1 ? ' File With Changes' : ' Files With Changes') + '</span>' +
        '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="transition:transform 0.15s;transform:rotate(' + (isOpen ? '90deg' : '0deg') + ');"><polyline points="9 18 15 12 9 6"/></svg>';
    }

    function renderChangesBar() {
      changesList.innerHTML = '';
      if (pendingChanges.length === 0) {
        changesBar.classList.remove('visible');
        changesList.classList.remove('open');
        return;
      }
      changesBar.classList.add('visible');
      updateChangesToggleLabel();
      pendingChanges.forEach((c) => {
        const row = document.createElement('div');
        row.className = 'change-row';
        row.innerHTML =
          '<span style="color:#4ade80;">+' + c.added + '</span>' +
          '<span style="color:#f87171;">-' + c.removed + '</span>' +
          '<span style="font-weight:500;">' + escapeHtml(c.file) + '</span>' +
          '<span style="color:var(--muted);font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(c.path) + '</span>';
        row.onclick = () => vscode.postMessage({ type: 'openDiff', path: c.path, beforeContent: c.beforeContent, afterContent: c.afterContent });
        changesList.appendChild(row);
      });
    }

    btnToggleChanges.onclick = () => {
      changesList.classList.toggle('open');
      updateChangesToggleLabel();
    };
    document.getElementById('btnAcceptAll').onclick = () => {
      pendingChanges = [];
      renderChangesBar();
    };
    document.getElementById('btnRejectAll').onclick = () => {
      vscode.postMessage({ type: 'rejectAllChanges', changes: pendingChanges });
      pendingChanges = [];
      renderChangesBar();
    };
    const btnSend = document.getElementById('btnSend');
    const btnMic = document.getElementById('btnMic');
    const historyDrawer = document.getElementById('historyDrawer');
    const convListEl = document.getElementById('convList');
    const convSearchInput = document.getElementById('convSearchInput');
    let allConversations = [];

    let isBusy = false;
    let attachments = [];
    let messageQueue = [];
    let recognition = null;
    let isRecording = false;
    let currentModel = 'gemini-2.5-flash';
    let currentConvId = '';
    let sendMessageKey = 'Enter';
    let queuedMessagesMode = 'Queue';

    function formatRelTime(ts) {
      const diff = Math.floor((Date.now() - ts) / 1000);
      if (diff < 60) return 'now';
      if (diff < 3600) return Math.floor(diff / 60) + 'm';
      if (diff < 86400) return Math.floor(diff / 3600) + 'h';
      return Math.floor(diff / 86400) + 'd';
    }

    function renderConversations(convs) {
      allConversations = convs || [];
      const q = (convSearchInput.value || '').toLowerCase();
      convListEl.innerHTML = '';
      allConversations
        .filter((c) => {
          if (!q) return true;
          return (
            String(c.title || '').toLowerCase().includes(q) ||
            String(c.searchText || '').toLowerCase().includes(q)
          );
        })
        .forEach((c) => {
          const row = document.createElement('div');
          row.className = 'conv-item' + (c.id === currentConvId ? ' active' : '');
          row.style.flexDirection = 'column';
          row.style.alignItems = 'stretch';
          const top = document.createElement('div');
          top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
          top.innerHTML = '<span class="conv-title">' + c.title + '</span><span class="conv-time">' + formatRelTime(c.updatedAt) + '</span>';
          row.appendChild(top);
          if (q && c.searchText) {
            const idx = c.searchText.toLowerCase().indexOf(q);
            if (idx >= 0) {
              const snippet = document.createElement('div');
              snippet.style.cssText = 'font-size:10px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:2px;';
              snippet.textContent = '...' + c.searchText.slice(Math.max(0, idx - 15), idx + 40) + '...';
              row.appendChild(snippet);
            }
          }
          row.onclick = () => {
            vscode.postMessage({ type: 'loadConversation', id: c.id });
            historyDrawer.classList.remove('visible');
          };
          convListEl.appendChild(row);
        });
    }

    convSearchInput.oninput = () => renderConversations(allConversations);
    document.getElementById('btnOpenDrawer').onclick = () => historyDrawer.classList.add('visible');
    document.getElementById('btnSearchConvs').onclick = () => {
      historyDrawer.classList.add('visible');
      convSearchInput.focus();
    };
    document.getElementById('btnCloseDrawer').onclick = () => historyDrawer.classList.remove('visible');
    document.getElementById('btnNewConv').onclick = () => {
      vscode.postMessage({ type: 'newConversation' });
      historyDrawer.classList.remove('visible');
    };
    document.getElementById('btnDrawerSettings').onclick = () => {
      vscode.postMessage({ type: 'openSettings' });
      historyDrawer.classList.remove('visible');
    };

    function closePopovers() {
      contextPopover.classList.remove('visible');
      modelPopover.classList.remove('visible');
      thinkingPopover.classList.remove('visible');
      mentionsPopup.classList.remove('visible');
      bgTasksPopover.classList.remove('visible');
    }

    function autoResize() {
      promptInput.style.height = 'auto';
      promptInput.style.height = Math.min(promptInput.scrollHeight, 140) + 'px';
    }

    window.copyCodeBlock = function (btn) {
      const codeEl = btn.closest('.code-block-wrap')?.querySelector('code');
      if (codeEl) navigator.clipboard?.writeText(codeEl.textContent || '');
    };
    window.mentionCodeBlock = function (btn) {
      const wrap = btn.closest('.code-block-wrap');
      const codeEl = wrap?.querySelector('code');
      const lang = wrap?.querySelector('.code-block-header span')?.textContent || 'code';
      if (codeEl) {
        attachments.push({
          type: 'file',
          label: '<> Code snippet (' + lang + ')',
          pathOrUrl: lang + ' snippet',
          content: codeEl.textContent || ''
        });
        renderAttachments();
        promptInput.focus();
      }
    };

    function escapeHtml(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function unescapeHtmlEntities(str) {
      return String(str || '')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, '\\x27')
        .replace(/&amp;/g, '&');
    }

    function sanitizeSvgHtml(rawSvg) {
      const cleaned = rawSvg
        .replace(/<script[\\s\\S]*?<\\/script>/gi, '')
        .replace(/\\son[a-z]+\\s*=\\s*(?:"[^"]*"|\\x27[^\\x27]*\\x27|[^\\s>]+)/gi, '')
        .replace(/javascript:/gi, '');
      return /<svg[\\s>]/i.test(cleaned) ? cleaned : '';
    }

    function renderMermaidToSvg(src) {
      const lines = String(src || '').split(/\\r?\\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('%%'));
      if (lines.length < 2) return '';
      const head = lines[0].toLowerCase();
      if (head.startsWith('flowchart') || head.startsWith('graph')) {
        const nodes = [];
        const nodeLabels = {};
        const edges = [];
        const regNode = (rawTok) => {
          const m = rawTok.trim().match(/^([A-Za-z0-9_]+)(?:\\[([^\\]]+)\\]|\\(([^)]+)\\)|\\{([^}]+)\\})?/);
          if (!m) return null;
          const id = m[1];
          if (!nodeLabels[id]) {
            nodeLabels[id] = (m[2] || m[3] || m[4] || id).trim();
            nodes.push(id);
          }
          return id;
        };
        for (let i = 1; i < lines.length; i++) {
          const ln = lines[i];
          const arrowM = ln.match(/^(.+?)\\s*(?:-->|==>|-.->|--\\|([^|]+)\\|-->)\\s*(.+)$/);
          if (arrowM) {
            const from = regNode(arrowM[1]);
            const to = regNode(arrowM[3]);
            if (from && to) edges.push({ from, to, label: (arrowM[2] || '').trim() });
          } else {
            regNode(ln);
          }
        }
        if (nodes.length === 0) return '';
        const isLR = /\\b(LR|RL)\\b/i.test(lines[0]);
        const boxW = 140, boxH = 38, gap = 36;
        const svgW = isLR ? Math.max(320, nodes.length * (boxW + gap) + 30) : 340;
        const svgH = isLR ? 130 : Math.max(120, nodes.length * (boxH + gap) + 20);
        const pos = {};
        nodes.forEach((id, idx) => {
          pos[id] = isLR
            ? { x: 20 + idx * (boxW + gap), y: 46 }
            : { x: 100, y: 16 + idx * (boxH + gap) };
        });
        let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + svgW + ' ' + svgH + '" width="' + svgW + '" height="' + svgH + '">';
        svg += '<defs><marker id="mArr" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0,0 L8,3 L0,6 Z" fill="#4fc3f7"/></marker></defs>';
        edges.forEach((ed) => {
          const p1 = pos[ed.from], p2 = pos[ed.to];
          const x1 = isLR ? p1.x + boxW : p1.x + boxW / 2;
          const y1 = isLR ? p1.y + boxH / 2 : p1.y + boxH;
          const x2 = isLR ? p2.x - 2 : p2.x + boxW / 2;
          const y2 = isLR ? p2.y + boxH / 2 : p2.y - 2;
          svg += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#4fc3f7" stroke-width="1.6" marker-end="url(#mArr)"/>';
        });
        nodes.forEach((id) => {
          const p = pos[id];
          const lbl = escapeHtml(String(nodeLabels[id]).slice(0, 22));
          svg += '<rect x="' + p.x + '" y="' + p.y + '" width="' + boxW + '" height="' + boxH + '" rx="8" fill="#222226" stroke="rgba(79,195,247,0.55)" stroke-width="1.2"/>';
          svg += '<text x="' + (p.x + boxW / 2) + '" y="' + (p.y + 23) + '" text-anchor="middle" fill="#e5e7eb" font-size="12" font-family="sans-serif">' + lbl + '</text>';
        });
        svg += '</svg>';
        return svg;
      }
      return '';
    }

    window.toggleDiagramSource = function (btn) {
      const wrap = btn.closest('.diagram-preview-wrap');
      const pre = wrap && wrap.querySelector('pre');
      if (!pre) return;
      const open = pre.style.display === 'none';
      pre.style.display = open ? 'block' : 'none';
      btn.textContent = open ? 'Hide code' : 'Code';
    };

    function renderMarkdown(text) {
      const codeBlocks = [];
      let raw = escapeHtml(text || '').replace(/\\r\\n/g, '\\n');
      raw = raw.replace(/\\x60\\x60\\x60([a-zA-Z0-9_-]*)\\n([\\s\\S]*?)\\x60\\x60\\x60/g, function (_m, lang, code) {
        const label = lang || 'code';
        const lower = label.toLowerCase();
        const mentionSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg>';
        const copySvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
        let visualSvg = '';
        if (lower === 'svg') {
          visualSvg = sanitizeSvgHtml(unescapeHtmlEntities(code));
        } else if (lower === 'mermaid') {
          visualSvg = renderMermaidToSvg(unescapeHtmlEntities(code));
        }
        const blockHtml = visualSvg
          ? '<div class="diagram-preview-wrap">' +
              '<div class="code-block-header">' +
                '<span>' + label + ' preview</span>' +
                '<div class="code-block-actions">' +
                  '<button class="ghost-btn" onclick="toggleDiagramSource(this)">Code</button>' +
                  '<button class="ghost-btn" title="Mention in prompt" onclick="mentionCodeBlock(this)">' + mentionSvg + '</button>' +
                  '<button class="ghost-btn" title="Copy code" onclick="copyCodeBlock(this)">' + copySvg + '</button>' +
                '</div>' +
              '</div>' +
              '<div class="diagram-canvas">' + visualSvg + '</div>' +
              '<pre style="display:none;border-top:1px solid var(--border);"><code>' + code.trim() + '</code></pre>' +
            '</div>'
          : '<div class="code-block-wrap">' +
              '<div class="code-block-header">' +
                '<span>' + label + '</span>' +
                '<div class="code-block-actions">' +
                  '<button class="ghost-btn" title="Mention in prompt" onclick="mentionCodeBlock(this)">' + mentionSvg + '</button>' +
                  '<button class="ghost-btn" title="Copy code" onclick="copyCodeBlock(this)">' + copySvg + '</button>' +
                '</div>' +
              '</div>' +
              '<pre><code>' + code.trim() + '</code></pre>' +
            '</div>';
        const token = '@@CODEBLOCK_' + codeBlocks.length + '@@';
        codeBlocks.push(blockHtml);
        return '\\n' + token + '\\n';
      });

      const lines = raw.split('\\n');
      const out = [];
      let listMode = null;
      const closeList = () => {
        if (listMode) { out.push('</' + listMode + '>'); listMode = null; }
      };
      const inlineFmt = (s) => s
        .replace(/\\x60([^\\x60]+)\\x60/g, function (_m, inner) {
          const isFile = /^[a-zA-Z0-9_.\\\\/-]+\\.[a-zA-Z0-9]{1,8}$/.test(inner.trim()) || /^[a-zA-Z0-9_.-]+\\/[a-zA-Z0-9_.\\\\/-]+$/.test(inner.trim());
          if (isFile) {
            const safePath = inner.trim().replace(/\\\\/g, '/').replace(/\\x27/g, '');
            return '<code class="file-chip" title="Open in VS Code" onclick="vscode.postMessage({type:\\x27openFile\\x27,path:\\x27' + safePath + '\\x27})">' + inner + '</code>';
          }
          return '<code>' + inner + '</code>';
        })
        .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>')
        .replace(/\\[([^\\]]+)\\]\\((file:\\/\\/\\/[^)]+)\\)/g, function (_m, label, href) {
          const safeHref = href.replace(/\\\\/g, '/').replace(/\\x27/g, '');
          return '<a href="#" style="color:#4fc3f7;text-decoration:none;" onclick="vscode.postMessage({type:\\x27openFile\\x27,path:\\x27' + safeHref + '\\x27});return false;">' + label + '</a>';
        });

      for (const line of lines) {
        const t = line.trim();
        if (!t) { closeList(); continue; }
        const cbMatch = t.match(/^@@CODEBLOCK_([0-9]+)@@$/);
        if (cbMatch) { closeList(); out.push(codeBlocks[Number(cbMatch[1])]); continue; }
        if (/^---+$/.test(t)) { closeList(); out.push('<hr style="border:none;border-top:1px solid var(--border);margin:8px 0;"/>'); continue; }
        if (t.startsWith('### ')) { closeList(); out.push('<h4 style="font-size:13px;">' + inlineFmt(t.slice(4)) + '</h4>'); continue; }
        if (t.startsWith('## ')) { closeList(); out.push('<h3 style="font-size:14px;">' + inlineFmt(t.slice(3)) + '</h3>'); continue; }
        if (t.startsWith('# ')) { closeList(); out.push('<h2 style="font-size:15px;">' + inlineFmt(t.slice(2)) + '</h2>'); continue; }
        if (/^\\*\\*[^*]+\\*\\*:?$/.test(t)) { closeList(); out.push('<div class="md-section">' + inlineFmt(t) + '</div>'); continue; }
        if (t.startsWith('&gt; ')) { closeList(); out.push('<blockquote>' + inlineFmt(t.slice(5)) + '</blockquote>'); continue; }
        const ulMatch = t.match(/^[-*] (.+)$/);
        if (ulMatch) {
          if (listMode !== 'ul') { closeList(); out.push('<ul>'); listMode = 'ul'; }
          out.push('<li>' + inlineFmt(ulMatch[1]) + '</li>');
          continue;
        }
        const olMatch = t.match(/^([0-9]+)\\. (.+)$/);
        if (olMatch) {
          if (listMode !== 'ol') { closeList(); out.push('<ol start="' + olMatch[1] + '">'); listMode = 'ol'; }
          out.push('<li>' + inlineFmt(olMatch[2]) + '</li>');
          continue;
        }
        closeList();
        out.push('<p>' + inlineFmt(t) + '</p>');
      }
      closeList();
      return out.join('');
    }

    let streamingEl = null;
    let streamingText = '';
    let userMsgCounter = 0;

    function cleanErrorForDisplay(raw) {
      const str = String(raw || '').trim();
      const objIdx = str.indexOf('{');
      const arrIdx = str.indexOf('[');
      const jsonIdx = objIdx >= 0 && arrIdx >= 0 ? Math.min(objIdx, arrIdx) : Math.max(objIdx, arrIdx);
      if (jsonIdx >= 0) {
        try {
          const parsed = JSON.parse(str.slice(jsonIdx));
          const item = Array.isArray(parsed) ? parsed[0] : parsed;
          const m = (item && item.error && item.error.message) || (item && item.message);
          if (m && typeof m === 'string') return m.replace(/\\s+/g, ' ').trim();
        } catch {
          const prefix = str.slice(0, jsonIdx).replace(/:\\s*$/, '').trim();
          if (prefix) return prefix;
        }
      }
      return str;
    }

    function addMessage(role, text, msgAttachments, msgOpts) {
      if (welcomeScreen) welcomeScreen.style.display = 'none';
      if (role === 'user') {
        const idx = userMsgCounter++;
        const wrap = document.createElement('div');
        wrap.className = 'user-msg-wrap';
        if (Array.isArray(msgAttachments) && msgAttachments.length > 0) {
          const mediaList = document.createElement('div');
          mediaList.className = 'chat-media-list';
          const attRow = document.createElement('div');
          attRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end;';
          msgAttachments.forEach((att) => {
            const mSrc = getMediaSrc(att);
            const mime = att.mimeType || '';
            if (mime.startsWith('image/') && mSrc) {
              const img = document.createElement('img');
              img.className = 'chat-media-img';
              img.src = mSrc;
              img.alt = att.label || 'Image';
              img.title = att.label + ' (Click to zoom)';
              img.onclick = () => openMediaLightbox(att);
              mediaList.appendChild(img);
              return;
            }
            if (mime.startsWith('video/') && mSrc) {
              const vid = document.createElement('video');
              vid.className = 'chat-media-video';
              vid.controls = true;
              vid.preload = 'metadata';
              vid.src = mSrc;
              mediaList.appendChild(vid);
              return;
            }
            if (mime.startsWith('audio/') && mSrc) {
              const aud = document.createElement('audio');
              aud.className = 'chat-media-audio';
              aud.controls = true;
              aud.src = mSrc;
              mediaList.appendChild(aud);
              return;
            }
            if (mime === 'application/pdf') {
              const card = document.createElement('div');
              card.className = 'media-file-card';
              card.innerHTML = '<span class="media-tag">PDF</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(att.label) + '</span>';
              card.title = 'Click to open PDF';
              card.onclick = () => vscode.postMessage({ type: 'openFile', path: att.pathOrUrl });
              mediaList.appendChild(card);
              return;
            }
            const b = document.createElement('button');
            b.className = 'att-badge';
            b.style.cssText = 'border:none;cursor:pointer;';
            b.textContent = att.label;
            b.title = att.pathOrUrl;
            if (att.content) {
              b.onmouseenter = () => showHoverSnippet(b, att.content);
              b.onmouseleave = () => { snippetHoverBox.style.display = 'none'; };
            }
            b.onclick = () => {
              if (att.type === 'url') vscode.postMessage({ type: 'openBrowser', url: att.pathOrUrl });
              else vscode.postMessage({ type: 'openFile', path: att.pathOrUrl });
            };
            attRow.appendChild(b);
          });
          if (mediaList.children.length > 0) wrap.appendChild(mediaList);
          if (attRow.children.length > 0) wrap.appendChild(attRow);
        }
        const div = document.createElement('div');
        div.className = 'msg user';
        div.style.maxWidth = '100%';
        div.textContent = text;
        const actions = document.createElement('div');
        actions.className = 'user-msg-actions';

        const copyBtn = document.createElement('button');
        copyBtn.className = 'ghost-btn';
        copyBtn.title = 'Copy';
        copyBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
        copyBtn.onclick = () => navigator.clipboard?.writeText(text);

        const undoBtn = document.createElement('button');
        undoBtn.className = 'ghost-btn';
        undoBtn.title = 'Undo to this point';
        undoBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>';
        undoBtn.onclick = () => {
          while (wrap.nextSibling) wrap.nextSibling.remove();
          wrap.remove();
          userMsgCounter = idx;
          promptInput.value = text;
          autoResize();
          promptInput.focus();
          vscode.postMessage({ type: 'undoToPoint', userIndex: idx });
        };

        actions.appendChild(copyBtn);
        actions.appendChild(undoBtn);
        wrap.appendChild(div);
        wrap.appendChild(actions);
        messagesEl.appendChild(wrap);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return div;
      }
      if (role === 'error') {
        const raw = String(text || '');
        const cleanMsg = cleanErrorForDisplay(raw);
        const wrap = document.createElement('div');
        wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;align-items:flex-start;';
        const div = document.createElement('div');
        div.className = 'msg error';
        div.textContent = cleanMsg;
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:6px;';
        const copyErrBtn = document.createElement('button');
        copyErrBtn.className = 'ghost-btn';
        copyErrBtn.textContent = 'Copy error';
        copyErrBtn.onclick = () => navigator.clipboard?.writeText(raw);
        actions.appendChild(copyErrBtn);
        if (!(msgOpts && msgOpts.noRetry)) {
          const retryBtn = document.createElement('button');
          retryBtn.className = 'ghost-btn';
          retryBtn.textContent = 'Retry';
          retryBtn.onclick = () => {
            wrap.remove();
            setBusyState(true);
            showThinking();
            vscode.postMessage({ type: 'retryLastTurn' });
          };
          actions.appendChild(retryBtn);
        }
        wrap.appendChild(div);
        wrap.appendChild(actions);
        messagesEl.appendChild(wrap);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return div;
      }
      const div = document.createElement('div');
      div.className = 'msg ' + role;
      if (role === 'assistant') {
        div.innerHTML = renderMarkdown(text);
      } else {
        div.textContent = text;
      }
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      return div;
    }

    function addToolCard(text) {
      const div = document.createElement('div');
      div.className = 'tool-card';
      div.textContent = text;
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    const snippetHoverBox = document.getElementById('snippetHoverBox');
    const mediaLightbox = document.getElementById('mediaLightbox');
    const mediaLightboxTitle = document.getElementById('mediaLightboxTitle');
    const mediaLightboxBody = document.getElementById('mediaLightboxBody');
    const btnLightboxOpen = document.getElementById('btnLightboxOpen');
    let lightboxFilePath = '';

    document.getElementById('btnLightboxClose').onclick = () => {
      mediaLightbox.classList.remove('visible');
      mediaLightboxBody.innerHTML = '';
    };
    mediaLightbox.onclick = (e) => {
      if (e.target === mediaLightbox) {
        mediaLightbox.classList.remove('visible');
        mediaLightboxBody.innerHTML = '';
      }
    };
    btnLightboxOpen.onclick = () => {
      if (lightboxFilePath) vscode.postMessage({ type: 'openFile', path: lightboxFilePath });
    };

    function getMediaSrc(att) {
      if (!att) return '';
      if (att.previewUri) return att.previewUri;
      if (att.base64Data && att.mimeType) return 'data:' + att.mimeType + ';base64,' + att.base64Data;
      return '';
    }

    function openMediaLightbox(att) {
      const src = getMediaSrc(att);
      const mime = (att && att.mimeType) || '';
      lightboxFilePath = (att && att.pathOrUrl) || '';
      btnLightboxOpen.style.display = (lightboxFilePath && (lightboxFilePath.includes('\\\\') || lightboxFilePath.includes('/'))) ? 'inline-block' : 'none';
      mediaLightboxTitle.textContent = (att && att.label) || 'Preview';
      mediaLightboxBody.innerHTML = '';
      if (mime.startsWith('image/') && src) {
        const img = document.createElement('img');
        img.src = src;
        mediaLightboxBody.appendChild(img);
      } else if (mime.startsWith('video/') && src) {
        const vid = document.createElement('video');
        vid.controls = true;
        vid.autoplay = true;
        vid.src = src;
        mediaLightboxBody.appendChild(vid);
      } else if (mime.startsWith('audio/') && src) {
        const aud = document.createElement('audio');
        aud.controls = true;
        aud.autoplay = true;
        aud.src = src;
        mediaLightboxBody.appendChild(aud);
      } else if (att && att.content) {
        const pre = document.createElement('pre');
        pre.textContent = String(att.content);
        mediaLightboxBody.appendChild(pre);
      } else {
        const msg = document.createElement('div');
        msg.style.cssText = 'color:var(--muted);font-size:12px;';
        msg.textContent = 'Click "Open in VS Code" to view ' + ((att && att.label) || 'this file') + '.';
        mediaLightboxBody.appendChild(msg);
      }
      mediaLightbox.classList.add('visible');
    }

    function showHoverSnippet(anchorEl, textContent) {
      const rect = anchorEl.getBoundingClientRect();
      snippetHoverBox.innerHTML = '';
      snippetHoverBox.textContent = String(textContent).slice(0, 1500);
      snippetHoverBox.style.display = 'block';
      snippetHoverBox.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 350)) + 'px';
      snippetHoverBox.style.bottom = (window.innerHeight - rect.top + 6) + 'px';
    }

    function renderAttachments() {
      attachmentsEl.innerHTML = '';
      attachments.forEach((att, idx) => {
        const badge = document.createElement('div');
        badge.className = 'att-badge';
        const mSrc = getMediaSrc(att);
        const mime = att.mimeType || '';
        if (mime.startsWith('image/') && mSrc) {
          const thumb = document.createElement('img');
          thumb.className = 'att-thumb';
          thumb.src = mSrc;
          badge.appendChild(thumb);
        } else if (mime === 'application/pdf') {
          const tag = document.createElement('span');
          tag.className = 'media-tag';
          tag.textContent = 'PDF';
          badge.appendChild(tag);
        } else if (mime.startsWith('video/')) {
          const icon = document.createElement('span');
          icon.textContent = '🎬';
          badge.appendChild(icon);
        } else if (mime.startsWith('audio/')) {
          const icon = document.createElement('span');
          icon.textContent = '🎵';
          badge.appendChild(icon);
        }
        const lbl = document.createElement('strong');
        lbl.style.cssText = 'font-weight:400;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        lbl.textContent = att.label;
        badge.appendChild(lbl);
        const closeX = document.createElement('span');
        closeX.textContent = '✕';
        closeX.onclick = (e) => {
          e.stopPropagation();
          snippetHoverBox.style.display = 'none';
          attachments.splice(idx, 1);
          renderAttachments();
        };
        badge.appendChild(closeX);
        badge.onclick = () => {
          if (att.mimeType || att.content) openMediaLightbox(att);
        };
        if (att.content) {
          badge.onmouseenter = () => showHoverSnippet(badge, att.content);
          badge.onmouseleave = () => { snippetHoverBox.style.display = 'none'; };
        } else if (mime.startsWith('image/') && mSrc) {
          badge.onmouseenter = () => {
            const rect = badge.getBoundingClientRect();
            snippetHoverBox.innerHTML = '<img src="' + mSrc + '" style="max-width:260px;max-height:170px;border-radius:6px;display:block;" />';
            snippetHoverBox.style.display = 'block';
            snippetHoverBox.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - 280)) + 'px';
            snippetHoverBox.style.bottom = (window.innerHeight - rect.top + 6) + 'px';
          };
          badge.onmouseleave = () => { snippetHoverBox.style.display = 'none'; };
        }
        attachmentsEl.appendChild(badge);
      });
    }

    function renderQueue() {
      queueList.innerHTML = '';
      document.getElementById('queueCount').textContent = String(messageQueue.length);
      if (messageQueue.length === 0) {
        queuePanel.classList.remove('visible');
        return;
      }
      queuePanel.classList.add('visible');
      messageQueue.forEach((item, idx) => {
        const row = document.createElement('div');
        row.className = 'queue-item';
        const label = document.createElement('span');
        label.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        label.textContent = item.text;

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:2px;flex-shrink:0;';

        const runBtn = document.createElement('button');
        runBtn.className = 'ghost-btn';
        runBtn.title = 'Send immediately';
        runBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';
        runBtn.onclick = () => {
          messageQueue.splice(idx, 1);
          renderQueue();
          vscode.postMessage({ type: 'stopGeneration' });
          sendNow(item);
        };

        const editBtn = document.createElement('button');
        editBtn.className = 'ghost-btn';
        editBtn.title = 'Edit queued message';
        editBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
        editBtn.onclick = () => {
          messageQueue.splice(idx, 1);
          renderQueue();
          promptInput.value = item.text;
          autoResize();
          promptInput.focus();
        };

        const delBtn = document.createElement('button');
        delBtn.className = 'ghost-btn';
        delBtn.title = 'Delete';
        delBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';
        delBtn.onclick = () => {
          messageQueue.splice(idx, 1);
          renderQueue();
        };

        actions.appendChild(runBtn);
        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        row.appendChild(label);
        row.appendChild(actions);
        queueList.appendChild(row);
      });
    }

    function dispatchOrQueue() {
      const text = promptInput.value.trim();
      if (!text && attachments.length === 0) return;

      const payload = { text, attachments: [...attachments] };
      promptInput.value = '';
      autoResize();
      attachments = [];
      renderAttachments();
      closePopovers();

      if (isBusy) {
        if (queuedMessagesMode === 'Send Immediately') {
          vscode.postMessage({ type: 'stopGeneration' });
          sendNow(payload);
          return;
        }
        messageQueue.push(payload);
        renderQueue();
        return;
      }
      sendNow(payload);
    }

    function setBusyState(busy) {
      isBusy = busy;
      btnSend.classList.toggle('busy', busy);
      const icon = document.getElementById('sendIcon');
      if (busy) {
        icon.innerHTML = '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>';
        btnSend.title = 'Stop generation';
      } else {
        icon.innerHTML = '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>';
        btnSend.title = 'Send (or Queue while busy)';
      }
    }

    function sendNow(payload) {
      setBusyState(true);
      addMessage('user', payload.text || '[Attachments]', payload.attachments);
      showThinking();
      vscode.postMessage({ type: 'sendMessage', text: payload.text, attachments: payload.attachments });
    }

    btnSend.onclick = () => {
      if (isBusy && !promptInput.value.trim() && attachments.length === 0) {
        vscode.postMessage({ type: 'stopGeneration' });
        return;
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      dispatchOrQueue();
    };

    document.getElementById('btnPlus').onclick = (e) => {
      e.stopPropagation();
      const wasOpen = contextPopover.classList.contains('visible');
      closePopovers();
      if (!wasOpen) contextPopover.classList.add('visible');
    };

    document.getElementById('btnModel').onclick = (e) => {
      e.stopPropagation();
      const wasOpen = modelPopover.classList.contains('visible');
      closePopovers();
      if (!wasOpen) {
        modelPopover.classList.add('visible');
        vscode.postMessage({ type: 'fetchModels' });
      }
    };

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.composer-wrap')) closePopovers();
    });

    contextPopover.querySelectorAll('.popover-item').forEach((item) => {
      item.onclick = () => {
        const ctx = item.dataset.ctx;
        closePopovers();
        if (ctx === 'files') vscode.postMessage({ type: 'pickFiles' });
        else if (ctx === 'folder') vscode.postMessage({ type: 'pickFolder' });
        else if (ctx === 'mentions') {
          promptInput.value += '@';
          promptInput.focus();
          vscode.postMessage({ type: 'getMentions', query: '' });
        } else if (ctx === 'actions') {
          promptInput.value = '/fix ' + promptInput.value;
          promptInput.focus();
        } else if (ctx === 'browser') {
          const url = prompt('Enter URL to open & attach:');
          if (url) {
            attachments.push({ type: 'url', label: url, pathOrUrl: url });
            renderAttachments();
            vscode.postMessage({ type: 'openBrowser', url });
          }
        }
      };
    });

    const GEMINI_SVG = '<img src="${geminiIconUri}" width="14" height="14" alt="Gemini" />';
    const modelListEl = document.getElementById('modelList');
    const thinkingPopover = document.getElementById('thinkingPopover');
    let availableModels = [];
    let unavailableReason = 'Set API Key in Settings';
    let effortByModel = {};
    let hoveredModelId = '';

    function getEffortFor(modelId) {
      return effortByModel[modelId] || 'Medium';
    }
    let turnStartTime = 0;
    let currentTurnSteps = [];
    let lastCommandText = '';
    let thinkingEl = null;
    let workTimer = null;
    let workStepsEl = null;
    let workLabelEl = null;
    let workChevEl = null;
    let workStatusText = 'Thinking...';
    let liveThoughtEl = null;
    let liveChecklistEl = null;
    let conversationStepsMode = 'Default';

    function renderChecklistCard(cardEl, steps) {
      if (!cardEl || !Array.isArray(steps) || steps.length === 0) return;
      cardEl.innerHTML = '';
      cardEl.style.display = 'flex';
      steps.forEach((st) => {
        const status = String((st && st.status) || 'pending');
        const row = document.createElement('div');
        row.className = 'task-plan-row ' + status;
        const icon = document.createElement('span');
        icon.className = 'task-plan-icon';
        if (status === 'done') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="opacity:0.75;"><circle cx="12" cy="12" r="9"/><polyline points="9 12 11.5 14.5 15.5 9.5"/></svg>';
        } else if (status === 'in_progress') {
          icon.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><rect x="3" y="3" width="3.5" height="3.5" rx="1"/><rect x="9.5" y="3" width="3.5" height="3.5" rx="1"/><rect x="3" y="9.5" width="3.5" height="3.5" rx="1"/><rect x="9.5" y="9.5" width="3.5" height="3.5" rx="1"/></svg>';
        } else if (status === 'failed') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
        } else if (status === 'skipped') {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="opacity:0.65;"><circle cx="12" cy="12" r="9"/><line x1="8" y1="12" x2="16" y2="12"/></svg>';
        } else {
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="opacity:0.55;"><circle cx="12" cy="12" r="9"/></svg>';
        }
        const lbl = document.createElement('span');
        lbl.textContent = String((st && st.title) || '');
        row.appendChild(icon);
        row.appendChild(lbl);
        cardEl.appendChild(row);
      });
    }

    function showThinking() {
      if (workTimer) { clearInterval(workTimer); workTimer = null; }
      turnStartTime = Date.now();
      currentTurnSteps = [];
      const planCard = document.createElement('div');
      planCard.className = 'task-plan-card';
      planCard.style.display = 'none';
      liveChecklistEl = planCard;
      const block = document.createElement('div');
      block.className = 'worked-block';
      const toggle = document.createElement('button');
      toggle.className = 'worked-toggle';
      workStatusText = 'Thinking...';
      liveThoughtEl = null;
      workLabelEl = document.createElement('span');
      workLabelEl.className = 'thinking-row';
      workLabelEl.style.padding = '0';
      workLabelEl.textContent = workStatusText + ' 0s';
      const chev = document.createElement('span');
      chev.style.cssText = 'display:none;align-items:center;justify-content:center;';
      const startOpen = conversationStepsMode === 'Verbose';
      chev.innerHTML = '<svg class="worked-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="transition:transform 0.15s;transform:rotate(' + (startOpen ? '90deg' : '0deg') + ');"><polyline points="9 18 15 12 9 6"/></svg>';
      workChevEl = chev;
      toggle.appendChild(workLabelEl);
      toggle.appendChild(chev);

      const stepsEl = document.createElement('div');
      stepsEl.className = startOpen ? 'worked-steps open' : 'worked-steps';
      workStepsEl = stepsEl;
      toggle.onclick = () => {
        if (stepsEl.children.length === 0) return;
        const isOpen = stepsEl.classList.toggle('open');
        const svg = toggle.querySelector('.worked-chev');
        if (svg) svg.style.transform = isOpen ? 'rotate(90deg)' : 'rotate(0deg)';
      };
      block.appendChild(toggle);
      block.appendChild(stepsEl);
      messagesEl.appendChild(planCard);
      messagesEl.appendChild(block);
      messagesEl.scrollTop = messagesEl.scrollHeight;
      thinkingEl = block;

      workTimer = setInterval(() => {
        if (!workLabelEl) return;
        const sec = Math.floor((Date.now() - turnStartTime) / 1000);
        workLabelEl.textContent = workStatusText + ' ' + sec + 's';
      }, 1000);
    }

    function makeExtBadge(fileName) {
      const ext = (String(fileName || '').split('.').pop() || '').toUpperCase().slice(0, 4);
      const span = document.createElement('span');
      span.className = 'step-ext';
      const colors = { TS: '#3178c6', TSX: '#3178c6', JS: '#facc15', JSX: '#facc15', JSON: '#eab308', MD: '#60a5fa', CSS: '#38bdf8', HTML: '#f97316', PY: '#4ade80', PDF: '#f87171' };
      span.style.color = colors[ext] || '#9ca3af';
      span.textContent = ext || 'FILE';
      return span;
    }

    function createStepElement(step) {
      const s = document.createElement('div');
      if (!step) return s;
      if (typeof step === 'string') {
        s.textContent = step;
      } else if (step.type === 'detail' && step.action === 'Analyzed' && step.filePath) {
        const fn = step.fileName || String(step.filePath).split(/[\\\\/]/).pop() || step.filePath;
        const rangeTag = step.startLine !== undefined
          ? ' #L' + step.startLine + (step.endLine && step.endLine !== step.startLine ? '-' + step.endLine : '')
          : '';
        const openTarget = step.filePath + (step.startLine !== undefined ? '#L' + step.startLine + (step.endLine && step.endLine !== step.startLine ? '-' + step.endLine : '') : '');
        const row = document.createElement('div');
        row.className = 'step-row';
        const verb = document.createElement('span');
        verb.style.color = 'var(--muted)';
        verb.textContent = 'Analyzed';
        const fileLink = document.createElement('span');
        fileLink.className = 'step-file-link';
        fileLink.textContent = fn + rangeTag;
        fileLink.title = 'Open ' + fn + rangeTag + ' in editor';
        fileLink.onclick = (e) => {
          e.stopPropagation();
          vscode.postMessage({ type: 'openFile', path: openTarget });
        };
        const chevBtn = document.createElement('span');
        chevBtn.style.cssText = 'cursor:pointer;display:inline-flex;align-items:center;opacity:0.55;';
        chevBtn.title = 'Toggle content preview';
        chevBtn.innerHTML = '<svg class="cmd-chev" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="transition:transform 0.15s;"><polyline points="9 18 15 12 9 6"/></svg>';
        const detPre = document.createElement('pre');
        detPre.style.cssText = 'display:none;background:#111;border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin:6px 0 2px;max-height:160px;overflow:auto;font-size:11px;line-height:1.45;white-space:pre-wrap;';
        detPre.textContent = step.detail || '';
        chevBtn.onclick = () => {
          const open = detPre.style.display === 'none';
          detPre.style.display = open ? 'block' : 'none';
          const c = chevBtn.querySelector('.cmd-chev');
          if (c) c.style.transform = open ? 'rotate(90deg)' : 'rotate(0deg)';
        };
        row.appendChild(verb);
        row.appendChild(makeExtBadge(fn));
        row.appendChild(fileLink);
        row.appendChild(chevBtn);
        s.appendChild(row);
        s.appendChild(detPre);
      } else if (step.type === 'detail') {
        const detToggle = document.createElement('div');
        detToggle.style.cssText = 'display:inline-flex;align-items:center;gap:6px;';
        const titleSpan = document.createElement('span');
        titleSpan.textContent = step.title;
        if (step.filePath) {
          titleSpan.style.cssText = 'cursor:pointer;text-decoration:underline;text-decoration-color:rgba(255,255,255,0.25);';
          titleSpan.title = 'Open file in editor';
          titleSpan.onclick = (e) => {
            e.stopPropagation();
            vscode.postMessage({ type: 'openFile', path: step.filePath });
          };
        }
        const chevBtn = document.createElement('span');
        chevBtn.style.cssText = 'cursor:pointer;display:inline-flex;align-items:center;';
        chevBtn.innerHTML = '<svg class="cmd-chev" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="transition:transform 0.15s;"><polyline points="9 18 15 12 9 6"/></svg>';
        detToggle.appendChild(titleSpan);
        detToggle.appendChild(chevBtn);
        const detPre = document.createElement('pre');
        detPre.style.cssText = 'display:none;background:#111;border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin:6px 0 2px;max-height:160px;overflow:auto;font-size:11px;line-height:1.45;white-space:pre-wrap;';
        detPre.textContent = step.detail || '';
        const toggleDet = () => {
          const open = detPre.style.display === 'none';
          detPre.style.display = open ? 'block' : 'none';
          const c = chevBtn.querySelector('.cmd-chev');
          if (c) c.style.transform = open ? 'rotate(90deg)' : 'rotate(0deg)';
        };
        chevBtn.onclick = toggleDet;
        if (!step.filePath) detToggle.onclick = toggleDet;
        s.appendChild(detToggle);
        s.appendChild(detPre);
      } else if (step.type === 'command') {
        const cmdToggle = document.createElement('div');
        cmdToggle.style.cssText = 'cursor:pointer;display:inline-flex;align-items:center;gap:4px;';
        cmdToggle.innerHTML = '<span>Ran ' + escapeHtml(step.command) + '</span><svg class="cmd-chev" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="transition:transform 0.15s;"><polyline points="9 18 15 12 9 6"/></svg>';
        const logPre = document.createElement('pre');
        logPre.style.cssText = 'display:none;background:#111;border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin:6px 0 2px;max-height:160px;overflow:auto;font-size:11px;line-height:1.45;white-space:pre-wrap;';
        logPre.textContent = '$ ' + step.command + '\\n' + (step.stdout || '') + (step.stderr ? '\\n' + step.stderr : '');
        cmdToggle.onclick = () => {
          const open = logPre.style.display === 'none';
          logPre.style.display = open ? 'block' : 'none';
          const c = cmdToggle.querySelector('.cmd-chev');
          if (c) c.style.transform = open ? 'rotate(90deg)' : 'rotate(0deg)';
        };
        s.appendChild(cmdToggle);
        s.appendChild(logPre);
      } else {
        const row = document.createElement('div');
        row.className = 'step-row';
        const verb = document.createElement('span');
        verb.style.color = 'var(--muted)';
        verb.textContent = 'Edited';
        const fileBtn = document.createElement('span');
        fileBtn.className = 'step-file-link';
        const stepFile = step.file || (step.path ? String(step.path).split(/[\\\\/]/).pop() : 'file');
        fileBtn.textContent = stepFile;
        fileBtn.title = 'Open file in editor';
        fileBtn.onclick = () => { if (step.path) vscode.postMessage({ type: 'openFile', path: step.path }); };
        const diffBtn = document.createElement('span');
        diffBtn.style.cssText = 'cursor:pointer;display:inline-flex;gap:5px;margin-left:2px;';
        diffBtn.title = 'Open diff';
        diffBtn.innerHTML = '<span style="color:#4ade80;">+' + (step.added ?? 0) + '</span><span style="color:#f87171;">-' + (step.removed ?? 0) + '</span>';
        diffBtn.onclick = () => {
          if (step.path) {
            vscode.postMessage({
              type: 'openDiff',
              path: step.path,
              beforeContent: step.beforeContent || '',
              afterContent: step.afterContent || ''
            });
          }
        };
        row.appendChild(verb);
        row.appendChild(makeExtBadge(stepFile));
        row.appendChild(fileBtn);
        row.appendChild(diffBtn);
        s.appendChild(row);
      }
      return s;
    }

    function appendLiveStep(step) {
      currentTurnSteps.push(step);
      if (workChevEl) workChevEl.style.display = 'inline-flex';
      if (!workStepsEl) return;
      workStepsEl.appendChild(createStepElement(step));
    }

    function formatAgo(ts) {
      const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
      if (diff < 60) return 'just now';
      if (diff < 3600) {
        const m = Math.floor(diff / 60);
        return m + (m === 1 ? ' minute ago' : ' minutes ago');
      }
      if (diff < 86400) {
        const h = Math.floor(diff / 3600);
        return h + (h === 1 ? ' hour ago' : ' hours ago');
      }
      const d = Math.floor(diff / 86400);
      return d + (d === 1 ? ' day ago' : ' days ago');
    }

    setInterval(() => {
      document.querySelectorAll('.msg-time-ago').forEach((el) => {
        const ts = Number(el.dataset.ts || 0);
        if (ts) el.textContent = formatAgo(ts);
      });
    }, 30000);

    function renderAssistantTurnFooter(steps, replyText, ts) {
      const fileEdits = (steps || []).filter((st) => st && typeof st === 'object' && st.path && st.file);
      if (fileEdits.length > 0) {
        const totalAdd = fileEdits.reduce((sum, f) => sum + (f.added || 0), 0);
        const totalRem = fileEdits.reduce((sum, f) => sum + (f.removed || 0), 0);
        const card = document.createElement('div');
        card.style.cssText = 'background:var(--card-bg);border:1px solid var(--border);border-radius:10px;padding:8px 10px;margin-top:6px;';
        const head = document.createElement('div');
        head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:12px;';
        const leftToggle = document.createElement('button');
        leftToggle.className = 'ghost-btn';
        leftToggle.style.cssText = 'padding:2px 4px;color:var(--fg);';
        leftToggle.innerHTML =
          '<span>' + fileEdits.length + (fileEdits.length === 1 ? ' file changed' : ' files changed') + '</span> ' +
          '<span style="color:#4ade80;">+' + totalAdd + '</span> ' +
          '<span style="color:#f87171;">-' + totalRem + '</span>';
        const reviewBtn = document.createElement('button');
        reviewBtn.className = 'ghost-btn';
        reviewBtn.style.cssText = 'border:1px solid var(--border);padding:3px 8px;color:var(--fg);font-size:11px;';
        reviewBtn.textContent = 'Review';
        const list = document.createElement('div');
        list.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-top:6px;padding-top:6px;border-top:1px solid var(--border);';
        fileEdits.forEach((f) => {
          const row = document.createElement('div');
          row.className = 'change-row';
          row.style.padding = '3px 4px';
          row.innerHTML =
            '<span style="font-weight:500;">' + escapeHtml(f.file) + '</span>' +
            '<span style="color:var(--muted);font-size:11px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + escapeHtml(f.path) + '</span>' +
            '<span style="color:#4ade80;">+' + f.added + '</span>' +
            '<span style="color:#f87171;">-' + f.removed + '</span>';
          row.onclick = () => vscode.postMessage({ type: 'openDiff', path: f.path, beforeContent: f.beforeContent, afterContent: f.afterContent });
          list.appendChild(row);
        });
        leftToggle.onclick = () => {
          list.style.display = list.style.display === 'none' ? 'flex' : 'none';
        };
        reviewBtn.onclick = () => {
          const first = fileEdits[0];
          vscode.postMessage({ type: 'openDiff', path: first.path, beforeContent: first.beforeContent, afterContent: first.afterContent });
        };
        head.appendChild(leftToggle);
        head.appendChild(reviewBtn);
        card.appendChild(head);
        card.appendChild(list);
        messagesEl.appendChild(card);
      }

      const artifacts = (steps || []).filter((st) => st && st.artifact && st.artifact.path).map((st) => st.artifact);
      artifacts.forEach((art) => {
        const aCard = document.createElement('div');
        aCard.className = 'artifact-card';
        const head = document.createElement('div');
        head.className = 'artifact-card-head';
        const fnLower = String(art.filename || '').toLowerCase();
        const isPdf = Boolean(art.isPdf || fnLower.endsWith('.pdf'));
        const officeExt = art.format ? String(art.format).toLowerCase() : (fnLower.endsWith('.docx') ? 'docx' : fnLower.endsWith('.xlsx') ? 'xlsx' : fnLower.endsWith('.pptx') ? 'pptx' : '');
        head.innerHTML =
          (isPdf
            ? '<span class="media-tag">PDF</span>'
            : officeExt
              ? '<span class="media-tag ' + officeExt + '">' + officeExt.toUpperCase() + '</span>'
              : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;opacity:0.85;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>') +
          '<span>' + escapeHtml(art.title || art.filename || 'Artifact') + '</span>';
        aCard.appendChild(head);
        if (art.summary) {
          const sum = document.createElement('div');
          sum.className = 'artifact-card-summary';
          sum.textContent = art.summary;
          aCard.appendChild(sum);
        }
        aCard.onclick = () => vscode.postMessage({ type: 'openFile', path: art.path });
        messagesEl.appendChild(aCard);
      });

      const foot = document.createElement('div');
      foot.style.cssText = 'display:flex;align-items:center;gap:8px;margin:4px 0 8px;color:var(--muted);font-size:11px;';
      const copyBtn = document.createElement('button');
      copyBtn.className = 'ghost-btn';
      copyBtn.title = 'Copy response';
      copyBtn.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
      copyBtn.onclick = () => navigator.clipboard?.writeText(replyText || '');
      const timeSpan = document.createElement('span');
      const msgTs = ts || Date.now();
      timeSpan.className = 'msg-time-ago';
      timeSpan.dataset.ts = String(msgTs);
      timeSpan.textContent = formatAgo(msgTs);
      foot.appendChild(copyBtn);
      foot.appendChild(timeSpan);
      messagesEl.appendChild(foot);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function renderSavedWorkMeta(workMeta) {
      if (!workMeta || !workMeta.label) return;
      if (Array.isArray(workMeta.checklist) && workMeta.checklist.length > 0) {
        const cCard = document.createElement('div');
        cCard.className = 'task-plan-card';
        renderChecklistCard(cCard, workMeta.checklist);
        messagesEl.appendChild(cCard);
      }
      const block = document.createElement('div');
      block.className = 'worked-block';
      const toggle = document.createElement('button');
      toggle.className = 'worked-toggle';
      const lbl = document.createElement('span');
      lbl.textContent = workMeta.label;
      const hasSteps = Array.isArray(workMeta.steps) && workMeta.steps.length > 0;
      const startOpen = hasSteps && conversationStepsMode === 'Verbose';
      const chev = document.createElement('span');
      chev.style.cssText = 'display:' + (hasSteps ? 'inline-flex' : 'none') + ';align-items:center;justify-content:center;';
      chev.innerHTML = '<svg class="worked-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="transition:transform 0.15s;transform:rotate(' + (startOpen ? '90deg' : '0deg') + ');"><polyline points="9 18 15 12 9 6"/></svg>';
      toggle.appendChild(lbl);
      toggle.appendChild(chev);
      const stepsEl = document.createElement('div');
      stepsEl.className = startOpen ? 'worked-steps open' : 'worked-steps';
      if (hasSteps) {
        workMeta.steps.forEach((st) => {
          try {
            stepsEl.appendChild(createStepElement(st));
          } catch {
            // Skip malformed historical step
          }
        });
      }
      toggle.onclick = () => {
        if (!hasSteps) return;
        const isOpen = stepsEl.classList.toggle('open');
        const svg = toggle.querySelector('.worked-chev');
        if (svg) svg.style.transform = isOpen ? 'rotate(90deg)' : 'rotate(0deg)';
      };
      block.appendChild(toggle);
      block.appendChild(stepsEl);
      messagesEl.appendChild(block);
      if (hasSteps) {
        workMeta.steps.forEach((st) => {
          if (st && st.imageUri) {
            const img = document.createElement('img');
            img.className = 'gen-img';
            img.src = st.imageUri;
            img.onclick = () => openMediaLightbox({ label: st.title || 'Generated Image', pathOrUrl: st.filePath || '', mimeType: 'image/png', previewUri: st.imageUri });
            messagesEl.appendChild(img);
          }
        });
      }
    }

    function renderConversationMessages(msgs) {
      (msgs || []).forEach((m) => {
        if (!m || !m.role) return;
        try {
          if (m.role === 'assistant' && m.workMeta) {
            renderSavedWorkMeta(m.workMeta);
          }
        } catch {
          // Continue rendering message text even if saved workMeta fails
        }
        try {
          addMessage(m.role, m.text, m.attachments);
        } catch {
          const fallback = document.createElement('div');
          fallback.className = 'msg ' + m.role;
          fallback.textContent = String(m.text || '');
          messagesEl.appendChild(fallback);
        }
        try {
          if (m.role === 'assistant') {
            renderAssistantTurnFooter((m.workMeta && m.workMeta.steps) || [], m.text, m.timestamp);
          }
        } catch {
          // Ignore malformed footer metadata
        }
      });
    }

    function removeThinking() {
      if (workTimer) { clearInterval(workTimer); workTimer = null; }
      if (workLabelEl) {
        const elapsed = Math.max(1, Math.round((Date.now() - turnStartTime) / 1000));
        workLabelEl.classList.remove('thinking-row');
        workLabelEl.textContent = (currentTurnSteps.length > 0 ? 'Worked for ' : 'Thought for ') + elapsed + 's';
      }
      thinkingEl = null;
      workLabelEl = null;
      workStepsEl = null;
      workChevEl = null;
    }

    function renderWorkedBlock() {
      // Handled live by showThinking() + removeThinking()
    }

    function supportsThinking(modelId, label) {
      const src = String(label || modelId || '');
      const m = src.match(/([0-9]+(\\.[0-9]+)?)/);
      return m ? parseFloat(m[1]) >= 3.5 : false;
    }

    function updateModelPillLabel(label) {
      activeModelLabel.textContent = supportsThinking(currentModel, label)
        ? label + ' ' + getEffortFor(currentModel)
        : label;
    }

    thinkingPopover.querySelectorAll('.popover-item').forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        const targetId = hoveredModelId || currentModel;
        const effort = el.dataset.effort;
        effortByModel[targetId] = effort;
        currentModel = targetId;
        thinkingPopover.querySelectorAll('.effort-check').forEach((c) => (c.textContent = ''));
        el.querySelector('.effort-check').textContent = '✓';
        vscode.postMessage({ type: 'setModel', model: currentModel });
        vscode.postMessage({ type: 'setThinkingEffort', effort });
        const found = availableModels.find((m) => m.id === currentModel);
        if (found) updateModelPillLabel(found.label);
        renderModels();
        closePopovers();
      };
    });

    function renderModels() {
      modelListEl.innerHTML = '';
      if (availableModels.length === 0) {
        activeModelLabel.textContent = 'Model unavailable';
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:6px 8px;font-size:11px;color:var(--muted);';
        empty.textContent = 'Model unavailable (' + unavailableReason + ')';
        modelListEl.appendChild(empty);
        return;
      }
      availableModels.forEach((m) => {
        const hasThink = supportsThinking(m.id, m.label);
        const item = document.createElement('div');
        item.className = 'popover-item';
        const desc = String(m.description || '').trim();
        const infoHtml = desc && desc.toLowerCase() !== String(m.label || '').toLowerCase()
          ? ' <span class="info-icon" title="' + desc.replace(/"/g, '&quot;') + '">i</span>'
          : '';
        const modelEffort = getEffortFor(m.id);
        item.innerHTML =
          '<span class="popover-item-left">' + GEMINI_SVG + ' ' + m.label + (hasThink ? ' <span style="opacity:0.6;font-size:11px;">' + modelEffort + '</span>' : '') + infoHtml + '</span>' +
          '<span class="model-check">' + (m.id === currentModel ? '✓' : (hasThink ? '›' : '')) + '</span>';
        item.onmouseenter = () => {
          if (hasThink) {
            hoveredModelId = m.id;
            const eff = getEffortFor(m.id);
            thinkingPopover.querySelectorAll('.popover-item').forEach((el) => {
              el.querySelector('.effort-check').textContent = el.dataset.effort === eff ? '✓' : '';
            });
            const rect = item.getBoundingClientRect();
            thinkingPopover.style.top = Math.min(rect.top, window.innerHeight - 170) + 'px';
            thinkingPopover.style.left = Math.min(rect.right + 6, window.innerWidth - 165) + 'px';
            thinkingPopover.classList.add('visible');
          } else {
            thinkingPopover.classList.remove('visible');
          }
        };
        item.onclick = () => {
          currentModel = m.id;
          updateModelPillLabel(m.label);
          renderModels();
          vscode.postMessage({ type: 'setModel', model: currentModel });
          vscode.postMessage({ type: 'setThinkingEffort', effort: getEffortFor(currentModel) });
          closePopovers();
        };
        modelListEl.appendChild(item);
      });
    }
    renderModels();

    const BINARY_EXT_MIME = {
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml',
      pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
      mp3: 'audio/mp3', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4'
    };

    const MAX_FILE_BYTES = 25 * 1024 * 1024;

    function ingestWebFiles(fileList) {
      Array.from(fileList || []).slice(0, 10).forEach((file) => {
        let name = file.name || ('pasted_' + Date.now());
        if (file.size > MAX_FILE_BYTES) {
          addMessage('error', name + ' melebihi batas maksimal 25 MB (' + (file.size / (1024 * 1024)).toFixed(1) + ' MB).');
          return;
        }
        if (name === 'image.png' && file.type && file.type.startsWith('image/')) {
          name = 'screenshot_' + Date.now() + '.png';
        }
        const ext = (name.split('.').pop() || '').toLowerCase();
        const mime = BINARY_EXT_MIME[ext] || (file.type && /^(image|video|audio)\\/|application\\/pdf/.test(file.type) ? file.type : '');
        const reader = new FileReader();
        if (mime) {
          reader.onload = () => {
            const b64 = String(reader.result || '').split(',')[1] || '';
            if (b64) {
              attachments.push({ type: 'file', label: name, pathOrUrl: file.path || name, mimeType: mime, base64Data: b64 });
              renderAttachments();
            }
          };
          reader.readAsDataURL(file);
        } else {
          reader.onload = () => {
            const textContent = String(reader.result || '');
            attachments.push({ type: 'file', label: name, pathOrUrl: file.path || name, content: textContent.slice(0, 20000) });
            renderAttachments();
          };
          reader.readAsText(file);
        }
      });
    }

    promptInput.addEventListener('paste', (e) => {
      const cd = e.clipboardData;
      if (!cd) return;
      const dtFiles = [];
      if (cd.files && cd.files.length > 0) {
        dtFiles.push(...cd.files);
      } else if (cd.items) {
        for (const it of cd.items) {
          if (it.kind === 'file') {
            const f = it.getAsFile();
            if (f) dtFiles.push(f);
          }
        }
      }
      if (dtFiles.length > 0) {
        e.preventDefault();
        ingestWebFiles(dtFiles);
        return;
      }
      if (!cd.getData('text/plain')) {
        vscode.postMessage({ type: 'pasteClipboardFiles' });
      }
    });

    const composerBoxEl = document.querySelector('.composer-box');
    document.body.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (composerBoxEl) composerBoxEl.classList.add('drag-over');
    });
    document.body.addEventListener('dragleave', (e) => {
      if (!e.relatedTarget && composerBoxEl) composerBoxEl.classList.remove('drag-over');
    });
    document.body.addEventListener('drop', (e) => {
      e.preventDefault();
      if (composerBoxEl) composerBoxEl.classList.remove('drag-over');
      const dt = e.dataTransfer;
      if (!dt) return;
      if (dt.files && dt.files.length > 0) {
        ingestWebFiles(dt.files);
        return;
      }
      const rawUriList = dt.getData('text/uri-list') || dt.getData('text/plain') || '';
      const paths = rawUriList
        .split(/\\r?\\n/)
        .map((s) => s.trim())
        .filter((s) => s && !s.startsWith('#') && (/^file:\\/\\//i.test(s) || /^[A-Za-z]:[\\\\/]/.test(s) || s.startsWith('/')));
      if (paths.length > 0) {
        vscode.postMessage({ type: 'attachPaths', paths });
      }
    });

    promptInput.addEventListener('keydown', (e) => {
      const shouldSend =
        sendMessageKey === 'Ctrl+Enter'
          ? e.ctrlKey && e.key === 'Enter'
          : e.key === 'Enter' && !e.shiftKey;
      if (shouldSend) {
        e.preventDefault();
        dispatchOrQueue();
      }
    });

    const SLASH_ACTIONS = [
      { cmd: '/fix', desc: 'Find and fix bugs minimally' },
      { cmd: '/explain', desc: 'Explain selected code or file' },
      { cmd: '/test', desc: 'Write or run unit tests' },
      { cmd: '/review', desc: 'Review code for bugs and style' },
      { cmd: '/clear', desc: 'Start a new conversation' }
    ];

    promptInput.addEventListener('input', () => {
      autoResize();
      const val = promptInput.value;
      const slashMatch = val.match(/^\\/([a-z]*)$/i);
      if (slashMatch) {
        const q = slashMatch[1].toLowerCase();
        const items = SLASH_ACTIONS.filter((a) => a.cmd.slice(1).includes(q));
        mentionsPopup.innerHTML = '';
        if (!items.length) {
          mentionsPopup.classList.remove('visible');
          return;
        }
        items.forEach((a) => {
          const div = document.createElement('div');
          div.className = 'popover-item';
          div.innerHTML = '<span>' + a.cmd + '</span><span style="opacity:0.6;font-size:11px;">' + a.desc + '</span>';
          div.onclick = () => {
            mentionsPopup.classList.remove('visible');
            if (a.cmd === '/clear') {
              promptInput.value = '';
              vscode.postMessage({ type: 'clearChat' });
            } else {
              promptInput.value = a.cmd + ' ';
              promptInput.focus();
            }
          };
          mentionsPopup.appendChild(div);
        });
        mentionsPopup.classList.add('visible');
        return;
      }
      const match = val.match(/@([\\w./-]*)$/);
      if (match) {
        vscode.postMessage({ type: 'getMentions', query: match[1] });
      } else {
        mentionsPopup.classList.remove('visible');
      }
    });

    const rightSidePanel = document.getElementById('rightSidePanel');
    const spOverview = document.getElementById('spOverview');
    const spDetail = document.getElementById('spDetail');
    const spDetailMessages = document.getElementById('spDetailMessages');
    const spTitle = document.getElementById('spTitle');
    const btnSpOverview = document.getElementById('btnSpOverview');
    const spSearchInput = document.getElementById('spSearchInput');
    const tasksBar = document.getElementById('tasksBar');
    const bgTasksPopover = document.getElementById('bgTasksPopover');
    const bgTasksList = document.getElementById('bgTasksList');
    const bgTasksSub = document.getElementById('bgTasksSub');
    const btnTasksToggle = document.getElementById('btnTasksToggle');
    let spSubagents = [];
    let spTasks = [];
    let spArtifacts = [];
    let activeSubagentId = '';
    let activeTaskDetailId = '';
    let taskTickTimer = null;

    function formatTaskElapsed(t) {
      const end = t.status === 'running' ? Date.now() : (t.finishedAt || Date.now());
      const sec = Math.max(0, Math.floor((end - (t.startedAt || end)) / 1000));
      if (sec < 60) return sec + 's';
      const min = Math.floor(sec / 60);
      return min + 'm ' + (sec % 60) + 's';
    }

    function stopTaskTickerIfIdle() {
      const hasRunning = spTasks.some((t) => t.status === 'running');
      if (!hasRunning && taskTickTimer) {
        clearInterval(taskTickTimer);
        taskTickTimer = null;
      } else if (hasRunning && !taskTickTimer) {
        taskTickTimer = setInterval(() => {
          if (bgTasksPopover.classList.contains('visible')) renderTasksBar();
          if (activeTaskDetailId && spDetail.style.display === 'flex') openTaskDetail(activeTaskDetailId);
        }, 1000);
      }
    }

    function renderTasksBar() {
      const running = spTasks.filter((t) => t.status === 'running');
      stopTaskTickerIfIdle();
      if (running.length === 0) {
        tasksBar.classList.remove('visible');
        bgTasksPopover.classList.remove('visible');
        bgTasksList.innerHTML = '';
        return;
      }
      tasksBar.classList.add('visible');
      btnTasksToggle.innerHTML =
        '<span class="task-dot"></span><span>' + running.length + (running.length === 1 ? ' task running' : ' tasks running') + '</span>';
      bgTasksSub.textContent = running.length + ' running';
      bgTasksList.innerHTML = '';
      running.forEach((t) => {
        const row = document.createElement('div');
        row.className = 'bg-task-row';
        row.title = (t.label || '') + (t.command ? '\\n$ ' + t.command : '');
        const main = document.createElement('div');
        main.className = 'bg-task-main';
        const icon = document.createElement('span');
        icon.className = 'bg-task-icon';
        icon.textContent = t.kind === 'subagent' ? '✦' : '>_';
        const textWrap = document.createElement('div');
        textWrap.className = 'bg-task-text';
        const lbl = document.createElement('div');
        lbl.className = 'bg-task-label';
        lbl.textContent = t.label || t.command || 'Running task';
        const meta = document.createElement('div');
        meta.className = 'bg-task-meta';
        meta.textContent = (t.command && t.label !== t.command ? t.command + ' · ' : '') + formatTaskElapsed(t);
        textWrap.appendChild(lbl);
        textWrap.appendChild(meta);
        main.appendChild(icon);
        main.appendChild(textWrap);
        const stopBtn = document.createElement('button');
        stopBtn.className = 'bg-task-stop';
        stopBtn.textContent = 'Stop';
        stopBtn.onclick = (e) => {
          e.stopPropagation();
          vscode.postMessage({ type: 'stopTask', taskId: t.id });
        };
        row.appendChild(main);
        row.appendChild(stopBtn);
        row.onclick = () => {
          bgTasksPopover.classList.remove('visible');
          rightSidePanel.classList.add('visible');
          renderRightPanel();
          openTaskDetail(t.id);
        };
        bgTasksList.appendChild(row);
      });
    }

    btnTasksToggle.onclick = (e) => {
      e.stopPropagation();
      const willOpen = !bgTasksPopover.classList.contains('visible');
      closePopovers();
      if (willOpen) {
        bgTasksPopover.classList.add('visible');
        renderTasksBar();
      }
    };

    function openTaskDetail(id) {
      const t = spTasks.find((x) => x.id === id);
      if (!t) return;
      activeSubagentId = '';
      activeTaskDetailId = id;
      spTitle.textContent = t.label || t.command || 'Background Task';
      btnSpOverview.style.display = 'inline-block';
      spOverview.style.display = 'none';
      spDetail.style.display = 'flex';
      spDetailMessages.innerHTML = '';

      const statusRow = document.createElement('div');
      statusRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:var(--muted);padding-bottom:4px;';
      const badgeText = (t.status === 'running' ? '● Running' : t.status === 'completed' ? '✓ Completed' : t.status === 'stopped' ? '✕ Stopped' : '✕ Failed') + ' · ' + formatTaskElapsed(t);
      const stSpan = document.createElement('span');
      stSpan.textContent = badgeText;
      statusRow.appendChild(stSpan);
      if (t.status === 'running') {
        const sBtn = document.createElement('button');
        sBtn.className = 'bg-task-stop';
        sBtn.textContent = 'Stop';
        sBtn.onclick = () => vscode.postMessage({ type: 'stopTask', taskId: t.id });
        statusRow.appendChild(sBtn);
      }
      spDetailMessages.appendChild(statusRow);

      const pre = document.createElement('pre');
      pre.style.cssText = 'background:#111;border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:11px;white-space:pre-wrap;word-break:break-word;margin:0;';
      const cmdLine = t.command ? (t.kind === 'subagent' ? 'Prompt: ' + t.command : '$ ' + t.command) : '';
      const outPart = [cmdLine, t.stdout || '', t.stderr || ''].filter(Boolean).join('\\n\\n');
      pre.textContent = outPart || '(waiting for output...)';
      spDetailMessages.appendChild(pre);
    }

    function upsertBackgroundTask(task) {
      if (!task || !task.id) return;
      const idx = spTasks.findIndex((t) => t.id === task.id);
      if (idx >= 0) {
        spTasks[idx] = { ...spTasks[idx], ...task };
      } else {
        spTasks.unshift(task);
      }
      renderTasksBar();
      if (rightSidePanel.classList.contains('visible')) renderRightPanel();
      if (activeTaskDetailId === task.id && spDetail.style.display === 'flex') {
        openTaskDetail(task.id);
      }
    }

    function renderRightPanel() {
      const q = (spSearchInput.value || '').toLowerCase();
      const subF = spSubagents.filter((s) => !q || s.role.toLowerCase().includes(q));
      const taskF = spTasks.filter((t) => !q || (t.label || '').toLowerCase().includes(q) || (t.command || '').toLowerCase().includes(q));
      const artF = spArtifacts.filter((a) => !q || a.filename.toLowerCase().includes(q));
      document.getElementById('spSubCount').textContent = String(subF.length);
      document.getElementById('spTaskCount').textContent = String(taskF.length);
      document.getElementById('spArtCount').textContent = String(artF.length);

      const subList = document.getElementById('spSubList');
      subList.innerHTML = '';
      subF.forEach((s) => {
        const row = document.createElement('div');
        row.className = 'sp-row';
        row.textContent = '✓ ' + s.role;
        row.onclick = () => openSubagentDetail(s.id);
        subList.appendChild(row);
      });

      const taskList = document.getElementById('spTaskList');
      taskList.innerHTML = '';
      taskF.forEach((t) => {
        const row = document.createElement('div');
        row.className = 'sp-row';
        row.style.justifyContent = 'space-between';
        const left = document.createElement('span');
        left.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        const prefix = t.status === 'running' ? '● ' : t.status === 'completed' ? '✓ ' : '✕ ';
        left.textContent = prefix + (t.kind === 'subagent' ? '✦ ' : '>_ ') + (t.label || t.command || 'Task');
        row.appendChild(left);
        if (t.status === 'running') {
          const stopBtn = document.createElement('button');
          stopBtn.className = 'bg-task-stop';
          stopBtn.textContent = 'Stop';
          stopBtn.onclick = (e) => {
            e.stopPropagation();
            vscode.postMessage({ type: 'stopTask', taskId: t.id });
          };
          row.appendChild(stopBtn);
        }
        row.onclick = () => openTaskDetail(t.id);
        taskList.appendChild(row);
      });

      const artList = document.getElementById('spArtList');
      artList.innerHTML = '';
      artF.forEach((a) => {
        const row = document.createElement('div');
        row.className = 'sp-row';
        const isImg = /\\.(png|jpe?g|webp|gif|svg)$/i.test(a.filename || '');
        row.textContent = (isImg ? '🖼 ' : '📄 ') + a.filename;
        row.onclick = () => vscode.postMessage({ type: 'openFile', path: a.path });
        artList.appendChild(row);
      });
    }

    function openSubagentDetail(id) {
      const sub = spSubagents.find((s) => s.id === id);
      if (!sub) return;
      activeTaskDetailId = '';
      activeSubagentId = id;
      spTitle.textContent = sub.role;
      btnSpOverview.style.display = 'inline-block';
      spOverview.style.display = 'none';
      spDetail.style.display = 'flex';
      spDetailMessages.innerHTML = '';
      sub.messages.forEach((m) => {
        const d = document.createElement('div');
        d.className = 'msg ' + m.role;
        if (m.role === 'assistant') d.innerHTML = renderMarkdown(m.text);
        else d.textContent = m.text;
        spDetailMessages.appendChild(d);
      });
    }

    document.getElementById('btnRightPanel').onclick = () => {
      renderRightPanel();
      rightSidePanel.classList.add('visible');
    };
    document.getElementById('btnCloseRightPanel').onclick = () => rightSidePanel.classList.remove('visible');
    btnSpOverview.onclick = () => {
      activeTaskDetailId = '';
      activeSubagentId = '';
      spTitle.textContent = 'Side Panel';
      btnSpOverview.style.display = 'none';
      spDetail.style.display = 'none';
      spOverview.style.display = 'block';
    };
    spSearchInput.oninput = renderRightPanel;
    document.getElementById('btnSideQuestion').onclick = () => {
      const id = 'sub-' + Date.now();
      spSubagents.unshift({ id, role: 'Side Question', messages: [] });
      renderRightPanel();
      openSubagentDetail(id);
      document.getElementById('spSubInput').focus();
    };
    document.getElementById('spSubInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        document.getElementById('btnSpSend').click();
      }
    });
    document.getElementById('btnSpSend').onclick = () => {
      const inp = document.getElementById('spSubInput');
      const txt = inp.value.trim();
      if (!txt || !activeSubagentId) return;
      const sub = spSubagents.find((s) => s.id === activeSubagentId);
      if (!sub) return;
      inp.value = '';
      sub.messages.push({ role: 'user', text: txt });
      openSubagentDetail(activeSubagentId);
      vscode.postMessage({ type: 'messageSubagent', id: activeSubagentId, role: sub.role, text: txt, history: sub.messages });
    };

    const moreMenu = document.getElementById('moreMenu');
    document.getElementById('btnSettings').onclick = (e) => {
      e.stopPropagation();
      moreMenu.classList.toggle('visible');
    };
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#moreMenu') && !e.target.closest('#btnSettings')) {
        moreMenu.classList.remove('visible');
      }
      if (!e.target.closest('#tasksBar')) {
        bgTasksPopover.classList.remove('visible');
      }
    });
    moreMenu.querySelectorAll('.popover-item').forEach((item) => {
      item.onclick = () => {
        const act = item.dataset.more;
        moreMenu.classList.remove('visible');
        if (act === 'rename') vscode.postMessage({ type: 'renameConversation' });
        else if (act === 'pin') vscode.postMessage({ type: 'pinConversation' });
        else if (act === 'archive') vscode.postMessage({ type: 'archiveConversation' });
        else if (act === 'fork') vscode.postMessage({ type: 'forkConversation' });
        else if (act === 'settings') vscode.postMessage({ type: 'openSettings' });
        else if (act === 'copy') {
          const text = Array.from(messagesEl.querySelectorAll('.msg')).map((m) => m.textContent).join('\\n\\n');
          navigator.clipboard?.writeText(text);
        }
      };
    });
    btnWelcomeSettings.onclick = () => vscode.postMessage({ type: 'openSettings' });
    document.getElementById('btnClear').onclick = () => vscode.postMessage({ type: 'clearChat' });

    btnMic.title = 'Voice input (system microphone)';
    btnMic.onclick = () => {
      if (isRecording) {
        vscode.postMessage({ type: 'stopSystemRecord' });
      } else {
        vscode.postMessage({ type: 'startSystemRecord' });
      }
    };

    window.addEventListener('message', (event) => {
      const msg = event.data;
      switch (msg.type) {
        case 'recordState':
          isRecording = Boolean(msg.recording);
          btnMic.classList.toggle('recording', isRecording);
          btnMic.title = isRecording ? 'Recording system audio... Click to stop' : 'Voice input (system microphone)';
          break;
        case 'audioTranscribed':
          if (msg.text) {
            promptInput.value += (promptInput.value ? ' ' : '') + msg.text;
            autoResize();
            promptInput.focus();
          }
          break;
        case 'subagentReply': {
          const sub = spSubagents.find((s) => s.id === msg.id);
          if (sub) {
            sub.messages.push({ role: 'assistant', text: msg.reply });
            if (activeSubagentId === msg.id && spDetail.style.display === 'flex') {
              openSubagentDetail(msg.id);
            }
          }
          break;
        }
        case 'init':
          if (msg.pcName) pcName = msg.pcName;
          if (msg.general) {
            sendMessageKey = msg.general.sendMessageKey || 'Enter';
            queuedMessagesMode = msg.general.queuedMessages || 'Queue';
          }
          if (msg.appearance) {
            conversationStepsMode = msg.appearance.conversationSteps || 'Default';
          }
          updateWelcome(Boolean(msg.hasKey));
          if (msg.currentConvId) currentConvId = msg.currentConvId;
          if (Array.isArray(msg.artifacts)) {
            spArtifacts = msg.artifacts;
            renderRightPanel();
          }
          if (Array.isArray(msg.messages) && msg.messages.length > 0) {
            if (msg.title) headerTitle.textContent = msg.title;
            messagesEl.innerHTML = '';
            userMsgCounter = 0;
            renderConversationMessages(msg.messages);
          }
          if (msg.conversations) renderConversations(msg.conversations);
          if (msg.model) {
            currentModel = msg.model;
            const matchItem = modelPopover.querySelector('[data-model="' + msg.model + '"]');
            if (matchItem) {
              activeModelLabel.textContent = matchItem.dataset.label;
              modelPopover.querySelectorAll('.model-check').forEach((c) => (c.textContent = ''));
              matchItem.querySelector('.model-check').textContent = '✓';
            }
          }
          break;
        case 'modelsList':
          if (msg.models && msg.models.length) {
            availableModels = msg.models;
            const found = availableModels.find((m) => m.id === currentModel) || availableModels[0];
            if (found) {
              currentModel = found.id;
              updateModelPillLabel(found.label);
            }
            renderModels();
          }
          break;
        case 'modelsUnavailable':
          availableModels = [];
          unavailableReason = msg.reason || 'Set API Key in Settings';
          renderModels();
          break;
        case 'generalSettings':
          if (msg.general) {
            sendMessageKey = msg.general.sendMessageKey || 'Enter';
            queuedMessagesMode = msg.general.queuedMessages || 'Queue';
          }
          break;
        case 'appearanceSettings':
          if (msg.appearance) {
            conversationStepsMode = msg.appearance.conversationSteps || 'Default';
          }
          break;
        case 'systemNotify': {
          const notifyBody = cleanErrorForDisplay(msg.body || '').slice(0, 180);
          if (typeof Notification !== 'undefined') {
            if (Notification.permission === 'granted') {
              new Notification(msg.title || 'RiDa Code', { body: notifyBody });
            } else if (Notification.permission === 'default') {
              Notification.requestPermission().then((perm) => {
                if (perm === 'granted') {
                  new Notification(msg.title || 'RiDa Code', { body: notifyBody });
                }
              }).catch(() => {});
            }
          }
          break;
        }
        case 'apiKeyStatus':
          if (msg.pcName) pcName = msg.pcName;
          updateWelcome(Boolean(msg.hasKey));
          break;
        case 'attachmentsAdded':
          attachments.push(...msg.items);
          renderAttachments();
          break;
        case 'mentionsList':
          mentionsPopup.innerHTML = '';
          if (!msg.items.length) {
            mentionsPopup.classList.remove('visible');
            return;
          }
          msg.items.forEach((item) => {
            const div = document.createElement('div');
            div.className = 'popover-item';
            div.innerHTML = '<span>@' + item.label + '</span><span style="opacity:0.6">' + item.kind + '</span>';
            div.onclick = () => {
              promptInput.value = promptInput.value.replace(/@([\\w./-]*)$/, '@' + item.value + ' ');
              mentionsPopup.classList.remove('visible');
              promptInput.focus();
            };
            mentionsPopup.appendChild(div);
          });
          mentionsPopup.classList.add('visible');
          break;
        case 'toolCall': {
          const args = msg.args || {};
          const shortPath = (p) => String(p || '').split(/[\\\\/]/).pop() || String(p || '');
          if (msg.name === 'read_file') workStatusText = 'Reading ' + shortPath(args.path) + '...';
          else if (msg.name === 'write_file') workStatusText = 'Writing ' + shortPath(args.path) + '...';
          else if (msg.name === 'edit_file') workStatusText = 'Editing ' + shortPath(args.path) + '...';
          else if (msg.name === 'list_dir') workStatusText = 'Listing ' + (args.path || '.') + '...';
          else if (msg.name === 'grep_search') workStatusText = 'Searching ' + String(args.pattern || '').slice(0, 24) + '...';
          else if (msg.name === 'run_command') workStatusText = 'Running ' + String(args.command || '').slice(0, 28) + '...';
          else if (msg.name === 'browser_fetch') workStatusText = 'Fetching URL...';
          else if (msg.name === 'generate_image') workStatusText = 'Generating image...';
          else if (msg.name === 'generate_pdf') workStatusText = 'Generating PDF...';
          else if (msg.name === 'generate_office') workStatusText = 'Generating ' + String(args.format || 'office').toUpperCase() + '...';
          else if (msg.name === 'write_artifact') workStatusText = 'Writing ' + shortPath(args.filename || 'artifact') + '...';
          else if (msg.name === 'list_artifacts') workStatusText = 'Listing artifacts...';
          else if (msg.name === 'update_steps') {
            const active = Array.isArray(args.steps) ? args.steps.find((s) => s && s.status === 'in_progress') : null;
            workStatusText = active && active.title ? String(active.title) + '...' : 'Updating steps...';
          }
          else if (msg.name === 'invoke_subagent') workStatusText = 'Running subagent (' + (args.role || 'helper') + ')...';
          else if (msg.name === 'call_mcp_tool') workStatusText = 'Calling MCP (' + (args.toolName || '') + ')...';
          else workStatusText = 'Running ' + msg.name + '...';
          if (workLabelEl) {
            const sec = Math.floor((Date.now() - turnStartTime) / 1000);
            workLabelEl.textContent = workStatusText + ' ' + sec + 's';
          }
          if (msg.name === 'generate_image') {
            const badge = document.createElement('div');
            badge.className = 'nano-badge';
            badge.innerHTML = 'Started 🍌 Image Generator <span class="nano-pill">Nano Banana</span>';
            messagesEl.appendChild(badge);
            messagesEl.scrollTop = messagesEl.scrollHeight;
          } else if (msg.name === 'run_command') {
            lastCommandText = String((msg.args && msg.args.command) || '');
          }
          break;
        }
        case 'taskUpdate':
          upsertBackgroundTask(msg.task);
          break;
        case 'toolResult':
          if (msg.name === 'run_command' && msg.result) {
            if (!msg.result.taskId) {
              spTasks.unshift({ id: 'task-' + Date.now(), kind: 'command', label: lastCommandText, command: lastCommandText, status: 'completed', stdout: msg.result.stdout || '', stderr: msg.result.stderr || '', startedAt: Date.now(), finishedAt: Date.now() });
              renderTasksBar();
            }
            appendLiveStep({
              type: 'command',
              command: lastCommandText,
              stdout: msg.result.stdout || (msg.result.isBackground ? String(msg.result.message || 'Running in background...') : ''),
              stderr: msg.result.stderr || ''
            });
          } else if (msg.name === 'list_dir' && msg.result) {
            const items = msg.result.items || [];
            const dirName = String(msg.result.path || '.').split(/[\\\\/]/).pop() || '.';
            appendLiveStep({
              type: 'detail',
              title: 'Listed ' + dirName + ' (' + items.length + ' items)',
              detail: items.map((i) => (i.type === 'dir' ? i.name + '/' : i.name)).join('\\n') || '(empty)'
            });
          } else if (msg.name === 'grep_search' && msg.result) {
            const ms = msg.result.matches || [];
            appendLiveStep({
              type: 'detail',
              title: 'Searched "' + String(msg.result.pattern || '') + '" (' + ms.length + ' matches)',
              detail: ms.map((m) => m.file + ':' + m.line + ': ' + m.text).join('\\n') || '(no matches)'
            });
          } else if (msg.name === 'read_file' && msg.result) {
            const fp = String(msg.result.path || '');
            const fn = fp.split(/[\\\\/]/).pop() || fp;
            const content = String(msg.result.content || '');
            const sLine = typeof msg.result.startLine === 'number' ? msg.result.startLine : undefined;
            const eLine = typeof msg.result.endLine === 'number' ? msg.result.endLine : undefined;
            const rangeTag = sLine !== undefined ? '#L' + sLine + (eLine && eLine !== sLine ? '-' + eLine : '') : '';
            appendLiveStep({
              type: 'detail',
              action: 'Analyzed',
              filePath: fp,
              fileName: fn,
              startLine: sLine,
              endLine: eLine,
              title: 'Analyzed ' + fn + (rangeTag ? ' ' + rangeTag : ''),
              detail: content.slice(0, 1500)
            });
          } else if (msg.name === 'browser_fetch' && msg.result) {
            appendLiveStep({
              type: 'detail',
              title: 'Fetched ' + String(msg.result.url || ''),
              detail: String(msg.result.text || '').slice(0, 1500)
            });
          } else if (msg.name === 'call_mcp_tool' && msg.result) {
            appendLiveStep({
              type: 'detail',
              title: 'Called MCP tool',
              detail: JSON.stringify(msg.result, null, 2).slice(0, 1500)
            });
          } else if (msg.name === 'invoke_subagent' && msg.result) {
            spSubagents.unshift({
              id: 'sub-' + Date.now(),
              role: String(msg.result.role || 'helper'),
              messages: [{ role: 'assistant', text: String(msg.result.reply || msg.result.error || '') }]
            });
            appendLiveStep({
              type: 'detail',
              title: 'Subagent (' + String(msg.result.role || 'helper') + ')',
              detail: String(msg.result.reply || msg.result.error || '').slice(0, 1500)
            });
          } else if (msg.name === 'write_artifact' && msg.result && msg.result.success) {
            const ap = String(msg.result.path || '');
            const fn = String(msg.result.filename || ap.split(/[\\\\/]/).pop() || 'artifact.md');
            const artTitle = String(msg.result.title || fn);
            const artSummary = String(msg.result.summary || '');
            if (!spArtifacts.some((a) => a.path === ap)) {
              spArtifacts.unshift({ filename: fn, path: ap });
              if (rightSidePanel.classList.contains('visible')) renderRightPanel();
            }
            appendLiveStep({
              type: 'detail',
              filePath: ap,
              title: 'Created Artifact: ' + fn,
              detail: 'Stored in conversation artifacts: ' + ap,
              artifact: {
                filename: fn,
                path: ap,
                title: artTitle,
                summary: artSummary
              }
            });
          } else if (msg.name === 'list_artifacts' && msg.result) {
            const arts = msg.result.artifacts || [];
            appendLiveStep({
              type: 'detail',
              title: 'Listed conversation artifacts (' + arts.length + ' items)',
              detail: arts.map((a) => a.filename).join('\\n') || '(empty)'
            });
          } else if (msg.name === 'generate_office' && msg.result && msg.result.success) {
            const op = String(msg.result.path || '');
            const fn = String(msg.result.filename || op.split(/[\\\\/]/).pop() || 'document.docx');
            const fmt = String(msg.result.format || 'docx').toUpperCase();
            if (!spArtifacts.some((a) => a.path === op)) {
              spArtifacts.unshift({ filename: fn, path: op });
              if (rightSidePanel.classList.contains('visible')) renderRightPanel();
            }
            appendLiveStep({
              type: 'detail',
              filePath: op,
              title: 'Generated ' + fmt + ': ' + fn,
              detail: 'Saved to: ' + op,
              artifact: {
                filename: fn,
                path: op,
                title: String(msg.result.title || fn),
                summary: String(msg.result.summary || ''),
                format: fmt,
                isOffice: true
              }
            });
          } else if (msg.name === 'generate_pdf' && msg.result && msg.result.success) {
            const pp = String(msg.result.path || '');
            const fn = String(msg.result.filename || pp.split(/[\\\\/]/).pop() || 'report.pdf');
            const pdfTitle = String(msg.result.title || fn);
            const pdfSummary = String(msg.result.summary || '');
            if (!spArtifacts.some((a) => a.path === pp)) {
              spArtifacts.unshift({ filename: fn, path: pp });
              if (rightSidePanel.classList.contains('visible')) renderRightPanel();
            }
            appendLiveStep({
              type: 'detail',
              filePath: pp,
              title: 'Generated PDF: ' + fn,
              detail: 'Saved to: ' + pp,
              artifact: {
                filename: fn,
                path: pp,
                title: pdfTitle,
                summary: pdfSummary,
                isPdf: true
              }
            });
          } else if (msg.name === 'generate_image' && msg.result && msg.result.success && msg.result.imageDataUrl) {
            const gp = String(msg.result.path || '');
            const gName = gp.split(/[\\\\/]/).pop() || 'image.png';
            spSubagents.unshift({
              id: 'sub-img-' + Date.now(),
              role: 'Image Generator (Nano Banana)',
              messages: [{ role: 'assistant', text: 'Generated image saved to: ' + gp }]
            });
            if (!spArtifacts.some((a) => a.path === gp)) {
              spArtifacts.unshift({ filename: gName, path: gp });
            }
            if (rightSidePanel.classList.contains('visible')) renderRightPanel();
            appendLiveStep({
              type: 'detail',
              filePath: gp,
              title: 'Generated ' + gName,
              detail: 'Saved to: ' + gp
            });
            const img = document.createElement('img');
            img.className = 'gen-img';
            img.src = msg.result.imageDataUrl;
            img.onclick = () => openMediaLightbox({ label: gName, pathOrUrl: gp, mimeType: 'image/png', previewUri: msg.result.imageDataUrl });
            messagesEl.appendChild(img);
            messagesEl.scrollTop = messagesEl.scrollHeight;
          } else if ((msg.name === 'edit_file' || msg.name === 'write_file') && msg.result && msg.result.success) {
            const p = String(msg.result.path || '');
            const file = p.split(/[\\\\/]/).pop() || p;
            const entry = {
              path: p,
              file,
              existedBefore: msg.result.existedBefore !== false,
              added: msg.result.added || 0,
              removed: msg.result.removed || 0,
              beforeContent: msg.result.beforeContent || '',
              afterContent: msg.result.afterContent || ''
            };
            appendLiveStep(entry);
            const existingIdx = pendingChanges.findIndex((c) => c.path === p);
            if (existingIdx >= 0) pendingChanges[existingIdx].afterContent = entry.afterContent;
            else pendingChanges.push(entry);
            renderChangesBar();
          }
          break;
        case 'stepsUpdated':
          if (liveChecklistEl && Array.isArray(msg.steps)) {
            renderChecklistCard(liveChecklistEl, msg.steps);
            messagesEl.scrollTop = messagesEl.scrollHeight;
          }
          break;
        case 'assistantThought':
          if (workChevEl) workChevEl.style.display = 'inline-flex';
          if (workStepsEl) {
            if (!liveThoughtEl) {
              liveThoughtEl = document.createElement('div');
              liveThoughtEl.style.cssText = 'color:var(--muted);font-style:italic;white-space:pre-wrap;';
              workStepsEl.appendChild(liveThoughtEl);
            }
            liveThoughtEl.textContent += msg.text;
          }
          break;
        case 'assistantChunk':
          workStatusText = 'Writing response...';
          if (workLabelEl) {
            const sec = Math.floor((Date.now() - turnStartTime) / 1000);
            workLabelEl.textContent = workStatusText + ' ' + sec + 's';
          }
          if (!streamingEl) {
            streamingText = '';
            streamingEl = addMessage('assistant', '');
          }
          streamingText += msg.text;
          streamingEl.innerHTML = renderMarkdown(streamingText);
          messagesEl.scrollTop = messagesEl.scrollHeight;
          break;
        case 'assistantReply':
          setBusyState(false);
          if (Array.isArray(msg.checklist) && liveChecklistEl) {
            renderChecklistCard(liveChecklistEl, msg.checklist);
          }
          liveChecklistEl = null;
          const stepsSnapshot = [...currentTurnSteps];
          removeThinking();
          renderWorkedBlock();
          if (streamingEl) {
            streamingEl.innerHTML = renderMarkdown(msg.text);
            streamingEl = null;
            streamingText = '';
          } else {
            addMessage('assistant', msg.text);
          }
          renderAssistantTurnFooter(stepsSnapshot, msg.text, msg.timestamp);
          break;
        case 'assistantError':
          setBusyState(false);
          liveChecklistEl = null;
          removeThinking();
          streamingEl = null;
          streamingText = '';
          addMessage('error', msg.error, undefined, { noRetry: Boolean(msg.noRetry) });
          break;
        case 'turnComplete':
          setBusyState(false);
          if (messageQueue.length > 0) {
            const next = messageQueue.shift();
            renderQueue();
            sendNow(next);
          }
          break;
        case 'conversationsList':
          if (msg.currentConvId) currentConvId = msg.currentConvId;
          renderConversations(msg.conversations);
          break;
        case 'titleUpdated':
          if (msg.title) headerTitle.textContent = msg.title;
          break;
        case 'artifactsUpdated':
          spArtifacts = Array.isArray(msg.artifacts) ? msg.artifacts : [];
          renderRightPanel();
          break;
        case 'conversationLoaded':
          currentConvId = msg.id;
          if (msg.title) headerTitle.textContent = msg.title;
          setBusyState(false);
          liveChecklistEl = null;
          removeThinking();
          streamingEl = null;
          streamingText = '';
          messagesEl.innerHTML = '';
          userMsgCounter = 0;
          spSubagents = [];
          spTasks = [];
          activeTaskDetailId = '';
          spArtifacts = Array.isArray(msg.artifacts) ? msg.artifacts : [];
          pendingChanges = [];
          renderTasksBar();
          renderChangesBar();
          renderRightPanel();
          renderConversationMessages(msg.messages || []);
          break;
        case 'chatCleared':
          if (msg.currentConvId) currentConvId = msg.currentConvId;
          messagesEl.innerHTML = '';
          userMsgCounter = 0;
          spSubagents = [];
          spTasks = [];
          activeTaskDetailId = '';
          spArtifacts = [];
          pendingChanges = [];
          renderTasksBar();
          renderChangesBar();
          renderRightPanel();
          if (welcomeScreen) {
            welcomeScreen.style.display = 'flex';
            messagesEl.appendChild(welcomeScreen);
          }
          headerTitle.textContent = 'New Conversation';
          messageQueue = [];
          renderQueue();
          break;
      }
    });

    vscode.postMessage({ type: 'ready' });
  </script>
</body>
</html>`;
}
