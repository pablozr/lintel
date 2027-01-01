import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
import type { AgentPort } from '../ports';
import { ClaudeAgent } from './claude-agent';
import { CodexAgent } from './codex-agent';
import { OpencodeAgent } from './opencode-agent';

// O que cada SDK recebe do `ask`, conferido por inteiro: uma ferramenta a mais, ou uma trava a menos, falha.
const sdk = vi.hoisted(() => ({ query: vi.fn(), codex: vi.fn(), startThread: vi.fn(), runStreamed: vi.fn(), createSession: vi.fn(), prompt: vi.fn() }));
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: sdk.query }));
vi.mock('@openai/codex-sdk', () => ({
  Codex: class {
    startThread = sdk.startThread;
    constructor(options: unknown) {
      sdk.codex(options);
    }
  },
}));
vi.mock('@opencode/client', () => ({
  OpenCode: {
    make: () => ({
      session: { create: sdk.createSession, prompt: sdk.prompt },
      event: { subscribe: () => stream({ type: 'session.execution.succeeded', data: { sessionID: 's1' } }) },
    }),
  },
}));
vi.mock('./executables', () => ({
  findExecutable: async (name: string) => `${name}.exe`,
  runCommand: async () => ({ code: 0, stdout: '[{"name":"github","enabled":true}]', stderr: '' }),
  killTree: async () => undefined,
}));
vi.mock('node:child_process', async (original) => ({ ...(await original<typeof import('node:child_process')>()), spawn: vi.fn() }));

async function* stream(...events: unknown[]) {
  yield* events;
}

beforeEach(() => {
  vi.clearAllMocks();
  sdk.query.mockImplementation(() => stream());
  sdk.runStreamed.mockImplementation(async () => ({ events: stream({ type: 'turn.completed' }) }));
  sdk.startThread.mockReturnValue({ runStreamed: sdk.runStreamed });
  sdk.createSession.mockResolvedValue({ id: 's1' });
  sdk.prompt.mockResolvedValue(undefined);
});

async function ask(agent: AgentPort) {
  const input = { cwd: 'C:/vazia', instructions: 'REGRAS', prompt: 'FALAS', model: null, effort: null, signal: new AbortController().signal };
  const events = [];
  for await (const event of agent.ask(input)) events.push(event);
  return events;
}

it('Claude: nenhuma ferramenta, nada das configurações da pessoa e nenhuma sessão em disco', async () => {
  await ask(new ClaudeAgent());
  expect(sdk.query).toHaveBeenCalledOnce();
  const { prompt, options } = sdk.query.mock.calls[0]![0];
  expect(prompt).toBe('FALAS');
  expect(options).toEqual({
    cwd: 'C:/vazia',
    abortController: expect.any(AbortController),
    tools: [],
    settingSources: [],
    strictMcpConfig: true,
    persistSession: false,
    includePartialMessages: true,
    maxTurns: 1,
    systemPrompt: 'REGRAS',
    pathToClaudeCodeExecutable: 'claude.exe',
    canUseTool: expect.any(Function),
    env: expect.any(Object),
  });
  expect(await options.canUseTool('Write', {})).toMatchObject({ behavior: 'deny' });
});

it('Codex: só leitura, sem rede, web, shell, MCP, memórias nem outros agentes', async () => {
  await ask(new CodexAgent());
  expect(sdk.codex.mock.calls).toEqual([
    [
      {
        codexPathOverride: 'codex.exe',
        config: {
          features: {
            plugins: false,
            apps: false,
            hooks: false,
            browser_use: false,
            in_app_browser: false,
            computer_use: false,
            image_generation: false,
            shell_tool: false,
            unified_exec: false,
            view_image: false,
            multi_agent: false,
            memories: false,
          },
          notify: [],
          mcp_servers: { github: { enabled: false } },
        },
      },
    ],
  ]);
  expect(sdk.startThread.mock.calls).toEqual([
    [{ workingDirectory: 'C:/vazia', approvalPolicy: 'never', networkAccessEnabled: false, sandboxMode: 'read-only', webSearchMode: 'disabled' }],
  ]);
  expect(sdk.runStreamed.mock.calls[0]![0]).toBe('REGRAS\n\nFALAS');
});

it('OpenCode: o servidor e a sessão negam toda ação', async () => {
  const server = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), pid: 1 });
  vi.mocked(spawn).mockImplementation(() => {
    setTimeout(() => server.stdout.emit('data', Buffer.from('listening on http://127.0.0.1:1\npassword abc\n')));
    return server as never;
  });
  expect(await ask(new OpencodeAgent())).toContainEqual({ type: 'fim' });
  const { env } = vi.mocked(spawn).mock.calls[0]![2] as { env: NodeJS.ProcessEnv };
  expect(JSON.parse(env['OPENCODE_CONFIG_CONTENT']!)).toEqual({ permission: { '*': 'deny' } });
  expect(sdk.createSession.mock.calls).toEqual([
    [{ location: { directory: 'C:/vazia' }, permissions: [{ action: '*', resource: '*', effect: 'deny' }] }],
  ]);
  expect(sdk.prompt).toHaveBeenCalledWith({ sessionID: 's1', text: 'REGRAS\n\nFALAS' });
});
