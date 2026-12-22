import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { toProjectPath } from '../domain/write-scope';
import type { AgentEvent } from '../ports';

/** Ferramentas que escrevem arquivo. As outras só leem. */
export const WRITE_TOOLS = new Set(['Write', 'Edit', 'NotebookEdit']);

interface PendingTool {
  name: string;
  detail: string;
}

/**
 * Traduz as mensagens do Claude Agent SDK em `AgentEvent`. Guarda as chamadas de ferramenta
 * até o resultado delas chegar, para saber se deram certo.
 */
export class ClaudeEventMapper {
  private readonly pending = new Map<string, PendingTool>();
  private thought = false;

  constructor(private readonly cwd: string) {}

  map(message: SDKMessage): AgentEvent[] {
    if (message.type === 'system' && message.subtype === 'init') return [{ type: 'sessao', session: message.session_id }];

    // Só o texto e o raciocínio do agente principal: subagentes têm parent_tool_use_id.
    if (message.type === 'stream_event') {
      const event = message.event;
      if (message.parent_tool_use_id) return [];
      // Cada bloco de raciocínio novo vira um parágrafo novo.
      if (event.type === 'content_block_start' && event.content_block.type === 'thinking' && this.thought)
        return [{ type: 'pensamento', text: '\n\n' }];
      if (event.type !== 'content_block_delta') return [];
      if (event.delta.type === 'text_delta') return [{ type: 'texto', text: event.delta.text }];
      if (event.delta.type === 'thinking_delta' && event.delta.thinking) {
        this.thought = true;
        return [{ type: 'pensamento', text: event.delta.thinking }];
      }
      return [];
    }

    if (message.type === 'assistant') {
      for (const block of message.message.content)
        if (block.type === 'tool_use') this.pending.set(block.id, { name: block.name, detail: this.detail(block.input) });
      return [];
    }

    if (message.type === 'user') {
      const content = message.message.content;
      if (typeof content === 'string') return [];
      const events: AgentEvent[] = [];
      for (const block of content) {
        if (block.type !== 'tool_result') continue;
        const tool = this.pending.get(block.tool_use_id);
        if (!tool) continue;
        this.pending.delete(block.tool_use_id);
        const ok = !block.is_error;
        events.push({ type: 'ferramenta', tool: { ...tool, ok } });
        if (ok && WRITE_TOOLS.has(tool.name) && tool.detail) events.push({ type: 'arquivo-alterado', path: tool.detail });
      }
      return events;
    }

    if (message.type === 'result') {
      if (message.subtype === 'success')
        return message.is_error ? [{ type: 'erro', message: message.result || 'O Claude terminou com erro.' }] : [{ type: 'fim' }];
      return [{ type: 'erro', message: message.errors.join('\n') || `O Claude parou: ${message.subtype}.` }];
    }
    return [];
  }

  private detail(input: unknown): string {
    if (!input || typeof input !== 'object') return '';
    const { file_path, notebook_path, path, pattern, skill, query, url, description } = input as Record<string, unknown>;
    const target = file_path ?? notebook_path ?? path;
    if (typeof target === 'string') return toProjectPath(target, this.cwd);
    if (typeof pattern === 'string') return pattern;
    return [skill, query, url, description].find((v): v is string => typeof v === 'string') ?? '';
  }
}
