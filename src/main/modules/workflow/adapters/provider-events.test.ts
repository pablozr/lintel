import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import { describe, expect, it } from 'vitest';
import { parseClaudeAuth } from './claude-agent';
import { ClaudeEventMapper } from './claude-events';
import { codexErrorText, isolatedConfig, mapCodexEvent, parseCodexLogin } from './codex-agent';
import { exeFromCmdShim } from './executables';
import { OpencodeEventMapper, parseOpencodeAuth, promptEvents } from './opencode-agent';

const cwd = 'C:\\Projetos\\portal';
/** As mensagens dos SDKs têm muitos campos; os testes só montam os que o mapeador lê. */
const claude = (message: object) => message as SDKMessage;

describe('ClaudeEventMapper', () => {
  it('traduz sessão, texto em stream, ferramentas pelo resultado e o fim', () => {
    const mapper = new ClaudeEventMapper(cwd);
    const events = [
      claude({ type: 'system', subtype: 'init', session_id: 's1' }),
      claude({ type: 'stream_event', parent_tool_use_id: null, event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Oi' } } }),
      claude({ type: 'stream_event', parent_tool_use_id: 'sub', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'de subagente' } } }),
      claude({
        type: 'assistant',
        message: {
          content: [
            { type: 'text', text: 'Oi' },
            { type: 'tool_use', id: 't1', name: 'Write', input: { file_path: 'C:/Projetos/portal/ata/eco.md' } },
            { type: 'tool_use', id: 't2', name: 'Write', input: { file_path: 'C:\\Projetos\\portal\\fora.md' } },
            { type: 'tool_use', id: 't3', name: 'Grep', input: { pattern: 'nome' } },
          ],
        },
      }),
      claude({
        type: 'user',
        message: {
          content: [
            { type: 'tool_result', tool_use_id: 't1' },
            { type: 'tool_result', tool_use_id: 't2', is_error: true },
            { type: 'tool_result', tool_use_id: 't3' },
          ],
        },
      }),
      claude({ type: 'result', subtype: 'success', is_error: false, result: 'Oi' }),
    ].flatMap((m) => mapper.map(m));

    expect(events).toEqual([
      { type: 'sessao', session: 's1' },
      { type: 'texto', text: 'Oi' },
      { type: 'ferramenta', tool: { name: 'Write', detail: 'ata/eco.md', ok: true } },
      { type: 'arquivo-alterado', path: 'ata/eco.md' },
      { type: 'ferramenta', tool: { name: 'Write', detail: 'fora.md', ok: false } },
      { type: 'ferramenta', tool: { name: 'Grep', detail: 'nome', ok: true } },
      { type: 'fim' },
    ]);
  });

  it('traduz o raciocínio em stream, com parágrafo entre blocos', () => {
    const mapper = new ClaudeEventMapper(cwd);
    const stream = (event: object, parent: string | null = null) => claude({ type: 'stream_event', parent_tool_use_id: parent, event });
    const events = [
      stream({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } }),
      stream({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'Ler a ata' } }),
      stream({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'do subagente' } }, 'sub'),
      stream({ type: 'content_block_delta', delta: { type: 'signature_delta', signature: 'x' } }),
      stream({ type: 'content_block_start', index: 1, content_block: { type: 'thinking', thinking: '' } }),
      stream({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'Escrever.' } }),
    ].flatMap((m) => mapper.map(m));

    expect(events).toEqual([
      { type: 'pensamento', text: 'Ler a ata' },
      { type: 'pensamento', text: '\n\n' },
      { type: 'pensamento', text: 'Escrever.' },
    ]);
  });

  it('um resultado com erro vira erro', () => {
    const mapper = new ClaudeEventMapper(cwd);
    expect(mapper.map(claude({ type: 'result', subtype: 'success', is_error: true, result: 'Invalid API key' }))).toEqual([
      { type: 'erro', message: 'Invalid API key' },
    ]);
    expect(mapper.map(claude({ type: 'result', subtype: 'error_max_turns', errors: [] }))[0]).toMatchObject({ type: 'erro' });
  });
});

