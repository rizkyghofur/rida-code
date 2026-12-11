import { GEMINI_TOOLS, executeTool, AgentPolicy } from './agentTools';

export interface GeminiPart {
  text?: string;
  thought?: boolean;
  inlineData?: { mimeType: string; data: string };
  fileData?: { mimeType: string; fileUri: string };
  functionCall?: { name: string; args: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface AgentCallbacks {
  onChunk?: (text: string) => void;
  onThought?: (text: string) => void;
  onToolCall: (name: string, args: Record<string, unknown>) => void;
  onToolResult: (name: string, result: Record<string, unknown>) => void;
}

const SYSTEM_INSTRUCTION = `You are RiDa Code, an expert AI coding agent inside VS Code.
You have tools to read_file (with optional startLine/endLine for large files), write_file, edit_file, list_dir, run_command (always pass a concise description for Background Tasks; use isBackground: true for long-running processes), browser_fetch, generate_image (supports referenceImagePath and aspectRatio), generate_pdf, generate_office (docx/xlsx/pptx), write_artifact, list_artifacts, and update_steps.
For multi-step tasks (3+ distinct steps), call update_steps at the start with the planned steps (first step in_progress), update statuses as you move between steps, and mark all steps done when finished.
Only generate documents/images/PDF/Office files or diagrams (svg/mermaid code blocks) when requested by the user prompt. Use write_artifact (NOT write_file) for standalone conversation reports/plans, generate_pdf for PDFs, generate_office for Word/Excel/PowerPoint files, and list_artifacts/read_file when revising earlier artifacts.
Always inspect relevant files before editing. Keep responses concise, accurate, and actionable.`;

export async function runGeminiAgentTurn(
  apiKey: string,
  model: string,
  history: GeminiContent[],
  callbacks: AgentCallbacks,
  signal?: AbortSignal,
  customInstructions?: string,
  thinkingEffort?: string,
  permissionPreset: 'Turbo' | 'Balanced' | 'Strict' = 'Turbo',
  artifactDir?: string,
  policy?: AgentPolicy
): Promise<{ reply: string; updatedHistory: GeminiContent[] }> {
  let workingHistory: GeminiContent[] = [...history];
  if (workingHistory.length > 30) {
    let sliceIdx = workingHistory.length - 28;
    while (sliceIdx < workingHistory.length && workingHistory[sliceIdx].role !== 'user') {
      sliceIdx++;
    }
    if (sliceIdx < workingHistory.length) {
      workingHistory = [workingHistory[0], ...workingHistory.slice(sliceIdx)];
    }
  }
  const maxSteps = 25;

  for (let step = 0; step < maxSteps; step++) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: customInstructions ? `${SYSTEM_INSTRUCTION}\n\n${customInstructions}` : SYSTEM_INSTRUCTION }]
        },
        contents: workingHistory,
        tools: GEMINI_TOOLS,
        generationConfig: {
          temperature: 0.2,
          ...(thinkingEffort && /gemini-(3\.5|[4-9])/i.test(model)
            ? {
                thinkingConfig: {
                  thinkingBudget:
                    thinkingEffort === 'Low'
                      ? 1024
                      : thinkingEffort === 'High'
                        ? 16384
                        : thinkingEffort === 'Extra High'
                          ? 24576
                          : 8192
                }
              }
            : {})
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API ${response.status}: ${errText}`);
    }

    const parts: GeminiPart[] = [];
    const reader = response.body?.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = '';

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const chunk = JSON.parse(jsonStr) as {
              candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
            };
            const chunkParts = chunk.candidates?.[0]?.content?.parts || [];
            for (const p of chunkParts) {
              if (p.text && p.thought) {
                callbacks.onThought?.(p.text);
                const last = parts[parts.length - 1];
                if (last && last.text !== undefined && last.thought && !last.functionCall) {
                  last.text += p.text;
                } else {
                  parts.push({ text: p.text, thought: true });
                }
              } else if (p.text) {
                callbacks.onChunk?.(p.text);
                const last = parts[parts.length - 1];
                if (last && last.text !== undefined && !last.thought && !last.functionCall) {
                  last.text += p.text;
                } else {
                  parts.push({ text: p.text });
                }
              } else if (p.functionCall) {
                parts.push(p);
              }
            }
          } catch {
            // Ignore partial JSON
          }
        }
      }
    }

    workingHistory.push({ role: 'model', parts });

    const functionCalls = parts.filter((p) => p.functionCall);
    if (functionCalls.length === 0) {
      const reply = parts
        .filter((p) => !p.thought)
        .map((p) => p.text || '')
        .join('\n')
        .trim() || '(No response)';
      return { reply, updatedHistory: workingHistory };
    }

    const responseParts: GeminiPart[] = [];
    for (const part of functionCalls) {
      if (signal?.aborted) {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      const fc = part.functionCall!;
      callbacks.onToolCall(fc.name, fc.args || {});
      const result = await executeTool(fc.name, fc.args || {}, permissionPreset, apiKey, artifactDir, policy, signal);
      callbacks.onToolResult(fc.name, result);
      responseParts.push({
        functionResponse: {
          name: fc.name,
          response: result
        }
      });
    }

    workingHistory.push({ role: 'user', parts: responseParts });
  }

  return {
    reply: 'Reached maximum tool-calling steps for this turn.',
    updatedHistory: workingHistory
  };
}
