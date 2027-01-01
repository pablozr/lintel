import { spawn, type ChildProcess } from 'node:child_process';
import type { ModelOption } from '../../../../shared/contracts';
import { MODELS_TTL_MS } from '../domain/providers';
import { toProjectPath } from '../domain/write-scope';
import type { AgentAskInput, AgentEvent, AgentPort, AgentRunInput, LoginCheck } from '../ports';
import { findExecutable, killTree, runCommand } from './executables';
import { cacheFor, toOpencodeModelRef, toOpencodeModels } from './model-lists';
import { promptWithSkill } from './skill-files';

/** Escrever pode, o resto não. O escopo por pasta vai nas permissões da sessão (ADR-0025). */
const serverConfig = (web: boolean) => {
  const net = web ? 'allow' : 'deny';
  return { permission: { edit: 'allow', bash: 'deny', webfetch: net, websearch: net, external_directory: 'deny' } };
};

/** Pergunta de texto: nenhuma ação, nem ler (ADR-0053). */
export const DENY_ALL = { permission: { '*': 'deny' } };

type Permissions = { action: string; resource: string; effect: 'allow' | 'deny' }[];

/** Tempo para o `opencode serve` dizer onde está ouvindo. */
const START_TIMEOUT_MS = 30_000;

/**
 * OpenCode por um `opencode serve` só desta execução, falando com `@opencode/client` (ADR-0025).
 * O servidor morre no fim, no erro e no cancelamento.
 */
export class OpencodeAgent implements AgentPort {
  readonly provider = 'opencode' as const;
  readonly listModels = cacheFor(MODELS_TTL_MS, () => this.loadModels());

  async *run(input: AgentRunInput): AsyncIterable<AgentEvent> {
    const text = !input.loadSkill ? input.prompt : promptWithSkill(input.skill, input.scope, input.prompt);
    // Na sessão, a última regra que casa vale: nega tudo e libera o escopo da etapa.
    const permissions: Permissions = [
      { action: 'edit', resource: '*', effect: 'deny' },
      ...input.scope.map((entry) => ({
        action: 'edit',
        resource: entry.endsWith('/') ? `${entry}*` : entry,
        effect: 'allow' as const,
      })),
    ];
    yield* this.session(input, text, serverConfig(input.skill.web), permissions, input.resume);
  }

  async *ask(input: AgentAskInput): AsyncIterable<AgentEvent> {
    const text = `${input.instructions}\n\n${input.prompt}`;
    yield* this.session(input, text, DENY_ALL, [{ action: '*', resource: '*', effect: 'deny' }], null);
  }

  private async *session(
    input: Pick<AgentRunInput, 'cwd' | 'model' | 'signal'>,
    text: string,
    config: object,
    permissions: Permissions,
    resume: string | null,
  ): AsyncIterable<AgentEvent> {
    if (input.signal.aborted) return;
    const exe = await findExecutable('opencode');
    if (!exe) return yield { type: 'erro', message: 'O OpenCode não está instalado. Veja os comandos em Configurações.' };
    const { OpenCode } = await import('@opencode/client');

    const server = spawn(exe, ['serve', '--hostname=127.0.0.1', '--port=0'], {
      cwd: input.cwd,
      windowsHide: true,
      env: { ...process.env, OPENCODE_CONFIG_CONTENT: JSON.stringify(config) },
    });
    try {
      const { url, password } = await waitForServer(server, input.signal);
      const client = OpenCode.make({
        baseUrl: url,
        headers: { Authorization: `Basic ${Buffer.from(`opencode:${password}`).toString('base64')}` },
      });

      const model = input.model ? toOpencodeModelRef(input.model) : null;
      const sessionID =
        resume ??
        (
          await client.session.create({
            location: { directory: input.cwd },
            ...(model ? { model } : {}),
            permissions,
          })
        ).id;
      yield { type: 'sessao', session: sessionID };
      if (resume && model) await client.session.switchModel({ sessionID, model });

      if (input.signal.aborted) return;
      const onAbort = () => void client.session.interrupt({ sessionID }).catch(() => undefined);
      input.signal.addEventListener('abort', onAbort, { once: true });
      try {
        yield* promptEvents(
          (signal) => client.event.subscribe({ signal }),
          () => client.session.prompt({ sessionID, text }),
          new OpencodeEventMapper(sessionID, input.cwd),
          input.signal,
        );
      } finally {
        input.signal.removeEventListener('abort', onAbort);
      }
    } finally {
      await killTree(server.pid);
    }
  }

  async checkLogin(): Promise<LoginCheck> {
    const exe = await findExecutable('opencode');
    if (!exe) return { installed: false, loggedIn: false, mode: null, detail: 'O OpenCode não está instalado.' };
    // `--standalone` não sobe o serviço de fundo do OpenCode só para listar os logins.
    const { stdout, stderr } = await runCommand(exe, ['auth', 'list', '--standalone']);
    return parseOpencodeAuth(`${stdout}\n${stderr}`);
  }
  private async loadModels(): Promise<ModelOption[]> {
    const exe = await findExecutable('opencode');
    if (!exe) throw new Error('O OpenCode não está instalado.');
    const { code, stdout, stderr } = await runCommand(exe, ['models', '--standalone'], { timeoutMs: 30_000 });
    if (code !== 0) throw new Error(stderr.trim() || 'O OpenCode não listou os modelos.');
    return toOpencodeModels(stdout);
  }

}

