# RiDa Code

RiDa Code is a VS Code coding agent extension powered exclusively by the official Google Gemini API using an API key (no Google account login required).

## Features

- **Official Gemini API Only**: Uses `generativelanguage.googleapis.com` with your API key stored securely in VS Code `SecretStorage`.
- **Dynamic Model & Thinking Effort**: Automatically fetches available models from the Gemini API and supports Thinking Effort (`Low`, `Medium`, `High`, `Extra High`) for Gemini 3.5+ models.
- **Multimodal Context**: Attach text/code files, folders, URLs, images, PDFs, audio, and video (`inlineData` and Gemini Files API for large files).
- **Mentions & Actions**: Type `@` to mention workspace files or tools (`@browser`, `@terminal`), or `/` for quick actions.
- **Voice Input & Message Queue**: Built-in microphone dictation and automatic message queuing while the agent is busy.
- **Agentic Tools & Diff Review**: Read, write, and edit files with `+N -M` diff stats and one-click VS Code Diff preview, run terminal commands, and fetch web pages.
- **Settings & Customizations**: Configure General permissions (`Turbo`, `Balanced`, `Strict`), Appearance (`Default` / `Verbose`), Notifications, Browser rules, and global Rules, Skills, Subagents, and MCP Tools.

## Installation

Install from the packaged `.vsix` file:

```powershell
code --install-extension rida-code-0.1.0.vsix
```

Or build from source:

```powershell
npm install
npm run compile
npx @vscode/vsce package --allow-missing-repository
```

## Usage

1. Open **RiDa Code** from the VS Code Activity Bar.
2. Click **Open Settings** (or the `⋮` menu -> **Settings**).
3. Under **General -> Gemini API**, paste your official Gemini API key from Google AI Studio and click **Save**.
4. Select your preferred model from the composer bar and start prompting.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