describe('mapCodexEvent', () => {
  it('traduz thread, mensagem, mudança de arquivo, comando e falha', () => {
    expect(mapCodexEvent({ type: 'thread.started', thread_id: 't1' }, cwd)).toEqual([{ type: 'sessao', session: 't1' }]);
    expect(mapCodexEvent({ type: 'item.completed', item: { id: 'r', type: 'reasoning', text: '**Lendo** a pasta\n' } }, cwd)).toEqual([
      { type: 'pensamento', text: '**Lendo** a pasta\n\n' },
    ]);
    expect(mapCodexEvent({ type: 'item.completed', item: { id: 'r', type: 'reasoning', text: '  ' } }, cwd)).toEqual([]);
    expect(mapCodexEvent({ type: 'item.completed', item: { id: 'i', type: 'agent_message', text: 'Pronto.' } }, cwd)).toEqual([
      { type: 'texto', text: 'Pronto.\n\n' },
    ]);
    expect(
      mapCodexEvent(
        { type: 'item.completed', item: { id: 'i', type: 'file_change', status: 'completed', changes: [{ path: 'C:\\Projetos\\portal\\ata\\eco.md', kind: 'add' }] } },
        cwd,
      ),
    ).toEqual([
      { type: 'ferramenta', tool: { name: 'Write', detail: 'ata/eco.md', ok: true } },
      { type: 'arquivo-alterado', path: 'ata/eco.md' },
    ]);
    expect(
      mapCodexEvent(
        { type: 'item.completed', item: { id: 'i', type: 'command_execution', command: 'ls', aggregated_output: '', exit_code: 1, status: 'failed' } },
        cwd,
      ),
    ).toEqual([{ type: 'ferramenta', tool: { name: 'Shell', detail: 'ls', ok: false } }]);
    expect(mapCodexEvent({ type: 'turn.failed', error: { message: 'sem créditos' } }, cwd)).toEqual([{ type: 'erro', message: 'sem créditos' }]);
    expect(mapCodexEvent({ type: 'turn.started' }, cwd)).toEqual([]);
  });
});

describe('isolamento do Codex', () => {
  it('desliga plugins, notificação e cada servidor MCP ligado, pelo nome', () => {
    const config = isolatedConfig(['node_repl', 'neon']);
    expect(config['features']).toMatchObject({ plugins: false, hooks: false });
    expect(config['notify']).toEqual([]);
    expect(config['mcp_servers']).toEqual({ node_repl: { enabled: false }, neon: { enabled: false } });
  });

  it('do stderr do CLI fica só o último ERROR', () => {
    const stderr = [
      'Reading prompt from stdin...',
      '2026-12-17T20:09:44Z WARN codex_mcp_startup: MCP server unavailable',
      'ERROR: Your workspace is out of credits.',
    ].join('\n');
    expect(codexErrorText(`Codex Exec exited with code 1: ${stderr}`)).toBe('Your workspace is out of credits.');
    expect(codexErrorText('falhou')).toBe('falhou');
  });
});