/** O envio e o stream são independentes. Uma recusa do pedido pode nunca gerar evento. */
export async function* promptEvents(
  subscribe: (signal: AbortSignal) => AsyncIterable<unknown>,
  prompt: () => Promise<unknown>,
  mapper: OpencodeEventMapper,
  signal: AbortSignal,
): AsyncIterable<AgentEvent> {
  const failure = new AbortController();
  const stream = subscribe(AbortSignal.any([signal, failure.signal]));
  void prompt().catch((error: unknown) => failure.abort(error));
  for await (const event of stream) {
    if (signal.aborted || failure.signal.aborted) break;
    const mapped = mapper.map(event as OpencodeEvent);
    yield* mapped;
    if (mapped.some((e) => e.type === 'fim' || e.type === 'erro')) return;
  }
  if (!signal.aborted) failure.signal.throwIfAborted();
}

function waitForServer(server: ChildProcess, signal: AbortSignal): Promise<{ url: string; password: string }> {
  return new Promise((resolve, reject) => {
    let output = '';
    const fail = (message: string) => {
      clearTimeout(timer);
      reject(new Error(message));
    };
    const timer = setTimeout(() => fail(`O OpenCode não abriu o servidor a tempo.\n${output}`.trim()), START_TIMEOUT_MS);
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      const url = output.match(/listening on (https?:\/\/\S+)/i)?.[1];
      const password = output.match(/password (\S+)/i)?.[1];
      if (url && password) {
        clearTimeout(timer);
        resolve({ url, password });
      }
    };
    server.stdout?.on('data', read);
    server.stderr?.on('data', read);
    server.once('error', (error) => fail(error.message));
    server.once('exit', (code) => fail(`O OpenCode fechou ao abrir (código ${code}).\n${output}`.trim()));
    signal.addEventListener('abort', () => fail('Cancelado.'), { once: true });
  });
}

/** O pedaço dos eventos do servidor que a gente lê. */
export interface OpencodeEvent {
  type: string;
  data?: {
    sessionID?: unknown;
    id?: unknown;
    delta?: unknown;
    name?: unknown;
    input?: unknown;
    error?: { type?: unknown; message?: unknown };
  };
}

/** Traduz os eventos de `opencode serve` desta sessão em `AgentEvent`. */
export class OpencodeEventMapper {
  private readonly tools = new Map<string, { name: string; detail: string }>();
  private thought = false;

  constructor(
    private readonly sessionID: string,
    private readonly cwd: string,
  ) {}

  map(event: OpencodeEvent): AgentEvent[] {
    const data = event.data ?? {};
    if (data.sessionID !== this.sessionID) return [];
    const id = String(data.id ?? '');
    switch (event.type) {
      case 'session.text.delta':
        return typeof data.delta === 'string' ? [{ type: 'texto', text: data.delta }] : [];
      case 'session.reasoning.started':
        return this.thought ? [{ type: 'pensamento', text: '\n\n' }] : [];
      case 'session.reasoning.delta':
        if (typeof data.delta !== 'string' || !data.delta) return [];
        this.thought = true;
        return [{ type: 'pensamento', text: data.delta }];
      case 'session.tool.input.started':
        this.tools.set(id, { name: String(data.name ?? 'ferramenta'), detail: '' });
        return [];
      case 'session.tool.called': {
        const tool = this.tools.get(id);
        if (tool) tool.detail = this.detail(data.input);
        return [];
      }
      case 'session.tool.success':
      case 'session.tool.failed': {
        const tool = this.tools.get(id) ?? { name: 'ferramenta', detail: '' };
        this.tools.delete(id);
        const ok = event.type === 'session.tool.success';
        const events: AgentEvent[] = [{ type: 'ferramenta', tool: { ...tool, ok } }];
        if (!ok && data.error?.type === 'permission.rejected') events.push({ type: 'bloqueado', path: tool.detail || tool.name });
        if (ok && /^(write|edit|patch|apply_patch)$/i.test(tool.name) && tool.detail)
          events.push({ type: 'arquivo-alterado', path: tool.detail });
        return events;
      }
      case 'session.execution.succeeded':
        return [{ type: 'fim' }];
      case 'session.execution.failed':
        return [{ type: 'erro', message: String(data.error?.message ?? 'O OpenCode terminou com erro.') }];
      case 'session.execution.interrupted':
        return [{ type: 'erro', message: 'Execução interrompida.' }];
      default:
        return [];
    }
  }

  private detail(input: unknown): string {
    if (!input || typeof input !== 'object') return '';
    const { path, filePath, file_path, pattern, query, url } = input as Record<string, unknown>;
    const target = path ?? filePath ?? file_path;
    if (typeof target === 'string') return toProjectPath(target, this.cwd);
    return [pattern, query, url].find((v): v is string => typeof v === 'string') ?? '';
  }
}

/** Lê `opencode auth list`: linhas `Provedor Nome stored|environment`. */
export function parseOpencodeAuth(output: string): LoginCheck {
  const providers = output
    .split(/\r?\n/)
    // eslint-disable-next-line no-control-regex
    .map((line) => line.replace(/\x1b\[[0-9;]*m/g, '').trim())
    .filter((line) => /\b(stored|environment)\s*$/i.test(line))
    // As colunas são separadas por dois espaços ou mais; a primeira é o provedor.
    .map((line) => (line.split(/\s{2,}/)[0] ?? '').trim());
  if (!providers.length)
    return { installed: true, loggedIn: false, mode: null, detail: 'O OpenCode não tem nenhum provedor configurado.' };
  return {
    installed: true,
    loggedIn: true,
    mode: 'configurado-no-opencode',
    detail: `Provedores no OpenCode: ${[...new Set(providers)].join(', ')}.`,
  };
}
