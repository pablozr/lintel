import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { CodexOptions, ThreadEvent, ThreadOptions } from '@openai/codex-sdk';
import type { ModelOption } from '../../../../shared/contracts';
import { MODELS_TTL_MS } from '../domain/providers';
import { toProjectPath } from '../domain/write-scope';
import type { AgentAskInput, AgentEvent, AgentPort, AgentRunInput, LoginCheck } from '../ports';
import { findExecutable, runCommand } from './executables';
import { cacheFor, codexConfiguredModel, toCodexModels } from './model-lists';
import { promptWithSkill } from './skill-files';

/**
 * Codex pelo `@openai/codex-sdk`, com o CLI instalado (ADR-0006, ADR-0025). O Codex não tem
 * permissão por pasta: o sandbox prende ele ao projeto e o escopo da etapa vem da conferência do diff.
 */
export class CodexAgent implements AgentPort {
  readonly provider = 'codex' as const;
  readonly listModels = cacheFor(MODELS_TTL_MS, loadCodexModels);

  async *run(input: AgentRunInput): AsyncIterable<AgentEvent> {
    const prompt = !input.loadSkill ? input.prompt : promptWithSkill(input.skill, input.scope, input.prompt);
    const options: ThreadOptions = { sandboxMode: 'workspace-write', webSearchMode: input.skill.web ? 'live' : 'disabled' };
    yield* this.turn(input, prompt, options, isolatedConfig, input.resume);
  }

  async *ask(input: AgentAskInput): AsyncIterable<AgentEvent> {
    const prompt = `${input.instructions}\n\n${input.prompt}`;
    yield* this.turn(input, prompt, { sandboxMode: 'read-only', webSearchMode: 'disabled' }, textOnlyConfig, null);
  }

  private async *turn(
    input: Pick<AgentRunInput, 'cwd' | 'model' | 'effort' | 'signal'>,
    prompt: string,
    limits: ThreadOptions,
    config: typeof isolatedConfig,
    resume: string | null,
  ): AsyncIterable<AgentEvent> {
    if (input.signal.aborted) return;
    const exe = await findExecutable('codex');
    if (!exe) return yield { type: 'erro', message: 'O Codex não está instalado. Veja os comandos em Configurações.' };
    const { Codex } = await import('@openai/codex-sdk');

    const servers = await listMcpServers(exe);
    if (!servers) return yield { type: 'erro', message: 'Não deu para ler os servidores MCP do Codex (codex mcp list).' };
    const codex = new Codex({ codexPathOverride: exe, config: config(servers) });
    const options: ThreadOptions = {
      workingDirectory: input.cwd,
      approvalPolicy: 'never',
      networkAccessEnabled: false,
      ...limits,
      ...codexModelOptions(input),
    };
    const thread = resume ? codex.resumeThread(resume, options) : codex.startThread(options);
    let failed = false;
    try {
      const { events } = await thread.runStreamed(prompt, { signal: input.signal });
      for await (const event of events) {
        for (const mapped of mapCodexEvent(event, input.cwd)) {
          // O turno que falha manda o motivo num evento e depois o CLI sai com código 1: o motivo é o que vale.
          if (mapped.type === 'erro') {
            if (failed) continue;
            failed = true;
          }
          yield mapped;
        }
      }
    } catch (error) {
      if (input.signal.aborted) throw error;
      if (!failed) yield { type: 'erro', message: codexErrorText(error instanceof Error ? error.message : String(error)) };
    }
  }

  async checkLogin(): Promise<LoginCheck> {
    const exe = await findExecutable('codex');
    if (!exe) return { installed: false, loggedIn: false, mode: null, detail: 'O Codex não está instalado.' };
    const { stdout, stderr } = await runCommand(exe, ['login', 'status']);
    return parseCodexLogin(`${stdout}\n${stderr}`);
  }
}

type CodexEffort = NonNullable<ThreadOptions['modelReasoningEffort']>;
const EFFORTS: readonly string[] = [
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
  'ultra',
  'persistent',
] satisfies CodexEffort[];

/** Modelo e raciocínio só quando a pessoa escolheu: sem eles, vale o config.toml dela. */
export function codexModelOptions(
  input: Pick<AgentRunInput, 'model' | 'effort'>,
): Pick<ThreadOptions, 'model' | 'modelReasoningEffort'> {
  return {
    ...(input.model ? { model: input.model } : {}),
    ...(input.effort && EFFORTS.includes(input.effort) ? { modelReasoningEffort: input.effort as CodexEffort } : {}),
  };
}

/**
 * O Codex guarda a lista do seletor dele em `models_cache.json`, na pasta dele (CODEX_HOME).
 * Ler o arquivo evita abrir o CLI; se ele não existe, o Codex ainda não rodou nesta máquina.
 */