describe('OpencodeEventMapper', () => {
  it('lê só a sessão dela e marca a escrita recusada como bloqueada', () => {
    const mapper = new OpencodeEventMapper('s1', cwd);
    const events = [
      { type: 'session.text.delta', data: { sessionID: 'outra', delta: 'não é minha' } },
      { type: 'session.reasoning.started', data: { sessionID: 's1' } },
      { type: 'session.reasoning.delta', data: { sessionID: 's1', delta: 'Pensar' } },
      { type: 'session.reasoning.started', data: { sessionID: 's1' } },
      { type: 'session.reasoning.delta', data: { sessionID: 's1', delta: 'mais' } },
      { type: 'session.text.delta', data: { sessionID: 's1', delta: 'Escrevendo' } },
      { type: 'session.tool.input.started', data: { sessionID: 's1', id: 'a', name: 'write' } },
      { type: 'session.tool.called', data: { sessionID: 's1', id: 'a', input: { path: 'C:/Projetos/portal/ata/eco.md' } } },
      { type: 'session.tool.success', data: { sessionID: 's1', id: 'a' } },
      { type: 'session.tool.input.started', data: { sessionID: 's1', id: 'b', name: 'write' } },
      { type: 'session.tool.called', data: { sessionID: 's1', id: 'b', input: { path: 'fora.md' } } },
      { type: 'session.tool.failed', data: { sessionID: 's1', id: 'b', error: { type: 'permission.rejected', message: 'não' } } },
      { type: 'session.execution.succeeded', data: { sessionID: 's1' } },
    ].flatMap((e) => mapper.map(e));

    expect(events).toEqual([
      { type: 'pensamento', text: 'Pensar' },
      { type: 'pensamento', text: '\n\n' },
      { type: 'pensamento', text: 'mais' },
      { type: 'texto', text: 'Escrevendo' },
      { type: 'ferramenta', tool: { name: 'write', detail: 'ata/eco.md', ok: true } },
      { type: 'arquivo-alterado', path: 'ata/eco.md' },
      { type: 'ferramenta', tool: { name: 'write', detail: 'fora.md', ok: false } },
      { type: 'bloqueado', path: 'fora.md' },
      { type: 'fim' },
    ]);
  });
});

describe('checagem de login', () => {
  it('Claude: assinatura, chave no ambiente e deslogado', () => {
    const status = JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', subscriptionType: 'max' });
    expect(parseClaudeAuth(status, false)).toMatchObject({ loggedIn: true, mode: 'assinatura' });
    expect(parseClaudeAuth(status, true)).toMatchObject({ loggedIn: true, mode: 'chave-api' });
    expect(parseClaudeAuth(JSON.stringify({ loggedIn: true, authMethod: 'console' }), false)).toMatchObject({ mode: 'chave-api' });
    expect(parseClaudeAuth(JSON.stringify({ loggedIn: false }), false)).toMatchObject({ loggedIn: false, mode: null });
  });

  it('Codex: ChatGPT, chave de API e deslogado', () => {
    expect(parseCodexLogin('Logged in using ChatGPT')).toMatchObject({ mode: 'assinatura' });
    expect(parseCodexLogin('Logged in using an API key - sk-***')).toMatchObject({ mode: 'chave-api' });
    expect(parseCodexLogin('Not logged in')).toMatchObject({ loggedIn: false });
  });

  it('OpenCode: lista os provedores configurados', () => {
    const output = 'OpenAI       OpenAI 2        stored\r\nOpenAI       OpenAI          stored\r\nVenice AI    Venice AI       stored\r\n';
    expect(parseOpencodeAuth(output)).toMatchObject({ loggedIn: true, mode: 'configurado-no-opencode', detail: 'Provedores no OpenCode: OpenAI, Venice AI.' });
    expect(parseOpencodeAuth('')).toMatchObject({ loggedIn: false });
  });
});

describe('exeFromCmdShim', () => {
  it('acha o .exe que o .cmd do npm chama', () => {
    const cmd = '@ECHO off\r\n"%dp0%\\node_modules\\@opencode\\cli\\bin\\opencode.exe"   %*\r\n';
    expect(exeFromCmdShim(cmd, 'C:\\npm')).toBe('C:\\npm\\node_modules\\@opencode\\cli\\bin\\opencode.exe');
    expect(exeFromCmdShim('node "%~dp0\\cli.js" %*', 'C:\\npm')).toBeNull();
  });
});

it('uma recusa do prompt encerra a espera mesmo sem eventos do OpenCode', async () => {
  async function* silent(signal: AbortSignal): AsyncIterable<unknown> {
    if (!signal.aborted) await new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }));
    yield* [];
  }
  const events = promptEvents(silent, async () => { throw new Error('pedido recusado'); }, new OpencodeEventMapper('s', cwd), new AbortController().signal);
  await expect(events[Symbol.asyncIterator]().next()).rejects.toThrow('pedido recusado');
});