async function loadCodexModels(): Promise<ModelOption[]> {
  const home = process.env['CODEX_HOME'] || join(homedir(), '.codex');
  const cache = await readFile(join(home, 'models_cache.json'), 'utf8').catch(() => {
    throw new Error('O Codex ainda não listou os modelos nesta máquina. Abra o Codex uma vez.');
  });
  const config = await readFile(join(home, 'config.toml'), 'utf8').catch(() => '');
  return toCodexModels(cache, codexConfiguredModel(config));
}

/** O que vem do config.toml da pessoa e foge do escopo: plugins, apps, hooks, navegador, notificação. */
const ISOLATION = {
  features: {
    plugins: false,
    apps: false,
    hooks: false,
    browser_use: false,
    in_app_browser: false,
    computer_use: false,
    image_generation: false,
  },
  notify: [],
};

/**
 * O Codex lê o config.toml do usuário e um `-c mcp_servers={}` não limpa os servidores dele
 * (os overrides se mesclam). Então cada servidor ligado sai pelo nome, com `enabled=false`.
 */
export function isolatedConfig(enabledServers: string[]): NonNullable<CodexOptions['config']> {
  return {
    ...ISOLATION,
    mcp_servers: Object.fromEntries(enabledServers.map((name) => [name, { enabled: false }])),
  };
}

/** Pergunta de texto: além do isolamento, sem shell, sem abrir imagem, sem outros agentes e sem as memórias da pessoa (ADR-0053). */
function textOnlyConfig(enabledServers: string[]): NonNullable<CodexOptions['config']> {
  const features = { ...ISOLATION.features, shell_tool: false, unified_exec: false, view_image: false, multi_agent: false, memories: false };
  return { ...isolatedConfig(enabledServers), features };
}

/** Os servidores MCP ligados no config do usuário, ou null se o CLI não respondeu. */
async function listMcpServers(exe: string): Promise<string[] | null> {
  const { code, stdout } = await runCommand(exe, ['-c', 'features.plugins=false', 'mcp', 'list', '--json']);
  if (code !== 0) return null;
  try {
    const servers = JSON.parse(stdout) as { name?: unknown; enabled?: unknown }[];
    return servers.flatMap((s) => (s.enabled !== false && typeof s.name === 'string' ? [s.name] : []));
  } catch {
    return null;
  }
}

/** O CLI sai com o stderr inteiro, cheio de log. A linha que importa é o último "ERROR:". */
export function codexErrorText(message: string): string {
  const errors = [...message.matchAll(/^ERROR: (.+)$/gm)].map((m) => m[1]?.trim() ?? '');
  return errors.at(-1) || message.trim().slice(-500);
}

export function mapCodexEvent(event: ThreadEvent, cwd: string): AgentEvent[] {
  switch (event.type) {
    case 'thread.started':
      return [{ type: 'sessao', session: event.thread_id }];
    case 'turn.completed':
      return [{ type: 'fim' }];
    case 'turn.failed':
      return [{ type: 'erro', message: event.error.message }];
    case 'error':
      return [{ type: 'erro', message: event.message }];
    case 'item.completed':
      break;
    default:
      return [];
  }

  const item = event.item;
  if (item.type === 'agent_message') return [{ type: 'texto', text: `${item.text}\n\n` }];
  if (item.type === 'reasoning') return item.text.trim() ? [{ type: 'pensamento', text: `${item.text.trim()}\n\n` }] : [];
  if (item.type === 'file_change') {
    const ok = item.status === 'completed';
    return item.changes.flatMap((change): AgentEvent[] => {
      const path = toProjectPath(change.path, cwd);
      const name = change.kind === 'add' ? 'Write' : change.kind === 'delete' ? 'Delete' : 'Edit';
      const tool: AgentEvent = { type: 'ferramenta', tool: { name, detail: path, ok } };
      return ok ? [tool, { type: 'arquivo-alterado', path }] : [tool];
    });
  }
  if (item.type === 'command_execution')
    return [{ type: 'ferramenta', tool: { name: 'Shell', detail: item.command, ok: item.exit_code === 0 } }];
  if (item.type === 'mcp_tool_call')
    return [{ type: 'ferramenta', tool: { name: `${item.server}.${item.tool}`, detail: '', ok: item.status === 'completed' } }];
  return [];
}

/** Lê `codex login status`. */
export function parseCodexLogin(output: string): LoginCheck {
  const text = output.trim();
  if (/logged in using chatgpt/i.test(text))
    return { installed: true, loggedIn: true, mode: 'assinatura', detail: 'Logado com a assinatura do ChatGPT.' };
  if (/logged in using (an )?api key/i.test(text))
    return { installed: true, loggedIn: true, mode: 'chave-api', detail: 'Logado com uma chave de API.' };
  return { installed: true, loggedIn: false, mode: null, detail: /not logged in/i.test(text) ? 'O Codex não está logado.' : text };
}
